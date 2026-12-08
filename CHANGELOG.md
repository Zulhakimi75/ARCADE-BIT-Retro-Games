# Changelog

## BIT-OS volumes 1 and 2 (current)
- Two 6-game consoles, each checked with a real micro:bit V2 (N3) build:
  volume 1 leaves 26.8 KB of flash free, volume 2 leaves 29.6 KB.
- Games balanced between the volumes by measured size (City Heist in volume 1,
  Block Drop in volume 2).
- Read-only number tables stored as flash `hex` buffers (`tools/convert_tables.py`).
- Hellbit uses the BIT-OS end card and a title overlay instead of `game.splash` / `game.over`,
  about 45% less code.
- Each game is a module that registers itself (`OS.register`); `tools/build_volumes.py` builds
  the volumes from `src/`.

## Six new games
- City Heist (open-world crime), Fist Clash (fighter), Iron Storm (run-and-gun),
  Night Hunter (gothic action), Crystal Saga (active-time-battle RPG), Dash Rush (speed runner).
- Paged home screen (six games per page).
- A single 12-game build was found to be too big for the micro:bit by 186 KB, which led to
  the volumes.

## In-game exit
- The MENU card menu's red X exits to the BIT-OS home screen.
- Hold A + B: pause screen (A resume, B home).
- Fixed: game timers now use `control.millis()`; `game.runtime()` restarts with each scene and
  caused crashes after pausing.
- Fixed: the home screen went black when pressing an arrow (MakeCode compiler issue with
  functions declared inside functions).

## BIT-OS, first release
- Home screen launcher with reset-based game switching (each game gets all the RAM),
  saved high scores.
- Hellbit plus Nitro Run, Dead Night, Maze Munch, Block Drop and Pip's Quest.

## Hellbit v3
- Fixed-point integer raycaster, faster weapons, magazines and reload, 4-arrow movement
  with turn acceleration, crosshair, pixel-accurate enemy hitboxes.

## Hellbit (original)
- Doom-style FPS for MakeCode Arcade on the micro:bit V2.
