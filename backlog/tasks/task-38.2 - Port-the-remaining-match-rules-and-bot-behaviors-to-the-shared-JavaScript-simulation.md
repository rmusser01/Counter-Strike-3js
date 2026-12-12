---
id: TASK-38.2
title: Port the remaining match rules and bot behaviors to the shared JavaScript simulation
status: Done
created_date: 2026-12-02 18:18
parent_task_id: TASK-38
updated_date: 2026-12-05 21:42
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Extend the first offline Objective round to cover the remaining Zombie-Alarm mechanics and maps, then the Counter-Strike modes. Compare scenario outcomes against the existing rules and tests.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Zombie-Alarm regression scenarios cover equipment and supply parity, stamina, horde abilities, movable barricades, and escort and cutoff behaviors on the delivery maps.
- [x] #2 The browser worker and Node can exercise the same combat, collision, navigation, and objective rules for Infection, Competitive, Hostage Rescue and Deathmatch.
- [x] #3 Solo Switchyard supports either starting side with bots, survivor stamina and Panic, and fatigue vision for living zombies in the portable browser build.
- [x] #4 Offline Switchyard players can feed on claw hits, trigger timed Berserk, and mark visible survivors as Carrier for horde players and bots to track.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Starting the offline Switchyard stamina, fatigue vision and selectable starting role slice. Using TASK-31 as the rules reference.
Ported the TASK-31 stamina rates, movement penalties, Panic timing and occluded fatigue colors. Offline Chrome completed both starting roles with two bots and no game network requests. Verified survivor sprint, rest and Panic, replay as Carrier, a captured-mouse claw attack, and depth-tested orange and red bot jackets. All 78 web tests passed, including timed stamina, movement, conversion and Carrier victory scenarios.
Ported Carrier-only five-second, line-of-sight marks, horde bot target priority, capped feeding and six-second Berserk with speed and hit healing. The HUD reports actual gains, shared marks and time remaining. Matched hosted survivor bot firing cadence and range and the human primary claw interval. Verified from normal spawn in offline Chrome using the standalone file, movement, aim, V and attack: acquired a mark, gained the marked-hit bonus, activated Berserk and healed on a hit. All 13 offline simulation and package tests passed.
Broader web-suite serial rerun: 74 passed, seven failed and two were cancelled. The nine non-passing hosted-lobby cases timed out or aborted. The offline Carrier browser playtest and all 13 standalone tests passed.
TASK-38.4 brings both delivery maps, randomized sites, cargo handoffs and moving barricades to the shared JavaScript simulation. Both browser-worker and hosted Node paths use the same gameplay methods. The split and subsequent role exchange are covered by map-specific simulations. Complete mode and equipment parity remains open.
The shared game factory now runs the five authored maps and all modes in Node and a browser worker. JavaScript replays of original recording 003 reproduced ten headshots, round and team score, money, ammunition and K/D. Recording 004 reproduced the standing and crouched eliminations across two rounds. Playable browser checks exercised the original buy UI, 3D maps and horde ability; remaining integrated checks are running.
Offline Switchyard follow-up. The current worker already supports one- and five-round drops and counts bots in the starting cache stock. Reproduced Scout leaving reachable loose ammo behind while carrying the fuse. Cover both drop sizes, pickup during delivery, and cache depletion at the three-to-four-player boundary. Rebuild and verify the offline file.
Offline Switchyard barricade and escort follow-up. Reproduced a player closing the workshop door with the cabinet and the chaser ignoring that placement for its barricade response. Reproduced Scout shooting the zombie nearest himself instead of the visible threat closest to the human fuse carrier. Reuse the existing collision and pursuit rules and test the rebuilt standalone.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Shared JavaScript simulations run the Zombie-Alarm variants, Competitive, Survival, Hostage Rescue and Deathmatch with live navigation, equipment, combat, grenades, player movement and objectives. All 24 supported offline mode/map combinations ran through the emitted worker. Hosted Chrome exercised the shop, shooting, smoke, movement and Panic. Four historical recordings ran in JS: every one of the 551 movement samples matched, as did the shooting outcomes, ammunition, deaths, score and money in the original regression assertions. All 144 integrated web, server and tooling tests passed.
Offline Switchyard ammo follow-up. Scout can pick up reachable loose ammunition while carrying the fuse. The normal browser controls are O for one round, L for five and U to unload into reserve. Rebuilt the standalone HTML. Chrome opened the file with networking disabled, recorded Scout reserve 12 to 13 to 18, and showed two uses per cache for one human and four starting bots. Regression tests cover both quantities being loaded and fired, pickup while carrying, and cache depletion with three versus four starting players. All 156 web tests passed with zero failures, cancellations or skips.
Offline Switchyard barricade and escort follow-up. A survivor can hold E while walking into furniture, close an authored doorway, and see the placement notice. A human barricade participates in the same physical chaser-contact response as an escort barricade. Survivor bots cover a human fuse carrier by prioritizing the nearest visible threat to them. The existing escort movement timing protects the chase routes on both delivery maps. Rebuilt the standalone HTML. In offline Chrome, picked up the fuse from spawn, used E and W to place the workshop cabinet, saw the placement notice, and observed Scout damage the horde while the player still held the fuse. All 158 web tests passed with zero failures, cancellations or skips.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
