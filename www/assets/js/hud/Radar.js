import * as THREE from 'three'
import {Color, InventorySlot} from "../Enums.js";
import {Utils} from "../Utils.js";

export class Radar {
    #game
    #image
    #canvas
    #ctx
    #rayCaster
    #camera
    #frustum
    #projection = new THREE.Matrix4()
    #bodyBounds = new THREE.Box3()
    #bodyHit = new THREE.Vector3()
    #spottedPlayerIds = {}
    #scale
    #scaleFont
    #zoom
    #keepCentered
    #mapSize
    #mapCenter
    #mapPixels
    #borderPadding
    constructor(canvas, mapImage, mapSize, game) {
        this.#game = game
        this.#mapSize = mapSize
        this.#image = mapImage
        this.#canvas = canvas
        this.#ctx = this.#canvas.getContext('2d')

        this.#rayCaster = new THREE.Raycaster()
        this.#rayCaster.firstHitOnly = true
        this.#rayCaster.layers.set(Utils.LAYER_WORLD)
        this.#camera = new THREE.PerspectiveCamera(70, 2, 1, 99999)
        this.#camera.rotation.reorder('YXZ')
        this.#camera.matrixAutoUpdate = false
        this.#frustum = new THREE.Frustum()

        this.#mapCenter = Math.round(mapSize.radarImgBoundary / 2)
        this.#mapPixels = canvas.width
        this.#scale = Math.round(canvas.width / mapSize.radarImgBoundary * 1000) / 1000
        this.#scaleFont = Math.ceil(this.#scale * 30)
    }

    setZoom(zoom, keepCentered) {
        this.#zoom = zoom
        this.#keepCentered = keepCentered
        this.#borderPadding = keepCentered || zoom > 3 ? 0 : Math.ceil(
            (4 - Math.min(3, zoom)) * (this.#mapSize.radarImgBoundary / 11)
        );
    }

