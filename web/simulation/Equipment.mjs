import catalog from '../../www/resources/weapons.json' with {type:'json'}

// The original firearms predate the tuning records in the shared catalog.
const originals = {
    2:[12,120,150,2300,29,119,48,8123], 3:[13,26,150,2200,37,151,65,13123],
    4:[12,24,170,2200,34,140,50,11123], 5:[30,90,100,2400,35,143,77,15500],
    6:[30,90,90,3100,32,131,70,15500], 7:[5,30,1463,3700,115,459,97,20000],
    8:[24,72,80,1750,23,86,65,5600], 9:[5,15,800,2650,16,26,63,2100],
}
export const equipment = new Map()
for (const entry of catalog) {
    const [magazine,reserve,fireMs,reloadMs,bodyDamage,headDamage,armorPercent,range] = originals[entry.id] ?? []
    const tuning = entry.tuning ?? {magazine,reserve,fireMs,reloadMs,bodyDamage,headDamage,armorPercent,range,zoom:entry.id === 7 ? 2 : 0}
    const slot = entry.family === 'pistol' ? 2 : entry.family === 'stun' ? 9 : 1
    equipment.set(entry.id, {...entry,...tuning,slot})
}
for (const [id,name,slot,buy,price,team] of [
    [1,'Knife',0], [50,'Graffiti bomb',3],
    [30,'Decoy',4,6,50], [31,'Flashbang',7,2,200], [32,'HE grenade',8,5,300],
    [33,'Incendiary',5,13,600,'defenders'], [35,'Molotov',5,4,400,'attackers'], [36,'Smoke',6,3,300],
    [51,'Defuse kit',11,14,400,'defenders'],
]) equipment.set(id,{id,name,slot,buy,price,team:team ?? 'both'})
export const shop = [...equipment.values()].filter(item => item.buy).concat([
    {id:34,buy:10,name:'Kevlar and helmet',slot:10,price:1000,team:'both'},
    {id:34,buy:12,name:'Kevlar',slot:10,price:650,team:'both'},
])
export function freshItem(id) {
    const item = equipment.get(id)
    return {id,ammo:item?.magazine ?? 0,reserve:item?.reserve ?? 0}
}
