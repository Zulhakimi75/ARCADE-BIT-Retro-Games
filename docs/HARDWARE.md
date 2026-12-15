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

The full walkthrough, with troubleshooting, is in **[FLASHING.md](FLASHING.md)**.

## Buttons used by the games

| Button | Used for |
|---|---|
| D-pad | movement, aiming, menus |
| A | main action (shoot, jump, confirm) |
| B | second action (reload, kick, jump, back); hold-B actions in Hellbit and Dead Night |
| MENU | the Cytron-Retro game menu |
| A + B held 0.6 s | opens the game menu too, in games that don't use hold-B |
| B on the home screen | battery type: alkaline / rechargeable |

## Flash budget: four cartridges

Measured from real micro:bit V2 (N3) builds:

| Region | Address | Size |
|---|---|---|
| Firmware and C++ runtime (CODAL, screen, sound, graphics) | `0x00000 – 0x1CFFF` | 116 KB |
| **Program area** (MakeCode engine + OS + games) | `0x1D000 – 0x72FFF` | **344 KB** |
| Reserved (bootloader, settings: saves and high scores) | from `0x73000` | n/a |

The compiler also keeps about **8 KB** of the program area in reserve, so a cartridge must stop
about 8 KB short of `0x73000`. If it doesn't, MakeCode refuses it with *"program too big by N bytes"*.
The free space below is what remains after that reserve: what you can still add.

| Cartridge | Games | Free flash |
|---|---|---|
| `bit_os_volume1.ts` · ACTION | Hellbit, Dead Night, Nitro Run, Block Drop | **160 bytes** |
| `bit_os_volume2.ts` · ARCADE | Iron Storm, Dash Rush, Fist Clash | **58 000 bytes** |
| `bit_os_volume3.ts` · RPG | Pip's Quest, Night Hunter, Crystal Saga, Maze Munch | **128 bytes** |
| `bit_os_volume4.ts` · HALLOWED BOUND | Hallowed Bound (standalone) | **80 bytes** |

Volumes 1, 3 and 4 are full: anything new there has to save its own space first. Volume 2 has
room for another game since Hallowed Bound moved to its own cartridge. As a guide, one line of game logic costs about 80 bytes once compiled,
while art stored as `img` literals costs half a byte per pixel. Iron Storm and Nitro Run swapped
cartridges in version 5 so that the story games fit; in version 7 Dash Rush left volume 2 so
that Gloombound could grow to about half a cartridge; and in version 8 Gloombound became
Hallowed Bound, filling volume 4 on its own, and Dash Rush returned to volume 2.

## RAM

Only one game exists in memory at a time. Choosing a game writes its id to flash and resets the
micro:bit; on boot only that game builds its images, maps and tables, so each game has the whole
128 KB to itself. Games create nothing per frame: bullets, particles and enemies come from fixed pools.

## Battery gauge

The home screen and the game menu show a battery bar and percentage in the top-right corner
(green above 50 %, yellow above 20 %, red below, blinking at 10 % or less). In a game, a
**LOW BATTERY - SAVE!** banner appears once when the charge reaches 10 %.

The micro:bit has no battery sensor of its own, and the ARCADE:BIT guide does not describe a
battery-voltage line to the micro:bit (the console only has its own low-power LED). So the gauge
reads the 4 × AA pack on edge pin **P1** through a voltage divider. Until that is wired it shows **`--%`**
(any reading under 300 counts as "nothing connected").

### Wiring

```
battery pack +  ──[ R1 200 kΩ ]──┬── P1
                                 │
GND ─────────────[ R2 100 kΩ ]───┘
```

R1 = 200 kΩ, R2 = 100 kΩ divides by 3, so even fresh lithium AA cells (7.2 V) put under
2.5 V on the pin. Ground must be shared with the micro:bit.

### How the percentage is worked out

1. Eight readings are averaged, once a second.
2. Pin volts = reading × 3.3 / 1023; pack volts = pin volts × 3; cell volts = pack volts / 4.
3. Cell volts are smoothed, then looked up on a **real discharge curve** (0.90–1.60 V in 0.05 V
   steps) rather than a straight line, because AA cells sag quickly at first, stay flat in the
   middle and drop off at the end:
   - **Alkaline** (default): 1.50 V ≈ 95 %, 1.30 V ≈ 50 %, 1.20 V ≈ 27 %, 1.10 V ≈ 9 %.
   - **Rechargeable NiMH**: a flat 1.2 V plateau: 1.30 V ≈ 88 %, 1.25 V ≈ 65 %, 1.20 V ≈ 35 %.
4. The number never creeps upward from noise: it only rises by 5 % or more (new batteries).

Press **B on the home screen** to switch between **AA: ALKALINE** and **AA: RECHARGEABLE**; the
choice is remembered.

### Settings in `src/00_os.ts`

```ts
const BATT_PIN = DAL.CFG_PIN_P1   // analog pin used
const BATT_DIV = 3.0              // divider ratio (R1 + R2) / R2
const BATT_VREF = 3.3             // ADC reference = the micro:bit supply
const BATT_CELLS = 4              // AA cells in series
const BATT_CAL = 1.0              // trim: multimeter pack volts / gauge pack volts
```

To calibrate, measure the pack with a multimeter and compare it with what the gauge implies;
set `BATT_CAL` to the ratio (for example 1.03), then rebuild the cartridges.

## Performance notes

- The FPU handles only 32-bit floats while MakeCode numbers are 64-bit, so heavy loops (Hellbit's
  raycaster, Nitro Run's road) use integer fixed-point maths and lookup tables in flash.
- Games draw directly with `fillRect` and `drawImage` in one renderable instead of using sprites.
- Work is spread over time: flow-field path-finding 3–4 times a second, line-of-sight about
  5 times a second, HUDs redrawn only when their numbers change, cached text strings.
- Lighting (Dead Night) uses pre-shaded tiles, so darkness costs nothing per pixel.
- Hellbit draws its walls with `blitRow` (one native call per screen column) and its sprites
  with `blit`: each visible run of sprite columns is one scaled native call, so a demon in your
  face costs a handful of calls instead of thousands of pixel reads. Distance shading and the
  white hit flash recolour a reused scratch copy with `mapRect`. The sky and floor are images
  built once per level; the embers are computed from the clock, so they need no memory.
- Off-screen enemies sleep, and far-away cars and people are recycled.
