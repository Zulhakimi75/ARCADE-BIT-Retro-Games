
// ============================================================
//  GAME 2: NITRO RUN - pseudo-3D arcade racer, 4 tracks, 4 cars
//   SELECT  Up/Down pick TRACK or CAR row, Left/Right change, A race
//   RACE    Left/Right steer, A gas, B brake, Up NITRO (meter)
//   Reach checkpoints before the timer runs out. Close passes and
//   checkpoints refill nitro. Reach 5 checkpoints to unlock the next
//   track. Cars ahead show tail lights, a warning chevron when close,
//   and a dot on the lane radar (right edge).
//
//  Tech: scanline road renderer (one fillRect batch per row, curvature
//  integrated per row), lookup tables for depth and scale, sprites are
//  pre-scaled once at load so drawing is a single blit each.
// ============================================================
namespace Racer {
    // per-track palettes: 0 - | 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 sky light | 7 sky
    // 8 ground light | 9 ground dark | 10 road | 11 road dark | 12 far hills | 13 near hills | 14 accent | 15 black
    const PALS = [
        hex`000000ffffffe02020801010ffe040ff9020a0d8ff5090e050b030307a206a6a724a4a526a5088202850d8c080101018`,
        hex`000000ffffffe02020801010ffe040ff9020ffd890f09040e0b060c08a407070705858589a5030703020309a30101018`,
        hex`000000ffffffff3060801030ffe040ff902030286010083030304020203050506038384828285018183840e0ff101018`,
        hex`000000ffffffe02020801010ffe040ff9020d0e0f090a8c8f0f4ffc8d0e06a6a724a4a528090a8506078205030101018`
    ]
    const TNAME = ["SUNSET COAST", "DESERT DUNES", "NEON CITY", "ALPINE PASS"]
    const CNAME = ["VIPER", "BOLT", "BRUISER", "GHOST"]
    // car stats: top speed, acceleration, grip, toughness (0..1 crash slow-down kept)
    const C_TOP = [32, 36, 30, 34]
    const C_ACC = [16, 13, 18, 15]
    const C_GRIP = [2.1, 1.8, 2.3, 2.6]
    const C_TOUGH = [0.5, 0.4, 0.75, 0.5]
    const C_BODY = [2, 4, 7, 1]
    const C_DARK = [3, 5, 13, 12]

    const W = 160
    const H = 120
    const HOR = 52              // horizon row
    const NSEG = 640            // track length in segments (one lap)
    const DEPTH = 60
    const DRAW = 85             // sprite draw distance (segments) - far enough to see traffic coming
    const ROAD_PX = 76
    const CHECK_LEN = 220
    const NCARS = 11
    const SIZES = hex`05000700090009000c000f00130018001d002200`

    const ZT: number[] = []
    const PX: number[] = []
    const CX: number[] = []
    let CURV: number[] = []
    let MT: number[] = []

    class Car {
        z: number
        x: number
        speed: number
        col: number
        laneT: number
        tx: number
        passed: boolean
        constructor() {
            this.z = 0; this.x = 0; this.speed = 0; this.col = 0; this.laneT = 0; this.tx = 0; this.passed = false
        }
    }

    let carImgs: Image[][] = []     // [colour][size]
    let sceneImgs: Image[] = []     // roadside sprite for this track, per size
    let signImgs: Image[] = []
    let playerImgs: Image[] = []    // left, centre, right
    let bigCar: Image = null
    let cars: Car[] = []

    const LMAX = 48
    const lDz: number[] = []
    const lX: number[] = []
    const lKind: number[] = []
    const lRef: number[] = []
    let lN = 0

    // state
    let track = 0
    let carSel = 0
    let unlocked = 1
    let selRow = 0
    let pos = 0
    let speed = 0
    let playerX = 0
    let steerVis = 0
    let timeLeft = 0
    let dist = 0
    let checks = 0
    let nextCheck = 0
    let crashT = 0
    let shakeT = 0
    let state = -1              // -1 select, 0 countdown, 1 racing, 2 over
    let stateT = 0
    let bgOff = 0
    let msgT = 0
    let msg = ""
    let score = 0
    let passes = 0
    let nitro = 50
    let boosting = false
    let best = 0
    let isNew = false
    let engineT = 0
    let last = 0
    let built = false

