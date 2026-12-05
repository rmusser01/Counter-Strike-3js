---
id: TASK-37
title: Split zombie bots between a barricade breach and a carrier cutoff
status: Done
created_date: 2026-12-02 17:46
updated_date: 2026-12-02 18:06
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Coordinate live zombie bots on Switchyard and Mercy Infirmary during cargo deliveries.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Zombies pressure a blocked doorway while teammates take an open doorway toward the carrier delivery route.
- [x] #2 Roles respond to changing cargo, furniture, and available teammates and fall back to normal pursuit.
- [x] #3 Real bot simulations verify both maps and their two barricade choices.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
On both delivery maps the nearest living zombie bot shoves the obstructing furniture while the other bots cross an open entrance and intercept the cargo carrier near the station. The squad can change entrances, replace a fallen breacher and restart after a handoff or a reclosed door. The west approaches have walking clearance and the Mercy drop-off now sits beside the rear corner of the ambulance. The seven coordination regressions passed 12 consecutive runs, including 48 moving-carrier scenarios across the four barricade choices. Composer check passed with clean PHPStan and 522 tests, six skipped. All 67 web tests passed. Hosted survivor matches escaped both maps with the Switchyard workshop and Mercy bay barricades observed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
