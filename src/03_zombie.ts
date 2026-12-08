
// ============================================================
//  GAME 3: DEAD NIGHT - top-down zombie survival horror
//   D-pad move (you face where you walk), A shoot, B reload
//   Out of ammo? A swings a melee bash. Survive the waves.
//
//  Tech: per-tile lighting (flashlight cone + ambient falloff) using
//  pre-shaded tile images, so the darkness costs nothing per pixel.
//  Zombies path-find with a BFS flow field rebuilt 4x per second
//  (one search serves every zombie), hitscan uses ray/circle maths.
// ============================================================
namespace Zombie {
    const PAL = hex`000000e8e8e0c01818600808ffd040d8b0906a9a503a5a30707880484e582c30386a4a2a3a28142a4a6a162030000000`
    // 1 white | 2 blood | 3 dark red | 4 yellow | 5 skin | 6 zombie green | 7 dark green
    // 8 grey | 9 dark grey | 10 darker | 11 brown | 12 dark brown | 13 night blue | 14 deep blue | 15 black
    const DARK = hex`0000080003000f000b000b0007000a0009000a000e000c000f000e000f000f00`

    const MW = 40
    const MH = 30
    const TS = 8
    const VW = 160
    const VH = 112
    const T_GRASS = 0
    const T_ROAD = 1
    const T_FLOOR = 2
    const T_WALL = 3
    const T_CAR = 4
    const T_TREE = 5
    const T_CRATE = 6
    const NT = 7

