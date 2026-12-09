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

A cartridge must fit in the micro:bit V2's **344 KB program area** (see [HARDWARE.md](HARDWARE.md)).
MakeCode's engine plus the OS take about 150 KB, which leaves about **193 KB for games**. Each
game adds roughly this much (measured with real N3 builds, version 4):

| Game | Size | | Game | Size |
|---|---|---|---|---|
| Hellbit | 68 KB | | Fist Clash | 41 KB |
| Crystal Saga | 63 KB | | Iron Storm | 39 KB |
| City Heist | 61 KB | | Pip's Quest | 34 KB |
| Dead Night | 50 KB | | Nitro Run | 28 KB |
| Night Hunter | 47 KB | | Maze Munch | 23 KB |
| Dash Rush | 42 KB | | Block Drop | 17 KB |

Games share some engine code, so a cartridge is a little smaller than the sum of its games.
Current free space: volume 1 **20.7 KB**, volume 2 **21.9 KB**, volume 3 **27.1 KB**.
If MakeCode says **"program too big by N bytes"**, move a game to another cartridge or remove one.

## Size tools

- `tools/convert_tables.py file.ts ...` rewrites namespace-level numeric tables
  (`const T = [1, 2, 3, ...]`, at least 5 numbers, never written to) as flash `hex` buffers and
  their reads as `OS.rd(T, i)` / `OS.rdf(T, i)`. The modules in `src/` are already converted;
  run it on new games.

## Testing checklist before committing

- Compiles in MakeCode Arcade with no errors.
- For each changed game, in the simulator:
  - NEW GAME, play for a minute;
  - MENU → SAVE GAME ("GAME SAVED"), MOVE LIST, any options, RESUME;
  - MENU → EXIT TO BIT-OS → A; back on the home screen;
  - open the game again → CONTINUE restores the save.
- Download to the micro:bit and check there is no "program too big" message.
