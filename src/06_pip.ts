
// ============================================================
//  GAME 6: PIP'S QUEST - side-scrolling platformer
//   Left/Right run, A or Up jump (hold for higher), jump again in the
//   air for a DOUBLE JUMP, B hold to sprint.
//   Stomp beetles, hoppers and bats (not the spiky shells!), collect
//   coins (100 = extra life), bump gem blocks (some hold hearts),
//   bounce on springs, ride moving platforms, reach the flag.
//   Five worlds rotate: GRASSLAND, DESERT, CAVE, SNOWFIELD, CASTLE.
//   Levels are built from set pieces (staircases, platform hops, wide
//   gaps and tall walls that need the double jump, spring towers...).
//
//  Feel: acceleration + friction, variable jump height, coyote time
//  (jump just after leaving a ledge), jump buffering (press just
//  before landing), smooth look-ahead camera, sub-stepped collision.
//
//  Tech: only on-screen tiles are drawn (21x15 max), backgrounds are
//  pre-rendered strips scrolled for parallax, deterministic level PRNG.
// ============================================================
namespace Pip {
    const TS = 8
    const LH = 15
    const VW = 160
    // tiles
    const T_GRASS = 1
    const T_DIRT = 2
    const T_STONE = 3
    const T_GEM = 4
    const T_USED = 5
    const T_SPIKE = 6
    const T_COIN = 7
    const T_POLE = 8
    const T_FLAG = 9
    const T_BUSH = 10
    const T_SPRING = 11
    const WNAME = ["GRASSLAND", "DESERT", "CAVE", "SNOWFIELD", "CASTLE"]
    // per world: sky, ground top, ground top dark, dirt, dirt dark, block, block dark, far hills, near hills, deco
    const WCOL = hex`0900070006000e000d000d000e000600070007000d000500040004000e000b000c000e00040007000f000b000c000c000f000b000c000c000f00090008000100090009000800010009000900010006000a000b000c000c000f000b000c000c000f000400`
    // physics (px, s)
    const ACC = 520
    const ACC_AIR = 340
    const FRICTION = 700
    const RUN = 78
    const SPRINT = 118
    const GRAV = 1000
    const JUMP_V = 285
    const JUMP_CUT = 110
    const MAX_FALL = 300
    const COYOTE = 0.09
    const BUFFER = 0.11
    const PW = 6
    const PH = 8

