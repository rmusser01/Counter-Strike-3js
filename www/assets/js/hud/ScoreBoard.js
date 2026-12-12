import * as Enum from "../Enums.js";

export class ScoreBoard {
    #element
    #game

    constructor(game, scoreBoardElement) {
        this.#game = game
        this.#element = scoreBoardElement
    }

    #renderPlayerStats(scoreBoardData, players, roundNumber, statsForOtherTeam) {
        const self = this
        const zombieAlarm = this.#game.isZombieAlarm()
        let playerTable = '';
        scoreBoardData.forEach(function (row) {
            const playerId = Number(row.id)
            const player = players[playerId]?.data
            if (!player) return
            playerTable += `
            <tr ${player.health > 0 ? '' : 'class="player-dead"'} data-player-id="${playerId}">
                <td>${self.getPlayerName(player, self.#game.playerMe.data)}</td>
                ${zombieAlarm ? `<td>${self.#game.getZombieAlarmRole(players[playerId])}</td>`
                    : `<td data-money>${statsForOtherTeam ? '' : Number(player.money)}</td>`}
                <td data-kills>${Number(row.kills)}</td>
                <td data-deaths>${Number(row.deaths)}</td>
                <td data-adr>${Math.round(row.damage / Math.max(1, roundNumber - 1))}</td>
            </tr>
            `;
        })

        return `
            <table class="player-stats ${statsForOtherTeam ? 'team-other' : 'team-my'}">
                <thead>
                <tr>
                    <th style="width:50%">Player name</th>
                    <th style="width:20%">${zombieAlarm ? 'Role' : 'Money'}</th>
                    <th style="width:10%">Kills</th>
                    <th style="width:10%">Deaths</th>
                    <th style="width:10%">ADR</th>
                </tr>
                </thead>
                <tbody data-player-stats>
                ${playerTable}
                </tbody>
            </table>
        `;
    }

    #renderRoundsHistory(history, halfTimeRoundNumber, meIsAttacker) {
        let template = ''
        if (halfTimeRoundNumber === null) {
            halfTimeRoundNumber = -1
        }

        for (let [roundNumber, data] of Object.entries(history)) {
            roundNumber = parseInt(roundNumber)
            let iWasAttacker = meIsAttacker
            if (roundNumber <= halfTimeRoundNumber) {
                iWasAttacker = !meIsAttacker
            }

            const myTeamWonThatRound = (iWasAttacker === data.attackersWins)
            const direction = (myTeamWonThatRound ? 'round-win-my-team' : 'round-win-other-team')
            template += `<div class="round-number">
                <span class="${direction} round-win-${data.attackersWins ? '1' : '0'}">
                ${Enum.RoundEndReasonIcon[data.reason]}
                </span>
                <div>${roundNumber % 5 === 0 ? roundNumber : ''}</div>
            </div>`

            if (roundNumber === halfTimeRoundNumber) {
                template += '<div class="round-number">|</div>'
            }
        }

        return template
    }

    getPlayerName(player, playerMe) {
        if (this.#game.isDeathmatch()) return this.#game.getDeathmatchPlayerName(player.id)
        const name = this.getPlayerLabel(player)
        if (player.id === playerMe.id) {
            return this.#game.isZombieAlarm() ? 'You' : `Me (${name})`
        }
        if (player.isBot || this.#game.isZombieAlarm() || player.isAttacker === playerMe.isAttacker) return name
        return 'Enemy ' + name
    }

    getPlayerLabel(player) {
        if (player.isBot) return `Bot ${Number(player.id)}`
        const color = Enum.ColorNames[player.color]
        const zombieAlarm = this.#game.isZombieAlarm()
        const shared = this.#game.players.some(({data}) => data.id !== player.id && !data.isBot
            && data.color === player.color && (zombieAlarm || data.isAttacker === player.isAttacker))
        return shared ? `${color} #${Number(player.id)}` : color
    }

    getPlayerStatRowElement(playerData) {
        return this.#element.querySelector(`[data-player-stats] [data-player-id="${Number(playerData.id)}"]`)
    }

    updatePlayerKills(playerData, amount) {
        const stats = this.#infectionStats(playerData.id)
        if (stats) stats.kills += amount
        const killsElement = this.getPlayerStatRowElement(playerData)?.querySelector('[data-kills]')
        if (!killsElement) return
        let kills = parseInt(killsElement.innerText)
        killsElement.innerText = `${kills + amount}`
    }

    updatePlayerIsDead(playerData) {
        const stats = this.#infectionStats(playerData.id)
        if (stats) stats.deaths++
        const statRowElement = this.getPlayerStatRowElement(playerData)
        if (!statRowElement) return
        statRowElement.classList.add('player-dead')
        const deathsElement = statRowElement.querySelector('[data-deaths]')
        let deaths = parseInt(deathsElement.innerText)
        deathsElement.innerText = `${deaths + 1}`
    }

    #infectionStats(playerId) {
        if (this.#game.isInfection()) {
            return this.#game.score?.scoreboard.flat().find((row) => row.id === playerId)
        }
    }