    // ---------- assets ----------
    function scaleImg(src: Image, w: number): Image {
        const h = Math.max(1, Math.idiv(src.height * w, src.width))
        const out = image.create(w, h)
        for (let y = 0; y < h; y++) {
            const sy = Math.idiv(y * src.height, h)
            for (let x = 0; x < w; x++) {
                const c = src.getPixel(Math.idiv(x * src.width, w), sy)
                if (c) out.setPixel(x, y, c)
            }
        }
        return out
    }

    function makeCar(body: number, dark: number, tilt: number, style: number): Image {
        const m = image.create(32, 18)
        m.fillRect(8 + tilt, style == 0 ? 1 : 0, 16, 7, dark)      // roof
        m.fillRect(10 + tilt, style == 0 ? 2 : 1, 12, 4, 13)       // rear window
        m.fillRect(11 + tilt, 2, 3, 1, 6)                          // glint
        m.fillRect(2, 6, 28, 8, body)                              // body
        m.fillRect(2, 6, 28, 1, 1)
        m.fillRect(2, 12, 28, 2, dark)
        if (style == 1) { m.fillRect(1, 4, 30, 2, 15); m.fillRect(4, 5, 2, 2, 15); m.fillRect(26, 5, 2, 2, 15) }   // spoiler
        if (style == 2) { m.fillRect(13, 6, 2, 8, 1); m.fillRect(17, 6, 2, 8, 1) }   // racing stripes
        if (style == 3) m.fillRect(2, 9, 28, 1, 2)                 // pin stripe
        m.fillRect(3, 8, 6, 2, 2); m.fillRect(4, 8, 4, 1, 5)        // tail lights
        m.fillRect(23, 8, 6, 2, 2); m.fillRect(24, 8, 4, 1, 5)
        m.fillRect(13, 9, 6, 3, 1); m.fillRect(14, 10, 4, 1, 15)    // plate
        m.fillRect(1, 13, 30, 2, 15)                                // bumper
        m.fillRect(1, 14, 7, 4, 15); m.fillRect(24, 14, 7, 4, 15)   // tyres
        m.fillRect(2, 15, 5, 1, 11); m.fillRect(25, 15, 5, 1, 11)
        return m
    }

    function makeScenery(t: number): Image {
        const m = image.create(16, 28)
        if (t == 0) {               // palm
            m.drawLine(8, 27, 9, 8, 5); m.drawLine(9, 27, 10, 8, 3)
            for (let k = 0; k < 5; k++) {
                const a = -2.8 + k * 0.7
                m.drawLine(9, 8, 9 + Math.round(Math.cos(a) * 8), 8 + Math.round(Math.sin(a) * 4) + 3, 9)
                m.drawLine(9, 7, 9 + Math.round(Math.cos(a) * 7), 7 + Math.round(Math.sin(a) * 4) + 3, 8)
            }
        } else if (t == 1) {        // cactus
            m.fillRect(6, 6, 4, 22, 14); m.fillRect(7, 6, 1, 22, 1)
            m.fillRect(1, 12, 4, 3, 14); m.fillRect(1, 7, 3, 6, 14)
            m.fillRect(11, 15, 4, 3, 14); m.fillRect(12, 9, 3, 7, 14)
        } else if (t == 2) {        // street lamp
            m.fillRect(7, 4, 2, 24, 12)
            m.fillRect(2, 3, 8, 2, 12)
            m.fillRect(1, 5, 4, 2, 4); m.fillRect(0, 7, 6, 1, 14)
        } else {                    // snowy pine
            for (let k = 0; k < 4; k++) {
                const y = 2 + k * 6
                const w = 3 + k * 2
                m.fillRect(8 - w, y + 4, w * 2, 3, 14)
                m.fillRect(8 - w + 2, y + 2, w * 2 - 4, 2, 14)
                m.fillRect(8 - w + 2, y + 2, w * 2 - 4, 1, 1)
            }
            m.fillRect(7, 24, 2, 4, 3)
        }
        return m
    }

