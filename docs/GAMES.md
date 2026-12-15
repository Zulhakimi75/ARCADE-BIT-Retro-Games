# The games

Twelve games on four cartridges. **Hallowed Bound** fills a whole cartridge on its own (Volume 4).
Every game has:

- a **title screen**: NEW GAME, CONTINUE (shown with the save's label, for example "LEVEL 2"), MOVE LIST, BIT-OS HOME;
- an **in-game menu** on **MENU** (or by holding **A + B** in games that don't use hold-B):
  RESUME, MOVE LIST, SAVE GAME, the game's own options, SOUND ON/OFF, EXIT TO BIT-OS;
- **three save slots** (Left / Right on NEW GAME or CONTINUE picks the slot; starting a new game
  on a used slot asks before overwriting) and one **high score**, all kept in flash.

The game is frozen while the menu is open. Saving is refused, with a "CAN'T SAVE HERE" message,
in a few in-between states (a fight in progress, a battle, a select screen). Several games also
**autosave** at checkpoints, noted below.

Story scenes (Dead Night, Night Hunter, Crystal Saga, Hallowed Bound) freeze the game under a dialogue box with
the speaker's portrait: **A** shows the rest of the line or moves on, **B** skips the scene.

Contents: [Volume 1: ACTION](#volume-1-action) · [Volume 2: ARCADE](#volume-2-arcade) · [Volume 3: RPG](#volume-3-rpg) · [Volume 4: HALLOWED BOUND](#volume-4-hallowed-bound)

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

---

## Volume 4: HALLOWED BOUND

**A standalone cartridge.** Volume 4 holds one game: the BIT-OS home screen shows Hallowed Bound
alone, and the game has the whole cartridge's flash to itself. It was Gloombound, half of
Volume 2, until v8.

<img src="screenshots/home_volume4.png" width="240"> <img src="screenshots/hb_title.png" width="240"> <img src="screenshots/hb_intro.png" width="240">

### Hallowed Bound · dark-fantasy beast-binding RPG

<img src="screenshots/hb_ashfall.png" width="240"> <img src="screenshots/hb_battle_pale_lich.png" width="240"> <img src="screenshots/hb_frostfell.png" width="240">
<br><img src="screenshots/hb_battle_rime_wyrm.png" width="240"> <img src="screenshots/hb_cathedral.png" width="240"> <img src="screenshots/hb_battle_colossus.png" width="240">

The **Lantern Flame** that kept the Vale of Hallow alive is guttering. The **Hollow King** drinks
what is left of it, and where its light fails, beasts go **Hollow** (violet aura, red eyes).
**Wren**, the last warden's child, carries her mother's soul lantern. It burns the dark out of a
beaten beast and binds it to her: *hallowed*. The tone is dark fantasy in the spirit of Dark Souls,
with moderate difficulty.

| Control | Action |
|---|---|
| D-pad | walk |
| A | talk, open chests, read stones, use shrines (from beside them too) |
| B | field menu: beasts, Wren, equipment, the bag, the bestiary |
| in battle | D-pad + A to choose, B to go back |
| story scenes | A next line, B skip · MENU opens the game menu |

**Finding your way.** The banner at the top of each area shows its name and the current
objective. A faint **wind** blows toward the next objective. The route is found by a search over
the area links, so it always points the right way, however far away the goal is.

**Story.** Beat the rival **Vesper** at the Ruined Chapel, then claim the four **Lord Embers**:

1. the Pale Lich, in the Sunken Crypt;
2. the Colossus, in the Crystal Deeps;
3. the Drowned Saint, in the Drowned Cathedral;
4. the Rime Wyrm, in Frostfell.

Together they open the way to the Hollow and the Throne of Ash. **Three endings.**

**Areas (16).** Ashfall (the hub), the Whispering Woods, the Sunken Marsh, the Bone Crag, the
Ruined Chapel, the Sunken Crypt, the Crystal Deeps, the Blighted Bastion, Frostfell, the
Drowned Cathedral, the Ashen Forge, the Gloamwood, the Catacombs, the Night Market, the Hollow
and the Throne of Ash. Every area has its own palette, wild beasts and lore stone. Dark places
are lit only by Wren's lantern.

![All areas](screenshots/hb_areas.png)

**Shrines.** At a shrine, **Rest** heals everyone, saves, and sets where you wake if you fall.
**Grow Stronger** spends embers on Wren's stats. **Travel** jumps to any shrine you have lit.

| Stat | Effect |
|---|---|
| VIGOR | +10 health |
| WILL | +4 MP |
| MIGHT | harder blade strikes |
| SKILL | skills; more focus at 6 and 12 |
| ARCANA | stronger spells |

**Battles.** Wren fights beside your lead beast. Each round: Wren acts, then the beast uses one
of its moves, then the foe.

| Wren | What it does |
|---|---|
| **FIGHT** | strike with her weapon; builds 1 **focus** |
| **SKILL** (focus) | **GUARD** halves damage taken · **CLEAVE** cuts through shadow · **RALLY** the beast hits ×1.5 · **WHIRL** a storm of blows |
| **MAGIC** (MP) | up to eight spells: **LIGHT** breaks a shadow · **MEND** heals Wren and the beast · **SEAL** stops a dark burst · **FLAME** may burn · **FROST** saps strength · **DRAIN** steals life · **WARD** the party takes less for 3 rounds · **SUNBURST** burns all shadow away |
| **ITEM** | tonic, ether, revive, smoke, firebomb, soul gem, homeward bone, emberstone, hearth bread |
| **SWAP** | send in another beast |
| **RUN** | flee a wild battle |

- **Shadows.** Hollowed foes wear shadows that halve your hits; bosses wear more than one.
  They also gather darkness, which you GUARD against or SEAL.
- **Binding.** A beaten wild beast may **linger** (30%, more with a bell, binding ash
  or a soul gem): bind it, or let it rest.
- **Beasts** evolve. There are **80 species**, and **65** of them can be bound. Elements:
  EMBER, MIRE, WILD and DUSK.
- **Starters:** Cinderling (a soot-black chick guarding one last spark), Frost (a pale whelp that
  leaks cold mist) and Barrow (a gaunt tomb pup), each with two evolutions.

![Bosses](screenshots/hb_bosses.png)

**Bosses.** The four Lord Embers and the Hollow King, plus optional bosses: the Goblin King, the
Bog Mother, the Bone Tyrant, the Ashen Knight (who guards Frostfell), the Forge Titan, the Moonlit
Beast, the Dungeon Lord and Sir Calder. Bosses stand in the world at their full size, and Wren
can't walk over them.

**Gear and shops.**

- **12 weapons**, from the Broken Blade to the Kingslayer. Each has its own effect: crits, bind,
  burn, sap, cut shadow, drain, shatter. **Grisk** upgrades weapons with emberstones.
- **10 charms**, two worn at a time: bind chance, health, MP, embers won, damage taken, beast
  damage, starting focus, spell power, shop prices, light.
- **4 shops:** Tallow in Ashfall, the Crow's Hoard, Grisk's Forge and the Coin-Eater in the Night Market.
- **The Hearth** keeps beasts you aren't carrying.

<img src="screenshots/hb_pack.png" width="240"> <img src="screenshots/hb_wren.png" width="240"> <img src="screenshots/hb_equipment.png" width="240">
<br><img src="screenshots/hb_shrine.png" width="240"> <img src="screenshots/hb_level.png" width="240"> <img src="screenshots/hb_travel.png" width="240">
<br><img src="screenshots/hb_bag.png" width="240"> <img src="screenshots/hb_shop.png" width="240"> <img src="screenshots/hb_smith.png" width="240">

**Saving.** Resting at a shrine saves. Saving also works from the menu, except during a battle, a
shop or a scene. Each of the three save slots holds a separate run.

