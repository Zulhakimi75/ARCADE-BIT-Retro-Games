
// ============================================================
//  GAME 2: NITRO RUN - pseudo-3D arcade racer
//   Left/Right steer, A or Up accelerate, B or Down brake
//   Reach checkpoints before the timer runs out. Avoid traffic,
//   stay on the tarmac, carry speed through the corners.
//
//  Tech: scanline road renderer (one fillRect batch per row, curvature
//  integrated per row), lookup tables for depth and scale, sprites are
//  pre-scaled once at load so drawing is a single blit each.
// ============================================================
namespace Racer {
    const PAL = hex`000000ffffffe02020801010ffe040ff9020a0d8ff5090e050b030307a206a6a724a4a526a5088202850d8c080101018`
    // 0 - | 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 sky light | 7 sky
    // 8 grass light | 9 grass dark | 10 road | 11 road dark | 12 mountain | 13 night blue | 14 sand | 15 black

    const W = 160
    const H = 120
    const HOR = 52              // horizon row
    const NSEG = 640            // track length in segments (one lap)
    const DEPTH = 60            // depth (segments) represented by the row just under the horizon
    const DRAW = 55             // sprite draw distance (segments)
    const ROAD_PX = 76          // road half-width in pixels at the bottom row
    const MAX_SPEED = 32        // segments / second
    const CHECK_LEN = 220       // segments between checkpoints
    const NCARS = 9
    const SIZES = hex`03000500070009000c000f00130018001d002200`

    const ZT: number[] = []     // depth per screen row
    const PX: number[] = []     // pixels per world unit per row
    const CX: number[] = []     // road centre per row (filled while drawing)
    let CURV: number[] = []
    let MT: number[] = []       // mountain heights (256, wraps)

    class Car {
        z: number
        x: number
        speed: number
        col: number
        laneT: number
        tx: number
        constructor() {
            this.z = 0
            this.x = 0
            this.speed = 0
            this.col = 0
            this.laneT = 0
            this.tx = 0
        }
    }

    let carImgs: Image[][] = []     // [colour][size]
    let treeImgs: Image[] = []
    let signImgs: Image[] = []
    let playerImgs: Image[] = []    // left, centre, right
    let cars: Car[] = []

    // sprite draw list (preallocated)
    const LMAX = 40
    const lDz: number[] = []
    const lX: number[] = []
    const lKind: number[] = []      // 0 car, 1 tree, 2 sign
    const lRef: number[] = []
    let lN = 0

    // state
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
    let state = 0               // 0 countdown, 1 racing, 2 over
    let stateT = 0
    let bgOff = 0
    let msgT = 0
    let msg = ""
    let score = 0
    let best = 0
    let isNew = false
    let engineT = 0
    let last = 0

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

    function makeCar(body: number, dark: number, tilt: number): Image {
        const m = image.create(32, 18)
        m.fillRect(8 + tilt, 0, 16, 7, dark)                 // roof
        m.fillRect(10 + tilt, 1, 12, 4, 13)                  // rear window
        m.fillRect(11 + tilt, 1, 3, 1, 6)                    // glint
        m.fillRect(2, 6, 28, 8, body)                        // body
        m.fillRect(2, 6, 28, 1, 1)
        m.fillRect(2, 12, 28, 2, dark)
        m.fillRect(3, 8, 6, 2, 3); m.fillRect(4, 8, 4, 1, 5)        // tail lights
        m.fillRect(23, 8, 6, 2, 3); m.fillRect(24, 8, 4, 1, 5)
        m.fillRect(13, 9, 6, 3, 1); m.fillRect(14, 10, 4, 1, 15)    // plate
        m.fillRect(1, 13, 30, 2, 15)                                // bumper
        m.fillRect(1, 14, 7, 4, 15); m.fillRect(24, 14, 7, 4, 15)   // tyres
        m.fillRect(2, 15, 5, 1, 11); m.fillRect(25, 15, 5, 1, 11)
        return m
    }

