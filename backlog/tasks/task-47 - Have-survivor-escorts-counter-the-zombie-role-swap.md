---
id: TASK-47
title: Have survivor escorts counter the zombie role swap
status: Done
created_date: 2026-12-05 01:24
dependencies:
- TASK-38.4
updated_date: 2026-12-05 01:32
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
After a live zombie role swap on Switchyard or Mercy Infirmary, the escort can lure the new chaser away or take the mission item from a bot carrier when it has a clearer route past the new guard.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The escort pulls the new chaser away on both maps while the other zombie covers the station.
- [x] #2 A bot handoff requires safe reach and a clearer route and makes the chase follow the new holder.
- [x] #3 Shared JavaScript and the rebuilt standalone pass the existing suite and regressions on both maps.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Confirmed live furniture-triggered swaps, both escort choices, and rejected unsafe passes on both maps. The Objective suite passed 51 tests including hosted and portable execution. A final full run is in progress while TASK-46 updates independent timing code.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
After either delivery map swaps zombie roles, a survivor escort can flank and distract the chaser for up to two seconds. A bot carrier can instead hand off within reach to an escort with a substantially shorter navigable route around the guard. The guard keeps station duty and the chaser tracks the new holder. Map-specific regressions cover flank acquisition, pursuit, loss of the decoy, safe delivery after a handoff and rejection when the guard cuts off the escort. Verified the portable build, all 51 Objective tests and the final full suite of 156 tests.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
