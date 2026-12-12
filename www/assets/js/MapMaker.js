import {BOX_COLORS, isLayoutMapName} from './MapLayoutFormat.js'
import {paintMapPlan} from './MapMakerCanvas.js'
import {ALARM_FURNITURE, ALARM_OBJECTIVES, ALARM_SUPPLIES, createBlankLayout, exportLayout, furnitureFootprint, parseLayout, supportsSpawnOptions, TEAM_LABELS, validateLayout} from './MapMakerLayout.js'

const byId = (id) => document.getElementById(id)
const canvas = byId('map-canvas')
const viewport = byId('map-viewport')
const titleField = byId('map-title')
const idField = byId('map-id')
const sizeField = byId('map-size')
const snapField = byId('grid-snap')
const inspector = byId('selection-fields')
const objectList = byId('object-list')
const alternateButton = byId('place-alternate')
const targetButton = byId('place-furniture-target')
const fileInput = byId('layout-file')
const toolButtons = [...document.querySelectorAll('[data-tool]')]
const propertyFields = [...inspector.querySelectorAll('[data-field]')]
const tools = {
    wall: {kind: 'box', label: 'a wall', size: [500, 120], height: 480, material: 'wall'},
    cover: {kind: 'box', label: 'cover', size: [350, 300], height: 180, material: 'crate'},
    site: {kind: 'site', label: 'a bombsite', size: [700, 600]},
    'attacker-spawn': {kind: 'spawn', label: 'an attacker spawn', team: 'attackers'},
    'defender-spawn': {kind: 'spawn', label: 'a defender spawn', team: 'defenders'},
    'attacker-buy': {kind: 'zone', label: 'the attacker buy zone', size: [650, 500], team: 'attackers'},
    'defender-buy': {kind: 'zone', label: 'the defender buy zone', size: [650, 500], team: 'defenders'},
    alarm: {kind: 'alarm', label: 'a Zombie-Alarm marker'},
    alternate: {kind: 'alternate'},
    'furniture-target': {kind: 'furniture-target'},
}
const propertyIndices = {
    box: {x: 0, y: 1, z: 2, width: 3, height: 4, depth: 5, style: 6},
    region: {x: 0, z: 1, width: 2, depth: 3},
    spawn: {x: 0, z: 1},
    alarm: {x: 0, z: 1},
}
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3]

let layout = createBlankLayout()
let mapId = 'untitled'
let tool = 'select'
let selectedKey = null
let shapes = []
let gesture = null
let extent = 160
let zoomIndex = 0
let drawFrame = null
let pendingLoad = 0
let dirty = false

for (const material of Object.keys(BOX_COLORS)) {
    const label = material[0].toUpperCase() + material.slice(1)
    byId('property-style').add(new Option(label, material))
}
const alarmKinds = {...ALARM_OBJECTIVES, ...ALARM_SUPPLIES, barricade: 'Barricade socket', cabinet: 'Cabinet', sofa: 'Sofa', table: 'Table'}
const markerSelect = byId('alarm-marker')
for (const [kind, label] of Object.entries(alarmKinds)) markerSelect.add(new Option(label, kind))
markerSelect.addEventListener('change', () => setTool('alarm'))

