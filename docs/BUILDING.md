# Building and editing

## Just play

Paste [`bit_os_volume1.ts`](../bit_os_volume1.ts) or [`bit_os_volume2.ts`](../bit_os_volume2.ts)
into a new MakeCode Arcade project (JavaScript tab) and click **Download**. Nothing else is
needed.

## Edit a game

1. Edit its module in `src/` (each game is one file, for example `src/11_saga.ts`).
2. Regenerate the volume files:

   ```
   python3 tools/build_volumes.py
   ```

   This writes `bit_os_volume1.ts` and `bit_os_volume2.ts` in the repository root: each is
   `src/00_os.ts` + six game modules + `src/99_boot.ts`, with a header listing the games.
3. Paste the regenerated file into MakeCode Arcade, try it in the simulator, then download.

The committed volume files are exactly what the script produces: running it on an unchanged
checkout gives byte-identical output.

## Make your own volume

Edit the `VOLUMES` list in `tools/build_volumes.py`: choose any games, in any order (that's
the menu order). The menu turns pages automatically if you add more than six.

### Flash budget

A volume must fit in the micro:bit V2's **344 KB program area** (see
[HARDWARE.md](HARDWARE.md)). BIT-OS plus MakeCode's engine library take **147 KB** of it, which
leaves **196 KB for games**. Each game adds this much on the micro:bit (real N3 builds of BIT-OS
plus that one game):

| Game | Size | | Game | Size |
|---|---|---|---|---|
| Hellbit | 46.2 KB | | Block Drop | 12.5 KB |
| Nitro Run | 16.6 KB | | Fist Clash | 26.5 KB |
| Dead Night | 27.8 KB | | Iron Storm | 29.1 KB |
| Maze Munch | 21.1 KB | | Night Hunter | 34.8 KB |
| Pip's Quest | 22.5 KB | | Crystal Saga | 45.0 KB |
| City Heist | 41.7 KB | | Dash Rush | 25.5 KB |

Games share some engine code, so a volume is a little smaller than the sum of its games:
volume 1 adds up to 176 KB on paper and leaves 26.8 KB free; volume 2 adds up to
173 KB and leaves 29.6 KB free. Keep a volume's total under about 185 KB. If MakeCode says
**"program too big by N bytes"**, move a game to the other volume or remove one.

## Size tools

- `tools/convert_tables.py file.ts ...` rewrites namespace-level numeric tables
  (`const T = [1, 2, 3, ...]`, at least 5 numbers, never written to) as flash `hex` buffers and
  their reads as `OS.rd(T, i)` / `OS.rdf(T, i)`. The modules in `src/` are already converted;
  run it on new games.

## Testing checklist before committing

- Compile in MakeCode Arcade with no errors (JavaScript tab, then switch to Blocks and back if
  you want it to re-check).
- Play each changed game in the simulator for a minute.
- Pause (hold A + B), resume (A), pause again and go home (B).
- Open MENU, move to the red X card and press A: you should land on the BIT-OS home screen.
- Download to the micro:bit and check there is no "program too big" message.
