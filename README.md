# Retro-Bit · Cytron-Retro (BIT-OS 8)

**Cytron-Retro** is a retro game console for the **micro:bit V2** in the **ARCADE:BIT** shield,
built in **MakeCode Arcade**. It comes as **four cartridges**, each a home screen and its games:
12 original games in total, from a raycast FPS to **Hallowed Bound**, a dark-fantasy RPG big
enough to fill **a cartridge of its own**. Every game has the same title screen, in-game menu,
move list and **three save slots**, and four of them tell full stories with portrait dialogue
(Dead Night, Night Hunter, Crystal Saga, Hallowed Bound).

<p>
<img src="docs/screenshots/boot.png" width="320" alt="Cytron-Retro boot screen">
<img src="docs/screenshots/home_volume1.png" width="320" alt="Home screen, volume 1">
</p>

## Get the code

**To play**, open a cartridge file, click **Copy raw file** (or **Raw**), and paste it into MakeCode Arcade (see the [Quick start](#quick-start)). Each one is a complete program.

| Cartridge (ready to paste) | Games on it | Each game's source |
|---|---|---|
| [`bit_os_volume1.ts`](bit_os_volume1.ts): ACTION | Hellbit, Dead Night, Nitro Run, Block Drop | [`01_hellbit.ts`](src/01_hellbit.ts), [`03_zombie.ts`](src/03_zombie.ts), [`02_racer.ts`](src/02_racer.ts), [`05_blocks.ts`](src/05_blocks.ts) |
| [`bit_os_volume2.ts`](bit_os_volume2.ts): ARCADE | Iron Storm, Dash Rush, Fist Clash | [`09_iron.ts`](src/09_iron.ts), [`12_dash.ts`](src/12_dash.ts), [`08_fist.ts`](src/08_fist.ts) |
| [`bit_os_volume3.ts`](bit_os_volume3.ts): RPG | Pip's Quest, Night Hunter, Crystal Saga, Maze Munch | [`06_pip.ts`](src/06_pip.ts), [`10_night.ts`](src/10_night.ts), [`11_saga.ts`](src/11_saga.ts), [`04_maze.ts`](src/04_maze.ts) |
| [`bit_os_volume4.ts`](bit_os_volume4.ts): HALLOWED BOUND | Hallowed Bound | [`07_gloom.ts`](src/07_gloom.ts), built from [`parts/hb_logic.ts`](parts/hb_logic.ts), [`hb_head.ts`](parts/hb_head.ts) and [`hb_legacy_art.ts`](parts/hb_legacy_art.ts) |

**To change a game**, edit its file in [`src/`](src/). For Hallowed Bound, edit [`parts/`](parts/) instead, because `src/07_gloom.ts` is generated from it. Then rebuild the cartridges with `python3 tools/build_volumes.py` (see [docs/BUILDING.md](docs/BUILDING.md)). The home screen, title screen, menus and save slots shared by every cartridge are in [`src/00_os.ts`](src/00_os.ts).

## Quick start

1. Open <https://arcade.makecode.com> and create a new project.
2. Switch to the **JavaScript** tab and delete what is there.
3. Paste the whole of one cartridge file:
   [`bit_os_volume1.ts`](bit_os_volume1.ts), [`bit_os_volume2.ts`](bit_os_volume2.ts),
   [`bit_os_volume3.ts`](bit_os_volume3.ts) or [`bit_os_volume4.ts`](bit_os_volume4.ts) (Hallowed Bound).
4. Click **Download**, choose the micro:bit V2 arcade hardware (**N3**), and copy the `.hex` to the board.

**New to this?** Follow the step-by-step guide, from GitHub to MakeCode to a `.hex`
copied onto the micro:bit from a laptop or PC: **[docs/FLASHING.md](docs/FLASHING.md)**.

The micro:bit holds one program at a time, so load one cartridge at a time. High scores and
saved games stay in the micro:bit's flash until you flash a different program.

## The cartridges

| Volume 1: ACTION | Volume 2: ARCADE | Volume 3: RPG | Volume 4: HALLOWED BOUND |
|---|---|---|---|
| **Hellbit**: raycast FPS, 4 levels | **Iron Storm**: run-and-gun | **Pip's Quest**: platformer, 5 worlds | **Hallowed Bound**: dark-fantasy beast-binding RPG |
| **Dead Night**: survival horror, 10-night story | **Dash Rush**: high-speed runner, 4 zones | **Night Hunter**: gothic action, 7-stage story | *standalone cartridge: the whole cartridge is this one game* |
| **Nitro Run**: pseudo-3D racer, 4 tracks | **Fist Clash**: 1-on-1 fighter | **Crystal Saga**: story RPG across 4 islands | |
| **Block Drop**: falling blocks, 4 modes | | **Maze Munch**: maze chase | |
| <img src="docs/screenshots/home_volume1.png" width="220"> | <img src="docs/screenshots/home_volume2.png" width="220"> | <img src="docs/screenshots/home_volume3.png" width="220"> | <img src="docs/screenshots/home_volume4.png" width="220"> |

### Volume 4: Hallowed Bound, a standalone cartridge

The Lantern Flame is guttering, the Hollow King drinks what is left, and beasts go Hollow.
**Wren**, the last warden's child, fights beside the beasts her soul lantern binds. The game
has **16 areas**, **80 species** (65 can be bound), shrines for resting, levelling and travel,
12 weapons, 10 charms, 8 spells, 4 shops, more than a dozen bosses and **three endings**. It was Gloombound, half of
Volume 2. It now has a cartridge of its own: flash `bit_os_volume4.ts`, and the home screen
shows Hallowed Bound alone.

<p>
<img src="docs/screenshots/hb_title.png" width="200">
<img src="docs/screenshots/hb_ashfall.png" width="200">
<img src="docs/screenshots/hb_battle_pale_lich.png" width="200">
<img src="docs/screenshots/hb_frostfell.png" width="200">
<br>
<img src="docs/screenshots/hb_battle_rime_wyrm.png" width="200">
<img src="docs/screenshots/hb_cathedral.png" width="200">
<img src="docs/screenshots/hb_shrine.png" width="200">
<img src="docs/screenshots/hb_battle_drowned_saint.png" width="200">
</p>

Full guide: **[docs/GAMES.md#volume-4-hallowed-bound](docs/GAMES.md#volume-4-hallowed-bound)**.

### The rest of the console

<p>
<img src="docs/screenshots/hellbit.png" width="200">
<img src="docs/screenshots/zombie.png" width="200">
<img src="docs/screenshots/racer.png" width="200">
<img src="docs/screenshots/blocks.png" width="200">
<br>
<img src="docs/screenshots/iron.png" width="200">
<img src="docs/screenshots/dash.png" width="200">
<img src="docs/screenshots/fist.png" width="200">
<img src="docs/screenshots/fist_select.png" width="200">
<br>
<img src="docs/screenshots/pip.png" width="200">
<img src="docs/screenshots/night.png" width="200">
<img src="docs/screenshots/saga.png" width="200">
<img src="docs/screenshots/maze.png" width="200">
</p>

<p>
<img src="docs/screenshots/zombie_story.png" width="200">
<img src="docs/screenshots/night_story.png" width="200">
<img src="docs/screenshots/saga_story.png" width="200">
<img src="docs/screenshots/saga_battle.png" width="200">
<br>
<img src="docs/screenshots/hb_intro.png" width="200">
<img src="docs/screenshots/hb_battle_bone_tyrant.png" width="200">
<img src="docs/screenshots/hb_crypt.png" width="200">
<img src="docs/screenshots/hellbit_inferno.png" width="200">
</p>

Every game, with its full move list, options and tips: **[docs/GAMES.md](docs/GAMES.md)**.

## Two-player: Hallowed Bladework

A separate two-cartridge fighting game, **Hallowed Bladework**, links two consoles over the
micro:bit radio. It lives in its own repository:
[Zulhakimi75/ARCADE-BIT-Multiplayer](https://github.com/Zulhakimi75/ARCADE-BIT-Multiplayer).

## Using the console

| Where | Control | Action |
|---|---|---|
| Boot | (wait 2 s) | Cytron logo, then the home screen |
| Home screen | Left / Right, A | choose a game, open it |
| Home screen, top right | | battery bar and percentage (see [HARDWARE.md](docs/HARDWARE.md#battery-gauge)) |
| Home screen | B | battery type: AA alkaline / AA rechargeable |
| Story scenes | A / B | next line / skip the scene |
| Game title screen | Up / Down, A | **NEW GAME**, **CONTINUE** (saved game), **MOVE LIST**, **BIT-OS HOME** |
| Game title screen | Left / Right on NEW GAME or CONTINUE | choose **save slot 1, 2 or 3** (a new game on a used slot asks first) |
| In any game | **MENU** (or hold **A + B**) | game menu: **RESUME**, **MOVE LIST**, **SAVE GAME**, game options, **SOUND**, **EXIT TO BIT-OS** |
| Exit | A / B | confirm / cancel ("unsaved progress will be lost") |

The game stops completely while its menu is open (enemies can't hurt you). Hellbit and Dead
Night use hold-B for weapon swaps, so in those two only MENU opens the menu.

<p>
<img src="docs/screenshots/title.png" width="240" alt="Game title screen">
<img src="docs/screenshots/game_menu.png" width="240" alt="In-game menu">
<img src="docs/screenshots/move_list.png" width="240" alt="Move list">
<img src="docs/screenshots/menu_exit.png" width="240" alt="Exit confirmation">
</p>

## Hardware

- **BBC micro:bit V2** (nRF52833, 64 MHz Cortex-M4F, 512 KB flash, 128 KB RAM)
- **Cytron ARCADE:BIT** console: 160 × 120 colour LCD, D-pad, A, B and MENU buttons,
  speaker with mute switch, 4 × AA batteries
- MakeCode Arcade hardware target **N3**

Board details, measured flash budget and battery-gauge wiring: **[docs/HARDWARE.md](docs/HARDWARE.md)**.

## Repository layout

```
bit_os_volume1.ts      cartridge 1, ready to paste: ACTION  (OS + 4 games)
bit_os_volume2.ts      cartridge 2, ready to paste: ARCADE  (OS + 3 games)
bit_os_volume3.ts      cartridge 3, ready to paste: RPG     (OS + 4 games)
bit_os_volume4.ts      cartridge 4, ready to paste: HALLOWED BOUND (OS + 1 game, standalone)
src/                   the same code as separate modules
  00_os.ts             Cytron-Retro OS: boot, home, title screen, game menu, 3 save slots,
                       battery gauge, story dialogue box
  01_hellbit.ts ...    one file per game (12 games); 07_gloom.ts is Hallowed Bound,
                       assembled by tools/build_hb.py from parts/ and art/
parts/
  hb_head.ts, hb_legacy_art.ts, hb_logic.ts   Hallowed Bound's header, original art, game logic
tools/
  build_volumes.py     rebuilds the four cartridge files from src/
  build_hb.py          assembles src/07_gloom.ts (Hallowed Bound) and works out each boss's footprint
  pack_maps.py         packs the Hellbit and Crystal Saga maps (tools/maps/*.txt) into the games
  convert_tables.py    turns number tables into flash hex buffers (size optimisation)
  art.py               small pixel-art kit used by the art/ scripts
art/                   scripts that draw the story portraits, monsters and tiles
                       and print them as MakeCode img literals
  gloom_*.py           Hallowed Bound's base: maps, species and moves, starter sprites
  hb_art.py            Hallowed Bound: new original tiles, beasts, people, area palettes
  hb_maps.py           the 16 areas, links, people, chests and lore (checks every map)
  hb_data.py           species, moves, weapons, charms, spells, shops, wild tables
  hb_assets.py         converts the licensed third-party packs (not MIT: see Licence)
  undead_convert.py    converts the undead / golem / skeleton packs
  bundle/bundle.ts     creatures converted from a third-party asset bundle (not MIT)
docs/
  GAMES.md             every game: rules, move list, options, saving
  HARDWARE.md          ARCADE:BIT, flash and RAM budget, battery gauge
  ARCHITECTURE.md      how the OS works inside, and its API for games
  BUILDING.md          editing, rebuilding, making your own cartridge
  FLASHING.md          step by step: cartridge file → .hex → micro:bit, from a laptop or PC
  screenshots/         captured from the MakeCode Arcade simulator
CHANGELOG.md           version history
```

## Editing the games

Change a module in `src/`, then run

```
python3 tools/build_volumes.py
```

and paste the regenerated cartridge file into MakeCode Arcade. See **[docs/BUILDING.md](docs/BUILDING.md)**.

## Licence

MIT. See [LICENSE](LICENSE). The code, story, maps and most of the art are original. The
exceptions are all in **Hallowed Bound**, and are **not** covered by this repository's MIT licence:

| Sprites | Source | Where in the repo |
|---|---|---|
| Bog Mother, Bone Tyrant, Goblin King, Dungeon Lord, Grave Goblin, Bonewalker, Bog Slime and their evolutions | *Roguelike Dungeon* asset bundle | `art/bundle/bundle.ts` |
| Pale Lich, Banshee, Twin Ghoul, Gargoyle, Gravewalker, Gravecaller, Bone Guard, Colossus / Ember Golem, Crawler | *Undead Monsters*, *Golems (free version)* and *skeleton* asset packs | converted by `art/undead_convert.py`, built into `src/07_gloom.ts` |
| Starter lines (phoenix, dragon, wolf) | reference images supplied by the project owner | converted by `art/gloom_refs.py`, built into `src/07_gloom.ts` |
| Bone drake, hellhound, lich sorcerer, mimic, horned demon | SceneForge *SF008 Dark Fantasy Monsters* (free sample) | converted by `art/hb_assets.py` → `art/hb_assets.ts` |
| Loot and item icons, Night Market tiles, battle effects | **Art: NightCat Works** (*Free Dark Fantasy Loot Icons*, *Night Market Street*, *Free Dark Fantasy FX*); Reforged Studios *Free 10 Fantasy Item Icons* | converted by `art/hb_assets.py` |
| Nine mushroom monsters | *Fungal Horde* (free version) | converted by `art/hb_assets.py` |
| Wisp, demon book, bomb, dark elf, death rabbit, wendigo, puppet, cockatrice, catoblepas, eldritch demon | Pixel Material Studio *FR19* (free sample) | converted by `art/hb_assets.py` |

The raw packs are not in this repository: their licences forbid redistributing the original
files. Some of the older packs came without a licence file. Check each one's terms with its author before
any commercial release, or replace those sprites. The source packs themselves are not in this
repository. The games borrow genres and mechanics from classic games, which copyright does
not protect. MakeCode Arcade itself is MIT-licensed; keep its licence notice with any
binaries you distribute.
