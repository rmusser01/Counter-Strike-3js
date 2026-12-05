---
id: TASK-8
title: Add bots for practice and empty slots
status: Done
created_date: 2026-11-27 20:15
labels:
- bots
references:
- server/src/Bot/InfectionBot.php
- server/src/Bot/BotNavigation.php
- web/server.mjs
updated_date: 2026-11-28 03:01
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use server-controlled players for practice and to fill open match slots.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A host can choose how many match slots bots fill.
- [x] #2 Bots can navigate the default map, fight, and act on the round objective.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a failing server test for one human starting Infection with enough server-controlled players to fill the configured roster. Add --bots=N and reserve the remaining slots for human connections.
2. Drive Infection bots through PlayerControl. Reuse map collision and pathfinding. Verify that a real survivor bot dies, respawns as a zombie, and pursues a survivor in the same round.
3. Add Play Solo to the browser lobby. Use a dedicated /play/solo route and start the PHP match with one human survivor and PLAYERS minus one bots. Verify the standard multiplayer lobby still starts and the solo lobby can be reused.
4. Run the PHP and JavaScript checks and play a solo match from the browser on the default map.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
First release is solo Infection in the browser. The human starts as a survivor. The first bot fills the zombie slot and the other bots are survivors. The existing Infection rules handle bot deaths, team changes, and the next round.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Completed the first bot mode for solo Infection. Play Solo starts one human survivor and fills the other host-configured slots with bots. The CLI also supports --bots=N. Bots navigate and fight through normal player controls. A survivor bot keeps its slot and switches to zombie behavior after the Infection respawn. Chromium verified default-map bot movement and combat plus conversion, the scoreboard, and a second solo match on a focused layout. The localhost lobby accepted a solo match with two bots and released the reservation. The multiplayer smoke and seven Node tests passed. Composer check passed with 380 tests and six skips.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
