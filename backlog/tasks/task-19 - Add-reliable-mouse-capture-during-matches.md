---
id: TASK-19
title: Add reliable mouse capture during matches
status: Done
created_date: 2026-11-28 04:41
labels:
- input
references:
- www/assets/js/Control.js
- www/assets/js/start.js
- test/web/mouse-capture.test.mjs
updated_date: 2026-11-28 04:48
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Make browser mouse capture visible and reliable in the first-person game view.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Clicking the game or the HUD capture button locks the cursor for mouse aiming during play.
- [x] #2 Releasing the cursor or opening a menu clears held gameplay input and lets the player click again to resume.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Reproduce movement continuing after pointer lock releases and add a regression for clearing held input.
2. Capture the mouse on an explicit click during play. Put the capture button in the HUD and refresh it on pointer lock changes. Release the cursor for menus and on focus loss.
3. Verify capture, aiming, release, menu clicks and recapture in a solo browser match. Run the web checks.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Reproduced continued forward commands in Chromium after releasing pointer lock with W held. Capture and recapture will use the same first-person HUD in every match mode.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added a Capture mouse button to the first-person HUD and kept capture on a game-view click. Escape, focus loss, and opening the buy or settings menu release the mouse and clear held gameplay input. Closing a menu offers capture again.

Verified native pointer lock in a live Chromium Solo Hostage Rescue match. Mouse motion changed the server aim angle, the capture click did not fire, and movement commands stopped after release. Keyboard activation, Escape, menu release and recapture, and a rejected capture request all passed. All ten web tests passed. The local lobby serves the updated client.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
