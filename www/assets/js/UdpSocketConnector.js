export class UdpSocketConnector {
    #game
    #active = false

    constructor(game) {
        this.#game = game
    }

    close() {
        if (this.#active) {
            this.#active = false
            window.gameUdp.send('CLOSE')
            window.gameUdp.close()
        }
    }

    connect(url, login, control) {
        this.#active = true
        const fail = (message) => {
            if (this.#active) this.#game.end(message)
        }
        window.gameUdp.connect(url.hostname, Number(url.port), (message) => {
            if (!this.#active) return
            this.#game.receiveState(message, control, (response) => {
                if (response !== '') window.gameUdp.send(response)
            })
        }, fail).then(() => {
            if (this.#active) window.gameUdp.send(login)
        }, (error) => fail(error.message))
    }
}
