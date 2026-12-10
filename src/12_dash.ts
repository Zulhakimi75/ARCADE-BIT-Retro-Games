// ============================================================
//  GAME 12: DASH RUSH - high-speed momentum runner, 4 zones
//   Left/Right run (build speed, use the hills), A jump (hold = higher)
//   Down while running = roll, Down while still = crouch:
//   tap A to rev a SPIN DASH, let go of Down to launch.
//   Jump or roll into robots to smash them; chain smashes in the air
//   for bigger points. Item boxes show their prize: 10 SPARKS, SHIELD,
//   F speed shoes, I invincibility, 1-UP. Getting hit scatters your
//   sparks; no sparks = a life. The screen only scrolls forward.
//   Zones change every stage: GREEN HILLS, SUNSET CANYON (rolling
//   spike balls), NEON TECH (zappers, moving platforms), ICE CAP
//   (slippery). Every 3rd stage ends with a boss that attacks in
//   telegraphed patterns (bomb runs, dive slams with shockwaves) and
//   rests after each one: bounce on it 5 times. Faster at 2 hits left.
//
//  Tech: the ground is a height-map (one byte per 2 px column) so
//  slopes, angles and landing are a single lookup; momentum physics
//  uses ground speed along the slope; terrain renders as 16 px blocks
//  per 2 px column and the parallax layers are pre-rendered strips.
// ============================================================
namespace Dash {
    // zone palettes: 1 white | 2 red | 3 gold | 4 orange | 5 sky light | 6 sky deep | 7 ground top
    // 8 ground dark / far | 9 terrain A | 10 terrain B | 11 lime | 12 purple | 13 cream | 14 metal | 15 black
    const PALS = [
        hex`000000ffffffe83030ffd020ff802050c8f82878e058d0482c9030c878388a4a20a0f0709060d8e8e0a0707888101018`,
        hex`000000ffffffe83030ffd020ff8020ffb070c04830e09040904020d07040a04828a0f0709060d8e8e0a0707888101018`,
        hex`000000ffffffff3060ffd020ff802030286810103040e0ff283058586078384058a0f070c060e8e8e0a0909aa8080810`,
        hex`000000ffffffe83030ffd020ff8020c0e8ff70a8e0f0f8ff90b8d8a0d0f07090c8a0f0709060d8e8e0a0707888101018`
    ]
    const ZNAME = ["GREEN HILLS", "SUNSET CANYON", "NEON TECH", "ICE CAP"]
    const PIT = 255
    const ACC = 320
    const MAX = 430
    const SLOPE = 430
    const GRAV = 820
    const JUMP = 320
    const AIR_ACC = 230
    // thing kinds
    const K_SPARK = 0
    const K_SPRING = 1
    const K_PAD = 2
    const K_SPIKES = 3
    const K_CRAWL = 4
    const K_FLY = 5
    const K_LOST = 6
    const K_CHECK = 7
    const K_GOAL = 8
    const K_ROLLER = 9
    const K_ZAP = 10
    const K_BOX = 11
    const K_BOSS = 12
    const K_BOMB = 13
    const K_WAVE = 14             // boss shockwave running along the ground
    const ITEM = "+SFI1"          // box contents: 10 sparks, shield, fast shoes, invincible, 1-up
    const PSEQ = [1, 2, 2, 1, 2, 1]  // boss attack order: bomb run, dive slam (a combo of 6)

