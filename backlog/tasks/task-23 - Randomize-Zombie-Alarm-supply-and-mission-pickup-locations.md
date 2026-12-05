---
id: TASK-23
title: Randomize Zombie-Alarm supply and mission pickup locations
status: Done
created_date: 2026-11-28 06:26
updated_date: 2026-11-28 06:39
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Make Switchyard and Mercy Infirmary replayable with server-selected round pickup sites and verify bot completion.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Supply and cargo pickup locations vary across rounds on both maps and stay synchronized during a round.
- [x] #2 All authored locations are reachable and survivor bots can scavenge, deliver and finish both missions across randomized rounds.
- [x] #3 Maps without alternate positions continue to work and the editor can round-trip the new placements.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
All 36 authored sites were checked for reachability. Survivor bots escaped in 54 matches covering every combination of cargo, SMG and shotgun placement on both maps. Each map also passed three successive rounds with an injured bot healing, arming and completing the route. Two WebSocket clients saw identical placements for three rounds on each map. Chromium verified the editor export/import and the live scene and radar. An intermittent assertion in the existing UtilTest::testContentiousness was reproduced by calling the unchanged Util::continuousPointsBetween directly with [-8,-10,-2] to [214,240,246], independent of Zombie-Alarm.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Switchyard and Mercy Infirmary now give each of their five supply caches and one mission item three independently shuffled, server-selected sites. Each site appears once per shuffle with no immediate repeats across shuffles. Bots use the live locations, and the map maker supports placing and editing alternate pickup sites. Verified all 36 sites, 54 bot escapes across cargo and weapon combinations, and three-round multiplayer synchronization on both maps. The final Composer check passed (465 PHPUnit tests, 6 performance checks skipped) and all 45 web tests passed in a serial run.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
