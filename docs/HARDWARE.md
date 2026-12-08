# Hardware

## What it runs on

| Part | Details |
|---|---|
| Board | **BBC micro:bit V2**: Nordic nRF52833, 64 MHz Arm Cortex-M4F, 512 KB flash, 128 KB RAM |
| Shield | a **MakeCode Arcade shield for the micro:bit** (Hellbit's original header calls it **ARCADE:BIT**) with a **160 × 120** colour screen, D-pad, **A** and **B**, and optionally **MENU** |
| MakeCode target | **MakeCode Arcade**, hardware variant **N3** (the nRF52833 board) |
| Screen format | 160 × 120 pixels, 16-colour palette (4 bits per pixel) |

Any MakeCode Arcade compatible micro:bit V2 shield with the same screen and buttons should work.
The games use only the D-pad, A, B and MENU.

**Flashing:** in MakeCode Arcade click **Download**, choose your micro:bit arcade hardware,
and copy the downloaded `.hex` file onto the micro:bit's USB drive (or use WebUSB pairing).

## Controls used

| Button | Used for |
|---|---|
| D-pad | movement, aiming, menus |
| A | main action (shoot, jump, confirm) |
| B | second action (reload, kick, jump, back) |
| A + B held about 0.6 s | BIT-OS pause screen: A resume, B home |
| MENU | Arcade's card menu; its red X exits to BIT-OS (if your shield has MENU) |

## Flash budget: why there are two volumes

The figures below were measured from a real micro:bit V2 build: the compiled `.hex` file of
the 6-game version, which runs on the hardware.

| Region | Address | Size |
|---|---|---|
| Firmware and C++ runtime (CODAL, screen, sound, graphics) | `0x00000 – 0x1CFFF` | 116 KB |
| **Program area** (game engine library + BIT-OS + games) | `0x1D000 – 0x72FFF` | **344 KB** |
| Reserved (bootloader, settings) | from `0x73000` | n/a |

Measured program sizes:

| Build | Result on micro:bit V2 |
|---|---|
| all 12 games in one file | **too big by 186,004 bytes**: doesn't fit |
| the original 6-game version | fits, 27.6 KB free |
| **bit_os_volume1.ts** | fits, **26.8 KB free** |
| **bit_os_volume2.ts** | fits, **29.6 KB free** |

All twelve games together need about 530 KB of program space against 344 KB available, so no
optimisation short of removing games could make one file fit. Two balanced volumes of six do.
The space was won by:

- replacing MakeCode's built-in splash and game-over screens with BIT-OS's own end card
  (this cut Hellbit's compiled code by about 45%);
- storing read-only number tables as `hex` buffers in flash instead of arrays built at start-up;
- balancing the games between the two volumes by measured size.

## RAM

Only one game exists in memory at a time. Choosing a game writes its id to flash and restarts
the micro:bit, and on boot only that game builds its images, maps and tables. That is how
games as different as a raycaster and an RPG fit in 128 KB of RAM. Nothing is created per
frame in the games: bullets, particles and enemies come from fixed pools.

## Performance notes

- The micro:bit's FPU only handles 32-bit floats, and MakeCode numbers are 64-bit, so heavy
  loops (like Hellbit's raycaster) use integer fixed-point maths.
- Games draw directly with `fillRect` and `drawImage` inside one renderable, instead of
  using the sprite system.
- Expensive work is spread over time: path-finding flow fields 3–4 times a second, enemy
  line-of-sight about 5 times a second, a HUD that is redrawn only when its numbers change.
- Off-screen enemies sleep, and far-away cars and people are recycled.
