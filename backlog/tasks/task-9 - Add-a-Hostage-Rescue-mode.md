---
id: TASK-9
title: Add a Hostage Rescue mode
status: Done
created_date: 2026-11-27 20:15
labels:
- modes
references:
- server/src/Core/GameFactory.php
- server/src/Core/RoundRules.php
updated_date: 2026-11-28 04:22
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add a team mode centered on guarding and extracting hostages.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Players can guard or escort hostages, and the server resolves rounds by rescue, elimination, or timeout.
- [x] #2 The client shows the objective and round result during a full match.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add Hostage Rescue to the server and author two hostage positions on Freight Depot. Defenders interact with E, escort one hostage at a time, and extract both at their spawn. Test pickup, death and handoff, both rescues, elimination, and guard timeout.
2. Send the objective with authoritative match state. Show hostages, extraction, role instructions, rescue progress, and the round outcome in the browser.
3. Add a Hostage Rescue team lobby on Freight Depot with balanced sides and isolated queue reservations.
4. Run the full PHP and JavaScript checks and complete an extraction match through the hosted browser entry point.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The first map is Freight Depot. Defenders escort both hostages to extraction. Attackers win if time expires with a hostage still on the map. The browser uses the existing multiplayer lobby with balanced sides.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the Hostage Rescue preset and browser lobby for Freight Depot. Defenders hold E to escort one hostage at a time and win by extracting both. Attackers win on timeout, and either side can win by elimination. The browser shows the objective, rescue progress, and round and match outcomes. A player leaving during a browser match ends that match and frees the lobby.

Verified pickup, handoff after death, elimination, timeout, two extractions, round reset and rewards, and both sides required at start. `composer check` passed PHPStan and the 393-test PHP suite with six skips. All eight web tests passed. A two-player Chromium match verified click-to-aim, both extractions, the rescue win on both clients, and requeuing after a player left a new match.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
