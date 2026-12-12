---
id: TASK-40
title: Retarget the horde after a survivor door switch or cargo handoff
status: Done
created_date: 2026-12-02 18:48
updated_date: 2026-12-02 19:33
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On Switchyard and Mercy Infirmary coordinate one zombie pursuing the current delivery carrier with another intercepting the updated route.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A survivor doorway switch redirects a distinct zombie onto the new route while another pursues the carrier.
- [x] #2 A handoff retargets pursuit and interception to the recipient, clearing obsolete roles when cargo or the squad is lost.
- [x] #3 Bot simulations verify both reactions on both maps and preserve ordinary barricade play.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Switchyard and Mercy Infirmary now assign one zombie to chase the current cargo holder and a different zombie to intercept the new doorway or guard the station once the carrier is inside. The horde observes human turns, bot diversions and cargo transfers, routes around nearby bodies, and replaces fallen partners when possible. An initial approach to the only open entrance preserves the original breach. Verified actual strikes on the new holder in four handoff scenarios, doorway switches on both maps, a human-controlled turn, death/reinforcement, drops and delivery. All 33 focused tests passed in 12 consecutive runs. Composer check passed PHPStan and 545 PHPUnit tests, with 6 performance tests skipped. All 80 browser and host tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
