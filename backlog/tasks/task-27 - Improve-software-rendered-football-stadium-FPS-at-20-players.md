---
id: TASK-27
title: Improve software-rendered football stadium FPS at 20 players
status: Done
created_date: 2026-11-28 22:31
updated_date: 2026-11-28 23:37
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Diagnose the 6.8 FPS SwiftShader result, improve actual rendered frame cadence, and compare a complete solo Zombie-Alarm Survival match on the football map against the previous 19-bot result.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Measure the source of software frame cost using representative football-map views.
- [x] #2 Reduce the measured bottleneck while retaining visible gameplay and the previous protection against server stalls.
- [x] #3 Complete the same full 19-bot match and compare drawn FPS, frame gaps and live update stalls with TASK-26.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
TASK-26 baseline recorded 3,806 SwiftShader draws in 560 seconds at 400x225 (6.8 FPS), P99/max live frame gaps 226/489 ms, P99/max live update gaps 76/718 ms, and 97 simulation ticks/s. Captures used the real football map, 19 bot models and WebGL fences. At midfield with zero bots visible, 316,611 character triangles still entered the rasterizer. The whole view took 57-62 ms per draw, or 25-27 ms when offscreen figures were excluded. Conservative camera/fog culling produced identical pixels across three captured views. Simplifying eight small figures in a crowded view cut the median from 65.6 to 54.4 ms and changed 289 of 90,000 pixels by more than one channel count. The distant asset reuses original UVs, materials, vertices, and skin weights and has 2,387 triangles versus 16,845. A fixed spawn view and identical geometry measured 9.6/10.1 FPS under old pacing and 19.4/22.0 with the fence-based work estimate. Old pacing added a median 48-54 ms of idle time after the fence had signalled. Nine focused regression checks passed, including immediately changing scope, body and weapon margins, spectator visibility and late polls.
A live crowded-match trial showed why reducing fence idle time alone was insufficient. It submitted 4,116 frames over 231 seconds but the match reached only 9,136 ticks and a 1,336 ms live update gap. The Chrome software GPU consumed 5.73 CPU cores at AboveNormal while the PHP server consumed 0.09 at Normal. A diagnostic 17-second switch to equal priority increased the observed simulation rate from 25.4 to 78.4 Hz, which dropped to 45.7 after restoring the setting. The trial was stopped after measuring this. The product instead uses the elapsed ticks already delivered by the solo relay to back off drawing when simulation time falls behind, then increases rendering again as it recovers. The clean full replay uses fresh processes at their default priorities.
The first complete adaptive trial preserved 95.3 simulation ticks/s and a 6-0 win, but drew only 3,556 frames in 585 seconds (6.1 FPS). Midmatch priority sampling is diagnostic only; it gave no sustained benefit when this limiter was active. No OS scheduling change is included. The flaw was that a brief combat or scheduling delay could grow the minimum render interval to 200 ms independent of actual raster cost. The correction bounds that interval by the observed work of the preceding draw. A further stadium test compacted visible faces into one index buffer per original material while maintaining face order. At midfield 119,281 submitted triangles became 30,504, and at spawn 187,741 became 80,298. All three fixed-view image comparisons were pixel-identical. World queries retain the original geometry and indexed raycasts. The 12 focused tests cover repeated uploads, fog transitions, screen-crossing triangles, shared skin attributes, software draw pacing and recovery.
The normal-priority optimized full replay completed six rounds, Survivor 6-0, 20 unique spawns each round, zero browser errors. At the same 400x225 output it submitted 10,834 frames in 751 seconds (14.4 FPS). P99/worst live draws were 122/329 ms, updates 68/755 ms, and relay age 22/77 ms. The baseline was 6.8 FPS, 226/489 ms, 76/718 ms and 55/179 ms. The effective server clock slowed under shared CPU load. Windows independently measured 15.3-15.5 ms median sleeps for requested 6, 9 and 10 ms. Testing bounded deadline recovery against the existing timing policy on the same running game.
Under sustained software-renderer load, repeatedly alternating the original and bounded PHP deadline policy within one 19-bot game measured 65.7 vs 90.5 Hz over the first nine paired four-second live windows. PHP discarded ordinary 20-99 ms scheduling overruns in full. The new server rule recovers up to three ticks after a short overrun and discards a pause of 100 ms or more. Two regression cases failed before the change and all three timing cases now pass, including recovery from the previous 23-second stall. A new full replay uses the product scheduler with no diagnostic hooks or process-priority changes.
The completed clock crossover had 14 measured four-second live windows per policy after startup: 64.0 Hz with the old deadline reset and 90.6 Hz with bounded recovery. The same browser, bots and active round ran throughout. The prior full regression passed all 60 web tests and PHP ran 468 tests with six skips. A fresh full match with both fixes started after the crossover exited.
Final acceptance used Chrome SwiftShader at 400x225 in an 800x450 window, standard football Survival, normal process priorities, one automated browser player and 19 server bots. All six rounds began with 20 distinct spawns, one Carrier and 19 survivors. The survivors won 6-0, with 29 conversions and zero browser errors. The browser drew 9,294 frames in 626 seconds (14.85 FPS vs 6.80) and received 55,942 elapsed ticks (89.36 Hz vs 97.00). P99/worst live draw gaps improved from 226/489 to 121/172 ms. P99/worst live state gaps changed from 76/718 to 79/1,523 ms. Relay-to-browser age improved from 55/179 to 23/79 ms. A distinct loading interval was 4.53 seconds versus 3.43 seconds previously. The 1,523 ms live gap coincided with the PHP server recording tick 7,306 as 1,534.9 ms late. Browser frames continued. The render-only full trial averaged 74.22 simulation Hz, versus 89.36 Hz after bounded clock recovery. Files: vendor/.codex-tools/alarm20-verified-result.json, alarm20-stadium-clock-final-result.json and alarm20-stadium-pixels-live-measurements.json in the same directory. All 60 web tests passed, PHPUnit ran 470 tests with six skips and no failures, PHPStan reported no errors, and git diff --check passed.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Measured offscreen player skinning, offscreen stadium triangles, and false idle time in the software frame limiter. The software-rendered 19-bot full match improved from 6.8 to 14.85 FPS, with worst live draw gaps falling from 489 to 172 ms at the same resolution. The clock now recovers up to three missed ticks after short delays. All six rounds completed. Simulation throughput was 89.36 Hz versus the original 97.00 Hz; the worst live server update gap was 1.523 seconds versus 0.718 seconds. Verified renderer visibility, distant character detail, world ray queries, the 23-second recovery regression, the full web and PHP suites, and PHPStan.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