    function makeSign(): Image {
        const m = image.create(16, 20)
        m.fillRect(7, 8, 2, 12, 10)
        m.fillRect(0, 0, 16, 9, 4)
        m.drawRect(0, 0, 16, 9, 15)
        for (let k = 0; k < 3; k++) {
            m.drawLine(4 + k * 4, 2, 6 + k * 4, 4, 15)
            m.drawLine(6 + k * 4, 4, 4 + k * 4, 6, 15)
        }
        return m
    }

    function buildStatic() {
        for (let y = 0; y < H; y++) {
            if (y <= HOR) { ZT.push(0); PX.push(0); CX.push(80); continue }
            ZT.push(DEPTH / (y - HOR))
            PX.push(0)
            CX.push(80)
        }
        const zb = ZT[H - 1]
        for (let y = HOR + 1; y < H; y++) PX[y] = ROAD_PX * zb / ZT[y]
        // traffic: bright bodies so they stand out from the road and sky
        const bodies = [4, 1, 5, 2]
        const darks = [5, 12, 3, 3]
        carImgs = []
        for (let c = 0; c < bodies.length; c++) {
            const base = makeCar(bodies[c], darks[c], 0, c)
            const row: Image[] = []
            for (let s = 0; s < 10; s++) row.push(scaleImg(base, OS.rd(SIZES, s)))
            carImgs.push(row)
        }
        const sign = makeSign()
        signImgs = []
        for (let s = 0; s < 10; s++) signImgs.push(scaleImg(sign, OS.rd(SIZES, s)))
        for (let i = 0; i < LMAX; i++) { lDz.push(0); lX.push(0); lKind.push(0); lRef.push(0) }
        sizeLut = control.createBuffer(41)
        for (let w = 0; w <= 40; w++) {
            let k = 9
            for (let s = 0; s < 10; s++) if (OS.rd(SIZES, s) >= w) { k = s; break }
            sizeLut[w] = k
        }
        built = true
    }

    function buildTrackArt() {
        const sc = makeScenery(track)
        sceneImgs = []
        for (let s = 0; s < 10; s++) sceneImgs.push(scaleImg(sc, OS.rd(SIZES, s)))
        const b = C_BODY[carSel]
        const d = C_DARK[carSel]
        playerImgs = [makeCar(b, d, -1, carSel), makeCar(b, d, 0, carSel), makeCar(b, d, 1, carSel)]
        bigCar = playerImgs[1].doubled()
        // far scenery heights: hills, mesas, skyline, peaks
        MT = []
        for (let i = 0; i < 256; i++) {
            const a = i * 6.2832 / 256
            let h = Math.floor(12 + 6 * Math.sin(a * 3) + 4 * Math.sin(a * 7 + 1) + 2 * Math.sin(a * 17 + 2))
            if (track == 1) h = h > 14 ? 18 : 8                          // flat-topped mesas
            else if (track == 2) h = 8 + ((Math.idiv(i, 6) * 37) % 17)    // city blocks
            else if (track == 3) h = Math.floor(10 + 10 * Math.abs(Math.sin(a * 5)) + 4 * Math.sin(a * 11))
            MT.push(h)
        }
    }

    function buildTrack() {
        // each track has its own curve character, always the same layout
        let sd = track * 7919 + 13
        CURV = []
        let i = 0
        const sharp = [0.03, 0.022, 0.045, 0.05][track]
        while (i < NSEG) {
            sd = (sd * 1103515245 + 12345) & 0x7fffffff
            const r1 = (sd >> 8) / 8388608
            sd = (sd * 1103515245 + 12345) & 0x7fffffff
            const r2 = (sd >> 8) / 8388608
            const len = 24 + Math.floor(r1 * 40)
            const k = Math.floor(r2 * 10)
            const dir = (sd & 256) ? -1 : 1
            let c = 0
            if (k < 3) c = 0
            else if (k < 7) c = dir * (0.015 + r1 * 0.02)
            else c = dir * (sharp + r2 * 0.015)
            for (let j = 0; j < len && i < NSEG; j++) {
                const e = Math.min(1, Math.min(j, len - j) / 10)
                CURV.push(c * e)
                i++
            }
        }
        for (let j = 0; j < 40; j++) CURV[j] = 0
    }

