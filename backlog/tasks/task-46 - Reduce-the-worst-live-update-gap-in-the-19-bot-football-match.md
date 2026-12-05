---
id: TASK-46
title: Reduce the worst live update gap in the 19-bot football match
status: Done
created_date: 2026-12-05 01:24
updated_date: 2026-12-05 01:44
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Locate the historical 112 ms gap and reproduce the responsible timing path on the current host.
- [x] #2 Fix the measured delay and verify snapshot pacing and gameplay behavior.
- [x] #3 Complete all six 19-bot football Zombie-Alarm rounds and compare update gaps, FPS and authoritative tick rate.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The December 2 PHP report first registered the 112 ms live gap between 20:47:15 and 20:47:20 UTC in round five, near ticks 46,252 to 46,754. The host logged 43.2, 59.2, and 58.2 ms of lateness around those ticks, and the largest observed send-to-browser delay rose to 73 ms in the same interval. The historical aggregate logs lack a per-packet correlation. The current checkout has replaced PHP/UDP with a JavaScript host whose fixed step is 1/30 second (TASK-38), so the current target is 30 Hz.
On the current host, one 19-bot diagnostic round reached a 211 ms worst and 88 ms P99 live gap. The largest gap included 103 ms after the relay saw the browser acknowledgement. The repeating timer could wake before a step deadline and wait another 33 ms. The relay also discarded each outstanding newer pose, leaving an acknowledged browser waiting for a fresh simulation tick. A same-round priority crossover confirmed host scheduling can add additional noise, with normal-priority windows at 83-98 ms update P99 and elevated windows at 61-69 ms. The product uses deadline-based scheduling and does not add a process priority override.
Now the timer schedules against nextStepAt and keeps the existing catch-up limit. The relay holds the newest unsent pose and releases it on acknowledgement, lets an event supersede an older pose, accounts elapsed ticks, and only encodes deliverable frames. Both focused regressions initially failed; all 12 focused tests passed after the fixes. Same-map one-round comparison lowered update P99 from 88 to 63 ms. For event-free packets aggregating multiple ticks the ACK-to-send P99 fell from 64 to 1 ms (523 original, 31 fixed). One diagnostic browser-only outlier reached 654 ms with 585 ms from send to reception; relay write completion was under 15 ms while browser display callbacks kept running. Raw timing files under vendor/.codex-tools/alarm20-gap46-{baseline,fixed-round}-delivery.json and gap46-{baseline,crossover,fixed-round}-wire.jsonl.
The full standard match completed in 592 seconds on headless Chrome with 400x225 SwiftShader. Each round had 19 bots and 20 distinct spawn positions. Scripted browser movement, fire and the alarm ability were observed every round. Survivors won 6-0 with zero browser exceptions. It drew 14,666 frames (24.77 FPS versus the previous 24.93). The Node authority sustained 30.002 active steps/s against its 30 Hz target in the six measured live rounds. The prior PHP build targeted 100 Hz and reached 99.92. The new full match had a 54 ms P99 and 93.3 ms worst live update gap (previous full PHP replay 47/112 ms). Relay-to-browser P99/worst was 9/31 ms versus 25/73 ms. Render draw P99/worst was 51/132 ms versus 57/103 ms. The worst live update gap in the fixed full replay came in round four, with a 41 ms client acknowledgement wait, a 51 ms host snapshot interval, and immediate send upon acknowledgement. All 156 web tests passed with zero skips. Syntax and whitespace checks passed on all five changed files. Reports: vendor/.codex-tools/alarm20-gap46-release-result.json, alarm20-gap46-release-delivery.json, gap46-release-wire.jsonl and gap46-web.log.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Scheduled the JavaScript match against its fixed-step deadline and released the latest queued pose as soon as the browser acknowledged it. The full 19-bot football match shortened the worst live update gap to 93 ms, held 24.77 FPS, and sustained its 30 Hz target. The previous PHP run had 112 ms, 24.93 FPS and 99.92 ticks/s with a 100 Hz target. All 156 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
