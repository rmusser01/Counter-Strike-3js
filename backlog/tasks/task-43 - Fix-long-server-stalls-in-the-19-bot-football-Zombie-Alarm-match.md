---
id: TASK-43
title: Fix long server stalls in the 19-bot football Zombie-Alarm match
status: Done
created_date: 2026-12-02 19:44
updated_date: 2026-12-02 20:31
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Trace the 32.9-second delivery gap across the server and browser and compare it with the 764 ms bot update.
- [x] #2 Reproduce and fix the measured stalls with behavioral regression coverage.
- [x] #3 Finish the standard 19-bot match and compare live gaps, FPS and authoritative tick rate.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
TASK-41's original gap advanced the browser by 21 authoritative ticks while draws continued and PHP logged repeated multi-second late ticks. The historical frame has no CPU stack. In a one-round reproduction on the same map, the live state gap reached 47,530 ms. During the 42.24 s bracket explicitly covered by polls with identical delivered counts, instrumented PHP sleeps totaled 31.55 s with zero CPU and whole ticks above the 15 ms logging threshold totaled 6.32 s with 47 ms of CPU. Another 766.57 ms InfectionBot::tick consumed zero measurable CPU and no GC. PHP process CPU is recorded in approximately 15.6 ms increments. This identifies scheduler starvation, which can also inflate bot wall timing. The original 764 ms sample lacks CPU timing.
Within the same live 19-bot game, three AboveNormal windows on only the PHP child achieved 92.6, 94.9, 96.3 ticks/s; two intervening Normal windows measured 13.0 and 13.1. Restoring priority preceded the 47.5 s gap. Windows solo hosts now match the scheduling class of the software GPU when the child inherits Normal. Explicit non-Normal settings and hosts unable to change priority keep their inherited settings.
A distinct 758 ms diagnostic tick used 234 ms of CPU (zero GC), with three synchronous bot collision traces. The longest took 444 ms wall/141 ms CPU. Reconstructed all three traces from origin, direction and distance on the actual stadium mesh; the longest reproduced the same 8,721-step path. Skipping stretches with no terrain or historical actor bounds reduced CPU for the 15-trace fixture from 703 to 219 ms with identical contact order, final coordinates, distance and damage. A 55-play differential fixture also returned the same digest for player hits and restored poses. The dynamic wall regression covers overlapping walls, removals, negative coordinates, historical player bounds and inclusive floor edges. The full standard replay uses logger-only probes for server CPU/stages, relay UDP and WebSocket activity, and the original browser harness.
Both post-fix matches completed all six standard Survival rounds on the football map, 6-0 to Survivors, with a real browser, 19 server bots and 20 distinct spawns every round. Both used 400x225 SwiftShader, reported no browser errors, and exited successfully. Windows independently reported AboveNormal on the match child. The instrumented run delivered 58,599 simulation ticks and 10,082 draws in 590 s: effective 99.32 Hz and 17.09 FPS. Live-update P99/worst was 109/451 ms and draw P99/worst was 118/440 ms. Its slowest bot phase was 229.47 ms of a 231.78 ms game tick, with 234 ms process CPU for that entire tick. The original browser harness without the PHP/relay probes delivered 57,500 ticks and 11,498 draws in 579 s: effective 99.31 Hz and 19.86 FPS. Live-update P99/worst was 162/359 ms; draw P99/worst 180/303 ms. Actual server logs measured approximately 99.5 ticks/s in both runs (58,602/589 s; 57,608/579 s) using one-second host log timestamps. Before the fix, the two full reports had 79.08/94.57 effective ticks/s, 18.89/20.74 FPS, and live-update P99/worst 78/32,878 ms and 66/785 ms. The severe gap disappeared in both runs, typical update spacing remained worse, and the prior 20.74 FPS was not fully recovered. The earlier 764 ms phase overlapped a combat interval and its enclosing 2.85 s process counter sample reported 875 ms of total CPU; it cannot resolve that individual tick.
Final checks: all 83 web tests passed. The final full PHPUnit run executed 564 tests with 83,840 assertions, no failures and 6 skips. Repository-wide PHPStan and scoped git diff --check passed. A first PHP test pass had two Infirmary assertions fail during ongoing TASK-42 work, and the initial PHPStan pass flagged its escort test; both full checks were clean on the final workspace. Replayed 55 recorded combat actions in three variants (60, 105 and 52 player hits), with all hit/damage/restoration digests identical to the original. A second legacy/fixed/fixed/legacy check of the 15-trace batch totaled 578/109 ms of process CPU with identical touches and terminal values. Raw verification reports are vendor/.codex-tools/alarm20-stall43-{final,confirm}-result.json, stall43-{before,final-ticks,priority-windows}.jsonl, stall43-phpunit-final.log, stall43-web.log and stall43-stan-final.log.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reproduced a 47.5 s delivery stall from Windows scheduling starvation and separately measured expensive bot collision work. Raised inherited normal priority for Windows solo match children and skipped provably empty trace spans. Two full 19-bot football replays sustained about 99.5 authoritative ticks/s and had worst live gaps of 451 and 359 ms. The clean replay averaged 19.86 FPS versus 20.74 in the prior confirmation, with a higher 162 ms P99 live gap. All 83 web tests passed, PHPUnit had no failures in 564 tests (six skipped), and PHPStan passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
