
// ============================================================
//  GAME 10: NIGHT HUNTER - gothic action platformer
//   Left/Right walk, Down crouch, B jump (committed arc: choose
//   your jump before you leave the ground), A crack the whip,
//   Up + A throw your sub-weapon (dagger or axe, costs 1 heart).
//   Whip candles for hearts and items, whip cracked walls for
//   meat. Getting hit knocks you back - mind the pits.
//   Defeat the Night Wyrm at the end of every stage.
//
//  Tech: enemies and candles sleep until on screen; one shared pool for
//  enemy projectiles; the night sky is pre-rendered once and the
//  pillars are 2 fillRects each for parallax; all actors are drawn
//  from rectangles so no sprite sheets are stored.
// ============================================================
namespace Night {
    const PAL = hex`000000f0f0e8d02828701818ffd848ff8020e8b8908a5a2a8a8a984a4a5a3a285822183af0e8a0d8d0c058a0480a0810`
    // 1 white | 2 red | 3 dark red | 4 flame | 5 orange | 6 skin | 7 leather | 8 stone | 9 dark stone
    // 10 night | 11 deep night | 12 moon | 13 bone | 14 zombie green | 15 black
    const TS = 8
    const LH = 15
    const T_FLOOR = 1
    const T_BRICK = 2
    const T_BLOCK = 3
    const T_CRACK = 4
    const GRAV = 720
    const M_ZOMBIE = 0
    const M_BAT = 1
    const M_SKEL = 2
    const M_WISP = 3
    const M_KNIGHT = 4
    const M_BOSS = 5
    const I_HEART = 0
    const I_BIG = 1
    const I_BAG = 2
    const I_DAGGER = 3
    const I_AXE = 4
    const I_WHIP = 5
    const I_MEAT = 6
    const NP = 12