    class Zed {
        x: number
        y: number
        hp: number
        speed: number
        atkCd: number
        anim: number
        hitT: number
        runner: boolean
        alive: boolean
        constructor() {
            this.x = 0; this.y = 0; this.hp = 1; this.speed = 10; this.atkCd = 0
            this.anim = 0; this.hitT = 0; this.runner = false; this.alive = true
        }
    }
    class Pick {
        x: number
        y: number
        kind: number      // 0 ammo, 1 medkit
        life: number
        constructor(x: number, y: number, k: number) { this.x = x; this.y = y; this.kind = k; this.life = 15 }
    }
    class Spark {
        x: number
        y: number
        vx: number
        vy: number
        life: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0 }
    }

    let map: Buffer = null
    let solid: Buffer = null
    let flow: Buffer = null
    let queue: number[] = []
    let tileImg: Image[] = []      // [type*3 + light]
    let zedImg: Image[] = []       // [frame*3 + light], runner at +6
    let plImg: Image[] = []        // up, left, down, right
    let ammoImg: Image = null
    let medImg: Image = null
    let zeds: Zed[] = []
    let picks: Pick[] = []
    let fx: Spark[] = []

    // player
    let px = 0
    let py = 0
    let fxDir = 0
    let fyDir = 1
    let hp = 100
    let mag = 12
    let reserve = 36
    let fireCd = 0
    let reloadT = 0
    let hurtT = 0
    let flashT = 0
    let tracerT = 0
    let tx2 = 0
    let ty2 = 0
    let walkT = 0
    // game
    let wave = 0
    let toSpawn = 0
    let spawnT = 0
    let breakT = 0
    let kills = 0
    let bannerT = 0
    let flowT = 0
    let beatT = 0
    let beat2 = 0
    let flicker = 1
    let dead = false
    let deadT = 0
    let score = 0
    let best = 0
    let isNew = false
    let camX = 0
    let camY = 0
    let last = 0

    // ---------- assets ----------
    function shadeImg(src: Image, lv: number): Image {
        const out = src.clone()
        for (let k = 0; k < lv; k++)
            for (let y = 0; y < out.height; y++)
                for (let x = 0; x < out.width; x++) {
                    const c = out.getPixel(x, y)
                    if (c) out.setPixel(x, y, OS.rd(DARK, c))
                }
        return out
    }

    function noise(x: number, y: number): number {
        return (x * 73 + y * 151 + x * y * 17) % 97
    }

    function makeTile(kind: number): Image {
        const m = image.create(TS, TS)
        for (let y = 0; y < TS; y++)
            for (let x = 0; x < TS; x++) {
                const n = noise(x + kind * 3, y + kind * 5)
                let c = 0
                if (kind == T_GRASS) c = n < 12 ? 6 : (n > 88 ? 10 : 7)
                else if (kind == T_ROAD) c = n < 10 ? 10 : (n > 92 ? 8 : 9)
                else if (kind == T_FLOOR) c = ((x + y) % 4 == 0) ? 12 : 11
                else if (kind == T_WALL) {
                    const off = (Math.idiv(y, 4) % 2) * 4
                    c = (y % 4 == 3 || (x + off) % 8 == 0) ? 10 : (n < 15 ? 3 : 12)
                } else if (kind == T_CAR) {
                    c = 13
                    if (y == 0 || y == 7 || x == 0 || x == 7) c = 10
                    if (y >= 2 && y <= 5 && x >= 2 && x <= 5) c = 14
                    if (n < 14) c = 11
                } else if (kind == T_TREE) {
                    const dx = x - 3.5
                    const dy = y - 3.5
                    c = dx * dx + dy * dy < 13 ? (n < 25 ? 6 : 7) : 7
                    if (dx * dx + dy * dy > 13) c = n < 50 ? 10 : 7
                } else if (kind == T_CRATE) {
                    c = 11
                    if (x == 0 || y == 0 || x == 7 || y == 7 || x == y || x == 7 - y) c = 12
                }
                m.setPixel(x, y, c)
            }
        return m
    }

    function buildAssets() {
        tileImg = []
        for (let k = 0; k < NT; k++) {
            const base = makeTile(k)
            for (let l = 0; l < 3; l++) tileImg.push(shadeImg(base, l))
        }
        const z1 = OS.pic([
            "..666...",
            ".63636..",
            ".66666..",
            "776667..",
            "6.777.6.",
            "..777...",
            "..7.7...",
            ".77..7.."])
        const z2 = OS.pic([
            "..666...",
            ".63636..",
            ".66666..",
            ".766677.",
            ".6777.6.",
            "..777...",
            "..7.7...",
            "..7..77."])
        const r1 = OS.pic([
            "..555...",
            ".53535..",
            ".55555..",
            "225552..",
            "5.222.5.",
            "..222...",
            "..2.2...",
            ".22..2.."])
        zedImg = []
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(z1, l))
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(z2, l))
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(r1, l))
        plImg = [
            OS.pic(["...88...", "..8558..", "..5555..", ".d9dd9d.", ".d9dd9d.", "..dddd..", "..9..9..", "..9..9.."]),
            OS.pic(["..888...", ".85558..", "885555..", ".dddd9..", "9ddd9d..", ".dddd...", ".9..9...", ".9..9..."]),
            OS.pic(["..8888..", "..5555..", "..1551..", ".dddddd.", "9dddddd9", "..dddd..", "..9..9..", "..9..9.."]),
            OS.pic(["...888..", "..85558.", "..555588", "..9dddd.", "..d9ddd9", "...dddd.", "...9..9.", "...9..9."])
        ]
        ammoImg = OS.pic([".444.", "41414", "44444", "88888"])
        medImg = OS.pic(["11111", "11211", "12221", "11211", "11111"])
        for (let i = 0; i < MW * MH; i++) queue.push(0)
        for (let i = 0; i < 40; i++) fx.push(new Spark())
    }

    // ---------- world ----------
    function setT(x: number, y: number, t: number) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return
        map[y * MW + x] = t
    }
    function tileT(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return T_WALL
        return map[y * MW + x]
    }
    function isSolidT(t: number): boolean {
        return t >= T_WALL
    }
    function solidPx(x: number, y: number): boolean {
        const tx = Math.floor(x / TS)
        const ty = Math.floor(y / TS)
        if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true
        return solid[ty * MW + tx] != 0
    }
    function freeAt(x: number, y: number, r: number): boolean {
        return !solidPx(x - r, y - r) && !solidPx(x + r, y - r) && !solidPx(x - r, y + r) && !solidPx(x + r, y + r)
    }

    function buildMap() {
        map = Buffer.create(MW * MH)
        solid = Buffer.create(MW * MH)
        flow = Buffer.create(MW * MH)
        map.fill(T_GRASS)
        const roadsX = [10, 20, 30]
        const roadsY = [8, 15, 22]
        for (const rx of roadsX) for (let y = 0; y < MH; y++) { setT(rx, y, T_ROAD); setT(rx + 1, y, T_ROAD) }
        for (const ry of roadsY) for (let x = 0; x < MW; x++) { setT(x, ry, T_ROAD); setT(x, ry + 1, T_ROAD) }
        // buildings in the blocks between roads
        const bx = [1, 12, 22, 32]
        const bxe = [9, 19, 29, 38]
        const by = [1, 10, 17, 24]
        const bye = [7, 14, 21, 28]
        for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
                if (Math.random() < 0.3) continue
                const w = randint(4, bxe[i] - bx[i])
                const h = randint(3, bye[j] - by[j])
                const x0 = bx[i] + randint(0, bxe[i] - bx[i] - w + 1)
                const y0 = by[j] + randint(0, bye[j] - by[j] - h + 1)
                const hollow = w >= 5 && h >= 4 && Math.random() < 0.6
                for (let y = y0; y < y0 + h; y++)
                    for (let x = x0; x < x0 + w; x++) {
                        const edge = x == x0 || y == y0 || x == x0 + w - 1 || y == y0 + h - 1
                        setT(x, y, hollow && !edge ? T_FLOOR : T_WALL)
                    }
                if (hollow) {           // doors
                    setT(x0 + (w >> 1), y0 + h - 1, T_FLOOR)
                    setT(x0, y0 + (h >> 1), T_FLOOR)
                    if (Math.random() < 0.5) setT(x0 + w - 1, y0 + 1, T_FLOOR)
                }
            }
        // props
        for (let k = 0; k < 9; k++) {
            const horiz = Math.random() < 0.5
            if (horiz) { const y = roadsY[randint(0, 2)] + randint(0, 1); const x = randint(1, MW - 3); setT(x, y, T_CAR); setT(x + 1, y, T_CAR) }
            else { const x = roadsX[randint(0, 2)] + randint(0, 1); const y = randint(1, MH - 3); setT(x, y, T_CAR); setT(x, y + 1, T_CAR) }
        }
        for (let k = 0; k < 40; k++) {
            const x = randint(1, MW - 2)
            const y = randint(1, MH - 2)
            if (tileT(x, y) == T_GRASS) setT(x, y, Math.random() < 0.7 ? T_TREE : T_CRATE)
        }
        for (let x = 0; x < MW; x++) { setT(x, 0, T_WALL); setT(x, MH - 1, T_WALL) }
        for (let y = 0; y < MH; y++) { setT(0, y, T_WALL); setT(MW - 1, y, T_WALL) }
        // clear the start crossroads
        for (let y = 13; y <= 18; y++) for (let x = 18; x <= 23; x++) if (isSolidT(tileT(x, y))) setT(x, y, T_ROAD)
        for (let i = 0; i < MW * MH; i++) solid[i] = isSolidT(map[i]) ? 1 : 0
    }

    // BFS from the player's tile; every zombie reads it
    function buildFlow() {
        flow.fill(255)
        const s = Math.floor(py / TS) * MW + Math.floor(px / TS)
        flow[s] = 0
        let head = 0
        let tail = 0
        queue[tail++] = s
        while (head < tail) {
            const i = queue[head++]
            const d = flow[i] + 1
            if (d >= 250) continue
            const x = i % MW
            if (x > 0 && !solid[i - 1] && flow[i - 1] == 255) { flow[i - 1] = d; queue[tail++] = i - 1 }
            if (x < MW - 1 && !solid[i + 1] && flow[i + 1] == 255) { flow[i + 1] = d; queue[tail++] = i + 1 }
            if (i >= MW && !solid[i - MW] && flow[i - MW] == 255) { flow[i - MW] = d; queue[tail++] = i - MW }
            if (i < MW * (MH - 1) && !solid[i + MW] && flow[i + MW] == 255) { flow[i + MW] = d; queue[tail++] = i + MW }
        }
    }

    // ---------- game flow ----------
    function reset() {
        buildMap()
        px = 20 * TS + 8
        py = 15 * TS + 8
        fxDir = 0; fyDir = 1
        hp = 100; mag = 12; reserve = 36
        fireCd = 0; reloadT = 0; hurtT = 0; flashT = 0; tracerT = 0
        wave = 0; toSpawn = 0; spawnT = 0; breakT = 2.5; kills = 0
        zeds = []; picks = []
        for (const f of fx) f.life = 0
        dead = false; deadT = 0; isNew = false
        best = OS.hiScore(2)
        buildFlow()
    }

    function startWave() {
        wave++
        toSpawn = 4 + wave * 3
        spawnT = 0.5
        bannerT = 2.2
        music.siren.play()
    }

    function spawnZed() {
        for (let tries = 0; tries < 30; tries++) {
            const x = randint(1, MW - 2)
            const y = randint(1, MH - 2)
            const i = y * MW + x
            if (solid[i] || flow[i] == 255) continue
            const wx = x * TS + 4
            const wy = y * TS + 4
            if ((wx - px) * (wx - px) + (wy - py) * (wy - py) < 100 * 100) continue
            const z = new Zed()
            z.x = wx; z.y = wy
            z.runner = wave >= 3 && Math.random() < 0.25
            z.hp = 2 + (wave >> 1) - (z.runner ? 1 : 0)
            z.speed = Math.min(34, 15 + wave * 1.5) * (z.runner ? 1.5 : 1) + Math.random() * 4 - 2
            z.anim = Math.random()
            zeds.push(z)
            toSpawn--
            return
        }
    }

    function burst(x: number, y: number, n: number, sp: number) {
        for (const f of fx) {
            if (n <= 0) break
            if (f.life > 0) continue
            const a = Math.random() * 6.28
            const v = sp * (0.4 + Math.random() * 0.6)
            f.x = x; f.y = y; f.vx = Math.cos(a) * v; f.vy = Math.sin(a) * v; f.life = 0.35 + Math.random() * 0.3
            n--
        }
    }

    function hitZed(z: Zed, dmg: number, kx: number, ky: number) {
        z.hp -= dmg
        z.hitT = 0.1
        const nx = z.x + kx * 3
        const ny = z.y + ky * 3
        if (freeAt(nx, ny, 3)) { z.x = nx; z.y = ny }
        burst(z.x, z.y, 4, 30)
        if (z.hp <= 0) {
            z.alive = false
            kills++
            burst(z.x, z.y, 8, 45)
            const r = Math.random()
            if (r < 0.25) picks.push(new Pick(z.x, z.y, 0))
            else if (r < 0.35) picks.push(new Pick(z.x, z.y, 1))
            OS.blip(120, 80)
        }
    }

    // wall distance along a unit ray (2px steps, max 150)
    function wallDist(ox: number, oy: number, dx: number, dy: number): number {
        for (let d = 0; d < 150; d += 2) if (solidPx(ox + dx * d, oy + dy * d)) return d
        return 150
    }

    function shoot() {
        const wd = wallDist(px, py, fxDir, fyDir)
        let best: Zed = null
        let bestD = wd
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            const along = rx * fxDir + ry * fyDir
            if (along <= 0 || along >= bestD) continue
            const perp = rx * fyDir - ry * fxDir
            if (perp * perp < 20) { best = z; bestD = along }
        }
        tx2 = px + fxDir * bestD
        ty2 = py + fyDir * bestD
        tracerT = 0.06
        flashT = 0.06
        if (best) hitZed(best, 1, fxDir, fyDir)
        else burst(tx2, ty2, 2, 20)
        music.pewPew.play()
    }

    function melee() {
        let any = false
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            if (rx * rx + ry * ry < 13 * 13 && rx * fxDir + ry * fyDir > -2) { hitZed(z, 1, fxDir * 2, fyDir * 2); any = true }
        }
        OS.blip(any ? 200 : 90, 50)
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (dead) { deadT += dt; return }

        // ----- player -----
        let mx = 0
        let my = 0
        if (controller.left.isPressed()) mx -= 1
        if (controller.right.isPressed()) mx += 1
        if (controller.up.isPressed()) my -= 1
        if (controller.down.isPressed()) my += 1
        if (mx != 0 || my != 0) {
            const inv = (mx != 0 && my != 0) ? 0.7071 : 1
            fxDir = mx * inv
            fyDir = my * inv
            const sp = 44 * dt
            const nx = px + fxDir * sp
            const ny = py + fyDir * sp
            if (freeAt(nx, py, 3)) px = nx
            if (freeAt(px, ny, 3)) py = ny
            walkT += dt
        }

        fireCd -= dt
        if (reloadT > 0) {
            reloadT -= dt
            if (reloadT <= 0) {
                const n = Math.min(12 - mag, reserve)
                mag += n
                reserve -= n
                OS.blip(500, 40)
            }
        }
        if (controller.A.isPressed() && fireCd <= 0 && reloadT <= 0) {
            if (mag > 0) { mag--; shoot(); fireCd = 0.2 }
            else if (reserve > 0) reloadT = 1.1
            else { melee(); fireCd = 0.4 }
        }

        // ----- waves -----
        if (toSpawn > 0) {
            spawnT -= dt
            if (spawnT <= 0) {
                if (zeds.length < 32) spawnZed()
                spawnT = Math.max(0.35, 1.6 - wave * 0.1)
            }
        } else if (zeds.length == 0) {
            breakT -= dt
            if (breakT <= 0) { startWave(); breakT = 4 }
        }
        if (bannerT > 0) bannerT -= dt

        flowT -= dt
        if (flowT <= 0) { flowT = 0.25; buildFlow() }

        // ----- zombies -----
        let nearest = 9999
        for (let i = zeds.length - 1; i >= 0; i--) {
            const z = zeds[i]
            if (!z.alive) { zeds.removeAt(i); continue }
            z.anim += dt
            if (z.hitT > 0) z.hitT -= dt
            z.atkCd -= dt
            const dx = px - z.x
            const dy = py - z.y
            const d2 = dx * dx + dy * dy
            if (d2 < nearest) nearest = d2
            let vx = 0
            let vy = 0
            if (d2 < 22 * 22) {
                const d = Math.sqrt(d2) + 0.01
                vx = dx / d; vy = dy / d
            } else {
                const tx = Math.floor(z.x / TS)
                const ty = Math.floor(z.y / TS)
                const i0 = ty * MW + tx
                let bi = i0
                let bd = flow[i0]
                if (tx > 0 && flow[i0 - 1] < bd) { bd = flow[i0 - 1]; bi = i0 - 1 }
                if (tx < MW - 1 && flow[i0 + 1] < bd) { bd = flow[i0 + 1]; bi = i0 + 1 }
                if (ty > 0 && flow[i0 - MW] < bd) { bd = flow[i0 - MW]; bi = i0 - MW }
                if (ty < MH - 1 && flow[i0 + MW] < bd) { bd = flow[i0 + MW]; bi = i0 + MW }
                const gx = (bi % MW) * TS + 4 - z.x
                const gy = Math.idiv(bi, MW) * TS + 4 - z.y
                const gl = Math.sqrt(gx * gx + gy * gy) + 0.01
                vx = gx / gl; vy = gy / gl
            }
            const sp = z.speed * dt * (z.hitT > 0 ? 0.3 : 1)
            const nx = z.x + vx * sp
            const ny = z.y + vy * sp
            if (freeAt(nx, z.y, 3)) z.x = nx
            if (freeAt(z.x, ny, 3)) z.y = ny
            if (d2 < 8 * 8 && z.atkCd <= 0) {
                z.atkCd = 1
                hp -= z.runner ? 8 : 12
                hurtT = 0.3
                music.zapped.play()
                if (hp <= 0) {
                    hp = 0
                    dead = true
                    score = kills * 10 + Math.max(0, wave - 1) * 50
                    isNew = OS.submitScore(2, score)
                    best = OS.hiScore(2)
                    music.wawawawaa.play()
                }
            }
        }
        // separation so the horde spreads out
        for (let i = 0; i < zeds.length; i++) {
            const a = zeds[i]
            for (let j = i + 1; j < zeds.length; j++) {
                const b = zeds[j]
                const dx = b.x - a.x
                const dy = b.y - a.y
                const d2 = dx * dx + dy * dy
                if (d2 < 36 && d2 > 0.01) {
                    const d = Math.sqrt(d2)
                    const push = (6 - d) * 0.25
                    const ux = dx / d * push
                    const uy = dy / d * push
                    if (freeAt(a.x - ux, a.y - uy, 3)) { a.x -= ux; a.y -= uy }
                    if (freeAt(b.x + ux, b.y + uy, 3)) { b.x += ux; b.y += uy }
                }
            }
        }

        // ----- pickups -----
        for (let i = picks.length - 1; i >= 0; i--) {
            const p = picks[i]
            p.life -= dt
            if (p.life <= 0) { picks.removeAt(i); continue }
            if ((p.x - px) * (p.x - px) + (p.y - py) * (p.y - py) < 49) {
                if (p.kind == 0) reserve = Math.min(99, reserve + 12)
                else hp = Math.min(100, hp + 30)
                picks.removeAt(i)
                music.baDing.play()
            }
        }

        // ----- effects -----
        for (const f of fx) {
            if (f.life <= 0) continue
            f.life -= dt
            f.x += f.vx * dt
            f.y += f.vy * dt
            f.vx *= 0.9
            f.vy *= 0.9
        }
        if (tracerT > 0) tracerT -= dt
        if (flashT > 0) flashT -= dt
        if (hurtT > 0) hurtT -= dt
        flicker = Math.random() < 0.02 ? 0.75 : Math.min(1, flicker + dt * 2)

        // heartbeat when something is close
        beatT -= dt
        if (nearest < 90 * 90 && beatT <= 0) {
            beatT = nearest < 45 * 45 ? 0.55 : 0.95
            OS.blip(55, 60)
            beat2 = 0.16
        }
        if (beat2 > 0) { beat2 -= dt; if (beat2 <= 0) OS.blip(48, 60) }

        camX = Math.max(0, Math.min(MW * TS - VW, Math.floor(px - VW / 2)))
        camY = Math.max(0, Math.min(MH * TS - VH, Math.floor(py - VH / 2)))
    }

    // light level 0 bright .. 3 black at a world point
    function lightAt(wx: number, wy: number): number {
        const dx = wx - px
        const dy = wy - py
        const d2 = (dx * dx + dy * dy) / (flicker * flicker)
        const boost = flashT > 0 ? 1.8 : 1
        if (d2 < 14 * 14 * boost) return 0
        const dot = dx * fxDir + dy * fyDir
        if (dot > 0 && dot * dot > d2 * 0.7 * flicker) {
            if (d2 < 44 * 44 * boost) return 0
            if (d2 < 66 * 66 * boost) return 1
            if (d2 < 86 * 86 * boost) return 2
            return 3
        }
        if (d2 < 24 * 24 * boost) return 1
        if (d2 < 34 * 34 * boost) return 2
        return 3
    }

    function render(t: Image) {
        const tx0 = camX >> 3
        const ty0 = camY >> 3
        const ox = camX & 7
        const oy = camY & 7
        for (let ty = 0; ty <= 14; ty++) {
            const wy = ty0 + ty
            if (wy >= MH) break
            for (let tx = 0; tx <= 20; tx++) {
                const wx = tx0 + tx
                if (wx >= MW) break
                const l = lightAt(wx * TS + 4, wy * TS + 4)
                if (l == 3) continue
                t.drawImage(tileImg[map[wy * MW + wx] * 3 + l], tx * TS - ox, ty * TS - oy)
            }
        }
        // pickups
        for (const p of picks) {
            if (p.life < 3 && Math.floor(p.life * 8) % 2 == 0) continue
            if (lightAt(p.x, p.y) == 3) continue
            t.drawTransparentImage(p.kind == 0 ? ammoImg : medImg, Math.floor(p.x - camX) - 2, Math.floor(p.y - camY) - 2)
        }
        // zombies (red eyes glow in the dark)
        for (const z of zeds) {
            const sx = Math.floor(z.x - camX) - 4
            const sy = Math.floor(z.y - camY) - 4
            if (sx < -8 || sy < -8 || sx > VW || sy > VH) continue
            const l = lightAt(z.x, z.y)
            if (l == 3) {
                if (Math.floor(z.anim * 3) % 4 != 0) { t.setPixel(sx + 2, sy + 1, 2); t.setPixel(sx + 4, sy + 1, 2) }
                continue
            }
            const frame = z.runner ? 2 : (Math.floor(z.anim * 4) % 2)
            if (z.hitT > 0) t.drawTransparentImage(zedImg[frame * 3], sx, sy)
            else t.drawTransparentImage(zedImg[frame * 3 + l], sx, sy)
            if (z.hitT > 0) t.setPixel(sx + 3, sy + 3, 2)
        }
        // blood / sparks
        for (const f of fx) if (f.life > 0) t.setPixel(Math.floor(f.x - camX), Math.floor(f.y - camY), f.life > 0.3 ? 2 : 3)
        // tracer + muzzle flash
        if (tracerT > 0) {
            t.drawLine(Math.floor(px - camX + fxDir * 5), Math.floor(py - camY + fyDir * 5), Math.floor(tx2 - camX), Math.floor(ty2 - camY), 4)
            t.fillCircle(Math.floor(px - camX + fxDir * 6), Math.floor(py - camY + fyDir * 6), 2, 4)
        }
        // player
        let pi = 2
        if (Math.abs(fxDir) > Math.abs(fyDir)) pi = fxDir < 0 ? 1 : 3
        else pi = fyDir < 0 ? 0 : 2
        const bob = Math.floor(walkT * 8) % 2
        if (!(hurtT > 0 && Math.floor(hurtT * 30) % 2 == 0)) t.drawTransparentImage(plImg[pi], Math.floor(px - camX) - 4, Math.floor(py - camY) - 4 - bob)

        // HUD
        t.fillRect(0, VH, VW, 8, 14)
        t.fillRect(2, VH + 2, 40, 4, 3)
        t.fillRect(2, VH + 2, Math.floor(40 * hp / 100), 4, hp > 30 ? 2 : (Math.floor(control.millis() / 150) % 2 == 0 ? 2 : 1))
        const ammoS = reloadT > 0 ? "RELOAD" : (mag + "/" + reserve)
        t.print(ammoS, 46, VH + 2, mag == 0 ? 2 : 4, image.font5)
        t.print("W" + wave, 96, VH + 2, 1, image.font5)
        t.print("K" + kills, 124, VH + 2, 8, image.font5)

        if (hurtT > 0) { t.drawRect(0, 0, VW, VH, 2); t.drawRect(1, 1, VW - 2, VH - 2, 3) }
        if (bannerT > 0) {
            OS.center(t, "WAVE " + wave, 40, Math.floor(bannerT * 6) % 2 == 0 ? 2 : 1, image.font8)
            OS.center(t, "SURVIVE", 52, 8, image.font5)
        }
        if (wave == 0 && breakT > 0) OS.center(t, "THEY ARE COMING...", 40, 8, image.font5)
        if (mag == 0 && reserve == 0 && !dead) OS.center(t, "NO AMMO - A TO BASH", 4, 2, image.font5)
        else if (mag == 0 && reloadT <= 0 && !dead) OS.center(t, "B: RELOAD", 4, 4, image.font5)
        if (dead && deadT > 0.8) OS.endCard(t, "YOU DIED", score, best, isNew, 15, 1, 2)
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(15)
        buildAssets()
        reset()
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (dead) { if (deadT > 1) OS.toMenu(); return }
            if (reloadT <= 0 && mag < 12 && reserve > 0) { reloadT = 1.1; OS.blip(300, 40) }
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (dead && deadT > 1) reset()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(15)
        m.fillCircle(12, 11, 8, 7)
        m.fillRect(6, 7, 12, 2, 6)
        m.fillRect(7, 10, 3, 3, 15); m.fillRect(14, 10, 3, 3, 15)
        m.setPixel(8, 11, 2); m.setPixel(15, 11, 2)
        m.fillRect(8, 15, 8, 3, 15)
        m.setPixel(9, 15, 1); m.setPixel(12, 16, 1); m.setPixel(14, 15, 1)
        m.fillRect(9, 19, 6, 5, 6)
        m.setPixel(17, 13, 2); m.setPixel(18, 14, 2)
        return m
    }

    OS.register(2, "DEAD NIGHT", "Zombie survival", "HORROR", start, icon)
}
