---
id: TASK-3
title: Run multiplayer Infection from one web address
status: Done
created_date: 2026-11-27 19:05
dependencies:
- TASK-2
labels:
- web
references:
- web/server.mjs
documentation:
- README.md
updated_date: 2026-11-27 19:05
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Serve the game and the shared multiplayer lobby from one origin. Start the authoritative PHP match when the lobby fills.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Three players can join the same lobby from one browser address.
- [x] #2 Clients can send gameplay input over HTTPS and the lobby can accept a new match.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the one-port Node host, Play Infection lobby, and match lifecycle. Verified three participants and shared gameplay input through a temporary HTTPS playtest.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
