import {BOX_COLORS} from './MapLayoutFormat.js'
import {ALARM_SUPPLIES, furnitureFootprint} from './MapMakerLayout.js'

const boxFills = Object.fromEntries(Object.entries(BOX_COLORS).map(([style, color]) => [
    style, '#' + color.toString(16).padStart(6, '0'),
]))
const teamColors = {attackers: '#e1a075', defenders: '#75ccbb'}
const selectionColor = '#f5cf83'
const doorTargetColor = '#91d6bf'

function paintGrid(context, size, extent) {
    context.fillStyle = '#263432'
    context.fillRect(0, 0, extent, extent)

    const scale = extent / size
    const unit = 10 ** Math.floor(Math.log10(size / 6))
    const ratio = size / 6 / unit
    const step = Math.max(1, (ratio >= 5 ? 5 : ratio >= 2 ? 2 : 1) * unit)
    const minorStep = Math.max(1, step / 5)
    const drawLines = (spacing, color) => {
        context.beginPath()
        for (let value = spacing; value < size; value += spacing) {
            const pixel = Math.round(value * scale) + 0.5
            context.moveTo(pixel, 0)
            context.lineTo(pixel, extent)
            context.moveTo(0, extent - pixel)
            context.lineTo(extent, extent - pixel)
        }
        context.strokeStyle = color
        context.stroke()
    }
    if (minorStep * scale >= 6) drawLines(minorStep, '#303e3b')
    drawLines(step, '#43514c')
}

function screenArea([x, z, width, depth], scale, extent) {
    return [x * scale, extent - (z + depth) * scale, width * scale, depth * scale]
}

function paintRegion(context, shape, scale, extent) {
    if (shape.area[2] <= 0 || shape.area[3] <= 0) return
    const [x, y, width, height] = screenArea(shape.area, scale, extent)
    if (shape.kind === 'box') {
        context.fillStyle = boxFills[shape.material]
        context.fillRect(x, y, width, height)
        context.strokeStyle = 'rgba(235, 244, 229, 0.34)'
        context.strokeRect(x + 0.5, y + 0.5, Math.max(0, width - 1), Math.max(0, height - 1))
        return
    }

    const isSite = shape.kind === 'site'
    const color = isSite ? selectionColor : teamColors[shape.team]
    context.fillStyle = color + (isSite ? '2e' : '20')
    context.fillRect(x, y, width, height)
    context.strokeStyle = color
    context.setLineDash([5, 4])
    context.strokeRect(x, y, width, height)
    context.setLineDash([])

    if (width >= 23 && height >= 18) {
        context.fillStyle = color
        context.font = isSite ? '650 15px system-ui' : '600 10px system-ui'
        context.textAlign = 'left'
        context.textBaseline = 'top'
        context.fillText(isSite ? shape.name || '?' : 'BUY', x + 6, y + 4, width - 12)
    }
}

function paintSpawn(context, shape, scale, extent) {
    const [x, z] = shape.point
    const px = x * scale
    const py = extent - z * scale
    const radians = (shape.rotation % 360) * Math.PI / 180
    const color = teamColors[shape.team]
    context.lineWidth = 1.6
    context.strokeStyle = color
    context.beginPath()
    context.moveTo(px, py)
    context.lineTo(px + Math.sin(radians) * 11, py - Math.cos(radians) * 11)
    context.stroke()
    context.beginPath()
    context.arc(px, py, 3.7, 0, Math.PI * 2)
    context.fillStyle = color
    context.fill()
    context.lineWidth = 1
    context.strokeStyle = '#20312e'
    context.stroke()
}

function paintSelection(context, shape, scale, extent) {
    context.lineWidth = 2
    context.strokeStyle = selectionColor
    if (shape.point) {
        context.beginPath()
        context.arc(shape.point[0] * scale, extent - shape.point[1] * scale, 8, 0, Math.PI * 2)
        context.stroke()
        return
    }
    const [x, y, width, height] = screenArea(shape.area, scale, extent)
    context.strokeRect(x, y, width, height)
    context.fillStyle = selectionColor
    context.fillRect(Math.min(extent - 8, x + width - 4), Math.max(0, y - 4), 8, 8)
}

function paintAlarmLinks(context, marker, scale, extent) {
    const primary = marker.kind === 'deliver' ? marker.pickup : marker.position
    const targets = [...(marker.spawnOptions ?? [])]
    if (marker.kind === 'deliver') targets.push(marker.position)
    if (marker.barricadePosition) targets.push(marker.barricadePosition)
    context.strokeStyle = marker.barricadePosition ? doorTargetColor : marker.kind === 'deliver' ? '#ffd67a' : '#a5dbd0'
    context.setLineDash([4, 4])
    context.beginPath()
    for (const [x, z] of targets) {
        context.moveTo(primary[0] * scale, extent - primary[1] * scale)
        context.lineTo(x * scale, extent - z * scale)
    }
    context.stroke()
    context.setLineDash([])
}

