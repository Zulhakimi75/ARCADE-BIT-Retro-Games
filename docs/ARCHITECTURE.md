# How Cytron-Retro (BIT-OS 4) works

## Overview

```
 power on / reset
        │
        ▼
   OS.boot() ── is a game id stored in settings ("os_launch")?
        │ no                                      │ yes
        ▼                                         ▼
   Cytron boot screen (1.8 s)              remove the id, then the game's
        │                                  TITLE SCREEN:
        ▼                                  NEW GAME / CONTINUE / MOVE LIST / HOME
   home carousel                                  │
   Left/Right + A picks a game                    ▼
        │                                  game's start(); MENU or A+B opens
        ▼                                  the game menu (pushScene)
   OS.launch(id): store the id,                   │
   then control.reset()  ──────────►       EXIT / end card: OS.toMenu()
                                           = control.reset()
```

Each game gets a **clean boot with all of the RAM**. The launch id is removed *before* the game
starts, so a crash always lands back on the home screen.

## A cartridge file

`tools/build_volumes.py` concatenates `src/00_os.ts`, four game modules, and two closing lines:

```ts
OS.volume("VOLUME 1: ACTION")   // name shown on the boot screen and the home bar
OS.boot()
```

## The game registry

Every game is a self-contained `namespace` that ends with:

```ts
OS.register(id, "NAME", "short description", "TAG", start, icon,
    "UP/DOWN=WALK;LEFT/RT=TURN;A=FIRE;...")   // move list: KEY=ACTION;KEY=ACTION
```

- `id` is permanent and keys the high score (`hs<id>`) and the save (`sv<id>`, `sl<id>`). It
  never changes when games move between cartridges.
- `start()` builds the game's assets and registers its `game.onUpdate` / `scene.createRenderable` handlers.
- `icon()` draws the home-screen card art.
- The move list is shown on the title screen and in the game menu. Keep keys to 8 characters
  and actions to 14 so they fit.

The home screen shows the games in registration order. Removing a namespace removes the game.

## The OS API for games (`namespace OS`, `src/00_os.ts`)

| Function | Purpose |
|---|---|
| `register`, `volume`, `boot`, `launch`, `toMenu` | registry, cartridge name, switching games |
| `palette(buf)` | set the game's 16-colour palette (the menu swaps in its own and restores this one) |
| `onSave(fn)` | `fn` returns the game state as `number[]`, or `null` when it can't be saved right now; set `OS.saveLabel` (e.g. `"LEVEL 3"`) |
| `loadState()` | the saved state if the player chose CONTINUE, else `null` (returned once) |
| `save(quiet)`, `clearSave()`, `hasSave(id)` | save now (quiet = "AUTOSAVED" for checkpoints), delete, check |
| `option(labelFn, actFn)` | add a game option to the game menu (e.g. MINIMAP: ON) |
| `noCombo()` | the game uses hold-B, so A + B does not open the menu |
| `toast(msg)` | short banner message |
| `hiScore(id)`, `submitScore(id, s)` | high scores; flash is written only for a new record |
| `endCard(...)` | shared GAME OVER / SCORE / BEST / retry card |
| `Clock.tick(max)` | frame time from `control.millis()`, clamped to 0…max |
| `center`, `shadow`, `panel`, `bar`, `clamp`, `pic`, `flipped`, `sgn`, `blip`, `isMuted` | drawing and utility helpers |
| `rd(buf, i)`, `rdf(buf, i)` | read int16 / fixed-point tables stored as `hex` buffers |

### Saves

A save is a `number[]` written with `settings.writeNumberArray("sv" + id)` plus its label
`"sl" + id`. Games save the minimum needed to rebuild the state: level, score, health, ammo,
and a **seed** for generated maps, so the map is regenerated identically instead of stored.

### The game menu

`openMenu()` (MENU, or A + B held 0.6 s unless the game called `noCombo()`):

1. copies the frozen frame and dims it with `mapRect`, so the game stays visible behind the menu;
2. switches to the OS palette and calls `game.pushScene()`, which **stops the game's update and
   draw handlers**, so nothing moves and nothing can hurt the player;
3. shows RESUME, MOVE LIST, SAVE GAME, the game's options, SOUND, EXIT TO BIT-OS;
4. EXIT asks for confirmation ("UNSAVED PROGRESS WILL BE LOST", every line at most 16
   characters so it stays in its box); RESUME pops the scene and restores the game's palette.

### Home screen and battery

The home screen is a carousel of game cards with the cartridge name at the top left and the
battery gauge at the top right. The battery is read once a second, smoothed, and its text is
cached so it costs nothing per frame. See [HARDWARE.md](HARDWARE.md#battery-gauge).

## Lessons from real hardware (please keep these)

1. **Time games with `control.millis()`, never `game.runtime()`.** `game.runtime()` restarts at
   0 when the menu pushes a scene; a frame across that change gets a huge negative time step.
   Every game clamps its time step.
2. **No named functions declared inside other functions** when an event handler calls them. It
   compiles, but fails on the device with "calling non-function". Keep helpers at namespace level.
3. **Avoid `game.splash` and `game.over`**: they add a lot of engine code. Use `OS.endCard`.
4. **Read-only number tables go in `hex` buffers**: array literals cost about 12 bytes of code per
   number plus RAM. `tools/convert_tables.py` converts them. A hex string must have no spaces and
   the right length (a palette is exactly 96 hex characters), or the game panics on start.
5. **Never add two `hex` literals together** (TS2365): write one literal.

## Writing a new game

```ts
namespace MyGame {
    const PAL = hex`000000ffffff...`   // 16 colours x 6 hex digits
    let clock: OS.Clock = null
    let level = 1
    function update() { const dt = clock.tick(0.05) /* ... */ }
    function render(t: Image) { /* t.fillRect / t.drawImage ... */ }
    export function start() {
        OS.palette(PAL)
        clock = new OS.Clock()
        const s = OS.loadState()            // CONTINUE?
        if (s) level = s[0]
        OS.onSave(function () { OS.saveLabel = "LEVEL " + level; return [level] })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }
    export function icon(): Image { const m = image.create(24, 24); /* ... */ return m }
    OS.register(12, "MY GAME", "What it is", "TAG", start, icon, "D-PAD=MOVE;A=JUMP")
}
```

Use a new, unused `id`, then add the file to a cartridge in `tools/build_volumes.py`
(see [BUILDING.md](BUILDING.md)).
