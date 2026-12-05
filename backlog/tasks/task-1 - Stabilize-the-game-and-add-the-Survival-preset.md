---
id: TASK-1
title: Stabilize the game and add the Survival preset
status: Done
created_date: 2026-11-27 19:05
labels:
- engine
references:
- server/src/Core/GameFactory.php
documentation:
- README.md
updated_date: 2026-11-27 19:05
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Make the existing game a stable base for mods. Share the match rules and add a configurable Survival preset without bomb objectives or halftime swaps.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The engine supports Competitive and Survival through the normal server entry point.
- [x] #2 Static analysis and the simulation checks verify the refactor.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the Survival preset and round rules, reduced map cache and rendering overhead, and verified the server and client with the project checks and local playtests.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
