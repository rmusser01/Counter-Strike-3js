const {contextBridge, ipcRenderer} = require('electron')

let messageListener
let errorListener
function clearListeners() {
    if (messageListener) ipcRenderer.removeListener('game-udp:message', messageListener)
    if (errorListener) ipcRenderer.removeListener('game-udp:error', errorListener)
    messageListener = undefined
    errorListener = undefined
}

contextBridge.exposeInMainWorld('gameUdp', {
    connect(host, port, onMessage, onError) {
        clearListeners()
        messageListener = (_, message) => onMessage(message)
        errorListener = (_, message) => onError(message)
        ipcRenderer.on('game-udp:message', messageListener)
        ipcRenderer.on('game-udp:error', errorListener)
        return ipcRenderer.invoke('game-udp:connect', host, port)
    },
    send(message) {
        ipcRenderer.send('game-udp:send', message)
    },
    close() {
        clearListeners()
        ipcRenderer.send('game-udp:close')
    },
})
