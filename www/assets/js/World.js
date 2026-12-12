import * as THREE from 'three'
import * as Enum from "./Enums.js"
import {RGBELoader} from "three/addons/loaders/RGBELoader.js"
import {ModelRepository} from "./ModelRepository.js"
import {HostageRescueView} from "./HostageRescueView.js"
import {ZombieAlarmView} from "./ZombieAlarmView.js"
import {ZombieAlarmCharacters, createZombieClaws} from "./ZombieAlarmCharacters.js"
import {SoftwareFramePacer} from "./SoftwareFramePacer.js"
import {SoftwarePlayerModels} from "./SoftwarePlayerModels.js"
import {SoftwareMapGeometry} from "./SoftwareMapGeometry.js"
import {Utils} from "./Utils.js"

const MAX_DECALS = 128

export class World {
    #scene
    #camera
    #renderer
    #softwareFrames
    #softwarePlayers
    #softwareMap
    #resize
    #soundListener
    #audioLoader
    #audioBuffers = new Map()
    #modelRepository
    #raycaster
    #mapMeshes = []
    #decals = []
    #cache = {}
    #smokes = new Map()
    #smokeTransform = new THREE.Object3D()
    #ownedResources = new WeakMap()
    #plantedBomb
    #hostageRescue
    #zombieAlarm
    #zombieAlarmCharacters
    #zombieAlarmVision
    #zombieClaws
    #zombieClawStrike = null
    volume = 30

    constructor() {
        this.#audioLoader = new THREE.AudioLoader()
        this.#modelRepository = new ModelRepository()
        this.#raycaster = new THREE.Raycaster()
    }

