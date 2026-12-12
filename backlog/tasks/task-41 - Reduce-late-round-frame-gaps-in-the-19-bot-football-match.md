---
id: TASK-41
title: Reduce late-round frame gaps in the 19-bot football match
status: Done
created_date: 2026-12-02 18:48
updated_date: 2026-12-02 19:42
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Trace the late frame and explain the high-percentile change.
- [x] #2 Fix the measured rendering or pacing cost and verify correctness.
- [x] #3 Finish the standard six-round 19-bot football match and compare frame tails, actual FPS and server rate.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Previous round-six worst draw was 162 ms at 512,110 ms after first round start, 398 draw calls, 6 ms JS submission. All twelve gaps >=135 ms occurred in round six, when the local player was stationary at (8975,440,10888), facing the next route waypoint. Nearly 90 seconds of ~360,000 triangles and 365-395 calls per draw brought cumulative P99 from 66 ms at the end of round five to 86 ms. The earlier 77 ms match had a different final round. The original report has no per-fence timestamp for the specific outlier.
Reconstructed that camera and a repeatable 19-bot survivor-spawn crowd using actual assets, with 489 calls and ~443k triangles. With the previous pacer, an observed 193 ms interval had a signaled GPU fence after 87 ms, ten skipped callbacks after completion and a 5.5 ms submission. Most ordinary dense draws spent their time waiting for SwiftShader; ~316k triangles belonged to skinned bodies. The old detail selector subtracted the 200-unit weapon/culling sphere radius when estimating body size. In alternating comparisons at identical transforms, using projected body-center height and a 96-pixel full-detail threshold reduced triangles from 443,208 to 240,796 at 488 calls. At 400x225 the mean RGB change was 0.216/255; 0.48% of pixels changed by more than 8 channel values. Repeating the reference produced identical pixels. The fixed pacer spends only its simulation-driven extra idle allowance after completed GPU work when it has an authoritative clock, and preserves fence gating, clock-free fallback and slow-server backoff. Tests for both cases failed before the fixes. Results in vendor/.codex-tools/alarm20-tail41-{fence,lod-ab,pixels}-fixture.json.
Alternating the original and final production renderer twice on one frozen 19-bot view matched the historical draw count (395). Geometry dropped from 354,612 to 210,032 triangles per draw (40.8%). Discarding the first two seconds of each 13-second phase, the P99 gaps were 175/117 ms and 582/303 ms (original/fixed); sustained load varied significantly between pairs. An intermediate full replay revealed that the slow-clock budget could still skip ten callbacks after a fence was complete. The final fix caps the entire extra wait at 16.7 ms following observed completion when the authoritative clock is available. Three new regression cases cover mid-distance projected geometry, healthy-clock long frames, and slow-clock long frames. Both historical P99 figures use live intervals between actual WebGL draws.
Two final standard six-round matches completed at 400x225 on SwiftShader, with the browser plus 19 server bots, 20 distinct spawns and a 6-0 survivor victory in both. The first recorded per-fence telemetry and drew 14,089 times in 746 s (18.89 FPS, 79.08 ticks/s, live draw P99/max 193/658 ms). Round one had a 32,878 ms live state delivery gap and several seconds of lateness in the PHP host log. The 658 ms draw was on a light (24,781 triangle, 72 call) frame, with one skipped callback after observed fence completion. Subsequent round P99/max values were 77/128, 77/130, 72/108, 68/102 and 84/137 ms. The timing probe was absent during the first run's server stall, so its exact stack is unknown.
The confirmation used the original browser harness plus timing probes around PHP tick stages. It drew 12,944 times over 624 s, at 20.74 FPS and 94.57 ticks/s. Live draw P99/max were 76/142 ms versus 86/162 ms in TASK-36 and 77/238 ms in TASK-29. Live state delivery P99/max were 66/785 ms. The original round-six spike did not recur in either final round six (both peaked at 137 ms). The confirmation server probe recorded bot updates as the largest phase in 37 of 45 samples exceeding 100 ms, including 764 of 772 ms at tick 19,188. The full throughput of either run remained below TASK-36's 22.15 FPS and 99.85 Hz. Both harnesses exited successfully with zero browser errors. Raw reports: vendor/.codex-tools/alarm20-tail41-release-result.json and alarm20-tail41-confirm-result.json. Server samples: vendor/.codex-tools/tail41-confirm-ticks.jsonl. All 80 web tests passed serially with bundled PHP, and git diff --check passed on the four scoped source/test files.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The crowded round-six view kept small bodies at full detail and a completed GPU fence could trigger a second long wait. The matched 395-call scene dropped from 354,612 to 210,032 triangles, with lower P99 on both alternating comparisons. The final two full-match draw P99/worst values were 193/658 and 76/142 ms. Both round-six maxima were 137 ms. Whole-match FPS/tick rate were 18.89/79.08 and 20.74/94.57. Bot-update hitches remain a measured limit. All 80 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
