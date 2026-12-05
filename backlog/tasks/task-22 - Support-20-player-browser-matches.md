---
id: TASK-22
title: Support 20-player browser matches
status: Done
created_date: 2026-11-28 06:11
references:
- web/server.mjs
documentation:
- README.md
updated_date: 2026-11-28 06:47
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Raise the inherited six-player browser cap for Zombie-Alarm and Counter-Strike, address real full-roster constraints and verify live 20-slot matches.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A host can configure up to 20 slots with the current small default and existing solo entry points preserved.
- [x] #2 All bundled maps support a full round start with distinct safe positions for 19 survivors, and 10 versus 10 Competitive starts normally.
- [x] #3 20 real WebSocket clients receive the match, send inputs and see round results. Verify a full roster with bots and document the measured scope.
- [x] #4 All players on a 20-person roster can be distinguished and the scoreboard fits the viewport.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Confirmed that the old lobby explicitly rejected PLAYERS=20. The earlier backlog acceptance criterion asked for a three-player web match. The bundled layouts also had ten survivor starts, and the PHP warmup admitted one pending login per second. Added boundary and match-input regression checks.
Rechecking the reported full-roster spawn and lobby failures against the current checkout, including a real Chromium lobby launch.
Live 20-client Competitive and Objective rounds ran for 12 seconds with movement and attack input from every seat. All clients received their authoritative input and match result. With negotiated compression they averaged 3.6–3.7 Mbit/s each. A sustained load test caught per-client deflate queues backing up; forwarding pending ticks without another deflate restored completion. 19 bots plus one human and a 21st reservation refusal are covered in the web suite.
Live Chromium reproduced an expensive skinned-mesh radar sight check at 20 players. Restricting rays to map and dynamic cover plus conservative body bounds reduced average redraw from 178 ms to 0.98 ms in the 19-bot Objective run. Chromium confirmed all 20 scoreboard rows and server-acknowledged input in Objective and a 10v10 rendered Competitive client with 19 additional WebSocket peers. Five bundled maps passed 1,200 placement checks.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Verified the original three spawn failures and the 20-player lobby regression are clear. Tested all five bundled maps with 19 survivors and a Carrier through round reset. Chrome reached the Carrier HUD on a real multiplayer match (one rendered browser and 19 WebSocket peers) and in solo play with 19 bots. All 20 multiplayer peers received snapshots, with input and round results verified for Survival and 10v10 Competitive. Checked full scoreboards at 320 through 1280 px wide. The PHP suite completed 465 tests with 6 skips and no failures.
Final verification included 45 passing web tests, clean PHPStan, and 465 PHP tests with six performance skips. In Chromium the 20-seat radar rewrite reduced average redraw from 178 ms to 0.98 ms. A live 10v10 browser with 19 human protocol peers and a rendered Objective game with 19 bots both acknowledged controls. A separate default-map 10v10 Competitive Practice run paused for 23 s once. The isolated repeat with one active UDP client and 19 bots completed in 94.89 s with 9,005 snapshots and a 1.09 s largest gap. Separate profiling traced a 960 ms pause to PHP garbage collection. PLAYERS=20 is running on local port 8138.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
