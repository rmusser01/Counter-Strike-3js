---
id: TASK-31
title: Add survivor stamina and fatigue-based zombie vision
status: Done
created_date: 2026-12-02 17:26
labels:
- zombie-alarm
priority: high
updated_date: 2026-12-02 17:35
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Running tires a survivor and slows exhausted movement. Walking and resting recover stamina. Panic restores stamina and lets the survivor keep the equipped weapon.
- [x] #2 Living zombies can distinguish fatigued survivors in sight. Walls occlude the cue and Carrier marks keep their existing behaviour.
- [x] #3 Verify survivor and Carrier solo play on Switchyard with bots in the browser.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Server movement drives stamina for humans and bots. Ten seconds of running empties the meter, walking and standing restore it, and exhaustion reduces speed by up to 25 percent. Panic restores stamina and keeps the held weapon. Only a living zombie sees orange or red survivor jackets, drawn with normal depth testing. Carrier marks are independent. Chromium verified both Switchyard solo links with two bots: human stamina dropped to 93 and recovered, and Carrier vision applied the orange outfit to a tired bot. PHPStan passed. Full PHP suite finished with 505 tests, six skips and zero failures. All 65 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
