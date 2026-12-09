# Hardware

## What it runs on

| Part | Details |
|---|---|
| Board | **BBC micro:bit V2**: Nordic nRF52833, 64 MHz Arm Cortex-M4F, 512 KB flash, 128 KB RAM |
| Console | **Cytron ARCADE:BIT** |
| Screen | 160 × 120 pixels, 16-colour palette (4 bits per pixel) |
| MakeCode target | **MakeCode Arcade**, hardware variant **N3** (the nRF52833 board) |

## The ARCADE:BIT console

From the ARCADE:BIT guide book:

| Front | Back |
|---|---|
| 1 micro:bit slot (**V2 only**, LED matrix facing out) | 11 speaker |
| 2 **MENU** button | 12 speaker **mute switch** |
| 3 navigation buttons: Up, Down, Left, Right | 13 AA battery holders (×2; the left and right covers only fit their own side) |
| 4 LCD display | |
| 5 edge connector | |
| 6 Jacdac connector (expansion port) | |
| 7 ON/OFF switch | |
| 8 power LED · 9 low-power LED | |
| 10 action buttons **A** (select) and **B** (back) | |

Power comes from **4 × AA batteries** (two holders of two); a USB cable is used for flashing.
Put the batteries in the right way round (+ / −), or the console may not power on.

The ARCADE:BIT ships running Cytron's **MicroCode** tile-programming environment. Flashing a
Cytron-Retro cartridge replaces it; to get MicroCode back, flash it again from Cytron.

### Flashing a cartridge

1. In MakeCode Arcade, paste the cartridge file and click **Download**.
2. Pick the micro:bit V2 arcade hardware (**N3**).
3. Copy the downloaded `.hex` onto the micro:bit's USB drive (or pair with WebUSB and download directly).
4. Switch the ARCADE:BIT on. The Cytron boot screen appears, then the home screen.

## Buttons used by the games

| Button | Used for |
|---|---|
| D-pad | movement, aiming, menus |
| A | main action (shoot, jump, confirm) |
| B | second action (reload, kick, jump, back); hold-B actions in Hellbit, Dead Night, City Heist |
| MENU | the Cytron-Retro game menu |
| A + B held 0.6 s | opens the game menu too, in games that don't use hold-B |

## Flash budget: three cartridges of four games

Measured from real micro:bit V2 (N3) builds:

| Region | Address | Size |
|---|---|---|
| Firmware and C++ runtime (CODAL, screen, sound, graphics) | `0x00000 – 0x1CFFF` | 116 KB |
| **Program area** (MakeCode engine + OS + games) | `0x1D000 – 0x72FFF` | **344 KB** |
| Reserved (bootloader, settings: saves and high scores) | from `0x73000` | n/a |

The engine and the OS take about 150 KB of the program area, leaving about 193 KB for games.
The upgraded games (version 4) are much bigger than before (see [BUILDING.md](BUILDING.md#flash-budget)),
so six per cartridge no longer fits; four does:

| Cartridge | Games | Free flash |
|---|---|---|
| `bit_os_volume1.ts` · ACTION | Hellbit, Dead Night, Iron Storm, Block Drop | **20.7 KB** (21 152 bytes) |
| `bit_os_volume2.ts` · ARCADE | City Heist, Nitro Run, Dash Rush, Fist Clash | **21.9 KB** (22 464 bytes) |
| `bit_os_volume3.ts` · RPG | Pip's Quest, Night Hunter, Crystal Saga, Maze Munch | **27.1 KB** (27 760 bytes) |

City Heist sits in volume 2 and Block Drop in volume 1 because of these sizes: swapping them
would push volume 1 over the limit.

## RAM

Only one game exists in memory at a time. Choosing a game writes its id to flash and resets the
micro:bit; on boot only that game builds its images, maps and tables, so each game has the whole
128 KB to itself. Games create nothing per frame: bullets, particles and enemies come from fixed pools.

## Battery gauge

The home screen shows a battery bar and percentage in the top-right corner
(green above 50 %, yellow above 20 %, red below).

The micro:bit has no battery sensor of its own, and the ARCADE:BIT guide does not describe a
battery-voltage line to the micro:bit (the console has its own low-power LED). So the gauge reads
an analog pin, by default **P1**, once a second, and shows **`--%`** while nothing is connected
(a reading under 300).

To make it live, wire the battery's + terminal to P1 through a **voltage divider** so that P1 never
sees more than 3.3 V, with ground shared. Then set the calibration constants at the top of the
battery section in `src/00_os.ts`:

```ts
const BATT_PIN = DAL.CFG_PIN_P1   // analog pin used
const BATT_FULL = 651             // reading for a full battery
const BATT_EMPTY = 512            // reading for an empty battery
```

Readings run 0–1023 for 0–3.3 V. The defaults suit a 3.7 V LiPo through a 1:2 divider
(4.2 V → 651, 3.3 V → 512). For the ARCADE:BIT's 4 × AA pack (about 6.0 V fresh, about 4.4 V flat)
through a 1:2 divider (for example two 100 kΩ resistors), use about **`BATT_FULL = 930`** and
**`BATT_EMPTY = 682`**. Better still, measure your own: print `analogRead()` with fresh and
with flat batteries and use those numbers. Rebuild the cartridges afterwards.

## Performance notes

- The FPU handles only 32-bit floats while MakeCode numbers are 64-bit, so heavy loops (Hellbit's
  raycaster, Nitro Run's road) use integer fixed-point maths and lookup tables in flash.
- Games draw directly with `fillRect` and `drawImage` in one renderable instead of using sprites.
- Work is spread over time: flow-field path-finding 3–4 times a second, line-of-sight about
  5 times a second, HUDs redrawn only when their numbers change, cached text strings.
- Lighting (Dead Night) uses pre-shaded tiles, so darkness costs nothing per pixel.
- Off-screen enemies sleep, and far-away cars and people are recycled.
