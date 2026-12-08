
// ============================================================
//  GAME 12: DASH RUSH - high-speed momentum runner
//   Left/Right run (build speed, use the hills), A jump (hold = higher)
//   Down while running = roll, Down while still = crouch:
//   tap A to rev a SPIN DASH, let go of Down to launch.
//   Jump or roll into drones to smash them. Getting hit scatters your
//   sparks; with no sparks a hit costs a life. 100 sparks = 1-UP.
//   Springs and arrow pads launch you, ramps throw you into the air.
//
//  Tech: the ground is a height-map (one byte per 2 px column) so
//  slopes, angles and landing are a single lookup; momentum physics
//  uses ground speed along the slope; the terrain renders as 2 fillRects
//  per 2 px column and the parallax layers are pre-rendered strips.
// ============================================================
namespace Dash {
    const PAL = hex`000000ffffffe83030ffd020ff802050c8f82878e058d0482c9030c878388a4a20a0f0709060d8e8e0a0707888101018`
    // 1 white | 2 red | 3 gold | 4 orange | 5 sky | 6 deep sky | 7 grass | 8 dark green | 9 checker light
    // 10 checker dark | 11 lime | 12 purple | 13 cream | 14 metal | 15 black
    const PIT = 255
    const ACC = 320
    const DEC = 950
    const FRICTION = 260
    const RUN_MAX = 215
    const MAX = 430
    const SLOPE = 430
    const GRAV = 820
    const JUMP = 320
    const AIR_ACC = 230

