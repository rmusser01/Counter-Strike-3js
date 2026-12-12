---
id: TASK-51
title: Integrate free retro FPS assets and relight Zombie-Alarm
status: Done
created_date: 2026-12-12 05:44
updated_date: 2026-12-12 06:24
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Ship local licensed textures, props, survivor arms and animated characters where available
- [x] #2 Preserve collision, role readability and offline and hosted play on both delivery maps
- [x] #3 Regenerate standalone game and verify automated tests and browser renders
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Optimized and embedded local CC0 art from all five free sources. Sources and adaptations are listed in web/solo/art/README.md. Rebuilt www/switchyard.html with node web/build-solo.mjs (2,609,003 bytes). npm test --prefix web passed 168/168 on the final standalone build, including model, collision and animation regressions. Chrome checked standalone Switchyard, Mercy, Carrier and all four equipment views, and both maps through the local hosted Objective lobby. One hosted Switchyard disconnect during simultaneous full-suite load did not repeat with browser checks isolated. No server rules or collision data changed for this task.
PR verification against master at 9cd6968 excluded the separate FPS and browser pacing tasks. Regenerated the standalone page from the isolated sources (2,607,127 bytes). All 43 focused tests and all 163 tests in the isolated web suite passed. Git diff whitespace check passed.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added textured industrial and medical environments, local furniture and mission props, posed first-person arms and independently animated character rigs for offline and hosted Objective play.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
