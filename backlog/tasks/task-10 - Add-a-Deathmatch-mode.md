---
id: TASK-10
title: Add a Deathmatch mode
status: Done
created_date: 2026-11-27 20:15
labels:
- modes
references:
- server/src/Core/GameFactory.php
- server/src/Core/DeathmatchMode.php
- test/og/Game/DeathmatchTest.php
- web/server.mjs
updated_date: 2026-11-28 05:21
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add a mode focused on repeated combat and kill scoring.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Players respawn during the match and the server tracks kills and the final result.
- [x] #2 The mode can be selected and played end to end.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a timed free-for-all preset with one-second respawns and fresh weapons. Reuse the server kill and death stats, award a kill for any opponent, and report the kill leaders when time runs out.
2. Use the existing armed bots, with every other player as an opponent and a new route after respawning. Test both player and bot respawns through the server.
3. Add Solo Deathmatch to the web lobby on Freight Depot. Fill the remaining configured slots with bots. Show the kill scoreboard, respawn status, and final result in the browser.
4. Verify repeated combat, scoring, aim after respawn, and the final result in a live solo browser match. Run the PHP and web regression suites and refresh the local lobby.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The browser launch uses Freight Depot and the configured PLAYERS roster. Deathmatch is a three-minute free-for-all by default. Players respawn after one second with a fresh rifle loadout. Tied kill leaders share the result.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Solo Deathmatch on Freight Depot with one human and bots in the remaining PLAYERS slots. The default free-for-all lasts three minutes. Players respawn after one second with fresh weapons. The server counts kills and deaths and shares first place among tied kill leaders. Hold Tab to view standings and use Back to lobby after the final result.

Verified a full Chromium match with a human kill, bot kills, one-second respawn with full health, aiming after respawn, live and final standings, and a return to the menu. Both bots respawned. Server matches also verified repeated combat with 2, 3, and 6 players. PHPStan and the 398-test PHP suite passed with six skips. All ten web tests passed. The refreshed local lobby serves Solo Deathmatch.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
