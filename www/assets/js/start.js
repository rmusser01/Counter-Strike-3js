import {Game} from "./Game.js";
import {HUD} from "./Hud.js";
import {Control} from "./Control.js";
import {World} from "./World.js";
import {loadMapDefinition} from './MapLayout.js'
import {loadWeaponCatalog} from './WeaponCatalog.js'
import Stats from "../threejs/Stats.js";
import {Setting} from "./Setting.js";
import {PlayerAction} from "./PlayerAction.js";
import {PointerLockControls} from "three/addons/controls/PointerLockControls.js";

let launching = false

export async function launchGame(canvasParent, elementHud, settingString, joinUrl, showLobbyStatus = null) {
    if (launching) throw new Error("Game already launched")

    const url = new URL(joinUrl.trim())
    const loginCode = url.searchParams.get('code')
    let mapName = url.searchParams.get('map')
    if (!loginCode || url.username || url.password || !url.hostname) throw new Error("Invalid join URL")
    const setting = new Setting(settingString)

    launching = true
    let rollback
    try {
        let Connector
        if (url.protocol === 'ws:' || url.protocol === 'wss:') {
            Connector = (await import("./WebSocketConnector.js")).WebSocketConnector
            url.searchParams.delete('code')
            url.searchParams.delete('map')
            url.hash = ''
        } else if (url.protocol === 'udp:' && window.gameUdp && Number(url.port) > 0) {
            Connector = (await import("./UdpSocketConnector.js")).UdpSocketConnector
        } else {
            throw new Error("Use ws:// or wss:// in the browser, or udp:// with a port in the desktop app")
        }

        const world = new World()
        const hud = new HUD()
        const stats = setting.shouldShowFps() ? new Stats() : null
        const game = new Game(world, hud, stats)
        const action = new PlayerAction(game, hud)
        const control = new Control(game, action)
        const connector = new Connector(game)
        rollback = () => connector.close()
        if (showLobbyStatus && !mapName) {
            mapName = await connector.reserveLobbyMap(url, !setting.shouldMatchServerFps())
            showLobbyStatus(`Loading map “${mapName}”…`)
        }
        const [map] = await Promise.all([loadMapDefinition(mapName), loadWeaponCatalog()])
        const alarm = url.pathname.startsWith('/play/zombie-alarm/')
        const canvas = await world.init(map, setting, alarm)

        const lifecycle = new AbortController()
        let pointerLock, frameId, loginTimeout
        let ended = false
        const stop = () => {
            if (ended) return
            ended = true
            clearTimeout(loginTimeout)
            cancelAnimationFrame(frameId)
            lifecycle.abort()
            connector.close()
            if (pointerLock?.isLocked) pointerLock.unlock()
            pointerLock?.dispose()
            world.dispose()
        }
        rollback = () => {
            stop()
            canvas.remove()
        }

        const onLobbyStatus = showLobbyStatus ? (message) => {
            clearTimeout(loginTimeout)
            showLobbyStatus(message)
        } : undefined
        const login = map.name === 'default' ? `login ${loginCode}` : `login-map ${map.name} ${loginCode}`
        connector.connect(url, login, control, onLobbyStatus)
        pointerLock = new PointerLockControls(world.getCamera(), canvasParent)
        pointerLock.pointerSpeed = setting.getSensitivity()
        hud.injectDependency(game)
        hud.createHud(elementHud, map, setting, alarm)
        control.init(canvasParent, pointerLock, setting, lifecycle.signal, elementHud.querySelector('#scoreboard'))
        game.setDependency(pointerLock, setting, action)
        const captureButton = elementHud.querySelector('#mouse-capture button')
        const captureStatus = elementHud.querySelector('#mouse-capture-status')
        const captureHint = captureStatus.textContent
        const captureFailed = () => {
            if (!ended) captureStatus.textContent = 'Couldn’t capture the mouse. Try again.'
        }
        const captureMouse = async () => {
            if (!game.canCaptureMouse()) return
            if (typeof canvasParent.requestPointerLock !== 'function') {
                captureStatus.textContent = 'Mouse capture is unavailable in this browser.'
                return
            }
            captureStatus.textContent = captureHint
            try {
                await canvasParent.requestPointerLock()
            } catch {
                captureFailed()
            }
        }
        const inputListeners = {signal: lifecycle.signal}
        canvas.addEventListener('click', captureMouse, inputListeners)
        captureButton.addEventListener('click', captureMouse, inputListeners)
        canvasParent.ownerDocument.addEventListener('pointerlockchange', () => hud.updateMouseCapture(), inputListeners)
        canvasParent.ownerDocument.addEventListener('pointerlockerror', captureFailed, inputListeners)
        canvasParent.appendChild(canvas)
        showLobbyStatus?.('Connecting to lobby…')

        const statsParent = elementHud.querySelector('#fps-stats')
        if (stats) {
            stats.dom.style.position = 'inherit'
            statsParent.appendChild(stats.dom)
        }

        loginTimeout = setTimeout(() => game.end('The server did not answer the login request.'), 15000)
        game.onEnd((message, matchComplete) => {
            if (ended) return
            stop()
            showLobbyStatus?.(null)
            hud.updateMouseCapture()
            if (game.isDeathmatch() && matchComplete) {
                hud.showDeathmatchResult(message, () => window.location.reload())
                return
            }
            hud.showScore()
            alert("Game ended: " + message)
            window.location.reload()
        })
        game.onReady((options) => {
            clearTimeout(loginTimeout)
            const serverMap = options.map ?? 'default'
            if (serverMap !== map.name) {
                game.end(`The server is running '${serverMap}'. Join with map=${serverMap}.`)
                return
            }
            showLobbyStatus?.(null)
            connector.startInputClock?.(control, options.tickMs)
            if (showLobbyStatus) connector.enableTeamVoice(elementHud, world.getAudioContext(), setting)
            if (setting.shouldMatchServerFps()) return
            const renderStats = stats ? new Stats() : null
            if (renderStats) {
                renderStats.dom.style.position = 'inherit'
                statsParent.appendChild(renderStats.dom)
            }
            function render() {
                renderStats?.begin()
                game.renderFrame()
                renderStats?.end()
                frameId = requestAnimationFrame(render)
            }
            frameId = requestAnimationFrame(render)
        })

        setting.addUpdateCallback('sensitivity', (newValue) => pointerLock.pointerSpeed = parseFloat(newValue))
        setting.addUpdateCallback('volume', (newValue) => world.volume = parseFloat(newValue))
        window.addEventListener('pagehide', stop, {once: true, signal: lifecycle.signal})
    } catch (error) {
        rollback?.()
        launching = false
        throw error
    }
}