    class Bug {
        x: number
        y: number
        vx: number
        vy: number
        dead: number
        flat: boolean
        kind: number            // 0 beetle, 1 hopper, 2 bat, 3 spiky shell
        t: number
        constructor(x: number, y: number, k: number) { this.x = x; this.y = y; this.vx = -22; this.vy = 0; this.dead = 0; this.flat = false; this.kind = k; this.t = Math.random() * 2 }
    }
    class Part {
        x: number
        y: number
        vx: number
        vy: number
        life: number
        c: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0; this.c = 1 }
    }

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let coin2: Image = null
    let heroR: Image[] = []      // idle, run1, run2, jump
    let heroL: Image[] = []
    let bugImg: Image[] = []
    let bugFlat: Image = null
    let heartImg: Image = null
    let hillsFar: Image = null
    let hillsNear: Image = null
    let cloudImg: Image = null
    let bugs: Bug[] = []
    let parts: Part[] = []
    let mpX: number[] = []          // moving platforms: base x, range, y, width (px)
    let mpR: number[] = []
    let mpY: number[] = []
    let mpW: number[] = []
    let mpT = 0
    let onMP = -1
    let world = 0
    let canDouble = false
    let flipT = 0
    let boost = false               // spring launch: the jump-height cut is off until the peak
    let coinsAt = 0                 // coins and score when the level started (restored on death)
    let scoreAt = 0
    let bugImgs: Image[] = []       // hopper x2, bat x2, spiky x2

    // player
    let x = 0
    let y = 0
    let vx = 0
    let vy = 0
    let onGround = false
    let coyote = 0
    let jumpBuf = 0
    let jumpHeld = false
    let facing = 1
    let hp = 3
    let inv = 0
    let animT = 0
    // run
    let lives = 3
    let coins = 0
    let score = 0
    let level = 1
    let camX = 0
    let checkX = 0
    let flagX = 0
    let state = 0      // 0 play, 1 dying, 2 level clear, 3 game over, 4 intro
    let stateT = 0
    let bumpT = 0
    let bumpI = -1
    let best = 0
    let isNew = false
    let seed = 1
    let last = 0

    // ---------- deterministic PRNG so a level is the same every attempt ----------
    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number {
        return a + Math.floor(rnd() * (b - a + 1))
    }

    // ---------- assets ----------
    function wc(i: number): number { return OS.rd(WCOL, world * 10 + i) }

    function buildAssets() {
        coin2 = img`
. . . 5 5 . . .
. . 5 4 4 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 4 5 . .
. . . 5 5 . . .
`
        const body = ["...44...", "..4444..", ".44441f4", ".4444444", ".7777744", ".441114.", "..4114.."]
        heroR = [
            OS.pic(body.concat(["..f..f.."])),
            OS.pic(body.concat(["..f...f."])),
            OS.pic(body.concat(["...ff..."])),
            img`
. . . 4 4 . . .
. . 4 4 4 4 . .
. 4 4 4 4 1 f 4
. 4 4 4 4 4 4 4
7 7 7 7 7 7 4 4
. 4 4 1 1 1 4 .
. f 4 1 1 4 f .
. . . . . . . .
`
        ]
        heroL = []
        for (const im of heroR) { const c = im.clone(); c.flipX(); heroL.push(c) }
        bugImg = [
            img`
. . a a a a . .
. a a a a a a .
a a 1 a a 1 a a
a a f a a f a a
a a a a a a a a
. f . f f . f .
`,
            img`
. . a a a a . .
. a a a a a a .
a a 1 a a 1 a a
a a f a a f a a
a a a a a a a a
f . . f f . . f
`
        ]
        bugImgs = [
            img`
. . . . . . . .
. 7 7 . . 7 7 .
7 f 7 7 7 7 f 7
7 7 7 7 7 7 7 7
. 7 7 7 7 7 7 .
7 . 7 . . 7 . 7
`,
            img`
. 7 7 . . 7 7 .
7 f 7 7 7 7 f 7
7 7 7 7 7 7 7 7
. 7 7 7 7 7 7 .
7 . . . . . . 7
. . . . . . . .
`,
            img`
c . . . . . . c
c c . c c . c c
. c c 2 2 c c .
. . c c c c . .
. . . c c . . .
. . . . . . . .
`,
            img`
. . . . . . . .
. . . c c . . .
c c c 2 2 c c c
c . c c c c . c
. . . c c . . .
. . . . . . . .
`,
            img`
. 1 . 1 . 1 . .
1 2 2 2 2 2 1 .
2 2 4 2 4 2 2 .
2 2 2 2 2 2 2 2
2 2 2 2 2 2 2 .
. f . . f . . .
`,
            img`
. . 1 . 1 . 1 .
. 1 2 2 2 2 2 1
. 2 2 4 2 4 2 2
2 2 2 2 2 2 2 2
. 2 2 2 2 2 2 2
. . . f . . f .
`
        ]
        bugFlat = img`
a a a a a a a a
a 1 a a a a 1 a
f f f f f f f f
`
        heartImg = img`
. 2 2 . 2 2 .
2 2 2 2 2 2 2
2 2 2 2 2 2 2
. 2 2 2 2 2 .
. . 2 2 2 . .
. . . 2 . . .
`
        cloudImg = img`
. . . . 1 1 1 1 . . . . . .
. . 1 1 1 1 1 1 1 1 . 1 1 .
. 1 1 1 1 1 1 1 1 1 1 1 1 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1
. 1 1 1 1 1 1 1 1 1 1 1 1 .
`
        for (let i = 0; i < 28; i++) parts.push(new Part())
    }

    // tiles, hills and decorations in the current world's colours
    function buildWorldArt() {
        const top = wc(1), topD = wc(2), dirt = wc(3), dirtD = wc(4), blk = wc(5), blkD = wc(6)
        const g = image.create(8, 8)
        g.fill(dirt)
        g.fillRect(0, 0, 8, 3, top); g.fillRect(0, 3, 8, 1, topD)
        g.setPixel(1, 3, top); g.setPixel(5, 3, top); g.setPixel(2, 5, dirtD); g.setPixel(6, 6, dirtD)
        if (world == 3) { g.fillRect(0, 0, 8, 2, 1); g.setPixel(3, 2, 1) }       // snow cap
        const d = image.create(8, 8)
        d.fill(dirt)
        d.setPixel(2, 1, dirtD); d.setPixel(6, 2, dirtD); d.setPixel(1, 5, dirtD); d.setPixel(5, 6, dirtD)
        if (world == 4) { d.fillRect(0, 3, 8, 1, dirtD); d.fillRect(3, 0, 1, 3, dirtD); d.fillRect(7, 4, 1, 4, dirtD) }   // brickwork
        const st = image.create(8, 8)
        st.fill(blk)
        st.drawRect(0, 0, 8, 8, blkD)
        st.fillRect(1, 1, 5, 1, 1); st.fillRect(1, 1, 1, 5, 1)
        const spring = img`
. . . . . . . .
. . . . . . . .
2 2 2 2 2 2 2 2
2 . 1 . . 1 . 2
. e . . . . e .
. . e . . e . .
. e . . . . e .
b b b b b b b b
`
        let deco: Image = null
        if (world == 0) deco = img`
. . . . . . . .
. . . . . . . .
. . . . . . . .
. . 7 7 7 . . .
. 7 7 6 7 7 . .
7 7 7 7 6 7 7 .
7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7
`
        else if (world == 1) deco = img`
. . . 7 . . . .
. . . 7 7 . . .
7 . . 7 7 . . .
7 7 . 7 7 . 7 .
. 7 7 7 7 . 7 .
. . . 7 7 7 7 .
. . . 7 7 . . .
. . . 7 7 . . .
`
        else if (world == 2) deco = img`
. . . . . . . .
. . . . . . . .
. . . 9 . . . .
. . 9 9 9 . . .
. . 9 1 9 . . .
. 9 9 9 9 9 . .
. 9 1 9 9 9 . .
9 9 9 9 9 9 9 .
`
        else if (world == 3) deco = img`
. . . 6 . . . .
. . 6 6 6 . . .
. 6 6 6 6 6 . .
. . 6 6 6 . . .
. 6 6 6 6 6 . .
6 6 6 6 6 6 6 .
. . . e . . . .
. . . e . . . .
`
        else deco = img`
. . . 4 . . . .
. . 4 2 4 . . .
. . 4 2 4 . . .
. . . 2 . . . .
. . e e e . . .
. . . e . . . .
. . . e . . . .
. . e e e . . .
`
        tileImg = [null, g, d, st,
            img`
4 4 4 4 4 4 4 4
4 5 5 5 5 5 5 4
4 5 5 1 1 5 5 4
4 5 1 1 1 1 5 4
4 5 5 1 1 5 5 4
4 5 5 5 5 5 5 4
4 5 5 5 5 5 5 4
4 4 4 4 4 4 4 4
`,
            img`
e e e e e e e e
e d d d d d d e
e d e e e e d e
e d e e e e d e
e d e e e e d e
e d e e e e d e
e d d d d d d e
e e e e e e e e
`,
            img`
. . . . . . . .
. . . . . . . .
. . 1 . . . 1 .
. . 1 . . . 1 .
. 1 1 1 . 1 1 1
. 1 1 1 . 1 1 1
1 1 1 1 1 1 1 1
b b b b b b b b
`,
            img`
. . 5 5 5 5 . .
. 5 5 4 4 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 5 4 4 5 5 .
. . 5 5 5 5 . .
`,
            img`
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
`,
            img`
. . . 5 5 . . .
. . 5 4 4 5 . .
. . . 1 2 2 2 .
. . . 1 2 2 2 2
. . . 1 2 2 2 2
. . . 1 2 2 2 .
. . . 1 2 2 . .
. . . 1 b . . .
`,
            deco, spring
        ]
        hillsFar = image.create(VW, 40)
        hillsNear = image.create(VW, 30)
        for (let i = 0; i < VW; i++) {
            const a = i * 6.2832 / VW
            let h1 = Math.floor(22 + 8 * Math.sin(a * 2) + 4 * Math.sin(a * 5 + 1))
            let h2 = Math.floor(14 + 6 * Math.sin(a * 3 + 2) + 3 * Math.sin(a * 7))
            if (world == 1) { h1 = Math.max(0, 30 - Math.abs((i % 64) - 32)) ; h2 = Math.floor(10 + 5 * Math.sin(a * 2)) }        // pyramids + dunes
            if (world == 4) { h1 = (i % 40) < 12 ? 34 : 20; if ((i % 40) < 12 && i % 4 == 0) h1 = 37 }                         // castle towers
            hillsFar.fillRect(i, 40 - h1, 1, h1, wc(7))
            hillsNear.fillRect(i, 30 - h2, 1, h2, wc(8))
            if ((i * 7) % 11 == 0) hillsNear.setPixel(i, 30 - h2 + 3, wc(7))
            if (world == 3 && h1 > 26) hillsFar.fillRect(i, 40 - h1, 1, 3, 1)
        }
        if (world == 2) {                     // cave: stalactites hang from the top instead of clouds
            cloudImg = image.create(40, 20)
            for (let k = 0; k < 6; k++) { const x = k * 7 + 2; const h = 6 + (k * 5) % 12; for (let y = 0; y < h; y++) cloudImg.fillRect(x + (y >> 2), y, Math.max(1, 5 - (y >> 1)), 1, 12) }
        } else cloudImg = img`
. . . . 1 1 1 1 . . . . . .
. . 1 1 1 1 1 1 1 1 . 1 1 .
. 1 1 1 1 1 1 1 1 1 1 1 1 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1
. 1 1 1 1 1 1 1 1 1 1 1 1 .
`
    }

    // ---------- level generation ----------
    function setT(tx: number, ty: number, t: number) {
        if (tx < 0 || ty < 0 || tx >= LW || ty >= LH) return
        tiles[ty * LW + tx] = t
    }
    function getT(tx: number, ty: number): number {
        if (tx < 0 || tx >= LW) return T_STONE
        if (ty < 0 || ty >= LH) return 0
        return tiles[ty * LW + tx]
    }
    function solidT(t: number): boolean {
        return t >= T_GRASS && t <= T_USED
    }
    function groundAt(tx: number): number {
        for (let ty = 0; ty < LH; ty++) if (solidT(getT(tx, ty))) return ty
        return LH
    }
    function column(tx: number, h: number) {
        for (let yy = LH - h; yy < LH; yy++) setT(tx, yy, yy == LH - h ? T_GRASS : T_DIRT)
    }

    // levels are strings of set pieces; each piece writes its columns and returns the new ground height
    function generate() {
        world = (level - 1) % 5
        seed = level * 7919 + 17
        LW = Math.min(170 + level * 20, 320)
        tiles = Buffer.create(LW * LH)
        bugs = []
        mpX = []; mpR = []; mpY = []; mpW = []
        const hard = Math.min(level, 8)
        let tx = 0
        let h = 3
        while (tx < LW) {
            if (tx < 14) { for (let k = 0; k < 14; k++) column(k, 3); tx = 14; continue }
            if (tx > LW - 20) { while (tx < LW) { column(tx, h); tx++ } break }
            let r = rint(0, 9)
            if (level == 1 && (r == 5 || r == 7) && rnd() < 0.6) r = 0     // world 1-1 is gentle: fewer pits
            const sx = tx
            if (r <= 2) {                                 // flat run with an enemy and maybe a block row
                const len = rint(6, 10)
                for (let k = 0; k < len; k++) { column(tx + k, h); if (rnd() < 0.12) setT(tx + k, LH - h - 1, T_BUSH) }
                if (rnd() < 0.55 && LH - h - 4 > 2) {
                    const px = tx + rint(1, 3)
                    for (let k = 0; k < 4; k++) { setT(px + k, LH - h - 4, rnd() < 0.35 ? T_GEM : T_STONE); if (rnd() < 0.5) setT(px + k, LH - h - 5, T_COIN) }
                }
                spawnBug(tx + rint(2, len - 2), LH - h - 1, hard)
                tx += len
            } else if (r == 3) {                          // staircase up then down
                const steps = rint(3, 4)
                for (let k = 0; k < steps; k++) { column(tx, h + k); column(tx + 1, h + k); tx += 2 }
                for (let k = 0; k < 3; k++) setT(tx - 2 + k, LH - h - steps - 2, T_COIN)
                for (let k = steps - 1; k >= 0; k--) { column(tx, h + k); column(tx + 1, h + k); tx += 2 }
            } else if (r == 4) {                          // gap: wide ones need the double jump
                const g = level == 1 ? rint(2, 3) : rint(3, 5)
                for (let k = 0; k < g; k++) setT(tx + k, LH - h - 3 - (k > 0 && k < g - 1 ? 1 : 0), T_COIN)
                tx += g
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 5) {                          // floating platform hops over a long pit
                const n = rint(2, 3)
                for (let k = 0; k < n; k++) {
                    const py = LH - h - rint(1, 3)
                    for (let j = 0; j < 3; j++) { setT(tx + 2 + j, py, T_STONE); setT(tx + 2 + j, py - 1, j == 1 ? T_COIN : 0) }
                    if (k == 1 && hard > 3) bugs.push(new Bug((tx + 3) * TS, (py - 1) * TS, 2))
                    tx += 5
                }
                tx += 1
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 6 && level > 1) {             // tall wall: double jump over it
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
                const wallH = Math.min(LH - 4, h + 4)
                column(tx, wallH); column(tx + 1, wallH)
                setT(tx, LH - wallH - 2, T_COIN); setT(tx + 1, LH - wallH - 2, T_COIN)
                tx += 2
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 7) {                          // moving platform across a pit
                for (let k = 0; k < 2; k++) column(tx + k, h)
                tx += 2
                const span = rint(6, 8)
                mpX.push((tx + 1) * TS); mpR.push((span - 4) * TS); mpY.push((LH - h - 1) * TS); mpW.push(24)
                for (let k = 1; k < span - 1; k += 2) setT(tx + k, LH - h - 4, T_COIN)
                tx += span
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 8) {                          // spring up to a high ledge with coins
                for (let k = 0; k < 6; k++) column(tx + k, h)
                setT(tx + 2, LH - h - 1, T_SPRING)
                const ly = Math.max(2, LH - h - 8)
                for (let k = 0; k < 5; k++) { setT(tx + 4 + k, ly, T_STONE); setT(tx + 4 + k, ly - 1, T_COIN) }
                tx += 6
                for (let k = 0; k < 4; k++) column(tx + k, h)
                tx += 4
            } else {                                      // new ground height, spikes on harder levels
                h = Math.max(2, Math.min(6, h + rint(-2, 2)))
                const len = rint(5, 8)
                for (let k = 0; k < len; k++) column(tx + k, h)
                if (level > 1 && rnd() < 0.3 + hard * 0.04) setT(tx + rint(2, len - 2), LH - h - 1, T_SPIKE)
                else spawnBug(tx + rint(1, len - 2), LH - h - 1, hard)
                tx += len
            }
            if (tx == sx) tx++
        }
        flagX = LW - 9
        const gy = groundAt(flagX)
        for (let k = 1; k <= 7; k++) setT(flagX, gy - k, k == 7 ? T_FLAG : T_POLE)
    }

    function spawnBug(tx: number, ty: number, hard: number) {
        if (rnd() > 0.45 + hard * 0.05) return
        let k = 0
        const r = rnd()
        if (hard >= 3 && r < 0.25) k = 1
        else if (hard >= 5 && r < 0.4) k = 3
        else if ((world == 2 || world == 4) && r < 0.6) k = 2
        const b = new Bug(tx * TS, ty * TS - (k == 2 ? 16 : 0), k)
        bugs.push(b)
    }

    // ---------- collision ----------
    function solidAt(px: number, py: number): boolean {
        return solidT(getT(Math.floor(px / TS), Math.floor(py / TS)))
    }

    function moveX(dx: number) {
        x += dx
        if (dx > 0) {
            if (solidAt(x + PW - 1, y) || solidAt(x + PW - 1, y + PH - 1) || solidAt(x + PW - 1, y + PH / 2)) {
                x = Math.floor((x + PW - 1) / TS) * TS - PW
                vx = 0
            }
        } else if (dx < 0) {
            if (solidAt(x, y) || solidAt(x, y + PH - 1) || solidAt(x, y + PH / 2)) {
                x = (Math.floor(x / TS) + 1) * TS
                vx = 0
            }
        }
    }

    function moveY(dy: number) {
        y += dy
        if (dy > 0) {
            if (solidAt(x + 1, y + PH) || solidAt(x + PW - 2, y + PH)) {
                y = Math.floor((y + PH) / TS) * TS - PH
                if (vy > 160) dust(x + PW / 2, y + PH, 3)
                vy = 0
                onGround = true
                return
            }
            for (let i = 0; i < mpX.length; i++) {
                const px = mpPos(i)
                const top = mpY[i]
                if (x + PW > px && x < px + mpW[i] && y + PH >= top && y + PH - dy <= top + 1) {
                    y = top - PH
                    vy = 0
                    onGround = true
                    onMP = i
                    return
                }
            }
        } else if (dy < 0) {
            const lx = Math.floor((x + 1) / TS)
            const rx = Math.floor((x + PW - 2) / TS)
            const ty = Math.floor(y / TS)
            if (solidT(getT(lx, ty)) || solidT(getT(rx, ty))) {
                y = (ty + 1) * TS
                vy = 0
                const cx = Math.floor((x + PW / 2) / TS)
                bump(solidT(getT(cx, ty)) ? cx : (solidT(getT(lx, ty)) ? lx : rx), ty)
            }
        }
    }

    function mpPos(i: number): number {
        return mpX[i] + (Math.sin(mpT * 1.3 + i) + 1) * 0.5 * mpR[i]
    }

    function bump(tx: number, ty: number) {
        bumpT = 0.15
        bumpI = ty * LW + tx
        if (getT(tx, ty) == T_GEM) {
            setT(tx, ty, T_USED)
            if (hp < 3 && ((tx + ty) % 3 == 0)) { hp++; OS.toast("HEART +1"); music.baDing.play() }
            else { coins++; OS.blip(1300, 60) }
            score += 200
            sparkle(tx * TS + 4, ty * TS - 4, 5)
            checkCoins()
        } else OS.blip(160, 30)
        // bumping kills a beetle standing on top
        for (const b of bugs) {
            if (b.dead) continue
            if (Math.abs(b.x + 4 - (tx * TS + 4)) < 8 && Math.abs(b.y + 6 - ty * TS) < 3) { b.dead = 1; b.vy = -150; score += 100 }
        }
    }

    function checkCoins() {
        if (coins >= 100) { coins -= 100; lives++; music.powerUp.play() }
    }

    function dust(px: number, py: number, n: number) {
        for (const p of parts) {
            if (n <= 0) break
            if (p.life > 0) continue
            p.x = px; p.y = py; p.vx = (Math.random() - 0.5) * 40; p.vy = -Math.random() * 20; p.life = 0.3; p.c = 13
            n--
        }
    }
    function sparkle(px: number, py: number, n: number) {
        for (const p of parts) {
            if (n <= 0) break
            if (p.life > 0) continue
            p.x = px; p.y = py; p.vx = (Math.random() - 0.5) * 70; p.vy = -40 - Math.random() * 50; p.life = 0.5; p.c = 5
            n--
        }
    }

    function hurt() {
        if (inv > 0 || state != 0) return
        hp--
        inv = 1.3
        vy = -170
        vx = -facing * 60
        music.zapped.play()
        if (hp <= 0) die()
    }

    function die() {
        state = 1
        stateT = 1.6
        vy = -260
        music.wawawawaa.play()
    }

    function respawn() {
        x = checkX
        y = 0
        for (let yy = 0; yy < LH; yy++) if (solidAt(x + 2, yy * TS)) { y = yy * TS - PH - 1; break }
        vx = 0; vy = 0; hp = 3; inv = 1
        camX = Math.max(0, Math.min(LW * TS - VW, x - 60))
    }

    function startLevel() {
        generate()
        buildWorldArt()
        scene.setBackgroundColor(wc(0))
        checkX = 3 * TS
        coinsAt = coins
        scoreAt = score
        boost = false
        canDouble = false
        flipT = 0
        onMP = -1
        for (const p of parts) p.life = 0
        respawn()
        state = 4
        stateT = 1.6
    }

    function newGame(st: number[]) {
        lives = 3
        coins = 0
        score = 0
        level = 1
        if (st && st.length >= 4) { level = st[0]; lives = st[1]; coins = st[2]; score = st[3] }
        isNew = false
        best = OS.hiScore(5)
        startLevel()
    }

    // ---------- update ----------
    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.04, (now - last) / 1000))
        last = now
        animT += dt
        if (bumpT > 0) bumpT -= dt
        for (const p of parts) {
            if (p.life <= 0) continue
            p.life -= dt
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.vy += 300 * dt
        }

        if (state == 4) { stateT -= dt; if (stateT <= 0) state = 0; return }
        if (state == 3) return
        if (state == 1) {
            vy = Math.min(MAX_FALL, vy + GRAV * dt)
            y += vy * dt
            stateT -= dt
            if (stateT <= 0) {
                lives--
                if (lives < 0) {
                    state = 3
                    isNew = OS.submitScore(5, score)
                    best = OS.hiScore(5)
                } else {
                    // a lost life restarts this level from its beginning, as it was
                    coins = coinsAt
                    score = scoreAt
                    startLevel()
                }
            }
            return
        }
        if (state == 2) {
            stateT -= dt
            if (stateT <= 0) {
                level++
                startLevel()
                OS.saveLabel = "LEVEL " + level
                OS.save(true)
            }
            return
        }

        // ----- input -----
        let dir = 0
        if (controller.left.isPressed()) dir -= 1
        if (controller.right.isPressed()) dir += 1
        const jumpDown = controller.A.isPressed() || controller.up.isPressed()
        const top = controller.B.isPressed() ? SPRINT : RUN
        const pressed = jumpDown && !jumpHeld
        if (pressed) jumpBuf = BUFFER
        jumpHeld = jumpDown
        mpT += dt
        // ride the moving platform you stand on
        if (onMP >= 0) {
            const before = mpX[onMP] + (Math.sin((mpT - dt) * 1.3 + onMP) + 1) * 0.5 * mpR[onMP]
            moveX(mpPos(onMP) - before)
        }

        // ----- horizontal: accelerate, turn fast, brake with friction -----
        if (dir != 0) {
            facing = dir
            const a = onGround ? ACC : ACC_AIR
            const turning = vx * dir < 0
            vx += dir * a * (turning ? 1.8 : 1) * dt
            if (Math.abs(vx) > top) vx = vx > 0 ? Math.max(top, vx - FRICTION * dt) : Math.min(-top, vx + FRICTION * dt)
        } else if (onGround) {
            const f = FRICTION * dt
            vx = Math.abs(vx) <= f ? 0 : vx - (vx > 0 ? f : -f)
        }

        // ----- jumping: buffer + coyote + variable height -----
        if (onGround) { coyote = COYOTE; canDouble = true }
        else coyote -= dt
        if (jumpBuf > 0) jumpBuf -= dt
        if (jumpBuf > 0 && coyote > 0) {
            vy = -JUMP_V - Math.abs(vx) * 0.25
            onGround = false
            coyote = 0
            jumpBuf = 0
            OS.blip(520, 40)
        } else if (pressed && !onGround && coyote <= 0 && canDouble) {
            // double jump: a second, slightly weaker boost with a puff of air
            canDouble = false
            boost = false
            vy = -JUMP_V * 0.92
            jumpBuf = 0
            flipT = 0.35
            dust(x + PW / 2, y + PH, 5)
            OS.blip(780, 40)
        }
        if (flipT > 0) flipT -= dt
        if (vy >= 0) boost = false
        if (!jumpDown && !boost && vy < -JUMP_CUT) vy = -JUMP_CUT
        vy = Math.min(MAX_FALL, vy + GRAV * dt)

        // ----- move with sub-steps (never more than 3px at once) -----
        onGround = false
        onMP = -1
        let mx = vx * dt
        let my = vy * dt
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 3))
        for (let s = 0; s < steps; s++) {
            moveX(mx / steps)
            moveY(my / steps)
        }
        // the screen's left edge is a wall: no going back
        if (x < camX) { x = camX; if (vx < 0) vx = 0 }

        if (onGround && Math.abs(vx) > 1) animT += dt * Math.abs(vx) / 40

        // ----- tiles touched: coins, spikes, flag -----
        const tx0 = Math.floor(x / TS)
        const tx1 = Math.floor((x + PW - 1) / TS)
        const ty0 = Math.floor(y / TS)
        const ty1 = Math.floor((y + PH - 1) / TS)
        for (let ty = ty0; ty <= ty1; ty++)
            for (let tx = tx0; tx <= tx1; tx++) {
                const t = getT(tx, ty)
                if (t == T_COIN) {
                    setT(tx, ty, 0)
                    coins++
                    score += 50
                    sparkle(tx * TS + 4, ty * TS + 4, 3)
                    OS.blip(1500, 30)
                    checkCoins()
                } else if (t == T_SPIKE) {
                    if (y + PH - 1 >= ty * TS + 3) hurt()
                } else if (t == T_SPRING) {
                    if (vy >= 0 && y + PH - 1 >= ty * TS + 2) {
                        y = ty * TS + 2 - PH
                        vy = -JUMP_V * 1.55
                        boost = true
                        onGround = false
                        coyote = 0
                        jumpBuf = 0
                        canDouble = true
                        bumpT = 0.15; bumpI = ty * LW + tx
                        dust(x + PW / 2, y + PH, 4)
                        OS.blip(900, 60)
                    }
                } else if (t == T_POLE || t == T_FLAG) {
                    if (state == 0) {
                        state = 2
                        stateT = 2.2
                        score += 1000 + Math.max(0, (LH - ty) * 100)
                        music.powerUp.play()
                    }
                }
            }
        if (y > LH * TS + 8) die()

        // ----- beetles -----
        for (let i = bugs.length - 1; i >= 0; i--) {
            const b = bugs[i]
            if (b.x < camX - 24) { bugs.removeAt(i); continue }   // left behind the wall
            if (Math.abs(b.x - x) > 200) continue        // asleep off-screen
            if (b.dead) {
                b.dead += dt
                if (!b.flat) {          // knocked off: tumble out of the level
                    b.vy += GRAV * dt
                    b.y += b.vy * dt
                }
                if (b.dead > 2) bugs.removeAt(i)
                continue
            }
            b.t += dt
            if (b.kind == 2) {                       // bat: swoops in a wave
                if (b.vy == 0) b.vy = b.y
                b.x += b.vx * 0.8 * dt
                b.y = b.vy + Math.sin(b.t * 3) * 12
                if (b.t > 4) { b.t = 0; b.vx = -b.vx }
            } else {
                b.vy = Math.min(MAX_FALL, b.vy + GRAV * dt)
                let ny = b.y + b.vy * dt
                if (solidAt(b.x + 1, ny + 6) || solidAt(b.x + 6, ny + 6)) {
                    ny = Math.floor((ny + 6) / TS) * TS - 6
                    b.vy = 0
                    if (b.kind == 1 && b.t > 1.2) { b.t = 0; b.vy = -230 }       // hopper
                    // turn at walls and ledges
                    const ahead = b.vx > 0 ? b.x + 8 : b.x - 1
                    if (solidAt(ahead, ny + 2) || !solidAt(ahead, ny + 8) || getT(Math.floor(ahead / TS), Math.floor((ny + 2) / TS)) == T_SPIKE) b.vx = -b.vx
                }
                b.y = ny
                b.x += b.vx * dt * (b.kind == 3 ? 0.7 : 1)
            }
            if (b.y > LH * TS + 8) { bugs.removeAt(i); continue }
            // player contact
            if (x + PW > b.x + 1 && x < b.x + 7 && y + PH > b.y + 1 && y < b.y + 6) {
                if (vy > 0 && y + PH - b.y < 7 && b.kind != 3) {
                    b.dead = 1
                    b.flat = b.kind == 0
                    vy = jumpDown ? -JUMP_V : -190
                    score += 100
                    dust(b.x + 4, b.y + 4, 4)
                    OS.blip(300, 60)
                } else hurt()
            }
        }
        if (inv > 0) inv -= dt

        // ----- camera: look ahead in the facing direction, eased -----
        // ----- camera: eased look-ahead, but it only ever scrolls forward -----
        const target = Math.max(0, Math.min(LW * TS - VW, x + 22 - VW / 2))
        if (target > camX) camX += (target - camX) * Math.min(1, dt * 5)
    }

    // ---------- render ----------
    function render(t: Image) {
        const cx = Math.floor(camX)
        t.fill(wc(0))
        if (world == 2) t.fillRect(0, 0, VW, 30, 12)
        if (world == 4) t.fillCircle(30, 22, 9, 13)
        // parallax
        const cOff = Math.floor(cx * 0.15) % 200
        for (let k = 0; k < 3; k++) t.drawTransparentImage(cloudImg, ((k * 70 - cOff) % 210 + 210) % 210 - 30, world == 2 ? 0 : 12 + k * 7)
        if (world == 3) for (let k = 0; k < 16; k++) t.setPixel((k * 41 + Math.idiv(control.millis(), 30 + k)) % VW, (k * 29 + Math.idiv(control.millis(), 20 + k * 2)) % 110, 1)
        const f = Math.floor(cx * 0.3) % VW
        t.drawTransparentImage(hillsFar, -f, 60)
        t.drawTransparentImage(hillsFar, VW - f, 60)
        const n = Math.floor(cx * 0.55) % VW
        t.drawTransparentImage(hillsNear, -n, 80)
        t.drawTransparentImage(hillsNear, VW - n, 80)
        t.fillRect(0, 110, VW, 10, wc(8))
        if (world == 4) {                         // lava glows in the castle pits
            const ph = Math.floor(control.millis() / 150) % 4
            t.fillRect(0, 114, VW, 6, 2)
            for (let k = 0; k < VW; k += 8) t.fillRect(k + ph * 2, 114, 3, 1, 4)
        }

        // tiles on screen only
        const tx0 = cx >> 3
        const ox = cx & 7
        const coinFrame = Math.floor(animT * 5) % 2 == 0
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            for (let ty = 0; ty < LH; ty++) {
                const id = tiles[ty * LW + wx]
                if (!id) continue
                const im = id == T_COIN && !coinFrame ? coin2 : tileImg[id]
                const lift = bumpT > 0 && bumpI == ty * LW + wx ? -2 : 0
                t.drawTransparentImage(im, tx * TS - ox, ty * TS + lift)
            }
        }
        // moving platforms
        for (let i = 0; i < mpX.length; i++) {
            const px = Math.floor(mpPos(i)) - cx
            if (px > VW || px + mpW[i] < 0) continue
            t.fillRect(px, mpY[i], mpW[i], 5, wc(5))
            t.fillRect(px, mpY[i], mpW[i], 1, 1)
            t.fillRect(px, mpY[i] + 4, mpW[i], 1, wc(6))
        }
        // enemies
        for (const b of bugs) {
            const sx = Math.floor(b.x) - cx
            if (sx < -8 || sx > VW) continue
            const fr = Math.floor(animT * 6) % 2
            let im = bugImg[fr]
            if (b.kind > 0) im = bugImgs[(b.kind - 1) * 2 + fr]
            if (b.dead) {
                if (b.flat) t.drawTransparentImage(bugFlat, sx, Math.floor(b.y) + 3)
                else t.drawTransparentImage(im, sx, Math.floor(b.y))
            } else t.drawTransparentImage(im, sx, Math.floor(b.y))
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y), p.c)

        // hero
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0)) {
            let fr = 0
            if (state == 1 || !onGround) fr = 3
            else if (Math.abs(vx) > 5) fr = 1 + Math.floor(animT * 2) % 2
            let im = facing > 0 ? heroR[fr] : heroL[fr]
            if (flipT > 0 && Math.floor(flipT * 12) % 2 == 0) im = facing > 0 ? heroL[3] : heroR[3]   // double-jump twirl
            t.drawTransparentImage(im, Math.floor(x) - cx - 1, Math.floor(y))
        }

        // HUD
        for (let i = 0; i < 3; i++) {
            if (i < hp) t.drawTransparentImage(heartImg, 3 + i * 9, 3)
            else t.drawRect(3 + i * 9, 3, 7, 6, 2)
        }
        t.drawTransparentImage(tileImg[T_COIN], 34, 2)
        OS.shadow(t, "x" + coins, 43, 3, 1, 15, image.font5)
        OS.shadow(t, "" + score, 74, 3, 1, 15, image.font5)
        OS.shadow(t, "L" + level + " x" + Math.max(0, lives), 124, 3, 1, 15, image.font5)

        if (state == 4) {
            t.fillRect(30, 40, 100, 30, 15)
            t.drawRect(30, 40, 100, 30, 5)
            OS.center(t, "LEVEL " + level, 44, 5, image.font8)
            OS.center(t, WNAME[world], 55, 1, image.font5)
            OS.center(t, "LIVES " + lives, 62, 11, image.font5)
        }
        if (state == 2) OS.center(t, "LEVEL CLEAR!", 40, Math.floor(stateT * 6) % 2 == 0 ? 5 : 1, image.font8)
        if (state == 3) {
            OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 5)
            OS.center(t, "RETRY = LEVEL " + level, 69, 5, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(9)
        buildAssets()
        newGame(OS.loadState())
        OS.onSave(function () {
            if (state == 1 || state == 3) return null          // not while dying
            OS.saveLabel = "LEVEL " + level
            return [level, Math.max(0, lives), coinsAt, scoreAt]
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state != 3) return
            // GAME OVER: try the same level again with fresh lives
            lives = 3
            coins = 0
            score = 0
            startLevel()
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) OS.toMenu() })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        return img`
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 5 5 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 4 5 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 5 5 9 9 9 9 9
9 9 9 9 9 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 1 f 9 9 9 9 e e e e e e e e 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 e d d d d d d e 9 9
9 9 9 9 7 7 7 7 7 7 9 9 9 9 e e e e e e e e 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 f 9 9 f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 f 9 9 f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
        `
    }

    OS.register(5, "PIP'S QUEST", "Platformer, 5 worlds", "ACTION", start, icon,
        "LEFT/RT=RUN;A / UP=JUMP (HOLD HIGH);JUMP AIR=DOUBLE JUMP;B HOLD=SPRINT;STOMP=BEETLE,HOP,BAT;SPIKY=DON'T STOMP!;HEAD BUMP=GEM BLOCKS;SPRING=SUPER BOUNCE;100 COINS=EXTRA LIFE;FLAG=LEVEL CLEAR;NO GOING BACK=SCREEN WALL;LOSE A LIFE=LEVEL RESTARTS")
}
