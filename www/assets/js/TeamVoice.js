import {Action, ColorNames} from './Enums.js'

// 24 ms of 16 kHz mono PCM fits in the game socket's 960-byte message limit.
const samplesPerFrame = 384
const voiceRate = 16000

export class TeamVoice {
    #listeners = new AbortController()
    #held = null
    #module
    #muted = new Set()
    #playing = new Map()
    #teammates = 0
    #side

    constructor(hud, game, context, setting, send) {
        this.game = game
        this.context = context
        this.setting = setting
        this.send = send
        const panel = document.createElement('aside')
        panel.id = 'team-voice'
        panel.hidden = true
        panel.setAttribute('aria-label', 'Team voice')
        panel.innerHTML = '<details><summary>Team voice</summary><div data-mutes></div></details><button type="button">Hold to talk</button><span role="status"></span>'
        hud.append(panel)
        this.panel = panel
        this.status = panel.querySelector('[role=status]')
        this.button = panel.querySelector('button')
        const binds = setting.getBinds()
        const key = Object.keys(binds).find((code) => binds[code] === Action.TEAM_VOICE)
        if (key) this.button.textContent = 'Hold ' + key.replace(/^(Key|Digit)/, '') + ' to talk'

        const options = {signal: this.#listeners.signal}
        const release = () => this.#release()
        window.addEventListener('keydown', (event) => {
            if (event.code === 'Escape') release()
            const shortcut = !document.pointerLockElement && (event.altKey || event.metaKey || event.ctrlKey)
            if (event.repeat || shortcut || panel.closest('[hidden]')
                || binds[event.code] !== Action.TEAM_VOICE || event.target.closest?.('input, select, textarea, [contenteditable=true]')) return
            event.preventDefault()
            this.#press()
        }, options)
        window.addEventListener('keyup', (event) => {
            if (binds[event.code] === Action.TEAM_VOICE) release()
        }, {...options, capture: true})
        this.button.addEventListener('pointerdown', (event) => {
            if (event.button !== 0) return
            event.preventDefault()
            this.button.setPointerCapture(event.pointerId)
            this.#press()
        }, options)
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.button.addEventListener(type, release, options)
        this.button.addEventListener('keydown', (event) => {
            if (event.code === 'Space' || event.code === 'Enter') {
                event.preventDefault()
                event.stopPropagation()
                if (!event.repeat) this.#press()
            }
        }, options)
        this.button.addEventListener('keyup', (event) => {
            if (event.code === 'Space' || event.code === 'Enter') release()
        }, options)
        panel.addEventListener('mousedown', (event) => event.stopPropagation(), options)
        this.button.addEventListener('blur', release, options)
        window.addEventListener('blur', release, options)
        document.addEventListener('visibilitychange', () => { if (document.hidden) release() }, options)
        document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) release() }, options)
        // A listener can unlock playback with a gesture without granting mic access.
        const resume = () => { if (context.state === 'suspended') context.resume().catch(() => {}) }
        window.addEventListener('pointerdown', resume, options)
        window.addEventListener('keydown', resume, options)
    }

    syncTeam() {
        const me = this.game.playerMe
        let teammates = 0
        for (const player of this.game.players) {
            if (player && player !== me && !player.data.isBot && player.isAttacker() === me.isAttacker()) {
                teammates |= 1 << player.getId()
            }
        }
        this.setTeam(me.isAttacker(), teammates, id => ColorNames[this.game.players[id].data.color] ?? 'player')
    }

    setTeam(attacker, teammates, playerName) {
        if (this.#teammates === teammates && this.#side === attacker) return
        this.#release()
        this.#side = attacker
        this.#teammates = teammates
        for (const id of this.#playing.keys()) this.#silence(id)
        this.panel.hidden = !teammates
        const list = this.panel.querySelector('[data-mutes]')
        list.replaceChildren()
        for (let id = 0; id < 32; id++) {
            if (!(teammates & (1 << id))) continue
            const label = document.createElement('label')
            const mute = document.createElement('input')
            mute.type = 'checkbox'
            mute.checked = this.#muted.has(id)
            mute.onchange = () => {
                if (mute.checked) {
                    this.#muted.add(id)
                    this.#silence(id)
                } else this.#muted.delete(id)
            }
            label.append(mute, 'Mute ' + playerName(id) + ' (#' + id + ')')
            list.append(label)
        }
    }

    async #press() {
        if (this.#held || !this.#teammates || document.hidden) return
        if (!navigator.mediaDevices?.getUserMedia || !this.context.audioWorklet) {
            this.status.textContent = 'Microphone needs HTTPS or localhost in a supported browser.'
            return
        }
        const press = {}
        this.#held = press
        this.status.textContent = 'Opening microphone…'
        try {
            this.context.resume().catch(() => {})
            const stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: true}})
            if (this.#held !== press) {
                stream.getTracks().forEach((track) => track.stop())
                return
            }
            press.stream = stream
            this.#module ??= this.context.audioWorklet.addModule(new URL('./VoiceCapture.js', import.meta.url)).catch((error) => {
                this.#module = undefined
                throw error
            })
            await this.#module
            if (this.#held !== press) return
            press.source = this.context.createMediaStreamSource(stream)
            press.node = new AudioWorkletNode(this.context, 'team-voice-capture', {numberOfOutputs: 0})
            press.node.port.onmessage = ({data}) => {
                if (this.#held !== press) return
                new DataView(data).setUint16(0, Number(this.#side), true)
                this.send(data)
            }
            stream.getAudioTracks()[0].onended = () => { if (this.#held === press) this.#release() }
            press.source.connect(press.node)
            this.status.textContent = 'Talking to team'
        } catch (error) {
            if (this.#held !== press) return
            this.#release()
            this.status.textContent = error.name === 'NotAllowedError' ? 'Allow microphone access to talk.' : 'Microphone unavailable. Try again.'
        }
    }

    #release() {
        const press = this.#held
        if (!press) return
        this.#held = null
        press.stream?.getTracks().forEach((track) => track.stop())
        press.source?.disconnect()
        if (press.node) {
            press.node.port.postMessage('stop')
            press.node.port.close()
            press.node.disconnect()
        }
        this.status.textContent = ''
    }

    receive(frame) {
        if (frame.byteLength !== 2 + samplesPerFrame * 2 || this.context.state !== 'running') return
        const id = new DataView(frame).getUint16(0, true)
        if (id >= 32 || !(this.#teammates & (1 << id)) || this.#muted.has(id)) return
        const now = this.context.currentTime
        const speaker = this.#playing.get(id) ?? {next: 0, sources: new Set()}
        if (speaker.next > now + 0.15) return
        const buffer = this.context.createBuffer(1, samplesPerFrame, voiceRate)
        const channel = buffer.getChannelData(0)
        const pcm = new Int16Array(frame, 2)
        const scale = this.setting.getMasterVolume() / (100 * 32768)
        for (let i = 0; i < channel.length; i++) channel[i] = pcm[i] * scale
        const source = this.context.createBufferSource()
        source.buffer = buffer
        source.connect(this.context.destination)
        source.onended = () => {
            speaker.sources.delete(source)
            source.disconnect()
        }
        const when = speaker.next >= now ? speaker.next : now + 0.035
        speaker.next = when + buffer.duration
        speaker.sources.add(source)
        this.#playing.set(id, speaker)
        source.start(when)
    }

    #silence(id) {
        const speaker = this.#playing.get(id)
        if (!speaker) return
        for (const source of speaker.sources) source.stop()
        this.#playing.delete(id)
    }

    close() {
        this.#listeners.abort()
        this.#release()
        for (const id of this.#playing.keys()) this.#silence(id)
        this.panel.remove()
    }
}