    function makeTree(): Image {
        const m = image.create(16, 28)
        m.fillRect(7, 18, 3, 10, 3)
        m.fillCircle(8, 9, 7, 9)
        m.fillCircle(8, 14, 6, 9)
        m.fillCircle(6, 7, 3, 8)
        m.fillCircle(10, 12, 2, 8)
        m.fillCircle(5, 14, 2, 8)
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

    function buildAssets() {
        for (let y = 0; y < H; y++) {
            if (y <= HOR) { ZT.push(0); PX.push(0); CX.push(80); continue }
            const z = DEPTH / (y - HOR)
            ZT.push(z)
            PX.push(0)
            CX.push(80)
        }
        const zb = ZT[H - 1]
        for (let y = HOR + 1; y < H; y++) PX[y] = ROAD_PX * zb / ZT[y]

        MT = []
        for (let i = 0; i < 256; i++) {
            const a = i * 6.2832 / 256
            MT.push(Math.floor(12 + 6 * Math.sin(a * 3) + 4 * Math.sin(a * 7 + 1) + 2 * Math.sin(a * 17 + 2)))
        }

        const bodies = [7, 4, 1, 8]
        const darks = [13, 5, 10, 9]
        carImgs = []
        for (let c = 0; c < bodies.length; c++) {
            const base = makeCar(bodies[c], darks[c], 0)
            const row: Image[] = []
            for (let s = 0; s < 10; s++) row.push(scaleImg(base, OS.rd(SIZES, s)))
            carImgs.push(row)
        }
        const tree = makeTree()
        const sign = makeSign()
        treeImgs = []
        signImgs = []
        for (let s = 0; s < 10; s++) {
            treeImgs.push(scaleImg(tree, OS.rd(SIZES, s)))
            signImgs.push(scaleImg(sign, OS.rd(SIZES, s)))
        }
        playerImgs = [makeCar(2, 3, -1), makeCar(2, 3, 0), makeCar(2, 3, 1)]
        for (let i = 0; i < LMAX; i++) { lDz.push(0); lX.push(0); lKind.push(0); lRef.push(0) }
    }

    function buildTrack() {
        CURV = []
        let i = 0
        while (i < NSEG) {
            const len = randint(24, 64)
            const k = randint(0, 9)
            let c = 0
            const dir = Math.random() < 0.5 ? -1 : 1
            if (k < 3) c = 0
            else if (k < 7) c = dir * (0.015 + Math.random() * 0.02)
            else c = dir * (0.04 + Math.random() * 0.015)
            for (let j = 0; j < len && i < NSEG; j++) {
                const e = Math.min(1, Math.min(j, len - j) / 10)     // ease in / out
                CURV.push(c * e)
                i++
            }
        }
        for (let j = 0; j < 40; j++) CURV[j] = 0          // straight start/finish
    }

    function reset() {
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
        isNew = false
        cars = []
        for (let i = 0; i < NCARS; i++) {
            const c = new Car()
            c.z = 30 + i * (NSEG / NCARS)
            c.x = [-0.6, 0, 0.6][randint(0, 2)]
            c.tx = c.x
            c.speed = 11 + Math.random() * 10
            c.col = randint(0, 3)
            c.laneT = 2 + Math.random() * 4
            cars.push(c)
        }
        best = OS.hiScore(1)
    }

    function segAt(z: number): number {
        let s = Math.floor(z) % NSEG
        if (s < 0) s += NSEG
        return s
    }

    function sizeIndex(w: number): number {
        for (let s = 0; s < 10; s++) if (OS.rd(SIZES, s) >= w) return s
        return 10 - 1
    }

    // ---------- update ----------
    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now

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
        const gas = state == 1 && (controller.A.isPressed() || controller.up.isPressed())
        const brake = state == 1 && (controller.B.isPressed() || controller.down.isPressed())

        const offroad = Math.abs(playerX) > 1.05
        const top = offroad ? MAX_SPEED * 0.35 : MAX_SPEED
        if (crashT > 0) crashT -= dt
        if (gas && crashT <= 0) speed += (speed < top ? 16 : -20) * dt
        else if (brake) speed -= 36 * dt
        else speed -= 6 * dt
        if (speed > top) speed -= 30 * dt
        if (speed < 0) speed = 0

        // steering grips better at low speed; corners push you outwards
        const sNorm = speed / MAX_SPEED
        if (state != 0) playerX += steer * dt * 2.1 * (0.25 + 0.75 * sNorm) * (speed > 0.5 ? 1 : 0)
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

        // checkpoints & timer
        if (state == 1) {
            timeLeft -= dt
            if (dist >= nextCheck) {
                checks++
                const bonus = Math.max(14, 26 - checks)
                timeLeft += bonus
                nextCheck += CHECK_LEN
                msg = "CHECKPOINT +" + bonus
                msgT = 1.5
                music.baDing.play()
            }
            if (timeLeft <= 0) {
                timeLeft = 0
                state = 2
                score = Math.floor(dist * 10)
                isNew = OS.submitScore(1, score)
                best = OS.hiScore(1)
                music.powerDown.play()
            }
        }
        score = state == 2 ? score : Math.floor(dist * 10)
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
                speed = Math.min(speed, c.speed * 0.5)
                c.z = pos + 1.2
                OS.blip(110, 200)
            }
        }

        // engine note
        engineT -= dt
        if (engineT <= 0 && state == 1) {
            engineT = 0.22
            OS.blip(70 + Math.floor(speed * 7), 60)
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

    function render(t: Image) {
        const sk = shakeT > 0 ? randint(-1, 1) : 0
        // sky + parallax mountains
        t.fillRect(0, 0, W, 22, 7)
        t.fillRect(0, 22, W, HOR - 22, 6)
        const sunX = 120 - (Math.floor(bgOff * 0.3) % 200 + 200) % 200
        if (sunX > -10) t.fillCircle(sunX, 18, 7, 4)
        const off = Math.floor(bgOff)
        for (let x = 0; x < W; x += 4) {
            const h = MT[(x + off) & 255]
            t.fillRect(x, HOR - h, 4, h + 1, 12)
            const h2 = MT[(x * 2 + off * 2 + 97) & 255] >> 1
            t.fillRect(x, HOR - h2, 4, h2 + 1, 13)
        }

        // road, bottom to top, integrating curvature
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
                t.fillRect(Math.floor(cx - p / 3), y, lw, 1, 1)
                t.fillRect(Math.floor(cx + p / 3), y, lw, 1, 1)
            }
        }

        // collect roadside scenery + traffic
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
        // far to near
        for (let i = 1; i < lN; i++) {
            const d = lDz[i], x = lX[i], k = lKind[i], r = lRef[i]
            let j = i - 1
            while (j >= 0 && lDz[j] < d) {
                lDz[j + 1] = lDz[j]; lX[j + 1] = lX[j]; lKind[j + 1] = lKind[j]; lRef[j + 1] = lRef[j]
                j--
            }
            lDz[j + 1] = d; lX[j + 1] = x; lKind[j + 1] = k; lRef[j + 1] = r
        }
        for (let i = 0; i < lN; i++) {
            let y = Math.floor(HOR + DEPTH / lDz[i])
            if (y >= H) y = H - 1
            if (y <= HOR) continue
            const p = PX[y]
            const sx = CX[y] + lX[i] * p
            let im: Image
            if (lKind[i] == 0) im = carImgs[cars[lRef[i]].col][sizeIndex(0.42 * p)]
            else if (lKind[i] == 1) im = treeImgs[sizeIndex(0.55 * p)]
            else im = signImgs[sizeIndex(0.4 * p)]
            if (sx + im.width < 0 || sx - im.width > W) continue
            t.drawTransparentImage(im, Math.floor(sx - (im.width >> 1)), y - im.height + 1)
        }

        // player car
        const vis = steerVis < -0.35 ? 0 : (steerVis > 0.35 ? 2 : 1)
        const bounce = (shakeT > 0 || (Math.abs(playerX) > 1.05 && speed > 3)) ? randint(0, 1) : 0
        t.drawTransparentImage(playerImgs[vis], 64 + sk, 99 - bounce)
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
        t.print("SCORE", 3, 2, 1, image.font5)
        t.print("" + score, 3, 9, 4, image.font5)
        t.print("BEST", 133, 2, 1, image.font5)
        t.print("" + Math.max(best, state == 2 ? best : 0), 133, 9, 4, image.font5)
        const kmh = Math.floor(speed * 9)
        t.fillRect(2, 110, 44, 8, 15)
        t.fillRect(3, 111, Math.floor(42 * speed / MAX_SPEED), 6, speed > MAX_SPEED * 0.9 ? 2 : 5)
        t.print(kmh + "KM/H", 108, 111, 1, image.font5)

        if (state == 0) {
            const n = "" + Math.ceil(stateT)
            t.fillRect(70, 34, 20, 16, 15)
            t.print(n, 77, 38, 4, image.font8)
        }
        if (msgT > 0 && state != 2) OS.center(t, msg, 22, Math.floor(msgT * 8) % 2 == 0 ? 4 : 1, image.font5)
        if (state == 2) OS.endCard(t, "TIME UP", score, best, isNew, 15, 1, 4)
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(15)
        buildAssets()
        reset()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == 2 && speed < 1) reset()
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == 2 && speed < 1) OS.toMenu()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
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
        return m
    }

    OS.register(1, "NITRO RUN", "Pseudo-3D racer", "RACING", start, icon)
}
