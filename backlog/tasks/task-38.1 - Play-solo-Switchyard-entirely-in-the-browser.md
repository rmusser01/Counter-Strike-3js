---
id: TASK-38.1
title: Play solo Switchyard entirely in the browser
status: Done
created_date: 2026-12-02 18:07
parent_task_id: TASK-38
updated_date: 2026-12-02 18:23
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ship the first portable JavaScript round using the authored Switchyard layout and objective sequence.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Opening the supplied HTML file works offline without a server, PHP, Node, or a build step for the player.
- [x] #2 The player can move, fight, share ammo with a survivor bot and play through the fuse, train and extraction stages against a Carrier bot.
- [x] #3 Verify round outcomes, conversion and replay in JavaScript, and finish a real browser round with networking disabled.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
A second offline Chrome playtest captured the mouse from Start round and used movement, aiming and E inputs in the human slot to recover and install the fuse. The team cleared the train, reached extraction, and replayed with no network requests.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Shipped www/switchyard.html, a portable file containing Three.js, the authored Switchyard layout and a local match worker. Verified Chrome from file with networking disabled: unload, donate five rounds to Scout, reload, all three objective stages, extraction and replay with zero HTTP or WebSocket game requests. Tests cover human-driven delivery, three bot-led fuse routes, donated rounds loaded and fired, death and conversion, collisions and horde wins. All 73 web tests passed, and the PHP reference suite finished with 532 tests, 6 skipped and no failures.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
