---
id: TASK-2
title: Add Infection loadouts and mid-round conversion
status: Done
created_date: 2026-11-27 19:05
dependencies:
- TASK-1
labels:
- infection
references:
- test/og/Game/InfectionTest.php
updated_date: 2026-11-27 19:05
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Build Infection on the Survival preset so a fallen survivor can join the zombie side during the same round.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Survivors start with a USP and knife, while zombies use a knife.
- [x] #2 Fallen survivors respawn as zombies after the configured delay and can control the new life.
- [x] #3 The next round restores the starting sides and loadouts.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Implemented conversion, collision-safe spawn selection, role-aware spectator and scoreboard updates, and next-round reset. Covered by simulation tests and Windows and browser playtests.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