    function race() {
        OS.palette(PALS[track])
        buildTrackArt()
        buildTrack()
        pos = 0
        speed = 0
        playerX = 0
        timeLeft = 45
        dist = 0
        checks = 0
        nextCheck = CHECK_LEN
        crashT = 0
        shakeT = 0
        state = 0
        stateT = 3
        bgOff = 0
        msgT = 0
        score = 0
        passes = 0
        nitro = 50
        isNew = false
        cars = []
        for (let i = 0; i < NCARS; i++) {
            const c = new Car()
            c.z = 40 + i * (NSEG / NCARS)
            c.x = [-0.6, 0, 0.6][randint(0, 2)]
            c.tx = c.x
            c.speed = 11 + Math.random() * 10 + track * 1.5
            c.col = randint(0, 3)
            c.laneT = 2 + Math.random() * 4
            cars.push(c)
        }
        best = trackBest(track)
    }

    function trackBest(t: number): number {
        const k = "nr_b" + t
        return settings.exists(k) ? settings.readNumber(k) : 0
    }

    function toSelect() {
        state = -1
        OS.palette(PALS[track])
        buildTrackArt()
    }

    function segAt(z: number): number {
        let s = Math.floor(z) % NSEG
        if (s < 0) s += NSEG
        return s
    }

    let sizeLut: Buffer = null
    function sizeIndex(w: number): number {
        const i = Math.ceil(w)
        return i < 0 ? 0 : (i > 40 ? 9 : sizeLut[i])
    }

    // ---------- update ----------
    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (state == -1) { bgOff += dt * 20; return }

        const TOP = C_TOP[carSel]
        if (state == 2) {
            speed = Math.max(0, speed - 30 * dt)
        } else if (state == 0) {
            stateT -= dt
            const before = Math.ceil(stateT + dt)
            if (Math.ceil(stateT) != before && stateT > 0) OS.blip(440, 120)
            if (stateT <= 0) { state = 1; msg = "GO!"; msgT = 0.8; OS.blip(880, 250) }
        }

        let steer = 0
        if (controller.left.isPressed()) steer -= 1
        if (controller.right.isPressed()) steer += 1
        const gas = state == 1 && controller.A.isPressed()
        const brake = state == 1 && (controller.B.isPressed() || controller.down.isPressed())
        boosting = state == 1 && controller.up.isPressed() && nitro > 0 && crashT <= 0
        if (boosting) nitro = Math.max(0, nitro - 35 * dt)
        else if (state == 1) nitro = Math.min(100, nitro + 2 * dt)

        const offroad = Math.abs(playerX) > 1.05
        let top = offroad ? TOP * 0.35 : TOP
        if (boosting) top *= 1.4
        if (crashT > 0) crashT -= dt
        const acc = C_ACC[carSel] * (boosting ? 1.8 : 1)
        if ((gas || boosting) && crashT <= 0) speed += (speed < top ? acc : -20) * dt
        else if (brake) speed -= 36 * dt
        else speed -= 6 * dt
        if (speed > top) speed -= 30 * dt
        if (speed < 0) speed = 0

        const sNorm = speed / TOP
        if (state != 0) playerX += steer * dt * C_GRIP[carSel] * (0.25 + 0.75 * Math.min(1, sNorm)) * (speed > 0.5 ? 1 : 0)
        const curHere = CURV[segAt(pos + 1)]
        playerX -= curHere * speed * speed * 0.012 * dt
        if (playerX < -2.2) playerX = -2.2
        if (playerX > 2.2) playerX = 2.2
        steerVis += (steer - steerVis) * Math.min(1, dt * 10)

        pos += speed * dt
        if (pos >= NSEG) pos -= NSEG
        dist += speed * dt
        bgOff += curHere * speed * dt * 30
        if (offroad && speed > 4) shakeT = 0.05