    class Thing {
        kind: number
        x: number; y: number; vx: number; vy: number; t: number; alive: boolean; a: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.alive = true; this.a = 0
        }
    }

    let LW = 0
    let H: Buffer = null                // surface y per 2 px column (PIT = no ground)
    let plats: number[] = []            // packed platforms: x, y, w, swing
    let things: Thing[] = []
    let far: Image = null
    let near: Image = null
    let clock: OS.Clock = null
    let pR: Image[] = []                // idle, run1, run2, run3, fast (facing right)
    let pL: Image[] = []
    let ballImg: Image[] = []

    // player
    let x = 40
    let y = 0
    let gs = 0
    let vx = 0
    let vy = 0
    let onGround = false
    let onPlat = -1
    let platDX = 0
    let ang = 0
    let face = 1
    let rolling = false
    let crouch = false
    let charge = 0
    let jumpHeld = false
    let inv = 0
    let shield = false
    let shoesT = 0
    let starT = 0
    let shake = 0
    // boss brain
    let bSt = 0                   // 0 hover, 1 bomb run, 2 dive slam, 4 rest (open), 5 exploding
    let bT = 0
    let bN = 0
    let bHit = 0
    let bTX = 0
    let bGY = 0
    let chain = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spinA = 0
    // game
    let camX = 0
    let camY = 60
    let stage = 1
    let zone = 0
    let lives = 3
    let sparks = 0
    let score = 0
    let time = 0
    let checkX = 40
    let goalX = 0
    let clearT = 0
    let over = false
    let best = 0
    let isNew = false
    let seed = 1
    let bossOn = false
    let boss: Thing = null
    let arenaL = 0
    let popT = 0
    let popS = ""
    let popX = 0
    let popY = 0

    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number { return a + Math.floor(rnd() * (b - a + 1)) }

    // ---------- terrain ----------
    function surf(px: number): number {
        const i = Math.floor(px / 2)
        if (i < 0) return H[0]
        if (i >= H.length) return H[H.length - 1]
        return H[i]
    }
    function angleAt(px: number): number {
        const a = surf(px - 4)
        const b = surf(px + 4)
        if (a == PIT || b == PIT) return 0
        return Math.atan2(b - a, 8)
    }
    function platX(p: number): number {
        return plats[p] + plats[p + 3] * Math.sin(time * 1.4 + p)
    }

    // item boxes decide their prize when placed, so you can see it
    function box(bx: number, by: number) {
        const b = new Thing(K_BOX, bx, by)
        const r = rnd()
        b.a = r < 0.35 ? 0 : (r < 0.58 ? 1 : (r < 0.76 ? 2 : (r < 0.92 ? 3 : 4)))
        things.push(b)
    }

    let gI = 0
    function put(v: number) {
        if (gI < H.length) { H[gI] = v; gI++ }
    }

    function generate() {
        zone = (stage - 1) % 4
        bossOn = stage % 3 == 0
        seed = stage * 4243 + 9
        LW = Math.min(3600 + stage * 500, 6400)
        H = Buffer.create(LW >> 1)
        things = []
        plats = []
        gI = 0
        let h = 150
        const n = H.length
        const tail = bossOn ? 260 : 120
        while (gI < n - tail) {
            const r = rnd()
            const len = rint(30, 90)
            const sx = gI * 2
            if (gI < 60 || r < 0.2) {                                    // flat with a spark row
                for (let k = 0; k < (gI < 60 ? 80 : len); k++) put(h)
                if (gI > 80) for (let k = 0; k < 5; k++) things.push(new Thing(K_SPARK, sx + 30 + k * 14, h - 12))
                if (gI > 120) {
                    const q = rnd()
                    if (q < 0.42 + stage * 0.03) things.push(new Thing(zone == 1 && rnd() < 0.5 ? K_ROLLER : K_CRAWL, sx + len, h))
                    else if (q < 0.62) things.push(new Thing(zone == 2 ? K_ZAP : K_SPIKES, sx + len, h))
                    else if (q < 0.74) box(sx + len - 20, h)
                }
            } else if (r < 0.42) {                                       // hill or valley
                const amp = rint(14, 36) * (rnd() < 0.5 ? -1 : 1)
                for (let k = 0; k < len * 2; k++) put(Math.max(70, Math.min(225, Math.round(h - amp * Math.sin(Math.PI * k / (len * 2))))))
                if (amp > 0) for (let k = 0; k < 4; k++) things.push(new Thing(K_SPARK, sx + len * 2 - 20 + k * 12, h - amp - 30 - k * 2))
                if (amp > 0 && rnd() < 0.5) { const f = new Thing(K_FLY, sx + len, h - amp - 34); f.a = f.y; things.push(f) }
                if (zone == 1 && amp < 0) things.push(new Thing(K_ROLLER, sx + 10, h))
            } else if (r < 0.58) {                                       // slope to a new level
                const nh = Math.max(80, Math.min(220, h + rint(-50, 50)))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                if (rnd() < 0.45) things.push(new Thing(K_CRAWL, sx + len, nh))
                h = nh
            } else if (r < 0.74) {                                       // launch ramp over a pit
                const rise = rint(14, 26)
                for (let k = 0; k < 30; k++) put(Math.round(h - rise * k / 30))
                const gap = rint(22, 34) + Math.min(16, stage * 3)
                const lx = gI * 2
                for (let k = 0; k < gap; k++) put(PIT)
                for (let k = 0; k < 7; k++) things.push(new Thing(K_SPARK, lx + 10 + k * gap * 2 / 7, h - rise - 26 - Math.round(20 * Math.sin(Math.PI * k / 6))))
                if (zone == 2 && gap > 24) { plats.push(lx + gap - 20); plats.push(h - rise - 6); plats.push(40); plats.push(gap - 8) }
                h = Math.min(220, h + rint(0, 20))
                for (let k = 0; k < 20; k++) put(h)
            } else if (r < 0.86) {                                       // spring up to a platform
                for (let k = 0; k < len; k++) put(h)
                things.push(new Thing(K_SPRING, sx + 20, h))
                const py = h - 70
                if (py > 30) {
                    plats.push(sx + 40); plats.push(py); plats.push(70); plats.push(zone == 2 ? 30 : 0)
                    for (let k = 0; k < 4; k++) things.push(new Thing(K_SPARK, sx + 50 + k * 14, py - 10))
                    if (rnd() < 0.5) box(sx + 100, py)
                    else { const f = new Thing(K_FLY, sx + 70, py - 26); f.a = py - 26; things.push(f) }
                }
            } else {                                                     // dash pad down a slope
                for (let k = 0; k < 20; k++) put(h)
                things.push(new Thing(K_PAD, sx + 16, h))
                const nh = Math.min(220, h + rint(20, 50))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                h = nh
                if (rnd() < 0.5) { const f = new Thing(K_FLY, sx + len, h - 40); f.a = h - 40; things.push(f) }
            }
        }
        while (gI < n) put(h)
        let cx = LW >> 1
        while (surf(cx) == PIT || surf(cx - 6) == PIT || surf(cx + 6) == PIT) cx += 8
        things.push(new Thing(K_CHECK, cx, surf(cx)))
        goalX = LW - 140
        things.push(new Thing(K_GOAL, goalX, h))
        boss = null
        if (bossOn) {
            arenaL = goalX - 170
            boss = new Thing(K_BOSS, arenaL + 110, h - 56)
            boss.a = 5
            bGY = h
            bSt = 0; bT = 0; bN = 0; bHit = 0
            things.push(boss)
        }
    }

    // ---------- art ----------
    // player frames: idle, run1, run2, run3, fast (facing right)
    const PRF: Image[] = [
    img`
        . . . . . . b b b b . . . . . .
        . . . . . b b b b b b b . . . .
        . . . 8 b b b b b b b b b . . .
        . . 8 8 b b b b e e e b b . . .
        . . . . b b b b e 1 e b b . . .
        . . . . b b b b b b b b b b . .
        . . . . . b b b b b d d . . . .
        . . . . 2 2 2 2 2 2 2 . . . . .
        . . 2 . b b b d d d b b . . . .
        . 2 . . b b b d d d b . b . . .
        . . . . b . b b b b b . . . . .
        . . . . . . b . . b . . . . . .
        . . . . . b b . . b b . . . . .
        . . . . . b b . . b b . . . . .
        . . . . 2 2 2 . . 2 2 2 . . . .
        . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . b b b b . . . . . .
        . . . . . b b b b b b b . . . .
        . . . 8 b b b b b b b b b . . .
        . . 8 8 b b b b e e e b b . . .
        . . . . b b b b e 1 e b b . . .
        . . . . b b b b b b b b b b . .
        . . . . . b b b b b d d . . . .
        . . . . 2 2 2 2 2 2 2 . . . . .
        . . 2 . b b b d d d b b . . . .
        . 2 . . b b b d d d b . b . . .
        . . . . b . b b b b b . . . . .
        . . . . . . b b . b b . . . . .
        . . . . . b b . . . b b . . . .
        . . . . b b . . . . . b 2 . . .
        . . . 2 2 2 . . . . . 2 2 . . .
        . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . b b b b . . . . . .
        . . . . . b b b b b b b . . . .
        . . . 8 b b b b b b b b b . . .
        . . 8 8 b b b b e e e b b . . .
        . . . . b b b b e 1 e b b . . .
        . . . . b b b b b b b b b b . .
        . . . . . b b b b b d d . . . .
        . . . . 2 2 2 2 2 2 2 . . . . .
        . . 2 . b b b d d d b b . . . .
        . 2 . . b b b d d d b . b . . .
        . . . . b . b b b b b . . . . .
        . . . . . . b b b b . . . . . .
        . . . . . . . b b . . . . . . .
        . . . . . . b b b . . . . . . .
        . . . . . . 2 2 2 . . . . . . .
        . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . b b b b . . . . . .
        . . . . . b b b b b b b . . . .
        . . . 8 b b b b b b b b b . . .
        . . 8 8 b b b b e e e b b . . .
        . . . . b b b b e 1 e b b . . .
        . . . . b b b b b b b b b b . .
        . . . . . b b b b b d d . . . .
        . . . . 2 2 2 2 2 2 2 . . . . .
        . . 2 . b b b d d d b b . . . .
        . 2 . . b b b d d d b . b . . .
        . . . . b . b b b b b . . . . .
        . . . . . . b b . b b . . . . .
        . . . . . . b b . . b b . . . .
        . . . . . 2 b b . . . b b . . .
        . . . . . 2 2 . . . 2 2 2 . . .
        . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . b b b b . . . . . .
        . . . . . b b b b b b b . . . .
        . . . 8 b b b b b b b b b . . .
        . . 8 8 b b b b e e e b b . . .
        . . . . b b b b e 1 e b b . . .
        . . . . b b b b b b b b b b . .
        . . . . . b b b b b d d . . . .
        . . . . 2 2 2 2 2 2 2 . . . . .
        . . 2 . b b b d d d b b . . . .
        . 2 . . b b b d d d b . b . . .
        . . . . b . b b b b b . . . . .
        . . . . . b b b b b b . . . . .
        . . . . b . . . . . . b . . . .
        . . . . 2 . . . . . . 2 . . . .
        . . . . . 2 2 2 2 2 2 . . . . .
        . . . . . . . . . . . . . . . .
    `
    ]
    const BALL0 = img`
        . . . . . b b b b . . . . .
        . . . b b b b b b b b . . .
        . . b b b 8 b b b b b b . .
        . b b b b b b b 8 b b b b .
        . b b 8 b b b b b b b b b .
        b b b b b b e e b b b 8 b b
        b b b b b e 1 1 e b b b b b
        b b 8 b b e e e b b b b b b
        b b b b b b b b b b 8 b b b
        . b b b b b 8 b b b b b b .
        . b b b b b b b b b b b b .
        . . b b b b 2 2 2 b b b . .
        . . . b b b b b b b b . . .
        . . . . . b b b b . . . . .
    `
    const CRAWL = img`
        . . . . c c c c c c . . . .
        . . c c c c 1 c c c c c . .
        . c c 1 c c c c c 1 c c c .
        c c c c c c c c 2 2 c c 1 c
        c c c c c c c c c c c c c c
        . e e e e e e e e e e e e .
        . . e e . . e e . . e e . .
        . . f f . . f f . . f f . .
    `
    const BOXI = img`
        e e e e e e e e e e e e
        e 1 f f f f f f f f 1 e
        e f f f f f f f f f f e
        e f f f f f f f f f f e
        e f f f f f f f f f f e
        e f f f f f f f f f f e
        e f f f f f f f f f f e
        e 1 f f f f f f f f 1 e
        e e e e e e e e e e e e
        . e e . . . . . . e e .
        . e e . . . . . . e e .
    `
    const SPRING = img`
        1 1 1 1 1 1 1 1 1 1
        2 2 2 2 2 2 2 2 2 2
        2 2 2 2 2 2 2 2 2 2
        . . e e e e e e . .
        . . e . e e . e . .
        . . e e e e e e . .
    `
    const PAD = img`
        . . 4 . . . . 4 . . . .
        . . . 4 . . . . 4 . . .
        . . . . 4 . . . . 4 . .
        . . . 4 . . . . 4 . . .
        e e e e e e e e e e e e
        e e e e e e e e e e e e
    `
    const SPIKE = img`
        . . 1 . . . 1 . . . 1 . . . 1 .
        . . e . . . e . . . e . . . e .
        . e e . . e e e . e e e . e e .
        . e e e . e e e . e e e . e e e
        e e e e e e e e e e e e e e e e
        e e e e e e e e e e e e e e e e
        e e e e e e e e e e e e e e e e
    `
    const FLY: Image[] = [img`
        . . 1 1 . . . . 1 1 . .
        . 1 1 1 1 . . 1 1 1 1 .
        . . . c c c c c c . . .
        . . c 4 c 4 c 4 c c . .
        . c c 4 c 4 c 4 c 2 2 .
        . . c c c c c c c c . .
        . . . c . c c . c . . .
        . . . . . . e . . . . .
    `, img`
        . . . . . . . . . . . .
        1 1 1 1 . . . . 1 1 1 1
        . 1 1 c c c c c c 1 1 .
        . . c 4 c 4 c 4 c c . .
        . c c 4 c 4 c 4 c 2 2 .
        . . c c c c c c c c . .
        . . . c . c c . c . . .
        . . . . . . e . . . . .
    `]
    const BOSSI = img`
        . . . . . . . . . . . . f f f f f f . . . . . . . . . . . .
        . . . . . . . . . . f f 5 5 5 5 5 5 f f . . . . . . . . . .
        . . . . . . . . . f 5 5 5 5 5 5 5 5 5 5 f . . . . . . . . .
        . . . . . . . . f 5 5 1 1 1 1 5 5 5 5 5 5 f . . . . . . . .
        . . . . . . . . f 5 5 1 1 1 1 5 5 5 5 5 5 f . . . . . . . .
        . . . . . . . f 5 5 5 1 1 1 1 5 5 5 5 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 1 1 1 f f f f f 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 5 5 d f f f f f 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 5 5 d f f d f f 5 5 5 f . . . . . . .
        . . . . . . f f f 1 e e e e e e e e e e e f f f . . . . . .
        . . . . f f 1 e e e e e e e e e e e e e e e e e f f . . . .
        . . . f 1 e e e e e e e e e e e e e e e e e e e e e f . . .
        . . f 1 e e e e e e e e e e e e e e e e e e e e e e e f . .
        . f 1 e c c 3 3 c c c c c c c c c c c c c c 3 3 c c e c f .
        . f e e c c 3 3 c c c c c c c c c c c c c c 3 3 c c e c e f
        f e e c e e e e e e e e e e e e e e e e e e e e e e c f e f
        f e f f c c e e e e e e e 4 4 4 4 e e e e e e e c c f f e f
        f e f . f f c c c e e e e 4 4 4 4 e e e e c c c f f . . f e
        e e f . . f f f f c c c c c c c c c c c c f f f f f . . f e
        e f . . . f f f . f f f f f f f f f f f f . . f f f . . f e
        f f . . . f 4 f . . . . . . . . . . . . . . . f 4 f . . f f
        . . . . . f 3 f . . . . . . . . . . . . . . . f 3 f . . . .
    `
    const BOSSA = img`
        . . . . . . . . . . . . f f f f f f . . . . . . . . . . . .
        . . . . . . . . . . f f 5 5 5 5 5 5 f f . . . . . . . . . .
        . . . . . . . . . f 5 5 5 5 5 5 5 5 5 5 f . . . . . . . . .
        . . . . . . . . f 5 5 1 1 1 1 5 5 5 5 5 5 f . . . . . . . .
        . . . . . . . . f 5 5 1 1 1 1 5 5 5 5 5 5 f . . . . . . . .
        . . . . . . . f 5 5 5 1 1 1 1 5 5 5 5 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 1 1 1 2 2 2 2 2 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 5 5 d 2 2 2 2 2 5 5 5 f . . . . . . .
        . . . . . . . f 5 5 5 5 5 d f f d f f 5 5 5 f . . . . . . .
        . . . . . . f f f 1 e e e e e e e e e e e f f f . . . . . .
        . . . . f f 1 e e e e e e e e e e e e e e e e e f f . . . .
        . . . f 1 e e e e e e e e e e e e e e e e e e e e e f . . .
        . . f 1 e e e e e e e e e e e e e e e e e e e e e e e f . .
        . f 1 e c c 3 3 c c c c c c c c c c c c c c 3 3 c c e c f .
        . f e e c c 3 3 c c c c c c c c c c c c c c 3 3 c c e c e f
        f e e c e e e e e e e e e e e e e e e e e e e e e e c f e f
        f e f f c c e e e e e e e 2 2 2 2 e e e e e e e c c f f e f
        f e f . f f c c c e e e e 2 2 2 2 e e e e c c c f f . . f e
        e e f . . f f f f c c c c c c c c c c c c f f f f f . . f e
        e f . . . f f f . f f f f f f f f f f f f . . f f f . . f e
        f f . . . f 4 f . . . . . . . . . . . . . . . f 4 f . . f f
        . . . . . f 3 f . . . . . . . . . . . . . . . f 3 f . . . .
    `

    function buildArt() {
        pR = PRF
        pL = []
        for (const im of pR) pL.push(OS.flipped(im))
        ballImg = [BALL0]
        const b1 = BALL0.clone(); b1.flipX(); ballImg.push(b1)
        const b2 = BALL0.clone(); b2.flipX(); b2.flipY(); ballImg.push(b2)
        const b3 = BALL0.clone(); b3.flipY(); ballImg.push(b3)
        buildZoneArt()
    }

    function buildZoneArt() {
        far = image.create(160, 40)
        near = image.create(160, 50)
        if (zone == 0 || zone == 3) {
            for (let k = 0; k < 6; k++) {
                const cx = k * 29 + 6
                const cy = 8 + (k * 13) % 22
                far.fillCircle(cx, cy, 5, 1); far.fillCircle(cx + 6, cy - 2, 6, 1); far.fillCircle(cx + 12, cy, 4, 1)
            }
        } else if (zone == 1) {
            far.fillCircle(118, 22, 12, 4); far.fillCircle(118, 22, 8, 3)
            for (let k = 0; k < 5; k++) { far.drawLine(20 + k * 22, 10 + k % 2 * 4, 23 + k * 22, 8 + k % 2 * 4, 6); far.drawLine(23 + k * 22, 8 + k % 2 * 4, 26 + k * 22, 10 + k % 2 * 4, 6) }
        } else {
            for (let k = 0; k < 40; k++) far.setPixel((k * 41 + 7) % 160, (k * 17) % 40, k % 3 == 0 ? 7 : 1)
        }
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            let hh = Math.floor(26 + 10 * Math.sin(a * 2) + 6 * Math.sin(a * 5 + 1))
            if (zone == 1) hh = hh > 30 ? 36 : 18                                        // mesas
            if (zone == 2) hh = 16 + ((Math.idiv(i, 10) * 29) % 26)                      // skyline
            if (zone == 3) hh = Math.floor(18 + 22 * Math.abs(Math.sin(a * 3)))          // peaks
            near.fillRect(i, 50 - hh, 1, hh, 8)
            if (zone == 0 && (i >> 3) % 2 == 0) near.setPixel(i, 50 - hh + 4, 7)
            if (zone == 3 && hh > 30) near.fillRect(i, 50 - hh, 1, 3, 1)
            if (zone == 2 && i % 10 == 4) for (let w = 50 - hh + 3; w < 48; w += 5) near.setPixel(i, w, (i + w) % 3 == 0 ? 3 : 7)
        }
    }

    // ---------- player ----------
    function pop(s: string, px: number, py: number) { popS = s; popX = px; popY = py; popT = 0.8 }

    function hurt(fromX: number) {
        if (inv > 0 || dead || clearT > 0 || starT > 0) return
        if (shield) {
            shield = false
            inv = 1.2
            vx = (x < fromX ? -1 : 1) * 110; vy = -200
            onGround = false; onPlat = -1; rolling = false
            OS.blip(300, 80)
            return
        }
        if (sparks <= 0) { die(); return }
        const n = Math.min(sparks, 12)
        for (let k = 0; k < n; k++) {
            const s = new Thing(K_LOST, x, y - 10)
            const a = -Math.PI / 2 + (k - n / 2) * 0.35
            s.vx = Math.cos(a) * 140
            s.vy = Math.sin(a) * 160 - 40
            things.push(s)
        }
        sparks = 0
        inv = 2
        onGround = false
        onPlat = -1
        rolling = false
        vx = (x < fromX ? -1 : 1) * 110
        vy = -220
        music.zapped.play()
    }
    function die() {
        dead = true
        deadT = 0
        vy = -300
        shield = false
        music.wawawawaa.play()
    }
    function respawn() {
        lives--
        if (lives < 0) {
            over = true
            isNew = OS.submitScore(11, score)
            best = OS.hiScore(11)
            return
        }
        dead = false
        x = checkX
        y = surf(x)
        gs = 0; vx = 0; vy = 0
        onGround = true; onPlat = -1; rolling = false; crouch = false
        inv = 1.5
        sparks = 0
        for (let i = things.length - 1; i >= 0; i--) if (things[i].kind == K_LOST || things[i].kind == K_BOMB) things.removeAt(i)
        camX = Math.max(0, checkX - 60)
        if (boss && boss.alive) { boss.a = Math.max(boss.a, 3); bSt = 0; bT = 0 }
    }

    function land() {
        const a = angleAt(x)
        gs = vx * Math.cos(a) + vy * Math.sin(a)
        y = surf(x)
        ang = a
        onGround = true
        onPlat = -1
        chain = 0
        if (!controller.down.isPressed()) rolling = false
    }

    function updatePlayer(dt: number) {
        if (dead) {
            deadT += dt
            vy += GRAV * dt
            y += vy * dt
            if (deadT > 1.6) respawn()
            return
        }
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const dn = controller.down.isPressed()
        const jumpDown = controller.A.isPressed()
        const h = (r ? 1 : 0) - (l ? 1 : 0)
        const ice = zone == 3
        const runMax = shoesT > 0 ? 300 : 215
        const acc = shoesT > 0 ? ACC * 1.5 : ACC
        const dec = ice ? 420 : 950
        const fric = ice ? 70 : 260

        if (onGround) {
            crouch = dn && Math.abs(gs) < 25 && !rolling
            if (dn && Math.abs(gs) >= 60) rolling = true
            if (!dn && charge > 0) {
                gs = face * (240 + charge * 26)
                rolling = true
                charge = 0
                OS.blip(900, 80)
            }
            if (!rolling && !crouch) {
                if (h != 0) {
                    if (gs * h < 0) gs += h * dec * dt
                    else if (Math.abs(gs) < runMax) gs += h * acc * dt
                    face = h
                } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), fric * dt)
            } else if (rolling) {
                gs -= OS.sgn(gs) * Math.min(Math.abs(gs), (ice ? 30 : 70) * dt)
                if (Math.abs(gs) < 30) rolling = false
            } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), fric * 2 * dt)
            if (onPlat < 0) {
                ang = angleAt(x)
                gs += SLOPE * Math.sin(ang) * dt * (rolling ? 1.4 : 1)
            } else ang = 0
            gs = Math.max(-MAX, Math.min(MAX, gs))
            if (gs != 0) face = gs > 0 ? 1 : -1
            let nx = x + gs * Math.cos(ang) * dt
            if (boss && boss.alive && x > arenaL && nx < arenaL) nx = arenaL
            if (nx < 4) { gs = 0 } else if (onPlat >= 0) {
                const p = onPlat * 4
                x = nx + platDX
                const px0 = platX(p)
                if (x < px0 || x > px0 + plats[p + 2]) { onGround = false; onPlat = -1; vx = gs; vy = 0 }
            } else {
                const ny = surf(nx)
                if (ny == PIT || ny - y > 8 + Math.abs(gs * dt)) {
                    onGround = false
                    vx = gs * Math.cos(ang)
                    vy = gs * Math.sin(ang)
                    x = nx
                } else if (y - ny > 10 + Math.abs(gs * dt) * 1.5) {
                    gs = 0
                } else { x = nx; y = ny }
            }
            runT += Math.abs(gs) * dt / 30
        } else {
            if (h != 0) { vx += h * AIR_ACC * dt; face = h }
            vx = Math.max(-MAX, Math.min(MAX, vx))
            if (!jumpDown && jumpHeld && vy < -150) vy = -150
            vy = Math.min(420, vy + GRAV * dt)
            const oy = y
            x += vx * dt
            y += vy * dt
            if (x < 4) { x = 4; vx = 0 }
            if (boss && boss.alive && x < arenaL && camX >= arenaL - 6) { x = arenaL; vx = 0 }
            spinA += dt * 18
            if (vy >= 0) {
                for (let p = 0; p < plats.length; p += 4) {
                    const px0 = platX(p)
                    if (x >= px0 && x <= px0 + plats[p + 2] && oy <= plats[p + 1] && y >= plats[p + 1]) {
                        y = plats[p + 1]; onGround = true; onPlat = p / 4; gs = vx; ang = 0; chain = 0
                        if (!dn) rolling = false
                        break
                    }
                }
                const s = surf(x)
                if (!onGround && s != PIT && y >= s) land()
            }
            if (y > 270) die()
        }
        if (jumpDown && !jumpHeld) {
            if (crouch) { charge = Math.min(8, charge + 1); OS.blip(300 + charge * 60, 30) }
            else if (onGround) {
                vx = gs * Math.cos(ang) + JUMP * Math.sin(ang)
                vy = gs * Math.sin(ang) - JUMP * Math.cos(ang)
                onGround = false
                onPlat = -1
                rolling = true
                OS.blip(600, 40)
            }
        }
        jumpHeld = jumpDown
        if (inv > 0) inv -= dt
        if (shoesT > 0) shoesT -= dt
    }

    function attacking(): boolean { return rolling || !onGround }

    function smash(t: Thing) {
        t.alive = false
        const pts = Math.min(1600, 100 << chain)
        if (!onGround) chain++
        score += pts
        pop("" + pts, t.x, t.y - 14)
        if (!onGround) vy = Math.min(vy, -240)
        OS.blip(200 + chain * 80, 60)
    }

    function updateThings(dt: number) {
        const left = camX - 40
        const right = camX + 200
        // moving platforms carry the player
        platDX = 0
        if (onPlat >= 0) {
            const p = onPlat * 4
            platDX = plats[p + 3] * (Math.sin((time + dt) * 1.4 + p) - Math.sin(time * 1.4 + p))
        }
        for (let i = things.length - 1; i >= 0; i--) {
            const t = things[i]
            if (!t.alive) { things.removeAt(i); continue }
            if ((t.x < left || t.x > right) && t.kind != K_BOSS) { if (t.kind == K_LOST || t.kind == K_BOMB || t.kind == K_WAVE) things.removeAt(i); continue }
            t.t += dt
            const dx = t.x - x
            const dy = t.y - (y - 6)
            const nearP = Math.abs(dx) < 9 && Math.abs(dy) < 12
            const k = t.kind
            if (k == K_SPARK || k == K_LOST) {
                if (k == K_LOST) {
                    t.vy += 300 * dt
                    t.x += t.vx * dt
                    t.y += t.vy * dt
                    const s = surf(t.x)
                    if (s != PIT && t.y > s - 3) { t.y = s - 3; t.vy = -Math.abs(t.vy) * 0.6 }
                    if (t.t > 4) { t.alive = false; continue }
                }
                if (nearP && !dead && (k == K_SPARK || t.t > 0.6)) {
                    t.alive = false
                    sparks++
                    score += 10
                    if (sparks % 100 == 0) { lives++; music.powerUp.play() }
                    else OS.blip(1500 + (sparks % 4) * 120, 25)
                }
            } else if (k == K_SPRING) {
                if (nearP && vy >= 0 && !dead) { vy = -470; onGround = false; onPlat = -1; t.t = 0; rolling = false; OS.blip(800, 60) }
            } else if (k == K_PAD) {
                if (nearP && onGround && !dead) { gs = Math.max(Math.abs(gs), 340) * (face > 0 ? 1 : -1); rolling = false; OS.blip(1000, 50) }
            } else if (k == K_SPIKES) {
                if (Math.abs(dx) < 9 && y > t.y - 6 && y <= t.y + 2) hurt(t.x)
            } else if (k == K_ZAP) {
                const on = Math.floor(t.t / 1.2) % 2 == 0
                if (on && Math.abs(dx) < 5 && y > t.y - 26) hurt(t.x)
            } else if (k == K_BOX) {
                if (Math.abs(dx) < 9 && Math.abs(t.y - 6 - (y - 6)) < 11 && !dead) {
                    if (attacking()) {
                        t.alive = false
                        const r = t.a
                        if (r == 0) sparks += 10
                        else if (r == 1) shield = true
                        else if (r == 2) shoesT = 10
                        else if (r == 3) { starT = 8; music.powerUp.play() }
                        else lives++
                        pop(["+10", "SHIELD", "SPEED UP", "INVINCIBLE!", "1-UP"][r], t.x, t.y - 16)
                        if (!onGround) vy = Math.min(vy, -200)
                        music.baDing.play()
                    } else if (onGround && Math.abs(dx) < 10) { gs = 0; x = t.x - OS.sgn(dx) * 10 }
                }
            } else if (k == K_CRAWL || k == K_FLY || k == K_ROLLER) {
                if (k == K_CRAWL || k == K_ROLLER) {
                    const sp = (k == K_ROLLER ? 70 : 25) + Math.min(25, stage * 4)
                    if (t.vx == 0) t.vx = -sp
                    t.x += t.vx * dt
                    const s = surf(t.x)
                    if (s == PIT || Math.abs(s - t.y) > 10) { t.vx = -t.vx; t.x += t.vx * dt * 2 } else t.y = s
                    if (k == K_ROLLER) t.a += t.vx * dt * 0.2
                } else {
                    // flyers swoop at you when you get close
                    if (Math.abs(dx) < 60) t.a += ((y - 14) - t.a) * dt * 0.9
                    t.y = t.a + Math.sin(t.t * 3) * 10
                }
                if (Math.abs(dx) < 10 && Math.abs(dy) < 11 && !dead) {
                    if (starT > 0) smash(t)
                    else if (k == K_ROLLER && !(!onGround && vy > 0)) hurt(t.x)        // spikes: only a stomp from above works
                    else if (attacking()) smash(t)
                    else hurt(t.x)
                }
            } else if (k == K_CHECK) {
                if (x > t.x && checkX < t.x) { checkX = t.x; OS.blip(1100, 100) }
            } else if (k == K_GOAL) {
                if (x > t.x && clearT <= 0 && !(boss && boss.alive)) {
                    clearT = 3
                    const tb = time < 60 ? 5000 : (time < 90 ? 3000 : (time < 150 ? 1000 : 0))
                    score += tb + sparks * 100
                    music.powerUp.play()
                }
            } else if (k == K_BOSS) {
                if (camX < arenaL - 6) continue
                bossAI(t, dt, dx)
            } else if (k == K_BOMB) {
                t.vy += 400 * dt
                t.y += t.vy * dt
                if (t.y > surf(t.x) - 3) { t.alive = false; continue }
                if (Math.abs(dx) < 6 && Math.abs(dy) < 8) { t.alive = false; hurt(t.x) }
            } else if (k == K_WAVE) {
                t.x += t.vx * dt
                t.y = surf(t.x)
                if (t.t > 1.8 || t.x < arenaL - 4 || t.x > arenaL + 156) { t.alive = false; continue }
                if (Math.abs(dx) < 6 && y > t.y - 9 && !dead) hurt(t.x)
            }
        }
    }

    // the boss fights in telegraphed patterns, and rests (open to a bounce) after each one
    function bossAI(t: Thing, dt: number, dx: number) {
        let bx = t.x
        let by = t.y
        const k = t.a <= 2 ? 1.35 : 1                       // faster when it is nearly beaten
        bT += dt * k
        if (bHit > 0) bHit -= dt
        let ty = bGY - 56
        let go = 0                                           // where it wants to be (0 = stay)
        if (bSt == 0) {                               // hover to the middle, then pick the next move
            go = arenaL + 80
            if (bT > 1.1) { bSt = PSEQ[bN % 6]; bN++; bT = 0; bTX = x; t.vx = bx < x ? -1 : 1 }
        } else if (bSt == 1) {                               // bomb run: sweep across the arena dropping bombs
            go = t.vx > 0 ? arenaL + 142 : arenaL + 18
            ty = bGY - 64
            if (bT > 0.5) { bT = 0; things.push(new Thing(K_BOMB, bx, by + 12)) }
            if (Math.abs(go - bx) < 6) { bSt = 4; bT = 0 }
        } else if (bSt == 2) {                               // dive slam: track you, flash, drop, shockwaves
            ty = bGY - 84
            if (bT < 1) { bTX = x; go = x }
            else if (bT > 1.4) {
                t.vy = Math.min(320, t.vy + 900 * dt)
                by += t.vy * dt
                ty = by
                if (by >= bGY - 11) {
                    by = bGY - 11; t.vy = 0; shake = 0.35; music.bigCrash.play()
                    for (let s = -1; s <= 1; s += 2) { const w = new Thing(K_WAVE, bx + s * 14, bGY); w.vx = s * 95; things.push(w) }
                    bSt = 4; bT = -0.6                              // dazed on the ground a little longer
                }
            }
        } else {                                             // rest: low and slow, the core glows
            ty = bGY - 30
            if (bT > 1.5) { bSt = 0; bT = 0 }
        }
        if (go) bx += (go - bx) * dt * 2.4 * k
        if (bSt != 2 || bT < 1.4) by += (ty + Math.sin(t.t * 3) * 3 - by) * dt * 4
        t.x = bx
        t.y = by
        // contact: bounce on it from above to hit it, touching it any other way hurts
        if (Math.abs(dx) < 15 && Math.abs(by - (y - 6)) < 13 && !dead && bSt != 5) {
            if (!onGround && vy > -50 && y < by + 2 && bHit <= 0) {
                t.a--
                bHit = 0.8
                vy = -340
                chain = 0
                score += 500
                shake = 0.2
                pop(t.a > 0 ? "HIT!" : "BOOM!", bx, by - 18)
                OS.blip(150, 120)
                if (t.a <= 0) { t.alive = false; shake = 0.5; music.bigCrash.play(); score += 5000; for (const o of things) if (o.kind == K_BOMB || o.kind == K_WAVE) o.alive = false }
                else if (bSt != 4) bSt = 0
                bT = 0
            } else if (bHit <= 0) hurt(bx)
        }
    }

    function update() {
        const dt = clock.tick(0.033)
        if (over) return
        if (clearT > 0) {
            clearT -= dt
            gs *= 0.97
            x += gs * dt
            y = surf(x)
            if (clearT <= 0) {
                OS.submitScore(11, score)
                stage++
                newStage()
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
            }
        } else {
            time += dt
            updatePlayer(dt)
        }
        updateThings(dt)
        if (popT > 0) popT -= dt
        // the screen only scrolls forward: what you leave behind is gone
        const lead = Math.max(0, Math.min(40, (onGround ? gs : vx) * 0.25))
        camX = Math.max(camX, camX + (x - 70 + lead - camX) * Math.min(1, dt * 6))
        camY += (y - 72 - camY) * Math.min(1, dt * 4)
        // boss arena: the camera locks on one screen until the boss is beaten
        if (boss && boss.alive && x > arenaL) {
            camX = arenaL - 5
            if (x > arenaL + 150) { x = arenaL + 150; gs = Math.min(gs, 0); vx = Math.min(vx, 0) }
        }
        camX = Math.max(0, Math.min(LW - 160, camX))
        camY = Math.max(0, Math.min(130, camY))
        if (x < camX + 6 && !dead) { x = camX + 6; if (gs < 0) gs = 0; if (vx < 0) vx = 0 }
        if (shake > 0) shake -= dt
        if (starT > 0) starT -= dt
    }

    // ---------- drawing ----------
    function drawZip(t: Image, px: number, py: number) {
        if (crouch && charge > 0) { t.drawTransparentImage(ballImg[Math.floor(control.millis() / 40) % 4], px - 7, py - 13); return }
        if (attacking() && !dead) {
            const fr = Math.floor(spinA + x * 0.08) % 4
            t.drawTransparentImage(ballImg[fr < 0 ? 0 : fr], px - 7, py - 14)
            return
        }
        let fr = 0
        if (dead) fr = 2
        else if (Math.abs(gs) > 250) fr = 4
        else if (Math.abs(gs) > 8) fr = 1 + Math.floor(runT) % 3
        const im = face > 0 ? pR[fr] : pL[fr]
        if (crouch) { t.drawTransparentImage(im, px - 8, py - 13); return }
        t.drawTransparentImage(im, px - 8, py - 16)
    }

    function render(t: Image) {
        const cx = Math.floor(camX) + (shake > 0 ? randint(-2, 2) : 0)
        const cy = Math.floor(camY) + (shake > 0 ? randint(-2, 2) : 0)
        t.fillRect(0, 0, 160, 26, 6)
        t.fillRect(0, 26, 160, 24, 5)
        t.fillRect(0, 50, 160, 70, 5)
        const co = Math.floor(cx * 0.1) % 160
        t.drawTransparentImage(far, -co, 6 - Math.floor(cy * 0.05))
        t.drawTransparentImage(far, 160 - co, 6 - Math.floor(cy * 0.05))
        const ho = Math.floor(cx * 0.35) % 160
        const hy = 70 - Math.floor(cy * 0.2)
        t.drawTransparentImage(near, -ho, hy)
        t.drawTransparentImage(near, 160 - ho, hy)
        t.fillRect(0, hy + 50, 160, 120, 8)
        // terrain: 2 px top strip, body in 16 px pattern blocks per 4 px column
        for (let sx = 0; sx < 160; sx += 4) {
            const wx = cx + sx
            const h0 = surf(wx)
            const h1 = surf(wx + 2)
            for (let k = 0; k < 2; k++) {
                const hk = k == 0 ? h0 : h1
                if (hk == PIT) continue
                const tp = hk - cy
                if (tp >= 120) continue
                t.fillRect(sx + k * 2, tp, 2, 4, 7)
                if (zone == 0 && (((wx >> 1) + k) & 3) == 0) t.fillRect(sx + k * 2, tp - 1, 1, 1, 7)
                t.fillRect(sx + k * 2, tp + 3, 2, 1, 8)
            }
            if (h0 == PIT && h1 == PIT) continue
            const hgt = h0 == PIT ? h1 : (h1 == PIT ? h0 : Math.max(h0, h1))
            const top = hgt - cy
            if (top >= 120) continue
            const bx = h0 == PIT ? sx + 2 : sx
            const bw = h0 == PIT || h1 == PIT ? 2 : 4
            // the higher neighbour's dirt fills the step between the two halves
            if (h0 != PIT && h1 != PIT && h0 != h1) {
                const up = Math.min(h0, h1)
                t.fillRect(h0 < h1 ? sx : sx + 2, up + 4 - cy, 2, Math.abs(h0 - h1), 9)
            }
            let wy = (hgt + 4) & ~15
            while (wy - cy < 120) {
                const y0 = Math.max(top + 4, wy - cy)
                const y1 = wy + 16 - cy
                let c = 9
                if (zone == 0) c = (((wx >> 4) + (wy >> 4)) & 1) == 0 ? 9 : 10
                else if (zone == 1) c = (((wy + ((wx >> 5) & 3) * 4) >> 4) & 1) == 0 ? 9 : 10
                else if (zone == 2) c = ((wx & 15) < 4 || (wy >> 4) % 3 == 0) ? 10 : 9
                else c = ((wy >> 4) & 1) == 0 ? 9 : 10
                if (y1 > y0) t.fillRect(bx, y0, bw, y1 - y0, c)
                if (zone == 2 && y0 == wy - cy) t.fillRect(bx, y0, bw, 1, 8)
                wy += 16
            }
        }
        for (let p = 0; p < plats.length; p += 4) {
            const px = Math.floor(platX(p)) - cx
            if (px > 160 || px + plats[p + 2] < 0) continue
            const py = plats[p + 1] - cy
            t.fillRect(px, py, plats[p + 2], 8, 9)
            t.fillRect(px, py, plats[p + 2], 3, 7)
            t.fillRect(px, py + 7, plats[p + 2], 1, 10)
            if (plats[p + 3] != 0) { t.fillRect(px + 2, py + 3, 3, 3, 14); t.fillRect(px + plats[p + 2] - 5, py + 3, 3, 3, 14) }
        }
        const blink = Math.floor(control.millis() / 120) % 2
        for (const th of things) {
            const tx = Math.floor(th.x) - cx
            if (tx < -24 || tx > 184) continue
            const ty = Math.floor(th.y) - cy
            const k = th.kind
            if (k == K_SPARK || k == K_LOST) {
                if (k == K_LOST && th.t > 3 && blink) continue
                if (blink) { t.fillCircle(tx, ty, 2, 3); t.setPixel(tx - 1, ty - 1, 1) } else { t.fillRect(tx - 1, ty - 2, 2, 5, 3); t.setPixel(tx - 1, ty - 1, 1) }
            } else if (k == K_SPRING) {
                t.drawTransparentImage(SPRING, tx - 5, ty - (th.t < 0.2 ? 4 : 6))
            } else if (k == K_PAD) {
                t.drawTransparentImage(PAD, tx - 6, ty - 6)
            } else if (k == K_SPIKES) {
                t.drawTransparentImage(SPIKE, tx - 8, ty - 6)
            } else if (k == K_ZAP) {
                t.fillRect(tx - 1, ty - 28, 3, 28, 14)
                t.fillRect(tx - 2, ty - 30, 5, 3, 14)
                if (Math.floor(th.t / 1.2) % 2 == 0)
                    for (let j = 0; j < 6; j++) t.setPixel(tx + randint(-3, 3), ty - 4 - j * 4, j % 2 ? 7 : 1)
            } else if (k == K_CRAWL) {
                t.drawTransparentImage(CRAWL, tx - 7, ty - 8)
            } else if (k == K_FLY) {
                t.drawTransparentImage(FLY[blink], tx - 6, ty - 4)
            } else if (k == K_ROLLER) {
                t.fillCircle(tx, ty - 6, 5, 14)
                t.fillCircle(tx - 1, ty - 7, 2, 1)
                for (let j = 0; j < 6; j++) {
                    const a = th.a + j * 1.047
                    t.drawLine(tx + Math.round(Math.cos(a) * 5), ty - 6 + Math.round(Math.sin(a) * 5), tx + Math.round(Math.cos(a) * 8), ty - 6 + Math.round(Math.sin(a) * 8), 12)
                }
            } else if (k == K_BOX) {
                t.drawTransparentImage(BOXI, tx - 6, ty - 11)
                if (th.a == 0) t.fillCircle(tx, ty - 7, 2, blink ? 3 : 1)
                else t.print(ITEM.charAt(th.a), tx - 2, ty - 9, th.a == 3 && blink ? 2 : 3, image.font5)
            } else if (k == K_CHECK) {
                t.fillRect(tx, ty - 24, 2, 24, 14)
                t.fillCircle(tx + 1, ty - 26, 3, checkX >= th.x ? 2 : 6)
            } else if (k == K_GOAL) {
                t.fillRect(tx, ty - 30, 2, 30, 14)
                const w = Math.abs(Math.floor(Math.cos(th.t * (clearT > 0 ? 12 : 2)) * 10)) + 1
                t.fillRect(tx + 1 - w, ty - 44, w * 2, 14, boss && boss.alive ? 14 : 3)
                t.drawRect(tx + 1 - w, ty - 44, w * 2, 14, 1)
            } else if (k == K_BOSS) {
                if (bSt == 2 && bT < 1.4) {                    // where the slam will land
                    const mx = Math.floor(bTX) - cx
                    const gy = bGY - cy
                    t.drawLine(mx - 4, gy - 4, mx + 4, gy + 2, 2); t.drawLine(mx - 4, gy + 2, mx + 4, gy - 4, 2)
                }
                if (!(bHit > 0 && blink) || bSt == 5) t.drawTransparentImage(th.a <= 2 || (bSt == 2 && bT > 1) ? BOSSA : BOSSI, tx - 15, ty - 11)
                if (bSt == 4) t.fillCircle(tx, ty + 6, 3 + blink, 3)              // open: the core glows
                if (bSt != 5) for (let j = 0; j < 5; j++) t.fillRect(56 + j * 10, 30, 8, 3, j < th.a ? 2 : 14)
            } else if (k == K_WAVE) {
                t.fillRect(tx - 4, ty - 4, 8, 4, 4); t.fillRect(tx - 2, ty - 6, 4, 2, 3); t.setPixel(tx, ty - 7, 1)
            } else if (k == K_BOMB) {
                t.fillCircle(tx, ty, 3, 15)
                t.setPixel(tx + 1, ty - 4, blink ? 4 : 2)
            }
        }
        const zx = Math.floor(x) - cx
        const zy = Math.floor(y) - cy
        if (!(inv > 0 && blink) && !over) drawZip(t, zx, zy)
        if (shield && !dead) t.drawCircle(zx, zy - 7, 10, blink ? 5 : 1)
        if (starT > 0 && !dead) for (let j = 0; j < 4; j++) t.setPixel(zx + randint(-10, 10), zy - 7 + randint(-10, 10), [1, 3, 4, 11][j])
        if (onGround && Math.abs(gs) > 300 && !dead) {
            for (let j = 0; j < 3; j++) t.drawLine(zx - face * (10 + j * 6), zy - 4 - j * 3, zx - face * (18 + j * 6), zy - 4 - j * 3, shoesT > 0 ? 3 : 1)
        }
        if (charge > 0) t.fillRect(zx - 8, zy + 2, charge * 2, 2, 4)
        if (popT > 0) OS.shadow(t, popS, Math.floor(popX) - cx - popS.length * 3, Math.floor(popY) - cy - Math.floor((0.8 - popT) * 20), 1, 15, image.font5)
        // HUD
        OS.shadow(t, "SCORE " + score, 3, 3, 3, 15, image.font5)
        const sec = Math.floor(time)
        OS.shadow(t, "TIME " + Math.idiv(sec, 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60), 3, 11, 3, 15, image.font5)
        OS.shadow(t, "SPARKS " + sparks, 3, 19, sparks == 0 && blink ? 2 : 3, 15, image.font5)
        t.drawTransparentImage(ballImg[0], 128, 2)
        OS.shadow(t, "x" + Math.max(0, lives), 144, 6, 1, 15, image.font5)
        if (shoesT > 0) OS.shadow(t, "F", 128, 18, blink ? 3 : 4, 15, image.font5)
        if (starT > 0) OS.shadow(t, "I", 136, 18, blink ? 1 : 3, 15, image.font5)
        if (time < 2.5 && clearT <= 0) {
            t.fillRect(30, 40, 100, 26, 15)
            t.drawRect(30, 40, 100, 26, 3)
            OS.center(t, ZNAME[zone], 44, 3, image.font8)
            OS.center(t, "STAGE " + stage + (bossOn ? "  BOSS!" : ""), 56, 1, image.font5)
        }
        if (clearT > 0) {
            t.fillRect(20, 40, 120, 30, 15)
            OS.center(t, "STAGE " + stage + " CLEAR!", 44, 3, image.font8)
            OS.center(t, "SPARK BONUS " + sparks * 100, 58, 1, image.font5)
        }
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 3)
    }

    function newStage() {
        generate()
        OS.palette(PALS[zone])
        buildZoneArt()
        x = 40
        y = surf(x)
        gs = 0; vx = 0; vy = 0
        onGround = true; onPlat = -1; rolling = false; crouch = false; charge = 0
        checkX = 40
        time = 0
        clearT = 0
        camX = 0
        camY = y - 72
    }

    function newGame(st: number[]) {
        stage = st ? st[0] : 1
        lives = st ? st[1] : 3
        sparks = 0
        score = st ? st[2] : 0
        shield = false
        shoesT = 0
        over = false
        dead = false
        isNew = false
        best = OS.hiScore(11)
        newStage()
    }

    export function start() {
        scene.setBackgroundColor(5)
        buildArt()
        newGame(OS.loadState())
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), score]
        })
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame(null) })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 5 5 9 9
9 9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 9 9 9 5 5 5 9 9
9 1 1 1 1 1 9 9 7 7 7 7 7 7 7 7 7 9 9 5 5 5 9 9
9 9 9 9 9 9 9 9 6 6 7 7 7 1 1 1 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 6 6 7 1 1 1 7 9 9 9 9 9 9 9
9 1 1 1 1 1 9 9 7 7 7 7 6 6 7 7 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 7 7 7 7 6 6 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 7 6 9 9 9 9 9 9 9
9 1 1 1 1 1 9 9 7 7 7 7 7 7 7 7 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 9 9 9 9 9 9 9 9
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
e e e e e e e e e e e e e e e e e e e e e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
        `
    }

    OS.register(11, "DASH RUSH", "High-speed runner, 4 zones", "SPEED", start, icon,
        "LEFT/RT=RUN;A=JUMP (HOLD HIGH);DOWN+RUN=ROLL ATTACK;STILL+DN=CROUCH;CROUCH+A=REV SPIN DASH;RELEASE=LAUNCH DASH;SPIN=SMASH ROBOTS;CHAIN=DOUBLE POINTS;BOX S=SHIELD;BOX F=SPEED SHOES;BOX I=INVINCIBLE;ROLLERS=STOMP ONLY;BOSS=BOUNCE WHEN IT RESTS;X MARK=DIVE SLAM, JUMP THE WAVES;SPARKS=100 = 1-UP")
}

