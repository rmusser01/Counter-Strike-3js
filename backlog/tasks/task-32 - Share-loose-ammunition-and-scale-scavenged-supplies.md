---
id: TASK-32
title: Share loose ammunition and scale scavenged supplies
status: Done
created_date: 2026-12-02 17:26
labels:
- zombie-alarm
updated_date: 2026-12-02 17:57
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Survivors can unload and drop selected ammo types and quantities for others to collect.
- [x] #2 Supply availability reflects the starting player count and bots can use shared ammo.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Survivors can unload the equipped gun into reserve and drop one or five compatible rounds. Bots collect loose ammunition, reload and fire. Authored caches gain one use per three starting players, rounded up, including bots. Verified a real Chrome solo Switchyard match: the friendly bot collected five light rounds, its reserve rose from 12 to 17, and the HUD confirmed the pickup. Three focused PHP tests passed (32 assertions), all 67 web tests passed, and PHPStan passed. The full PHP suite reported one failure in the Infirmary escort barricade scenario.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
