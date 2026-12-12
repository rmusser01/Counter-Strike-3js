---
id: TASK-12
title: Add in-match voice chat
status: Done
created_date: 2026-11-27 20:15
labels:
- voice
references:
- www/index.html
updated_date: 2026-11-28 05:52
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Let players coordinate with their team by voice during a match.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Players can transmit to teammates with an explicit microphone control.
- [x] #2 Players can mute other speakers in the client.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Relay short audio frames only between current teammates in a hosted multiplayer match. Add hold-to-talk capture, local per-player mute, and verify multiplayer routing and browser audio.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->
Team voice uses the hosted match WebSocket and server-authoritative player IDs and teams. The client acquires a microphone on a held control and stops tracks on release, focus loss, team changes and match exit. Mutes are local to each listener and last for the match.
<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added K and an on-screen hold-to-talk control, microphone status, and one mute checkbox per human teammate. All 23 web tests passed. A five-client relay test checked attribution and exclusion of opponents and legacy sockets. A live Chromium match with a synthetic microphone verified nonzero audio playback, muting one speaker while another remained audible, unmute, zero opponent frames, release during a pending microphone request, and tab-switch capture cleanup.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
