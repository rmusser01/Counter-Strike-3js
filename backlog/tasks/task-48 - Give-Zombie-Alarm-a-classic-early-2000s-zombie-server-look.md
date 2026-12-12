---
id: TASK-48
title: Give Zombie-Alarm a classic early-2000s zombie server look
status: Done
created_date: 2026-12-12 04:49
updated_date: 2026-12-12 05:13
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Give the playable Zombie-Alarm maps original textured surfaces, atmospheric lighting and distinctive landmarks.
- [x] #2 Make survivors, zombies and first-person views recognizable with a compact classic HUD that preserves gameplay information.
- [x] #3 Check the browser presentation in both roles, keep other modes intact and verify the offline build and test suite.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Merged the only open PR (#1) at 91c4c56. The portable and hosted renderers now share the evening sky and map finish. Checked early survivor and Carrier frames in Chrome on Switchyard, Mercy and Relay, and corrected a first-frame hand visibility bug.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged PR #1 (91c4c56) into master and confirmed no open PRs remain. Added an original Three.js lobby render, textured industrial and clinic surfaces, dusk skyline, environmental lighting, character poses, first-person models, role-sensitive amber HUD and green radar. Rebuilt the single-file game. Final npm test --prefix web passed all 163 tests, including three new rendering regressions and the portable build check. Checked all five maps in Chrome, including both roles on Switchyard, Mercy and Relay, hosted and offline paths, and a Competitive comparison. One headless Relay check stalled. Two fresh Carrier runs succeeded, the last with no browser errors. Git diff --check passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
