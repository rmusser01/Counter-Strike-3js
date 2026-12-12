---
id: TASK-20
title: Build Zombie-Alarm and browser Competitive play
status: Done
created_date: 2026-11-28 05:28
documentation:
- docs/zombie-alarm.md
updated_date: 2026-11-28 06:20
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Review the full Zombie Panic! Source design and adapt its survival, objective and hardcore play to the existing Three.js game alongside Counter-Strike-style matches.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Players can launch all three Zombie-Alarm variants solo or multiplayer and join Competitive in the browser. Existing entry points continue to work.
- [x] #2 Server-authoritative rounds support carriers, incubation, conversions, reinforcements and distinct win conditions.
- [x] #3 An original map supports a playable cooperative escape. Survivors scavenge supplies and both sides have distinct abilities and readable in-game feedback.
- [x] #4 Document the comparison, controls, playable scope and verification. Exercise web entry points and CS regressions.
- [x] #5 Carrier marks guide horde bots and reward feeding, Berserk claw hits restore health, and these mechanics are playable and explained in the browser.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Reuse the game simulation and WebSocket host. Introduce a mode director, map-based field interactions and a dedicated Three.js presentation. Verify rules, controls and browser matches end to end.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
The developer manual and game listing were reviewed. Live browser checks reached Relay Station as a survivor, Hardcore as the Carrier and Competitive practice. Four-client WebSocket tests exercised live multiplayer Survival and balanced Competitive teams. The map maker now opens and authors escape scenarios.
A live four-player match assigned the Carrier to a later volunteer without splitting the queue. Browser QA confirmed both game menus at 390px and exported a modified Relay Station through the editor with all three objectives and both barricades intact. Extending the horde role with feeding, Berserk, and squad spotting.
Reopened for the horde follow-up requested after the initial release. Verify marked feeding, Berserk healing, bot target selection and browser feedback.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Adapted the three Zombie Panic! Source formats for 2–6 players alongside human Competitive and bot practice. Added an original Relay Station escape route and map-editor support, playable survivors and volunteer Carriers, infection and reinforcements, physical barricades, shared supplies, Panic, Lunge, feeding, Berserk and horde spotting. See docs/zombie-alarm.md for the reference review, controls and differences. Verification: composer check completed with clean PHPStan and 426 PHP tests, including six skipped performance checks. All 27 web tests passed. Live Chromium verified both sides, marking a moving target through cover until expiry, Berserk, the CS HUD and editing and exporting Relay Station. Four real WebSocket clients confirmed the volunteer Carrier and balanced Competitive teams. Navigation caches regenerated for default, depot and relay.
Carrier marks now attract horde bots and double feeding to 50 per claw hit. Berserk claws restore up to 15 HP per hit. The browser HUD reports actual feed and healing. Verified in Chromium with real controls: marked, fed, activated Berserk, healed from 57 to 72 HP. Verified the normal solo Carrier link launches with two bots and 50 feed. Focused server tests passed (6 tests, 78 assertions), Zombie-Alarm client tests passed (16), and PHPStan passed. Full-suite failures remain in the separate 20-player roster work: three PHP spawn errors and one browser lobby test.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
