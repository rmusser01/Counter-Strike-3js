---
id: TASK-45
title: Reduce solo football snapshot latency and recover software FPS
status: Done
created_date: 2026-12-02 20:32
updated_date: 2026-12-02 20:50
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Measure where the live-update tail regressed between simulation, relay and browser.
- [x] #2 Fix measured latency and rendering costs with coverage for snapshot ordering and pacing.
- [x] #3 Complete the standard six-round 19-bot football Zombie-Alarm match and compare live gaps, FPS and tick rate.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The 66 ms baseline had a 29 ms P99 from WebSocket send to browser delivery. The 162 ms replay had 157 ms P99 on the same outbound segment even though PHP held about 99.5 Hz and logged fewer >100 ms overruns. The earlier run did not trace whether each late send was waiting on deflate or the client. It also had slower display callbacks (89 vs 36 ms P99), so browser scheduling contributed additional variability.
In a same-game one-round crossover, the upstream UDP gap remained 17-21 ms at P99 in all phases. Natural compression P99s varied with load, from 35 to 47 ms between updates. Delaying completion of 1 in 25 compressed writes by 120 ms reproduced a 140 ms delivery P99 and 125 ms send-to-browser P99 while UDP and display callbacks remained at 17 and 20 ms at P99. Later messages waited behind a pending compressed write even when those messages had compress:false. The two plain loopback phases had 41/47 ms update P99 and 15/22 ms send-to-browser P99 with no frames left in the sender queue. Raw samples are vendor/.codex-tools/alarm20-cadence45-compare-delivery.json and cadence45-compare-wire.jsonl.
Direct loopback peers using either solo frame-pacing protocol now send snapshots as plain text frames. Compression negotiation and other routes preserve their existing behavior. The regression test negotiated deflate, received full-sized 20-player updates, preserved movement/taps and counted 207 unexpected compressed frames on the original host.
The same integration scenario passed after the change without decompressing any game snapshot. It kept compression negotiated, received snapshots above 4 KiB and verified held movement, one shot, release and input expiry. In the delayed-write reproduction, 16 later uncompressed messages still spent at least 20 ms waiting for their writes. The worst uncompressed message was 123 ms old at delivery after waiting 121 ms to be written behind a compressed frame.
The final run reused the previous headless Chrome harness and stock six-round football Survival rules at 400x225 SwiftShader. One browser player and 19 server bots used 20 distinct positions every round and completed a 6-0 Survivors win with zero browser errors. It submitted 14,186 draws in 569 s (24.93 FPS) and the PHP log recorded 56,852 ticks (99.92 ticks/s). The previous 162 ms replay averaged 19.86 FPS and 99.50 host ticks/s. The 66 ms baseline averaged 20.74 FPS and 94.72 host ticks/s. Live-update P99/worst improved from 162/359 to 47/112 ms (the older baseline was 66/785 ms). WebSocket send-to-browser age P99/max dropped from 157/422 to 25/73 ms. Actual draw gaps improved from 180/303 to 57/103 ms at P99/max. The original capture combines compression and client dispatch, so the precise historical split is unavailable. All 83 web tests passed, including the hosted 20-client cases. Syntax and whitespace checks passed on both changed files. Reports are vendor/.codex-tools/alarm20-cadence45-release-result.json, alarm20-cadence45-release-host.log and cadence45-web.log.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Bypassed WebSocket compression on paced loopback matches so a pending deflate cannot hold subsequent poses or events. The six-round 19-bot football replay reduced live update P99 from 162 to 47 ms, improved actual SwiftShader FPS from 19.86 to 24.93, and sustained 99.92 of 100 server ticks/s. Worst live update gap was 112 ms. All 83 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
