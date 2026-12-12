const {app, BrowserWindow, dialog, ipcMain, shell} = require('electron')
const dgram = require('node:dgram')
const path = require('node:path')
const {domainToASCII, pathToFileURL} = require('node:url')

app.whenReady().then(() => {
    const win = new BrowserWindow({
        autoHideMenuBar: true,
        width: 1200,
        height: 900,
        webPreferences: {
            devTools: false,
            nodeIntegration: false,
            sandbox: true,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    })

    const www = app.isPackaged ? path.join(process.resourcesPath, 'www') : path.join(__dirname, '../www')
    const entry = path.join(www, 'index.html')
    const gameUrl = pathToFileURL(entry).href
    const editorUrl = pathToFileURL(path.join(www, 'map-maker.html')).href
    const soloUrl = pathToFileURL(path.join(www, 'switchyard.html')).href
    const isGamePage = (url) => url?.split(/[?#]/, 1)[0] === gameUrl
    const isGameFrame = (event) => !win.isDestroyed() && event.sender === win.webContents
        && event.senderFrame === win.webContents.mainFrame && isGamePage(event.senderFrame?.url)

    let udp = null
    let udpReady = false
    function closeUdp() {
        if (!udp) return
        const socket = udp
        udp = null
        udpReady = false
        try {
            socket.close()
        } catch (error) {
            if (error.code !== 'ERR_SOCKET_DGRAM_NOT_RUNNING') throw error
        }
    }

    function socketError(socket, error) {
        if (udp !== socket) return
        closeUdp()
        if (!win.isDestroyed()) {
            win.webContents.send('game-udp:error', error.message)
        }
    }

    ipcMain.handle('game-udp:connect', (event, host, port) => {
        if (!isGameFrame(event) || typeof host !== 'string' || host.length === 0 || host.length > 253
            || !Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error('Invalid UDP connection')
        }
        const hostname = domainToASCII(host)
        if (!hostname) throw new Error('Invalid UDP hostname')
        closeUdp()
        const socket = dgram.createSocket('udp4')
        udp = socket
        return new Promise((resolve, reject) => {
            socket.on('message', (message) => {
                if (udp === socket && !win.isDestroyed()) {
                    win.webContents.send('game-udp:message', message.toString())
                }
            })
            socket.on('error', (error) => {
                socketError(socket, error)
                reject(error)
            })
            socket.once('close', () => reject(new Error('UDP connection closed')))
            socket.connect(port, hostname, () => {
                if (udp === socket) udpReady = true
                resolve()
            })
        })
    })
    ipcMain.on('game-udp:send', (event, message) => {
        if (!isGameFrame(event) || !udpReady || typeof message !== 'string' || Buffer.byteLength(message) > 960) return
        const socket = udp
        socket.send(message, (error) => {
            if (error) socketError(socket, error)
        })
    })
    ipcMain.on('game-udp:close', (event) => {
        if (isGameFrame(event)) closeUdp()
    })
    win.on('closed', closeUdp)

    win.webContents.on('will-navigate', (event, url) => {
        if (![gameUrl, editorUrl, soloUrl].includes(url.split(/[?#]/, 1)[0])) event.preventDefault()
    })
    win.webContents.on('will-prevent-unload', (event) => {
        if (win.webContents.getURL() !== editorUrl) return
        const choice = dialog.showMessageBoxSync(win, {
            type: 'question',
            message: 'Leave the map maker?',
            detail: 'Export any changes you want to keep first.',
            buttons: ['Keep editing', 'Leave map maker'],
            defaultId: 0,
            cancelId: 0,
        })
        if (choice === 1) event.preventDefault()
    })
    win.webContents.setWindowOpenHandler(({url}) => {
        if (url === 'https://github.com/solcloud' || url === 'https://threejs.org/') {
            shell.openExternal(url)
        }
        return {action: 'deny'}
    })

    win.loadFile(entry)
})

app.on('window-all-closed', () => app.quit())