    #currentTeams(scoreboard) {
        if (!this.#game.isInfection()) return scoreboard

        const teams = [[], []]
        for (const row of scoreboard.flat()) {
            const player = this.#game.players[row.id]
            if (player) teams[player.getTeamIndex()].push(row)
        }
        for (const team of teams) {
            team.sort((a, b) => b.kills - a.kills || b.damage - a.damage || b.id - a.id)
        }
        return teams
    }

    updateDeathmatch(standings) {
        const localId = this.#game.playerMe.getId()
        const rows = standings.map(({id, kills, deaths}) => `
            <tr${id === localId ? ' class="player-local"' : ''} data-player-id="${Number(id)}">
                <th scope="row">${this.#game.getDeathmatchPlayerName(id)}</th>
                <td data-kills>${Number(kills)}</td>
                <td data-deaths>${Number(deaths)}</td>
            </tr>
        `)
        this.#element.innerHTML = `
            <table class="deathmatch-standings">
                <caption>Deathmatch</caption>
                <thead>
                    <tr><th scope="col">Player</th><th scope="col">Kills</th><th scope="col">Deaths</th></tr>
                </thead>
                <tbody data-player-stats>${rows.join('')}</tbody>
            </table>
        `
    }

    update(scoreData) {
        const game = this.#game
        const roundNumber = game.getRoundNumber()
        const meIsAttacker = game.playerMe.isAttacker()
        const myTeamIndex = game.playerMe.getTeamIndex()
        const otherTeamIndex = game.playerMe.getOtherTeamIndex()
        const teams = this.#currentTeams(scoreData.scoreboard)
        const zombieAlarm = game.isZombieAlarm()

        this.#element.innerHTML = `
        <div>
            <table>
                <tr class="score-team">
                    <td class="score-my color-me">${Number(scoreData.score[myTeamIndex])}<p>Score ${game.getTeamName(meIsAttacker)}</p></td>
                    <td class="score-players players-my">
                        ${this.#renderPlayerStats(teams[myTeamIndex], game.players, roundNumber, false)}
                    </td>
                </tr>
            </table>
        </div>
        <div>
            <table>
                <tr class="score-history">
                    ${zombieAlarm ? '' : `<td style="width:76px;text-align:center">
                        <small>Half Score</small>
                        <table class="half-score">
                            <td>
                                <span class="color-me">${Number(scoreData.firstHalfScore[scoreData.halfTimeRoundNumber === null ? myTeamIndex : otherTeamIndex])}</span><br>
                                <small>1st</small><br>
                                <span class="color-opponent">${Number(scoreData.firstHalfScore[scoreData.halfTimeRoundNumber === null ? otherTeamIndex : myTeamIndex])}</span>
                            </td>
                            ${scoreData.halfTimeRoundNumber === null ? '' : `
                            <td>
                                <span class="color-me">${Number(scoreData.secondHalfScore[myTeamIndex])}</span><br>
                                <small>2nd</small><br>
                                <span class="color-opponent">${Number(scoreData.secondHalfScore[otherTeamIndex])}</span>
                            </td>`}
                        </table>
                    </td>`}
                    <td class="rounds-cell">
                        <div class="rounds-history">${this.#renderRoundsHistory(scoreData.history, scoreData.halfTimeRoundNumber, meIsAttacker)}</div>
                    </td>
                    ${zombieAlarm ? '' : `<td style="width:135px">
                        <span class="color-me">$ ${Number(scoreData.lossBonus[myTeamIndex])}</span><br>
                        <small>Round loss Bonus</small><br>
                        <span class="color-opponent">$ ${Number(scoreData.lossBonus[otherTeamIndex])}</span>
                    </td>`}
                </tr>
            </table>
        </div>
        <div>
            <table>
                <tr class="score-team">
                    <td class="score-opponent color-opponent">${Number(scoreData.score[otherTeamIndex])}<p>Score ${game.getTeamName(!meIsAttacker)}</p></td>
                    <td class="score-players players-opponent">
                        ${this.#renderPlayerStats(teams[otherTeamIndex], game.players, roundNumber, true)}
                    </td>
                </tr>
            </table>
        </div>
        `;
    }
}
