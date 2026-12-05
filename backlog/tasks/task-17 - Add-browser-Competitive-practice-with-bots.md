---
id: TASK-17
title: Add browser Competitive practice with bots
status: Done
created_date: 2026-11-28 03:05
dependencies:
- TASK-8
- TASK-16
labels:
- bots
- web
references:
- server/src/Bot/CompetitiveBot.php
- server/src/Bot/MatchBot.php
- web/server.mjs
updated_date: 2026-11-28 03:27
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Start a solo Competitive match from the browser to practice the expanded weapon roster. Fill open slots with bots that play the bomb objective on both teams.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The browser can start solo Competitive on either side and buy and use weapons from the existing roster.
- [x] #2 Attacker bots navigate to a bombsite and plant through the normal C4 controls. Defender bots navigate to the active bomb and complete a defuse through the normal controls.
- [x] #3 The standard Infection lobbies still work. Server and live browser checks cover objective events and match results.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a server regression for Competitive filling both teams with bot players. Reuse the existing bot navigation and schedule purchases through PlayerControl in freeze time.
2. Add Competitive bot behavior for buying, fighting, retrieving and planting C4, and holding defuse. Test both objective actions with the actual round rules and make one defender responsible for defusing at a time.
3. Add a Competitive Practice entry to the browser with starting-side selection. Use the expanded buy menu, six-round matches, and $16,000 starting money unless host settings override them.
4. Run the PHP and Node suites and verify browser purchase, bot plant, and bot defuse through the normal lobby.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Competitive Practice in the web lobby with both starting sides, host-sized bot slots, and six rounds starting each half at $16,000 by default. Bots buy weapons, retrieve and plant C4, and defend or defuse using the standard player controls. Competitive practice settings are independent of Infection settings. Chromium confirmed AUG and SG 553 purchases, an attacker bot plant, a defender bot defuse, and the defender win. Separate map probes verified plant and defuse on both shipped maps. The default localhost practice lobby accepted the attacker SG 553 purchase and assigned the first C4 to a bot. The three-player Infection relay and seven JavaScript tests passed. Composer check passed with 388 tests and 6 skips.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
