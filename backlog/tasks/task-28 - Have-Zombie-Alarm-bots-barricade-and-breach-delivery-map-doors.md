---
id: TASK-28
title: Have Zombie-Alarm bots barricade and breach delivery-map doors
status: Done
created_date: 2026-12-02 16:49
updated_date: 2026-12-02 17:01
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Give survivors a furniture defense role during a teammate delivery and let pursuing zombies clear or bypass blocked doors on Switchyard and Mercy Infirmary.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Survivor bots place furniture across an actual doorway while a teammate carries cargo on each map and the delivery remains completable.
- [x] #2 Zombie bots can push a furniture obstruction or take a passable alternate route and resume pursuit.
- [x] #3 Simulation tests exercise both shipped maps and cover assignment and recovery as cargo or obstacles change.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Ran two autonomous survivor bots from normal spawn positions across three pickup seeds on each map. In all six objective matches one bot moved the cabinet or sofa fully into its doorway, its teammate carried the cargo, and the mission finished. Shipped-map zombie tests exercised both pushing through and detouring around an occupied piece. Confirmed both door targets in Chromium and the editor import/export workflow.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Survivor bots now assign one teammate to place the workshop cabinet or waiting-room sofa during a delivery, release on failed or displaced furniture, and reassign after a new pickup or escort death. Zombie bots use the normal collision and use rules to breach a doorway and take an alternate route around pinned furniture. Added editor controls for physical door targets. Both hosted solo maps showed live cargo, a closed doorway during the carry, and a survivor escape over WebSocket. Six seeded simulation rounds completed. All 64 web tests passed and Composer check passed PHPStan and PHPUnit (489 tests, six skipped).
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
