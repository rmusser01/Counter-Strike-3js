import {BOX_COLORS, isLayoutMapName} from './MapLayoutFormat.js'

export const TEAM_LABELS = {attackers: 'Attacker', defenders: 'Defender'}
export const ALARM_OBJECTIVES = {power: 'Restore power', radio: 'Transmit the signal', extract: 'Reach extraction', deliver: 'Deliver the item'}
export const ALARM_SUPPLIES = {ammo: 'Ammo', medkit: 'Medkit', smg: 'Compact SMG', shotgun: 'Pump shotgun'}
export const ALARM_FURNITURE = {cabinet: [160, 90, 225], table: [212, 104, 112], sofa: [230, 106, 105]}

export function furnitureFootprint({kind, orientation}) {
    const [long, short] = ALARM_FURNITURE[kind]
    return orientation === 'x' ? [long, short] : [short, long]
}

export function createBlankLayout() {
    return {
        title: 'Untitled map',
        size: 6000,
        spawns: {attackers: [], defenders: []},
        spawnRotations: {attackers: 0, defenders: 180},
        buyZones: {attackers: null, defenders: null},
        sites: [],
        boxes: [],
    }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isIntegerTuple = (value, length) => Array.isArray(value) && value.length === length
    && value.every(Number.isSafeInteger)

export function supportsSpawnOptions(group, marker) {
    return group === 'supplies' || (group === 'objectives' && marker.kind === 'deliver')
}

function spawnOptionsIssue(group, marker) {
    if (!Object.hasOwn(marker, 'spawnOptions')) return null
    if (!supportsSpawnOptions(group, marker)) return 'Only supplies and delivery pickups can have spawn options.'
    if (!Array.isArray(marker.spawnOptions) || !marker.spawnOptions.every((point) => isIntegerTuple(point, 2))) {
        return 'Spawn options need a list of whole-number coordinate pairs.'
    }
    return null
}

function furnitureTargetIssue(group, marker) {
    if (!Object.hasOwn(marker, 'barricadePosition')) return null
    if (group !== 'furniture') return 'Only furniture can have a door target.'
    if (!isIntegerTuple(marker.barricadePosition, 2)) return 'Door target coordinates need a pair of whole numbers.'
    return null
}

export function parseLayout(json) {
    let layout
    try {
        layout = JSON.parse(json, (key, value) => {
            if (!key.isWellFormed() || (typeof value === 'string' && !value.isWellFormed())) {
                throw new Error('Map text contains an invalid Unicode character.')
            }
            return value
        })
    } catch (error) {
        if (error instanceof SyntaxError) throw new Error('The file contains invalid JSON.')
        throw error
    }
    if (!isObject(layout) || typeof layout.title !== 'string' || !Number.isSafeInteger(layout.size) || layout.size < 1) {
        throw new Error('A layout needs a title and a positive, whole-number map size.')
    }
    for (const [team, label] of Object.entries(TEAM_LABELS)) {
        const spawns = layout.spawns?.[team]
        if (!Array.isArray(spawns) || !spawns.every((point) => isIntegerTuple(point, 2))) {
            throw new Error(`${label} spawns need pairs of whole-number coordinates.`)
        }
        if (!Number.isSafeInteger(layout.spawnRotations?.[team])) {
            throw new Error(`${label} spawn facing needs a whole number of degrees.`)
        }
        const zone = layout.buyZones?.[team]
        if (zone !== null && !isIntegerTuple(zone, 4)) {
            throw new Error(`${label} buy zone needs four whole numbers for position and size.`)
        }
    }
    if (!Array.isArray(layout.sites) || !layout.sites.every((site) => isObject(site)
        && typeof site.name === 'string' && isIntegerTuple(site.area, 4))) {
        throw new Error('Bombsites need a label and four whole numbers for position and size.')
    }
    if (!Array.isArray(layout.boxes)) throw new Error('A layout needs an array of boxes.')
    layout.boxes.forEach((box, index) => {
        if (!Array.isArray(box) || box.length !== 7 || !isIntegerTuple(box.slice(0, 6), 6)) {
            throw new Error(`Box ${index + 1} needs six whole numbers for position and size.`)
        }
        if (typeof box[6] !== 'string' || !Object.hasOwn(BOX_COLORS, box[6])) {
            throw new Error(`Box ${index + 1} uses an unknown material.`)
        }
    })
    if (layout.polygons !== undefined) {
        if (!Array.isArray(layout.polygons) || !layout.polygons.every(face => Array.isArray(face) &&
            [3,4].includes(face.length) && face.every(vertex => isIntegerTuple(vertex, 3)))) {
            throw new Error('Map polygons need three or four whole-number XYZ vertices.')
        }
        if (layout.boundaryPolygons !== undefined && (!Array.isArray(layout.boundaryPolygons) ||
            !layout.boundaryPolygons.every(i => Number.isInteger(i) && i >= 0 && i < layout.polygons.length))) {
            throw new Error('Boundary polygons must refer to a face in the layout.')
        }
    }
    for (const team of Object.keys(TEAM_LABELS)) {
        if (layout.spawnHeights && !isIntegerTuple(layout.spawnHeights[team], layout.spawns[team].length)) {
            throw new Error('Each spawn needs a corresponding whole-number height.')
        }
    }
    if (layout.volumes !== undefined) {
        for (const group of ['attackers','defenders','sites']) {
            if (!Array.isArray(layout.volumes?.[group]) || !layout.volumes[group].every(v =>
                isIntegerTuple(v,6) && v.slice(3).every(n => n > 0))) throw new Error('Map volumes need XYZ positions and positive dimensions.')
        }
        if (layout.volumes.sites.length !== layout.sites.length) throw new Error('Each bombsite needs its corresponding volume.')
    }
    if (layout.zombieAlarm !== undefined) {
        const alarm = layout.zombieAlarm
        if (!isObject(alarm)) throw new Error('Zombie-Alarm markers must be grouped in an object.')
        for (const group of ['objectives', 'supplies', 'barricades', 'furniture']) {
            if (alarm[group] === undefined) continue
            if (!Array.isArray(alarm[group])) throw new Error(`Zombie-Alarm ${group} must be a list.`)
            for (const item of alarm[group]) {
                if (!isObject(item) || !isIntegerTuple(item.position, 2)) {
                    throw new Error(`Zombie-Alarm ${group} need pairs of whole-number coordinates.`)
                }
                if (group === 'objectives' && (!Object.hasOwn(ALARM_OBJECTIVES, item.kind) || typeof item.label !== 'string')) {
                    throw new Error('Each objective needs a supported kind and a label.')
                }
                if (group === 'supplies' && !Object.hasOwn(ALARM_SUPPLIES, item.kind)) throw new Error('Unknown supply kind.')
                if (group === 'objectives' && item.kind === 'deliver' && (typeof item.item !== 'string' || !isIntegerTuple(item.pickup, 2))) {
                    throw new Error('Deliveries need an item name and a pickup position.')
                }
                if (group === 'furniture' && (!Object.hasOwn(ALARM_FURNITURE, item.kind) || !['x', 'z'].includes(item.orientation))) {
                    throw new Error('Each furniture piece needs a supported kind and axis.')
                }
                if (group === 'barricades' && (!['x', 'z'].includes(item.orientation) || !Number.isSafeInteger(item.width))) {
                    throw new Error('Each barricade needs an axis and a whole-number span.')
                }
                const issue = spawnOptionsIssue(group, item) ?? furnitureTargetIssue(group, item)
                if (issue) throw new Error(issue)
            }
        }
    }
    return layout
}

const pointFits = (size, x, z) => x >= 0 && z >= 0 && x <= size && z <= size

function checkRegion(issues, label, size, [x, z, width, depth]) {
    if (width <= 0 || depth <= 0) {
        issues.push(`${label} needs a positive width and depth.`)
    } else if (!pointFits(size, x, z) || !pointFits(size, x + width, z + depth)) {
        issues.push(`${label} extends outside the map bounds.`)
    }
}

function footprintTouchesBox(boxes, left, bottom, right, top, height) {
    return boxes.some(([x, y, z, width, boxHeight, depth]) => y <= height && y + boxHeight >= 0
        && x <= right && x + width >= left && z <= top && z + depth >= bottom)
}

function checkFurnitureTarget(issues, layout, name, [x, z], [targetX, targetZ], dx, dz, height) {
    const label = name + ' door target'
    if (targetX === x && targetZ === z) {
        issues.push(label + ' must differ from its starting position.')
    } else if (targetX !== x && targetZ !== z) {
        issues.push(label + ' must align with the furniture on one axis.')
    } else if (!pointFits(layout.size, targetX - dx, targetZ - dz) || !pointFits(layout.size, targetX + dx, targetZ + dz)) {
        issues.push(label + ' extends outside the map bounds.')
    } else if (footprintTouchesBox(layout.boxes, Math.min(x, targetX) - dx, Math.min(z, targetZ) - dz,
        Math.max(x, targetX) + dx, Math.max(z, targetZ) + dz, height)) {
        issues.push(label + ' path overlaps a solid object.')
    }
}

export function validateLayout(layout, mapId) {
    const issues = []
    if (!isLayoutMapName(mapId) || mapId === 'default') {
        issues.push('Map ID must start with a lowercase letter and use letters, numbers, or hyphens. “default” is reserved.')
    }
    if (!layout.title.trim()) issues.push('Enter a map title.')
    else if (!layout.title.isWellFormed()) issues.push('The map title contains an invalid Unicode character.')
    for (const [team, label] of Object.entries(TEAM_LABELS)) {
        const spawns = layout.spawns[team]
        if (spawns.length === 0) issues.push(`Place at least one ${label.toLowerCase()} spawn.`)
        spawns.forEach(([x, z], index) => {
            if (!pointFits(layout.size, x, z)) issues.push(`${label} spawn ${index + 1} is outside the map bounds.`)
        })
        const zone = layout.buyZones[team]
        if (zone === null) issues.push(`Place the ${label.toLowerCase()} buy zone.`)
        else checkRegion(issues, `${label} buy zone`, layout.size, zone)
    }
    if (layout.sites.length === 0) issues.push('Place at least one bombsite.')
    layout.sites.forEach(({name, area}, index) => {
        if (!name.trim()) issues.push(`Enter a label for bombsite ${index + 1}.`)
        else if (!name.isWellFormed()) issues.push(`Bombsite ${index + 1} contains an invalid Unicode character.`)
        checkRegion(issues, `Bombsite ${name || index + 1}`, layout.size, area)
    })
    layout.boxes.forEach(([x, y, z, width, height, depth, style], index) => {
        const label = `${style === 'wall' ? 'Wall' : 'Cover'} ${index + 1}`
        checkRegion(issues, label, layout.size, [x, z, width, depth])
        if (y < 0 || height <= 0) issues.push(`${label} needs a nonnegative base height and a positive height.`)
    })
    const alarm = layout.zombieAlarm
    const solids = [...layout.boxes]
    const spawnPoints = []
    for (const [group, label] of [['objectives', 'Objective'], ['supplies', 'Supply'], ['barricades', 'Barricade'], ['furniture', 'Furniture']]) {
        for (const [i, item] of (alarm?.[group] ?? []).entries()) {
            const [x, z] = item.position
            const name = label + ' ' + (i + 1)
            const half = group === 'barricades' ? item.width / 2 : 0
            const [dx, dz] = group === 'furniture' ? furnitureFootprint(item).map(length => length / 2)
                : [item.orientation === 'x' ? half : 0, item.orientation === 'z' ? half : 0]
            if (!pointFits(layout.size, x - dx, z - dz) || !pointFits(layout.size, x + dx, z + dz)) {
                issues.push(name + ' extends outside the map bounds.')
            }
            const targetIssue = furnitureTargetIssue(group, item)
            if (targetIssue) issues.push(name + ' · ' + targetIssue)
            if (group === 'furniture') {
                const height = ALARM_FURNITURE[item.kind][2]
                if (footprintTouchesBox(solids, x - dx, z - dz, x + dx, z + dz, height)) {
                    issues.push(name + ' overlaps a solid object.')
                }
                if (!targetIssue && item.barricadePosition) {
                    checkFurnitureTarget(issues, layout, name, item.position, item.barricadePosition, dx, dz, height)
                }
                // A standing player has a 60-unit radius under the stock game rules.
                const blocksSpawn = ([sx, sz]) => Math.hypot(Math.max(0, Math.abs(sx - x) - dx),
                    Math.max(0, Math.abs(sz - z) - dz)) <= 60
                if (layout.spawns.attackers.some(blocksSpawn) || layout.spawns.defenders.some(blocksSpawn)) {
                    issues.push(name + ' needs room around player spawns.')
                }
                solids.push([x - dx, 0, z - dz, dx * 2, height, dz * 2])
            }
            if (group === 'objectives' && !item.label.trim()) issues.push(name + ' needs a label for players.')
            if (group === 'objectives' && item.kind === 'deliver') {
                if (!item.item.trim()) issues.push(name + ' needs an item name.')
                if (!pointFits(layout.size, ...item.pickup)) issues.push(name + ' pickup extends outside the map bounds.')
                if (item.pickup[0] === x && item.pickup[1] === z) issues.push(name + ' needs separate pickup and delivery locations.')
            }
            if (group === 'barricades' && (item.width < 121 || item.width > 470)) issues.push(name + ' needs a span from 121 to 470 units.')
            const spawnIssue = spawnOptionsIssue(group, item)
            if (spawnIssue) issues.push(name + ' · ' + spawnIssue)
            if (group === 'objectives') {
                const label = item.kind === 'deliver' ? name + ' destination' : name
                spawnPoints.push({label, point: item.position, randomized: false})
            }
            if (supportsSpawnOptions(group, item)) {
                const options = spawnIssue ? [] : item.spawnOptions ?? []
                const label = group === 'objectives' ? name + ' pickup' : name
                const point = group === 'objectives' ? item.pickup : item.position
                spawnPoints.push({label: label + ' primary', point, randomized: options.length > 0})
                options.forEach((option, index) => {
                    spawnPoints.push({label: label + ' alternate ' + (index + 1), point: option, randomized: true})
                })
            }
        }
    }
    const located = new Map()
    for (const {label, point: [x, z], randomized} of spawnPoints) {
        if (randomized) {
            if (!pointFits(layout.size, x, z)) issues.push(label + ' extends outside the map bounds.')
            else if (solids.some(([sx, sy, sz, width, height, depth]) =>
                sy <= 65 && sy + height >= 0 && sx <= x && x <= sx + width && sz <= z && z <= sz + depth
            )) issues.push(label + ' overlaps a solid object.')
        }
        const key = x + ',' + z
        const previous = located.get(key)
        if (previous && (randomized || previous.randomized)) {
            issues.push(label + ' uses the same location as ' + previous.label + '.')
        }
        if (!previous || (randomized && !previous.randomized)) located.set(key, {label, randomized})
    }
    return issues
}

export function exportLayout(layout, mapId) {
    const issues = validateLayout(layout, mapId)
    if (issues.length) throw new Error(issues[0])
    const json = JSON.stringify(layout, null, 4) + '\n'
    parseLayout(json)
    return {filename: `${mapId}.layout.json`, json}
}
