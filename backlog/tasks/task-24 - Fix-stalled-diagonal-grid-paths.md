---
id: TASK-24
title: Fix stalled diagonal grid paths
status: Done
created_date: 2026-11-28 06:44
updated_date: 2026-11-28 06:50
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Fix the intermittent continuousPointsBetween assertion reported during TASK-23.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A deterministic regression covers the recorded endpoints and verifies a shortest, contiguous path.
- [x] #2 Diagonal steps advance when a projected grid point rounds back to the current cell, and the existing geometry and project checks pass.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The deterministic regression failed against the original implementation. On the path from (-8,-10,-2) to (214,240,246), the projected diagonal target rounded back to (179,201,207). Choosing the next axis from the endpoint for that step restores forward progress. All 32 utility tests and a seeded sample of 2,500 paths passed, including fixed axes and mixed signs.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed diagonal grid traversal when projection rounds to the current cell. Added a deterministic regression for (-8,-10,-2) to (214,240,246) that verifies both endpoints and all 720 unit steps. Verified the regression failed before the fix, all 32 utility tests passed afterward, and 2500 seeded paths completed. Composer check passed PHPStan and PHPUnit (466 tests, 6 skipped). Rebuilt navigation meshes for all five maps.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
