# Zombie-Alarm art

The creators list the following sources under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The game includes only the selected, locally stored files. It needs no asset server or account.

| Source | Files and adaptations |
| --- | --- |
| [WRAD Textures by wriks](https://github.com/wwwriks/wrad-textures/tree/8b8ae35fa87c045e03dfcaf4218b9f6e532fb5b4/seamless) | 256 px JPEG tiles. `brick`, `cement`, `metal`, `paint`, `timber`, `street`, `tile` and `stone` come from bricks2, concrete2, rust3, metal4, planks2, street1, public_sector_wall1 and bricks4 respectively. |
| [WRAD Arms by wriks](https://wriks.itch.io/wrad-arms) | `arms.glb` uses a posed, cropped forearm with baked glove colors and a 512 px texture. The left arm is mirrored at runtime. |
| [PSX Industrial Props Vol. 1 by Big Fat Caracal](https://bigfatcaracal.itch.io/psx-industrial-props-vol-1) | Original metal locker, metal desk, fuse box, desk radio, medkit, military ammo box and red toolbox GLBs from v1.0.0. The author discloses AI assistance. |
| [Low-Poly Squad Kit by Toolbench](https://toolbenchdev.com/gamedev/cc0-game-assets/low-poly-squad-kit/) | `figure.glb` retains the aim and run_sidearm clips. The game adds field gear and applies team and fatigue colors. |
| [Lowpoly Stylized Zombie by Midnight Atoms](https://midnight-atoms.itch.io/lowpoly-stylized-zombie) | `zombie.glb` retains the walk and attack clips with adjusted facial geometry and a recolored 512 px texture. The game adds the Carrier mantle. |

Run `node web/build-solo.mjs` after changing the art. It embeds the JPEGs and self-contained GLBs in `www/switchyard.html` for standalone play and the hosted Objective client. Keep binary file names unique across formats. The field view fits props inside the authored dimensions and keeps collision separate from the imported meshes.
