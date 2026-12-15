# Flashing a cartridge onto the micro:bit (laptop / PC)

This guide takes one cartridge file from this repository, turns it into a `.hex` file in
MakeCode Arcade, and copies that file onto the micro:bit V2 from a Windows, macOS, Linux or
ChromeOS computer. It takes about five minutes the first time.

## What you need

- a **BBC micro:bit V2** (the V1 can't run MakeCode Arcade) and the **Cytron ARCADE:BIT**
- a **micro-USB data cable** (some phone-charging cables carry power only and won't work)
- a laptop or PC with **Chrome** or **Edge** (other browsers work for the copy-and-paste
  method below; only WebUSB needs Chrome or Edge)
- an internet connection the first time you open MakeCode Arcade

## Step 1: get the cartridge code

1. Open the repository on GitHub and click the cartridge you want:
   - [`bit_os_volume1.ts`](../bit_os_volume1.ts) · ACTION: Hellbit, Dead Night, Nitro Run, Block Drop
   - [`bit_os_volume2.ts`](../bit_os_volume2.ts) · ARCADE: Iron Storm, Dash Rush, Fist Clash
   - [`bit_os_volume3.ts`](../bit_os_volume3.ts) · RPG: Pip's Quest, Night Hunter, Crystal Saga, Maze Munch
   - [`bit_os_volume4.ts`](../bit_os_volume4.ts) · HALLOWED BOUND: a standalone cartridge, the whole RPG on its own
2. Click the **Copy raw file** button (the two-squares icon at the top right of the file view).
   The whole file is now on your clipboard. Don't select the text by hand: the files are long
   and a missed line breaks the build.

## Step 2: paste it into MakeCode Arcade

1. Go to **<https://arcade.makecode.com>** and click **New Project**. Give it a name such as
   `cytron-retro-vol2` and click **Create**.
2. At the top of the editor, switch from **Blocks** to **JavaScript**.
3. Click inside the code area, select everything (**Ctrl + A**, or **Cmd + A** on a Mac) and
   delete it.
4. Paste the cartridge (**Ctrl + V** / **Cmd + V**).
5. Wait a few seconds. The simulator on the left restarts and shows the Cytron boot screen,
   then the home screen. If it does, the code is complete. If red error marks appear, the
   paste was cut short: delete everything and paste again.

Don't switch back to **Blocks**. The cartridges are too large to show as blocks, and MakeCode
may try to convert the code.

## Step 3: build the .hex file

1. Click **Download** (bottom left, under the simulator).
2. The first time, MakeCode asks **which hardware** to build for. Pick the **micro:bit V2**
   option for arcade shields; it is the hardware variant **N3** (the nRF52833 board). The
   wording of the list changes between MakeCode versions, so look for "micro:bit V2" or "N3",
   not a picture of another brand's console.
3. If no micro:bit option is listed, turn on extra hardware once: click the **gear** icon
   (top right) → **About** → **Experiments**, enable **Experimental Hardware**, close the
   dialog and click **Download** again.
4. MakeCode compiles the cartridge (this takes 10 to 30 seconds) and your browser saves a file
   named like `arcade-cytron-retro-vol2.hex` in your **Downloads** folder. If MakeCode offers
   to "pair" or "connect" the device, you can choose to download the file instead; pairing is
   described under [Another way: WebUSB](#another-way-webusb).

MakeCode remembers the hardware you picked. To change it later, click the **⋯** (or gear)
button next to Download and choose **Choose hardware**.

## Step 4: connect the micro:bit

1. Plug the micro-USB cable into the micro:bit (the port is on the top edge of the board) and
   the other end into your computer. The micro:bit can stay in the ARCADE:BIT while you do this.
2. A drive named **MICROBIT** appears:
   - **Windows:** in File Explorer, under *This PC* / *Devices and drives*;
   - **macOS:** on the desktop and in the Finder sidebar under *Locations*;
   - **Linux / ChromeOS:** in the file manager, usually under *Devices* or *USB*.

If no MICROBIT drive appears, see [Troubleshooting](#troubleshooting).

## Step 5: copy and paste the .hex onto the micro:bit

1. Open your **Downloads** folder and find the `.hex` file from Step 3.
2. Copy it (**right-click → Copy**, or **Ctrl + C** / **Cmd + C**).
3. Open the **MICROBIT** drive and paste it (**right-click → Paste**, or **Ctrl + V** / **Cmd + V**).
   Dragging the file onto the drive works the same way. On Windows you can also right-click
   the file and choose **Send to → MICROBIT**.
4. The yellow LED on the back of the micro:bit **flashes** while the file copies. Wait until it
   stops (about 10 to 20 seconds for a cartridge). Don't unplug the cable during this time.
5. When the copy finishes, the micro:bit resets by itself and the **MICROBIT drive closes and
   reopens**. This is normal: the `.hex` file is not kept on the drive afterwards, because it
   has been written into the micro:bit's flash memory.

## Step 6: play

1. Unplug the USB cable (eject the MICROBIT drive first on macOS to avoid a warning).
2. Make sure the micro:bit sits in the ARCADE:BIT slot with its LED matrix facing out,
   put the batteries in and switch the console **on**.
3. The Cytron boot screen appears, then the home screen. Pick a game with **Left / Right** and **A**.

The cartridge stays on the micro:bit after you switch off. High scores and saved games are kept
in the same flash and survive power-off, but **flashing any other program erases them**,
including switching to another Cytron-Retro volume.

## Another way: WebUSB

Chrome and Edge can send the program straight to the micro:bit, with no file copying:

1. Connect the micro:bit by USB (Step 4).
2. In MakeCode Arcade, click the **⋯** button next to **Download** and choose **Connect device**
   (or **Pair device**), then select the micro:bit in the browser's pop-up and click **Connect**.
3. From now on, **Download** compiles and flashes the board directly. The LED flashes and the
   micro:bit restarts with the cartridge.

WebUSB needs micro:bit firmware version 0249 or newer. If pairing fails, use the copy-and-paste
method above, or update the firmware (below).

## Troubleshooting

| Problem | What to do |
|---|---|
| No MICROBIT drive appears | Try another cable (it may be charge-only) and another USB port. Check that the yellow LED lights when you plug in. |
| A **MAINTENANCE** drive appears instead | The reset button was held while plugging in. Unplug and plug in again without holding it. |
| The copy fails or the drive disconnects halfway | Don't unplug; wait for the drive to come back and copy the file again. Close other programs that might scan the drive (backup or antivirus tools). |
| A **FAIL.TXT** file appears on the drive | Open it to read the reason. Most often the `.hex` was built for the wrong hardware: download again and pick the micro:bit V2 (N3). Updating the firmware also helps. |
| The screen stays blank, or shows a sad face with a number | The `.hex` is for different hardware, or the paste in Step 2 was incomplete. Rebuild from a fresh copy of the cartridge file. |
| MakeCode says the program is too large | You edited the code and it no longer fits. Rebuild from the unmodified cartridge, or see [BUILDING.md](BUILDING.md) for the flash budget. |
| The Download button doesn't ask for hardware | It is remembering an earlier choice. Use **⋯ → Choose hardware** and pick the micro:bit V2 (N3). |

**Updating the micro:bit firmware.** Unplug the micro:bit, hold its **reset** button and plug it
in again: a **MAINTENANCE** drive appears. Download the latest firmware `.hex` from
<https://microbit.org/get-started/user-guide/firmware/>, copy it onto the MAINTENANCE drive, and
wait for the LED to stop flashing. The board restarts as MICROBIT. This doesn't touch the
cartridge flashing steps above; do it once if downloads keep failing.

## Getting MicroCode back

The ARCADE:BIT ships with Cytron's MicroCode programming environment. Flashing a cartridge
replaces it. To restore it, download MicroCode's `.hex` from Cytron's ARCADE:BIT page and copy
it onto the MICROBIT drive the same way as in Step 5.
