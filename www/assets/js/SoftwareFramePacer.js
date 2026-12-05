const fastestInterval = 1000 / 30

export class SoftwareFramePacer {
    #gl
    #fence = null
    #startedAt = 0
    #lastBusy = 0
    #nextFrame = 0
    #interval = fastestInterval
    #sampleTime = null
    #sampleClock = 0
    #draws = 0

    constructor(gl) {
        this.#gl = gl
    }

    #trackSimulation(now, simulationMs) {
        const elapsed = now - this.#sampleTime
        if (this.#sampleTime === null) {
            this.#interval = 1000 / 15
        } else if (elapsed < 1200) {
            return
        } else if (elapsed < 3000 && this.#draws > 0) {
            const speed = (simulationMs - this.#sampleClock) / elapsed
            if (speed < 0.90) {
                // A local match and SwiftShader compete for CPU. Back off from the rate actually drawn.
                const interval = Math.max(this.#interval, elapsed / this.#draws)
                this.#interval = Math.min(200, interval * Math.min(1.75, 0.98 / Math.max(0.1, speed)))
            } else if (speed > 0.97) {
                this.#interval = Math.max(fastestInterval, this.#interval * 0.9)
            }
        }
        this.#sampleTime = now
        this.#sampleClock = simulationMs
        this.#draws = 0
    }

    ready(now, simulationMs) {
        if (Number.isFinite(simulationMs)) this.#trackSimulation(now, simulationMs)
        const gl = this.#gl
        if (this.#fence) {
            const status = gl.clientWaitSync(this.#fence, 0, 0)
            if (status === gl.TIMEOUT_EXPIRED) {
                this.#lastBusy = now
                return false
            }
            this.dispose()
            if (status !== gl.WAIT_FAILED) {
                // The fence finished between polls. A late display callback can arrive after the CPU has already rested.
                const finished = this.#lastBusy + Math.min(8, (now - this.#lastBusy) / 2)
                const rest = Math.min(250, finished - this.#startedAt)
                // A slow simulation can warrant up to one full draw of rest. Cheap scenery needs less.
                const budget = Math.min(this.#interval, 2 * (now - this.#startedAt))
                let deadline = Math.max(finished + rest, this.#startedAt + budget)
                if (this.#sampleTime !== null) {
                    // A late fence already throttled rendering. Yield up to one 60 Hz interval for a lagging server.
                    const extraIdle = Math.min(fastestInterval / 2, this.#interval - fastestInterval)
                    deadline = Math.min(deadline, now + extraIdle)
                }
                this.#nextFrame = Math.max(this.#nextFrame, deadline)
            }
        }
        if (now + 0.5 < this.#nextFrame) return false
        this.#startedAt = now
        this.#nextFrame = now + fastestInterval
        return true
    }

    submitted(now = performance.now()) {
        const gl = this.#gl
        this.#lastBusy = now
        this.#draws++
        this.#fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        gl.flush()
    }

    dispose() {
        if (this.#fence) this.#gl.deleteSync(this.#fence)
        this.#fence = null
    }
}
