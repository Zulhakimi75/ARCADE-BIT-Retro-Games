
// ============================================================
//  GAME 10: NIGHT HUNTER - gothic action platformer
//   Left/Right walk, Down crouch, B jump (committed arc: choose
//   your jump before you leave the ground), A crack the whip,
//   Up + A throw your sub-weapon (costs 1 heart): DAGGER, AXE,
//   HOLY WATER (flames on the floor) or CROSS (flies back to you).
//   Whip candles for hearts and items, whip cracked walls for
//   meat. Getting hit knocks you back - mind the pits.
//   Under the blood moon: odd stages end with the VAMPIRE LORD
//   (teleports, fireballs, bat swarms), even stages with the NIGHT WYRM.
//
//  Tech: enemies and candles sleep until on screen; one shared pool for
//  enemy projectiles; the night sky is pre-rendered once and the
//  pillars are 2 fillRects each for parallax; all actors are drawn
//  from rectangles so no sprite sheets are stored.
// ============================================================
namespace Night {
    const PAL = hex`000000f0f0e8d02828701818ffd848ff8020e8c8b06a3a2a6a6a803a3a503a1848180820e03838e0d8c058a0480a0810`
    // 1 white | 2 blood | 3 dark blood | 4 flame | 5 orange | 6 pale skin | 7 leather | 8 stone | 9 dark stone
    // 10 night purple | 11 deep night | 12 blood moon | 13 bone | 14 ghoul green | 15 black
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
    const M_LORD = 6
    const I_HEART = 0
    const I_BIG = 1
    const I_BAG = 2
    const I_DAGGER = 3
    const I_AXE = 4
    const I_WHIP = 5
    const I_MEAT = 6
    const I_HOLY = 7
    const I_CROSS = 8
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
    let heroR: Image[] = []         // stand, walk1, walk2, jump, crouch
    let heroL: Image[] = []
    let ghoulImg: Image[] = []
    let skelImg: Image[] = []
    let knightImg: Image = null
    let batImg: Image[] = []
    let lordImg: Image = null
    let lordCast: Image = null
    let lordL: Image = null
    let lordCastL: Image = null
    let mobs: Mob[] = []
    let items: Item[] = []
    let candles: number[] = []          // packed x*1000 + y, -1 when broken
    let clock: OS.Clock = null
    // projectile pool: kind 0 bone, 1 fireball, 2 dagger, 3 axe, 4 holy water flask, 5 holy fire, 6 cross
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
    let sub = 0                 // 0 none, 1 dagger, 2 axe, 3 holy water, 4 cross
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
    const HUP = [
        "....444.....",
        "...44444....",
        "...4666.....",
        "...66f6.....",
        "....666.....",
        "..237777....",
        "..777777....",
        "..77777766..",
        "..7737777...",
        "..7737777...",
        "..77377.....",
        "..777777...."]

    function flipAll(src: Image[]): Image[] {
        const out: Image[] = []
        for (const im of src) out.push(OS.flipped(im))
        return out
    }