function getShapes() {
    const result = []
    for (const [team, label] of Object.entries(TEAM_LABELS)) {
        const area = layout.buyZones[team]
        if (layout.volumes) {
            layout.volumes[team].forEach((volume,index) => result.push({key: team+'-zone'+(index || ''), kind:'zone',
                label:label+' buy zone '+(index+1), team,index,volume,area:footprintOf(volume),data:volume}))
        } else if (area) result.push({key: team + '-zone', kind: 'zone', label: label + ' buy zone', team, area, data: area})
    }
    layout.sites.forEach(({name, area}, index) => {
        const volume = layout.volumes?.sites[index]
        result.push({key: 'site-' + index, kind: 'site', label: `Bombsite ${name || index + 1}`, index, name, area, volume, data: volume ?? area})
    })
    layout.boxes.forEach((box, index) => {
        const [x, , z, width, , depth, material] = box
        const label = `${material === 'wall' ? 'Wall' : 'Cover'} ${index + 1}`
        result.push({key: 'box-' + index, kind: 'box', label, index, material, area: [x, z, width, depth], data: box})
    })
    for (const [team, label] of Object.entries(TEAM_LABELS)) {
        layout.spawns[team].forEach((point, index) => {
            result.push({key: `${team}-spawn-${index}`, kind: 'spawn', label: `${label} spawn ${index + 1}`,
                team, index, point, rotation: layout.spawnRotations[team], data: point})
        })
    }
    for (const group of ['objectives', 'supplies', 'barricades', 'furniture']) {
        for (const [index, marker] of (layout.zombieAlarm?.[group] ?? []).entries()) {
            const key = group + '-' + index
            const name = group === 'objectives' ? marker.label : undefined
            const label = group === 'objectives' ? `Objective ${index + 1} · ${name}` : alarmKinds[marker.kind ?? 'barricade']
            result.push({key, kind: 'alarm', group, index, marker, name, label: group === 'supplies' ? label + ' · Primary' : label,
                point: marker.position, data: marker.position})
            if (group === 'furniture' && marker.barricadePosition) {
                const point = marker.barricadePosition
                result.push({key: key + '-target', kind: 'alarm', group, index, marker, furnitureTarget: true, primaryKey: key,
                    label: label + ' · Door target', point, data: point})
            }
            if (supportsSpawnOptions(group, marker)) {
                const pickup = group === 'objectives'
                const primaryKey = pickup ? 'pickup-' + index : key
                const label = pickup ? marker.item + ' pickup' : alarmKinds[marker.kind]
                if (pickup) {
                    result.push({key: primaryKey, kind: 'alarm', group, index, marker, pickup,
                        label: label + ' · Primary', point: marker.pickup, data: marker.pickup})
                }
                marker.spawnOptions?.forEach((point, alternate) => {
                    result.push({key: `${key}-alternate-${alternate}`, kind: 'alarm', group, index, marker, pickup,
                        alternate, primaryKey, label: label + ' · Alternate ' + (alternate + 1), point, data: point})
                })
            }
        }
    }
    return result
}

const selectedShape = () => shapes.find(({key}) => key === selectedKey)
const footprintOf = ([x,,z,width,,depth]) => [x,z,width,depth]
const shapeIndices = (shape) => shape.volume ? propertyIndices.box : propertyIndices[shape.kind] ?? propertyIndices.region

function requestDraw() {
    if (drawFrame !== null) return
    drawFrame = requestAnimationFrame(() => {
        drawFrame = null
        paintMapPlan(canvas, extent, layout, shapes, selectedShape(), gesture?.candidate, shapes.length === 0 && tool === 'select')
    })
}

function fitCanvas() {
    const bounds = viewport.getBoundingClientRect()
    const fit = Math.max(96, Math.floor(Math.min(bounds.width, bounds.height) - 50))
    extent = Math.round(fit * zoomLevels[zoomIndex])
    const pixels = Math.round(Math.min(extent * Math.min(devicePixelRatio, 2), 4096))
    canvas.parentElement.style.setProperty('--map-extent', `${extent}px`)
    if (canvas.width !== pixels || canvas.height !== pixels) canvas.width = canvas.height = pixels
    requestDraw()
}

function setZoom(index) {
    if (index < 0 || index >= zoomLevels.length) return
    const frame = viewport.getBoundingClientRect()
    const centerX = (frame.left + frame.right) / 2
    const centerY = (frame.top + frame.bottom) / 2
    const before = canvas.getBoundingClientRect()
    const anchorX = (centerX - before.left) / before.width
    const anchorY = (centerY - before.top) / before.height
    zoomIndex = index
    fitCanvas()
    const after = canvas.getBoundingClientRect()
    viewport.scrollBy(after.left + anchorX * after.width - centerX, after.top + anchorY * after.height - centerY)
    byId('zoom-fit').textContent = index ? `${zoomLevels[index] * 100}%` : 'Fit'
    byId('zoom-out').disabled = index === 0
    byId('zoom-in').disabled = index === zoomLevels.length - 1
}