        if (state == 1) {
            timeLeft -= dt
            if (dist >= nextCheck) {
                checks++
                const bonus = Math.max(14, 26 - checks)
                timeLeft += bonus
                nextCheck += CHECK_LEN
                nitro = Math.min(100, nitro + 20)
                msg = "CHECKPOINT +" + bonus
                msgT = 1.5
                music.baDing.play()
                if (checks == 5 && track + 1 < 4 && unlocked < track + 2) {
                    unlocked = track + 2
                    msg = TNAME[track + 1] + " UNLOCKED!"
                    msgT = 2.5
                    OS.saveLabel = unlocked + " TRACKS"
                    OS.save(true)
                }
            }
            if (timeLeft <= 0) {
                timeLeft = 0
                state = 2
                score = Math.floor(dist * 10) + passes * 50
                isNew = score > trackBest(track)
                if (isNew) settings.writeNumber("nr_b" + track, score)
                OS.submitScore(1, score)
                best = trackBest(track)
                music.powerDown.play()
            }
        }
        if (state != 2) score = Math.floor(dist * 10) + passes * 50
        if (msgT > 0) msgT -= dt
        if (shakeT > 0) shakeT -= dt

        // traffic
        for (const c of cars) {
            c.z += c.speed * dt
            if (c.z >= NSEG) c.z -= NSEG
            c.laneT -= dt
            if (c.laneT <= 0) {
                c.laneT = 2 + Math.random() * 4
                c.tx = [-0.6, 0, 0.6][randint(0, 2)]
            }
            c.x += (c.tx - c.x) * Math.min(1, dt * 1.5)
            let dz = c.z - pos
            if (dz < -NSEG / 2) dz += NSEG
            if (dz > NSEG / 2) dz -= NSEG
            if (dz > 0 && dz < 1.0 && Math.abs(c.x - playerX) < 0.42 && crashT <= 0) {
                crashT = 0.7
                shakeT = 0.35
                speed = Math.min(speed, c.speed * C_TOUGH[carSel] + speed * (C_TOUGH[carSel] - 0.4))
                c.z = pos + 1.2
                OS.blip(110, 200)
            }
            // close pass bonus: nitro + points
            if (dz > 2) c.passed = false
            if (!c.passed && dz < 0 && dz > -1.5 && state == 1) {
                c.passed = true
                passes++
                if (Math.abs(c.x - playerX) < 0.75 && crashT <= 0) { nitro = Math.min(100, nitro + 12); msg = "CLOSE PASS!"; msgT = 0.6 }
            }
        }

