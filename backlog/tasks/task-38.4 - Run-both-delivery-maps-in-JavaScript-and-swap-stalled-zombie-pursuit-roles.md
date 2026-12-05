---
id: TASK-38.4
title: Run both delivery maps in JavaScript and swap stalled zombie pursuit roles
status: Done
created_date: 2026-12-02 22:50
parent_task_id: TASK-38
updated_date: 2026-12-02 23:13
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Bring both authored Objective delivery maps to the shared JavaScript simulation, including real Node-hosted multiplayer and offline solo. An escort barricade can stall a chaser while the carrier slips past the station guard, causing the two zombies to trade roles.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A live escort furniture obstruction and a carrier passing the guard together cause one stable role swap on both maps. Drop, handoff, deaths and ordinary detours do not leave zombies chasing a stale carrier.
- [x] #2 Playable browser solo and real hosted multiplayer on both maps use the same JavaScript rules, with mission progression, independent human input and authoritative shared state.
- [x] #3 Verify map interaction, negative cases, multiplayer on both maps without PHP, runnable browser entry points, and the existing web regressions.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Both delivery maps run on one JavaScript simulation in the portable browser game and in Node-hosted multiplayer. When escort furniture stops the chase and the carrier passes the stationed guard, the guard pursues the current holder and the original chaser returns to the station. Tests cover physical contact, passing an occupied post, safe pushes, handoffs, resets, either condition in isolation, and movement after the swap on both maps. All 109 web tests and all 40 JavaScript Objective tests passed. Both maps worked with two clients each on a host without Composer. Verified 20 human seats on Mercy and Chromium solo and hosted play. Remaining legacy modes and the direct desktop server remain in the wider PHP migration.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
