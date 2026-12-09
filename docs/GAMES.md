# The games

Twelve games on three cartridges. Every game has:

- a **title screen**: NEW GAME, CONTINUE (shown with the save's label, for example "LEVEL 2"), MOVE LIST, BIT-OS HOME;
- an **in-game menu** on **MENU** (or by holding **A + B** in games that don't use hold-B):
  RESUME, MOVE LIST, SAVE GAME, the game's own options, SOUND ON/OFF, EXIT TO BIT-OS;
- one **save slot** and one **high score**, both kept in flash.

The game is frozen while the menu is open. Saving is refused, with a "CAN'T SAVE HERE" message,
in a few in-between states (a fight in progress, a battle, a select screen). Several games also
**autosave** at checkpoints, noted below.

Story scenes (Dead Night, Night Hunter, Crystal Saga) freeze the game under a dialogue box with
the speaker's portrait: **A** shows the rest of the line or moves on, **B** skips the scene.

Contents: [Volume 1: ACTION](#volume-1-action) · [Volume 2: ARCADE](#volume-2-arcade) · [Volume 3: RPG](#volume-3-rpg)

---

## Volume 1: ACTION

### Hellbit · raycast FPS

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

### Dead Night · survival horror

<img src="screenshots/zombie.png" width="240"> <img src="screenshots/zombie_story.png" width="240"> <img src="screenshots/zombie_survivor.png" width="240">

Top-down survival with a flashlight cone in the dark. Survive 10 nights; after night 10 reach
the rescue helicopter.

| Control | Action |
|---|---|
| D-pad | move / aim |
| A | shoot (bash when out of ammo) |
| tap B | reload |
| hold B | swap gun |
| story scenes | A next line, B skip |

- **Story:** each night opens with a radio scene. **Dr. Hale**, whose *Project Lazarus* started the
  outbreak, and **June**, the rescue pilot, talk you through the nights, and Hale's own story turns
  darker as they go.
- **Survivors:** on nights 3, 6 and 9 someone calls for help (**Lily**, **Walt**, **Priya**). A white
  arrow points to them and a timer counts down, faster when zombies are near them. Reach them in
  time and they give you supplies (battery, shotgun shells, antidote + medkit); miss them and they turn.
- **Endings:** the final scene changes with how many survivors you saved, and whether Priya, who
  carries Hale's cure notes, got out.
- **Six zombie types:** walker, runner, crawler, spitter, tank and the abomination (nights 5 and 10).
- **Infection:** bites raise an infection meter. **Above 50 % it keeps rising on its own**; at 100 %
  you turn. Antidotes take 50 % off.
- **Flashlight battery** drains (twice as fast in the **fog of night 7**); battery pickups recharge it.
  After each night a supply crate drops: follow its flare to find it.
- Only MENU opens the game menu.

### Nitro Run · pseudo-3D racer

<img src="screenshots/racer.png" width="240"> <img src="screenshots/racer_select.png" width="240">

| Control | Action |
|---|---|
| Left / Right | steer |
| A | gas |
| B / Down | brake |
| Up | nitro boost |

- **Tracks:** Sunset Coast, Desert Dunes, Neon City, Alpine Pass, **all open from the start**.
  **Cars:** Viper, Bolt, Bruiser, Ghost, each with its own speed, acceleration, grip and armour.
- Each track has its own sky (dithered gradient, sun glow, parallax clouds), skyline, two kinds
  of roadside scenery and billboards. Cars are detailed (glass, light clusters, chrome, rims) and cast shadows.
- Visibility: lane radar, flashing chevrons for cars ahead, tail lights; speed lines at full boost.
- Checkpoints give time and nitro; passing cars refills nitro. Each track keeps its own best score.

### Block Drop · falling blocks

<img src="screenshots/blocks_modes.png" width="240"> <img src="screenshots/blocks.png" width="240">

| Control | Action |
|---|---|
| Up / Down, A | choose a mode |
| Left / Right (hold) | move |
| Down / Up | soft drop / hard drop |
| A | rotate |
| B | hold piece |

- **Modes:**
  - **MARATHON**: classic; level up every 10 lines.
  - **TURBO**: starts at level 8, levels up every 5 lines, double points.
  - **SPRINT 40**: clear 40 lines as fast as you can; the record is your best time.
  - **ULTRA 2:00**: the highest score you can make in two minutes.
- Each mode keeps its own record (Marathon's is the console high score).
- **Themes** (game menu, remembered): CLASSIC, NEON, POCKET (four greens), CANDY, SUNSET.
- Scoring: 100–800 × level for lines, **T-spins**, **back-to-back** ×1.5, combos.
- SAVE GAME stores the whole board, the mode and its timer.

---

## Volume 2: ARCADE

### City Heist · open-world crime

<img src="screenshots/heist.png" width="240">

Top-down open-world crime with an 80s neon HUD: clock, money, wanted stars, weapon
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
- **Springs** launch you high (to the coin ledges above them) whether or not you hold jump.
- **No going back:** the screen only scrolls forward, and its left edge is a wall.
- **Losing a life restarts the level** from its beginning, with the coins and score you had when
  you entered it. At GAME OVER, A retries the same level with 3 fresh lives.
- Stomp beetles, hoppers and bats; never stomp the spiky ones. Head-bump gem blocks.
- 100 coins = extra life. Reach the flag to clear a level.

### Night Hunter · gothic action

<img src="screenshots/night.png" width="240"> <img src="screenshots/night_story.png" width="240"> <img src="screenshots/night_boss.png" width="240">

Whip action under a blood moon.

| Control | Action |
|---|---|
| Left / Right | walk |
| Down | crouch |
| B | jump (fixed arc) |
| A | crack the whip |
| Up + A | sub-weapon (costs 1 heart) |
| story scenes | A next line, B skip |

- **Story:** the hunter **Kael** climbs Count **Voras**'s castle to save his sister **Elin** before the
  full moon turns her. Old **Oswin** and **Sister Mara** help him along the way; they stand at the
  start of their stages, and every stage opens with a scene. Voras taunts you before each of his fights.
- Seven story stages and an epilogue, then the castle continues as **Endless Night** (EN on the HUD).
- **Sub-weapons:** dagger (fast), axe (high arc), holy water (floor flames), cross (boomerang).
- Whip candles for items; cracked walls hide meat.
- **Bosses:** the **Vampire Lord** on odd stages, the Night Wyrm on even ones.

### Crystal Saga · story RPG

<img src="screenshots/saga_story.png" width="240"> <img src="screenshots/saga.png" width="240"> <img src="screenshots/saga_battle.png" width="240">
<br><img src="screenshots/saga_boss.png" width="240"> <img src="screenshots/saga_town.png" width="240"> <img src="screenshots/saga_status.png" width="240">

| Control | Action |
|---|---|
| D-pad | walk |
| B (on the map) | party status |
| in battle | Up / Down + A to choose, B to go back |
| story scenes | A next line, B skip |

- **Story:** the Void King is draining the crystals. Elder Alm sends **Arin**, **Lyra** and **Bram**
  after the EARTH (Elm Isle cave), SUN (Sand Isle pyramid) and FROST (Frost Isle ice cave) crystals.
  All three raise the **Void Isle**, whose seven-floor tower holds **General Morg** (floor 4), the
  Void King, and the thing he serves: **THE HOLLOW**, a second, final battle.
- Story scenes with portraits: the elder, **Captain Rey** (who sails you between islands), **Queen
  Nefra** of Dune, **Skald** of Rime, the Void King and Morg. Each guardian has its own scene, and
  each crystal is followed by one. Use **TALK** in towns for hints that change as the story moves on.
- **Day and night:** at night undead roam and give +25 % XP.
- 36 monsters drawn as detailed sprites (recoloured per species), 12 spells (including Haste),
  gear tiers, treasure between dungeon floors. Battles have drawn backdrops for each island and
  dungeon, with flickering torches underground.
- **Status effects:** poison drains HP each turn, sleep ends when hit; an antidote cures both.
  Yellow numbers mean you hit a weakness.
- Towns have an inn (heal and save), a shop and TALK. Saving works on the map, not in battle.

### Maze Munch · maze chase

<img src="screenshots/maze.png" width="240">

| Control | Action |
|---|---|
| D-pad | steer (press early to turn at the next junction) |

- Three mazes. Eat every pellet; a big core turns the bugs blue (200–1600 points each). Tunnels wrap around.
- Bugs: **Brute** hunts you, **Sneak** cuts you off, **Flank** pincers, **Shy** keeps away.
- Extra life at 10 000 points.