function setTool(next) {
    tool = next
    for (const button of toolButtons) button.setAttribute('aria-pressed', String(button.dataset.tool === tool))
    alternateButton.setAttribute('aria-pressed', String(tool === 'alternate'))
    targetButton.setAttribute('aria-pressed', String(tool === 'furniture-target'))
    canvas.toggleAttribute('data-drawing', tool !== 'select')
    canvas.style.cursor = ''
    const choice = tools[tool]
    let help = 'Select an object to move it. Drag the corner to resize.'
    if (choice?.kind === 'alternate') help = 'Click the map to place an alternate. Esc cancels.'
    else if (choice?.kind === 'furniture-target') help = 'Click in line with the furniture to place its door target. Esc cancels.'
    else if (choice?.kind === 'alarm') help = markerSelect.value === 'deliver'
        ? 'Place the delivery destination, then drag its linked pickup to the item location.'
        : 'Click to place the selected marker. Objectives activate in placement order.'
    else if (choice?.kind === 'spawn') help = `Click to place ${choice.label}. Enter places it at the center.`
    else if (choice) help = `Drag to draw ${choice.label}. Click or press Enter for a preset size.`
    byId('tool-help').textContent = help
    requestDraw()
}

function renderSelection() {
    const selected = selectedShape()
    const label = byId('selection-name')
    label.textContent = selected?.label ?? 'Select an object on the map or in the list.'
    label.toggleAttribute('data-selected', Boolean(selected))
    inspector.hidden = !selected
    const hasSpawnOptions = selected?.marker && supportsSpawnOptions(selected.group, selected.marker)
    byId('spawn-options').hidden = !hasSpawnOptions
    if (hasSpawnOptions) {
        const count = selected.marker.spawnOptions?.length ?? 0
        const kind = selected.group === 'objectives' ? 'pickup location' : 'spawn location'
        byId('spawn-option-count').textContent = count
            ? `${count + 1} ${kind}s · 1 primary and ${count} ${count === 1 ? 'alternate' : 'alternates'}`
            : `1 ${kind} · Primary`
    }
    const furnitureSelected = selected?.group === 'furniture'
    byId('furniture-target').hidden = !furnitureSelected
    if (furnitureSelected) {
        const {position, barricadePosition: target} = selected.marker
        byId('furniture-target-coordinates').textContent = selected.furnitureTarget
            ? `Furniture starts at X ${position[0]} / Z ${position[1]}`
            : target ? `Door target at X ${target[0]} / Z ${target[1]}` : 'No door target'
        targetButton.textContent = target ? 'Move door target' : 'Place door target'
    }
    if (selected) {
        const alternate = selected.alternate !== undefined
        byId('remove-object').textContent = selected.furnitureTarget ? 'Clear door target'
            : alternate ? 'Delete alternate' : selected.marker?.kind === 'deliver' ? 'Delete delivery stage' : 'Delete object'
        const indices = shapeIndices(selected)
        for (const field of propertyFields) {
            const name = field.dataset.field
            let value = selected.data[indices[name]]
            if (name === 'y' && selected.kind === 'spawn') value = layout.spawnHeights?.[selected.team][selected.index]
            if (name === 'name') value = selected.name
            if (name === 'item') value = alternate ? undefined : selected.marker?.item
            if (name === 'rotation') value = selected.rotation
            if (name === 'span') value = selected.marker?.width
            if (name === 'axis') value = selected.furnitureTarget ? undefined : selected.marker?.orientation
            field.hidden = value === undefined
            if (!field.hidden) field.firstElementChild.value = value
        }
    }
    if (objectList.value !== (selectedKey ?? '')) objectList.value = selectedKey ?? ''
    requestDraw()
}

function refreshChecks() {
    byId('canvas-title').textContent = layout.title.trim() || 'Untitled map'
    const size = layout.size.toLocaleString()
    byId('map-dimensions').textContent = `${size} × ${size} units`
    byId('file-name').textContent = mapId ? `${mapId}.layout.json` : ''
    const issues = validateLayout(layout, mapId)
    const summary = byId('check-summary')
    summary.textContent = issues.length ? `${issues.length} ${issues.length === 1 ? 'issue' : 'issues'} to fix` : 'Ready to export'
    summary.toggleAttribute('data-ready', issues.length === 0)
    byId('export-map').disabled = issues.length > 0
    byId('issues').replaceChildren(...issues.map((message) => {
        const item = document.createElement('li')
        item.textContent = message
        return item
    }))
}

