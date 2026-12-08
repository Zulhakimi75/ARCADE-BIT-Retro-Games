
// ============================================================
//  GAME 6: PIP'S QUEST - side-scrolling platformer
//   Left/Right run, A or Up jump (hold for higher), B hold to sprint
//   Stomp beetles, collect coins (100 = extra life), bump gem blocks,
//   avoid spikes and pits, reach the flag. Every level is generated
//   from its number, longer and harder each time.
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
        constructor(x: number, y: number) { this.x = x; this.y = y; this.vx = -22; this.vy = 0; this.dead = 0; this.flat = false }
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
    let midX = 0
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
    function buildAssets() {
        tileImg = [null,
            OS.pic(["77777777", "76777677", "e7e77e7e", "eeeeeeee", "eedeeeee", "eeeeeede", "eeeeeeee", "edeeeeee"]),
            OS.pic(["eeeeeeee", "eedeeeee", "eeeeeede", "eeeeeeee", "edeeeeee", "eeeeedee", "eeeeeeee", "eeedeeee"]),
            OS.pic(["dddddddd", "d1111ddb", "d1ddddeb", "d1ddddeb", "d1ddddeb", "ddddddeb", "deeeeeeb", "bbbbbbbb"]),
            OS.pic(["44444444", "45555554", "45511554", "45111154", "45511554", "45555554", "45555554", "44444444"]),
            OS.pic(["eeeeeeee", "edddddde", "edeeeede", "edeeeede", "edeeeede", "edeeeede", "edddddde", "eeeeeeee"]),
            OS.pic(["........", "........", "..1...1.", "..1...1.", ".111.111", ".111.111", "11111111", "bbbbbbbb"]),
            OS.pic(["..5555..", ".554455.", ".545555.", ".545555.", ".545555.", ".545555.", ".554455.", "..5555.."]),
            OS.pic(["...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b..."]),
            OS.pic(["...55...", "..5445..", "...1222.", "...12222", "...12222", "...1222.", "...122..", "...1b..."]),
            OS.pic(["........", "........", "........", "..777...", ".77677..", "7777677.", "77777777", "77777777"])
        ]
        coin2 = OS.pic(["...55...", "..5445..", "..5455..", "..5455..", "..5455..", "..5455..", "..5445..", "...55..."])
        const body = ["...44...", "..4444..", ".44441f4", ".4444444", ".7777744", ".441114.", "..4114.."]
        heroR = [
            OS.pic(body.concat(["..f..f.."])),
            OS.pic(body.concat(["..f...f."])),
            OS.pic(body.concat(["...ff..."])),
            OS.pic(["...44...", "..4444..", ".44441f4", ".4444444", "77777744", ".441114.", ".f4114f.", "........"])
        ]
        heroL = []
        for (const im of heroR) { const c = im.clone(); c.flipX(); heroL.push(c) }
        bugImg = [
            OS.pic(["..aaaa..", ".aaaaaa.", "aa1aa1aa", "aafaafaa", "aaaaaaaa", ".f.ff.f."]),
            OS.pic(["..aaaa..", ".aaaaaa.", "aa1aa1aa", "aafaafaa", "aaaaaaaa", "f..ff..f"])
        ]
        bugFlat = OS.pic(["aaaaaaaa", "a1aaaa1a", "ffffffff"])
        heartImg = OS.pic([".22.22.", "2222222", "2222222", ".22222.", "..222..", "...2..."])
        cloudImg = OS.pic(["....1111......", "..11111111.11.", ".1111111111111", "11111111111111", ".111111111111."])
        hillsFar = image.create(VW, 40)
        hillsNear = image.create(VW, 30)
        for (let i = 0; i < VW; i++) {
            const a = i * 6.2832 / VW
            const h1 = Math.floor(22 + 8 * Math.sin(a * 2) + 4 * Math.sin(a * 5 + 1))
            hillsFar.fillRect(i, 40 - h1, 1, h1, 6)
            const h2 = Math.floor(14 + 6 * Math.sin(a * 3 + 2) + 3 * Math.sin(a * 7))
            hillsNear.fillRect(i, 30 - h2, 1, h2, 7)
            if ((i * 7) % 11 == 0) hillsNear.setPixel(i, 30 - h2 + 3, 6)
        }
        for (let i = 0; i < 24; i++) parts.push(new Part())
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

    function generate() {
        seed = level * 7919 + 17
        LW = Math.min(150 + level * 25, 300)
        tiles = Buffer.create(LW * LH)
        bugs = []
        const gapChance = Math.min(0.12 + level * 0.025, 0.28)
        const maxGap = level < 3 ? 2 : 3
        let tx = 0
        let h = 3
        while (tx < LW) {
            let len = rint(4, 9)
            let gap = false
            if (tx < 14) { len = 14; h = 3 }
            else if (tx > LW - 18) len = LW - tx
            else if (rnd() < gapChance) gap = true
            else h = Math.max(2, Math.min(6, h + rint(-2, 2)))
            if (gap) {
                const g = rint(2, maxGap)
                // coin arc over the gap
                for (let k = 0; k < g; k++) setT(tx + k, LH - h - 3 - (k > 0 && k < g - 1 ? 1 : 0), T_COIN)
                tx += g
                continue
            }
            for (let k = 0; k < len && tx + k < LW; k++) {
                const col = tx + k
                for (let yy = LH - h; yy < LH; yy++) setT(col, yy, yy == LH - h ? T_GRASS : T_DIRT)
                if (rnd() < 0.12) setT(col, LH - h - 1, T_BUSH)
            }
            const inPlay = tx > 16 && tx < LW - 20
            if (inPlay && len >= 5) {
                // floating platform with coins and maybe a gem block
                if (rnd() < 0.55) {
                    const pl = rint(3, Math.min(5, len - 1))
                    const px = tx + rint(0, len - pl)
                    const py = LH - h - 4
                    if (py > 2) {
                        for (let k = 0; k < pl; k++) {
                            setT(px + k, py, rnd() < 0.3 ? T_GEM : T_STONE)
                            if (rnd() < 0.6) setT(px + k, py - 1, T_COIN)
                        }
                    }
                }
                if (rnd() < 0.35 + level * 0.06) bugs.push(new Bug((tx + rint(1, len - 2)) * TS, (LH - h - 1) * TS))
                if (level > 1 && rnd() < 0.18 + level * 0.03) {
                    const sx = tx + rint(2, len - 2)
                    if (getT(sx, LH - h - 4) == 0) setT(sx, LH - h - 1, T_SPIKE)
                }
            }
            tx += len
        }
        // goal flag and checkpoint
        flagX = LW - 9
        for (let yy = 0; yy < LH; yy++) if (solidT(getT(flagX, yy))) { for (let k = 1; k <= 7; k++) setT(flagX, yy - k, k == 7 ? T_FLAG : T_POLE); break }
        midX = Math.floor(LW / 2) * TS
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

    function bump(tx: number, ty: number) {
        bumpT = 0.15
        bumpI = ty * LW + tx
        if (getT(tx, ty) == T_GEM) {
            setT(tx, ty, T_USED)
            coins++
            score += 200
            sparkle(tx * TS + 4, ty * TS - 4, 5)
            OS.blip(1300, 60)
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
        camX = Math.max(0, x - 60)
    }

    function startLevel() {
        generate()
        checkX = 3 * TS
        respawn()
        state = 4
        stateT = 1.6
    }

    function newGame() {
        lives = 3
        coins = 0
        score = 0
        level = 1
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
                } else { respawn(); state = 0 }
            }
            return
        }
        if (state == 2) {
            stateT -= dt
            if (stateT <= 0) { level++; startLevel() }
            return
        }

        // ----- input -----
        let dir = 0
        if (controller.left.isPressed()) dir -= 1
        if (controller.right.isPressed()) dir += 1
        const jumpDown = controller.A.isPressed() || controller.up.isPressed()
        const top = controller.B.isPressed() ? SPRINT : RUN
        if (jumpDown && !jumpHeld) jumpBuf = BUFFER
        jumpHeld = jumpDown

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
        if (onGround) coyote = COYOTE
        else coyote -= dt
        if (jumpBuf > 0) jumpBuf -= dt
        if (jumpBuf > 0 && coyote > 0) {
            vy = -JUMP_V - Math.abs(vx) * 0.25
            onGround = false
            coyote = 0
            jumpBuf = 0
            OS.blip(520, 40)
        }
        if (!jumpDown && vy < -JUMP_CUT) vy = -JUMP_CUT
        vy = Math.min(MAX_FALL, vy + GRAV * dt)

        // ----- move with sub-steps (never more than 3px at once) -----
        onGround = false
        let mx = vx * dt
        let my = vy * dt
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 3))
        for (let s = 0; s < steps; s++) {
            moveX(mx / steps)
            moveY(my / steps)
        }
        if (x < 0) { x = 0; vx = 0 }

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
                } else if (t == T_POLE || t == T_FLAG) {
                    if (state == 0) {
                        state = 2
                        stateT = 2.2
                        score += 1000 + Math.max(0, (LH - ty) * 100)
                        music.powerUp.play()
                    }
                }
            }
        if (x > midX && checkX < midX) { checkX = midX; OS.blip(900, 80) }
        if (y > LH * TS + 8) die()

        // ----- beetles -----
        for (let i = bugs.length - 1; i >= 0; i--) {
            const b = bugs[i]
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
            b.vy = Math.min(MAX_FALL, b.vy + GRAV * dt)
            let ny = b.y + b.vy * dt
            if (solidAt(b.x + 1, ny + 6) || solidAt(b.x + 6, ny + 6)) {
                ny = Math.floor((ny + 6) / TS) * TS - 6
                b.vy = 0
                // turn at walls and ledges
                const ahead = b.vx > 0 ? b.x + 8 : b.x - 1
                if (solidAt(ahead, ny + 2) || !solidAt(ahead, ny + 8) || getT(Math.floor(ahead / TS), Math.floor((ny + 2) / TS)) == T_SPIKE) b.vx = -b.vx
            }
            b.y = ny
            b.x += b.vx * dt
            if (b.y > LH * TS + 8) { bugs.removeAt(i); continue }
            // player contact
            if (x + PW > b.x + 1 && x < b.x + 7 && y + PH > b.y + 1 && y < b.y + 6) {
                if (vy > 0 && y + PH - b.y < 7) {
                    b.dead = 1
                    b.flat = true
                    vy = jumpDown ? -JUMP_V : -190
                    score += 100
                    dust(b.x + 4, b.y + 4, 4)
                    OS.blip(300, 60)
                } else hurt()
            }
        }
        if (inv > 0) inv -= dt

        // ----- camera: look ahead in the facing direction, eased -----
        const target = x + facing * 22 - VW / 2
        camX += (target - camX) * Math.min(1, dt * 5)
        camX = Math.max(0, Math.min(LW * TS - VW, camX))
    }

    // ---------- render ----------
    function render(t: Image) {
        const cx = Math.floor(camX)
        t.fill(9)
        // parallax
        const cOff = Math.floor(cx * 0.15) % 200
        for (let k = 0; k < 3; k++) t.drawTransparentImage(cloudImg, ((k * 70 - cOff) % 210 + 210) % 210 - 30, 12 + k * 7)
        const f = Math.floor(cx * 0.3) % VW
        t.drawTransparentImage(hillsFar, -f, 60)
        t.drawTransparentImage(hillsFar, VW - f, 60)
        const n = Math.floor(cx * 0.55) % VW
        t.drawTransparentImage(hillsNear, -n, 80)
        t.drawTransparentImage(hillsNear, VW - n, 80)
        t.fillRect(0, 110, VW, 10, 7)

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
        // beetles
        for (const b of bugs) {
            const sx = Math.floor(b.x) - cx
            if (sx < -8 || sx > VW) continue
            if (b.dead) {
                if (b.flat) t.drawTransparentImage(bugFlat, sx, Math.floor(b.y) + 3)
                else t.drawTransparentImage(bugImg[0], sx, Math.floor(b.y))
            } else t.drawTransparentImage(bugImg[Math.floor(animT * 6) % 2], sx, Math.floor(b.y))
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y), p.c)

        // hero
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0)) {
            let fr = 0
            if (state == 1 || !onGround) fr = 3
            else if (Math.abs(vx) > 5) fr = 1 + Math.floor(animT * 2) % 2
            const im = facing > 0 ? heroR[fr] : heroL[fr]
            t.drawTransparentImage(im, Math.floor(x) - cx - 1, Math.floor(y))
        }

        // HUD
        for (let i = 0; i < 3; i++) {
            if (i < hp) t.drawTransparentImage(heartImg, 3 + i * 9, 3)
            else t.drawRect(3 + i * 9, 3, 7, 6, 2)
        }
        t.drawTransparentImage(tileImg[T_COIN], 34, 2)
        t.print("x" + coins, 43, 3, 1, image.font5)
        t.print("" + score, 74, 3, 1, image.font5)
        t.print("L" + level + " x" + Math.max(0, lives), 124, 3, 1, image.font5)

        if (state == 4) {
            t.fillRect(40, 44, 80, 22, 15)
            OS.center(t, "LEVEL " + level, 48, 5, image.font8)
            OS.center(t, "LIVES " + lives, 58, 1, image.font5)
        }
        if (state == 2) OS.center(t, "LEVEL CLEAR!", 40, Math.floor(stateT * 6) % 2 == 0 ? 5 : 1, image.font8)
        if (state == 3) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 5)
    }

    export function start() {
        scene.setBackgroundColor(9)
        buildAssets()
        newGame()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) newGame() })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) OS.toMenu() })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(9)
        m.fillCircle(19, 4, 2, 1); m.fillCircle(17, 5, 2, 1)
        m.fillRect(0, 18, 24, 6, 14); m.fillRect(0, 18, 24, 2, 7)
        m.fillRect(14, 11, 8, 3, 13); m.drawRect(14, 11, 8, 3, 14)
        m.fillCircle(17, 7, 2, 5); m.setPixel(17, 7, 4)
        m.fillRect(4, 10, 6, 6, 4); m.fillRect(5, 9, 4, 1, 4)
        m.setPixel(8, 11, 1); m.setPixel(9, 11, 15)
        m.fillRect(4, 13, 6, 1, 7)
        m.fillRect(5, 16, 1, 2, 15); m.fillRect(8, 16, 1, 2, 15)
        return m
    }

    OS.register(5, "PIP'S QUEST", "Platform adventure", "ACTION", start, icon)
}
