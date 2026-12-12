---
id: TASK-16
title: Complete the Competitive weapon lineup
status: Done
created_date: 2026-11-27 22:54
dependencies:
- TASK-7
labels:
- weapons
references:
- www/resources/weapons.json
- https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/items/items_game.txt
updated_date: 2026-11-28 02:08
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Use the current Counter-Strike 2 Competitive lineup as the reference for firearms, team availability and weapon categories. Use original art and in-game tuning for this project.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Both teams can view and buy their eligible firearms and stun device. The server enforces team restrictions and rejects unknown purchases.
- [x] #2 Each firearm uses working inventory, ammo, reload, damage and client feedback. Scoped and multi-pellet weapons use the appropriate game mechanics.
- [x] #3 A shared roster supplies the client and server. Existing item IDs stay compatible, and a live browser match verifies representative new weapons.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Verify the Competitive lineup and each team restriction against Valve build 1.42.0.1.
2. Add a shared catalog, keep the prior IDs, and verify all entries through the purchase and inventory paths.
3. Build the browsable shop and original model variants. Verify new weapons in a browser match and check the Windows package.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:IMPLEMENTATION_NOTES:BEGIN -->

<!-- SECTION:IMPLEMENTATION_NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Added the full 34-firearm Competitive lineup and the Stun Device using the team eligibility from build 1.42.0.1. Browser and server share the roster, and legacy IDs remain compatible. All 35 entries passed server roster and eligibility checks. Verified a live Chromium match with six purchases, target damage, MP9 reload, AUG scope, the stun slot, and the resulting kill and win. The rebuilt Electron package played a Freight Depot match. Composer check passed with 373 tests and 6 skips. All six browser layout tests passed.
<!-- SECTION:FINAL_SUMMARY:END -->

## Definition of Done
<!-- DOD:BEGIN -->
<!-- DOD:END -->
