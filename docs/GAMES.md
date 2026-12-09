# The games

Twelve games on three cartridges. Every game has:

- a **title screen**: NEW GAME, CONTINUE (shown with the save's label, for example "LEVEL 2"), MOVE LIST, BIT-OS HOME;
- an **in-game menu** on **MENU** (or by holding **A + B** in games that don't use hold-B):
  RESUME, MOVE LIST, SAVE GAME, the game's own options, SOUND ON/OFF, EXIT TO BIT-OS;
- one **save slot** and one **high score**, both kept in flash.

The game is frozen while the menu is open. Saving is refused, with a "CAN'T SAVE HERE" message,
in a few in-between states (a fight in progress, a battle, a select screen). Several games also
**autosave** at checkpoints, noted below.

Contents: [Volume 1: ACTION](#volume-1-action) · [Volume 2: ARCADE](#volume-2-arcade) · [Volume 3: RPG](#volume-3-rpg)

---

## Volume 1: ACTION

### Hellbit · Doom-style FPS

<img src="screenshots/hellbit.png" width="240"> <img src="screenshots/hellbit_wheel.png" width="240"> <img src="screenshots/hellbit_minimap.png" width="240">

Fixed-point raycaster with four levels. Kill every demon on a level and you move on to the
next one; clearing a level autosaves.

| Control | Action |
|---|---|
| Up / Down | walk |
| Left / Right | turn |
| A | fire |
| tap B | reload |
| hold B (0.3 s) | **weapon wheel**: Left / Right to pick, release B. The game is frozen while it is open, so nothing can shoot you |
| walk into a door | open it |

- **Weapons:** pistol, shotgun, chaingun, plasma.
- **Enemies:** grunts, fiends, brutes and the baron boss (plasma bolts); the HUD face reacts to damage.
- **Menu option:** **MINIMAP: ON/OFF**, a corner map of the level (remembered).
- Hold-B is the wheel, so only MENU opens the game menu.

### Dead Night · zombie survival horror

<img src="screenshots/zombie.png" width="240">

Top-down survival with a flashlight cone in the dark. Survive 10 nights; on night 10 reach the
rescue helicopter.

| Control | Action |
|---|---|
| D-pad | move / aim |
| A | shoot (bash when out of ammo) |
| tap B | reload |
| hold B | swap gun |

- **Six zombie types:** walker, runner, crawler, spitter, tank, abomination.
- **Infection:** bites raise an infection meter; antidotes take 50 % off.
- **Flashlight battery** drains; battery pickups recharge it. After each night a supply crate drops: follow its flare to find it.
- Only MENU opens the game menu.

### Iron Storm · run-and-gun

<img src="screenshots/iron.png" width="240">

Side-scrolling commando through jungle stages with parallax, water pits and a core to destroy at the end.

| Control | Action |
|---|---|
| Left / Right | run |
| B | jump · Down + B drops through a platform |
| A (hold) | shoot |
| Up / Up + side | aim up / diagonally |
| Down | go prone · in the air: shoot down |

- **Weapon pods:** **M** machine gun, **S** spread shot, **L** piercing laser.
- Saves record the stage.

### Block Drop · falling blocks

<img src="screenshots/blocks.png" width="240">

| Control | Action |
|---|---|
| Left / Right (hold) | move |
| Down / Up | soft drop / hard drop |
| A | rotate |
| B | hold piece |

- Scoring: 100–800 × level for lines, **T-spins**, **back-to-back** ×1.5, combos.
- Level up every 10 lines; each level has its own frame colour theme.
- SAVE GAME stores the whole board.

---

## Volume 2: ARCADE

### City Heist · Vice-style open world

<img src="screenshots/heist.png" width="240">

Top-down open-world crime with an 80s Vice City-style HUD: clock, money, wanted stars, weapon
icon and a round radar.

| Control | Action |
|---|---|
| D-pad | walk; in a car the car **steers toward the direction you press**, opposite reverses |
| A | shoot / punch |
| tap B | enter a car · B when slow: get out |
| hold B while driving | handbrake (drift) |
| hold B on foot | swap weapon |

- **Weapons:** fist, pistol, uzi, shotgun. The equipped weapon shows on the HUD and in your hand.
- **Cars:** Stallion, Infernus, Cheetah, Sentinel, Voodoo, police. Deliver stolen cars to the pink garage for cash.
- **Wanted stars (1–5):** crimes raise them; get away to lose the cops.
- **Day and night** palettes follow the in-game clock.
- **Save:** walk into the cassette at the safehouse, or use SAVE GAME in the menu.
- **Menu options:** **STEER: DIRECT / TANK** (TANK keeps the old rotate-and-throttle controls), **RADAR: ON / OFF**.
- Only MENU opens the game menu.

### Nitro Run · pseudo-3D racer

<img src="screenshots/racer.png" width="240"> <img src="screenshots/racer_select.png" width="240">

| Control | Action |
|---|---|
| Left / Right | steer |
| A | gas |
| B / Down | brake |
| Up | nitro boost |

- **Tracks:** Sunset Coast, Desert Dunes, Neon City, Alpine Pass. **Cars:** Viper, Bolt, Bruiser, Ghost, each with its own speed, acceleration, grip and armour.
- Visibility: lane radar, flashing chevrons for cars ahead, tail lights.
- Checkpoints give time and nitro; passing cars refills nitro; 5 checkpoints unlock the next track.

### Dash Rush · high-speed runner

<img src="screenshots/dash.png" width="240"> <img src="screenshots/dash_tech.png" width="240">

| Control | Action |
|---|---|
| Left / Right | run |
| A (hold) | jump |
| Down while running | roll attack |
| Down standing, then A | rev a spin dash · release Down to launch |

- **Zones:** Green Hills, Sunset Canyon, Neon Tech, Ice Cap, each with its own terrain and enemies.
- **Item boxes:** shield, speed shoes. 100 sparks = extra life. Spinning chains double points.
- Every 3rd stage is a **boss** in a locked arena: bounce on top of it.

### Fist Clash · 1-on-1 fighter

<img src="screenshots/fist.png" width="240"> <img src="screenshots/fist_select.png" width="240"> <img src="screenshots/fist_stage.png" width="240">

| Control | Action |
|---|---|
| Left / Right | walk · hold away to block |
| Up / Down | jump / crouch |
| A / B | punch / kick (Down + A low punch, Down + B sweep, in the air: jump attacks) |
| ↓ ↘ → + A | ki blast |
| → ↓ ↘ + A | rising strike |
| ↓ ↘ → + B | **super** (full meter; hits fill it) |

- **Fighters:** Kai, Raza, Tora, Lin, Bruno, Kage. **Stages:** Rooftop, Dojo, Temple, Harbor, or AUTO.
- Saving works between fights, not during one.

---

## Volume 3: RPG

### Pip's Quest · platformer

<img src="screenshots/pip.png" width="240"> <img src="screenshots/pip_cave.png" width="240">

| Control | Action |
|---|---|
| Left / Right | run · hold B to sprint |
| A / Up | jump (hold for higher) · **press again in the air to double jump** |

- **Worlds:** Grassland, Desert, Cave, Snowfield, Castle, with moving platforms and springs.
- Stomp beetles, hoppers and bats; never stomp the spiky ones. Head-bump gem blocks.
- 100 coins = extra life. Reach the flag to clear a level.

### Night Hunter · vampire-hunting action

<img src="screenshots/night.png" width="240"> <img src="screenshots/night_boss.png" width="240">

Gothic whip action under a blood moon.

| Control | Action |
|---|---|
| Left / Right | walk |
| Down | crouch |
| B | jump (fixed arc) |
| A | crack the whip |
| Up + A | sub-weapon (costs 1 heart) |

- **Sub-weapons:** dagger (fast), axe (high arc), holy water (floor flames), cross (boomerang).
- Whip candles for items; cracked walls hide meat.
- **Bosses:** the **Vampire Lord** on odd stages, the Night Wyrm on even ones.

### Crystal Saga · island-hopping RPG

<img src="screenshots/saga.png" width="240"> <img src="screenshots/saga_battle.png" width="240"> <img src="screenshots/saga_sail.png" width="240">
<br><img src="screenshots/saga_night.png" width="240"> <img src="screenshots/saga_status.png" width="240">

| Control | Action |
|---|---|
| D-pad | walk |
| B (on the map) | party status |
| in battle | Up / Down + A to choose, B to go back |

- **Party:** Arin, Lyra, Bram. **Islands:** Elm, Sand, Frost, Void; sail between them from the docks.
- **Day and night:** at night undead roam and give +25 % XP.
- 34 monster types, 12 spells (including Haste), gear tiers, treasure chests.
- **Status effects:** poison drains HP each turn, sleep ends when hit; an antidote cures both. Yellow numbers mean you hit a weakness.
- Collect the crystals from each island's dungeon to win. Towns have an inn (saves) and a shop.
- Saving works on the map, not in battle.

### Maze Munch · maze chase

<img src="screenshots/maze.png" width="240">

| Control | Action |
|---|---|
| D-pad | steer (press early to turn at the next junction) |

- Three mazes. Eat every pellet; a big core turns the bugs blue (200–1600 points each). Tunnels wrap around.
- Bugs: **Brute** hunts you, **Sneak** cuts you off, **Flank** pincers, **Shy** keeps away.
- Extra life at 10 000 points.
