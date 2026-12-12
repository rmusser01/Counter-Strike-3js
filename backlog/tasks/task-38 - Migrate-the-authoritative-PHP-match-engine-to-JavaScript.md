---
id: TASK-38
title: Migrate the authoritative PHP match engine to JavaScript
status: Done
created_date: 2026-12-02 18:06
updated_date: 2026-12-03 17:28
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run the shared match simulation in JavaScript, locally in a browser worker for solo play and in Node for hosted multiplayer. Use the PHP implementation as a gameplay reference during the migration.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A complete solo Switchyard round runs directly from a file with bots and no server.
- [x] #2 Port and verify the remaining gameplay, bot AI, maps and game modes against their existing scenarios.
- [x] #3 The Node host runs authoritative multiplayer using the JavaScript simulation and the shipped game no longer requires PHP or Composer.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The checked-in standalone Switchyard file runs the same JavaScript simulation modules exercised by the Node tests. The browser worker advances at 30 ticks per second. Port remaining gameplay under TASK-38.2 and switch hosted multiplayer and development tooling under TASK-38.3.
Normal browser solo and multiplayer Objective play on Switchyard and Mercy Infirmary have moved to JavaScript under TASK-38.4. The remaining hosted modes and direct desktop server still run PHP. Continue implementing new delivery-map gameplay in the shared JavaScript simulation used by the worker and Node host.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
All project PHP source, tests, Composer packages, executables and build configuration were removed from the checkout. Browser multiplayer, local solo, direct desktop, the map tools and recordings now use JavaScript. The checkout-wide scan includes ignored build output and dependencies. All 144 Node tests passed and all 70 project JS modules passed syntax checks. Confirmed real browser and packaged desktop gameplay, a clean staged deployment and four original recordings. The local pre-migration working files were preserved outside the repository. The Docker image and Blender UI were not executed locally.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
