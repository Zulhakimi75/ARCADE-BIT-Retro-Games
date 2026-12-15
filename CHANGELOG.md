# Changelog

## v8.0 · Hallowed Bound, a cartridge of its own (current)

**Console**
- **Four cartridges.** Gloombound became **Hallowed Bound** and moved to **Volume 4**, a
  **standalone cartridge**: the home screen shows it alone and it has the whole cartridge's flash.
- **Dash Rush is back** on Volume 2 (Iron Storm, Dash Rush, Fist Clash). The console has 12 games.
- **Three save slots per game.** Left / Right on NEW GAME or CONTINUE picks slot 1, 2 or 3. A
  new game on a used slot asks "OVERWRITE?" first. Slot 1 keeps the old save key, so existing
  saves still load.
- The move-list header prints the game's name only when it fits beside "MOVE LIST".
- Hellbit: the RELOADING text no longer overlaps the HUD. Fist Clash: the round-1 text has a
  backing band so it reads over any stage.
- Free flash: volume 1 160 bytes, volume 2 58 000 bytes, volume 3 128 bytes, volume 4 80 bytes.
- The two-console radio fighter **Hallowed Bladework** lives in its own repository,
  [Multiplayer-ArcadeBit](https://github.com/Zulhakimi75/Multiplayer-ArcadeBit).

**Hallowed Bound** (was Gloombound)
- **Dark fantasy** in the spirit of Dark Souls: the Lantern Flame is guttering, the Hollow King
  drinks what is left, and beasts go Hollow. Wren's soul lantern binds the beasts she beats.
- **16 areas** (was 8): Ashfall, the Whispering Woods, the Sunken Marsh, the Bone Crag, the Ruined
  Chapel, the Sunken Crypt, the Crystal Deeps, the Blighted Bastion, Frostfell, the Drowned
  Cathedral, the Ashen Forge, the Gloamwood, the Catacombs, the Night Market, the Hollow and the
  Throne of Ash. Each has its own palette, lore stone and wild beasts. Dark places are lit only by
  Wren's lantern. A faint wind points to the next objective, found by a search over the area links.
- **Story:** beat Vesper, then claim the four Lord Embers (the Pale Lich, the Colossus, the
  Drowned Saint, the Rime Wyrm) to open the Hollow. Optional bosses: the Goblin King, Bog Mother,
  Bone Tyrant, Ashen Knight, Forge Titan, Moonlit Beast, Dungeon Lord and Sir Calder. **Three endings.**
- **Shrines:**
  - rest, which heals and saves;
  - level Wren up with embers (VIGOR, WILL, MIGHT, SKILL, ARCANA);
  - travel between every shrine you have lit.
- **Wren's kit:**
  - 12 weapons with their own effects, upgraded by Grisk with emberstones;
  - 10 charms, two worn at a time;
  - 8 spells (LIGHT, MEND, SEAL, FLAME, FROST, DRAIN, WARD, SUNBURST);
  - 4 skills (GUARD, CLEAVE, RALLY, WHIRL);
  - 9 kinds of item.
- **Binding:** a beaten wild beast may linger (30%, more with a bell, binding ash or a soul
  gem). Bind it, or let it rest.
- **80 species** (65 can be bound), 51 moves. New starters (Cinderling, Frost and Barrow lines),
  plus monsters converted from licensed packs; credits are in the README.
- **Four shops** (Tallow, the Crow's Hoard, Grisk's Forge, the Coin-Eater) and **the Hearth**, where
  beasts you aren't carrying wait.
- **Fix:** bosses block every tile their picture covers, so Wren never stands on top of a boss
  (`tools/build_hb.py` works out each boss's footprint from its sprite).
- Source: `src/07_gloom.ts` is now assembled by `tools/build_hb.py` from `parts/hb_*.ts` and the
  `art/hb_*.ts` outputs.

## v7.0 · Gloombound grows up

**Console**
- **Dash Rush is removed** so that Gloombound can take about half of volume 2. Volume 2 is now
  Gloombound, Iron Storm and Fist Clash; the console has 11 games.
- **Move lists:** each row places its action after its own key, so long keys (FIGHT, DARKNESS,
  WREN FALLS) no longer print over the action text. Move texts in Dead Night, Maze Munch, Pip's
  Quest, Gloombound, Fist Clash, Iron Storm, Night Hunter and Crystal Saga were shortened to fit
  the box.
- **MENU during a story scene** opens the game menu instead of the home screen.
- A story scene with its own palette now restores the game's palette when it closes, and the
  menu restores whichever palette was showing.
- On a game's title screen, MENU also works as back (move list → title → home).
- Cheaper move-list, palette and back-button code in the OS, `hex` tables in Fist Clash and Iron
  Storm drawing: about 4 KB saved across the three cartridges, all of it spent on Gloombound.
- Free flash: volume 1 240 bytes, volume 2 64 bytes, volume 3 64 bytes.
- New guide **[docs/FLASHING.md](docs/FLASHING.md)**: from the cartridge file on GitHub to a
  `.hex` in MakeCode Arcade, copied onto the micro:bit from a laptop or PC, with troubleshooting.

**Gloombound**
- **Wren fights.** Each round Wren acts (FIGHT, SKILL, MAGIC, ITEM, SWAP, RUN), then the lead
  beast uses one of its moves, and each beast animates its own attack. Focus and MP feed
  skills (GUARD, CLEAVE, RALLY) and spells (LIGHT, MEND, SEAL).
- **Strategy:** every foe wears a shadow (bosses two) that halves your hits and repels lanterns;
  the foe's next action is shown in the menu ("NEXT>"), including dark bursts to GUARD or SEAL;
  burn and bind, critical hits, misses, quick moves, stat moves, and move names coloured by
  effectiveness.
- **Battle layout:** everyone stands on the ground with shadows; the foe's HP plate floats above
  it with shadow pips; a status strip shows Wren, the beast, focus and MP.
- **New starters** from supplied reference art: Emberling (red phoenix), Tideling (blue dragon)
  and Silverpup (silver wolf), each with two evolutions. The starter screen shows the sprites.
- **Evolution** for starters and many wild beasts, shown in battle and on the party screen.
- **54 species** (47 tameable), with new creatures and bosses converted from the Undead
  Monsters, Golems and skeleton packs. Taming is harder: a beast has to be badly hurt.
- **8 areas**, adding the Sunken Crypt and the Crystal Deeps; two seals (the Pale Lich and the
  Colossus) must break before the Hollow's gate opens. New bosses: the Goblin King, the Dungeon
  Lord, the Pale Lich and the Colossus.
- **Navigation:** the area banner shows the current objective and a compass mark points to the
  exit that leads to it.
- **Shops** (Tallow's stall and the chapel peddler), gold, and a bag of six items: tonic, ether,
  lantern, great lantern, revive and smoke. Party of up to six.
- **Fixes:** losing a battle wakes you at your last shrine (it used to send you back to the
  start after some boss fights) and costs a quarter of your gold; Tallow no longer blocks the
  road; the status strip no longer shows an evolved name early; starter names no longer overlap.
- Save format updated; older Gloombound saves are converted when loaded.

## v6.0 · Gloombound, a hellish Hellbit, upgraded games

**Console**
- **Gloombound replaces City Heist** on volume 2 (City Heist could crash on NEW GAME, most
  likely running out of RAM). Volume 2 is now Gloombound, Iron Storm, Dash Rush, Fist Clash.
- Story scenes: portraits of any size are centred (Gloombound and Iron Storm use 20 × 20 to save
  flash), and a scene started from another scene's callback waits for a fresh snapshot, so the
  previous box never shows behind it.
- All three cartridges are full: 384, 288 and 240 bytes free.
- Art scripts for the new sprites are in `art/` (Hellbit demons, Dead Night zombies and tiles,
  Iron Storm, Dash Rush, Pip's Quest, Gloombound).

**Games**
- **Gloombound (new):** a dark monster-taming RPG. The Hollow King's shadow turns beasts into
  Hollowed monsters; weaken them and tame them with soul lanterns. Six places linked by two
  routes, 21 monsters (18 tameable, 3 bosses), elements, portrait story scenes, choices
  (first beast, two blessings, Vesper's fate, the King's fate) and four endings. Shrines heal
  and save. The route bosses and three kinds of foe come from the Roguelike Dungeon asset
  bundle (see the licence note in the README).
- **Hellbit:** no more red tint. Each level has its own burning sky with peaks that turn with
  you, a dithered floor, rising embers and a pulsing dark-red glow; lava-cracked hell rock and
  bloodied brick, stone and tech walls; warmer, ash-toned greys; new demon art and burning
  braziers. **Faster sprite drawing:** each visible run of a sprite is one scaled native
  `blit` (a close demon used to cost up to about 2,000 calls a frame).
- **Dead Night:** a runner horde from night 4, zombies that grab and slow you, a blackout on
  nights 8–9, new zombie art and tiles, clear streets and doors on every side of each building.
- **Iron Storm:** three hearts per life, gun power-ups, Col. Stone's briefings and General
  Krag's taunts with portraits, stronger guns, easier stages.
- **Dash Rush:** forward-only screen, item boxes that show their prize (sparks, shield, speed
  shoes, invincibility, 1-up), rolling spike balls, harder stages, and a fairer boss with
  telegraphed bomb runs and dive slams that rests after each attack.
- **Pip's Quest:** ground pound, heart and STAR power-ups from gem blocks, swooping bats,
  new sprites.
- **Fist Clash:** simple specials (Forward + A, Back + A, Forward + B), combo chains, a random
  first stage that changes with every rival.
- **Block Drop:** an animated scene in the well that changes every level.
- **Maze Munch:** six mazes with their own colours and animated backgrounds.

## v5.0 · stories, modes and a real battery gauge

**Console**
- **Story dialogue** shared by the OS: a box with the speaker's portrait, typed-out text,
  A to continue, B to skip, long lines continuing onto a second page automatically.
- **Battery gauge** for the ARCADE:BIT's 4 × AA pack: divider on P1, averaged readings, real
  alkaline and NiMH discharge curves, no upward creep, blinking at 10 %, a one-time LOW BATTERY
  warning in games, and the gauge in the game menu too. B on the home screen picks the battery type.
- **Iron Storm and Nitro Run swapped cartridges** (volume 1: Hellbit, Dead Night, Nitro Run,
  Block Drop; volume 2: City Heist, Iron Storm, Dash Rush, Fist Clash) so the story games fit.
- Sprites stored as text and the 12 home icons converted to `img` literals (smaller, identical).
- Free-space figures corrected: they now leave out the 8 KB the compiler reserves.

**Games**
- **Dead Night:** a 10-night radio story (Dr. Hale, pilot June), three survivors to rescue against
  the clock (they turn if you're late), endings that depend on who you saved, infection that keeps
  rising past 50 %, fog on night 7, Hale himself on night 10.
- **Night Hunter:** a seven-stage story (Kael, Count Voras, Elin, Sister Mara, Oswin) with portraits
  and characters drawn in the levels; Endless Night after the epilogue.
- **Crystal Saga:** detailed monster, hero and portrait art, new map tiles, drawn battle backdrops,
  a full story with scenes and town TALK, Captain Rey, General Morg, a seven-floor tower and a
  two-phase final battle against THE HOLLOW.
- **Block Drop:** TURBO, SPRINT 40 and ULTRA 2:00 modes beside MARATHON, a record per mode,
  and five colour themes.
- **Nitro Run:** detailed cars with shadows, gradient skies with clouds, two kinds of scenery and
  billboards per track, road texture, speed lines; **all tracks open from the start**.
- **Pip's Quest:** springs fixed, the screen only scrolls forward with a wall at its left edge,
  losing a life restarts the level, GAME OVER retries the same level.

## v4.0 · Cytron-Retro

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
  80s neon HUD and radar, visible weapons, day/night, safehouse cassette save, smoother frame rate.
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
- FPS for MakeCode Arcade on the micro:bit V2.
