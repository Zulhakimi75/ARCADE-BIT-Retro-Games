
// ============================================================
//  GAME 9: IRON STORM - run-and-gun commando
//   Left/Right run, B jump (Down+B drops through bridges)
//   A shoot (hold to keep firing), aim with the D-pad:
//   Up = up, Up+side = diagonal, Down = go prone (diagonal down in the air)
//   Shoot the flying pods for weapons: M machine gun, S spread shot,
//   L laser (pierces). Every stage has its own time of day.
//   One hit costs a life. Destroy the fortress core to clear the stage.
//
//  Tech: fixed pools for bullets/enemies/explosions (no allocation in
//  play), enemies sleep until the camera reaches them, one-way bridges
//  are a tile flag, the camera only scrolls forward so the level never
//  needs to be re-simulated behind you.
// ============================================================
namespace Iron {
    const PAL = hex`000000ffffffe83838902020ffe040ff9028e8b0883878e858a8482c68308a60385a3c209098a05058607848a0101018`
    // 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 skin | 7 blue | 8 jungle | 9 dark green
    // 10 brown | 11 dark brown | 12 metal | 13 dark metal | 14 dusk | 15 black
    const TS = 8
    const LH = 15
    const T_GRASS = 1
    const T_ROCK = 2
    const T_BRIDGE = 3          // one-way: stand on it, jump up through it
    const T_METAL = 4
    const GRAV = 900
    const E_RUNNER = 0
    const E_RIFLE = 1
    const E_TURRET = 2
    const E_POD = 3
    const E_PICK = 4
    const E_CORE = 5
    const E_GUN = 6
    const NB = 16               // player bullets
    const NEB = 24              // enemy bullets
    const NX = 16               // explosions

