export function openGameMenu(ui, {zombieAlarm, carrierVolunteers, objectiveMaps = [], counterStrike = true}, join) {
    const byId = (id) => ui.querySelector('#' + id)
    const variant = byId('alarm-variant')
    const query = new URLSearchParams(location.search)
    if (query.get('role') === 'carrier') byId('alarm-side').value = 'zombies'
    if (!carrierVolunteers) ui.querySelector('label[for="alarm-side"]').textContent = 'Solo starting role'
    for (const {id, title} of zombieAlarm) variant.add(new Option(title, id))
    const mapSelect = byId('alarm-map')
    for (const {id, title} of objectiveMaps) mapSelect.add(new Option(title, id))
    if (objectiveMaps.some(map => map.id === query.get('map'))) {
        variant.value = 'objective'
        mapSelect.value = query.get('map')
    }
    function selectScenario() {
        const {id, title, description, map} = zombieAlarm[variant.selectedIndex]
        const mission = id === 'objective' && objectiveMaps[mapSelect.selectedIndex]
        byId('alarm-map-field').classList.toggle('hidden', !mission || objectiveMaps.length < 2)
        const path = './play/zombie-alarm/' + id + (mission && mission.id !== map ? '/' + mission.id : '')
        const name = 'Zombie-Alarm · ' + (mission ? mission.title : title)
        byId('alarm-description').textContent = mission ? mission.mission : description
        byId('play-button').onclick = () => join(carrierVolunteers && byId('alarm-side').value === 'zombies' ? path + '/volunteer' : path, name, mission)
        byId('solo-button').onclick = () => join(path + '/solo/' + byId('alarm-side').value, name, mission)
    }
    variant.onchange = selectScenario
    mapSelect.onchange = selectScenario
    selectScenario()

    document.title = counterStrike ? 'Zombie-Alarm & Counter-Strike' : 'Zombie-Alarm'
    ui.querySelector('header h1').textContent = counterStrike ? 'Choose a game' : 'Play Zombie-Alarm'
    byId('hosted-games').classList.remove('hidden')
    const direct = byId('direct-play')
    direct.textContent = 'Join a server by URL'
    byId('hosted-games').after(direct)
    ui.classList.add('hosted-lobby')
    if (!counterStrike) {
        ui.querySelector('.cs-choice').remove()
        byId('hosted-games').style.gridTemplateColumns = '1fr'
        return
    }

    const mode = byId('cs-mode')
    const side = byId('practice-side')
    const descriptions = {
        competitive: 'Buy equipment each round. Plant the bomb or defuse it before time runs out.',
        hostage: 'Defenders escort two hostages to extraction. Attackers guard them at Freight Depot.',
        deathmatch: 'Play a timed free-for-all with bots. Each elimination scores a point and everyone respawns.',
    }
    function selectMatch() {
        const competitive = mode.value === 'competitive'
        const rescue = mode.value === 'hostage'
        byId('cs-description').textContent = descriptions[mode.value]
        byId('competitive-button').classList.toggle('hidden', !competitive)
        byId('practice-button').classList.toggle('hidden', !competitive)
        byId('hostage-button').classList.toggle('hidden', !rescue)
        byId('solo-hostage-button').classList.toggle('hidden', !rescue)
        byId('deathmatch-button').classList.toggle('hidden', competitive || rescue)
        side.classList.toggle('hidden', mode.value === 'deathmatch')
        ui.querySelector('label[for="practice-side"]').classList.toggle('hidden', mode.value === 'deathmatch')
    }
    mode.onchange = selectMatch
    selectMatch()
    byId('competitive-button').onclick = () => join('./play/competitive', 'Competitive')
    byId('hostage-button').onclick = () => join('./play/hostage', 'Hostage Rescue')
    byId('practice-button').onclick = () => join('./play/practice/' + side.value, 'Competitive Practice')
    byId('solo-hostage-button').onclick = () => join('./play/hostage/' + side.value, 'Solo Hostage Rescue')
    byId('deathmatch-button').onclick = () => join('./play/deathmatch', 'Solo Deathmatch')
}
