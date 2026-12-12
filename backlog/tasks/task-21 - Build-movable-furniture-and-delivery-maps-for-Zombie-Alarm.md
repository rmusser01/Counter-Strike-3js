---
id: TASK-21
title: Build movable furniture and delivery maps for Zombie-Alarm
status: Done
created_date: 2026-11-28 06:09
updated_date: 2026-11-28 06:24
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Give survivors physical furniture to push across openings and recoverable items to carry across two additional authored escape maps.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Furniture is movable, solid, bounded and reset for each round, with visible player controls.
- [x] #2 Survivors and bots can fetch, carry, lose, recover and deliver mission items using authoritative game state.
- [x] #3 Two distinct new objective maps use both mechanics and can be selected from the browser lobby and edited.
- [x] #4 Verify game logic, browser presentation, map compatibility and the Competitive regression suite.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Switchyard and Mercy Infirmary are available from the Objective map selector. A real survivor bot completed all three escape routes. Chromium verified E pickup, G drop, teammate recovery mechanics in server tests, delivery, repeated furniture pushes, and a map-editor export with distinct pickup and destination. The refreshed 8137 local host served both new maps to live WebSocket players.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added solid, pushable cabinets, tables and sofas for both factions and recoverable carried delivery items. Switchyard and Mercy Infirmary have distinct routes selectable for solo or multiplayer play. The editor supports furniture orientation and linked delivery pickups and destinations. The local web lobby on port 8137 served both maps. Verification included survivor bot completion of both missions, live Chromium pickup/drop/recovery/delivery and repeated pushes, and editing and exporting via the browser. All 39 web tests passed. PHPStan passed and the PHP suite completed with 439 passed and six performance tests skipped. Regenerated navigation for both new maps and the existing maps.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