    class En {
        kind: number; x: number; y: number; vx: number; vy: number; hp: number; t: number; cd: number
        alive: boolean; awake: boolean; face: number; flash: number; sub: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0
            this.cd = 1 + Math.random(); this.alive = true; this.awake = false; this.face = -1; this.flash = 0; this.sub = 0
            this.hp = kind == E_TURRET ? 6 : (kind == E_CORE ? 30 : (kind == E_GUN ? 8 : 1))
        }
    }

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let farImg: Image = null
    let midImg: Image = null
    let pR: Image[] = []          // player: stand, run1, run2, run3 (facing right)
    let pL: Image[] = []
    let proneR: Image = null
    let proneL: Image = null
    let ball: Image[] = []
    let e1R: Image[] = []         // runner frames
    let e1L: Image[] = []
    let e2R: Image = null         // rifleman
    let e2L: Image = null
    let turretImg: Image = null
    let podImg: Image[] = []
    let capImg: Image = null
    let coreImg: Image = null
    let medal: Image = null
    let ens: En[] = []
    let clock: OS.Clock = null
    // bullet pools (struct of arrays: no objects created while playing)
    const bx: number[] = []
    const by: number[] = []
    const bvx: number[] = []
    const bvy: number[] = []
    const bl: number[] = []
    const bk: number[] = []          // 0 normal, 1 laser (pierces)
    const ex: number[] = []
    const ey: number[] = []
    const evx: number[] = []
    const evy: number[] = []
    const el: number[] = []
    const xx: number[] = []
    const xy: number[] = []
    const xt: number[] = []
    const xr: number[] = []

    // player
    let px = 0
    let py = 0
    let vx = 0
    let vy = 0
    let face = 1
    let onGround = false
    let prone = false
    let aimX = 1
    let aimY = 0
    let weapon = 0              // 0 rifle, 1 machine gun, 2 spread
    let fireCd = 0
    let inv = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spin = 0
    let dropT = 0
    let muzzleT = 0
    let waveT = 0
    // game
    let camX = 0
    let stage = 1
    let lives = 3
    let score = 0
    let nextLife = 20000
    let spawnT = 2
    let podT = 6
    let bossX = 0
    let clearT = 0
    let over = false
    let best = 0
    let isNew = false
    let seed = 1
    let stageScore = 0

    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number { return a + Math.floor(rnd() * (b - a + 1)) }

    // ---------- art ----------
    // soldier template: f hair, 6 face/arms, 2 bandana, 8 torso, 7 pants, b boots
    const UPPER = [
        "...fff....",
        "..ff666...",
        "..222266..",
        "...6666...",
        "...666....",
        "..8888....",
        ".888886...",
        ".68.886...",
        ".6..888...",
        "....777..."]
    function soldier(legs: string[], map: Buffer): Image {
        const im = OS.pic(UPPER.concat(legs))
        im.mapRect(0, 0, im.width, im.height, map)
        return im
    }
    function cmap(torso: number, pants: number, band: number): Buffer {
        const m = control.createBuffer(16)
        for (let i = 0; i < 16; i++) m[i] = i
        m[8] = torso; m[7] = pants; m[2] = band
        return m
    }

    function buildArt() {
        tileImg = [null,
            img`
8 8 9 8 8 8 9 8
8 9 8 9 8 9 8 9
a 9 a a 8 a 9 a
a a a a a a a a
a b a a a a b a
a a a a a a a a
a a a b a a a a
a a a a a a b a
`,
            img`
a a a a a a a a
a b a a a a b a
a a a a b a a a
a b a a a a a a
a a a a a a a a
b a a a a b a b
a a a a a a a a
a a b a a a a a
`,
            img`
c c c c c c c c
1 c 1 c 1 c 1 c
d c d d d c d d
d . . d . . d .
d . . d . . d .
. . . . . . . .
. . . . . . . .
. . . . . . . .
`,
            img`
c c c c c c c c
c 1 d d d d d d
c d c c c c c d
c d c 1 2 c c d
c d c d d c c d
c d c c c c c d
c d d d d d d d
d d d d d d d d
`
        ]
        // far mountains and a closer jungle layer (palms)
        farImg = image.create(160, 50)
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            const h = Math.floor(28 + 8 * Math.sin(a * 3) + 6 * Math.sin(a * 7 + 1) + 3 * Math.sin(a * 13))
            farImg.fillRect(i, 50 - h, 1, h, 13)
            farImg.setPixel(i, 50 - h, 12)
        }
        midImg = image.create(160, 44)
        for (let i = 0; i < 160; i++) {
            const h = Math.floor(10 + 4 * Math.sin(i * 0.21) + 3 * Math.sin(i * 0.57 + 2))
            midImg.fillRect(i, 44 - h, 1, h, 9)
        }
        for (let k = 0; k < 6; k++) {
            const x = 12 + k * 27
            const top = 6 + (k * 7) % 9
            midImg.drawLine(x, 44, x + 2, top, 11)
            midImg.drawLine(x + 1, 44, x + 3, top, 11)
            for (let f = 0; f < 5; f++) {
                const a = -2.6 + f * 1.05
                midImg.drawLine(x + 3, top, x + 3 + Math.floor(Math.cos(a) * 9), top + Math.floor(Math.sin(a) * 5) + 3, 8)
                midImg.drawLine(x + 3, top + 1, x + 3 + Math.floor(Math.cos(a) * 8), top + Math.floor(Math.sin(a) * 5) + 4, 9)
            }
        }
        const pm = cmap(6, 7, 2)
        const legStand = ["...7777...", "...77.77..", "...77..77.", "...77..77.", "...bb..bb.", "..bbb..bbb"]
        const legRun1 = ["...7777...", "..777.77..", ".77....77.", "77.....77.", "bb.....bb.", "b.......bb"]
        const legRun2 = ["...7777...", "...7777...", "...777....", "...77.7...", "...bb.b...", "..bbb.bb.."]
        const legRun3 = ["...7777...", "...77777..", "..77...77.", "..77....7b", ".bb.....bb", ".bb......."]
        pR = [soldier(legStand, pm), soldier(legRun1, pm), soldier(legRun2, pm), soldier(legRun3, pm)]
        pL = []
        for (const im of pR) pL.push(OS.flipped(im))
        proneR = img`
. . . . . . . . . . . f f f . .
b b b 7 7 7 7 8 8 8 6 6 2 6 6 .
b b b 7 7 7 7 8 8 8 6 6 2 2 2 .
`
        proneL = OS.flipped(proneR)
        const b0 = img`
. . . b b b . . . .
. . b 7 7 7 f . . .
. b 7 7 f 6 6 6 . .
. 7 7 8 8 6 6 . . .
b 7 8 8 8 8 8 6 6 .
b 7 8 8 8 8 8 6 . .
. 7 8 8 8 8 6 6 . .
. . 2 2 8 6 . . . .
. . . 6 6 6 . . . .
. . . . . . . . . .
`
        ball = [b0, OS.flipped(b0)]
        const b2 = b0.clone(); b2.flipX(); b2.flipY(); ball.push(b2)
        const b3 = b0.clone(); b3.flipY(); ball.push(b3)
        const rm = cmap(13, 12, 13)
        e1R = [soldier(legRun1, rm), soldier(legRun3, rm)]
        e1L = [OS.flipped(e1R[0]), OS.flipped(e1R[1])]
        e2R = soldier(legStand, cmap(10, 11, 3))
        e2L = OS.flipped(e2R)
        turretImg = img`
. . . d d d d d d d d . . .
. . d c c c c c c c c d . .
. d c c 1 c c c c 1 c c d .
d c c c c c c c c c c c d .
d c d d d d d d d d d c d .
d c d 2 d 2 d 2 d 2 d c d .
d c d d d d d d d d d d d .
d d d d d d d d d d d d d .
`
        podImg = [img`
1 . . . . . . . . . . 1
1 1 . c c c c c c . 1 1
. 1 c c 4 c c 4 c c 1 .
. . c c c c c c c c . .
. . . d d d d d d . . .
. . . . d 2 2 d . . . .
`, img`
. . . . . . . . . . . .
. . . c c c c c c . . .
1 1 c c 4 c c 4 c c 1 1
1 1 c c c c c c c c 1 1
. . . d d d d d d . . .
. . . . d 2 2 d . . . .
`]
        capImg = img`
4 . . . . . . . . . 4
4 4 . 2 2 2 2 2 . 4 4
. 4 4 2 4 4 4 2 4 . .
. . 4 2 2 2 2 2 4 . .
. . . 2 2 2 2 2 . . .
. . . . 2 2 2 . . . .
`
        coreImg = image.create(16, 22)
        coreImg.fill(13)
        coreImg.drawRect(0, 0, 16, 22, 12)
        coreImg.fillRect(2, 2, 12, 1, 12)
        coreImg.fillRect(2, 19, 12, 1, 15)
        for (let k = 0; k < 4; k++) { coreImg.setPixel(2 + k * 4, 4, 1); coreImg.setPixel(2 + k * 4, 17, 1) }
        coreImg.fillCircle(8, 11, 6, 15)
        medal = img`
. 7 7 .
7 4 4 7
. 4 4 .
. 4 4 .
. 1 . .
`
        for (let i = 0; i < NB; i++) { bx.push(0); by.push(0); bvx.push(0); bvy.push(0); bl.push(0); bk.push(0) }
        for (let i = 0; i < NEB; i++) { ex.push(0); ey.push(0); evx.push(0); evy.push(0); el.push(0) }
        for (let i = 0; i < NX; i++) { xx.push(0); xy.push(0); xt.push(0); xr.push(0) }
    }

    // ---------- level ----------
    function setT(tx: number, ty: number, v: number) {
        if (tx >= 0 && ty >= 0 && tx < LW && ty < LH) tiles[ty * LW + tx] = v
    }
    function getT(tx: number, ty: number): number {
        if (tx < 0 || tx >= LW) return T_METAL
        if (ty < 0 || ty >= LH) return 0
        return tiles[ty * LW + tx]
    }
    function groundTop(tx: number): number {
        for (let ty = 0; ty < LH; ty++) { const t = getT(tx, ty); if (t == T_GRASS || t == T_METAL || t == T_BRIDGE) return ty }
        return LH + 2
    }

    function generate() {
        seed = stage * 9973 + 5
        LW = Math.min(170 + stage * 25, 280)
        tiles = Buffer.create(LW * LH)
        ens = []
        let tx = 0
        let h = 3
        while (tx < LW - 34) {
            let len = rint(5, 10)
            if (tx < 12) { len = 12; h = 3 }
            else if (rnd() < 0.16) {
                const g = rint(2, 3)
                const bridge = rnd() < 0.55
                for (let k = 0; k < g; k++) if (bridge) setT(tx + k, LH - h, T_BRIDGE)
                tx += g
                continue
            } else h = Math.max(2, Math.min(6, h + rint(-1, 1) * rint(1, 2)))
            for (let k = 0; k < len; k++)
                for (let yy = LH - h; yy < LH; yy++) setT(tx + k, yy, yy == LH - h ? T_GRASS : T_ROCK)
            const top = LH - h
            if (tx > 14) {
                if (len >= 6 && rnd() < 0.45 && top - 4 > 2) {
                    const pl = rint(3, 5)
                    const p0 = tx + rint(0, len - pl)
                    for (let k = 0; k < pl; k++) setT(p0 + k, top - 4, T_BRIDGE)
                    if (rnd() < 0.6) ens.push(new En(E_RIFLE, (p0 + 1) * TS + 4, (top - 4) * TS))
                }
                if (rnd() < 0.18 + stage * 0.04) {
                    const b0 = tx + rint(1, len - 3)
                    setT(b0, top - 1, T_METAL); setT(b0 + 1, top - 1, T_METAL)
                    setT(b0, top - 2, T_METAL); setT(b0 + 1, top - 2, T_METAL)
                    ens.push(new En(E_TURRET, b0 * TS + 8, (top - 2) * TS))
                } else if (rnd() < 0.4) ens.push(new En(E_RIFLE, (tx + rint(2, len - 2)) * TS + 4, top * TS))
            }
            tx += len
        }
        // fortress: flat ground, then a metal wall with guns and a core
        for (let k = tx; k < LW; k++) for (let yy = LH - 3; yy < LH; yy++) setT(k, yy, yy == LH - 3 ? T_GRASS : T_ROCK)
        const wall = LW - 6
        for (let k = wall; k < LW; k++) for (let yy = 0; yy < LH - 3; yy++) setT(k, yy, T_METAL)
        bossX = wall * TS
        const core = new En(E_CORE, bossX - 4, (LH - 3) * TS - 22)
        core.hp = 26 + stage * 8
        ens.push(core)
        ens.push(new En(E_GUN, bossX - 4, (LH - 3) * TS - 58))
        ens.push(new En(E_GUN, bossX - 4, (LH - 3) * TS - 84))
    }

    // ---------- collision ----------
    function solidAt(x: number, y: number): boolean {
        const t = getT(Math.floor(x / TS), Math.floor(y / TS))
        return t == T_GRASS || t == T_ROCK || t == T_METAL
    }
    // floor for something falling: solid tiles, or a bridge top when coming from above
    function landAt(x: number, yOld: number, yNew: number): number {
        const tx = Math.floor(x / TS)
        for (let ty = Math.floor(yOld / TS); ty <= Math.floor(yNew / TS); ty++) {
            const t = getT(tx, ty)
            if (t == T_GRASS || t == T_ROCK || t == T_METAL) return ty * TS
            if (t == T_BRIDGE && yOld <= ty * TS + 0.5 && dropT <= 0) return ty * TS
        }
        return -1
    }

    // ---------- pools ----------
    function fire(x: number, y: number, dx: number, dy: number, kind: number) {
        for (let i = 0; i < NB; i++) if (bl[i] <= 0) {
            const sp = kind == 1 ? 260 : 190
            bx[i] = x; by[i] = y; bvx[i] = dx * sp; bvy[i] = dy * sp; bl[i] = 0.9; bk[i] = kind
            return
        }
    }
    function enemyFire(x: number, y: number, tx: number, ty: number, sp: number, spread: number) {
        const a = Math.atan2(ty - y, tx - x) + spread
        for (let i = 0; i < NEB; i++) if (el[i] <= 0) {
            ex[i] = x; ey[i] = y; evx[i] = Math.cos(a) * sp; evy[i] = Math.sin(a) * sp; el[i] = 4
            return
        }
    }
    function boom(x: number, y: number, r: number) {
        let k = 0
        for (let i = 1; i < NX; i++) if (xt[i] <= 0) { k = i; break } else if (xt[i] > xt[k]) k = i
        xx[k] = x; xy[k] = y; xt[k] = 0.35; xr[k] = r
    }
    function addScore(n: number) {
        score += n
        if (score >= nextLife) { nextLife += 20000; lives++; music.powerUp.play() }
    }

    // ---------- player ----------
    function killPlayer() {
        if (dead || inv > 0 || clearT > 0) return
        dead = true
        deadT = 0
        vy = -220
        vx = -face * 60
        music.wawawawaa.play()
    }

    function respawn() {
        lives--
        if (lives < 0) {
            over = true
            isNew = OS.submitScore(8, score)
            best = OS.hiScore(8)
            return
        }
        dead = false
        px = camX + 24
        py = 8
        vx = 0
        vy = 0
        inv = 2.2
        weapon = 0
        for (let i = 0; i < NEB; i++) el[i] = 0
    }

    function updatePlayer(dt: number) {
        if (dead) {
            deadT += dt
            vy += GRAV * dt
            px += vx * dt
            py += vy * dt
            if (deadT > 1.3) respawn()
            return
        }
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const u = controller.up.isPressed()
        const d = controller.down.isPressed()
        let h = (r ? 1 : 0) - (l ? 1 : 0)
        if (h != 0) face = h
        prone = onGround && d && h == 0
        vx = prone ? 0 : h * 56
        if (onGround && h != 0) runT += dt
        // aim
        if (u && h == 0) { aimX = 0; aimY = -1 }
        else if (u) { aimX = face * 0.7071; aimY = -0.7071 }
        else if (d && !onGround && h == 0) { aimX = 0; aimY = 1 }
        else if (d && !onGround) { aimX = face * 0.7071; aimY = 0.7071 }
        else { aimX = face; aimY = 0 }
        if (dropT > 0) dropT -= dt
        // move
        const nx = px + vx * dt
        if (!solidAt(nx + 3 * OS.sgn(vx), py - 4) && !solidAt(nx + 3 * OS.sgn(vx), py - 11)) px = nx
        if (px < camX + 4) px = camX + 4
        if (px > LW * TS - 4) px = LW * TS - 4
        vy = Math.min(320, vy + GRAV * dt)
        const ny = py + vy * dt
        onGround = false
        if (vy >= 0) {
            const land = landAt(px, py, ny)
            if (land >= 0) { py = land; vy = 0; onGround = true; spin = 0 }
            else py = ny
        } else {
            if (solidAt(px, ny - 12)) { vy = 0 } else py = ny
        }
        if (!onGround) spin += dt * 14
        if (py > LH * TS + 10) { inv = 0; killPlayer() }
        // shoot
        fireCd -= dt
        if (controller.A.isPressed() && fireCd <= 0) {
            let count = 0
            for (let i = 0; i < NB; i++) if (bl[i] > 0) count++
            const maxB = weapon == 1 ? 10 : (weapon == 2 ? 15 : (weapon == 3 ? 5 : 4))
            if (count < maxB) {
                const gx = px + aimX * 8
                const gy = (prone ? py - 3 : py - 9) + aimY * 7
                if (weapon == 2) {
                    const a = Math.atan2(aimY, aimX)
                    for (let k = -2; k <= 2; k++) fire(gx, gy, Math.cos(a + k * 0.18), Math.sin(a + k * 0.18), 0)
                    fireCd = 0.26
                } else if (weapon == 3) {
                    fire(gx, gy, aimX, aimY, 1)
                    fireCd = 0.22
                } else {
                    fire(gx, gy, aimX, aimY, 0)
                    fireCd = weapon == 1 ? 0.08 : 0.16
                }
                muzzleT = 0.05
                OS.blip(weapon == 2 ? 330 : (weapon == 3 ? 1500 : 900), 15)
            }
        }
        if (inv > 0) inv -= dt
        if (muzzleT > 0) muzzleT -= dt
    }

    function onJump() {
        if (dead || over || clearT > 0) return
        if (!onGround) return
        if (controller.down.isPressed() && getT(Math.floor(px / TS), Math.floor(py / TS)) == T_BRIDGE) {
            dropT = 0.25
            py += 2
            onGround = false
            return
        }
        vy = -310
        onGround = false
        OS.blip(500, 30)
    }

    // ---------- enemies ----------
    function hitEnemy(e: En, dmg: number) {
        e.hp -= dmg
        e.flash = 0.06
        if (e.hp > 0) { OS.blip(1400, 10); return }
        e.alive = false
        boom(e.x, e.y - 4, e.kind >= E_TURRET ? 10 : 6)
        OS.blip(150, 60)
        if (e.kind == E_RUNNER) addScore(100)
        else if (e.kind == E_RIFLE) addScore(200)
        else if (e.kind == E_TURRET) addScore(500)
        else if (e.kind == E_GUN) addScore(1000)
        else if (e.kind == E_POD) {
            addScore(300)
            const p = new En(E_PICK, e.x, e.y)
            p.sub = randint(1, 3)
            p.vy = -120
            p.awake = true
            ens.push(p)
        } else if (e.kind == E_CORE) {
            addScore(5000)
            clearT = 3
            for (const o of ens) if (o.kind == E_GUN && o.alive) { o.alive = false; boom(o.x, o.y, 12) }
            for (let k = 0; k < 6; k++) boom(bossX - 10 + Math.random() * 30, (LH - 3) * TS - Math.random() * 90, 12)
            music.bigCrash.play()
        }
    }

    function enemyBox(e: En): number {
        // returns half width * 100 + height (packed to avoid allocating)
        if (e.kind == E_RUNNER || e.kind == E_RIFLE) return 400 + 12
        if (e.kind == E_TURRET) return 800 + 10
        if (e.kind == E_CORE) return 800 + 16
        if (e.kind == E_GUN) return 600 + 10
        return 500 + 8
    }

    function updateEnemies(dt: number) {
        const right = camX + 168
        for (let i = ens.length - 1; i >= 0; i--) {
            const e = ens[i]
            if (!e.alive) { ens.removeAt(i); continue }
            if (!e.awake) { if (e.x < right) e.awake = true; else continue }
            if (e.x < camX - 24 && e.kind != E_PICK) { ens.removeAt(i); continue }
            e.t += dt
            if (e.flash > 0) e.flash -= dt
            const dxp = px - e.x
            const dyp = (py - 8) - e.y
            if (e.kind == E_RUNNER || e.kind == E_PICK) {
                if (e.kind == E_RUNNER) {
                    // run, turn at walls, jump gaps
                    const ahead = e.x + OS.sgn(e.vx) * 5
                    if (solidAt(ahead, e.y - 6)) e.vx = -e.vx
                    if (e.vy == 0 && groundTop(Math.floor(ahead / TS)) > LH && rnd() < 0.9) e.vy = -250
                }
                e.vy = Math.min(320, e.vy + GRAV * dt)
                const ny = e.y + e.vy * dt
                if (e.vy >= 0) {
                    const land = landAt(e.x, e.y, ny)
                    if (land >= 0) { e.y = land; e.vy = 0 } else e.y = ny
                } else e.y = ny
                e.x += e.vx * dt
                if (e.y > LH * TS + 10) { e.alive = false; continue }
            } else if (e.kind == E_RIFLE) {
                e.face = dxp < 0 ? -1 : 1
                e.cd -= dt
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) { e.cd = Math.max(0.9, 2.1 - stage * 0.15) + Math.random(); enemyFire(e.x + e.face * 6, e.y - 8, px, py - 8, 80, 0) }
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                // snap aim to 8 directions
                const a = Math.round(Math.atan2(dyp, dxp) / (Math.PI / 4)) * (Math.PI / 4)
                e.sub = a
                e.cd -= dt
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) {
                    e.cd = e.kind == E_GUN ? 1.6 : Math.max(0.9, 1.6 - stage * 0.1)
                    const ox = e.x + Math.cos(a) * 9
                    const oy = e.y + Math.sin(a) * 9
                    if (e.kind == E_GUN) { for (let k = -1; k <= 1; k++) enemyFire(ox, oy, px, py - 8, 75, k * 0.25) }
                    else enemyFire(ox, oy, ox + Math.cos(a), oy + Math.sin(a), 85, 0)
                }
            } else if (e.kind == E_POD) {
                e.x += 42 * dt
                e.y = e.vy + Math.sin(e.t * 3) * 14
                if (e.x > camX + 180) { e.alive = false; continue }
            }
            // touching the player
            if (!dead && inv <= 0 && e.kind != E_CORE && e.kind != E_GUN && e.kind != E_TURRET) {
                const box = enemyBox(e)
                const hw = Math.idiv(box, 100)
                const hh = box % 100
                const ptop = prone ? py - 5 : py - 13
                if (Math.abs(e.x - px) < hw + 3 && e.y - hh < py && e.y > ptop) {
                    if (e.kind == E_PICK) {
                        weapon = e.sub
                        e.alive = false
                        addScore(500)
                        music.baDing.play()
                    } else if (e.kind != E_POD) killPlayer()
                }
            }
        }
        // runners keep coming from ahead (and later from behind too)
        spawnT -= dt
        if (spawnT <= 0 && camX < bossX - 200) {
            spawnT = Math.max(0.8, 2.6 - stage * 0.25) + Math.random()
            const fromBack = stage > 1 && Math.random() < 0.25
            const sxp = fromBack ? camX - 4 : camX + 164
            const top = groundTop(Math.floor(sxp / TS))
            if (top < LH) {
                const e = new En(E_RUNNER, sxp, top * TS)
                e.vx = fromBack ? 52 : -52
                e.awake = true
                ens.push(e)
            }
        }
        podT -= dt
        if (podT <= 0 && camX < bossX - 220) {
            podT = 14 + Math.random() * 8
            const pod = new En(E_POD, camX - 8, 0)
            pod.vy = 24 + Math.random() * 20
            pod.awake = true
            ens.push(pod)
        }
    }

    function updateBullets(dt: number) {
        for (let i = 0; i < NB; i++) {
            if (bl[i] <= 0) continue
            bl[i] -= dt
            bx[i] += bvx[i] * dt
            by[i] += bvy[i] * dt
            if (bx[i] < camX - 4 || bx[i] > camX + 164 || by[i] < -4 || by[i] > 124 || solidAt(bx[i], by[i])) {
                // bullets stop on walls, except the fortress face where the core sits
                if (!(bx[i] >= bossX - 2 && bx[i] < bossX + 6)) { bl[i] = 0; continue }
            }
            for (const e of ens) {
                if (!e.alive || !e.awake || e.kind == E_PICK) continue
                const box = enemyBox(e)
                const hw = Math.idiv(box, 100)
                const hh = box % 100
                const cy = e.kind == E_TURRET || e.kind == E_GUN || e.kind == E_CORE || e.kind == E_POD ? e.y + hh : e.y   // top-anchored kinds
                if (Math.abs(bx[i] - e.x) < hw && by[i] < cy && by[i] > cy - hh) {
                    if (bk[i] == 1) {
                        if (e.flash <= 0) hitEnemy(e, 2)       // laser: pierces, hits each target once per pass
                        if (e.kind == E_CORE || e.kind == E_GUN) { bl[i] = 0; break }
                        continue
                    }
                    bl[i] = 0
                    hitEnemy(e, 1)
                    break
                }
            }
        }
        const ptop = prone ? py - 5 : py - 13
        for (let i = 0; i < NEB; i++) {
            if (el[i] <= 0) continue
            el[i] -= dt
            ex[i] += evx[i] * dt
            ey[i] += evy[i] * dt
            if (ex[i] < camX - 8 || ex[i] > camX + 168 || ey[i] > 124 || ey[i] < -8) { el[i] = 0; continue }
            if (!dead && inv <= 0 && Math.abs(ex[i] - px) < 4 && ey[i] < py && ey[i] > ptop) { el[i] = 0; killPlayer() }
        }
        for (let i = 0; i < NX; i++) if (xt[i] > 0) xt[i] -= dt
    }

    function update() {
        const dt = clock.tick(0.04)
        if (over) return
        updatePlayer(dt)
        // camera only moves forward; it locks at the fortress
        const target = Math.min(px - 64, LW * TS - 160)
        if (target > camX) camX = target
        updateEnemies(dt)
        updateBullets(dt)
        if (clearT > 0) {
            clearT -= dt
            if (Math.random() < 0.3) boom(bossX - 10 + Math.random() * 40, (LH - 3) * TS - Math.random() * 100, 10)
            if (clearT <= 0) {
                addScore(3000)
                stage++
                generate()
                stageScore = score
                camX = 0
                px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
                for (let i = 0; i < NEB; i++) el[i] = 0
                for (let i = 0; i < NB; i++) bl[i] = 0
                spawnT = 2; podT = 5
                applyTheme()
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
            }
        }
        waveT += dt
    }

    // ---------- drawing ----------
    // sky bands per stage theme: dusk, night, day
    const SKY = hex`0e0305050f0f0e0e07070c0c`
    function applyTheme() { }

    function drawWater(t: Image, cx: number) {
        // pits are flooded: animated water where the bottom row is empty
        const tx0 = cx >> 3
        const ox = cx & 7
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            if (tiles[(LH - 1) * LW + wx] != 0) continue
            const x = tx * TS - ox
            t.fillRect(x, 112, TS, 8, 7)
            const ph = Math.floor(waveT * 6 + wx * 3) % 8
            t.setPixel(x + ph, 112, 1)
            t.setPixel(x + (ph + 4) % 8, 114, 12)
        }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        const th = ((stage - 1) % 3) * 4
        t.fillRect(0, 0, 160, 24, SKY[th])
        t.fillRect(0, 24, 160, 14, SKY[th + 1])
        t.fillRect(0, 38, 160, 14, SKY[th + 2])
        t.fillRect(0, 52, 160, 42, SKY[th + 3])
        if (th == 0) t.fillCircle(120, 36, 9, 4)
        else if (th == 4) { t.fillCircle(126, 16, 6, 1); t.fillCircle(129, 14, 5, SKY[th]) }
        else t.fillCircle(30, 14, 7, 4)
        if (th == 4) for (let k = 0; k < 14; k++) t.setPixel((k * 37 + 11) % 160, (k * 23) % 40, 12)
        const f = Math.floor(cx * 0.2) % 160
        t.drawTransparentImage(farImg, -f, 34)
        t.drawTransparentImage(farImg, 160 - f, 34)
        const m = Math.floor(cx * 0.5) % 160
        t.drawTransparentImage(midImg, -m, 50)
        t.drawTransparentImage(midImg, 160 - m, 50)
        t.fillRect(0, 94, 160, 26, 9)
        drawWater(t, cx)
        const tx0 = cx >> 3
        const ox = cx & 7
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            for (let ty = 0; ty < LH; ty++) {
                const id = tiles[ty * LW + wx]
                if (id) t.drawTransparentImage(tileImg[id], tx * TS - ox, ty * TS)
            }
        }
        // fortress lights
        if (bossX - cx < 170) {
            const bxs = bossX - cx
            for (let k = 0; k < 5; k++) {
                const on = Math.floor(waveT * 3 + k) % 3 == 0
                t.fillRect(bxs + 10 + (k % 2) * 16, 10 + k * 16, 4, 3, on ? 2 : 3)
            }
        }
        // enemies
        for (const e of ens) {
            if (!e.awake) continue
            const x = Math.floor(e.x) - cx
            const y = Math.floor(e.y)
            if (x < -20 || x > 180) continue
            const fl = e.flash > 0
            if (e.kind == E_RUNNER) {
                const fr = Math.floor(e.t * 8) % 2
                const im = e.vx > 0 ? e1R[fr] : e1L[fr]
                if (fl) t.fillRect(x - 3, y - 16, 6, 16, 1); else t.drawTransparentImage(im, x - 5, y - 16)
            } else if (e.kind == E_RIFLE) {
                if (fl) t.fillRect(x - 3, y - 16, 6, 16, 1)
                else t.drawTransparentImage(e.face > 0 ? e2R : e2L, x - 5, y - 16)
                const gx = e.face > 0 ? x + 2 : x - 9
                t.fillRect(gx, y - 10, 7, 2, 13)
                t.fillRect(gx + (e.face > 0 ? 5 : 0), y - 11, 2, 1, 15)
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                if (fl) t.fillRect(x - 7, y, 14, 8, 1); else t.drawTransparentImage(turretImg, x - 7, y)
                const ax = Math.round(Math.cos(e.sub) * 9)
                const ay = Math.round(Math.sin(e.sub) * 9)
                t.drawLine(x, y + 3, x + ax, y + 3 + ay, 15)
                t.drawLine(x + 1, y + 3, x + 1 + ax, y + 3 + ay, 13)
                t.fillCircle(x, y + 3, 2, fl ? 1 : 12)
                t.setPixel(x, y + 3, 2)
            } else if (e.kind == E_CORE) {
                t.drawTransparentImage(coreImg, x - 8, y - 2)
                const pulse = Math.floor(e.t * 6) % 2
                t.fillCircle(x, y + 9, 5, fl ? 1 : (pulse ? 2 : 3))
                t.fillCircle(x, y + 9, 2, 4)
                t.setPixel(x - 1, y + 8, 1)
            } else if (e.kind == E_POD) {
                t.drawTransparentImage(podImg[Math.floor(e.t * 8) % 2], x - 6, y + 1)
            } else if (e.kind == E_PICK) {
                if (Math.floor(e.t * 6) % 2 == 0 || e.vy == 0) {
                    t.drawTransparentImage(capImg, x - 5, y - 9)
                    t.print(e.sub == 1 ? "M" : (e.sub == 2 ? "S" : "L"), x - 2, y - 8, 1, image.font5)
                }
            }
        }
        // player
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) {
            const x = Math.floor(px) - cx
            const y = Math.floor(py)
            if (dead) {
                t.drawTransparentImage(face > 0 ? proneL : proneR, x - 8, y - 4)
            } else if (prone) {
                t.drawTransparentImage(face > 0 ? proneR : proneL, x - 8, y - 4)
                const gx = face > 0 ? x + 6 : x - 13
                t.fillRect(gx, y - 3, 7, 2, 13)
                if (muzzleT > 0) t.fillCircle(face > 0 ? gx + 8 : gx - 1, y - 3, 2, 4)
            } else if (!onGround) {
                t.drawTransparentImage(ball[Math.floor(spin) % 4], x - 5, y - 12)
            } else {
                const fr = Math.abs(vx) > 1 ? 1 + Math.floor(runT * 10) % 3 : 0
                t.drawTransparentImage(face > 0 ? pR[fr] : pL[fr], x - 5, y - 16)
                // rifle follows the aim
                const sx = x + face
                const sy = y - 9
                const ex2 = sx + Math.round(aimX * 9)
                const ey2 = sy + Math.round(aimY * 9)
                t.drawLine(sx, sy, ex2, ey2, 13)
                t.drawLine(sx, sy + 1, ex2, ey2 + 1, 15)
                t.setPixel(sx + Math.round(aimX * 3), sy + Math.round(aimY * 3), 6)
                if (muzzleT > 0) { t.fillCircle(ex2 + Math.round(aimX * 2), ey2 + Math.round(aimY * 2), 2, 4); t.setPixel(ex2 + Math.round(aimX * 2), ey2 + Math.round(aimY * 2), 1) }
            }
        }
        for (let i = 0; i < NB; i++) if (bl[i] > 0) {
            const x = Math.floor(bx[i]) - cx
            const y = Math.floor(by[i])
            if (bk[i] == 1) {
                t.drawLine(x, y, x - Math.round(bvx[i] / 40), y - Math.round(bvy[i] / 40), 7)
                t.drawLine(x, y, x - Math.round(bvx[i] / 80), y - Math.round(bvy[i] / 80), 1)
            } else if (weapon == 2) { t.fillCircle(x, y, 2, 2); t.setPixel(x, y, 1) }
            else { t.fillRect(x - 1, y - 1, 2, 2, 1); t.setPixel(x - 2, y, 4) }
        }
        for (let i = 0; i < NEB; i++) if (el[i] > 0) { t.fillRect(Math.floor(ex[i]) - cx - 1, Math.floor(ey[i]) - 1, 3, 3, 5); t.setPixel(Math.floor(ex[i]) - cx, Math.floor(ey[i]), 1) }
        for (let i = 0; i < NX; i++) if (xt[i] > 0) {
            const k = 1 - xt[i] / 0.35
            const r = Math.floor(xr[i] * (0.4 + k * 0.6))
            const X = Math.floor(xx[i]) - cx
            const Y = Math.floor(xy[i])
            t.fillCircle(X, Y, r, k < 0.5 ? 4 : 5)
            if (k > 0.3) t.fillCircle(X, Y, Math.floor(r / 2), k > 0.7 ? 3 : 2)
            if (k < 0.4) t.fillCircle(X, Y, Math.max(1, Math.floor(r / 3)), 1)
            if (k > 0.5) for (let d = 0; d < 4; d++) t.setPixel(X + Math.floor(Math.cos(d * 1.6 + xr[i]) * r * 1.4), Y + Math.floor(Math.sin(d * 1.6 + xr[i]) * r * 1.4), 11)
        }
        // HUD: medals = lives, weapon box, stage, score
        for (let i = 0; i < Math.min(lives, 6); i++) t.drawTransparentImage(medal, 3 + i * 6, 2)
        if (weapon > 0) {
            t.fillRect(42, 1, 10, 9, 15)
            t.drawRect(42, 1, 10, 9, 4)
            t.print(weapon == 1 ? "M" : (weapon == 2 ? "S" : "L"), 45, 3, 4, image.font5)
        }
        OS.shadow(t, "STAGE " + stage, 58, 3, 1, 15, image.font5)
        OS.shadow(t, "" + score, 156 - ("" + score).length * 6, 3, 1, 15, image.font5)
        if (clearT > 0) {
            t.fillRect(26, 34, 108, 14, 15)
            OS.center(t, "FORTRESS DESTROYED", 38, Math.floor(clearT * 6) % 2 ? 4 : 1, image.font5)
        }
        if (camX >= LW * TS - 161 && clearT <= 0 && !over) OS.center(t, "SHOOT THE CORE!", 22, 2, image.font5)
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 4)
    }

    function newGame() {
        const st = OS.loadState()
        stage = st ? st[0] : 1
        lives = st ? st[1] : 3
        score = st ? st[2] : 0
        nextLife = 20000
        over = false
        isNew = false
        weapon = 0
        dead = false
        best = OS.hiScore(8)
        generate()
        stageScore = score
        camX = 0
        px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
        for (let i = 0; i < NB; i++) bl[i] = 0
        for (let i = 0; i < NEB; i++) el[i] = 0
        spawnT = 2; podT = 4
        clearT = 0
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(14)
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), stageScore]
        })
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu(); else onJump() })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c 2 2 2 2 c c c c c c c c c c c c c c c c
c c c c 2 2 2 2 c c c c c c c c c c c c c c c c
c c c c d d d d c c c c c c c c c c c c c c c c
3 3 3 3 d d d d 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 5 5 3 3 3 3 3 3 3 3
3 3 3 3 9 9 9 9 f f f f f f 5 5 3 5 5 3 3 3 3 3
3 3 3 3 9 9 9 9 f f f f f f f 3 3 5 4 4 4 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 2 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 8 8 3 8 8 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 8 8 3 8 8 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
7 7 7 7 8 8 7 8 8 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        `
    }

    OS.register(8, "IRON STORM", "Run-and-gun commando", "SHOOTER", start, icon,
        "LEFT/RT=RUN;B=JUMP;DOWN+B=DROP THROUGH;A=SHOOT (HOLD);UP=AIM UP;UP+SIDE=AIM DIAGONAL;DOWN=GO PRONE;AIR+DOWN=SHOOT DOWN;PODS=WEAPON DROPS;M=MACHINE GUN;S=SPREAD SHOT;L=PIERCING LASER;GOAL=BLAST THE CORE")
}
