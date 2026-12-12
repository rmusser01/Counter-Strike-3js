---
id: TASK-39
title: Have survivor carriers evade zombie cutoffs and pass cargo to a better-placed
  teammate
status: Done
created_date: 2026-12-02 18:11
updated_date: 2026-12-02 18:29
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
React to pressure ahead of a delivery on Switchyard and Mercy Infirmary.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Carriers bypass a threatened approach through a clearer physically open doorway.
- [x] #2 Nearby survivor teammates can take over cargo when they have a clearer route, with safe ownership and continued delivery.
- [x] #3 Real bot simulations exercise both reactions on both maps and preserve existing gameplay.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The fuse and cooler carriers compare open delivery entrances against zombies ahead, route around the guarded threshold and let the escort protect the chosen crossing. An eligible nearby teammate with a verified clear route can take the cargo directly. Ownership, recovery and handoff timing stay authoritative, and a carrier in reach of the station delivers immediately. Verified 12 counterplay regressions in 10 consecutive runs, including both maps, real coordinated horde splits, last-moment detours, successful teammate deliveries and trailing-threat controls. Composer check passed with clean PHPStan, 537 PHP tests and six skips. All 74 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
