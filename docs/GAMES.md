# The games

Twelve games on three cartridges. Every game has:

- a **title screen**: NEW GAME, CONTINUE (shown with the save's label, for example "LEVEL 2"), MOVE LIST, BIT-OS HOME;
- an **in-game menu** on **MENU** (or by holding **A + B** in games that don't use hold-B):
  RESUME, MOVE LIST, SAVE GAME, the game's own options, SOUND ON/OFF, EXIT TO BIT-OS;
- one **save slot** and one **high score**, both kept in flash.

The game is frozen while the menu is open. Saving is refused, with a "CAN'T SAVE HERE" message,
in a few in-between states (a fight in progress, a battle, a select screen). Several games also
**autosave** at checkpoints, noted below.

Story scenes (Dead Night, Night Hunter, Crystal Saga, Gloombound) freeze the game under a dialogue box with
the speaker's portrait: **A** shows the rest of the line or moves on, **B** skips the scene.

Contents: [Volume 1: ACTION](#volume-1-action) · [Volume 2: ARCADE](#volume-2-arcade) · [Volume 3: RPG](#volume-3-rpg)

---

## Volume 1: ACTION

### Hellbit · raycast FPS

<img src="screenshots/hellbit.png" width="240"> <img src="screenshots/hellbit_walls.png" width="240"> <img src="screenshots/hellbit_demons.png" width="240">
<br><img src="screenshots/hellbit_tech.png" width="240"> <img src="screenshots/hellbit_inferno.png" width="240"> <img src="screenshots/hellbit_wheel.png" width="240">

Fixed-point raycaster with four levels: **Hell's Gate**, **Tech Base**, **Stone Keep** and
**Inferno**. Kill every demon on a level and you move on to the next one; clearing a level autosaves.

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
- **Hell everywhere:** every level has its own burning sky with jagged peaks that turn with
  you, a shaded floor, embers rising through the air and a dark-red glow that slowly pulses.
  Hell-rock walls are split by glowing lava cracks; brick, stone and tech walls are bloodied.
  Distant demons fade into the dark, and a hit flashes them white.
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
  Walkers, crawlers and the abomination **grab** you ("GRABBED!"), slowing you down: keep moving.
- **Horde:** from night 4, a pack of runners breaks in halfway through each night.
- **Blackout** on nights 8 and 9: the streetlights are dead and the light is dimmer.
- Streets are kept clear, every building has a door on each side, and you slide round corners.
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
- **Scenes:** an animated background in the well changes every level: starfield, rainstorm,
  bubbles, aurora, snowfall, digital rain.
- Scoring: 100–800 × level for lines, **T-spins**, **back-to-back** ×1.5, combos.
- SAVE GAME stores the whole board, the mode and its timer.

---

## Volume 2: ARCADE

### Gloombound · dark monster-taming RPG

<img src="screenshots/gloom_intro.png" width="240"> <img src="screenshots/gloom_choice.png" width="240"> <img src="screenshots/gloom_village.png" width="240">
<br><img src="screenshots/gloom_woods.png" width="240"> <img src="screenshots/gloom_battle.png" width="240"> <img src="screenshots/move_list.png" width="240">

The **Hollow King** has woken, and his shadow is turning the beasts of the vale into
**Hollowed** monsters: violet aura, red eyes. **Wren**, a warden's child, carries a soul lantern
that can burn the dark out of a weakened beast and bind it as a companion.

| Control | Action |
|---|---|
| D-pad | walk |
| A | talk · use a shrine |
| B | your beasts and the bestiary |
| in battle | D-pad + A to choose, B to go back |
| story scenes | A next line, B skip |

- **Places:** Ashfall village, the Whispering Woods (a fork), the Sunken Marsh or the Bone Crag,
  the Ruined Chapel, and the Hollow itself. Dark grass, reeds, bone fields and crystals hide
  wild Hollowed beasts.
- **Battles:** FIGHT (up to three moves per beast; level 7 unlocks the third), **TAME** (uses a
  lantern; the weaker the beast, the better the odds; you can bind up to four), TONIC (+40 HP), SWAP, RUN.
  Elements: **EMBER beats ROOT beats MIRE beats EMBER**, and DUSK hurts DUSK.
- **Monsters:** 21 in all. **18 can be tamed** (the bestiary counts them); three are bosses that
  can't be: the **Bog Mother** in the marsh, the **Bone Tyrant** on the crag, and the Hollow King.
  Beating a route boss leaves 3 lanterns and 2 tonics.
- **Choose your own adventure:**
  - your first beast: **Cindrake** (ember), **Mirefang** (mire) or **Bramblehart** (root);
  - **Morwen** the marsh witch blesses your lanterns (more lanterns, easier taming) or your beast (+2 levels);
  - **Grisk** the crag hermit gives the **Ember Sigil** (all your beasts hit harder) or five tonics;
  - after beating the rival **Vesper** at the chapel: let her go (she gives you 4 lanterns and holds
    back the King's shadows, so he fights weaker) or take her lantern (+1 level to every beast);
  - at the end: **tame** the Hollow King or **destroy** him. Four endings.
- **Shrines** heal your beasts, **save the game** and mark where you wake if your whole party falls.
- Saving also works from the menu, except during a battle or a scene.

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

- **Weapon pods:** **M** machine gun, **S** spread shot, **L** piercing laser. Grab the gun you
  already hold to **power it up** (the powered machine gun fires a second barrel).
- **Three hearts per life:** a hit costs a heart and your power-up.
- **Story:** Col. **Stone** briefs you before every stage, and General **Krag** taunts you.
- Destroy the fortress core to clear a stage. Saves record the stage.

### Dash Rush · high-speed runner

<img src="screenshots/dash.png" width="240"> <img src="screenshots/dash_tech.png" width="240">

| Control | Action |
|---|---|
| Left / Right | run |
| A (hold) | jump |
| Down while running | roll attack |
| Down standing, then A | rev a spin dash · release Down to launch |

- **Zones:** Green Hills, Sunset Canyon, Neon Tech, Ice Cap, each with its own terrain and enemies.
- **Item boxes show their prize:** 10 sparks, **S** shield, **F** speed shoes, **I** invincibility,
  1-up. 100 sparks = extra life. Chaining smashes in the air doubles the points.
- Getting hit scatters your sparks; with no sparks a hit costs a life.
- **The screen only scrolls forward.** Rolling spike balls (Sunset Canyon) can only be stomped from above.
- Every 3rd stage ends with a **boss** that attacks in telegraphed patterns: bomb runs, and dive
  slams marked with an **X** that send shockwaves along the ground (jump them). After each attack it
  rests with its core glowing: bounce on it then. Five hits; it speeds up with two left.

### Fist Clash · 1-on-1 fighter

<img src="screenshots/fist.png" width="240"> <img src="screenshots/fist_select.png" width="240">

| Control | Action |
|---|---|
| Left / Right | walk · hold away to block |
| Up / Down | jump / crouch |
| A / B | punch / kick (Down + A low punch, Down + B sweep, in the air: jump attacks) |
| Forward + A | ki blast |
| Back + A | rising strike (anti-air, invincible start) |
| Forward + B | **super** (full meter; hits fill it) |
| tap A while hits land | **combo**: jab, jab, kick, ki blast · B in the chain for a sweep finisher |

- **Fighters:** Kai, Raza, Tora, Lin, Bruno, Kage. Best of 3 rounds; beat 5 rivals.
- **Stages:** Rooftop, Dojo, Temple, Harbor. The first fight is on a random stage, and the stage
  changes with every new rival.
- Saving works between fights, not during one.

---

## Volume 3: RPG

### Pip's Quest · platformer

<img src="screenshots/pip.png" width="240"> <img src="screenshots/pip_cave.png" width="240">

| Control | Action |
|---|---|
| Left / Right | run · hold B to sprint |
| A / Up | jump (hold for higher) · **press again in the air to double jump** |
| Down in the air | **ground pound** (crushes even spiky shells, opens gem blocks below) |

- **Worlds:** Grassland, Desert, Cave, Snowfield, Castle, with moving platforms and springs.
- **Springs** launch you high (to the coin ledges above them) whether or not you hold jump.
- **No going back:** the screen only scrolls forward, and its left edge is a wall.
- **Losing a life restarts the level** from its beginning, with the coins and score you had when
  you entered it. At GAME OVER, A retries the same level with 3 fresh lives.
- Stomp beetles, hoppers and swooping bats; never stomp the spiky ones (ground-pound them).
- Head-bump **gem blocks** for a **heart** (up to 3) or a **STAR**: a few seconds of
  invincibility, where enemies burst on touch.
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

- **Six mazes** rotate as the levels go up (Classic, Candy, Garden, Embers, Deep Sea, Static),
  each with its own colours and an animated background that pulses while the bugs are blue.
- Eat every pellet; a big core turns the bugs blue (200–1600 points each). Tunnels wrap around.
- Bugs: **Brute** hunts you, **Sneak** cuts you off, **Flank** pincers, **Shy** keeps away.
- Extra life at 10 000 points.