function refreshLayout() {
    shapes = getShapes()
    objectList.replaceChildren(...shapes.map(({key, label}) => new Option(label, key)))
    objectList.hidden = shapes.length === 0
    byId('no-objects').hidden = !objectList.hidden
    byId('object-count').textContent = shapes.length
    renderSelection()
    refreshChecks()
}

function showFileStatus(message, error = false) {
    const status = byId('file-status')
    status.textContent = message
    status.toggleAttribute('data-error', error)
}

function markDirty() {
    if (layout.volumes) {
        for (const team of Object.keys(TEAM_LABELS)) {
            const primary = layout.volumes[team][0]
            layout.buyZones[team] = primary ? footprintOf(primary) : null
        }
        layout.sites.forEach((site,i) => { site.area = footprintOf(layout.volumes.sites[i]) })
    }
    dirty = true
    showFileStatus('Unsaved changes')
}

function replaceLayout(next, id, message) {
    layout = next
    mapId = id
    selectedKey = gesture = null
    titleField.value = next.title
    idField.value = id
    sizeField.value = next.size
    dirty = false
    setTool('select')
    setZoom(0)
    refreshLayout()
    showFileStatus(message)
}

const canReplaceLayout = () => !dirty || window.confirm('Replace this map? Export any changes you want to keep first.')

async function openLayout(read, id, message) {
    const request = ++pendingLoad
    try {
        const next = parseLayout(await read())
        if (request === pendingLoad && canReplaceLayout()) replaceLayout(next, id, message)
    } catch (error) {
        if (request === pendingLoad) showFileStatus(error.message, true)
    }
}

function downloadLayout() {
    try {
        const {filename, json} = exportLayout(layout, mapId)
        const url = URL.createObjectURL(new Blob([json], {type: 'application/json'}))
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        showFileStatus(`Download requested for ${filename}. Copy it to www/resources/map to playtest.`)
    } catch (error) {
        showFileStatus(error.message, true)
    }
}

function selectShape(shape) {
    selectedKey = shape?.key ?? null
    renderSelection()
}

function deleteSelection() {
    const shape = selectedShape()
    if (!shape) return
    if (tool === 'alternate' || tool === 'furniture-target') setTool('select')
    if (shape.furnitureTarget) delete shape.marker.barricadePosition
    else if (shape.alternate !== undefined) shape.marker.spawnOptions.splice(shape.alternate, 1)
    else if (shape.kind === 'box') layout.boxes.splice(shape.index, 1)
    else if (shape.kind === 'site') {
        layout.sites.splice(shape.index, 1)
        layout.volumes?.sites.splice(shape.index, 1)
    }
    else if (shape.kind === 'alarm') layout.zombieAlarm[shape.group].splice(shape.index, 1)
    else if (shape.kind === 'spawn') {
        layout.spawns[shape.team].splice(shape.index, 1)
        layout.spawnHeights?.[shape.team].splice(shape.index,1)
    } else if (shape.volume) layout.volumes[shape.team].splice(shape.index,1)
    else layout.buyZones[shape.team] = null
    selectedKey = shape.primaryKey ?? null
    markDirty()
    refreshLayout()
}

function changeProperty(event) {
    const shape = selectedShape()
    const field = event.target
    if (!shape || !field.name) return
    const value = field.type === 'number' ? field.valueAsNumber : field.value
    if (field.type === 'number' && !Number.isSafeInteger(value)) {
        renderSelection()
        showFileStatus('Enter a whole number for this property.', true)
        return
    }
    if (shape.kind === 'alarm' && field.name === 'name') shape.marker.label = value
    else if (field.name === 'item') shape.marker.item = value
    else if (field.name === 'span') shape.marker.width = value
    else if (field.name === 'axis') shape.marker.orientation = value
    else if (field.name === 'name') layout.sites[shape.index].name = value
    else if (field.name === 'rotation') layout.spawnRotations[shape.team] = value
    else if (field.name === 'y' && shape.kind === 'spawn') layout.spawnHeights[shape.team][shape.index] = value
    else shape.data[shapeIndices(shape)[field.name]] = value
    markDirty()
    refreshLayout()
}

