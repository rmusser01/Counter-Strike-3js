---
id: TASK-29
title: Fix the football Zombie-Alarm server hitch at 19 bots
status: Done
created_date: 2026-12-02 16:50
updated_date: 2026-12-02 17:34
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Investigate the 1.53-second PHP overrun recorded during TASK-27 and replay a standard six-round football Survival match with one browser client and nineteen bots on SwiftShader.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Trace the slow server tick and isolate its cost under a representative match workload.
- [x] #2 Fix the verified cause and check gameplay and server correctness.
- [x] #3 Complete the 19-bot software-rendered match and compare tick rate, actual FPS and live stalls with TASK-27.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The November baseline records 1,534.9 ms server lateness on tick 7,306 with uninterrupted draws; the CPU sampler began later and caught 640 ms of PHP CPU during a 1,009 ms late tick. In a new instrumented same-map 19-bot run, 329.6 ms of the slowest 353.05 ms combat tick was inside game projectile collision for three pistol traces and five shotgun pellets taking over 15 ms each, with zero GC time. Separate early tick 698 spent 336.1 of 340.06 ms in the PHP collector. The two-round diagnostic reached 98.5 simulation Hz and 18.04 FPS, showing that host load and combat variation affect raw wall time.
Across 55 recorded football combat inputs, ordinary attacks made 117,794 historical pose applications, 239,850 floor lookups and 665,246 character-sphere transforms. Each temporary movement also queried the floor. In a mixed pistol/shotgun workload replaying the same positions, original collision processing took 5,054.2 ms, worst action 265.6 ms. The fix retains conservative current and historical player bounds for each trace sample and rejects body spheres outside the sample height before transforming them. Collision processing fell to 1,373.8 ms, worst action 59.8 ms. Both replays produced the same SHA-256 for 105 player hits, hit order, surfaces, damage, terminal positions and restored poses. A new regression first failed because an empty part of the trace rewound a distant opponent. All 15 focused tests pass. A separate before/after simulation moved a 97 ms live GC scan to a 113 ms pre-match collection with zero live collections. The standard six-round verification uses the same game, default process priorities, 19 bots and unchanged 400x225 SwiftShader renderer.
The final standard match finished 6-0 to survivors in 587 seconds, with 58,672 elapsed ticks, 12,904 actual draws, 41 conversions and zero browser errors. All six rounds maintained 19 server bots, 20 unique spawns and one initial Carrier. The previous full result was 89.36 ticks/s and 14.85 FPS; the fixed run was 99.95 ticks/s and 21.98 FPS. P99/worst live state gaps were 58/149 ms versus 79/1,523 ms. P99/worst draw gaps were 77/238 ms versus 121/172 ms. The 238 ms draw was observed in the opening nine seconds. Initial loading was 2.64 s versus 4.53 s. The largest server lateness warning was 91.5 ms, with warnings rate-limited. Raw browser reports are vendor/.codex-tools/alarm20-hitch29-fixed-result.json and vendor/.codex-tools/alarm20-stadium-clock-final-result.json. The old trace contains no call stack on tick 7,306. The initial two-round instrumented repeat already ran faster under this session's host load; the identical-input collision replay measures the code improvement directly.
Final verification: the ordinary 55-action replay reduced historical pose applications from 117,794 to 6,065 and sphere transforms from 665,246 to 87,832. A separate 55-action off-angle replay, including 30 complete misses, produced the identical hit/damage/position digest and 52 hits on both code paths. The focused shooting, hitbox and server suites passed 95 tests (2,600 assertions). Full PHP suite: 506 tests, 82,636 assertions, 6 skipped, 0 failures. Web: 64 passed. Full PHPStan: no errors. All five navigation meshes were rebuilt and loaded successfully from cache. Git diff whitespace check passed. The concurrent Switchyard barricade tests also passed in the final full suite. Verification logs are vendor/.codex-tools/hitch29-unit-check.log, hitch29-web.log and hitch29-stan-check.log.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed the reproducible combat hitch by bounding per-sample historical hit detection and rejecting impossible body-sphere heights, and moved the initial bot-map collection before the live clock. The full six-round football match with 19 bots averaged 99.95 of 100 ticks/s and 21.98 SwiftShader FPS, up from 89.36 ticks/s and 14.85 FPS. Worst live update gap decreased from 1,523 ms to 149 ms. P99 draw gap fell from 121 ms to 77 ms, though the single worst draw gap grew from 172 ms to 238 ms. The original 1,535 ms late tick lacked a stack trace. Direct replay of identical combat inputs verified a 73% reduction in collision time with identical game outcomes.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
