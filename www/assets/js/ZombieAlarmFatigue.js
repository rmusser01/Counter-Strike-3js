export const fatigueColors = {tired: 0xff8844, exhausted: 0xff3030}

export function fatigueLevel(stamina) {
    if (stamina == null || stamina >= 60) return null
    return stamina <= 25 ? 'exhausted' : 'tired'
}