const clamp = (value, min, max) => Math.max(min, Math.min(value, max))
const snap = (value) => Math.round(value / (Number(snapField.value) || 1)) * (Number(snapField.value) || 1)
const gridPoint = (point) => point.map((value) => clamp(snap(value), 0, layout.size))
const unitsForPixels = (pixels) => pixels * layout.size / extent

function pointerPoint(event) {
    const rect = canvas.getBoundingClientRect()
    return [(event.clientX - rect.left) * layout.size / rect.width, (rect.bottom - event.clientY) * layout.size / rect.height]
}

function objectAt([x, z]) {
    const radius = unitsForPixels(9)
    for (let index = shapes.length - 1; index >= 0; index--) {
        const shape = shapes[index]
        if (shape.point) {
            const dx = Math.abs(x - shape.point[0])
            const dz = Math.abs(z - shape.point[1])
            if (Math.hypot(dx, dz) <= radius) return shape
            if (shape.furnitureTarget) {
                const [width, depth] = furnitureFootprint(shape.marker)
                if (dx <= width / 2 && dz <= depth / 2) return shape
            }
        } else {
            const [left, bottom, width, depth] = shape.area
            if (x >= left && x <= left + width && z >= bottom && z <= bottom + depth) return shape
        }
    }
    return null
}

function atResizeCorner(shape, [x, z]) {
    if (!shape?.area) return false
    const [left, bottom, width, depth] = shape.area
    const radius = unitsForPixels(9)
    return Math.abs(left + width - x) <= radius && Math.abs(bottom + depth - z) <= radius
}

function alignFurnitureTarget([startX, startZ], [x, z]) {
    return Math.abs(x - startX) >= Math.abs(z - startZ) ? [x, startZ] : [startX, z]
}

function placementAt(choice, start, end) {
    const [x, z] = gridPoint(start)
    if (choice.kind === 'furniture-target') {
        const origin = selectedShape()?.marker?.position
        return origin ? alignFurnitureTarget(origin, [x, z]) : [x, z]
    }
    if (['spawn', 'alarm', 'alternate'].includes(choice.kind)) return [x, z]
    const [endX, endZ] = gridPoint(end)
    const [presetWidth, presetDepth] = choice.size
    const width = Math.min(layout.size, Math.abs(endX - x) || (endZ !== z && choice.material === 'wall' ? presetDepth : presetWidth))
    const depth = Math.min(layout.size, Math.abs(endZ - z) || presetDepth)
    return [clamp(Math.min(x, endX), 0, layout.size - width), clamp(Math.min(z, endZ), 0, layout.size - depth), width, depth]
}

function dragCandidate(active, point) {
    const [startX, startZ] = active.start
    if (active.choice) return placementAt(active.choice, active.start, point)
    const dx = snap(point[0] - startX)
    const dz = snap(point[1] - startZ)
    const [x, z, width, depth] = active.shape.area ?? active.shape.point
    if (active.resize) return [x, z, clamp(width + dx, 1, layout.size - x), clamp(depth + dz, 1, layout.size - z)]
    if (active.shape.point) {
        const point = [clamp(x + dx, 0, layout.size), clamp(z + dz, 0, layout.size)]
        return active.shape.furnitureTarget ? alignFurnitureTarget(active.shape.marker.position, point) : point
    }
    return [clamp(x + dx, 0, layout.size - width), clamp(z + dz, 0, layout.size - depth), width, depth]
}

