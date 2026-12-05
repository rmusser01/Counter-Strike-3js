---
id: TASK-38.3
title: Move hosted matches and build tooling off PHP
status: Done
created_date: 2026-12-02 18:18
parent_task_id: TASK-38
updated_date: 2026-12-03 17:28
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Run the shared JavaScript simulation behind the existing Node lobby. Preserve the browser client and supported desktop entry points, then retire the PHP runtime and Composer setup.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A real multiplayer round covers join, inputs, shared state, bots, rotation and end-of-match on the JavaScript host, including a 20-player lobby.
- [x] #2 Map and asset generation, the documented setup and the shipped runtime work on a clean checkout without PHP or Composer.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Started the hosted cutover with TASK-38.4. Switchyard and Mercy Infirmary Objective queues run the shared simulation inside Node, including pinned-map and hosted solo paths. In a scratch host without Composer dependencies or a working PHP binary, both maps produced real match snapshots. A separate smoke joined 20 human seats with distinct IDs and observed their movement on Mercy. Other rulesets, desktop and build tooling still need migration.
Started final cutover of the browser lobby, direct desktop UDP clients and asset tools. The desktop client and full Three.js renderer will continue to use their existing equipment and controls through a JavaScript wire adapter.
Retired original project runtime sources, Composer manifests, installed packages and build steps. Verified the packaged Windows Electron client actually joined a Node-hosted match over UDP and displayed Freight Depot, the scoreboard and the rescue HUD. Also tested mixed UDP/WebSocket seats in one round, and both map and player development viewers in Chromium.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Migrated all normal lobby queues, direct UDP and WebSocket connections, replay and asset tooling, CI, container and release packaging to Node. Tested the complete hosted rotation, custom layout, private voice, 20-player matches and mixed UDP/WS round. A packaged Windows Electron client joined Freight Depot and rendered its 3D rescue HUD. Clean staged deployment installed its only server package from the npm cache, baked and reused all five navigation caches and served both live authorities under read-only filesystem permissions. The Windows package matches the standalone source. All 144 integrated tests passed. Docker and Blender executables were unavailable for end-to-end tool runs.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
