import {deliveryRoster, objectiveSpawnPicker, STEP} from './SwitchyardMatch.mjs'
import {createMatch} from './Match.mjs'

let match, timer, input = {}
const chooseSite = objectiveSpawnPicker()
function run() {
    if (timer || !match || match.result) return
    timer = setInterval(() => {
        match.step(input)
        postMessage(match.snapshot())
        if (match.result) stop()
    }, STEP * 1000)
}
function stop() {
    clearInterval(timer)
    timer = null
    input = {}
}
self.onmessage = ({data}) => {
    switch (data.kind) {
        case 'start': {
            stop()
            const mode = data.mode ?? 'zombie-alarm-objective'
            const zombieMode = mode.startsWith('zombie-alarm')
            const side = data.role === 'carrier' || data.role === 'attackers'
            const human = {name:'You',isAttacker:side,zombie:zombieMode && side,bot:false}
            const players = zombieMode && mode.endsWith('objective') && data.layout.zombieAlarm?.objectives?.some(s => s.kind === 'deliver')
                ? deliveryRoster([human])
                : [human,...[!side,side].map((isAttacker,i) => ({name:'Bot '+(i+1),isAttacker,zombie:zombieMode && isAttacker,bot:true}))]
            match = createMatch({mode,layout:data.layout,map:data.map,players,choose:chooseSite,
                duration:mode.endsWith('objective') ? 90 : undefined,settings:mode === 'competitive' ? {start_money:16000} : {}})
            postMessage(match.snapshot())
            run()
            break
        }
        case 'pause': stop(); break
        case 'resume': run(); break
        case 'input': input = data.input; break
        case 'action': if (timer) match.action(match.players[0], data.action, input); break
    }
}
