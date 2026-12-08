# Retro-Bit

**BIT-OS** is a retro game console for the **micro:bit V2** with an arcade shield, built in
**MakeCode Arcade**. It comes as two downloads, each with a home screen and six games:
12 original games in total, from a raycast FPS to an active-time-battle RPG.

<p>
<img src="docs/screenshots/menu_volume1.png" width="320" alt="BIT-OS home screen, volume 1">
<img src="docs/screenshots/menu_volume2.png" width="320" alt="BIT-OS home screen, volume 2">
</p>

## Quick start

1. Open <https://arcade.makecode.com> and create a new project.
2. Switch to the **JavaScript** tab and delete what is there.
3. Paste the whole of [`bit_os_volume1.ts`](bit_os_volume1.ts) **or** [`bit_os_volume2.ts`](bit_os_volume2.ts).
4. Click **Download**, choose your micro:bit V2 arcade hardware, and copy the file to the board.

Each volume is a complete program. Load one at a time: the micro:bit holds one program.

## The games

| Volume 1 | | Volume 2 | |
|---|---|---|---|
| **Hellbit**: Doom-style FPS | <img src="docs/screenshots/hellbit.png" width="200"> | **Block Drop**: falling-block puzzle | <img src="docs/screenshots/blocks.png" width="200"> |
| **Nitro Run**: pseudo-3D racer | <img src="docs/screenshots/racer.png" width="200"> | **Fist Clash**: 1-on-1 fighter | <img src="docs/screenshots/fist.png" width="200"> |
| **Dead Night**: zombie survival | <img src="docs/screenshots/zombie.png" width="200"> | **Iron Storm**: run-and-gun | <img src="docs/screenshots/iron.png" width="200"> |
| **Maze Munch**: maze chase | <img src="docs/screenshots/maze.png" width="200"> | **Night Hunter**: gothic whip action | <img src="docs/screenshots/night.png" width="200"> |
| **Pip's Quest**: platformer | <img src="docs/screenshots/pip.png" width="200"> | **Crystal Saga**: turn-based RPG | <img src="docs/screenshots/saga_battle.png" width="200"> |
| **City Heist**: open-world crime | <img src="docs/screenshots/heist.png" width="200"> | **Dash Rush**: high-speed runner | <img src="docs/screenshots/dash.png" width="200"> |

Every game, with its controls and tips, is described in **[docs/GAMES.md](docs/GAMES.md)**.

## Controls on the console

| Where | Control | Action |
|---|---|---|
| Home screen | D-pad | choose a game |
| Home screen | A | play |
| In any game | hold **A + B** for about half a second | pause: **A** resume, **B** back to the home screen |
| In any game | **MENU** | Arcade's menu (volume, sleep...); its red **X** exits to BIT-OS |
| Game over | A / B | play again / back to the home screen |

High scores are saved in the micro:bit's flash, one per game, and survive power-off.

<p>
<img src="docs/screenshots/pause.png" width="240" alt="Pause screen">
<img src="docs/screenshots/menu_exit.png" width="240" alt="MENU card menu with Exit to BIT-OS">
</p>

## Hardware

- **BBC micro:bit V2** (nRF52833, 64 MHz Cortex-M4F, 512 KB flash, 128 KB RAM)
- A **MakeCode Arcade shield for the micro:bit** with a 160 × 120 colour screen,
  D-pad, A and B buttons (MENU optional). Hellbit's original header names it **ARCADE:BIT**.
- Built for MakeCode Arcade's **N3** hardware target (the nRF52833 board).

Details, the measured flash layout and why there are two volumes: **[docs/HARDWARE.md](docs/HARDWARE.md)**.

## Repository layout

```
bit_os_volume1.ts      ready to paste: home screen + 6 games
bit_os_volume2.ts      ready to paste: home screen + 6 games
src/                   the same code as separate modules
  00_os.ts             BIT-OS: launcher, game registry, pause, high scores, shared helpers
  01_hellbit.ts ...    one file per game (12 games)
  99_boot.ts           OS.boot()
tools/
  build_volumes.py     rebuilds the two volume files from src/
  convert_tables.py    turns number tables into flash hex buffers (size optimisation)
docs/
  GAMES.md             every game: rules, controls, tips
  HARDWARE.md          board, shield, flash and RAM budget
  ARCHITECTURE.md      how BIT-OS works inside
  BUILDING.md          editing, rebuilding and making your own volume
  screenshots/         captured from the MakeCode Arcade simulator
CHANGELOG.md           how the project evolved
```

## Editing the games

Change a module in `src/`, then run:

```
python3 tools/build_volumes.py
```

and paste the regenerated volume file into MakeCode Arcade. See **[docs/BUILDING.md](docs/BUILDING.md)**.

## Licence

MIT. See [LICENSE](LICENSE). All games, characters and art are original. The genres they
belong to inspired them, but they use no names, characters or assets from other games.
