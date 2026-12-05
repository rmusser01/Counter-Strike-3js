---
id: TASK-18
title: Add solo Hostage Rescue in the browser
status: Done
created_date: 2026-11-28 04:26
dependencies:
- TASK-9
- TASK-17
labels:
- modes
- bots
references:
- server/src/Bot/CompetitiveBot.php
- test/og/Game/HostageRescueBotTest.php
- web/server.mjs
updated_date: 2026-11-28 04:33
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Start Hostage Rescue alone on Freight Depot and fill the remaining slots with bots that play their side of the objective.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The browser starts a solo Hostage Rescue match for either starting side and fills the remaining configured slots with bots.
- [x] #2 Attacker bots guard active hostages and fight escorts. Defender bots pick up available hostages and carry them to extraction using the normal rules.
- [x] #3 The solo browser match shows objective progress and finishes through the existing round rules.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add a solo entry to the browser practice form for each starting side. Reserve one human slot on Freight Depot and fill the rest using the existing bot launcher. Verify the solo routes and reservation isolation.
2. Allow bots in the Hostage Rescue preset. Reuse armed combat and navigation. Guard bots cover active hostages. Escort bots aim at available hostages, pick them up through normal player controls, and take them to extraction.
3. Verify both starting sides and bot objectives in the server suite and hosted browser. Run the PHP and web checks and refresh the local lobby.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Use the existing Starting side selector and Freight Depot Hostage Rescue rules. The default is Defenders. PLAYERS supplies the total roster size.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Solo Hostage Rescue on Freight Depot for either starting side. One human joins and bots fill the remaining PLAYERS slots. Attacker bots guard hostages and pursue escorts. Defender bots escort waiting hostages to extraction and cover teammates who are carrying one. Bots switch jobs when teams swap at halftime.

Chromium verified both menu choices, the correct human and bot sides, the rescue HUD, a guard bot reaching its post, and a defender bot extracting both hostages to finish a match. In-memory matches also covered both starting sides and halftime with 2, 3, and 6 slots. PHPStan and the 395-test PHP suite passed with six skips. All nine web tests passed. Verified both routes on the refreshed localhost lobby.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
