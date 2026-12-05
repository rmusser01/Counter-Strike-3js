---
id: TASK-30
title: Choose between two barricade doors and preserve the cargo route
status: Done
created_date: 2026-12-02 17:24
updated_date: 2026-12-02 17:38
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Add a second real barricade opening on each delivery map. Have the escort choose using live zombie positions and keep a walkable delivery route clear for the teammate carrying the item.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Switchyard and Mercy Infirmary each have two physically barricadable doorways.
- [x] #2 Different zombie approaches can lead the escort to choose either doorway on both maps.
- [x] #3 The escort avoids obstructing the carrier route, including when neither placement is safe, and teams can finish both maps.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Both second doorways were tested with physical pushes and three collision lanes, and all 21 randomized supply/cargo/mission sites per map have alternate access. Escorts rank live zombie approaches, verify the carrier walking route against the entire push footprint, and step out of the carrier lane during regrouping. Across six seeds per map the autonomous teams finished all 12 missions in the final simulation, including a repeated Switchyard carrier-congestion scenario.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the west signal-box doorway and ambulance-bay doorway as second barricade choices. Escorts score nearby living zombies and their approach, can redirect as pressure shifts, and reserve the remaining cargo path before each push. They leave the lane clear when neither opening is safe and step aside for the carrier. Actual hosted solo matches on both maps saw the new door closed during the carry and survivors escape. Verified physical collision and alternate access on both maps, autonomous escapes across six pickup seeds on each, and live horde redirection. Composer check passed PHPStan and PHPUnit (506 tests, six skipped). All 65 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