function addShape(choice, geometry) {
    if (choice.kind === 'furniture-target') {
        const parent = selectedShape()
        if (parent?.group !== 'furniture') return
        parent.marker.barricadePosition = geometry
        selectedKey = `furniture-${parent.index}-target`
        setTool('select')
    } else if (choice.kind === 'alternate') {
        const parent = selectedShape()
        if (!parent?.marker || !supportsSpawnOptions(parent.group, parent.marker)) return
        const options = parent.marker.spawnOptions ??= []
        selectedKey = `${parent.group}-${parent.index}-alternate-${options.length}`
        options.push(geometry)
        setTool('select')
    } else if (choice.kind === 'box') {
        const [x, z, width, depth] = geometry
        selectedKey = 'box-' + layout.boxes.length
        layout.boxes.push([x, 0, z, width, choice.height, depth, choice.material])
    } else if (choice.kind === 'site') {
        const names = new Set(layout.sites.map(({name}) => name))
        const name = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((letter) => !names.has(letter)) ?? String(layout.sites.length + 1)
        selectedKey = 'site-' + layout.sites.length
        layout.sites.push({name, area: geometry})
        if (layout.volumes) {
            const [x,z,w,d] = geometry
            layout.volumes.sites.push([x,0,z,w,20,d])
        }
    } else if (choice.kind === 'alarm') {
        const kind = markerSelect.value
        const alarm = layout.zombieAlarm ??= {}
        const objective = Object.hasOwn(ALARM_OBJECTIVES, kind)
        const furnishing = Object.hasOwn(ALARM_FURNITURE, kind)
        const group = objective ? 'objectives' : furnishing ? 'furniture' : kind === 'barricade' ? 'barricades' : 'supplies'
        const markers = alarm[group] ??= []
        const marker = kind === 'barricade' ? {orientation: 'x', width: 320} : {kind}
        if (objective) marker.label = ALARM_OBJECTIVES[kind]
        if (furnishing) marker.orientation = 'x'
        if (kind === 'deliver') {
            marker.item = 'Package'
            const offset = Math.min(400, Math.ceil(layout.size / 2))
            marker.pickup = [geometry[0] < layout.size / 2 ? geometry[0] + offset : geometry[0] - offset, geometry[1]]
            setTool('select')
        }
        selectedKey = group + '-' + markers.length
        markers.push({...marker, position: geometry})
    } else if (choice.kind === 'spawn') {
        const points = layout.spawns[choice.team]
        selectedKey = `${choice.team}-spawn-${points.length}`
        points.push(geometry)
        layout.spawnHeights?.[choice.team].push(0)
    } else {
        selectedKey = choice.team + '-zone'
        layout.buyZones[choice.team] = geometry
        if (layout.volumes) {
            const [x,z,w,d] = geometry
            layout.volumes[choice.team][0] = [x,0,z,w,190,d]
        }
    }
    markDirty()
    refreshLayout()
}

function applyGeometry(shape, geometry) {
    const previous = shape.area ?? shape.point
    if (geometry.every((value, index) => previous[index] === value)) return
    const indices = shapeIndices(shape)
    const fields = geometry.length === 2 ? ['x', 'z'] : ['x', 'z', 'width', 'depth']
    for (const [index, field] of fields.entries()) shape.data[indices[field]] = geometry[index]
    markDirty()
    refreshLayout()
}

canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || gesture) return
    canvas.focus({preventScroll: true})
    const start = pointerPoint(event)
    const choice = tools[tool]
    if (choice) {
        gesture = {id: event.pointerId, start, choice}
    } else {
        const selected = selectedShape()
        const resize = atResizeCorner(selected, start)
        const shape = resize ? selected : objectAt(start)
        selectShape(shape)
        if (!shape) return
        gesture = {id: event.pointerId, start, shape, resize}
    }
    canvas.setPointerCapture(event.pointerId)
    event.preventDefault()
})

canvas.addEventListener('pointermove', (event) => {
    const point = pointerPoint(event)
    const [x, z] = gridPoint(point)
    byId('coordinates').textContent = `X ${x} / Z ${z}`
    if (gesture?.id === event.pointerId) {
        gesture.candidate = dragCandidate(gesture, point)
        requestDraw()
    } else if (tool === 'select') {
        canvas.style.cursor = atResizeCorner(selectedShape(), point) ? 'nesw-resize' : objectAt(point) ? 'move' : ''
    }
})

canvas.addEventListener('pointerup', (event) => {
    if (gesture?.id !== event.pointerId) return
    const active = gesture
    gesture = null
    if (active.choice) addShape(active.choice, dragCandidate(active, active.candidate ? pointerPoint(event) : active.start))
    else if (active.candidate) applyGeometry(active.shape, dragCandidate(active, pointerPoint(event)))
    requestDraw()
})

