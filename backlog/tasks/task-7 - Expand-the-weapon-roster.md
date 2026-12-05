---
id: TASK-7
title: Expand the weapon roster
status: Done
created_date: 2026-11-27 20:15
labels:
- weapons
references:
- server/src/Enum/BuyMenuItem.php
updated_date: 2026-11-27 22:45
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Broaden the six-firearm roster with missing weapon classes such as SMGs and shotguns.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Players can buy or equip weapons from additional classes and use them in a match.
- [x] #2 The new weapons integrate with inventory, ammo, reloads, damage, and client feedback.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Add one SMG and one shotgun as primary buy options for both teams. Preserve the existing item and purchase IDs.
2. Use the shared inventory and reload flow. Resolve a shotgun shell as several short-range hits with one ammo charge and one firing event.
3. Integrate the buy menu, HUD, distinct models, and sound. Test both weapons in the engine and in a live browser match.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the Compact SMG and Pump Shotgun to the primary buy options for both teams, with original models and firing sounds, muzzle feedback, HUD labels and kill-feed labels. Fixed reserve ammo conservation on reload. The shotgun traces seven short-range pellets, spends one shell and emits one firing event. Verified purchases, torso armor, damage, cooldown and reload for both teams in the engine. The Chromium Competitive playtest bought and fired both weapons, reloaded both, replaced and dropped the SMG, and showed the shotgun elimination and match result. Rebuilt the Windows package and verified the bundled assets. Composer check passed with 365 tests reported, including six skips.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
