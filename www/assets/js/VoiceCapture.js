class VoiceCapture extends AudioWorkletProcessor {
    constructor() {
        super()
        this.frame = new Int16Array(385) // Sender header followed by 384 voice samples.
        this.index = 1
        this.phase = this.sum = this.count = 0
        this.active = true
        this.port.onmessage = () => { this.active = false }
    }

    process(inputs) {
        if (!this.active) return false
        const channel = inputs[0]?.[0]
        if (!channel) return true
        for (const sample of channel) {
            this.sum += sample
            this.count++
            this.phase += 16000
            if (this.phase < sampleRate) continue
            this.phase -= sampleRate
            this.frame[this.index++] = Math.round(Math.max(-1, Math.min(1, this.sum / this.count)) * 32767)
            this.sum = this.count = 0
            if (this.index === this.frame.length) {
                this.port.postMessage(this.frame.buffer, [this.frame.buffer])
                this.frame = new Int16Array(385)
                this.index = 1
            }
        }
        return true
    }
}

registerProcessor('team-voice-capture', VoiceCapture)