    function buildArt() {
        tileImg = [null,
            OS.pic(["88888888", "81111118", "89999998", "99999999", "89999899", "99993999", "99899999", "99999999"]),
            OS.pic(["99999999", "9b999b99", "bbbbbbbb", "999b9999", "999b9939", "bbbbbbbb", "9b9999b9", "99999999"]),
            OS.pic(["88888888", "81111189", "81888889", "81888889", "81888889", "81888889", "89999999", "99999999"]),
            OS.pic(["88888888", "81111189", "818b8889", "818bb889", "8188b889", "81888b89", "89999999", "99999999"])
        ]
        heroR = [
            OS.pic(HUP.concat(["..77..77....", "..77..77....", "..77..77....", "..99..99....", "..99..99....", ".999.999...."])),
            OS.pic(HUP.concat(["..77...77...", ".77.....77..", ".77.....77..", ".99.....99..", "99.......99.", "9.........9."])),
            OS.pic(HUP.concat(["...7777.....", "...777......", "...77.7.....", "...99.9.....", "...99.99....", "..999......."])),
            OS.pic(HUP.concat(["..777777....", "..77..77....", "..999.99....", "...99.999...", "............", "............"])),
            OS.pic(HUP.slice(0, 5).concat(HUP.slice(6, 11)).concat(["..99..99....", ".999.999...."]))
        ]
        heroL = flipAll(heroR)
        ghoulImg = [OS.pic([
            "..eee...",
            ".eeeee..",
            ".e2e2e..",
            ".eeeee..",
            "..e3e...",
            ".aaaaa..",
            "eaaaaae.",
            "e.aaa.e.",
            "e.aaa...",
            "..aaa...",
            "..a.a...",
            "..a.a...",
            ".aa.a...",
            ".e..ee..",
            "........",
            "........"])]
        ghoulImg.push(OS.flipped(ghoulImg[0]))
        skelImg = [OS.pic([
            "..ddd...",
            ".ddddd..",
            ".df2fd..",
            ".ddddd..",
            "..fdf...",
            "...d....",
            ".ddddd..",
            "d.ddd.d.",
            "d.ddd.d.",
            "..ddd...",
            "...d....",
            "..ddd...",
            "..d.d...",
            "..d.d...",
            ".dd.dd..",
            "........"])]
        skelImg.push(OS.flipped(skelImg[0]))
        knightImg = OS.pic([
            "...8888...",
            "..888888..",
            "..8f2f88..",
            "..888888..",
            "...8888...",
            ".22888822.",
            "8888888888",
            "8899889988",
            "8888888888",
            "8.888888.8",
            "8.889988.8",
            "..888888..",
            "..88..88..",
            "..88..88..",
            "..99..99..",
            "..99..99..",
            ".999..999.",
            ".........."])
        batImg = [OS.pic([
            "b........b",
            "bb..bb..bb",
            ".bbbbbbbb.",
            "..b2bb2b..",
            "...bbbb...",
            "....bb...."]), OS.pic([
            "..........",
            "....bb....",
            ".bbbbbbbb.",
            "bbb2bb2bbb",
            "b..bbbb..b",
            "....bb...."])]
        lordImg = OS.pic([
            ".....ff.......",
            "....ffff......",
            "....6666......",
            "....2f2f......",
            "....6666......",
            ".ff..66..ff...",
            "fff3ffff3fff..",
            "ff33f22f33ff..",
            "ff33f22f33ff..",
            "ff33ffff33ff..",
            "ff33ffff33ff..",
            "ff33ffff33ff..",
            "ff33ffff33ff..",
            "ff33ffff33ff..",
            "ff33ffff33ff..",
            "ff3fffffff3f..",
            "fff.ff.ff.fff.",
            "ff..ff..ff..f.",
            "....ff.ff.....",
            "....99.99.....",
            "...999.999....",
            ".............."])
        lordCast = lordImg.clone()
        lordCast.fillRect(0, 5, 3, 3, 0); lordCast.fillRect(10, 5, 3, 3, 0)
        lordCast.fillRect(0, 2, 3, 4, 15); lordCast.fillRect(10, 2, 3, 4, 15)
        lordCast.fillRect(1, 1, 2, 2, 6); lordCast.fillRect(11, 1, 2, 2, 6)
        lordL = OS.flipped(lordImg)
        lordCastL = OS.flipped(lordCast)
        // sky: purple night, a huge blood moon, castle with burning windows, bat silhouettes
        sky = image.create(160, 120)
        const bands = [11, 11, 11, 10, 10, 10]
        for (let i = 0; i < bands.length; i++) sky.fillRect(0, i * 20, 160, 20, bands[i])
        for (let y = 58; y < 62; y++) for (let x = (y & 1); x < 160; x += 2) sky.setPixel(x, y, 11)
        for (let i = 0; i < 40; i++) sky.setPixel((i * 53 + 7) % 160, (i * 29 + 3) % 56, i % 3 == 0 ? 13 : 1)
        sky.fillCircle(118, 30, 17, 3)
        sky.fillCircle(118, 30, 15, 12)
        sky.fillCircle(112, 25, 3, 2); sky.fillCircle(124, 35, 4, 2); sky.fillCircle(121, 22, 2, 2)
        for (let k = 0; k < 5; k++) {
            const bx = 20 + k * 27
            const by = 14 + (k * 11) % 26
            sky.drawLine(bx - 3, by - 1, bx, by + 1, 15); sky.drawLine(bx, by + 1, bx + 3, by - 1, 15)
        }
        sky.fillRect(6, 72, 148, 48, 15)
        const towers = [10, 34, 66, 98, 128]
        for (let k = 0; k < towers.length; k++) {
            const h = 30 + (k * 17) % 22
            const x = towers[k]
            sky.fillRect(x, 72 - h, 12, h, 15)
            for (let j = 0; j < 3; j++) sky.fillRect(x - 1 + j * 5, 69 - h, 3, 3, 15)
            sky.fillRect(x + 4, 76 - h, 3, 5, 4)
            sky.fillRect(x + 4, 86 - h, 3, 5, 2)
            sky.drawLine(x + 6, 72 - h - 10, x + 6, 72 - h - 2, 15)
        }
        for (let k = 0; k < 8; k++) sky.fillRect(14 + k * 18, 92, 3, 4, k % 2 ? 2 : 4)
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
        else if (r < 0.29) k = I_DAGGER
        else if (r < 0.33) k = I_AXE
        else if (r < 0.37) k = I_HOLY
        else if (r < 0.41) k = I_CROSS
        else if (r < 0.47 && !whipLong) k = I_WHIP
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
        if (boss) { boss.x = arenaX + 120; boss.y = boss.kind == M_LORD ? (LH - 2) * TS : 30; boss.st = 0; boss.t = 0 }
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
                else if (sub == 2) project(3, px + face * 4, py - 12, face * 70, -230)
                else if (sub == 3) project(4, px + face * 4, py - 12, face * 80, -120)
                else project(6, px + face * 6, py - 10, face * 150, 0)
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
            score += m.kind >= M_BOSS ? 3000 : (m.kind == M_KNIGHT ? 500 : (m.kind == M_SKEL || m.kind == M_WISP ? 300 : (m.kind == M_BAT ? 200 : 100)))
            if (m.kind >= M_BOSS) { clearT = 3.5; music.bigCrash.play() }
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
                else if (it.kind == I_HOLY) sub = 3
                else if (it.kind == I_CROSS) sub = 4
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
            if (m.kind < M_BOSS && (m.x < left - 60 || m.x > right + 60)) { if (m.kind == M_ZOMBIE || m.kind == M_WISP) mobs.removeAt(i); continue }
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
            else if (m.kind == M_LORD) lordThink(m, dt)
            // contact
            const ghost = m.kind == M_LORD && m.st != 0
            const hw = m.kind == M_BOSS ? 11 : (m.kind == M_LORD ? 6 : 5)
            const top = m.kind == M_BOSS ? m.y - 8 : (m.kind == M_BAT || m.kind == M_WISP ? m.y - 4 : (m.kind == M_LORD ? m.y - 21 : m.y - 15))
            const bot = m.kind == M_BOSS ? m.y + 7 : (m.kind == M_BAT || m.kind == M_WISP ? m.y + 4 : m.y)
            if (!dead && !ghost && Math.abs(m.x - px) < hw + 3 && top < py && bot > py - (crouch ? 8 : 14)) {
                if (!(m.kind == M_ZOMBIE && m.t < 0.6)) hurt(m.kind >= M_BOSS || m.kind == M_KNIGHT ? 3 : 2, m.x)
            }
            if (!ghost && whipHits(m.x, (top + bot) / 2, hw)) { damageMob(m, 1); }
        }
        // projectiles
        for (let i = 0; i < NP; i++) {
            if (ql[i] <= 0) continue
            ql[i] -= dt
            const k = qk[i]
            if (k == 0 || k == 3 || k == 4) qvy[i] += 500 * dt
            if (k == 6) {                                      // cross: slows, turns, flies home
                const dir = px > qx[i] ? 1 : -1
                if (ql[i] < 2.55) qvx[i] += dir * 300 * dt
                qvx[i] = Math.max(-160, Math.min(160, qvx[i]))
                if (ql[i] < 2.2 && Math.abs(qx[i] - px) < 6 && Math.abs(qy[i] - (py - 10)) < 10) { ql[i] = 0; continue }
            }
            if (k != 5) {
                qx[i] += qvx[i] * dt
                qy[i] += qvy[i] * dt
            }
            if (k == 4 && solidAt(qx[i], qy[i])) {               // flask breaks: holy fire on the floor
                qk[i] = 5; ql[i] = 1.2; qy[i] = Math.floor(qy[i] / TS) * TS; qvx[i] = 0; qvy[i] = 0
                OS.blip(300, 60)
            }
            if (qy[i] > 130 || qx[i] < camX - 10 || qx[i] > camX + 170) { ql[i] = 0; continue }
            if (qk[i] >= 2) {
                for (const m of mobs) {
                    if (!m.alive || !m.awake) continue
                    const hw = m.kind == M_BOSS ? 12 : 6
                    const cy = m.kind == M_BOSS || m.kind == M_BAT || m.kind == M_WISP ? m.y : m.y - 8
                    if (m.kind == M_LORD && m.st != 0) continue
                    const ry = qk[i] == 5 ? 14 : (m.kind == M_BOSS ? 10 : 9)
                    const ty = qk[i] == 5 ? qy[i] - 6 : qy[i]
                    if (Math.abs(m.x - qx[i]) < hw + (qk[i] == 5 ? 4 : 0) && Math.abs((m.kind == M_LORD ? m.y - 10 : cy) - ty) < ry) {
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
        // boss trigger: the Vampire Lord on odd stages, the Night Wyrm on even ones
        if (!bossOn && px > arenaX + 40) {
            bossOn = true
            const lord = stage % 2 == 1
            boss = new Mob(lord ? M_LORD : M_BOSS, arenaX + 130, lord ? (LH - 2) * TS : 30)
            boss.hp = bossMax()
            boss.awake = true
            mobs.push(boss)
            music.siren.play()
            OS.toast(lord ? "THE VAMPIRE LORD" : "THE NIGHT WYRM")
        }
    }

    function bossMax(): number { return 14 + stage * 4 }

    // Vampire Lord: stand and cast, vanish in mist, reappear elsewhere (bats join at half health)
    function lordThink(m: Mob, dt: number) {
        const half = m.hp <= bossMax() / 2
        m.face = px < m.x ? -1 : 1
        if (m.st == 0) {
            m.cd -= dt
            if (m.cd <= 0.5 && m.cd + dt > 0.5) OS.blip(200, 200)
            if (m.cd <= 0) {
                for (let k = -1; k <= 1; k++) project(1, m.x + m.face * 6, m.y - 16, m.face * 70, k * 35)
                m.st = 1
                m.t = 0
            }
        } else if (m.st == 1) {          // fade out
            if (m.t > 0.7) {
                let nx = arenaX + 20 + Math.random() * 120
                if (Math.abs(nx - px) < 40) nx = px < arenaX + 80 ? arenaX + 140 : arenaX + 20
                m.x = nx
                m.st = 2
                m.t = 0
                if (half) for (let k = 0; k < 2; k++) { const b = new Mob(M_BAT, m.x, m.y - 30 - k * 10); b.awake = true; b.st = 1; mobs.push(b) }
            }
        } else if (m.t > 0.5) { m.st = 0; m.cd = half ? 1.1 : 1.6 }
    }

    function bossThink(m: Mob, dt: number) {
        const half = m.hp <= bossMax() / 2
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
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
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
    function drawHero(t: Image, x: number, y: number) {
        const L = face > 0 ? heroR : heroL
        if (dead) { t.drawTransparentImage(L[4], x - 6, y - 12); return }
        const air = !onGround
        const cr = crouch && onGround
        let fr = 0
        if (cr) fr = 4
        else if (air) fr = 3
        else if (vx != 0) fr = 1 + Math.floor(walkT * 8) % 2
        const im = L[fr]
        const top = cr ? 6 : 0
        t.drawTransparentImage(im, x - 6, y - im.height)
        if (hurtT > 0 && Math.floor(hurtT * 20) % 2 == 0) t.fillRect(x - 3, y - 12 + top, 6, 4, 2)
        // whip: wind-up behind, then a lashing chain with a glowing tip
        const hx = face > 0 ? x + 3 : x - 3
        const wy = y - 11 + top
        if (whipT >= 0 && whipT < 0.1) {
            t.drawLine(hx, wy, face > 0 ? x - 10 : x + 10, wy - 7, 7)
        } else if (whipActive()) {
            const len = whipLen()
            const ex = face > 0 ? hx + len : hx - len
            t.drawLine(hx, wy, ex, wy, whipLong ? 13 : 7)
            for (let k = 4; k < len; k += 4) t.setPixel(face > 0 ? hx + k : hx - k, wy - 1, 9)
            t.fillRect(ex - 1, wy - 1, 3, 3, whipLong ? 4 : 13)
        }
    }

    function drawMob(t: Image, m: Mob, x: number, y: number) {
        const fl = m.flash > 0 && Math.floor(m.flash * 20) % 2 == 0
        if (fl && m.kind != M_BOSS) {
            // hit flash: a white silhouette box is enough at this size
            t.fillRect(x - 3, y - (m.kind == M_BAT || m.kind == M_WISP ? 3 : 14), 6, m.kind == M_BAT || m.kind == M_WISP ? 6 : 14, 1)
            return
        }
        if (m.kind == M_ZOMBIE) {
            // rising from the grave: drawn lower, the floor in front hides the legs
            const rise = Math.min(1, m.t / 0.6)
            const off = Math.floor(14 * (1 - rise))
            t.drawTransparentImage(ghoulImg[m.face > 0 ? 0 : 1], x - 4, y - 14 + off)
            if (off > 0) {
                const tx = Math.floor(m.x / TS)
                const ty = Math.floor(y / TS)
                for (let k = -1; k <= 1; k++) { const id = getT(tx + k, ty); if (id) t.drawImage(tileImg[id], (tx + k) * TS - Math.floor(camX), ty * TS) }
            }
        } else if (m.kind == M_BAT) {
            t.drawTransparentImage(batImg[m.st == 0 ? 0 : Math.floor(m.t * 10) % 2], x - 5, y - 3)
        } else if (m.kind == M_SKEL) {
            t.drawTransparentImage(skelImg[m.face > 0 ? 0 : 1], x - 4, y - 15)
        } else if (m.kind == M_WISP) {
            t.fillCircle(x, y, 3, 12)
            t.fillCircle(x, y, 1, 4)
            t.drawLine(x - Math.floor(m.vx / 15), y, x - Math.floor(m.vx / 6), y + 2, 3)
        } else if (m.kind == M_KNIGHT) {
            t.drawTransparentImage(knightImg, x - 5, y - 18)
            t.drawLine(m.face > 0 ? x + 4 : x - 4, y - 11, m.face > 0 ? x + 13 : x - 13, y - 11, 13)
            t.setPixel(m.face > 0 ? x + 13 : x - 13, y - 12, 1)
        } else if (m.kind == M_LORD) {
            if (m.st != 0 && Math.floor(m.t * 20) % 2 == 0) {
                for (let k = 0; k < 6; k++) t.setPixel(x - 6 + randint(0, 12), y - randint(0, 22), 3)   // red mist
                return
            }
            const casting = m.st == 0 && m.cd < 0.5
            const im = m.face > 0 ? (casting ? lordCast : lordImg) : (casting ? lordCastL : lordL)
            t.drawTransparentImage(im, x - 7, y - 22)
        } else if (m.kind == M_BOSS) {
            const flap = Math.floor(m.t * 8) % 2
            const c = fl ? 1 : 3
            t.fillRect(x - 6, y - 6, 12, 12, c)
            t.fillRect(x - 4, y - 10, 8, 4, c)
            t.fillRect(x - 3, y - 12, 2, 2, c); t.fillRect(x + 1, y - 12, 2, 2, c)
            t.setPixel(x - 2, y - 8, 4); t.setPixel(x + 2, y - 8, 4)
            t.fillRect(x - 2, y - 5, 4, 1, 1)
            for (let s = -1; s <= 1; s += 2) {
                const wy = flap ? -8 : 5
                t.drawLine(x + s * 6, y - 3, x + s * 14, y + wy, c)
                t.drawLine(x + s * 14, y + wy, x + s * 20, y + wy + 4, c)
                t.drawLine(x + s * 6, y + 2, x + s * 20, y + wy + 4, 11)
                t.drawLine(x + s * 10, y + 1, x + s * 14, y + wy, 2)
            }
        }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        t.drawImage(sky, 0, 0)
        // parallax gothic arcade: pillars, pointed arches, stained glass and red banners
        const po = Math.floor(cx * 0.5) % 48
        for (let k = -1; k < 5; k++) {
            const x = k * 48 - po
            t.fillRect(x, 20, 10, 100, 9); t.fillRect(x, 20, 2, 100, 8)
            t.drawLine(x + 10, 20, x + 29, 4, 9); t.drawLine(x + 29, 4, x + 48, 20, 9)
            t.drawLine(x + 10, 21, x + 29, 5, 9); t.drawLine(x + 29, 5, x + 48, 21, 9)
            t.fillRect(x + 25, 24, 8, 18, 3); t.fillRect(x + 26, 25, 6, 16, 2); t.fillRect(x + 28, 25, 2, 16, 4); t.fillRect(x + 26, 32, 6, 1, 4)
            t.fillRect(x + 14, 22, 5, 16, 2); t.fillRect(x + 14, 38, 2, 3, 2); t.fillRect(x + 17, 38, 2, 3, 2)
        }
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
        // blood-red mist drifting over the floor
        const mo = Math.floor(control.millis() / 60) % 160
        for (let k = 0; k < 8; k++) { const fx = (k * 23 + mo) % 176 - 8; t.fillRect(fx, 108 + (k % 3), 12, 1, 3) }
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
            else if (it.kind == I_HOLY) { t.fillRect(x - 2, y - 6, 4, 6, 1); t.fillRect(x - 1, y - 5, 2, 4, 2); t.fillRect(x - 1, y - 8, 2, 2, 13) }
            else if (it.kind == I_CROSS) { t.fillRect(x - 1, y - 8, 2, 8, 4); t.fillRect(x - 3, y - 6, 6, 2, 4) }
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
            else if (qk[i] == 3) { const a = ql[i] * 12; t.drawLine(x - Math.round(Math.cos(a) * 3), y - Math.round(Math.sin(a) * 3), x + Math.round(Math.cos(a) * 3), y + Math.round(Math.sin(a) * 3), 8); t.setPixel(x, y, 7) }
            else if (qk[i] == 4) { t.fillRect(x - 1, y - 2, 3, 4, 1); t.setPixel(x, y - 1, 2) }
            else if (qk[i] == 5) { for (let k = -6; k <= 6; k += 3) { const h = 4 + ((k + Math.idiv(control.millis(), 60)) & 3); t.fillRect(x + k, y - h, 2, h, k % 2 == 0 ? 2 : 4) } }
            else { const a = ql[i] * 16; const ca = Math.round(Math.cos(a) * 4); const sa = Math.round(Math.sin(a) * 4); t.drawLine(x - ca, y - sa, x + ca, y + sa, 4); t.drawLine(x + sa, y - ca, x - sa, y + ca, 4) }
        }
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) drawHero(t, Math.floor(px) - cx, Math.floor(py))

        // HUD
        t.fillRect(0, 0, 160, 13, 15)
        t.fillRect(0, 13, 160, 1, 3)
        t.print("P", 1, 1, 1, image.font5)
        for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 1, 2, 4, i < hp ? 2 : 9)
        if (bossOn && boss) {
            t.print("E", 1, 7, 1, image.font5)
            const bmax = bossMax()
            const segs = Math.ceil(16 * Math.max(0, boss.alive ? boss.hp : 0) / bmax)
            for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 7, 2, 4, i < segs ? 5 : 9)
        }
        t.fillRect(60, 2, 2, 2, 2); t.fillRect(63, 2, 2, 2, 2); t.fillRect(61, 3, 3, 2, 2)
        t.print("" + hearts, 67, 1, 1, image.font5)
        t.drawRect(84, 1, 10, 10, 8)
        if (sub == 1) t.drawLine(86, 6, 92, 6, 1)
        else if (sub == 2) { t.drawLine(86, 9, 91, 3, 7); t.fillRect(89, 2, 3, 3, 8) }
        else if (sub == 3) { t.fillRect(87, 4, 4, 6, 1); t.fillRect(88, 5, 2, 4, 2) }
        else if (sub == 4) { t.fillRect(88, 2, 2, 8, 4); t.fillRect(86, 4, 6, 2, 4) }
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
        const st = OS.loadState()
        if (st && st.length >= 6) { stage = st[0]; lives = st[1]; score = st[2]; hearts = st[3]; sub = st[4]; whipLong = st[5] == 1 }
        dead = false
        over = false
        isNew = false
        best = OS.hiScore(9)
        newStage()
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(11)
        buildArt()
        newGame()
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), score, hearts, sub, whipLong ? 1 : 0]
        })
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

    OS.register(9, "NIGHT HUNTER", "Vampire-hunting action", "GOTHIC", start, icon,
        "LEFT/RT=WALK;DOWN=CROUCH;B=JUMP (FIXED ARC);A=CRACK THE WHIP;UP+A=SUB-WEAPON;SUB COST=1 HEART;DAGGER=FAST, STRAIGHT;AXE=HIGH ARC;WATER=FLOOR FLAMES;CROSS=COMES BACK;CANDLES=WHIP FOR ITEMS;CRACKS=HIDDEN MEAT")
}