    class Mob {
        kind: number; x: number; y: number; vx: number; vy: number; hp: number; t: number; cd: number
        alive: boolean; awake: boolean; face: number; flash: number; homeX: number; homeY: number; st: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.cd = 1.5
            this.alive = true; this.awake = false; this.face = -1; this.flash = 0; this.homeX = x; this.homeY = y; this.st = 0
            this.hp = kind == M_SKEL ? 2 : (kind == M_KNIGHT ? 4 : 1)
        }
    }
    class Item {
        kind: number; x: number; y: number; vy: number; life: number
        constructor(kind: number, x: number, y: number) { this.kind = kind; this.x = x; this.y = y; this.vy = -60; this.life = 8 }
    }

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let sky: Image = null
    let mobs: Mob[] = []
    let items: Item[] = []
    let candles: number[] = []          // packed x*1000 + y, -1 when broken
    let clock: OS.Clock = null
    // projectile pool: kind 0 bone, 1 fireball, 2 dagger (player), 3 axe (player)
    const qx: number[] = []
    const qy: number[] = []
    const qvx: number[] = []
    const qvy: number[] = []
    const ql: number[] = []
    const qk: number[] = []

    // player
    let px = 0
    let py = 0
    let vx = 0
    let vy = 0
    let face = 1
    let onGround = false
    let crouch = false
    let hp = 16
    let hearts = 5
    let sub = 0                 // 0 none, 1 dagger, 2 axe
    let whipLong = false
    let whipT = -1              // <0 idle, otherwise time into the attack
    let whipHit = false
    let hurtT = 0               // knockback (no control)
    let inv = 0
    let walkT = 0
    let dead = false
    let deadT = 0
    // game
    let camX = 0
    let stage = 1
    let lives = 3
    let score = 0
    let time = 300
    let bossOn = false
    let arenaX = 0
    let boss: Mob = null
    let clearT = 0
    let spawnT = 3
    let over = false
    let best = 0
    let isNew = false
    let seed = 1

    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number { return a + Math.floor(rnd() * (b - a + 1)) }

    // ---------- art ----------
    function buildArt() {
        tileImg = [null,
            OS.pic(["88888888", "81111118", "89999998", "99999999", "89999899", "99999999", "99899999", "99999999"]),
            OS.pic(["99999999", "9b999b99", "bbbbbbbb", "999b9999", "999b9999", "bbbbbbbb", "9b9999b9", "99999999"]),
            OS.pic(["88888888", "81111189", "81888889", "81888889", "81888889", "81888889", "89999999", "99999999"]),
            OS.pic(["88888888", "81111189", "818b8889", "818bb889", "8188b889", "81888b89", "89999999", "99999999"])
        ]
        sky = image.create(160, 120)
        const bands = [11, 11, 11, 10, 10, 10]
        for (let i = 0; i < bands.length; i++) sky.fillRect(0, i * 20, 160, 20, bands[i])
        for (let i = 0; i < 40; i++) sky.setPixel((i * 53 + 7) % 160, (i * 29 + 3) % 70, i % 3 == 0 ? 12 : 1)
        sky.fillCircle(124, 26, 12, 12)
        sky.fillCircle(129, 22, 10, 11)                         // crescent
        // distant castle
        sky.fillRect(10, 70, 140, 50, 15)
        const towers = [14, 38, 70, 102, 132]
        for (let k = 0; k < towers.length; k++) {
            const h = 30 + (k * 17) % 22
            sky.fillRect(towers[k], 70 - h, 10, h, 15)
            sky.fillRect(towers[k] - 1, 68 - h, 12, 3, 15)
            sky.setPixel(towers[k] + 4, 76 - h, 4)
        }
        for (let i = 0; i < NP; i++) { qx.push(0); qy.push(0); qvx.push(0); qvy.push(0); ql.push(0); qk.push(0) }
    }

    // ---------- level ----------
    function setT(tx: number, ty: number, v: number) {
        if (tx >= 0 && ty >= 0 && tx < LW && ty < LH) tiles[ty * LW + tx] = v
    }
    function getT(tx: number, ty: number): number {
        if (tx < 0 || tx >= LW) return T_BRICK
        if (ty < 0 || ty >= LH) return 0
        return tiles[ty * LW + tx]
    }
    function solidT(t: number): boolean { return t != 0 }
    function solidAt(x: number, y: number): boolean { return solidT(getT(Math.floor(x / TS), Math.floor(y / TS))) }

    function generate() {
        seed = stage * 7717 + 3
        LW = Math.min(150 + stage * 20, 260)
        tiles = Buffer.create(LW * LH)
        mobs = []
        items = []
        candles = []
        let tx = 0
        let h = 2
        while (tx < LW - 26) {
            let len = rint(5, 11)
            if (tx < 10) { len = 10; h = 2 }
            else if (rnd() < 0.14 && tx > 14) { tx += rint(2, 3); continue }      // pit
            else h = Math.max(2, Math.min(5, h + rint(-1, 1)))
            for (let k = 0; k < len; k++) for (let yy = LH - h; yy < LH; yy++) setT(tx + k, yy, yy == LH - h ? T_FLOOR : T_BRICK)
            const top = LH - h
            // candles at hip height
            for (let k = 1; k < len; k += rint(3, 5)) candles.push((tx + k) * TS * 1000 + top * TS - 14)
            if (tx > 12) {
                if (rnd() < 0.4 && len >= 6) {               // raised blocks, sometimes cracked
                    const b0 = tx + rint(1, len - 3)
                    const bh = rint(3, 4)
                    for (let k = 0; k < 2; k++) setT(b0 + k, top - bh, rnd() < 0.3 ? T_CRACK : T_BLOCK)
                    if (rnd() < 0.5) candles.push(b0 * TS * 1000 + (top - bh) * TS - 12)
                }
                const r = rnd()
                const mx = (tx + rint(2, len - 2)) * TS
                if (r < 0.22 + stage * 0.03) mobs.push(new Mob(M_SKEL, mx, top * TS))
                else if (r < 0.42) mobs.push(new Mob(M_BAT, mx, top * TS - rint(28, 50)))
                else if (r < 0.5 + stage * 0.04) mobs.push(new Mob(M_KNIGHT, mx, top * TS))
            }
            tx += len
        }
        // boss arena: flat floor walled at the end
        for (let k = tx; k < LW; k++) for (let yy = LH - 2; yy < LH; yy++) setT(k, yy, yy == LH - 2 ? T_FLOOR : T_BRICK)
        for (let yy = 0; yy < LH - 2; yy++) setT(LW - 1, yy, T_BRICK)
        arenaX = (LW - 20) * TS
        for (let k = 0; k < 3; k++) candles.push((LW - 18 + k * 6) * TS * 1000 + (LH - 2) * TS - 14)
    }

    // ---------- helpers ----------
    function project(kind: number, x: number, y: number, vx0: number, vy0: number) {
        for (let i = 0; i < NP; i++) if (ql[i] <= 0) {
            qk[i] = kind; qx[i] = x; qy[i] = y; qvx[i] = vx0; qvy[i] = vy0; ql[i] = 3
            return
        }
    }
    function dropItem(x: number, y: number) {
        const r = Math.random()
        let k = I_HEART
        if (r < 0.15) k = I_BIG
        else if (r < 0.25) k = I_BAG
        else if (r < 0.31) k = I_DAGGER
        else if (r < 0.37) k = I_AXE
        else if (r < 0.43 && !whipLong) k = I_WHIP
        items.push(new Item(k, x, y))
    }
    function hurt(d: number, fromX: number) {
        if (inv > 0 || dead || clearT > 0) return
        hp -= d
        inv = 1.5
        music.zapped.play()
        if (hp <= 0) { die(); return }
        hurtT = 1
        whipT = -1
        vy = -160
        vx = (px < fromX ? -1 : 1) * 55
        onGround = false
    }
    function die() {
        if (dead) return
        dead = true
        deadT = 0
        hp = 0
        music.wawawawaa.play()
    }
    function respawnOrEnd() {
        lives--
        if (lives < 0) {
            over = true
            isNew = OS.submitScore(9, score)
            best = OS.hiScore(9)
            return
        }
        dead = false
        hp = 16
        time = 300
        inv = 2
        hurtT = 0
        whipT = -1
        // restart at the arena gate if the boss was reached, otherwise at a safe floor near the camera
        let sx = bossOn ? arenaX + 16 : Math.max(16, camX + 24)
        for (let k = 0; k < 40; k++) {
            const tx = Math.floor(sx / TS)
            let found = false
            for (let ty = 2; ty < LH; ty++) if (solidT(getT(tx, ty))) { if (!solidT(getT(tx, ty - 1)) && !solidT(getT(tx, ty - 2))) { py = ty * TS; found = true } break }
            if (found) break
            sx += TS
        }
        px = sx
        vx = 0
        vy = 0
        for (let i = 0; i < NP; i++) ql[i] = 0
        if (boss) { boss.x = arenaX + 120; boss.y = 30; boss.st = 0; boss.t = 0 }
    }

    // ---------- player ----------
    function updatePlayer(dt: number) {
        if (dead) { deadT += dt; if (deadT > 1.6) respawnOrEnd(); return }
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const h = (r ? 1 : 0) - (l ? 1 : 0)
        if (hurtT > 0) {
            hurtT -= dt
        } else if (onGround) {
            crouch = controller.down.isPressed() && whipT < 0
            if (whipT >= 0) vx = 0                          // planted while whipping
            else {
                if (h != 0) face = h
                vx = crouch ? 0 : h * 46
                if (h != 0 && !crouch) walkT += dt
            }
        }
        // whip timeline: windup 0.1, active 0.14, recover 0.1
        if (whipT >= 0) {
            whipT += dt
            if (whipT > 0.34) whipT = -1
        }
        // vertical
        vy = Math.min(300, vy + GRAV * dt)
        const ny = py + vy * dt
        if (vy >= 0) {
            if (solidAt(px - 2, ny) || solidAt(px + 2, ny)) {
                py = Math.floor(ny / TS) * TS
                if (!onGround) { hurtT = Math.min(hurtT, 0.15); vx = 0 }
                vy = 0
                onGround = true
            } else { py = ny; onGround = false }
        } else {
            if (solidAt(px, ny - 14)) vy = 0
            else py = ny
            onGround = false
        }
        const nx = px + vx * dt
        const hh = crouch ? 8 : 14
        if (!solidAt(nx + 3 * OS.sgn(vx), py - 2) && !solidAt(nx + 3 * OS.sgn(vx), py - hh)) px = nx
        else if (!onGround) vx = 0
        const minX = bossOn ? arenaX + 4 : 4
        if (px < minX) px = minX
        if (py > LH * TS + 12) die()
        if (inv > 0) inv -= dt
    }

    function onJump() {
        if (over) { OS.toMenu(); return }
        if (dead || !onGround || whipT >= 0 || hurtT > 0 || clearT > 0) return
        const h = (controller.right.isPressed() ? 1 : 0) - (controller.left.isPressed() ? 1 : 0)
        if (h != 0) face = h
        vx = h * 48             // locked for the whole jump
        vy = -240
        onGround = false
        crouch = false
        OS.blip(420, 25)
    }

    function onAttack() {
        if (over) { newGame(); return }
        if (dead || hurtT > 0 || whipT >= 0 || clearT > 0) return
        if (controller.up.isPressed() && sub > 0 && hearts > 0) {
            let alive = 0
            for (let i = 0; i < NP; i++) if (ql[i] > 0 && qk[i] >= 2) alive++
            if (alive < 2) {
                hearts--
                if (sub == 1) project(2, px + face * 6, py - 10, face * 150, 0)
                else project(3, px + face * 4, py - 12, face * 70, -230)
                OS.blip(700, 30)
                return
            }
        }
        whipT = 0
        whipHit = false
        OS.blip(220, 30)
    }

    // whip reach during its active frames (0.10 - 0.24 s)
    function whipActive(): boolean { return whipT >= 0.1 && whipT <= 0.24 }
    function whipLen(): number { return whipLong ? 34 : 24 }
    function whipY(): number { return crouch ? py - 6 : py - 11 }
    function whipHits(x: number, y: number, r: number): boolean {
        if (!whipActive()) return false
        const x0 = face > 0 ? px + 4 : px - 4 - whipLen()
        const x1 = face > 0 ? px + 4 + whipLen() : px - 4
        return x + r >= x0 && x - r <= x1 && Math.abs(y - whipY()) <= r + 3
    }

    // ---------- world ----------
    function damageMob(m: Mob, d: number) {
        if (m.flash > 0) return
        m.hp -= d
        m.flash = 0.25
        OS.blip(1000, 15)
        if (m.hp <= 0) {
            m.alive = false
            score += m.kind == M_BOSS ? 3000 : (m.kind == M_KNIGHT ? 500 : (m.kind == M_SKEL || m.kind == M_WISP ? 300 : (m.kind == M_BAT ? 200 : 100)))
            if (m.kind == M_BOSS) { clearT = 3.5; music.bigCrash.play() }
            else if (Math.random() < 0.15) items.push(new Item(I_HEART, m.x, m.y - 6))
            music.smallCrash.play()
        } else if (m.kind == M_KNIGHT) m.x += face * 6
    }

    function updateWorld(dt: number) {
        const left = camX - 24
        const right = camX + 184
        // candles and cracked blocks
        if (whipActive() && !whipHit) {
            for (let i = 0; i < candles.length; i++) {
                const c = candles[i]
                if (c < 0) continue
                const cx = Math.idiv(c, 1000)
                const cy = c % 1000
                if (whipHits(cx, cy, 4)) { candles[i] = -1; dropItem(cx, cy); OS.blip(1300, 20) }
            }
            const wy = Math.floor(whipY() / TS)
            for (let k = 0; k < 2; k++) {
                const tx = Math.floor((px + face * (8 + k * 12)) / TS)
                for (let dy = -1; dy <= 0; dy++) if (getT(tx, wy + dy) == T_CRACK) {
                    setT(tx, wy + dy, 0)
                    if (Math.random() < 0.5) items.push(new Item(I_MEAT, tx * TS + 4, (wy + dy) * TS))
                    music.smallCrash.play()
                }
            }
        }
        // items
        for (let i = items.length - 1; i >= 0; i--) {
            const it = items[i]
            it.life -= dt
            if (it.life <= 0) { items.removeAt(i); continue }
            it.vy = Math.min(120, it.vy + 300 * dt)
            const ny = it.y + it.vy * dt
            if (solidAt(it.x, ny)) { it.vy = 0; it.y = Math.floor(ny / TS) * TS } else it.y = ny
            if (Math.abs(it.x - px) < 7 && it.y > py - 16 && it.y < py + 2 && !dead) {
                if (it.kind == I_HEART) hearts++
                else if (it.kind == I_BIG) hearts += 5
                else if (it.kind == I_BAG) score += 500
                else if (it.kind == I_DAGGER) sub = 1
                else if (it.kind == I_AXE) sub = 2
                else if (it.kind == I_WHIP) { whipLong = true; music.powerUp.play() }
                else if (it.kind == I_MEAT) hp = Math.min(16, hp + 6)
                hearts = Math.min(99, hearts)
                if (it.kind != I_WHIP) OS.blip(1500, 30)
                items.removeAt(i)
            }
        }
        // monsters
        for (let i = mobs.length - 1; i >= 0; i--) {
            const m = mobs[i]
            if (!m.alive) { mobs.removeAt(i); continue }
            if (!m.awake) { if (m.x < right && m.x > left) m.awake = true; else continue }
            if (m.kind != M_BOSS && (m.x < left - 60 || m.x > right + 60)) { if (m.kind == M_ZOMBIE || m.kind == M_WISP) mobs.removeAt(i); continue }
            m.t += dt
            if (m.flash > 0) m.flash -= dt
            const dx = px - m.x
            if (m.kind == M_ZOMBIE) {
                if (m.t > 0.6) { m.face = dx < 0 ? -1 : 1; const nx = m.x + m.face * 20 * dt; if (solidAt(nx, m.y + 2) && !solidAt(nx + m.face * 3, m.y - 6)) m.x = nx }
            } else if (m.kind == M_BAT) {
                if (m.st == 0) { if (Math.abs(dx) < 70) m.st = 1 }
                else {
                    m.face = dx < 0 ? -1 : 1
                    m.x += m.face * 42 * dt
                    m.y += ((py - 12 - m.y) * 0.8 + Math.sin(m.t * 8) * 40) * dt
                }
            } else if (m.kind == M_SKEL) {
                m.face = dx < 0 ? -1 : 1
                const tx = m.homeX + Math.sin(m.t * 0.8) * 14
                if (solidAt(tx, m.y + 2)) m.x = tx
                m.cd -= dt
                if (m.cd <= 0 && Math.abs(dx) < 120) { m.cd = Math.max(1.2, 2.4 - stage * 0.2); project(0, m.x, m.y - 14, m.face * 55, -190) }
            } else if (m.kind == M_WISP) {
                m.x += m.vx * dt
                m.y = m.homeY + Math.sin(m.t * 4) * 16
            } else if (m.kind == M_KNIGHT) {
                m.face = dx < 0 ? -1 : 1
                const nx = m.x + m.face * 12 * dt
                if (solidAt(nx + m.face * 5, m.y + 2) && !solidAt(nx + m.face * 5, m.y - 8)) m.x = nx
            } else if (m.kind == M_BOSS) bossThink(m, dt)
            // contact
            const hw = m.kind == M_BOSS ? 11 : 5
            const top = m.kind == M_BOSS ? m.y - 8 : (m.kind == M_BAT || m.kind == M_WISP ? m.y - 4 : m.y - 15)
            const bot = m.kind == M_BOSS ? m.y + 7 : (m.kind == M_BAT || m.kind == M_WISP ? m.y + 4 : m.y)
            if (!dead && Math.abs(m.x - px) < hw + 3 && top < py && bot > py - (crouch ? 8 : 14)) {
                if (!(m.kind == M_ZOMBIE && m.t < 0.6)) hurt(m.kind == M_BOSS || m.kind == M_KNIGHT ? 3 : 2, m.x)
            }
            if (whipHits(m.x, (top + bot) / 2, hw)) { damageMob(m, 1); }
        }
        // projectiles
        for (let i = 0; i < NP; i++) {
            if (ql[i] <= 0) continue
            ql[i] -= dt
            if (qk[i] == 0 || qk[i] == 3) qvy[i] += 500 * dt
            qx[i] += qvx[i] * dt
            qy[i] += qvy[i] * dt
            if (qy[i] > 130 || qx[i] < camX - 10 || qx[i] > camX + 170) { ql[i] = 0; continue }
            if (qk[i] >= 2) {
                for (const m of mobs) {
                    if (!m.alive || !m.awake) continue
                    const hw = m.kind == M_BOSS ? 12 : 6
                    const cy = m.kind == M_BOSS || m.kind == M_BAT || m.kind == M_WISP ? m.y : m.y - 8
                    if (Math.abs(m.x - qx[i]) < hw && Math.abs(cy - qy[i]) < (m.kind == M_BOSS ? 10 : 9)) {
                        damageMob(m, qk[i] == 3 ? 2 : 1)
                        if (qk[i] == 2) ql[i] = 0
                        break
                    }
                }
                if (qk[i] == 2 && solidAt(qx[i], qy[i])) ql[i] = 0
            } else if (!dead && Math.abs(qx[i] - px) < 5 && qy[i] < py && qy[i] > py - 14) {
                ql[i] = 0
                hurt(2, qx[i])
            } else if (qk[i] == 1 && solidAt(qx[i], qy[i])) ql[i] = 0
        }
        // zombies rise and wisps drift in while exploring
        spawnT -= dt
        if (spawnT <= 0 && !bossOn) {
            spawnT = Math.max(1.4, 3.5 - stage * 0.3) + Math.random() * 2
            const side = Math.random() < 0.5 ? -1 : 1
            if (Math.random() < 0.65) {
                const zx = px + side * (50 + Math.random() * 30)
                const tx = Math.floor(zx / TS)
                for (let ty = 2; ty < LH; ty++) if (solidT(getT(tx, ty))) {
                    if (!solidT(getT(tx, ty - 1)) && !solidT(getT(tx, ty - 2))) { const z = new Mob(M_ZOMBIE, zx, ty * TS); z.awake = true; mobs.push(z) }
                    break
                }
            } else {
                const w = new Mob(M_WISP, side > 0 ? camX + 166 : camX - 6, py - 10)
                w.vx = -side * 45
                w.awake = true
                mobs.push(w)
            }
        }
        // boss trigger
        if (!bossOn && px > arenaX + 40) {
            bossOn = true
            boss = new Mob(M_BOSS, arenaX + 130, 30)
            boss.hp = 14 + stage * 4
            boss.awake = true
            mobs.push(boss)
            music.siren.play()
        }
    }

    function bossThink(m: Mob, dt: number) {
        const half = m.hp <= (14 + stage * 4) / 2
        if (m.st == 0) {            // hover and drift towards the player
            m.x += (px - m.x) * 0.6 * dt
            m.y = 30 + Math.sin(m.t * 3) * 10
            m.cd -= dt
            if (m.cd <= 0) {
                m.cd = half ? 2.2 : 3
                if (half) for (let k = -1; k <= 1; k++) project(1, m.x, m.y, OS.sgn(px - m.x) * 60 + k * 30, 50 + Math.abs(k) * 10)
                m.st = 1
                m.vx = (px - m.x) * 1.4
                m.vy = (py - 10 - m.y) * 1.6
                m.t = 0
            }
        } else if (m.st == 1) {     // swoop
            m.x += m.vx * dt
            m.y += m.vy * dt
            if (m.t > 0.6) { m.st = 2; m.t = 0 }
        } else {                    // climb back up
            m.y += (30 - m.y) * 3 * dt
            if (m.t > 0.8) { m.st = 0; m.t = 0 }
        }
        m.x = Math.max(arenaX + 12, Math.min(arenaX + 148, m.x))
        m.y = Math.min(m.y, (LH - 2) * TS - 10)
        m.face = px < m.x ? -1 : 1
    }

    function update() {
        const dt = clock.tick(0.04)
        if (over) return
        if (clearT > 0) {
            clearT -= dt
            if (time > 0 && clearT < 2.5) { const n = Math.min(time, 5); time -= n; score += n * 10 }
            if (clearT <= 0) {
                score += hearts * 100
                OS.submitScore(9, score)
                stage++
                newStage()
            }
            return
        }
        time -= dt
        if (time <= 0 && !dead) { time = 0; die() }
        updatePlayer(dt)
        updateWorld(dt)
        let target = px - 80
        if (bossOn) target = arenaX
        camX = Math.max(bossOn ? arenaX : 0, Math.min(LW * TS - 160, target))
    }

    // ---------- drawing ----------
    // hero body part, mirrored by facing (namespace-level: MakeCode dislikes nested functions)
    function HR(t: Image, x: number, y: number, dx: number, dy: number, w: number, h: number, c: number) {
        t.fillRect(face > 0 ? x + dx : x - dx - w, y + dy, w, h, c)
    }

    function drawHero(t: Image, x: number, y: number) {
        if (dead) { HR(t, x, y, -8, -4, 14, 4, 7); HR(t, x, y, -11, -5, 4, 4, 6); return }
        const air = !onGround
        const cr = crouch && onGround
        const top = cr ? 6 : 0
        // legs
        if (air) { HR(t, x, y, -3, -7, 3, 5, 9); HR(t, x, y, 1, -8, 3, 5, 9) }
        else if (cr) { HR(t, x, y, -4, -6, 3, 6, 9); HR(t, x, y, 1, -6, 3, 6, 9) }
        else {
            const s = vx != 0 ? Math.floor(walkT * 8) % 2 * 2 - 1 : 0
            HR(t, x, y, -3 - s, -6, 3, 6, 9); HR(t, x, y, 1 + s, -6, 3, 6, 9)
            HR(t, x, y, -3 - s, -1, 3, 1, 15); HR(t, x, y, 1 + s, -1, 3, 1, 15)
        }
        // body
        HR(t, x, y, -3, -13 + top, 7, 7, hurtT > 0 ? 2 : 7)
        HR(t, x, y, -3, -8 + top, 7, 1, 3)
        HR(t, x, y, -2, -17 + top, 5, 4, 6)
        HR(t, x, y, -3, -18 + top, 6, 2, 3)
        HR(t, x, y, 1, -16 + top, 1, 1, 15)
        // arm + whip
        if (whipT >= 0 && whipT < 0.1) {
            HR(t, x, y, -6, -15 + top, 4, 2, 6)
            t.drawLine(face > 0 ? x - 6 : x + 6, y - 15 + top, face > 0 ? x - 14 : x + 14, y - 20 + top, 7)
        } else if (whipActive()) {
            HR(t, x, y, 3, -12 + top, 4, 2, 6)
            const len = whipLen()
            const wy = y - 11 + top
            t.drawLine(face > 0 ? x + 6 : x - 6, wy, face > 0 ? x + 6 + len : x - 6 - len, wy, whipLong ? 13 : 7)
            HR(t, x, y, 5 + len, -12 + top, 2, 2, whipLong ? 4 : 13)
        } else HR(t, x, y, 2, -12 + top, 2, 4, 6)
    }

    function drawMob(t: Image, m: Mob, x: number, y: number) {
        const fl = m.flash > 0 && Math.floor(m.flash * 20) % 2 == 0
        if (m.kind == M_ZOMBIE) {
            const rise = Math.min(1, m.t / 0.6)
            const hgt = Math.floor(15 * rise)
            t.fillRect(x - 3, y - hgt, 6, hgt, fl ? 1 : 14)
            if (hgt > 10) { t.fillRect(x - 2, y - hgt, 4, 4, fl ? 1 : 13); t.setPixel(x + m.face, y - hgt + 1, 2) }
            if (hgt > 8) t.fillRect(m.face > 0 ? x + 2 : x - 6, y - hgt + 5, 4, 2, 14)
        } else if (m.kind == M_BAT) {
            const flap = m.st == 0 ? 0 : Math.floor(m.t * 10) % 2
            t.fillRect(x - 2, y - 2, 4, 4, fl ? 1 : 11)
            if (flap) { t.drawLine(x - 7, y - 3, x - 2, y, 10); t.drawLine(x + 7, y - 3, x + 2, y, 10) }
            else { t.drawLine(x - 7, y + 3, x - 2, y, 10); t.drawLine(x + 7, y + 3, x + 2, y, 10) }
            t.setPixel(x - 1, y - 1, 2); t.setPixel(x + 1, y - 1, 2)
        } else if (m.kind == M_SKEL) {
            const c = fl ? 2 : 13
            t.fillRect(x - 2, y - 15, 4, 4, c); t.setPixel(x + m.face, y - 13, 15)
            t.fillRect(x - 1, y - 11, 2, 6, c); t.drawLine(x - 3, y - 10, x + 3, y - 10, c); t.drawLine(x - 3, y - 8, x + 3, y - 8, c)
            t.drawLine(x - 1, y - 5, x - 3, y, c); t.drawLine(x + 1, y - 5, x + 3, y, c)
        } else if (m.kind == M_WISP) {
            t.fillCircle(x, y, 3, fl ? 1 : 12)
            t.setPixel(x - 1, y - 1, 15); t.setPixel(x + 1, y - 1, 15)
            t.drawLine(x - Math.floor(m.vx / 15), y, x - Math.floor(m.vx / 8), y + 2, 10)
        } else if (m.kind == M_KNIGHT) {
            const c = fl ? 1 : 8
            t.fillRect(x - 4, y - 16, 8, 10, c); t.fillRect(x - 3, y - 19, 6, 4, c)
            t.fillRect(x - 1, y - 18, 2, 1, 15); t.fillRect(x - 4, y - 6, 3, 6, 9); t.fillRect(x + 1, y - 6, 3, 6, 9)
            t.drawLine(m.face > 0 ? x + 4 : x - 4, y - 11, m.face > 0 ? x + 12 : x - 12, y - 11, 13)
        } else if (m.kind == M_BOSS) {
            const flap = Math.floor(m.t * 8) % 2
            const c = fl ? 1 : 3
            t.fillRect(x - 5, y - 5, 10, 10, c)
            t.fillRect(x - 3, y - 8, 6, 3, c)
            t.setPixel(x - 2, y - 6, 4); t.setPixel(x + 2, y - 6, 4)
            for (let s = -1; s <= 1; s += 2) {
                const wy = flap ? -6 : 4
                t.drawLine(x + s * 5, y - 2, x + s * 13, y + wy, c)
                t.drawLine(x + s * 13, y + wy, x + s * 18, y + wy + 4, c)
                t.drawLine(x + s * 5, y + 2, x + s * 18, y + wy + 4, 11)
            }
        }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        t.drawImage(sky, 0, 0)
        // parallax pillars
        const po = Math.floor(cx * 0.5) % 48
        for (let k = -1; k < 5; k++) { t.fillRect(k * 48 - po, 0, 10, 120, 9); t.fillRect(k * 48 - po, 0, 2, 120, 8) }
        const tx0 = cx >> 3
        const ox = cx & 7
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            for (let ty = 0; ty < LH; ty++) {
                const id = tiles[ty * LW + wx]
                if (id) t.drawImage(tileImg[id], tx * TS - ox, ty * TS)
            }
        }
        const flick = Math.floor(control.millis() / 90) % 2
        for (const c of candles) {
            if (c < 0) continue
            const x = Math.idiv(c, 1000) - cx
            if (x < -4 || x > 164) continue
            const y = c % 1000
            t.fillRect(x - 1, y - 3, 3, 6, 13)
            t.fillRect(x - 2, y + 3, 5, 1, 7)
            t.setPixel(x, y - 4 - flick, 4)
            t.setPixel(x, y - 5, flick ? 5 : 4)
        }
        for (const it of items) {
            if (it.life < 2 && Math.floor(it.life * 8) % 2 == 0) continue
            const x = Math.floor(it.x) - cx
            const y = Math.floor(it.y)
            if (it.kind == I_HEART) { t.fillRect(x - 2, y - 3, 2, 2, 2); t.fillRect(x + 1, y - 3, 2, 2, 2); t.fillRect(x - 1, y - 2, 3, 2, 2) }
            else if (it.kind == I_BIG) { t.fillCircle(x - 2, y - 5, 2, 2); t.fillCircle(x + 2, y - 5, 2, 2); t.fillRect(x - 3, y - 4, 7, 2, 2); t.fillRect(x - 1, y - 2, 3, 2, 2) }
            else if (it.kind == I_BAG) { t.fillCircle(x, y - 3, 3, 4); t.setPixel(x, y - 7, 7) }
            else if (it.kind == I_DAGGER) { t.drawLine(x - 4, y - 3, x + 4, y - 3, 1); t.fillRect(x - 4, y - 4, 2, 3, 7) }
            else if (it.kind == I_AXE) { t.drawLine(x - 3, y, x + 3, y - 6, 7); t.fillRect(x + 1, y - 7, 3, 4, 8) }
            else if (it.kind == I_WHIP) { t.drawRect(x - 3, y - 6, 7, 6, 4); t.drawLine(x - 2, y - 2, x + 2, y - 4, 13) }
            else { t.fillRect(x - 3, y - 4, 6, 4, 5); t.fillRect(x + 3, y - 3, 2, 2, 13) }
        }
        for (const m of mobs) {
            if (!m.awake) continue
            const x = Math.floor(m.x) - cx
            if (x < -24 || x > 184) continue
            drawMob(t, m, x, Math.floor(m.y))
        }
        for (let i = 0; i < NP; i++) {
            if (ql[i] <= 0) continue
            const x = Math.floor(qx[i]) - cx
            const y = Math.floor(qy[i])
            if (qk[i] == 0) { t.drawLine(x - 2, y - 2, x + 2, y + 2, 13); t.setPixel(x - 2, y - 2, 1) }
            else if (qk[i] == 1) { t.fillCircle(x, y, 2, 5); t.setPixel(x, y, 4) }
            else if (qk[i] == 2) { t.drawLine(x - 4, y, x + 4, y, 1); t.setPixel(OS.sgn(qvx[i]) > 0 ? x - 4 : x + 4, y, 7) }
            else { const a = ql[i] * 12; t.drawLine(x - Math.round(Math.cos(a) * 3), y - Math.round(Math.sin(a) * 3), x + Math.round(Math.cos(a) * 3), y + Math.round(Math.sin(a) * 3), 8); t.setPixel(x, y, 7) }
        }
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) drawHero(t, Math.floor(px) - cx, Math.floor(py))

        // HUD
        t.fillRect(0, 0, 160, 13, 15)
        t.print("P", 1, 1, 1, image.font5)
        for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 1, 2, 4, i < hp ? 2 : 9)
        if (bossOn && boss) {
            t.print("E", 1, 7, 1, image.font5)
            const bmax = 14 + stage * 4
            const segs = Math.ceil(16 * Math.max(0, boss.alive ? boss.hp : 0) / bmax)
            for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 7, 2, 4, i < segs ? 5 : 9)
        }
        t.fillRect(60, 2, 2, 2, 2); t.fillRect(63, 2, 2, 2, 2); t.fillRect(61, 3, 3, 2, 2)
        t.print("" + hearts, 67, 1, 1, image.font5)
        t.drawRect(84, 1, 10, 10, 8)
        if (sub == 1) t.drawLine(86, 6, 92, 6, 1)
        else if (sub == 2) { t.drawLine(86, 9, 91, 3, 7); t.fillRect(89, 2, 3, 3, 8) }
        t.print("T" + Math.ceil(time), 98, 1, time < 60 ? 2 : 1, image.font5)
        t.print("" + score, 158 - ("" + score).length * 6, 1, 4, image.font5)
        t.print("ST" + stage + " x" + Math.max(0, lives), 60, 7, 13, image.font5)
        if (clearT > 0) OS.center(t, "STAGE CLEAR", 40, Math.floor(clearT * 6) % 2 ? 4 : 1, image.font8)
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 2)
    }

    function newStage() {
        generate()
        bossOn = false
        boss = null
        camX = 0
        px = 20; py = (LH - 2) * TS; vx = 0; vy = 0
        hp = 16
        time = 300
        hurtT = 0
        whipT = -1
        inv = 1
        clearT = 0
        spawnT = 3
        for (let i = 0; i < NP; i++) ql[i] = 0
    }

    function newGame() {
        stage = 1
        lives = 3
        score = 0
        hearts = 5
        sub = 0
        whipLong = false
        dead = false
        over = false
        isNew = false
        best = OS.hiScore(9)
        newStage()
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(11)
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, onAttack)
        controller.B.onEvent(ControllerButtonEvent.Pressed, onJump)
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(12)
        m.fillCircle(18, 5, 4, 1); m.fillCircle(20, 4, 3, 12)
        m.fillRect(0, 19, 24, 5, 15)
        m.fillRect(2, 8, 3, 11, 15); m.fillRect(1, 6, 5, 3, 15)
        m.fillRect(7, 11, 4, 5, 14); m.fillRect(7, 8, 4, 3, 13); m.fillRect(7, 7, 4, 2, 2)
        m.fillRect(7, 16, 2, 3, 15); m.fillRect(9, 16, 2, 3, 15)
        m.drawLine(11, 12, 21, 12, 14); m.fillRect(21, 11, 2, 2, 5)
        m.fillRect(14, 15, 1, 4, 1); m.setPixel(14, 14, 5)
        return m
    }

    OS.register(9, "NIGHT HUNTER", "Gothic whip action", "GOTHIC", start, icon)
}
