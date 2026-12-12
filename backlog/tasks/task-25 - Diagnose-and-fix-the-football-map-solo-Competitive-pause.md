---
id: TASK-25
title: Diagnose and fix the football-map solo Competitive pause
status: Done
created_date: 2026-11-28 19:42
updated_date: 2026-11-28 21:19
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Trace the reported 23-second stall in the default-map browser practice match with 19 bots from TASK-22.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Identify the blocking work using recorded and repeatable timing evidence.
- [x] #2 Fix the demonstrated cause and protect against regression.
- [x] #3 Replay full solo Competitive matches on the football map with one player and 19 bots and record worst observed gaps.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The original Windows host log spans 06:37:53 to 06:38:16 UTC across ticks 688–703. No per-tick profile exists for that interval. A repeat with forced SwiftShader recorded 5.47 s elapsed in PHP with no measurable CPU, faults, or GC, while a separate Node heartbeat stalled 4.4 s and the Windows ready queue exceeded 100 threads. Isolating the simulation found a separate 481 ms PHP cycle collection. A rendered replay also put the browser thousands of poses behind. In a longer run the bridge closed the connection with 532,078 bytes queued. On the actual 104,521-triangle football map, spatial indexing preserved the hit, face and distance for all 400 rays (353 blocked) and cut the batch from 8.66 s to 60 ms. The radar now draws at display resolution in one pass, and running produces three footsteps in its first second instead of 100. A regression injecting exactly 23 s into the server clock reproduces six immediate catch-up ticks in the original scheduler. The fixed scheduler spaces them over 50 ms. The solo browser negotiates frame pacing. The relay permits one outstanding replaceable pose, forwards gameplay events with their original roster, and includes the elapsed simulation ticks. Controls sample on an independent timer at the advertised rate, so aiming and movement continue between snapshots. Radar and other periodic HUD paints run on display frames. Legacy clients, multiplayer and the explicit match-server-FPS setting use the original wire protocol. A standard six-round WebSocket client and 19 server-side bots completed 54,304 snapshots in 553 s (tie), with P99 24.30 ms and a maximum 919 ms. Browser replays measure gaps between full states separately from their age on arrival.
A six-round full-resolution SwiftShader replay accumulated up to 33.694 s of stale state. Prefer Performance now reduces the 3D drawing buffer on identified software renderers and keeps the HUD at display resolution. The relay counts incoming traffic as proof of life and rechecks a missed heartbeat. On the final six-round run at an 800 × 450 window, SwiftShader rendered at 400 × 225. One browser player and 19 server-controlled bots, split 10v10, reached a defenders win across 55,603 simulation ticks. The browser acknowledged a keyboard weapon switch. The longest live gap between full updates was 1,033 ms, the oldest live update was 375 ms, and the longest gap including initial rendering was 3,885 ms. The largest logged server delay was 133.9 ms. A hardware-accelerated RTX 3090 replay at default graphics completed a round at 800 × 450 with 19 bots, a 465 ms worst live gap, a 53 ms oldest update, and zero browser exceptions. The six-round run also exposed one landing event for a removed dropped item. A focused regression reproduced the TypeError and verifies both the stale event and a legitimate bomb landing.
After the dropped-item guard was applied, a fresh software-rendered round completed with all 19 bots, a confirmed browser keyboard input, zero runtime exceptions, a longest live update gap of 678 ms, and a maximum relay-to-browser age of 290 ms. The 50 web tests passed. PHPUnit ran 467 tests with 82,137 assertions, no failures and six configured skips. PHPStan reported no errors. The fresh local preview returned HTTP 200 for both the lobby and the corrected game module.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reproduced CPU starvation alongside a browser backlog on the football map. Corrected server catch-up, stadium radar sight checks, running footsteps, software rendering cost and solo snapshot pacing. Standard six-round browser Competitive with 19 bots completed with a worst live gap of 1.033 s. The default-graphics hardware round and final software round completed with worst live gaps of 465 ms and 678 ms respectively. Both one-round runs acknowledged input and finished without browser errors. The original 23-second pause did not recur.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