canvas.addEventListener('lostpointercapture', (event) => {
    if (gesture?.id === event.pointerId) {
        gesture = null
        requestDraw()
    }
})
canvas.addEventListener('pointerleave', () => byId('coordinates').textContent = 'X — / Z —')
canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && tools[tool]) {
        const center = [layout.size / 2, layout.size / 2]
        addShape(tools[tool], placementAt(tools[tool], center, center))
    } else if (event.key === 'Delete' && selectedKey) {
        deleteSelection()
    } else if (event.key === 'Escape') {
        const placingLinkedPoint = tool === 'alternate' || tool === 'furniture-target'
        gesture = null
        setTool('select')
        if (!placingLinkedPoint) selectShape(null)
    } else return
    event.preventDefault()
})

for (const button of toolButtons) button.addEventListener('click', () => setTool(button.dataset.tool))
objectList.addEventListener('change', () => {
    setTool('select')
    selectShape(shapes.find(({key}) => key === objectList.value))
})
inspector.addEventListener('change', changeProperty)
inspector.addEventListener('submit', (event) => {
    event.preventDefault()
    document.activeElement.blur()
})
byId('remove-object').addEventListener('click', deleteSelection)
alternateButton.addEventListener('click', () => {
    const shape = selectedShape()
    if (!shape?.marker || !supportsSpawnOptions(shape.group, shape.marker)) return
    setTool(tool === 'alternate' ? 'select' : 'alternate')
    if (tool === 'alternate') canvas.focus()
})
targetButton.addEventListener('click', () => {
    if (selectedShape()?.group !== 'furniture') return
    setTool(tool === 'furniture-target' ? 'select' : 'furniture-target')
    if (tool === 'furniture-target') canvas.focus()
})
byId('zoom-out').addEventListener('click', () => setZoom(zoomIndex - 1))
byId('zoom-in').addEventListener('click', () => setZoom(zoomIndex + 1))
byId('zoom-fit').addEventListener('click', () => setZoom(0))

titleField.addEventListener('input', () => {
    layout.title = titleField.value
    markDirty()
    refreshChecks()
})
idField.addEventListener('input', () => {
    mapId = idField.value.trim()
    markDirty()
    refreshChecks()
})
sizeField.addEventListener('change', () => {
    const nextSize = sizeField.valueAsNumber
    if (!Number.isSafeInteger(nextSize) || nextSize < 1) {
        sizeField.value = layout.size
        showFileStatus('Enter a positive, whole-number map size.', true)
        return
    }
    layout.size = nextSize
    markDirty()
    refreshChecks()
    requestDraw()
})

byId('new-map').addEventListener('click', () => {
    if (!canReplaceLayout()) return
    pendingLoad++
    replaceLayout(createBlankLayout(), 'untitled', 'New map')
})
byId('open-layout').addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', () => {
    const file = fileInput.files[0]
    fileInput.value = ''
    if (!file) return
    const name = file.name.replace(/(?:\.layout)?\.json$/i, '').toLowerCase()
    const id = isLayoutMapName(name) && name !== 'default' ? name : 'untitled'
    openLayout(() => file.text(), id, `Opened ${file.name}`)
})
for (const [id, title] of [['depot', 'Freight Depot'], ['relay', 'Relay Station'], ['switchyard', 'Switchyard'], ['infirmary', 'Mercy Infirmary']]) {
    byId('load-' + id).addEventListener('click', () => openLayout(async () => {
        const response = await fetch(`./resources/map/${id}.layout.json`, {cache: 'no-cache'})
        if (!response.ok) throw new Error('Could not open ' + title + '.')
        return response.text()
    }, id + '-copy', 'Opened a copy of ' + title))
}
byId('export-map').addEventListener('click', downloadLayout)
window.addEventListener('beforeunload', (event) => {
    if (!dirty) return
    event.preventDefault()
    event.returnValue = true
})

replaceLayout(layout, mapId, '')
new ResizeObserver(fitCanvas).observe(viewport)
