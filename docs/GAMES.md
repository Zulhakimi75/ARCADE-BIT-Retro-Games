# The games

Every game runs on its own: picking it on the BIT-OS home screen restarts the micro:bit
straight into that game, so it has all of the memory to itself. In every game:

- **hold A + B** for about half a second to pause (**A** resume, **B** home screen)
- **MENU** opens Arcade's card menu; its red **X** exits to BIT-OS
- on the end screen, **A** plays again and **B** goes back to the home screen

High scores are kept per game in flash.

| Volume 1 | Volume 2 |
|---|---|
| [Hellbit](#hellbit) | [Block Drop](#block-drop) |
| [Nitro Run](#nitro-run) | [Fist Clash](#fist-clash) |
| [Dead Night](#dead-night) | [Iron Storm](#iron-storm) |
| [Maze Munch](#maze-munch) | [Night Hunter](#night-hunter) |
| [Pip's Quest](#pips-quest) | [Crystal Saga](#crystal-saga) |
| [City Heist](#city-heist) | [Dash Rush](#dash-rush) |

---

## Hellbit
*Volume 1 · `src/01_hellbit.ts` · Doom-style first-person shooter*

<img src="screenshots/hellbit.png" width="320">

Fight through a castle of grunts and fireball-throwing fiends, then press A at the
red-striped **EXIT** wall.

| Control | Action |
|---|---|
| Up / Down | walk forward / back (with acceleration and friction) |
| Left / Right | turn: a tap aims finely, holding spins faster |
| A (hold) | fire (auto-reloads when the magazine is empty) |
| B (tap) | reload |
| B (hold) | switch pistol ↔ shotgun |
| A at the EXIT wall | finish the level |

- Pistol: 15-round magazine, about 6 shots a second. Shotgun: 6 shells, 7 pellets a shot.
- Pick up medkits, ammo clips, shells, armour and the shotgun. Doors open when you walk into them.
- Enemy hitboxes follow the shape of each sprite, and the **+** crosshair turns red over an enemy.

**How it's built:** a fixed-point (integer) raycaster, because the micro:bit has no
hardware for 64-bit floating point. It also uses cached sine/cosine, sprites drawn as merged
vertical spans, throttled enemy line-of-sight checks, and a HUD that is only redrawn when a
number changes.

---

## Nitro Run
*Volume 1 · `src/02_racer.ts` · pseudo-3D arcade racer*

<img src="screenshots/racer.png" width="320">

Race the clock: every checkpoint adds time. Avoid traffic, stay on the tarmac and carry
speed through the corners. Each race gets a new track.

| Control | Action |
|---|---|
| Left / Right | steer |
| A or Up | accelerate |
| B or Down | brake |

- Corners push you outwards; off the road your top speed drops sharply.
- Traffic changes lanes; hitting a car costs most of your speed.

**How it's built:** the road is drawn one scanline at a time, with curvature added up row by
row. Depth and scale come from lookup tables, and the cars, trees and signs are pre-scaled
once at load, so each one is a single blit.

---

## Dead Night
*Volume 1 · `src/03_zombie.ts` · top-down zombie survival horror*

<img src="screenshots/zombie.png" width="320">

Survive wave after wave in a dark town, with only your flashlight cone.

| Control | Action |
|---|---|
| D-pad | move (you face the way you walk) |
| A | shoot; with no ammo at all, a melee bash |
| B | reload |

- 12-round magazine. Zombies drop ammo boxes and medkits.
- Fast pale "runners" appear from wave 3. A heartbeat speeds up as zombies close in, and red
  eyes glow in the dark.

**How it's built:** lighting is worked out per tile using pre-shaded tile images, so the
darkness costs nothing per pixel. One breadth-first-search flow field, rebuilt 4 times a
second, guides every zombie around walls.

---

## Maze Munch
*Volume 1 · `src/04_maze.ts` · maze chase*

<img src="screenshots/maze.png" width="320">

Steer Munch round the maze and eat every pellet. Energy cores turn the bugs blue so you can
eat them for 200 / 400 / 800 / 1600.

| Control | Action |
|---|---|
| D-pad | steer (turns are remembered, so press early) |

- Four bugs, four brains: **Brute** hunts you directly, **Sneak** aims ahead of you,
  **Flank** pincers with Brute and **Shy** only chases from a distance.
- Bugs alternate between scattering and chasing; the side tunnels slow them down.
  Bonus gems appear twice a level, and you get an extra life at 10,000.

**How it's built:** the walls and pellets are drawn once into images; eating a pellet clears
4 pixels instead of redrawing the maze.

---

## Block Drop
*Volume 2 · `src/05_blocks.ts` · falling-block puzzle*

<img src="screenshots/blocks.png" width="320">

| Control | Action |
|---|---|
| Left / Right | move (auto-repeats when held) |
| Down | soft drop |
| Up | hard drop |
| A | rotate |
| B | hold piece |

- Modern rules: a "7-bag" randomiser so every piece turns up regularly, a ghost piece showing
  where it will land, a hold slot, 3-piece preview, wall kicks, 0.5 s lock delay and auto-repeat.
- Scoring 100 / 300 / 500 / 800 × level, plus combo bonuses; the level goes up every 10 lines.

---

## Pip's Quest
*Volume 1 · `src/06_pip.ts` · side-scrolling platformer*

<img src="screenshots/pip.png" width="320">

Run, jump and stomp your way to the flag. Each level is generated from its number, longer and
harder each time.

| Control | Action |
|---|---|
| Left / Right | run |
| A or Up | jump (hold for higher) |
| B (hold) | sprint |

- Stomp beetles, bump gem blocks, collect coins (100 = extra life), avoid spikes and pits.
  There's a checkpoint halfway.
- Feels tight: acceleration and friction, variable jump height, a short grace period to jump
  after leaving a ledge, and jumps pressed just before landing still count.

---

## City Heist
*Volume 1 · `src/07_heist.ts` · top-down open-world crime*

<img src="screenshots/heist.png" width="320">

Steal cars and deliver them to the green garage for cash, without getting wasted or busted.

| On foot | | In a car | |
|---|---|---|---|
| D-pad | walk | Up / Down | gas / brake-reverse |
| A | shoot | Left / Right | steer |
| B | steal or enter the nearest car | A | shoot ahead |
| | | B | get out (when slow) |

- Crimes raise your **wanted stars (1–5)**: more police cars, and cops on foot who shoot and
  can arrest you (**BUSTED**). Stay out of police sight for a while to lose a star.
- Running out of health is **WASTED**. Either way you respawn and lose some of your cash.
- A green arrow points to the garage when it's off-screen.

**How it's built:** the city is a 42 × 42 tile grid in a Buffer; cars are pre-rotated to 16
angles at load; traffic follows right-hand lanes with a simple grid rule; the police share one
flow field; distant cars and people are recycled around the player.

---

## Fist Clash
*Volume 2 · `src/08_fist.ts` · 1-on-1 fighting*

<img src="screenshots/fist.png" width="320">

Best of three rounds. Beat four rivals (Raza, Tora, Vex and Kage) to become champion.

| Control | Action |
|---|---|
| Left / Right | walk; hold **away** from the opponent to block |
| Up / Down | jump / crouch |
| A / B | punch / kick |
| Crouch + A / B | low punch / sweep (knock-down) |
| A or B in the air | jump attacks |
| Down, Down-Forward, Forward + A | **Ki Blast** (projectile) |
| Forward, Down, Down-Forward + A | **Rising Strike** (anti-air, invincible start-up) |

- Low attacks must be blocked crouching; jump attacks must be blocked standing.
- The computer blocks and counters better with each rival.

**How it's built:** fighters are drawn from about 12 rectangles per pose, so new colour
schemes cost nothing; frame data and hitboxes live in flash tables.

---

## Iron Storm
*Volume 2 · `src/09_iron.ts` · run-and-gun commando*

<img src="screenshots/iron.png" width="320">

Fight through the jungle to the fortress and destroy its core.

| Control | Action |
|---|---|
| Left / Right | run |
| B | jump (Down + B drops through bridges) |
| A (hold) | shoot |
| Up / Up + side | aim up / diagonally |
| Down | go prone (aims diagonally down in the air) |

- Shoot the flying pods for weapons: **M** machine gun, **S** spread shot.
- One hit costs a life; you get an extra life every 20,000 points.

---

## Night Hunter
*Volume 2 · `src/10_night.ts` · gothic whip action*

<img src="screenshots/night.png" width="320">

Whip your way through the castle and defeat the **Night Wyrm** at the end of every stage.

| Control | Action |
|---|---|
| Left / Right | walk |
| Down | crouch |
| B | jump: a committed arc, so choose your direction before you leave the ground |
| A | crack the whip |
| Up + A | throw your sub-weapon (dagger or axe, 1 heart each) |

- Whip candles for hearts, money bags, sub-weapons and a longer chain whip.
  Whip cracked blocks for meat.
- Getting hit knocks you back, so watch for pits. Each stage has a 300-second timer.

---

## Crystal Saga
*Volume 2 · `src/11_saga.ts` · turn-based fantasy RPG with active-time battles*

<p>
<img src="screenshots/saga.png" width="240">
<img src="screenshots/saga_battle.png" width="240">
<img src="screenshots/saga_menu.png" width="240">
</p>

Explore the island, clear the **cave** in the east, then climb the sealed **tower** in the
north-west and defeat the **Void King**.

| Where | Control | Action |
|---|---|---|
| Map | D-pad | walk |
| Map | B | party status |
| Battle | Up / Down, A, B | choose a command, confirm, go back |

- **Party:** Arin the knight (Power strike), Lyra the mage (Fire, Ice, Bolt) and Bram the
  cleric (Cure, Life, Cura). Spells unlock as they level up.
- **Battles:** gauges fill by speed, and time waits while you choose. Enemies have elemental
  weaknesses (double damage).
- **Town:** the inn (10 G) heals everyone and is where you restart if the party falls. The
  shop sells Potions, Ethers and Phoenix feathers.
- The meadows are safe to level in. The east hills are harder, and the dark woods near the
  tower are for strong parties.

---

## Dash Rush
*Volume 2 · `src/12_dash.ts` · high-speed momentum runner*

<img src="screenshots/dash.png" width="320">

Build speed on the hills and reach the goal sign. The faster you finish, the bigger the bonus.

| Control | Action |
|---|---|
| Left / Right | run (momentum builds downhill) |
| A | jump (hold for higher) |
| Down while running | roll |
| Down while still, tap A, release Down | spin dash |

- Jump or roll into drones to smash them.
- Getting hit scatters your sparks, which you can grab back; a hit with no sparks costs a
  life. 100 sparks = 1-UP.
- Springs and arrow pads launch you; ramps throw you into the air.

**How it's built:** the ground is a height-map, one byte per 2-pixel column, so slopes,
angles and landing are a single lookup; the terrain renders as 2 fill rectangles per column.
