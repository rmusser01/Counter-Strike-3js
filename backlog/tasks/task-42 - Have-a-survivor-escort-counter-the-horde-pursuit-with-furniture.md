---
id: TASK-42
title: Have a survivor escort counter the horde pursuit with furniture
status: Done
created_date: 2026-12-02 19:42
updated_date: 2026-12-02 20:32
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
During a delivery on Switchyard or Mercy Infirmary, let one escort delay the assigned chaser with movable furniture while preserving a path past the station guard.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The designated escort targets the pursuing zombie with a physical furniture push during a live horde split.
- [x] #2 The escort protects a walkable route past the station guard, declines an unsafe push, and reacts to changes in the cargo or pursuit.
- [x] #3 Game simulations exercise the response on both maps and verify existing delivery and barricade behavior.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The escort now checks the actual chaser route and the complete push footprint against a shared guarded route to a usable station approach. A regression reproduced unnecessary pushes after both doors were behind the chaser. Another reproduced the guard incorrectly abandoning the station when the cooler carrier rounded the ambulance inside the room. Prior horde, carrier counterplay and trail simulations passed after both fixes.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
On Switchyard and Mercy Infirmary the selected escort uses a real furniture shove against the assigned chaser. It checks the entire push against the current carrier route through the doorway and around the live guard to a usable station position. The carrier can follow that route after a handoff. The escort rechecks cargo, roles, moving bodies and walls and skips doors the chaser has passed. Four live scenarios cover running immediately and waiting for cover on both maps. The cover scenarios observe the chaser physically moving the obstruction. All four verify delivery past the living guard. Final composer check passed PHPStan and 558 PHP tests with six timing benchmarks skipped. All 83 web tests passed after regenerating the default map navigation cache with a 600 MB PHP limit. The focused 58-test suite passed twelve consecutive runs, and the immediate Mercy handoff also passed 32 repetitions.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
