# Building and editing

## Just play

Paste [`bit_os_volume1.ts`](../bit_os_volume1.ts), [`bit_os_volume2.ts`](../bit_os_volume2.ts) or
[`bit_os_volume3.ts`](../bit_os_volume3.ts) into a new MakeCode Arcade project (JavaScript tab)
and click **Download**. Nothing else is needed.

## Edit a game

1. Edit its module in `src/` (one file per game, for example `src/11_saga.ts`).
2. Regenerate the cartridge files:

   ```
   python3 tools/build_volumes.py        # all three
   python3 tools/build_volumes.py 2      # only volume 2
   ```

   Each output is `src/00_os.ts` + four game modules + `OS.volume("...")` and `OS.boot()`,
   with a header listing the games.
3. Paste the regenerated file into MakeCode Arcade, try it in the simulator, then download.

The committed cartridge files are exactly what the script produces: running it on an unchanged
checkout gives byte-identical output.

## Make your own cartridge

Edit the `VOLUMES` list in `tools/build_volumes.py`: a file name, a title (shown on the boot
screen and home bar, for example `"VOLUME 1: ACTION"`) and the games, in home-screen order.

### Flash budget

A cartridge must fit in the micro:bit V2's **344 KB program area**, minus about **8 KB** the
compiler keeps in reserve (see [HARDWARE.md](HARDWARE.md#flash-budget-three-cartridges)).
MakeCode's engine plus the OS take about 150 KB of it; the games share the rest.
Games in one cartridge share engine code, and the story dialogue box (about 4 KB) is counted
once per cartridge, so a cartridge is not exactly the sum of its games.
**Free space now: volume 1 240 bytes, volume 2 64 bytes, volume 3 64 bytes.** All three
are full: adding to a game means saving space somewhere else first. Rough costs: about
50–80 bytes per line of game logic, half a byte per pixel of `img` art, about 20 bytes per
class field access.
If MakeCode says **"program too big by N bytes"**, that is exactly how much has to go.

## Size tools

- `tools/convert_tables.py file.ts ...` rewrites namespace-level numeric tables
  (`const T = [1, 2, 3, ...]`, at least 5 numbers, never written to) as flash `hex` buffers and
  their reads as `OS.rd(T, i)` / `OS.rdf(T, i)`. The modules in `src/` are already converted;
  run it on new games.
- **Art as `img` literals.** `tools/art.py` is a small pixel-art kit (shapes, auto-shading,
  outlines) that prints sprites as MakeCode `img` literals and saves preview sheets to `/tmp`.
  The scripts in `art/` drew the story portraits, Crystal Saga's monsters, heroes and tiles,
  Night Hunter's and Dead Night's characters, and the newer art for Hellbit, Iron Storm,
  Pip's Quest and Gloombound (the base Hallowed Bound builds on):

  ```
  python3 art/gen_saga.py      # writes art/saga_art.ts
  python3 art/night_art.py     # writes art/night_art.ts
  python3 art/zombie_art.py    # writes art/zombie_art.ts
  python3 art/zombie_mobs.py   # Dead Night zombies and map tiles
  python3 art/hellbit_art.py   # Hellbit demons
  python3 art/iron_art.py      # Iron Storm tiles and portraits
  python3 art/pip_art.py       # Pip's Quest sprites
  python3 art/gloom_art.py     # Gloombound tiles, hero, people, portraits, beasts
  python3 art/gloom_maps.py    # Gloombound's eight maps (RLE), warps, shrines, objectives and the
                               # compass route table; checks every area and goal is reachable
  python3 art/gloom_data.py    # Gloombound's 54 species, evolutions, 30 moves and wild tables
  ```

  **Hallowed Bound** (volume 4) builds on the Gloombound scripts above and adds its own. Its
  module `src/07_gloom.ts` is assembled from parts, so don't edit it directly:

  ```
  python3 art/hb_art.py        # new original tiles, beasts, people, portraits, area palettes
  python3 art/hb_maps.py       # the 16 areas, links, people, chests, lore; checks every map
  python3 art/hb_data.py       # 80 species, 51 moves, weapons, charms, spells, shops, wild tables
  python3 art/hb_assets.py MONSTERS NIGHTCAT_ICONS NIGHTCAT_TILES REFORGED_ICONS NIGHTCAT_FX FUNGAL FR19
                               # converts the licensed packs (not in this repository) -> art/hb_assets.ts
  python3 tools/build_hb.py    # parts/hb_*.ts + art/hb_*.ts -> src/07_gloom.ts, and each boss's
                               # footprint so Wren never walks over a boss
  python3 tools/build_volumes.py 4
  ```

  Edit the game logic in `parts/hb_logic.ts` and the header notes in `parts/hb_head.ts`.

  Three of the older scripts convert third-party or supplied images, so they need those files,
  which are not in this repository:

  ```
  python3 art/bundle/convert.py "/path/Roguelike Dungeon - Asset Bundle"   # art/bundle/bundle.ts
  python3 art/undead_convert.py UNDEAD_DIR GOLEM_DIR SKELETON_DIR           # art/undead.ts
  python3 art/gloom_refs.py PHOENIX.png WOLF.png DRAGON.png                 # art/gloom_refs.ts
  ```

  `art/bundle/bundle.ts` holds the creatures converted from the Roguelike Dungeon asset bundle
  (see the licence note in the README). The generated `art/*.ts` files are committed, and
  `tools/build_hb.py` assembles them into `src/07_gloom.ts`.

  Paste the output into the game module. Crystal Saga's game module uses the first 14 of the
  generated map tiles (the last two belonged to a removed island).

## Testing checklist before committing

- Compiles in MakeCode Arcade with no errors.
- For each changed game, in the simulator:
  - NEW GAME, play for a minute;
  - MENU → SAVE GAME ("GAME SAVED"), MOVE LIST, any options, RESUME;
  - MENU → EXIT TO BIT-OS → A; back on the home screen;
  - open the game again → CONTINUE restores the save.
- For story games: play the first scene through with A, and skip one with B.
- Download to the micro:bit and check there is no "program too big" message.
