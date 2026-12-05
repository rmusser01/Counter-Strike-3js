import {EventList, SoundType} from '../www/assets/js/Enums.js'
import {equipment} from './simulation/Equipment.mjs'
import {grenadeCellSize} from './simulation/Grenades.mjs'

const point = ({x,y,z}) => ({x,y,z})

export function grenadeEvents(previous, effects, events) {
    const active = new Set()
    const sound = (type, e, position, extra={}) => events.push({code:EventList.SoundEvent,
        data:{type, player:e.actor+1, item:{id:e.itemId,slot:equipment.get(e.itemId).slot}, position:point(position), extra:{id:e.id,...extra}}})
    for (const e of effects) {
        active.add(e.id)
        let seen=previous.get(e.id)
        if (!seen) {
            seen={burst:false,bounces:0,columns:new Map(),actor:e.actor,id:e.id,itemId:e.itemId}
            previous.set(e.id,seen)
            events.push({code:EventList.ThrowEvent,data:{id:e.id,item:{id:e.itemId,slot:equipment.get(e.itemId).slot},radius:10}})
        }
        if (!seen.burst) {
            const type=e.burst ? SoundType.GRENADE_LAND : e.bounces>seen.bounces ? SoundType.GRENADE_BOUNCE : SoundType.GRENADE_AIR
            sound(type,e,e,e.flashed ? {flashed:e.flashed.map(id=>id+1)} : {})
            const smoke=e.itemId===36
            if (e.burst && (smoke || [33,35].includes(e.itemId))) {
                events.push({code:smoke ? EventList.SmokeEvent : EventList.GrillEvent,
                    data:{id:e.id,position:point(e),size:grenadeCellSize*.72,time:(e.until-e.burstAt)*1000,count:e.cells?.length ?? 256}})
            }
            seen.burst=e.burst
            seen.bounces=e.bounces
            seen.position=point(e)
        }
        const columns=new Map()
        for (const c of e.columns) {
            const key=[c.x,c.y,c.z].join(',')
            columns.set(key,c)
            if (!seen.columns.has(key)) sound(e.itemId===36 ? SoundType.SMOKE_SPAWN : SoundType.FLAME_SPAWN,e,c,{height:c.height})
        }
        for (const [key,c] of seen.columns) if (!columns.has(key)) sound(SoundType.FLAME_EXTINGUISH,e,c)
        seen.columns=columns
    }
    for (const [id,e] of previous) {
        if (active.has(id)) continue
        if (e.itemId===36 && e.burst) sound(SoundType.SMOKE_FADE,e,e.position)
        else for (const c of e.columns.values()) sound(SoundType.FLAME_EXTINGUISH,e,c)
        previous.delete(id)
    }
}