    update(myTeamPlayers, idSpectator, spectatorRotationHorizontal, bombPosition, hostageRescue, alarmField, barricades) {
        const ctx = this.#ctx
        const canvas = this.#canvas
        const size = this.#mapPixels
        const displayPixels = Math.round(canvas.clientWidth * (globalThis.devicePixelRatio || 1))
        if (displayPixels > 0 && canvas.width !== displayPixels) canvas.width = canvas.height = displayPixels
        this.#spottedPlayerIds = {}
        ctx.resetTransform()
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.save()
        ctx.scale(canvas.width / size, canvas.height / size)

        // Apply the view before drawing so the radar never copies its own backing surface.
        const spectator = myTeamPlayers.find(player => player.getId() === idSpectator && player.isAlive())
        if (spectator) {
            const {min, max} = this.#mapSize.boundary
            const {x, z} = spectator.data.position
            const viewX = THREE.MathUtils.clamp(x, min[0] + this.#borderPadding, max[0] - this.#borderPadding)
            const viewZ = THREE.MathUtils.clamp(z, min[1] + this.#borderPadding, max[1] - this.#borderPadding)
            ctx.translate(size / 2, size / 2)
            ctx.rotate(-spectatorRotationHorizontal * Math.PI / 180)
            ctx.scale(this.#zoom, this.#zoom)
            ctx.translate((this.#mapCenter - viewX) * this.#scale - size / 2, (viewZ - this.#mapCenter) * this.#scale - size / 2)
        }
        ctx.beginPath()
        ctx.rect(0, 0, size, size)
        ctx.clip()
        ctx.drawImage(this.#image, 0, 0, size, size)
        ctx.translate(0, size)
        ctx.scale(this.#scale, this.#scale)
        if (hostageRescue) this.#drawExtraction(hostageRescue.extraction, ctx)
        myTeamPlayers.forEach((player) => {
            if (!player.isAlive()) {
                return
            }
            if (player === spectator) {
                ctx.lineWidth = 12 * this.#scaleFont
                ctx.strokeStyle = "#462b02"
            } else {
                ctx.lineWidth = 10 * this.#scaleFont
                ctx.strokeStyle = "#70a670"
            }
            ctx.fillStyle = "#" + Color[player.data.color].toString(16).padStart(6, '0')

            ctx.beginPath()
            ctx.arc(player.data.position.x, -player.data.position.z, 60 * this.#scaleFont, 0, 2 * Math.PI)
            ctx.fill()

            ctx.beginPath()
            ctx.arc(player.data.position.x, -player.data.position.z, 62 * this.#scaleFont, 0, 2 * Math.PI)
            ctx.stroke()

            if (undefined !== player.data.slots[InventorySlot.SLOT_BOMB]) {
                const {x, z} = player.data.position
                bombPosition = {x: x + 55, z: z + 55}
            }
            this.#checkEnemySpotted(player, ctx)
        })
        if (bombPosition) {
            ctx.beginPath()
            ctx.fillStyle = "#FF1100"
            ctx.arc(bombPosition.x, -bombPosition.z, 42 * this.#scaleFont, 0, 2 * Math.PI)
            ctx.fill()
        }

        if (hostageRescue) this.#drawHostages(hostageRescue.hostages, ctx)
        if (alarmField) this.#drawAlarmField(alarmField, ctx)
        for (const {position: {x, z}, state, orientation, width} of barricades ?? []) {
            if (state === 'broken') continue
            ctx.fillStyle = state === 'boarded' ? '#c68b60' : '#9b8576'
            const depth = 15 * this.#scaleFont
            const [w, h] = orientation === 'x' ? [width, depth] : [depth, width]
            ctx.fillRect(x - w / 2, -z - h / 2, w, h)
        }
        ctx.restore()
    }

    #drawExtraction(extraction, ctx) {
        ctx.lineWidth = 9 * this.#scaleFont
        ctx.strokeStyle = '#62e5cf'
        ctx.fillStyle = 'rgba(69, 193, 170, 0.38)'
        for (const {x, z, width, depth} of extraction) {
            ctx.fillRect(x, -z - depth, width, depth)
            ctx.strokeRect(x, -z - depth, width, depth)
        }
    }

    #drawHostages(hostages, ctx) {
        const radius = 54 * this.#scaleFont
        ctx.lineWidth = 7 * this.#scaleFont
        ctx.strokeStyle = '#211e21'
        ctx.fillStyle = '#ffc76d'
        for (const {rescued, position: {x, z}} of hostages) {
            if (rescued) continue
            ctx.beginPath()
            ctx.moveTo(x, -z - radius)
            ctx.lineTo(x + radius, -z)
            ctx.lineTo(x, -z + radius)
            ctx.lineTo(x - radius, -z)
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
        }
    }

    #drawAlarmField({objective, supplies = []}, ctx) {
        if (!this.#game.playerMe.isAttacker()) {
            const size = 20 * this.#scaleFont
            for (const {kind, position} of supplies) {
                ctx.fillStyle = {medkit: '#f7827a', smg: '#a8c4eb', shotgun: '#b9a7eb'}[kind] ?? '#d7aa57'
                ctx.fillRect(position.x - size / 2, -position.z - size / 2, size, size)
            }
        }
        if (!objective) return
        if (objective.kind === 'deliver') {
            this.#drawAlarmMarker(objective.destination, '#66e1cd', ctx)
            if (objective.carrierId == null) this.#drawAlarmMarker(objective.pickup, '#ffc369', ctx)
            return
        }
        const color = {power: '#f5b951', radio: '#74d8ec', extract: '#9ae5b3'}[objective.kind] ?? '#f3eee0'
        this.#drawAlarmMarker(objective.position, color, ctx)
    }

    #drawAlarmMarker({x, z}, color, ctx) {
        const size = 45 * this.#scaleFont
        ctx.fillStyle = color
        ctx.strokeStyle = '#172227'
        ctx.lineWidth = 8 * this.#scaleFont
        ctx.beginPath()
        ctx.moveTo(x, -z - size)
        ctx.lineTo(x + size, -z)
        ctx.lineTo(x, -z + size)
        ctx.lineTo(x - size, -z)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
    }

    #checkEnemySpotted(myTeamPlayer, ctx) {
        const matePosition = myTeamPlayer.getSightPositionThreeVector()
        this.#camera.position.set(matePosition.x, matePosition.y, matePosition.z)
        this.#camera.rotation.set(Utils.serverVerticalRotationToThreeRadian(myTeamPlayer.data.look.vertical), Utils.serverHorizontalRotationToThreeRadian(myTeamPlayer.data.look.horizontal), 0)
        this.#camera.zoom = Utils.scopeLevelToZoom(myTeamPlayer.data.scopeLevel)
        this.#camera.aspect = (myTeamPlayer.data.scopeLevel === 0) ? 2 : 1
        this.#camera.updateMatrix()
        this.#camera.updateMatrixWorld()
        this.#camera.updateProjectionMatrix()
        this.#frustum.setFromProjectionMatrix(this.#projection.multiplyMatrices(this.#camera.projectionMatrix, this.#camera.matrixWorldInverse))

        this.#game.getEnemyPlayers(myTeamPlayer).forEach((player) => {
            if (!player.isAlive() || this.#spottedPlayerIds[player.getId()]) {
                return
            }
            const target = player.getSightPositionThreeVector()
            if (!this.#frustum.containsPoint(target)) {
                return
            }

            const direction = target.sub(matePosition)
            this.#rayCaster.far = direction.length()
            this.#rayCaster.set(matePosition, direction.normalize())
            if (this.#game.intersectWorld(this.#rayCaster).length || this.#playerBlocksSight(myTeamPlayer, player)) return

            ctx.fillStyle = "#FF0000"
            ctx.beginPath()
            ctx.arc(player.data.position.x, -player.data.position.z, 60 * this.#scaleFont, 0, 2 * Math.PI)
            ctx.fill()
            this.#spottedPlayerIds[player.getId()] = true
        })
    }

    #playerBlocksSight(observer, target) {
        // Use the server's 60-unit body radius and 10-unit distance from the eyes to the top of the head.
        const {ray, far} = this.#rayCaster
        return this.#game.players.some((player) => {
            if (player === observer || player === target || !player.isAlive()) return false
            const {x, y, z} = player.data.position
            this.#bodyBounds.min.set(x - 60, y, -z - 60)
            this.#bodyBounds.max.set(x + 60, y + player.data.sight + 10, -z + 60)
            return ray.intersectBox(this.#bodyBounds, this.#bodyHit) !== null && ray.origin.distanceToSquared(this.#bodyHit) < far * far
        })
    }
}
