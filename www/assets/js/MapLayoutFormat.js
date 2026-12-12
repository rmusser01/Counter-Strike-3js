export const BOX_COLORS = Object.freeze({
    wall: 0x737c7e,
    concrete: 0x8a8d83,
    teal: 0x317c76,
    rust: 0xab553c,
    navy: 0x39556e,
    crate: 0xb09762,
})

export function isLayoutMapName(name) {
    return typeof name === 'string' && /^[a-z][a-z0-9-]*$/.test(name)
}