    class Thing {
        kind: number            // 0 spark 1 spring 2 pad 3 spikes 4 crawler 5 flyer 6 lost spark 7 checkpoint 8 goal
        x: number; y: number; vx: number; vy: number; t: number; alive: boolean; a: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.alive = true; this.a = 0
        }
    }

    let LW = 0
    let H: Buffer = null                // surface y per 2 px column (PIT = no ground)
    let plats: number[] = []            // packed platforms: x, y, w
    let things: Thing[] = []
    let clouds: Image = null
    let hills: Image = null
    let clock: OS.Clock = null

    // player
    let x = 40
    let y = 0
    let gs = 0                          // ground speed (along the slope)
    let vx = 0
    let vy = 0
    let onGround = false
    let onPlat = -1
    let ang = 0
    let face = 1
    let rolling = false
    let crouch = false
    let charge = 0
    let jumpHeld = false
    let inv = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spinA = 0
    // game
    let camX = 0
    let camY = 60
    let stage = 1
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

    // terrain writer (namespace level: MakeCode mishandles closures over locals)
    let gI = 0
    function put(v: number) {
        if (gI < H.length) { H[gI] = v; gI++ }
    }

    function generate() {
        seed = stage * 4243 + 9
        LW = Math.min(3600 + stage * 600, 6400)
        H = Buffer.create(LW >> 1)
        things = []
        plats = []
        gI = 0
        let h = 150
        const n = H.length
        while (gI < n - 120) {
            const r = rnd()
            const len = rint(30, 90)
            const sx = gI * 2
            if (gI < 60 || r < 0.22) {                                  // flat with a spark row
                for (let k = 0; k < (gI < 60 ? 80 : len); k++) put(h)
                if (gI > 80) for (let k = 0; k < 5; k++) things.push(new Thing(0, sx + 30 + k * 14, h - 12))
                if (gI > 120 && rnd() < 0.35 + stage * 0.05) things.push(new Thing(4, sx + len, h))
                else if (gI > 120 && rnd() < 0.2 + stage * 0.04) things.push(new Thing(3, sx + len, h))
            } else if (r < 0.45) {                                       // hill or valley
                const amp = rint(14, 36) * (rnd() < 0.5 ? -1 : 1)
                for (let k = 0; k < len * 2; k++) put(Math.max(70, Math.min(225, Math.round(h - amp * Math.sin(Math.PI * k / (len * 2))))))
                if (amp > 0) for (let k = 0; k < 4; k++) things.push(new Thing(0, sx + len * 2 - 20 + k * 12, h - amp - 30 - k * 2))
            } else if (r < 0.62) {                                       // slope to a new level
                const nh = Math.max(80, Math.min(220, h + rint(-50, 50)))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                h = nh
            } else if (r < 0.78) {                                       // launch ramp over a pit
                const rise = rint(14, 26)
                for (let k = 0; k < 30; k++) put(Math.round(h - rise * k / 30))
                const gap = rint(20, 32) + stage * 2
                const lx = gI * 2
                for (let k = 0; k < gap; k++) put(PIT)
                for (let k = 0; k < 7; k++) things.push(new Thing(0, lx + 10 + k * gap * 2 / 7, h - rise - 26 - Math.round(20 * Math.sin(Math.PI * k / 6))))
                h = Math.min(220, h + rint(0, 20))
                for (let k = 0; k < 20; k++) put(h)
            } else if (r < 0.88) {                                       // spring up to a platform
                for (let k = 0; k < len; k++) put(h)
                things.push(new Thing(1, sx + 20, h))
                const py = h - 70
                if (py > 30) {
                    plats.push(sx + 40); plats.push(py); plats.push(70)
                    for (let k = 0; k < 4; k++) things.push(new Thing(0, sx + 50 + k * 14, py - 10))
                    if (rnd() < 0.5) { const f = new Thing(5, sx + 70, py - 26); f.a = py - 26; things.push(f) }
                }
            } else {                                                     // dash pad down a slope
                for (let k = 0; k < 20; k++) put(h)
                things.push(new Thing(2, sx + 16, h))
                const nh = Math.min(220, h + rint(20, 50))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                h = nh
                if (rnd() < 0.5) { const f = new Thing(5, sx + len, h - 40); f.a = h - 40; things.push(f) }
            }
        }
        while (gI < n) put(h)
        // checkpoint halfway, moved forward until it stands on ground
        let cx = LW >> 1
        while (surf(cx) == PIT || surf(cx - 6) == PIT || surf(cx + 6) == PIT) cx += 8
        things.push(new Thing(7, cx, surf(cx)))
        goalX = LW - 140
        things.push(new Thing(8, goalX, h))
    }
    function hasKind(k: number): boolean { for (const t of things) if (t.kind == k) return true; return false }

    // ---------- art ----------
    function buildArt() {
        clouds = image.create(160, 40)
        for (let k = 0; k < 6; k++) {
            const cx = k * 29 + 6
            const cy = 8 + (k * 13) % 22
            clouds.fillCircle(cx, cy, 5, 1); clouds.fillCircle(cx + 6, cy - 2, 6, 1); clouds.fillCircle(cx + 12, cy, 4, 1)
        }
        hills = image.create(160, 50)
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            const hh = Math.floor(26 + 10 * Math.sin(a * 2) + 6 * Math.sin(a * 5 + 1))
            hills.fillRect(i, 50 - hh, 1, hh, 8)
            if ((i >> 3) % 2 == 0) hills.setPixel(i, 50 - hh + 4, 7)
        }
    }

    // ---------- player ----------
    function hurt(fromX: number) {
        if (inv > 0 || dead || clearT > 0) return
        if (sparks <= 0) { die(); return }
        // scatter sparks you can grab back
        const n = Math.min(sparks, 12)
        for (let k = 0; k < n; k++) {
            const s = new Thing(6, x, y - 10)
            const a = -Math.PI / 2 + (k - n / 2) * 0.35
            s.vx = Math.cos(a) * 140
            s.vy = Math.sin(a) * 160 - 40
            s.t = 0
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
        for (let i = things.length - 1; i >= 0; i--) if (things[i].kind == 6) things.removeAt(i)
    }

    function land() {
        const a = angleAt(x)
        gs = vx * Math.cos(a) + vy * Math.sin(a)
        y = surf(x)
        ang = a
        onGround = true
        onPlat = -1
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

        if (onGround) {
            // crouch / spin dash / roll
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
                    if (gs * h < 0) gs += h * DEC * dt
                    else if (Math.abs(gs) < RUN_MAX) gs += h * ACC * dt
                    face = h
                } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), FRICTION * dt)
            } else if (rolling) {
                gs -= OS.sgn(gs) * Math.min(Math.abs(gs), 70 * dt)
                if (Math.abs(gs) < 30) rolling = false
            } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), FRICTION * 2 * dt)
            if (onPlat < 0) {
                ang = angleAt(x)
                gs += SLOPE * Math.sin(ang) * dt * (rolling ? 1.4 : 1)
            } else ang = 0
            gs = Math.max(-MAX, Math.min(MAX, gs))
            if (gs != 0) face = gs > 0 ? 1 : -1
            const nx = x + gs * Math.cos(ang) * dt
            if (nx < 4) { gs = 0 } else if (onPlat >= 0) {
                x = nx
                const p = onPlat * 3
                if (x < plats[p] || x > plats[p] + plats[p + 2]) { onGround = false; onPlat = -1; vx = gs; vy = 0 }
            } else {
                const ny = surf(nx)
                if (ny == PIT || ny - y > 8 + Math.abs(gs * dt)) {
                    // ran off an edge or the crest of a ramp: launch along the slope
                    onGround = false
                    vx = gs * Math.cos(ang)
                    vy = gs * Math.sin(ang)
                    x = nx
                } else if (y - ny > 10 + Math.abs(gs * dt) * 1.5) {
                    gs = 0                                           // wall
                } else { x = nx; y = ny }
            }
            runT += Math.abs(gs) * dt / 30
        } else {
            if (h != 0) { vx += h * AIR_ACC * dt; face = h }
            vx = Math.max(-MAX, Math.min(MAX, vx))
            if (!jumpDown && jumpHeld && vy < -150) vy = -150
            vy = Math.min(420, vy + GRAV * dt)
            const ox = x
            const oy = y
            x += vx * dt
            y += vy * dt
            if (x < 4) { x = 4; vx = 0 }
            spinA += dt * 18
            if (vy >= 0) {
                for (let p = 0; p < plats.length; p += 3) {
                    if (x >= plats[p] && x <= plats[p] + plats[p + 2] && oy <= plats[p + 1] && y >= plats[p + 1]) {
                        y = plats[p + 1]; onGround = true; onPlat = p / 3; gs = vx; ang = 0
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
    }

    function attacking(): boolean { return rolling || !onGround }

    function updateThings(dt: number) {
        const left = camX - 40
        const right = camX + 200
        for (let i = things.length - 1; i >= 0; i--) {
            const t = things[i]
            if (!t.alive) { things.removeAt(i); continue }
            if (t.x < left || t.x > right) { if (t.kind == 6) things.removeAt(i); continue }
            t.t += dt
            const dx = t.x - x
            const dy = t.y - (y - 6)
            const near = Math.abs(dx) < 9 && Math.abs(dy) < 12
            if (t.kind == 0 || t.kind == 6) {
                if (t.kind == 6) {
                    t.vy += 300 * dt
                    t.x += t.vx * dt
                    t.y += t.vy * dt
                    const s = surf(t.x)
                    if (s != PIT && t.y > s - 3) { t.y = s - 3; t.vy = -Math.abs(t.vy) * 0.6 }
                    if (t.t > 4) { t.alive = false; continue }
                }
                if (near && !dead && (t.kind == 0 || t.t > 0.6)) {
                    t.alive = false
                    sparks++
                    score += 10
                    if (sparks % 100 == 0) { lives++; music.powerUp.play() }
                    else OS.blip(1500 + (sparks % 4) * 120, 25)
                }
            } else if (t.kind == 1) {
                if (near && vy >= 0 && !dead) { vy = -470; onGround = false; onPlat = -1; t.t = 0; rolling = false; OS.blip(800, 60) }
            } else if (t.kind == 2) {
                if (near && onGround && !dead) { gs = Math.max(Math.abs(gs), 340) * (face > 0 ? 1 : -1); rolling = false; OS.blip(1000, 50) }
            } else if (t.kind == 3) {
                if (Math.abs(dx) < 9 && y > t.y - 6 && y <= t.y + 2) hurt(t.x)
            } else if (t.kind == 4 || t.kind == 5) {
                if (t.kind == 4) {
                    t.x += (t.vx == 0 ? -25 : t.vx) * dt
                    if (t.vx == 0) t.vx = -25
                    const s = surf(t.x)
                    if (s == PIT || Math.abs(s - t.y) > 10) { t.vx = -t.vx; t.x += t.vx * dt * 2 } else t.y = s
                } else t.y = t.a + Math.sin(t.t * 3) * 10
                if (Math.abs(dx) < 10 && Math.abs(dy) < 11 && !dead) {
                    if (attacking()) {
                        t.alive = false
                        score += 100
                        if (!onGround) vy = Math.min(vy, -240)
                        OS.blip(200, 60)
                    } else hurt(t.x)
                }
            } else if (t.kind == 7) {
                if (x > t.x && checkX < t.x) { checkX = t.x; OS.blip(1100, 100) }
            } else if (t.kind == 8) {
                if (x > t.x && clearT <= 0) {
                    clearT = 3
                    const tb = time < 60 ? 5000 : (time < 90 ? 3000 : (time < 150 ? 1000 : 0))
                    score += tb + sparks * 100
                    music.powerUp.play()
                }
            }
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
            if (clearT <= 0) { OS.submitScore(11, score); stage++; newStage() }
        } else {
            time += dt
            updatePlayer(dt)
        }
        updateThings(dt)
        const lead = Math.max(-40, Math.min(40, (onGround ? gs : vx) * 0.25))
        camX += (x - 80 + lead - camX) * Math.min(1, dt * 6)
        camY += (y - 72 - camY) * Math.min(1, dt * 4)
        camX = Math.max(0, Math.min(LW - 160, camX))
        camY = Math.max(0, Math.min(130, camY))
    }

    // ---------- drawing ----------
    function drawZip(t: Image, px: number, py: number) {
        if (attacking() && !dead) {
            t.fillCircle(px, py - 6, 5, 11)
            const a = spinA + x * 0.08
            t.drawLine(px - Math.round(Math.cos(a) * 5), py - 6 - Math.round(Math.sin(a) * 5), px + Math.round(Math.cos(a) * 5), py - 6 + Math.round(Math.sin(a) * 5), 8)
            t.setPixel(px + Math.round(Math.cos(a + 1.6) * 3), py - 6 + Math.round(Math.sin(a + 1.6) * 3), 2)
            return
        }
        const f = face
        const bodyY = crouch ? py - 4 : py - 7
        t.fillRect(px - 4, bodyY - 2, 8, 6, 11)                       // body
        t.fillRect(px - 3, bodyY + 2, 6, 2, 13)                       // belly
        t.fillRect(px + f * 3 - 2, bodyY - 7, 6, 5, 11)               // head
        t.fillRect(px + f * 4 - 1, bodyY - 6, 3, 2, 14)               // goggles
        t.setPixel(px + f * 5, bodyY - 6, 1)
        t.fillRect(px - 3, bodyY - 2, 6, 1, 2)                        // scarf
        t.drawLine(px - f * 3, bodyY - 1, px - f * 7, bodyY - 3 + (Math.floor(runT * 4) % 2), 2)
        t.drawLine(px - f * 4, bodyY + 3, px - f * 9, bodyY + 1, 8)   // tail
        if (crouch) return
        if (Math.abs(gs) > 250) {                                      // legs blur at top speed
            t.drawCircle(px, py - 2, 2, 11)
        } else {
            const s = Math.floor(runT) % 2
            t.drawLine(px - 1, py - 3, px - 2 + (s ? f * 2 : -f * 2), py, 8)
            t.drawLine(px + 1, py - 3, px + 2 + (s ? -f * 2 : f * 2), py, 8)
        }
        if (dead) t.fillRect(px - 2, bodyY - 5, 4, 1, 15)
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        const cy = Math.floor(camY)
        t.fillRect(0, 0, 160, 50, 6)
        t.fillRect(0, 50, 160, 70, 5)
        const co = Math.floor(cx * 0.1) % 160
        t.drawTransparentImage(clouds, -co, 6 - Math.floor(cy * 0.05))
        t.drawTransparentImage(clouds, 160 - co, 6 - Math.floor(cy * 0.05))
        const ho = Math.floor(cx * 0.35) % 160
        const hy = 70 - Math.floor(cy * 0.2)
        t.drawTransparentImage(hills, -ho, hy)
        t.drawTransparentImage(hills, 160 - ho, hy)
        t.fillRect(0, hy + 50, 160, 120, 8)
        // terrain: 2 fillRects per 2 px column, checker stripes every 16 px
        for (let sx = 0; sx < 160; sx += 2) {
            const wx = cx + sx
            const hgt = surf(wx)
            if (hgt == PIT) continue
            const top = hgt - cy
            if (top >= 120) continue
            t.fillRect(sx, top, 2, 4, 7)
            t.fillRect(sx, top + 3, 2, 1, 8)
            t.fillRect(sx, top + 4, 2, 120 - top, ((wx >> 4) & 1) == 0 ? 9 : 10)
        }
        for (let p = 0; p < plats.length; p += 3) {
            const px = plats[p] - cx
            if (px > 160 || px + plats[p + 2] < 0) continue
            const py = plats[p + 1] - cy
            t.fillRect(px, py, plats[p + 2], 8, 9)
            t.fillRect(px, py, plats[p + 2], 3, 7)
            t.fillRect(px, py + 7, plats[p + 2], 1, 10)
        }
        const blink = Math.floor(control.millis() / 120) % 2
        for (const th of things) {
            const tx = Math.floor(th.x) - cx
            if (tx < -16 || tx > 176) continue
            const ty = Math.floor(th.y) - cy
            if (th.kind == 0 || th.kind == 6) {
                if (th.kind == 6 && th.t > 3 && blink) continue
                if (blink) t.fillCircle(tx, ty, 2, 3); else t.fillRect(tx - 1, ty - 2, 2, 5, 3)
                t.setPixel(tx - 1, ty - 1, 1)
            } else if (th.kind == 1) {
                const sq = th.t < 0.2 ? 2 : 0
                t.fillRect(tx - 5, ty - 6 + sq, 10, 3, 2)
                t.fillRect(tx - 3, ty - 3 + sq, 6, 3 - sq, 14)
            } else if (th.kind == 2) {
                t.fillRect(tx - 6, ty - 2, 12, 2, 14)
                for (let k = 0; k < 2; k++) { t.drawLine(tx - 4 + k * 5, ty - 5, tx - 2 + k * 5, ty - 3, 4); t.drawLine(tx - 2 + k * 5, ty - 3, tx - 4 + k * 5, ty - 1, 4) }
            } else if (th.kind == 3) {
                for (let k = 0; k < 4; k++) { t.drawLine(tx - 8 + k * 4, ty, tx - 6 + k * 4, ty - 6, 14); t.drawLine(tx - 6 + k * 4, ty - 6, tx - 4 + k * 4, ty, 14) }
            } else if (th.kind == 4) {
                t.fillRect(tx - 5, ty - 8, 10, 6, 12)
                t.fillCircle(tx, ty - 2, 2, 14)
                t.setPixel(tx + (th.vx > 0 ? 3 : -3), ty - 6, 1)
            } else if (th.kind == 5) {
                t.fillCircle(tx, ty, 4, 12)
                t.drawLine(tx - 6, ty - 6, tx + 6, ty - 6, blink ? 14 : 1)
                t.fillRect(tx, ty - 6, 1, 3, 14)
                t.setPixel(tx - 1, ty - 1, 2); t.setPixel(tx + 1, ty - 1, 2)
            } else if (th.kind == 7) {
                t.fillRect(tx, ty - 24, 2, 24, 14)
                t.fillCircle(tx + 1, ty - 26, 3, checkX >= th.x ? 2 : 6)
            } else if (th.kind == 8) {
                t.fillRect(tx, ty - 30, 2, 30, 14)
                const w = Math.abs(Math.floor(Math.cos(th.t * (clearT > 0 ? 12 : 2)) * 10)) + 1
                t.fillRect(tx + 1 - w, ty - 44, w * 2, 14, 3)
                t.drawRect(tx + 1 - w, ty - 44, w * 2, 14, 1)
            }
        }
        if (!(inv > 0 && blink) && !over) drawZip(t, Math.floor(x) - cx, Math.floor(y) - cy)
        if (onGround && Math.abs(gs) > 300 && !dead) {
            for (let k = 0; k < 3; k++) t.drawLine(Math.floor(x) - cx - face * (10 + k * 6), Math.floor(y) - cy - 4 - k * 3, Math.floor(x) - cx - face * (18 + k * 6), Math.floor(y) - cy - 4 - k * 3, 1)
        }
        if (charge > 0) t.fillRect(Math.floor(x) - cx - 8, Math.floor(y) - cy + 2, charge * 2, 2, 4)
        // HUD
        t.print("SCORE " + score, 3, 3, 3, image.font5)
        const sec = Math.floor(time)
        t.print("TIME " + Math.idiv(sec, 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60), 3, 11, 3, image.font5)
        t.print("SPARKS " + sparks, 3, 19, sparks == 0 && blink ? 2 : 3, image.font5)
        t.print("x" + Math.max(0, lives), 140, 3, 1, image.font5)
        t.fillCircle(134, 5, 3, 11)
        if (clearT > 0) {
            OS.center(t, "STAGE " + stage + " CLEAR!", 46, 3, image.font8)
            OS.center(t, "SPARK BONUS " + sparks * 100, 58, 1, image.font5)
        }
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 3)
    }

    function newStage() {
        generate()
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

    function newGame() {
        stage = 1
        lives = 3
        sparks = 0
        score = 0
        over = false
        dead = false
        isNew = false
        best = OS.hiScore(11)
        newStage()
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(5)
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame() })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(9)
        m.fillRect(0, 15, 24, 9, 14)
        for (let k = 0; k < 24; k += 8) m.fillRect(k, 17, 4, 7, 4)
        m.fillRect(0, 14, 24, 2, 7)
        m.fillCircle(12, 9, 5, 7); m.drawLine(8, 7, 16, 11, 6)
        for (let k = 0; k < 3; k++) m.drawLine(1, 6 + k * 3, 5, 6 + k * 3, 1)
        m.fillCircle(20, 5, 2, 5); m.setPixel(19, 4, 1)
        return m
    }

    OS.register(11, "DASH RUSH", "High-speed runner", "SPEED", start, icon)
}
