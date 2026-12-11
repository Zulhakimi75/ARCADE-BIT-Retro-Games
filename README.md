# Retro-Bit · Cytron-Retro (BIT-OS 7)

**Cytron-Retro** is a retro game console for the **micro:bit V2** in the **ARCADE:BIT** shield,
built in **MakeCode Arcade**. It comes as **three cartridges**, each a home screen and its games:
11 original games in total, from a raycast FPS to a dark monster-taming RPG that fills
half a cartridge on its own. Every game has
the same title screen, in-game menu, move list and **save game** slot, and four of them tell
full stories with portrait dialogue (Dead Night, Night Hunter, Crystal Saga, Gloombound).

<p>
<img src="docs/screenshots/boot.png" width="320" alt="Cytron-Retro boot screen">
<img src="docs/screenshots/home_volume1.png" width="320" alt="Home screen, volume 1">
</p>

## Quick start

1. Open <https://arcade.makecode.com> and create a new project.
2. Switch to the **JavaScript** tab and delete what is there.
3. Paste the whole of one cartridge file:
   [`bit_os_volume1.ts`](bit_os_volume1.ts), [`bit_os_volume2.ts`](bit_os_volume2.ts) or
   [`bit_os_volume3.ts`](bit_os_volume3.ts).
4. Click **Download**, choose the micro:bit V2 arcade hardware (**N3**), and copy the `.hex` to the board.

**New to this?** Follow the step-by-step guide, from GitHub to MakeCode to a `.hex`
copied onto the micro:bit from a laptop or PC: **[docs/FLASHING.md](docs/FLASHING.md)**.

The micro:bit holds one program at a time, so load one cartridge at a time. High scores and
saved games stay in the micro:bit's flash until you flash a different program.

## The cartridges

| Volume 1: ACTION | Volume 2: ARCADE | Volume 3: RPG |
|---|---|---|
| **Hellbit**: raycast FPS, 4 levels | **Gloombound**: dark monster-taming RPG | **Pip's Quest**: platformer, 5 worlds |
| **Dead Night**: survival horror, 10-night story | **Iron Storm**: run-and-gun | **Night Hunter**: gothic action, 7-stage story |
| **Nitro Run**: pseudo-3D racer, 4 tracks | **Fist Clash**: 1-on-1 fighter | **Crystal Saga**: story RPG across 4 islands |
| **Block Drop**: falling blocks, 4 modes | | **Maze Munch**: maze chase |
| <img src="docs/screenshots/home_volume1.png" width="240"> | <img src="docs/screenshots/home_volume2.png" width="240"> | <img src="docs/screenshots/home_volume3.png" width="240"> |

<p>
<img src="docs/screenshots/hellbit.png" width="200">
<img src="docs/screenshots/zombie.png" width="200">
<img src="docs/screenshots/racer.png" width="200">
<img src="docs/screenshots/blocks.png" width="200">
<br>
<img src="docs/screenshots/gloom_battle.png" width="200">
<img src="docs/screenshots/iron.png" width="200">
<img src="docs/screenshots/gloom_lich.png" width="200">
<img src="docs/screenshots/fist.png" width="200">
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
<img src="docs/screenshots/gloom_intro.png" width="200">
<img src="docs/screenshots/gloom_choice.png" width="200">
<img src="docs/screenshots/gloom_crypt.png" width="200">
<img src="docs/screenshots/hellbit_inferno.png" width="200">
</p>

Every game, with its full move list, options and tips: **[docs/GAMES.md](docs/GAMES.md)**.

## Using the console

| Where | Control | Action |
|---|---|---|
| Boot | (wait 2 s) | Cytron logo, then the home screen |
| Home screen | Left / Right, A | choose a game, open it |
| Home screen, top right | | battery bar and percentage (see [HARDWARE.md](docs/HARDWARE.md#battery-gauge)) |
| Home screen | B | battery type: AA alkaline / AA rechargeable |
| Story scenes | A / B | next line / skip the scene |
| Game title screen | Up / Down, A | **NEW GAME**, **CONTINUE** (saved game), **MOVE LIST**, **BIT-OS HOME** |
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
src/                   the same code as separate modules
  00_os.ts             Cytron-Retro OS: boot, home, title screen, game menu, saves,
                       battery gauge, story dialogue box
  01_hellbit.ts ...    one file per game (11 games)
tools/
  build_volumes.py     rebuilds the three cartridge files from src/
  convert_tables.py    turns number tables into flash hex buffers (size optimisation)
  art.py               small pixel-art kit used by the art/ scripts
art/                   scripts that draw the story portraits, monsters and tiles
                       and print them as MakeCode img literals
  gloom_*.py           Gloombound maps, species and moves, and the starter sprites
  undead_convert.py    converts the undead / golem / skeleton packs for Gloombound
  bundle/bundle.ts     Gloombound creatures converted from a third-party asset bundle
                       (not MIT: see Licence)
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
exceptions are all in **Gloombound**, and are **not** covered by this repository's MIT licence:

| Sprites | Source | Where in the repo |
|---|---|---|
| Bog Mother, Bone Tyrant, Goblin King, Dungeon Lord, Grave Goblin, Bonewalker, Bog Slime and their evolutions | *Roguelike Dungeon* asset bundle | `art/bundle/bundle.ts` |
| Pale Lich, Banshee, Twin Ghoul, Gargoyle, Gravewalker, Gravecaller, Bone Guard, Colossus / Ember Golem, Crawler | *Undead Monsters*, *Golems (free version)* and *skeleton* asset packs | converted by `art/undead_convert.py`, built into `src/07_gloom.ts` |
| Emberling, Tideling, Silverpup lines (phoenix, dragon, wolf) | reference images supplied by the project owner | converted by `art/gloom_refs.py`, built into `src/07_gloom.ts` |

None of these packs came with a licence file. Check each one's terms with its author before
any commercial release, or replace those sprites. The source packs themselves are not in this
repository. The games borrow genres and mechanics from classic games, which copyright does
not protect. MakeCode Arcade itself is MIT-licensed; keep its licence notice with any
binaries you distribute.
