---
id: TASK-26
title: Playtest 19-bot Zombie-Alarm Survival on the football map
status: Done
created_date: 2026-11-28 21:24
updated_date: 2026-11-28 22:19
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Repeat the rendered football-map playtest in solo Zombie-Alarm, exercise player inputs throughout a standard match, and fix verified timing or gameplay faults.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Play a standard-rules match from the browser lobby through game over with one player and 19 bots on the football map.
- [x] #2 Measure live state delivery and rendering and verify role, combat, round and input behavior.
- [x] #3 Correct reproduced defects, cover them with regression checks and replay the affected behavior.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Used the normal football-map Survival preset, six rounds with 90-second timers, one browser player and 19 game-server bots. Each observed round opened at 1 Carrier / 19 survivors on 20 distinct positions. The first software-rendered run recorded combat, marks, incubation, conversions and reinforcements. Movement input from the rendered browser was often sampled around 10 Hz against the 100 Hz simulation. A 25-tick test reproduced a player advancing just one map unit. The new solo protocol keeps the four held directions at server tick cadence, executes each discrete action once, releases explicitly, and expires stale movement after 500 ms. Clients on the preceding protocol keep their existing behavior. Server profiling traced combat spikes to sight and projectile queries. Dense planes on the stadium reach 628 floor, 215 Z-wall and 257 X-wall surfaces. The indexed queries retained the same object for each of 90,411 points sampled from 167 battle sight lines and boundary probes, including 1,019 floor and 3,534 wall hits. Timed engine checks fell from 1,304 ms to 205 ms combined. Dynamic wall additions and removals and insertion-order tie breaks have focused coverage. The initial browser run timed out in round five while other CPU probes were running. Full acceptance measurements use a separate browser run without those concurrent probes.
Late in round five the rendering workload also starved the simulation during the independent replay. Chrome assigned AboveNormal priority to SwiftShader. Its GPU process consumed 6.52 CPU cores while the Chrome renderer used 0.26 cores. Changing only this test process to BelowNormal advanced the server 1,501 ticks in 18 seconds. After restoring the original priority it advanced 190 ticks in 12 seconds. The diagnostic replay then continued at reduced GPU priority. Product code now checks a WebGL fence without blocking, allows one software draw in flight and leaves CPU time proportional to the completed draw. This only applies to CPU rendering in Prefer Performance mode with the normal display clock. Input and simulation keep their own cadence. The acceptance replay uses a new Chrome process at normal OS settings and counts actual draw submissions.
The diagnostic six-round browser match finished with a 6–0 Survivor result at 55,401 ticks, all 20 unique starts every round, 32 conversions, movement, pistol fire, Panic and zero browser exceptions. Its timing includes the process-priority experiment and is recorded separately from final acceptance. In the isolated PHP profile after spatial indexing, 476 bot sight checks averaged 0.52 ms and 80 attacks averaged 17.93 ms. Before indexing the 218 measured sight checks averaged 19.56 ms and 70 attacks averaged 137.82 ms. The captured-ray identity comparison avoids relying on equivalence between randomized match paths.
The separate default-quality RTX 3090 round used the normal Solo Zombie-Alarm Carrier entry. The Carrier HUD, walking, lunge, death and reinforcement return were observed. One browser player and 19 survivor bots completed the round and received the Survivor win message, with zero runtime exceptions. Largest live update gap was 456 ms, P99 62 ms, maximum relay-to-browser age 180 ms, and largest render interval 205 ms at 800 × 450.
Final replay used a fresh Chrome process at its normal priority, SwiftShader with Prefer Performance at 400 × 225, and the public lobby path for football Survival. All six standard rounds opened with 20 distinct players and spawn positions, one Carrier and 19 survivors. The browser received the 6–0 Survivor match win after 54,318 simulation ticks in 560 seconds (97.0 ticks/s overall). It moved in every round, fired, used Panic, earned two kills, and changed to the Zombie HUD in round three. Across the match 42 survivors turned, the horde spent shared reinforcements, and rounds ended both by time and by horde elimination. Of 27,763 delivered snapshots, the live update interval was 76 ms at P99 and 718 ms maximum. The 718 ms hitch corresponded to a 702 ms late server tick late in round five, after which ordinary cadence resumed. Maximum relay-to-browser age was 179 ms. 3,806 actual software-rendered frames were submitted, 6.8 per second overall, with a 226 ms P99 live draw interval and a 489 ms maximum. Initial loading had a separate 3.43 s packet gap. No runtime errors or disconnects were recorded. The idle preview now serves the new JavaScript module and negotiates the new protocol on port 8139.
Rebuilt all five navigation caches after the World geometry change and verified that legacy solo pacing, team voice, map rotation, all 20-player Zombie-Alarm variants and 10v10 Competitive still launch. All 53 web tests passed with zero skipped or cancelled. The 25-tick real-server input regression recorded 96 map units in the final run (one before the fix), one spent pistol cartridge, immediate release and stale-input expiry. The PHP suite completed with 468 tests, 82,336 assertions, zero failures and six self-skipped timing benchmarks. PHPStan reported no errors, six edited JavaScript modules/tests passed syntax checks, and git diff --check passed.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Played a full standard football Zombie-Alarm Survival match through the win screen with one browser player and 19 bots, plus a hardware-rendered Carrier round. Fixed slow held movement, excessive stadium collision scans, and late-round simulation starvation by the software renderer. The verified six-round replay finished 6–0 to survivors in 9m20s with 42 conversions, two player kills and no browser errors. The replay averaged 97 simulation ticks/s. Live state arrived within 76 ms at P99 and 718 ms at worst, and actual software drawing averaged 6.8 frames/s. All 53 web regressions passed, PHPStan was clean, and PHPUnit reported zero failures with six timing checks skipped.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
