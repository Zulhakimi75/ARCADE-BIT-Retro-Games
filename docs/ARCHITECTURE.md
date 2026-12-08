# How BIT-OS works

## Overview

```
 power on / restart
        │
        ▼
   OS.boot() ── is a game id stored in settings ("os_launch")?
        │ no                                   │ yes
        ▼                                      ▼
   home screen (menu)                 remove the id, install the pause
   D-pad + A picks a game             handlers, run that game's start()
        │                                      │
        ▼                                      ▼
   OS.launch(id): store the id,        pause → B / MENU X / end screen B
   then control.reset()  ─────────►    OS.toMenu(): control.reset()
```

Each game gets a **clean boot with all of the RAM**. The launch id is removed *before* the game
starts, so if a game ever crashed, the next restart lands back on the home screen.

## The game registry

Every game is a self-contained `namespace` that ends with one line:

```ts
OS.register(id, "NAME", "short description", "TAG", start, icon)
```

- `id` is permanent and keys the high score (`settings` key `hs<id>`); it never changes when
  games move between volumes.
- `start()` builds that game's assets and registers its `game.onUpdate` and
  `scene.createRenderable` handlers.
- `icon()` draws the 24 × 24 menu tile.

The menu shows the games in registration order, six per page. Removing a game's namespace
block removes it from the console, with nothing else to change. That is how the volumes
are made.

## Shared services (namespace `OS` in `src/00_os.ts`)

| Function | Purpose |
|---|---|
| `register`, `boot`, `launch`, `toMenu` | registry and switching games |
| `hiScore(id)`, `submitScore(id, s)` | high scores; flash is written only for a new record |
| `Clock.tick(max)` | frame time from `control.millis()`, clamped to 0…max |
| `endCard(...)` | the shared "GAME OVER / SCORE / BEST / A RETRY B MENU" card |
| `center`, `pic`, `flipped`, `sgn`, `blip` | text, images from hex strings, quick beeps |
| `rd(buf, i)`, `rdf(buf, i)` | read int16 / fixed-point tables stored as `hex` buffers |

### The pause screen

`installExit()` watches for A + B held for 0.6 s. It snapshots the screen, dims it once with a
checkerboard and calls `game.pushScene()`. That freezes the game's update and draw handlers,
so nothing runs behind the overlay. **A** resumes with `game.popScene()`; **B** goes home.

### The MENU button

MakeCode Arcade's own card menu has a CLOSE card that only closes the menu. Inside games,
BIT-OS opens the same `scene.systemMenu.PauseMenu` with its own card list: the stock cards
plus an **EXIT TO BIT-OS** card where CLOSE was. It points B and MENU back at its own close
function.

## Lessons from real hardware (please keep these)

1. **Time games with `control.millis()`, never `game.runtime()`.** `game.runtime()` is the
   time of the *current scene* and restarts at 0 when the pause screen pushes a new scene.
   A frame computed across that change gets a huge negative time step and breaks animations.
   Every game also clamps its time step to `0…max`.
2. **No named functions declared inside other functions** when an event handler calls them.
   The MakeCode compiler builds such programs, but on the device they fail with "calling
   non-function" (this caused the original black screen on the menu). Keep helpers at
   namespace level.
3. **Avoid `game.splash` and `game.over`** in games: they add a lot of engine code to the
   download. Use `OS.endCard`.
4. **Read-only number tables go in `hex` buffers.** Array literals are built element by
   element at start-up (about 12 bytes of code per number) and take RAM; a `hex` literal is
   just data in flash. `tools/convert_tables.py` does the conversion.

## Writing a new game

```ts
namespace MyGame {
    let clock: OS.Clock = null
    function update() { const dt = clock.tick(0.05) /* ... */ }
    function render(t: Image) { /* draw everything with t.fillRect / t.drawImage ... */ }
    export function start() {
        clock = new OS.Clock()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }
    export function icon(): Image { const m = image.create(24, 24); /* ... */ return m }
    OS.register(12, "MY GAME", "What it is", "TAG", start, icon)
}
```

Use a new, unused `id`. Then add the file to a volume in `tools/build_volumes.py`
(see [BUILDING.md](BUILDING.md)).
