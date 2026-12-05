---
id: TASK-11
title: Rotate maps between matches
status: Done
created_date: 2026-11-27 20:15
dependencies:
- TASK-6
labels:
- maps
references:
- cli/server.php
- web/server.mjs
updated_date: 2026-11-28 05:36
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Let a host cycle through a configured pool of playable maps between matches.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The host can configure a rotation of supported maps.
- [x] #2 Successive matches load the selected maps for all participants.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Configure and validate an ordered map pool, bind entrants to the map chosen by the host, and verify successive multiplayer matches and wraparound.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The host reserves one map for each joining socket before asset loading, checks the client login against it, and advances the shared pool once a live rotating match closes. Fixed-objective matches and pre-game failures leave the pool in place.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added GAME_MAP_ROTATION with ordered map IDs, startup validation, wraparound and legacy GAME_MAP support. Verified three successive two-player matches on Depot, Football and Depot, with an intervening fixed-map Hostage Rescue match, abandoned reservations and a failed launch. A Chromium lobby tab opened before the preceding match joined the next map with a second player, rendered the HUD and received game over. Solo Deathmatch and Competitive Practice shared the same rotation. All 17 web tests passed on the updated checkout.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
