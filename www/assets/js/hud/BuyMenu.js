import {ArmorType, BuyMenuItem, GrenadeSlots, InventorySlot} from '../Enums.js'
import {getWeaponsForTeam} from '../WeaponCatalog.js'

const categories = [
    ['pistol', 'Pistols'],
    ['smg', 'SMGs'],
    ['shotgun', 'Shotguns'],
    ['machinegun', 'Machine Guns'],
    ['rifle', 'Rifles'],
    ['sniper', 'Sniper Rifles'],
    ['equipment', 'Equipment'],
    ['grenades', 'Grenades'],
]
const tabKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
const prices = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0})

function getEquipment({armor, armorType, isAttacker, slots}) {
    const items = []
    const helmet = armorType === ArmorType.BODY_AND_HEAD
    const kevlar = armorType === ArmorType.BODY
    if (!helmet || armor !== 100) {
        const price = helmet ? 650 : kevlar && armor === 100 ? 350 : 1000
        items.push({buy: BuyMenuItem.KEVLAR_BODY_AND_HEAD, name: 'Kevlar + Helmet', price})
    }
    if (!(helmet || kevlar) || armor !== 100) {
        items.push({buy: BuyMenuItem.KEVLAR_BODY, name: 'Kevlar', price: 650})
    }
    if (!isAttacker && !slots[InventorySlot.SLOT_KIT]) {
        items.push({buy: BuyMenuItem.DEFUSE_KIT, name: 'Defuse Kit', price: 400})
    }
    return items
}

function getGrenades({isAttacker, slots}) {
    const quantity = (slot) => slots[slot] ? slots[slot].pcs || 1 : 0
    if (GrenadeSlots.reduce((count, slot) => count + quantity(slot), 0) >= 4) return []

    const grenades = [
        [InventorySlot.SLOT_GRENADE_FLASH, BuyMenuItem.GRENADE_FLASH, 'Flashbang', 200, 2],
        [InventorySlot.SLOT_GRENADE_SMOKE, BuyMenuItem.GRENADE_SMOKE, 'Smoke', 300],
        [InventorySlot.SLOT_GRENADE_HE, BuyMenuItem.GRENADE_HE, 'Frag', 300],
        isAttacker
            ? [InventorySlot.SLOT_GRENADE_MOLOTOV, BuyMenuItem.GRENADE_MOLOTOV, 'Molotov', 400]
            : [InventorySlot.SLOT_GRENADE_MOLOTOV, BuyMenuItem.GRENADE_INCENDIARY, 'Incendiary', 600],
        [InventorySlot.SLOT_GRENADE_DECOY, BuyMenuItem.GRENADE_DECOY, 'Decoy', 50],
    ]
    return grenades.flatMap(([slot, buy, name, price, limit = 1]) =>
        quantity(slot) < limit ? [{buy, name, price}] : [])
}

export class BuyMenu {
    #element
    #lastData = ''
    #playerData
    #category = categories[0][0]
    #tabs = new Map()
    #team
    #balance