export function paintMapPlan(canvas, extent, layout, shapes, selected, draft, showEmptyHelp) {
    const {size} = layout
    const context = canvas.getContext('2d')
    const ratio = canvas.width / extent
    const scale = extent / size
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.lineWidth = 1
    paintGrid(context, size, extent)
    if (layout.polygons) {
        const boundary = new Set(layout.boundaryPolygons)
        context.strokeStyle = '#778780'
        context.beginPath()
        for (const [i,face] of layout.polygons.entries()) {
            if (boundary.has(i)) continue
            face.forEach(([x,,z],index) => {
                if (index) context.lineTo(x*scale,extent-z*scale)
                else context.moveTo(x*scale,extent-z*scale)
            })
            context.closePath()
        }
        context.stroke()
    }

    if (selected?.marker?.kind === 'deliver' || selected?.marker?.spawnOptions?.length || selected?.marker?.barricadePosition) {
        paintAlarmLinks(context, selected.marker, scale, extent)
    }
    for (const shape of shapes) {
        if (shape.kind === 'alarm') {
            const x = shape.point[0] * scale
            const y = extent - shape.point[1] * scale
            const destination = shape.marker.kind === 'deliver' && !shape.pickup
            const color = shape.group === 'objectives' && !destination ? '#ffd67a' : '#a5dbd0'
            context.fillStyle = color
            if (shape.group === 'furniture') {
                const [w, d] = furnitureFootprint(shape.marker)
                const footprint = [x - w * scale / 2, y - d * scale / 2, w * scale, d * scale]
                if (shape.furnitureTarget) {
                    context.fillStyle = doorTargetColor + '26'
                    context.strokeStyle = doorTargetColor
                    context.fillRect(...footprint)
                    context.setLineDash([4, 3])
                    context.strokeRect(...footprint)
                    context.setLineDash([])
                } else {
                    context.fillStyle = '#bc9471'
                    context.fillRect(...footprint)
                }
            } else if (shape.group === 'barricades') {
                const horizontal = shape.marker.orientation === 'x'
                const span = shape.marker.width * scale
                context.fillRect(x - (horizontal ? span / 2 : 2), y - (horizontal ? 2 : span / 2), horizontal ? span : 4, horizontal ? 4 : span)
            } else {
                if (shape.alternate !== undefined) {
                    context.strokeStyle = color
                    context.strokeRect(x - 4, y - 4, 8, 8)
                    if (selected?.marker !== shape.marker) continue
                } else {
                    context.fillRect(x - 4, y - 4, 8, 8)
                }
                context.font = '600 11px system-ui'
                context.textAlign = 'left'
                context.textBaseline = 'middle'
                let caption = String(shape.index + 1)
                if (shape.alternate !== undefined) caption = 'Alt ' + (shape.alternate + 1)
                else if (shape.pickup) caption += ' · ' + shape.marker.item
                else if (shape.group === 'supplies') caption = ALARM_SUPPLIES[shape.marker.kind]
                context.fillText(caption, x + 7, y)
            }
        } else if (shape.kind === 'spawn') paintSpawn(context, shape, scale, extent)
        else paintRegion(context, shape, scale, extent)
    }
    if (selected) paintSelection(context, selected, scale, extent)
    if (draft) {
        context.strokeStyle = selectionColor
        context.fillStyle = '#f5cf8329'
        context.lineWidth = 1.5
        context.setLineDash([5, 4])
        if (draft.length === 2) {
            context.beginPath()
            context.arc(draft[0] * scale, extent - draft[1] * scale, 7, 0, Math.PI * 2)
            context.fill()
            context.stroke()
        } else {
            const area = screenArea(draft, scale, extent)
            context.fillRect(...area)
            context.strokeRect(...area)
        }
        context.setLineDash([])
    }

    context.fillStyle = '#bac9ba'
    context.font = '600 11px ui-monospace, monospace'
    context.textAlign = 'left'
    context.textBaseline = 'top'
    context.fillText('+Z', 8, 7)
    context.fillText('0', 8, extent - 18)
    context.textAlign = 'right'
    context.fillText('+X', extent - 8, extent - 18)
    if (showEmptyHelp) {
        context.fillStyle = '#dbe5d8'
        context.font = '600 14px system-ui'
        context.textAlign = 'center'
        context.textBaseline = 'middle'
        context.fillText('Choose a tool to start drawing', extent / 2, extent / 2, extent - 24)
    }
}
