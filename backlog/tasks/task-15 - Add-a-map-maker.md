---
id: TASK-15
title: Add a map maker
status: Done
created_date: 2026-11-27 20:44
dependencies:
- TASK-6
labels:
- maps
- tooling
references:
- www/resources/map/depot.layout.json
- www/assets/js/MapLayout.js
- server/src/Map/LayoutMap.php
updated_date: 2026-11-27 22:24
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Build a visual tool for creating and editing maps in the layout format introduced with Freight Depot.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Start a blank map or open an existing .layout.json file for editing.
- [x] #2 Place and resize walls, cover, buy zones, and bombsites. Set spawn positions and facing for both teams.
- [x] #3 Preview the layout and flag missing spawns, missing Competitive objectives, and objects outside the map bounds before export.
- [x] #4 Export a .layout.json file that the server and browser load as-is, and complete a Competitive playtest on an exported map.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Use the shared layout format and cover blank drafts, Freight Depot import, and export validation with Node tests.
2. Build the browser editor with a top-down plan, snap grid, placement and resizing tools, object inspector, and JSON import and export. Expose it from the game menu.
3. Verify the editor in Chromium and complete a Competitive match from a downloaded layout. Record the results and close the task.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added a top-down map editor to the browser and Windows game menus. Verified blank maps, local layout imports, the Freight Depot example, placement, moving and resizing, numeric properties, team facing, validation, and JSON download in Chromium. Played a complete Competitive round on the downloaded Switch Yard layout with both team spawns, a rifle purchase, and a bomb plant. Fixed navigation mesh generation at open ground edges and rebuilt both shipped caches. Packaged Electron opened the editor and returned to the game. The local Infection lobby passed on both shipped maps. All six Node layout tests passed. Composer check passed with 359 PHPUnit tests reported, including six skips.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