    async init(map, setting) {
        const scene = new THREE.Scene()
        scene.name = 'MainScene'
        scene.background = new THREE.Color(map.layout ? 0xcbdde7 : 0xdadada)

        const camera = new THREE.PerspectiveCamera(setting.getFieldOfView(), window.innerWidth / window.innerHeight, 1, 19999)
        camera.rotation.reorder("YXZ")
        const listener = new THREE.AudioListener()
        const povItem = new THREE.Group()
        povItem.name = 'pov-item'
        povItem.scale.setScalar(.7)
        povItem.scale.x *= (setting.hasWeaponInRightHand() ? 1 : -1)
        povItem.position.x = (setting.hasWeaponInRightHand() ? 8 : -8)
        povItem.position.z = -12
        povItem.position.y = -14
        camera.add(listener, povItem)
        this.#soundListener = listener

        const preferPerformance = setting.shouldPreferPerformance()
        const renderer = new THREE.WebGLRenderer({
            powerPreference: 'high-performance',
            antialias: !preferPerformance,
        })
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.CineonToneMapping
        renderer.toneMappingExposure = setting.getExposure()
        const gl = renderer.getContext()
        const rendererInfo = preferPerformance && gl.getExtension('WEBGL_debug_renderer_info')
        const backend = rendererInfo ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL) : ''
        const softwareRendering = /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(backend)
        if (softwareRendering && !setting.shouldMatchServerFps()) this.#softwareFrames = new SoftwareFramePacer(gl)
        this.#resize = () => {
            const {innerWidth: width, innerHeight: height} = window
            camera.aspect = width / height
            camera.updateProjectionMatrix()
            // Software rasterization shares CPU time with the local game server.
            if (softwareRendering) renderer.setPixelRatio(Math.min(0.5, 640 / Math.max(width, height)))
            renderer.setSize(width, height)
        }
        this.#resize()
        if (!preferPerformance) {
            new RGBELoader().load('./resources/img/kloofendal_48d_partly_cloudy_puresky_1k.hdr', (texture) => {
                texture.mapping = THREE.EquirectangularReflectionMapping
                texture.toneMapped = true
                if (!this.#zombieAlarm) scene.background = texture
                scene.environment = texture
                scene.environmentIntensity = this.#zombieAlarm ? 0.24 : 0.5
                scene.backgroundRotation.set(0, 1.2, 0)
                scene.environmentRotation.set(0, 0.9, 0)
            })
            renderer.shadowMap.enabled = true
            renderer.shadowMap.type = THREE.VSMShadowMap
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
        }

        this.#scene = scene
        this.#camera = camera
        this.#renderer = renderer
        this.volume = setting.getMasterVolume()

        const anisotropy = Math.min(setting.getAnisotropicFiltering(), renderer.capabilities.getMaxAnisotropy())
        try {
            const [, players] = await Promise.all([
                this.#modelRepository.init(scene, renderer, map),
                softwareRendering ? SoftwarePlayerModels.load() : null,
            ])
            this.#softwarePlayers = players
            scene.traverse((object) => {
                if (!object.isMesh) return
                if (object.layers.isEnabled(Utils.LAYER_WORLD)) {
                    this.#mapMeshes.push(object)
                }
                const materials = Array.isArray(object.material) ? object.material : [object.material]
                for (const material of materials) {
                    if (material.map) material.map.anisotropy = anisotropy
                }
            })
            if (softwareRendering) {
                this.#modelRepository.prepareSoftwareRenderer(renderer, scene)
                this.#softwareMap = new SoftwareMapGeometry(this.#mapMeshes)
            }
        } catch (error) {
            renderer.dispose()
            throw error
        }
        window.addEventListener('resize', this.#resize)
        return renderer.domElement
    }

    dispose() {
        this.updateHostageRescue(null)
        this.#zombieAlarm?.dispose()
        this.#zombieAlarmCharacters?.dispose()
        this.#zombieClaws?.dispose()
        window.removeEventListener('resize', this.#resize)
        this.#softwareFrames?.dispose()
        this.#softwarePlayers?.dispose()
        this.#softwareMap?.dispose()
        this.#renderer.dispose()
    }

    createPlayerMe() {
        const me = new THREE.Object3D()
        const sight = new THREE.Object3D()
        sight.name = 'sight'
        sight.add(this.getCamera())
        const figure = new THREE.Group()
        figure.name = 'figure'
        me.add(sight, figure)

        // FIXME spawn into more interesting warmup place, like some credits area, walls with actual map of map, etc.
        //      if client also implement moving and shooting warmup aim arena would be cool (some place with random spawning targets to warmup aim)
        me.position.y = 9999
        me.position.z = -9999

        this.#scene.add(me)
        return me
    }

    spawnPlayer(player, isOpponent) {
        const mesh = this.#modelRepository.getPlayer(player.getColorIndex(), isOpponent)
        this.#softwarePlayers?.track(mesh)
        const sight = new THREE.Object3D()
        sight.name = 'sight'
        mesh.add(sight)
        mesh.rotation.reorder("YXZ")
        this.#scene.add(mesh)

        player.set3DObject(mesh)
        player.setAnimations(this.#modelRepository.getPlayerAnimation())
    }

    updatePlayerOutfit(player, useOpponentOutfit, zombieAlarmRole = null, fatigue = null) {
        const mesh = player.get3DObject()
        if (zombieAlarmRole) {
            this.#zombieAlarmCharacters ??= new ZombieAlarmCharacters()
            this.#zombieAlarmCharacters.outfit(mesh, zombieAlarmRole, fatigue)
        } else {
            this.#modelRepository.updatePlayerOutfit(mesh, useOpponentOutfit)
        }
    }

    spawnBomb(position) {
        this.destroyObject(this.#plantedBomb)
        const bomb = this.getModelForItem({id: Enum.ItemId.Bomb})
        this.#scene.add(bomb)
        bomb.position.set(position.x, position.y, -position.z)
        this.#plantedBomb = bomb
    }

    updateHostageRescue(rescue, viewPlayerId) {
        if (!rescue) {
            this.#hostageRescue?.dispose()
            this.#hostageRescue = undefined
            return
        }

        this.#hostageRescue ??= new HostageRescueView(this.#scene, rescue.extraction)
        this.#hostageRescue.update(rescue.hostages, viewPlayerId)
    }

    updateZombieAlarm(field, zombieVision, barricades, spots, furniture, payloadHolder) {
        if (!this.#zombieAlarm) {
            this.#zombieAlarm = new ZombieAlarmView(this.#scene)
            this.#scene.background = new THREE.Color()
            this.#scene.fog = new THREE.Fog(0x273743, 700, 4100)
            this.#scene.environmentIntensity = 0.24
            this.#scene.traverse((object) => {
                if (object.isDirectionalLight) {
                    object.color.setHex(0xc3d3de)
                    object.intensity = 1.32
                } else if (object.isHemisphereLight || object.isAmbientLight) {
                    object.color.setHex(0x91aabd)
                    object.intensity = 1.05
                }
            })
        }
        if (this.#zombieAlarmVision !== zombieVision) {
            this.#zombieAlarmVision = zombieVision
            const sky = zombieVision ? 0x3d5149 : 0x273743
            this.#scene.background.setHex(sky)
            this.#scene.fog.color.setHex(sky)
            this.#scene.fog.far = zombieVision ? 5150 : 4100
        }
        this.#zombieAlarm.update(field, barricades, spots, furniture, payloadHolder)
    }

    showZombieClaws(carrier) {
        if (!this.#zombieClaws) {
            this.#zombieClaws = createZombieClaws()
            this.#camera.getObjectByName('pov-item').add(this.#zombieClaws.group)
        }
        this.#zombieClaws.setCarrier(carrier)
        this.#zombieClaws.group.visible = true
    }

    strikeWithZombieClaws() {
        this.#zombieClawStrike = performance.now()
    }

    spawnGrenade(item, radius) {
        const grenade = new THREE.Group()
        const model = this.getModelForItem(item).getObjectByName('item')
        grenade.add(model)
        if (item.slot === Enum.InventorySlot.SLOT_GRENADE_FLASH) {
            const geometry = this.loadCache(`flash-collider-${radius}`, () => new THREE.SphereGeometry(radius, 32, 20))
            const material = this.loadCache('flash-collider-material', () => new THREE.MeshBasicMaterial())
            const collider = new THREE.Mesh(geometry, material)
            collider.name = 'collider'
            collider.visible = false
            grenade.add(collider)
        }
        this.#scene.add(grenade)
        return grenade
    }

    getModelForItem(item) {
        const model = this.#modelRepository.getModelForItem(item)
        model.name = `item-${item.id}`
        return model
    }

    getScene() {
        return this.#scene
    }

    itemAttack(player, item, isSpectator) {
        const sparkFeedbackSlots = [Enum.InventorySlot.SLOT_PRIMARY, Enum.InventorySlot.SLOT_SECONDARY, Enum.InventorySlot.SLOT_TASER]
        if (sparkFeedbackSlots.includes(item.slot)) {
            let spark
            if (isSpectator) {
                spark = player.get3DObject().getObjectByName('pov-item')?.getObjectByName(`item-${item.id}`)?.getObjectByName('pov-spark')
            } else {
                spark = player.get3DObject().getObjectByName('hand')?.getObjectByName('spark')
            }
            if (spark) {
                const mesh = this.#modelRepository.getPlayerHitMesh()
                mesh.material = mesh.material.clone()
                this.#ownedResources.set(mesh, [mesh.material])
                mesh.material.color.set(item.slot === Enum.InventorySlot.SLOT_TASER ? 0x71e1e4 : 0xe6ce8c)
                mesh.scale.setScalar((item.slot === Enum.InventorySlot.SLOT_PRIMARY ? 12 : 8) * (isSpectator ? 0.85 : 1))
                spark.add(mesh)
                setTimeout(() => this.destroyObject(mesh), isSpectator ? 40 : 70)
            }
        }
    }

    itemDropped(item) {
        const dropItem = this.getModelForItem(item)
        dropItem.visible = true
        this.#scene.add(dropItem)
        return dropItem
    }

    loadCache(index, loadCallback) {
        if (this.#cache[index] === undefined) {
            this.#cache[index] = loadCallback()
        }

        return this.#cache[index]
    }

    spawnFlame(position, size, height) {
        const coneDetail = Utils.randomInt(5, 7)
        const lightnessValue = Utils.randomInt(30, 80)
        const geometry = this.loadCache(`flame-geo-c-${coneDetail}`, () => new THREE.ConeGeometry(1, 1, coneDetail))
        const material = this.loadCache(`flame-mat-${lightnessValue}`, () => new THREE.MeshPhongMaterial({
            color: new THREE.Color(`hsl(53, 100%, ${lightnessValue}%, 1)`)
        }))

        let mesh = new THREE.Mesh(geometry, material)
        mesh.scale.set(size, height, size)
        mesh.castShadow = false
        mesh.receiveShadow = true

        mesh.position.set(position.x, position.y + (height / 2), -1 * position.z)
        mesh.rotation.x = Utils.randomInt(-10, 10) / 100
        mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.random() * 6.28)

        this.#scene.add(mesh)
        return mesh
    }

    initSmoke(smokeId, size, maxPartCount) {
        if (!Number.isSafeInteger(maxPartCount) || maxPartCount <= 0 || this.#smokes.has(smokeId)) {
            return
        }
        const capacity = Math.min(maxPartCount, 4096)
        const geometry = this.loadCache('smoke-column', () => new THREE.CylinderGeometry(0.9, 1, 1, 12))
        const mesh = new THREE.InstancedMesh(geometry, this.#modelRepository.getSmokeMaterial(), capacity)
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        mesh.count = 0
        mesh.frustumCulled = false
        this.#ownedResources.set(mesh, [mesh])
        this.#smokes.set(smokeId, {mesh, size, capacity})
        this.#scene.add(mesh)
    }

    spawnSmoke(position, height, smokeId) {
        const smoke = this.#smokes.get(smokeId)
        if (!smoke || smoke.fadeStep || smoke.mesh.count >= smoke.capacity) {
            return
        }
        const {mesh, size} = smoke
        const offset = Math.max(2, Math.ceil(size / 4))
        const columnHeight = Math.max(1, height - Utils.randomInt(0, offset))
        const transform = this.#smokeTransform
        transform.position.set(position.x, position.y + columnHeight / 2, -position.z)
        transform.scale.set(size, columnHeight, size)
        transform.rotation.y = Math.random() * Math.PI * 2
        transform.updateMatrix()
        mesh.setMatrixAt(mesh.count++, transform.matrix)
        mesh.instanceMatrix.needsUpdate = true
    }

    fadeSmoke(smokeId) {
        const smoke = this.#smokes.get(smokeId)
        if (!smoke) {
            return true
        }
        smoke.fadeStep ??= Math.max(1, Math.ceil(smoke.mesh.count / 50))
        smoke.mesh.count = Math.max(0, smoke.mesh.count - smoke.fadeStep)
        if (smoke.mesh.count > 0) {
            return false
        }
        this.destroyObject(smoke.mesh)
        this.#smokes.delete(smokeId)
        return true
    }

    intersectWorld(raycaster) {
        const hits = raycaster.intersectObjects(this.#mapMeshes, false)
        if (this.#zombieAlarm) raycaster.intersectObject(this.#zombieAlarm.getRoot(), true, hits)
        return hits
    }

    bulletWallHit(origin, hitPosition, item) {
        const rayHit = new THREE.Vector3(hitPosition.x, hitPosition.y, -hitPosition.z)
        const rayDirection = rayHit.clone().sub(new THREE.Vector3(origin.x, origin.y, -origin.z)).normalize()
        rayHit.addScaledVector(rayDirection, -50) // offset a bit back to give raycaster more space to match server-client geometry

        this.#raycaster.near = 1
        this.#raycaster.far = 100
        this.#raycaster.layers.set(Utils.LAYER_WORLD)
        this.#raycaster.set(rayHit, rayDirection)
        const intersects = this.intersectWorld(this.#raycaster)
        if (intersects.length === 0) {
            return
        }

        const radius = (item.slot === Enum.InventorySlot.SLOT_PRIMARY ? 1.8 : (item.slot === Enum.InventorySlot.SLOT_SECONDARY ? 1.5 : 1.1))
        const hit = new THREE.Mesh(
            this.loadCache(`bulletHit-wc-${radius}`, () => new THREE.CylinderGeometry(radius, radius, 2, 8, 1)),
            new THREE.MeshBasicMaterial({color: new THREE.Color(`hsl(23, 24%, ${Math.random() * 18}%, 1)`)}),
        )
        this.#ownedResources.set(hit, [hit.material])
        hit.position.copy(rayHit)
        hit.lookAt(intersects[0].point)
        hit.rotateX(Utils.degreeToRadian(90))
        hit.rotateY(Math.random() * 6.28)
        hit.translateY(intersects[0].distance)

        this.#scene.add(hit)
        this.#decals.push(hit)
        if (this.#decals.length > MAX_DECALS) {
            this.destroyObject(this.#decals.shift())
        }
    }

    bulletPlayerHit(position, wasHeadshot) {
        const hit = this.#modelRepository.getPlayerHitMesh()
        hit.material = hit.material.clone()
        this.#ownedResources.set(hit, [hit.material])
        hit.material.color.set(wasHeadshot ? 0x11784b : 0x5061A4)
        hit.position.set(position.x, position.y, -position.z)

        this.#scene.add(hit)
        setTimeout(() => this.destroyObject(hit), 100)
    }

    clearDecals() {
        this.#decals.forEach((item) => this.destroyObject(item))
        this.#decals = []
    }

    reset() {
        this.clearDecals()
        this.#zombieAlarm?.update(null)
        this.#zombieClawStrike = null
        this.destroyObject(this.#plantedBomb)
        this.#plantedBomb = undefined
        for (const {mesh} of this.#smokes.values()) {
            this.destroyObject(mesh)
        }
        this.#smokes.clear()
    }

    destroyObject(object) {
        if (!object) {
            return
        }
        object.removeFromParent()
        for (const resource of this.#ownedResources.get(object) ?? []) {
            resource.dispose()
        }
        this.#ownedResources.delete(object)
    }

    playSound(soundName, position, inPlayerHead, refDistance = 1) {
        let loading = this.#audioBuffers.get(soundName)
        if (!loading) {
            loading = this.#audioLoader.loadAsync('./resources/sound/' + soundName)
            this.#audioBuffers.set(soundName, loading)
            loading.catch((error) => {
                this.#audioBuffers.delete(soundName)
                console.warn('Could not load sound', soundName, error)
            })
        }

        loading.then((buffer) => {
            const sound = new THREE.PositionalAudio(this.#soundListener)
            sound.setVolume(this.volume)
            sound.setRefDistance(refDistance)
            if (inPlayerHead) {
                sound.position.y = -20
                this.#camera.add(sound)
            } else {
                sound.position.set(position.x, position.y, -position.z)
                this.#scene.add(sound)
            }
            sound.setBuffer(buffer)
            sound.play()
            sound.source.addEventListener('ended', () => {
                sound.disconnect()
                sound.gain.disconnect()
                sound.removeFromParent()
            }, {once: true})
        }, () => {})
    }

    render(simulationMs) {
        if (this.#softwareFrames && !this.#softwareFrames.ready(performance.now(), simulationMs)) return
        this.#softwarePlayers?.update(this.#camera, this.#scene.fog, this.#renderer.domElement.height)
        this.#softwareMap?.update(this.#camera, this.#scene.fog)
        this.#zombieAlarm?.orientSpots(this.#camera)
        this.#zombieAlarm?.animateFurniture()
        if (this.#zombieClaws?.group.visible) {
            const claws = this.#zombieClaws.group
            const elapsed = this.#zombieClawStrike === null ? 220 : performance.now() - this.#zombieClawStrike
            const strike = Math.sin(Math.PI * Math.min(1, elapsed / 220))
            claws.position.set(7 * strike, 11 * strike, -21 * strike)
            claws.rotation.set(-0.09 * strike, 0.1 * strike, 0.16 * strike)
        }
        this.#renderer.render(this.#scene, this.#camera)
        this.#softwareFrames?.submitted()
    }

    updateCameraZoom(zoomLevel) {
        this.#camera.zoom = zoomLevel
        this.#camera.updateProjectionMatrix()
    }

    getCamera() {
        return this.#camera
    }

    getAudioContext() {
        return this.#soundListener.context
    }

}
