import {ItemIdToIcon, ItemIdToName} from './Enums.js'

const teams = new Set(['attackers', 'defenders', 'both'])
const families = new Set(['pistol', 'smg', 'shotgun', 'machinegun', 'rifle', 'sniper', 'stun'])
let weaponsById = new Map()

export async function loadWeaponCatalog() {
    if (weaponsById.size) return

    let entries
    if (globalThis.location?.protocol === 'file:') {
        const catalog = await import('../../resources/weapons.json', {with: {type: 'json'}})
        entries = catalog.default
    } else {
        const response = await fetch('./resources/weapons.json', {cache: 'no-cache'})
        if (!response.ok) throw new Error('Unable to load weapon catalog')
        entries = await response.json()
    }

    if (!Array.isArray(entries) || entries.length === 0) throw new Error('Invalid weapon catalog')
    const byId = new Map()
    const buyIds = new Set()
    for (const [index, entry] of entries.entries()) {
        const {id, buy, name, label, team, family, price} = entry ?? {}
        if (!Number.isSafeInteger(id) || id <= 0 || byId.has(id)
            || !Number.isSafeInteger(buy) || buy <= 0 || buyIds.has(buy)
            || typeof name !== 'string' || !name.trim()
            || typeof label !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 .+/()-]{0,15}$/.test(label)
            || !teams.has(team) || !families.has(family)
            || !Number.isSafeInteger(price) || price < 0) {
            throw new Error(`Invalid weapon catalog entry ${index + 1}`)
        }
        byId.set(id, entry)
        buyIds.add(buy)
    }

    for (const {id, name, label} of byId.values()) {
        ItemIdToName[id] = name
        if (!/[\uE000-\uF8FF]/u.test(ItemIdToIcon[id] ?? '')) ItemIdToIcon[id] = label
    }
    weaponsById = byId
}

export function getWeaponById(id) {
    return weaponsById.get(id)
}

export function getWeaponsForTeam(isAttacker) {
    const team = isAttacker ? 'attackers' : 'defenders'
    return [...weaponsById.values()].filter((weapon) => weapon.team === 'both' || weapon.team === team)
}