        engineT -= dt
        if (engineT <= 0 && state == 1) {
            engineT = 0.22
            OS.blip(70 + Math.floor(speed * (boosting ? 9 : 7)), 60)
        }
    }

    // ---------- render ----------
    function addItem(dz: number, x: number, kind: number, ref: number) {
        if (lN >= LMAX) return
        lDz[lN] = dz
        lX[lN] = x
        lKind[lN] = kind
        lRef[lN] = ref
        lN++
    }

    function drawSky(t: Image) {
        t.fillRect(0, 0, W, 22, 7)
        t.fillRect(0, 22, W, HOR - 22, 6)
        const sunX = 120 - (Math.floor(bgOff * 0.3) % 200 + 200) % 200
        if (track == 2) { if (sunX > -10) { t.fillCircle(sunX, 14, 6, 1); t.fillCircle(sunX + 3, 12, 5, 7) } }
        else if (sunX > -10) t.fillCircle(sunX, 18, 7, track == 3 ? 1 : 4)
        const off = Math.floor(bgOff)
        for (let x = 0; x < W; x += 4) {
            const h = MT[(x + off) & 255]
            t.fillRect(x, HOR - h, 4, h + 1, 12)
            if (track == 3 && h > 16) t.fillRect(x, HOR - h, 4, 2, 1)          // snow caps
            if (track == 2 && ((x + off) & 7) == 0) t.setPixel(x + 1, HOR - h + 3, 4)   // lit windows
            const h2 = MT[(x * 2 + off * 2 + 97) & 255] >> 1
            t.fillRect(x, HOR - h2, 4, h2 + 1, 13)
            if (track == 2 && ((x + off * 2) % 12) == 0) t.setPixel(x + 2, HOR - h2 + 2, 14)
        }
    }

    function render(t: Image) {
        if (state == -1) { renderSelect(t); return }
        const sk = shakeT > 0 ? randint(-1, 1) : 0
        drawSky(t)

        let wx = 0
        let wdx = 0
        let prevZ = 0
        for (let y = H - 1; y > HOR; y--) {
            const z = ZT[y]
            const zz = pos + z
            const si = segAt(zz)
            const dz = z - prevZ
            prevZ = z
            wdx += CURV[si] * dz
            wx += wdx * dz
            const p = PX[y]
            const cx = 80 + (wx - playerX) * p + sk
            CX[y] = cx
            const stripe = (Math.floor(zz * 0.5) & 1) == 0
            const rum = p * 0.14 + 1
            const l = Math.floor(cx - p)
            const rw = Math.floor(p * 2)
            t.fillRect(0, y, W, 1, stripe ? 8 : 9)
            t.fillRect(Math.floor(l - rum), y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l + rw, y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l, y, rw, 1, stripe ? 10 : 11)
            if (!stripe) {
                const lw = Math.max(1, Math.floor(p * 0.03))
                t.fillRect(Math.floor(cx - p / 3), y, lw, 1, track == 2 ? 14 : 1)
                t.fillRect(Math.floor(cx + p / 3), y, lw, 1, track == 2 ? 14 : 1)
            }
        }

        lN = 0
        const step = 6
        for (let s = Math.ceil(pos / step) * step; s < pos + DRAW; s += step) {
            const dz = s - pos
            if (dz < 1) continue
            const si = segAt(s)
            const side = (Math.idiv(si, step) & 1) == 0 ? -1 : 1
            const isSign = Math.abs(CURV[si]) > 0.03 && (Math.idiv(si, step) % 3 == 0)
            addItem(dz, side * (isSign ? 1.45 : 1.8 + (si % 5) * 0.12), isSign ? 2 : 1, 0)
            if (si % 4 == 0) addItem(dz, -side * 2.4, 1, 0)
        }
        for (let i = 0; i < cars.length; i++) {
            let dz = cars[i].z - pos
            if (dz < 0) dz += NSEG
            if (dz > 0.6 && dz < DRAW) addItem(dz, cars[i].x, 0, i)
        }
        for (let i = 1; i < lN; i++) {
            const d = lDz[i], x = lX[i], k = lKind[i], r = lRef[i]
            let j = i - 1
            while (j >= 0 && lDz[j] < d) {
                lDz[j + 1] = lDz[j]; lX[j + 1] = lX[j]; lKind[j + 1] = lKind[j]; lRef[j + 1] = lRef[j]
                j--
            }
            lDz[j + 1] = d; lX[j + 1] = x; lKind[j + 1] = k; lRef[j + 1] = r
        }
        const blink = Math.floor(control.millis() / 150) % 2 == 0
        for (let i = 0; i < lN; i++) {
            let y = Math.floor(HOR + DEPTH / lDz[i])
            if (y >= H) y = H - 1
            if (y <= HOR) continue
            const p = PX[y]
            const sx = CX[y] + lX[i] * p
            let im: Image
            if (lKind[i] == 0) im = carImgs[cars[lRef[i]].col][sizeIndex(0.42 * p)]
            else if (lKind[i] == 1) im = sceneImgs[sizeIndex(0.55 * p)]
            else im = signImgs[sizeIndex(0.4 * p)]
            if (sx + im.width < 0 || sx - im.width > W) continue
            const x0 = Math.floor(sx - (im.width >> 1))
            const y0 = y - im.height + 1
            t.drawTransparentImage(im, x0, y0)
            if (lKind[i] == 0) {
                // tail lights stay visible at any distance; a chevron warns when a car is close in your lane
                const hw = im.width >> 1
                const ly = y0 + (im.height >> 1)
                t.setPixel(x0 + 1, ly, 2); t.setPixel(x0 + im.width - 2, ly, 2)
                if (lDz[i] > 30) { t.setPixel(x0 + 1, ly - 1, 5); t.setPixel(x0 + im.width - 2, ly - 1, 5) }
                if (lDz[i] < 28 && Math.abs(cars[lRef[i]].x - playerX) < 0.55 && blink) {
                    const cxp = x0 + hw
                    const cy = y0 - 4
                    t.drawLine(cxp - 3, cy - 2, cxp, cy + 1, 4)
                    t.drawLine(cxp + 3, cy - 2, cxp, cy + 1, 4)
                }
            }
        }

        // player car
        const vis = steerVis < -0.35 ? 0 : (steerVis > 0.35 ? 2 : 1)
        const bounce = (shakeT > 0 || (Math.abs(playerX) > 1.05 && speed > 3)) ? randint(0, 1) : 0
        t.drawTransparentImage(playerImgs[vis], 64 + sk, 99 - bounce)
        if (boosting) {
            const f = randint(0, 2)
            t.fillRect(68 + sk, 115 - bounce, 4, 2 + f, 5); t.fillRect(88 + sk, 115 - bounce, 4, 2 + f, 5)
            t.fillRect(69 + sk, 115 - bounce, 2, 1, 4); t.fillRect(89 + sk, 115 - bounce, 2, 1, 4)
        }
        if (crashT > 0 && Math.floor(crashT * 20) % 2 == 0) {
            t.fillCircle(72, 102, 3, 5)
            t.fillCircle(88, 101, 2, 4)
        }

        // HUD
        const tl = Math.ceil(timeLeft)
        t.fillRect(62, 1, 36, 13, 15)
        t.drawRect(62, 1, 36, 13, tl <= 10 && state == 1 ? 2 : 4)
        const ts = "" + tl
        t.print(ts, 80 - ts.length * 3, 4, tl <= 10 ? 2 : 4, image.font8)
        OS.shadow(t, "SCORE", 3, 2, 1, 15, image.font5)
        OS.shadow(t, "" + score, 3, 9, 4, 15, image.font5)
        OS.shadow(t, "BEST", 124, 2, 1, 15, image.font5)
        OS.shadow(t, "" + best, 124, 9, 4, 15, image.font5)
        // lane radar: cars within 60 segments, you at the bottom
        t.fillRect(149, 20, 10, 42, 15)
        t.drawRect(149, 20, 10, 42, 11)
        for (const c of cars) {
            let dz = c.z - pos
            if (dz < 0) dz += NSEG
            if (dz > 60) continue
            const ry = 58 - Math.floor(dz * 0.62)
            const rx = 153 + Math.round((c.x - playerX) * 3)
            if (rx >= 150 && rx <= 157) t.fillRect(rx, ry, 2, 2, dz < 20 ? 2 : 4)
        }
        t.fillRect(153, 58, 2, 3, 1)
        // speed + nitro
        const kmh = Math.floor(speed * 9)
        OS.bar(t, 2, 110, 44, 8, speed / (C_TOP[carSel] * 1.4), speed > C_TOP[carSel] ? 5 : 4, 11, 15)
        OS.shadow(t, kmh + "KM/H", 112, 102, 1, 15, image.font5)
        OS.shadow(t, "NOS", 112, 112, boosting ? 5 : 6, 15, image.font5)
        OS.bar(t, 131, 111, 27, 7, nitro / 100, boosting ? 5 : 7, 11, 15)

        if (state == 0) {
            const n = "" + Math.ceil(stateT)
            t.fillRect(66, 30, 28, 20, 15)
            t.drawRect(66, 30, 28, 20, 4)
            t.print(n, 77, 36, 4, image.font8)
            OS.center(t, TNAME[track], 22, 1, image.font5)
        }
        if (msgT > 0 && state != 2) OS.center(t, msg, 22, Math.floor(msgT * 8) % 2 == 0 ? 4 : 1, image.font5)
        if (state == 2) OS.endCard(t, "TIME UP", score, best, isNew, 15, 1, 4)
    }

    function renderSelect(t: Image) {
        drawSky(t)
        t.fillRect(0, HOR, W, H - HOR, 9)
        for (let y = HOR + 2; y < H; y += 4) t.fillRect(0, y, W, 2, 8)
        t.fillRect(0, 0, W, 13, 15)
        OS.center(t, "CHOOSE TRACK AND CAR", 4, 4, image.font5)
        // track row
        const locked = track >= unlocked
        t.fillRect(8, 17, 144, 14, selRow == 0 ? 15 : 11)
        t.drawRect(8, 17, 144, 14, selRow == 0 ? 4 : 12)
        t.print("<", 11, 21, 1, image.font5); t.print(">", 145, 21, 1, image.font5)
        OS.center(t, (track + 1) + ". " + TNAME[track], 21, locked ? 12 : 1, image.font5)
        // car row
        t.fillRect(8, 34, 144, 14, selRow == 1 ? 15 : 11)
        t.drawRect(8, 34, 144, 14, selRow == 1 ? 4 : 12)
        t.print("<", 11, 38, 1, image.font5); t.print(">", 145, 38, 1, image.font5)
        OS.center(t, CNAME[carSel], 38, 1, image.font5)
        t.drawTransparentImage(bigCar, 8, 54)
        // stats
        const sx = 82
        t.fillRect(sx - 4, 52, 78, 40, 15)
        t.print("SPEED", sx, 55, 1, image.font5); OS.bar(t, sx + 36, 55, 34, 5, (C_TOP[carSel] - 26) / 12, 2, 11, 12)
        t.print("ACCEL", sx, 64, 1, image.font5); OS.bar(t, sx + 36, 64, 34, 5, (C_ACC[carSel] - 10) / 10, 4, 11, 12)
        t.print("GRIP", sx, 73, 1, image.font5); OS.bar(t, sx + 36, 73, 34, 5, (C_GRIP[carSel] - 1.4) / 1.4, 7, 11, 12)
        t.print("ARMOR", sx, 82, 1, image.font5); OS.bar(t, sx + 36, 82, 34, 5, C_TOUGH[carSel], 5, 11, 12)
        t.fillRect(0, 96, W, 24, 15)
        if (locked) OS.center(t, "LOCKED: GET 5 CHECKS ON T" + track, 100, 2, image.font5)
        else OS.center(t, "TRACK BEST " + trackBest(track), 100, 4, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) OS.center(t, locked ? "PICK AN OPEN TRACK" : "A: RACE!", 110, locked ? 12 : 1, image.font5)
    }

    function selMove(dx: number, dy: number) {
        if (state != -1) return
        if (dy != 0) { selRow = 1 - selRow; OS.blip(660, 20); return }
        if (selRow == 0) track = (track + dx + 4) % 4
        else carSel = (carSel + dx + 4) % 4
        OS.blip(880, 20)
        OS.palette(PALS[track])
        buildTrackArt()
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildStatic()
        const st = OS.loadState()
        if (st && st.length >= 3) { unlocked = st[0]; track = st[1]; carSel = st[2] }
        OS.onSave(function () {
            OS.saveLabel = unlocked + " TRACKS"
            return [unlocked, track, carSel]
        })
        toSelect()
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { selMove(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { selMove(1, 0) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { selMove(0, -1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { selMove(0, 1) })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == -1) { if (track < unlocked) { music.powerUp.play(); race() } else OS.blip(200, 80) }
            else if (state == 2 && speed < 1) race()
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == 2 && speed < 1) toSelect()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (default palette)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fillRect(0, 0, 24, 9, 9)
        m.fillRect(0, 9, 24, 15, 7)
        for (let y = 9; y < 24; y++) {
            const hw = 2 + (y - 9)
            m.fillRect(12 - hw, y, hw * 2, 1, 15)
            if (y % 4 < 2) m.setPixel(12, y, 1)
        }
        m.fillRect(6, 16, 12, 5, 2); m.fillRect(8, 13, 8, 3, 2); m.fillRect(9, 14, 6, 1, 8)
        m.fillRect(6, 21, 3, 2, 15); m.fillRect(15, 21, 3, 2, 15)
        m.setPixel(7, 18, 5); m.setPixel(16, 18, 5)
        m.fillRect(9, 22, 2, 2, 4); m.fillRect(13, 22, 2, 2, 4)
        return m
    }

    OS.register(1, "NITRO RUN", "4 tracks, 4 cars racer", "RACING", start, icon,
        "LEFT/RT=STEER;A=GAS;B / DOWN=BRAKE;UP=NITRO BOOST;PASS BY=NITRO REFILL;CHECKS=+TIME, +NITRO;CHEVRON=CAR AHEAD!;RADAR=CARS IN LANES;5 CHECKS=UNLOCK TRACK;SELECT=UP/DN + L/R")
}
