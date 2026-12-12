---
id: TASK-44
title: Stabilize hosted lobby integration tests and match cleanup
status: Done
created_date: 2026-12-02 20:03
updated_date: 2026-12-02 20:18
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->

<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Hosted lobby scenarios and the complete web suite pass with no cancellations.
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Fixed hosted lobby readiness and child shutdown, surfaced premature match socket closures, and prepared the required default and depot navigation caches before timed match scenarios. Released the search graph before encoding so the cold build fits the existing PHP 300 MB limit. Ran the full web suite twice with default test concurrency. Cold cache: 83 passed, 0 failed, 0 cancelled, 0 skipped in 388.2 s. Warm cache: 83 passed, 0 failed, 0 cancelled, 0 skipped in 72.0 s. Both runs included the 20-client lobby and 10v10 Competitive match.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
