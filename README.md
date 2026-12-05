# Counter-Strike: Football

Competitive multiplayer FPS game where two football fan teams fight with the goal of winning more rounds than the opponent team. [Download game](https://github.com/solcloud/Counter-Strike/releases/latest)

The Three.js client also runs **Zombie-Alarm**, an asymmetric survival game for human players and bots. Both games are available from the browser lobby. [Play in a browser](#play-zombie-alarm-in-a-browser) · [Zombie-Alarm rules and design review](docs/zombie-alarm.md)

![promo](https://github.com/user-attachments/assets/aeb395e7-1fbb-490b-a95a-5402f3262e57)

Teams are Attackers and Defenders. The Defenders team has a goal of protecting their fan base sanctuary every round from desecrating by attackers using their graffiti bomb ball.

Defenders win round by:
- eliminated all attackers players before bomb planted (touchdown)
- defusing bomb before it blows (graffiti fireworks)
- at least one player survive round time and no bomb is planted

Attackers win round by:
- eliminated all defenders players before round time ends
- planted bomb (touchdown) before round time ends and don't allow defenders to defuse it

If attackers deploy graffiti bomb before round time ends, then round clock countdown is set to 40 sec and defenders has 30 sec (or 35 sec in case of using defuse kit) to defuse bomb.

## Run locally

Install Node.js 22.12 or newer. The browser lobby and direct desktop server both run the shared JavaScript match simulation. Install the server dependencies once and start a two-player direct match from the repository root.

```sh
npm ci --prefix web
node cli/server.mjs 2 8080 --bind=127.0.0.1
```

In a second terminal, launch the desktop client.

```sh
cd electron/
npm ci
npm run dev
```

In the Play menu, join `udp://127.0.0.1:8080?map=default&code=acode` as an attacker or use `code=dcode` as a defender. The server starts the match when the configured number of players have joined. Use `npm run build` from `electron/` to package for the current platform into `electron/build/`.

The Electron renderer uses Chromium's sandbox. If an Ubuntu 24.04 checkout fails to initialize the sandbox, see the distribution's guidance for allowing a user namespace for the application. [Ubuntu release notes](https://documentation.ubuntu.com/release-notes/24.04/)

### Play Zombie-Alarm in a browser

**All five maps work offline.** Open the [standalone game](www/switchyard.html) in a desktop browser, choose a mode and map, and select **Start round**. You can copy that one file to another computer. It includes Three.js, the map layouts and the JavaScript match worker.

Competitive Practice, Deathmatch, Zombie-Alarm Survival and Hardcore support all five maps. Hostage Rescue takes place at Freight Depot. Zombie-Alarm Objective has escape routes at Relay Station, Switchyard and Mercy Infirmary. Each offline game plays one round, with a replay option. Hosted games support multi-round matches.

Choose **Survivor** to start with a pistol alongside Scout. Follow the amber marker and press **E** to recover the fuse, install it in the signal box, clear the train, and board the west platform. Scout can carry out the objectives too. Hold **Shift** while moving to sprint. A full stamina meter lasts ten seconds. Release Shift to recover while walking, or stand still to recover three times faster. **P** triggers Panic, refilling stamina and boosting speed for 1.8 seconds, with a 12-second cooldown. If you fall while Scout is alive, you return on the horde side.

On Switchyard, aim at the workshop cabinet or the table near the signal box and hold **E** while walking forward to shove it. Push it across its doorway and release when the HUD says **Barricade placed**. The furniture can stall a zombie following you through that route. While you carry the fuse, Scout follows and prioritizes zombies approaching you that he can see.

Press **O** to drop one round or **L** to drop five near Scout. **U** unloads your equipped gun into reserve, and **R** reloads it. Scout picks up compatible ammo and uses it when he reloads. Each map supply cache gets one use per three starting players, rounded up and counting bots. The default solo Switchyard Objective round starts with five players, so each cache gets two uses.

Choose **Carrier** to hunt two survivor bots and stop their extraction. Click to attack with your claws. While you’re alive, survivors’ jackets glow orange below 60 stamina and red at 25 or less. Walls block the glow. **Esc** pauses either side. You can choose a new side on the result screen.

The Carrier starts with **50 feed**. Aim at a visible survivor and press **V** to spend 25 feed on a five-second mark. The pink diamond follows the target through cover, and allied zombies prioritize them. Land claw hits for **25 feed**, or **50** against a marked survivor. At 100 feed, **V** spends the full meter on six seconds of **Berserk**. You move 25% faster and each successful claw hit restores up to 15 HP.

The portable file is built from the authored map layouts and the scripts in `web/simulation` and `web/solo`. After changing those sources, regenerate it with `node web/build-solo.mjs`.

To host the browser lobby with every installed mode and map, run these commands from the repository root.

```sh
npm ci --prefix web
npm start --prefix web
```

Open `http://127.0.0.1:8000`. Under **Zombie-Alarm**, choose **Survival**, **Objective**, or **Hardcore** and a preferred starting role. Click **Play Zombie-Alarm** to join other people playing the same scenario. The first Carrier volunteer leads the horde. If everyone chooses Survivor, the first player to join starts as the Carrier.

Click the game view to aim, use WASD to move, and press **Esc** to release the cursor. In the full Three.js client, Space jumps and the buy and settings menus also release the cursor.

For a solo stamina playtest, open Switchyard as a [Survivor](http://127.0.0.1:8000/?map=switchyard) or [Carrier](http://127.0.0.1:8000/?map=switchyard&role=carrier), then click **Solo Zombie-Alarm**. As a survivor, hold **Shift** to sprint and release it or stop to recover. As the Carrier, look for survivor bots whose jackets turn orange with fatigue and red at exhaustion. Walls hide these colors. A Carrier mark still tracks its target through cover.

To share ammo on Switchyard, start **Solo Zombie-Alarm** as a survivor and capture the mouse. At spawn, hold your pistol, press **U** to unload, then **L** to drop five rounds for the other survivor. **O** drops one round. Watch the HUD for the bot’s pickup message, then press **R** to reload.

In a hosted multiplayer match, hold **K** or the **Hold to talk** button to speak to your current teammates. Allow microphone access on the first press. Releasing the control stops the microphone. Use HTTPS or localhost for microphone access. To mute someone, release the cursor with **Esc**, open **Team voice**, and check their name. Uncheck it to hear them again. The panel appears when you have a human teammate, and your mute choices last for the match.

For a first solo round, choose **Objective**, **Survivor**, then **Solo Zombie-Alarm**. Follow the marked stations at Relay Station to restore power, transmit an evacuation signal, and open the gate. Aim at a nearby station or supply and press **E**. To play the other side, choose **Carrier** as your solo starting role. Bots fill the other slots and play the same objectives.

Choose **Switchyard** to retrieve a signal fuse and clear a train, or **Mercy Infirmary** to unlock the dispensary and take a medical cooler to the ambulance. Press **E** at the item to pick it up and again at its marked destination to deliver it. Players on either team can aim at nearby furniture and hold **E** while moving forward to push it. A survivor bot carrying the item looks for a path around the guard or a nearby teammate with a clearer route.

During a delivery, one zombie chases the survivor with the item while another guards the approach to the station. A survivor escort can push furniture across the chaser’s path and leave a way past the guard. If the chaser gets stuck on that furniture and the carrier slips past the guard, the guard takes over the chase and the first zombie goes to cover the station. Aim at a nearby teammate and press **G** to hand off the item, or look away and press **G** to drop it.

On both maps, each supply cache and the mission item have three possible starting locations. Each pickup cycles through its own shuffled set. Follow the current objective marker to find the fuse or cooler. The signal box and ambulance stay in the same place.

Open the [local lobby with Carrier selected](http://127.0.0.1:8000/?role=carrier) and choose **Solo Zombie-Alarm** to try the horde abilities. With the starting 50 feed, aim at a survivor and press **V** to mark them. Land a claw hit on the marked survivor for 50 feed. When your meter reaches 100, press **V** for Berserk and land hits to regain health.

The host runs one match at a time and supports **2–20 players**. Multiplayer starts when the configured human seats fill (three by default). Switchyard and Mercy Infirmary add survivor and zombie bots for the delivery roles while space remains within the 20-player limit. A full human lobby keeps all 20 seats. In other solo modes bots fill the remaining configured seats. A full Competitive roster starts ten per side.

To start a 20-player host from PowerShell, set its size before launching it.

```powershell
$env:PLAYERS = '20'
npm start --prefix web
```

`GAME_CONFIG` accepts a Zombie-Alarm match settings JSON file. `PORT` defaults to `8000` for HTTP and WebSockets.

The host negotiates WebSocket compression for large snapshots. Each connected player receives the state of the shared match and the information visible to their team.

#### Rotate maps between matches

The browser lobby cycles between the football arena (`default`) and Freight Depot (`depot`). Multiplayer and solo games share one rotation. Hostage Rescue uses Freight Depot. Zombie-Alarm Objective uses the map players select in the lobby and has a separate queue for each map.

Set `GAME_MAP_ROTATION` to an ordered, comma-separated list of installed map IDs before starting the host. This PowerShell example starts the rotation on Freight Depot.

```powershell
$env:GAME_MAP_ROTATION = 'depot,default'
npm start --prefix web
```

Each player gets the host’s map when they join. When a live match ends, the lobby moves to the next entry and wraps after the last. Leaving a waiting lobby or failing to start a match keeps the same entry. Restarting the host returns to the first entry.

Use a single entry to keep playing one map. If you use the older `GAME_MAP` setting alone, it selects a single map and Deathmatch keeps its original Depot default. For custom IDs, first follow the [map maker instructions](#make-a-map).

Set `ZOMBIE_ALARM_OBJECTIVE_MAP` to an installed map ID to host another authored escape route. [Map maker instructions](#make-a-map)

When running the game server directly, `node cli/server.mjs 3 8080 --mode=zombie-alarm --bots=2 --bind=127.0.0.1` reserves one human slot and two bot slots. Join with `dcode` for survivor or `acode` for Carrier. The existing `--mode=infection` alias and browser paths `/play` and `/play/solo` launch Survival.

### Play Competitive in a browser

In the **Counter-Strike** panel choose **Competitive**. **Play Competitive** queues human players and alternates them between attackers and defenders. `COMPETITIVE_CONFIG` supplies optional multiplayer match settings. For solo play, choose your starting side and click **Competitive Practice**. Bots fill the other slots. Press **B** in a buy zone to open the shop. Attacker bots carry and plant C4. Defender bots rotate to the planted bomb and defuse it.

Practice defaults to six rounds and $16,000 at the start of each half. The normal Competitive buy window, bomb timers, and round rules apply. Set `PRACTICE_CONFIG` to a match settings JSON file to override the practice defaults. To run the game server directly with bots, use `node cli/server.mjs 3 8080 --mode=competitive --bots=2 --bind=127.0.0.1`.

### Play Hostage Rescue in a browser

Choose **Hostage Rescue** under **Counter-Strike**, then **Play Hostage Rescue** to queue for a multiplayer match on Freight Depot. The lobby alternates players between attackers and defenders and starts when all `PLAYERS` slots are filled. The default is three players. If a player leaves during a match, the lobby reopens for a fresh match.

To play alone, select your **Starting side** and choose **Solo Hostage Rescue**. Bots fill the remaining `PLAYERS` slots. Attacker bots guard hostages and pursue escorts. Defender bots escort available hostages to extraction or cover a teammate who is already escorting one.

Defenders hold **E** near a hostage to escort them. Bring both hostages to the marked extraction area at the defenders’ spawn to win the round. Each defender can escort one hostage at a time. Another defender can pick up a hostage if the escort dies. Attackers guard the hostages and win if time expires before both are rescued. Either side can also win by eliminating the other team.

Set `HOSTAGE_CONFIG` to a match settings JSON file to customize the rules. To run the server directly with one human and two bots, use `node cli/server.mjs 3 8080 --mode=hostage --bots=2 --bind=127.0.0.1`. Join with `map=depot` and use `code=acode` for attackers or `code=dcode` for defenders.

### Play solo Deathmatch in a browser

Choose **Deathmatch** under **Counter-Strike** and click **Solo Deathmatch** for a free-for-all on the current map. Bots fill the remaining `PLAYERS` slots, so the default match has one human and two bots. Each player returns after one second with a fresh rifle, pistol, and knife.

Hold **Tab** during play to see kills and deaths. The match ends after three minutes and the players with the most kills share first place. Set `DEATHMATCH_CONFIG` to a match settings JSON file to change `round_time_ms` or `deathmatch_respawn_ms`.

### Host the browser lobby

The Docker image runs the Node lobby and authoritative matches and includes the shipped maps and browser assets. To build and run it locally, use these commands from the repository root.

```sh
docker build -t zombie-alarm-lobby .
docker run --rm -p 127.0.0.1:8080:8080 zombie-alarm-lobby
```

For a shareable link, deploy the root Dockerfile as a single web service on an always-on host. The service listens on `0.0.0.0` and respects the host's `PORT` setting, which defaults to `8080` in the image. Use `/api/lobby` for the health check. Route HTTPS and WebSocket upgrades on `/play` and every path beneath `/play/` through the same public domain and preserve its Host header.

### Connect a browser to an existing game server

Start the direct server on port 8080 and the browser lobby on port 8000. The direct server accepts UDP and WebSockets on the same port. In the browser client’s **Join** dialog, enter `ws://127.0.0.1:8080?map=default&code=acode`. Electron also accepts `udp://127.0.0.1:8080?map=default&code=acode`. Use `dcode` to join the defenders.

For clients that need a separate WebSocket-to-UDP bridge, run `node cli/udp-ws-bridge.mjs 8081 8080` and join port 8081. A terminal client can send commands to a direct server with `node cli/client.mjs acode 8080`.

### Play Freight Depot

Freight Depot is a compact loading yard with two bombsites, covered approaches, and buy zones at both spawns. Start a Competitive match on it with the map option.

```sh
node cli/server.mjs 2 8080 --mode=competitive --map=depot --bind=127.0.0.1
```

Use `map=depot` in the join URL. For example, a browser connected through the development bridge uses `ws://127.0.0.1:8081?map=depot&code=acode`. Defenders use `code=dcode`. Set `GAME_MAP=depot` when starting the shared browser host to play Zombie-Alarm Survival on the same map. The single layout file defines the geometry, radar, spawns, and sites. [Freight Depot layout](www/resources/map/depot.layout.json)

### Make a map

Open **Map maker** from the game menu, or go to `/map-maker.html` on the local web host. Start a blank map, open a `.layout.json` file, or open a copy of Freight Depot. Drag on the plan to draw geometry and zones. Use **Select** to move an object or resize it from the highlighted corner. The inspector also accepts exact coordinates and dimensions.

Set a unique map ID and resolve the map checks before exporting. Copy the downloaded file into `www/resources/map/` and restart the web host if it's running so it can serve the new file. For a map with the ID `my-map`, generate its navigation mesh and start a two-player Competitive match.

```sh
node cli/generateNavmesh.mjs --map=my-map
node cli/server.mjs 2 8080 --mode=competitive --map=my-map --bind=127.0.0.1
```

Join using `map=my-map` and the code for your team. [Connect a browser to an existing game server](#connect-a-browser-to-an-existing-game-server)

For 10v10 Competitive, place ten distinct starts per side. Zombie-Alarm uses the authored starts first, then looks for nearby open floor for extra survivors. Leave clearance around the starting area so a large group can move out.

For a Zombie-Alarm scenario, open one of the three escape maps. Place objective stations in play order. To add a delivery, choose **Deliver the item**, click its destination, then drag the linked pickup to its starting room. Name the item in the inspector. To vary a supply or pickup between rounds, select it, choose **Place alternate**, and click another spot on the map. To give a survivor bot a doorway to barricade, select a piece of furniture, choose **Place door target**, and click where it should finish a straight push. Export under a new ID, install the layout, and set `ZOMBIE_ALARM_OBJECTIVE_MAP` to host that map.

### Competitive weapons

Press **B** in a buy zone to browse the 34-firearm roster by category. Both teams can buy a Stun Device and select it with **6**. Right-click to cycle a weapon’s available scope levels.

The [weapon catalog](www/resources/weapons.json) defines the options, prices, and team availability used by the server and clients. New entries pair original model variants with game tuning for ammo, damage, spread, and movement. The lineup follows Valve’s November 23, 2026 build. [Valve item data](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/items/items_game.txt) · [Build metadata](https://github.com/SteamTracking/GameTracking-CS2/blob/master/game/csgo/steam.inf)

## Match settings and mods

The default mode is `competitive`. The `survival` preset has six 90-second rounds, keeps players on their sides, and removes the bomb objective. Defenders win if they survive to the time limit. The preset uses the existing inventory and economy.

```sh
node cli/server.mjs 2 8080 --mode=survival --config=rules.json --bind=127.0.0.1
```

Create `rules.json` with any settings you want to override. The host validates the type and range of each override. [Match settings](web/hosted-match.mjs)

```json
{
    "round_time_ms": 60000,
    "max_rounds": 4,
    "freeze_time_sec": 3,
    "start_money": 2000
}
```

The match factory selects the simulation for each preset. Competitive, Survival, Hostage Rescue and Deathmatch resolve their round objectives in the same module. [Match factory](web/simulation/Match.mjs) · [Competitive round rules](web/simulation/CompetitiveMatch.mjs)

### Zombie-Alarm server

The three presets are `zombie-alarm`, `zombie-alarm-objective`, and `zombie-alarm-hardcore`. This command starts Objective on Relay Station for three people.

```sh
node cli/server.mjs 3 8080 --mode=zombie-alarm-objective --bind=127.0.0.1
```

Join with `map=relay` and `code=acode` for Carrier or `code=dcode` for survivor. A match needs at least one of each. The default conversion delay after a survivor dies is two seconds. Set `infection_respawn_ms` to change it. A zombie reinforcement takes twice that delay. Each round restores starting roles, supplies and barricades. [Rules, controls and mode architecture](docs/zombie-alarm.md)

## Checks and performance

After `npm ci --prefix web`, run the server, client and tooling checks from the repository root.

```sh
npm test --prefix web
npm run test:multiplayer --prefix web
node cli/replay.mjs test/simulation/data/requests/003.bin
```

The multiplayer tests start a local Node host, join real clients, verify their inputs and team state, and finish and requeue matches. The regression suite also replays recorded commands against the JavaScript simulation. To inspect a replay in 3D, add an output filename such as `round.json` to the replay command and open the result in the recorded demo viewer. The portable build has a freshness check. Regenerate it with `node web/build-solo.mjs`.

Run `node cli/generateNavmesh.mjs` to build navigation caches for all installed layouts. Use `--map=depot` for one map, or `--force` to rebuild. For the Blender importer, run `node cli/generateMap.mjs` with the exported geometry file and map ID. The local host serves the [geometry viewer](www/mapGenerator.html), [player rig viewer](www/playerGenerator.html), and [recorded demo viewer](www/demoPlayer.html).

## Project backlog

Project tasks are tracked as Markdown with `backlog-md-py` 2.2.0. From the repository root in PowerShell, use the checkout's installed CLI to list tasks or open the local browser board.

```powershell
$env:BACKLOG_PY_STATE_DIR = Join-Path $PWD 'vendor/.backlog-py-state'
$backlog = Join-Path $PWD 'vendor/.backlog-py/Scripts/backlog-py.exe'
& $backlog task list --plain
& $backlog browser --port 6420
```

On another checkout, run `uv tool run --from backlog-md-py==2.2.0 backlog-py` with the same subcommands. Point `BACKLOG_PY_STATE_DIR` at that checkout's `vendor/.backlog-py-state` so its CLI and browser board share write locks.

## Help us

If you know HTML, CSS, JavaScript or 3D modeling/texturing/animation you can join the project and help us improve this game quicker by sending a pull request.
