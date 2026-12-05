---
id: TASK-5
title: Make the browser multiplayer smoke test repeatable
status: Done
created_date: 2026-11-27 19:05
dependencies:
- TASK-3
labels:
- testing
references:
- web/server.mjs
- test/og/Game/InfectionTest.php
updated_date: 2026-12-02 16:55
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Capture the browser lobby and multiplayer input checks as a reproducible project test using the real PHP match server.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A documented command checks three-player joins, ordered gameplay input, and lobby reuse after a match.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Run npm run test:multiplayer --prefix web from the repository root. A temporary loopback lobby starts the real PHP match server. Three browser-protocol clients verified the same three human players, observed a burst of aim inputs in order, received the match result, and played a second match on the same host. The documented command passed. A deliberate reversal of queued inputs failed the ordering assertion as expected.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
