import {SwitchyardMatch} from './SwitchyardMatch.mjs'
import {CompetitiveMatch} from './CompetitiveMatch.mjs'

export function createMatch(options) {
    const {mode,layout,players,choose,duration,settings = {}} = options
    const variant = {infection:'survival','zombie-alarm':'survival','zombie-alarm-hardcore':'hardcore','zombie-alarm-objective':'objective'}[mode]
    if (variant) {
        const roster = players.map(p => ({...p,zombie:p.zombie ?? p.isAttacker}))
        const game = new SwitchyardMatch(layout,options.random,'survivor',roster,choose,
            duration ?? (settings.round_time_ms ?? (variant === 'objective' ? 180000 : 90000))/1000,variant)
        game.settings = settings
        for (const player of game.players) {
            const previous = options.previous?.players[player.id]
            player.kills = previous?.kills ?? 0
            player.deaths = previous?.deaths ?? 0
            player.damage = previous?.damage ?? 0
        }
        game.respawnSeconds = (settings.infection_respawn_ms ?? 2000)/1000
        return game
    }
    if (['competitive','survival','deathmatch','hostage'].includes(mode)) return new CompetitiveMatch(options)
    throw new Error('Unknown match mode: '+mode)
}
