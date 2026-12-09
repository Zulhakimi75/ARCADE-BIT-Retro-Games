# Changelog

## v4.0 · Cytron-Retro (current)

**Console**
- Renamed **Cytron-Retro** (BIT-OS 4). New boot screen with the Cytron logo and "CYTRON-RETRO".
- **Three cartridges of four games**: Volume 1 ACTION, Volume 2 ARCADE, Volume 3 RPG, each
  checked with a real micro:bit V2 (N3) build (20.7, 21.9 and 27.1 KB free).
- New home carousel with game cards, the cartridge name, and a **battery bar and percentage**
  in the top-right corner (analog pin P1, shows "--%" until wired; see docs/HARDWARE.md).
- Every game has the same **title screen** (NEW GAME, CONTINUE, MOVE LIST, BIT-OS HOME) and
  **game menu** (RESUME, MOVE LIST, SAVE GAME, options, SOUND, EXIT) over a dimmed, frozen frame.
- **Save game** in all 12 games, with labels and checkpoint autosaves.
- **Move list** for every game. Exit confirmation fits its box.

**Games**
- **Hellbit:** 4 levels (clear all demons to advance), A fire, tap B reload, hold B weapon wheel
  that freezes the game, 4 weapons, brutes and barons, minimap option.
- **Dead Night:** 6 zombie types, infection, flashlight battery, supply crates, 10 nights and a helicopter finale.
- **Iron Storm:** sprite soldiers, parallax jungle, water pits, stage themes, laser weapon.
- **Block Drop:** T-spins, back-to-back, themed frames, board save.
- **City Heist:** cars steer with the 4 arrows (DIRECT steering, TANK as an option), drift physics,
  Vice City-style HUD and radar, visible weapons, day/night, safehouse cassette save, smoother frame rate.
- **Nitro Run:** 4 tracks, 4 cars, select screen, nitro, lane radar and warning chevrons for cars ahead.
- **Dash Rush:** 4 zones, item boxes, spin dash, bosses every 3rd stage.
- **Fist Clash:** 6 fighters, character and stage select, outlined art, special moves and a super meter.
- **Pip's Quest:** double jump, 5 worlds, moving platforms, springs, new enemies.
- **Night Hunter:** blood-moon gothic look, Vampire Lord boss, holy water and cross.
- **Crystal Saga:** 4 islands with sailing, day and night, 34 monsters, status effects, 12 spells, gear tiers.
- **Maze Munch:** 3 mazes.

## v3 · BIT-OS volumes 1 and 2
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
