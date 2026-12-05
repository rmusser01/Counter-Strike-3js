# Zombie-Alarm

Zombie-Alarm is the browser game's asymmetric survival mode. A survivor you lose can come back on the other team. In a three-player match, losing one teammate can turn a two-against-one advantage into a one-against-two escape.

## What carries over from Zombie Panic! Source

**A death changes the shape of the round.** In the Source game, a small zombie team grows as survivors fall. The Carrier can also infect someone who is still alive. That makes a teammate's condition and the cost of losing them matter to the whole group. Zombie-Alarm keeps players in the same match through those changes. A surviving player touched by a Carrier's successful melee attack sees an incubation countdown and can still act until it expires. [Developer overview](https://store.steampowered.com/app/17500/Zombie_Panic_Source/) · [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253)

**Ammunition, speed and shelter create decisions between fights.** Source survivors scavenge and share, can shed equipment to escape, and can build defenses. Here a survivor starts with a pistol, one spare magazine and a knife. A primary weapon is worth leaving cover for. The extra gun and ammunition also slow its carrier. A boarded passage buys time for a teammate, but it closes the same passage to everyone until the horde breaks through. [Developer overview](https://store.steampowered.com/app/17500/Zombie_Panic_Source/) · [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253)

**Each scenario changes what it means to make progress.** In Source Survival, each zombie life spent brings the survivors closer to winning. Objective gives zombies unlimited returns and requires the humans to act. Hardcore puts additional pressure on the clock when survivors fall. The browser host supports 2–20 players. Its shared reinforcement pool scales with the starting survivor count in Survival and Hardcore. [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253)

**The horde also has a resource to manage.** In Source, hitting survivors replenishes the meter used for lunges and other zombie abilities. A Carrier can call out prey for other zombies. That gives the horde a reason to coordinate even when a single attacker cannot make the kill. Zombie-Alarm gives the Carrier a choice between revealing a target to teammates and saving up for a faster pursuit. [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253)

| Scenario | Survivor win condition | What the horde gets |
| --- | --- | --- |
| Survival | Last 90 seconds or eliminate the horde after its pending returns and infections are resolved. | One shared reinforcement per starting survivor. Carrier incubation takes 12 seconds. |
| Objective | Complete the map's stages before three minutes elapse. At Relay Station, restore power, transmit the signal, then open the gate. | Unlimited reinforcements. The horde wins on timeout or a survivor wipe. |
| Hardcore | Survive the clock or exhaust the horde. Each survivor lost adds ten seconds. | Two reinforcements per starting survivor and six-second incubation. Survivors who turn while alive become Carriers. A timely medkit can cure them. |

## Playing a round

- **Survivor.** Aim at a nearby supply and press **E**. Ammo restores a spare magazine, medkits restore up to 40 health, and weapon caches equip a primary if the slot is free. Use **G** to drop a gun. With a firearm equipped, aim at a nearby teammate carrying the same model and press **E** to pass one full magazine from your reserve.
- **Loose ammo.** Equip the gun whose ammo you want to share. **U** moves loaded rounds into available reserve space. From solid ground, **O** drops one reserve round and **L** drops up to five at your feet. Pistols and the Compact SMG share light rounds. The pump shotgun takes shells. Aim at a loose pack and press **E** to take what fits. Survivor bots seek compatible packs with room in reserve, and the HUD reports who collected them. Press **R** to reload your own gun.
- **Stamina and Panic.** Ten seconds of continuous running empties a full stamina meter. Below 60, movement gradually slows and zombies see your jacket turn orange. At 25 or less it turns red. Walls block both colors. Hold **Shift** to walk and recover, or stop to recover three times faster. Press **P** to refill stamina and sprint for 1.8 seconds. You keep the weapon in your hands and drop spare firearms. Panic recovers after 12 seconds.
- **Zombie or Carrier.** You start with 50 feed. A claw hit earns 25 feed, or 50 if any Carrier has marked that survivor. The meter caps at 100. Press **P** to spend 25 on a forward lunge. The lunge recovers after six seconds. At 100 feed, press **V** for six seconds of Berserk speed. Every claw hit during Berserk also restores up to 15 HP. The HUD shows the feed and health you actually gained.
- **Carrier.** A nonlethal hit starts the survivor's infection countdown. With 25–99 feed, aim at a survivor in sight and press **V** to spend 25 and mark them for five seconds. The horde sees a diamond that follows the survivor through cover. Zombie bots pursue the nearest marked survivor unless they are chasing the mission item or guarding its new route. To try this in the browser, choose **Carrier** and **Solo Zombie-Alarm**. Click the game to aim, mark a survivor, then close in and left-click to feed.
- **Barricades.** Survivors can board a clear socket with **E**. Zombies can aim at the boards and press **E** to start tearing them down. Stay close and keep facing them for 1.5 seconds. A broken opening stays open for the rest of the round.

## Escape maps

| Map | Survivor route | Doorway play |
| --- | --- | --- |
| Relay Station | Restore generator power, call for evacuation and open the gate. | Board the radio room's sockets. |
| Switchyard | Find this round's signal fuse, fit it in the signal box, clear the train and reach the west platform. | Push the workshop cabinet across its narrow exit or slide the signal-box table across the west entrance. |
| Mercy Infirmary | Release the dispensary lock, locate the medical cooler, carry it to the ambulance and open the bay doors. | Push the waiting-room sofa toward the ward doorway or slide the cabinet across the ambulance bay entrance. |

Press **E** to collect the marked item. Only its carrier can deliver it by using the destination. Press **G** for a handoff, or recover the item after a carrier falls or turns. To shift a piece of furniture, aim at its near face, hold **E**, and walk forward to stay within reach. The other team can push it back. Furniture returns to its starting position each round.

Once a survivor has the fuse or cooler, two zombie bots can split up. The zombie closest to the delivery station guards an approach. The other follows whoever has the item, even when another survivor is closer. Before the zombies swap roles, a handoff makes them choose their assignments again.

A survivor bot searches for a path around the guard to a spot within reach of the station. When the guard cuts off the approach, the bot can hand the item to a nearby teammate who is closer to the station and has a clear path to it. The pass needs an unobstructed reach between the two survivors.

During that split, one survivor escort looks for a doorway the chasing zombie still has to cross. It can push the table across the west entrance to the signal box or the cabinet into the ambulance bay doorway, forcing the chaser to move the furniture or go around. Before each shove, the escort checks the furniture’s whole path against the carrier’s route to a spot where they can use the station past the guard. If the paths overlap or the chaser is already through, the escort leaves that piece alone. A bot carrying the item can follow the same route to make the delivery.

On both delivery maps, the zombies can trade jobs. If the escort’s furniture stalls the chaser and the carrier gets past the station guard, the guard pursues the carrier and the original chaser heads to the station. A zombie making progress on a detour keeps its assignment. Dropping or delivering the item ends the pursuit.

After the swap, the escort can approach the new chaser from the side and draw it away for a short time. A bot carrying the item can instead pass it to the escort when it is within reach and has a substantially shorter route that avoids the returning guard. The guard stays on station duty and the chaser follows the new carrier. Human carriers can hand off with **G**.

Switchyard and Mercy Infirmary each have five supply caches and one mission item. Each has three possible starting sites. The server shuffles each pickup independently, uses every site once per shuffle, and avoids an immediate repeat between shuffles. Every cache gets one use per three starting players, rounded up, counting both teams and bots. A three-player solo lobby gets one use per cache and a full 20-player lobby gets seven. A partially collected loose pack retains its actual remaining rounds. Each delivery still requires one mission item.

## Extending the game

The browser worker, browser multiplayer host and direct desktop server use the same JavaScript match factory. In multiplayer the host owns movement, combat, inventory, bot assignments and objective progress. The portable file advances the same rules locally. [Match factory](../web/simulation/Match.mjs) · [Delivery tactics](../web/simulation/DeliveryPursuit.mjs) · [Hosted matches](../web/hosted-match.mjs)

Maps declare ordered stations, supplies, openings and furniture in the `zombieAlarm` section. A `deliver` stage gives the item a name (`item`), a starting point (`pickup`) and a destination (`position`). To vary a supply or delivery pickup between rounds, add ground coordinates in `spawnOptions`. The supply's `position` or the delivery's `pickup` counts as one of the sites.

Furniture has a `kind`, ground-center `position` and `orientation`. Give each piece the escort can choose a `barricadePosition` at the center of its doorway. Leave room for the whole piece to slide straight there along X or Z and for a survivor to stand behind it. To give zombie bots a second way in, set `cutoffDoor` to two ground points in walking order, one outside the open doorway and one inside. Leave room for a player to walk the segment with the furniture in place and continue to the delivery station. Ground coordinates use X, Z order. [Switchyard layout](../www/resources/map/switchyard.layout.json) · [Mercy Infirmary layout](../www/resources/map/infirmary.layout.json) · [Hosting a custom map](../README.md#make-a-map)

## What still differs from Source

Relay Station has fixed item locations. Switchyard and Mercy Infirmary vary the pickup sites each round. Source varies loot by round and player count and has a larger catalogue of official and community-made maps. [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253) · [Developer overview](https://store.steampowered.com/app/17500/Zombie_Panic_Source/)

The browser game uses a guaranteed Carrier infection on a surviving hit and a visible countdown. Source uses a chance to infect. Its survivors can place boards freely. Zombie-Alarm uses pushable furniture with a fixed orientation and map-authored board sockets. [Developer manual](https://steamcommunity.com/sharedfiles/filedetails/?id=1355699253)

## Verification

From the repository root, run `npm ci --prefix web` and `npm test --prefix web`. The suite covers conversion, reinforcements, supply sharing, barricade collision, evacuation, spotting and hosted matches with real clients.

Live Chromium playtests exercised Survivor Panic, Carrier spotting and Berserk, and the Competitive HUD. Delivery checks covered collecting, dropping, recovering and installing cargo, and pushing a cabinet with the use key. Map maker checks opened both delivery maps, moved a pickup, renamed its item, rotated furniture and verified the downloaded layout. Survivor bot simulations played each escape route through its final stage.
