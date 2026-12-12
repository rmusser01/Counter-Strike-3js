---
id: TASK-6
title: Expand the playable map pool
status: Done
created_date: 2026-11-27 20:15
labels:
- maps
references:
- cli/server.php
- www/assets/js/start.js
updated_date: 2026-11-27 20:41
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add original map variety beyond the current football-themed map.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 At least one additional original map is available for Competitive play.
- [x] #2 Clients and the server load the same map, and players can spawn, buy, plant, and complete a match on it.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Building Freight Depot as an original map. The server collision, browser scene, and radar will use the same layout data.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added Freight Depot as a selectable original map with two bombsites. Server collision, the browser scene, and radar use the same layout. Verified spawn, purchases, planting, defusing, and match completion at both sites in Competitive simulations. Completed live Competitive matches in Chromium over WebSocket and packaged Electron over UDP. Verified that correcting a map mismatch reuses the first slot. The shared Infection lobby passed on Freight Depot and the football map. Composer check passed. PHPUnit reported 358 tests, including 6 skips. Docker build verification was unavailable in this workspace.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
