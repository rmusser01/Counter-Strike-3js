---
id: TASK-36
title: Remove the opening SwiftShader frame hitch in football Zombie-Alarm
status: Done
created_date: 2026-12-02 17:44
updated_date: 2026-12-02 18:36
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Trace the opening draw gap and isolate the responsible work.
- [x] #2 Fix the reproduced cause and verify the affected path.
- [x] #3 Complete the six-round 19-bot football match and compare actual draws, tick rate and frame gaps.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
TASK-29 retained cumulative samples (draw gap 238 ms, animation callback gap 222 ms) but no stack for the exact old frame. Fresh cold profiles reproduced 337 ms and 287 ms gaps. In the second opening a 247 ms GPU-process task overlapped the frame, the draw submission took 21 ms. Detailed compositor tracing reproduced 350 ms, with 237 ms in Skia/ANGLE waiting to read the SwiftShader output. The first crowded draw created 90 20x20 bone textures and made 142 texture updates. The asset has 10 skinned meshes driven by a single 67-bone rig. A regression test using the real SkeletonUtils.clone failed before sharing identical cloned rigs per actor and passed after. The new trace then needed only 11 bone updates for 11 visible rigs, but still stalled on cold materials and compressed textures. Uploading the stadium and roster textures before connecting reduced the comparable opening to 222 ms in the first full test. Warming a real draw during loading also removed the particularly long first-second gap in a separate diagnostic. Logs in vendor/.codex-tools/alarm20-frame36-*.
The texture-only full match finished six rounds (20.34 FPS / 97.06 Hz) but reported a later 18.52-second frame gap and a 35.55-second maximum relay age. With loading draws enabled, the first full replay closed 6-0 at 18.55 FPS / 99.79 Hz with a 197 ms opening, 618 ms round-four worst, and a 543 ms loading warmup; separate simultaneous Switchyard SwiftShader runs began during rounds three through six. Independent minimally instrumented cold starts still varied (418 and 99 ms). The Chrome sampled CPU profile in the latter showed 1,032 ms in recursive Three.js object searches in nine live seconds: 889 ms from Game.updatePlayerData and 140 ms from updateOtherPlayersModels. The client repeatedly traversed each avatar to locate the same sight and hand. This was also the largest attributed JS function in a second profile. A new regression reproduced three repeated lookups per remote per snapshot, then exercised replacement rigs as well as ordinary movement. The final implementation caches the fixed nodes when binding the actor model.
The complete web suite passed (74 tests, no failures or skips). The snapshot regression passed for both the original and a replacement rig. A nine-second Chrome CPU sample after binding the sight and hand once attributed just 3 ms to recursive model lookup, down from 1,032 ms, and none to the two per-snapshot lookup callers. Independent final cold profiles measured worst opening draw gaps of 112 and 121 ms. The final full match measured 114 ms during its first nine live seconds and 93 ms from round start to first draw. The loading pass took 605 ms, issued 23 draws each for the clear and fogged views, and restored the scene, fog and viewport. A check for the separate Switchyard SwiftShader workload found zero active processes at match launch.
The final production-replay report passed all playtest assertions. Survivors won 6-0 in 591 s. Each round had one scripted browser player, 19 server bots, 20 distinct spawns and one initial Carrier; ten conversions and zero browser errors. Headless Chrome used the same 400x225 SwiftShader drawing buffer, 800x450 viewport, original performance settings and 100 Hz server. It delivered 59,013 ticks (99.85/s) and 13,088 actual draws (22.15 FPS). The first-nine-second maximum was 114.4 ms, versus the original 238 ms, and the worst anywhere was 162 ms in round six. The original full run was 21.98 FPS / 99.95 ticks/s. Some tail metrics increased: draw P99 77 to 86 ms, and live update P99/worst 58/149 to 76/200 ms. The intermediate loading-and-rig-only test was 18.55 FPS / 99.79 Hz with a 197 ms opening and 618 ms worst during a period when separate SwiftShader tests were running. Final fresh starts were 112, 121, and 114 ms. Original culprit is inferred from reproduced traces since the old run retained interval summaries. Local artifacts: vendor/.codex-tools/alarm20-frame36-verified-result.json (final), alarm20-frame36-production-result.json (intermediate), alarm20-hitch29-fixed-result.json (previous), frame36-web-final.log (all 74 web tests pass). Targeted git diff --check passed.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Removed redundant per-mesh bone uploads, prepared the map and character texture/pipeline variants before joining, and bound stable sight and hand nodes once per player model. Warmup cost 605 ms before the rated match. The complete 19-bot football Survival replay recorded a 114 ms maximum opening gap and 162 ms worst overall, compared with the old 238 ms. Average rendering and game clock held at 22.15 FPS and 99.85 ticks/s. All 74 web tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