    constructor(element, onBuy, onClose) {
        this.#element = element
        element.innerHTML = `
            <header class="buy-header">
                <div>
                    <p class="buy-team"></p>
                    <h2 id="buy-menu-title">Buy Store</h2>
                </div>
                <div class="buy-header-actions">
                    <div class="buy-wallet">
                        <span>Balance</span>
                        <strong aria-live="polite"></strong>
                    </div>
                    <button type="button" class="buy-close">Close <kbd>Esc</kbd></button>
                </div>
            </header>
            <div class="buy-layout">
                <div class="buy-categories" role="tablist" aria-label="Buy categories" aria-orientation="vertical"></div>
                <div class="buy-panels"></div>
            </div>
        `
        this.#team = element.querySelector('.buy-team')
        this.#balance = element.querySelector('.buy-wallet strong')
        element.querySelector('.buy-close').addEventListener('click', onClose)

        const tabList = element.querySelector('.buy-categories')
        const panels = element.querySelector('.buy-panels')
        for (const [family, title] of categories) {
            const selected = family === this.#category
            const tab = document.createElement('button')
            tab.type = 'button'
            tab.id = `buy-tab-${family}`
            tab.textContent = title
            tab.tabIndex = selected ? 0 : -1
            tab.setAttribute('role', 'tab')
            tab.setAttribute('aria-selected', selected)
            tab.setAttribute('aria-controls', `buy-panel-${family}`)
            tab.addEventListener('click', () => this.#select(family))
            tabList.append(tab)

            const panel = document.createElement('div')
            panel.id = `buy-panel-${family}`
            panel.className = 'buy-panel'
            panel.hidden = !selected
            panel.setAttribute('role', 'tabpanel')
            panel.setAttribute('aria-labelledby', tab.id)
            const heading = document.createElement('h3')
            heading.textContent = title
            const items = document.createElement('div')
            items.className = 'buy-items'
            panel.append(heading, items)
            panels.append(panel)
            this.#tabs.set(family, {tab, panel, items})
        }

        tabList.addEventListener('keydown', (event) => {
            if (!tabKeys.includes(event.key)) return
            event.preventDefault()
            const current = categories.findIndex(([family]) => family === this.#category)
            const previous = event.key === 'ArrowUp' || event.key === 'ArrowLeft'
            let next = (current + (previous ? -1 : 1) + categories.length) % categories.length
            if (event.key === 'Home') next = 0
            if (event.key === 'End') next = categories.length - 1
            this.#select(categories[next][0])
        })
        tabList.addEventListener('keyup', (event) => {
            if (tabKeys.includes(event.key)) event.stopPropagation()
        })

        panels.addEventListener('click', (event) => {
            const button = event.target.closest('button[data-buy-menu-item-id]')
            if (button && !button.disabled) onBuy(button.dataset.buyMenuItemId)
        })
        element.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                onClose()
            } else if (event.key === 'Tab') {
                event.stopPropagation()
                const buttons = [...element.querySelectorAll('button:not(:disabled):not([tabindex="-1"])')]
                    .filter((button) => !button.closest('[hidden]'))
                const first = buttons[0]
                const last = buttons.at(-1)
                if (event.shiftKey ? event.target === first : event.target === last) {
                    event.preventDefault()
                    const target = event.shiftKey ? last : first
                    target.focus()
                }
            } else if (event.key === 'Enter' || event.key === ' ' || event.defaultPrevented) {
                event.stopPropagation()
            }
        })
        element.addEventListener('keyup', (event) => {
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
        })
    }

    focus() {
        this.#tabs.get(this.#category).tab.focus()
    }

    #select(family) {
        const old = this.#tabs.get(this.#category)
        old.tab.tabIndex = -1
        old.tab.setAttribute('aria-selected', 'false')
        old.panel.hidden = true

        this.#category = family
        const selected = this.#tabs.get(family)
        selected.tab.tabIndex = 0
        selected.tab.setAttribute('aria-selected', 'true')
        selected.panel.hidden = false
        this.#renderItems()
        this.focus()
    }

    refresh(playerData, teamName) {
        const {money, slots, isAttacker, armor, armorType} = playerData
        const data = JSON.stringify([money, slots, isAttacker, armor, armorType, teamName])
        if (this.#lastData === data) return

        this.#lastData = data
        this.#playerData = playerData
        this.#element.classList.toggle('buy-attacker', isAttacker)
        this.#team.textContent = teamName
        const balance = prices.format(money)
        if (this.#balance.textContent !== balance) this.#balance.textContent = balance
        this.#renderItems()
    }

    #renderItems() {
        const {items} = this.#tabs.get(this.#category)
        const focusId = items.contains(document.activeElement) ? document.activeElement.dataset.buyMenuItemId : undefined
        const player = this.#playerData
        const weapons = getWeaponsForTeam(player.isAttacker)
        let choices
        if (this.#category === 'grenades') {
            choices = getGrenades(player)
        } else if (this.#category === 'equipment') {
            choices = [...getEquipment(player), ...weapons.filter((weapon) => weapon.family === 'stun')]
        } else {
            choices = weapons.filter((weapon) => weapon.family === this.#category)
        }

        items.replaceChildren()
        let nextFocus
        for (const {buy, name, price} of choices) {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'buy-item'
            button.dataset.buyMenuItemId = buy
            button.disabled = player.money < price
            const itemName = document.createElement('span')
            itemName.textContent = name
            const itemPrice = document.createElement('span')
            itemPrice.className = 'buy-price'
            itemPrice.textContent = prices.format(price)
            button.append(itemName, itemPrice)
            items.append(button)
            if (focusId === button.dataset.buyMenuItemId && !button.disabled) nextFocus = button
        }
        if (choices.length === 0) {
            const empty = document.createElement('p')
            empty.className = 'buy-empty'
            empty.textContent = this.#category === 'grenades' ? 'Grenade limit reached' : 'No items available'
            items.append(empty)
        }
        if (focusId) {
            if (nextFocus) nextFocus.focus()
            else this.focus()
        }
    }
}
