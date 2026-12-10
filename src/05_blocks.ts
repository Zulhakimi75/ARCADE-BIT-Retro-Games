
// ============================================================
//  GAME 5: BLOCK DROP - falling-block puzzle
//   Left/Right move (auto-repeat), Down soft drop, Up hard drop
//   A rotate, B hold piece
//
//  Modern rules: 7-bag randomiser, ghost piece, hold, 3-piece preview,
//  wall kicks, 0.5 s lock delay with move-reset (max 15), DAS/ARR,
//  guideline gravity curve and scoring (100/300/500/800 x level),
//  T-SPIN bonus (3-corner rule), BACK-TO-BACK x1.5 for repeat quads/T-spins.
//  The frame colour changes with the level; saves keep the whole board.
//  MODES: MARATHON (classic), TURBO (starts fast, speeds up every 5 lines,
//  double points), SPRINT 40 (clear 40 lines against the clock), ULTRA
//  (best score in 2 minutes).
//  THEMES (menu option): CLASSIC, NEON, POCKET (4-green handheld), CANDY, SUNSET.
//  SCENES: an animated background in the well changes every level:
//  starfield, rainstorm, bubbles, aurora, snowfall, digital rain.
//
//  Tech: static frame is pre-rendered once and blitted; each cell is a
//  pre-made bevelled 5x5 image, so a full board is ~200 tiny blits.
// ============================================================
namespace Blocks {
    const BW = 10
    const BH = 20
    const CS = 5
    const WX = 55
    const WY = 10
    const SHAPES = [
        ["....", "####", "....", "...."],     // I
        ["##", "##"],                         // O
        [".#.", "###", "..."],                // T
        [".##", "##.", "..."],                // S
        ["##.", ".##", "..."],                // Z
        ["#..", "###", "..."],                // J
        ["..#", "###", "..."]                 // L
    ]
    const COLORS = hex`090005000a000700020008000400`
    const DARKC = hex`080004000c0006000e000c000e00`
    const THEME = hex`0b000800070002000a0006000400`
    const KICKS = hex`00000000ffff0000010000000000fffffeff000002000000ffffffff0100ffff`
    const DAS = 0.16
    const ARR = 0.045
    const LOCK = 0.5
    const MODES = ["MARATHON", "TURBO", "SPRINT 40", "ULTRA 2:00"]
    const MDESC = ["CLASSIC: LEVEL UP EVERY 10", "FAST START, X2 POINTS", "CLEAR 40 LINES, FASTEST", "BEST SCORE IN 2 MINUTES"]
    const THEMES = ["CLASSIC", "NEON", "POCKET", "CANDY", "SUNSET"]
    // animated scene behind the well: a new one every level
    const SCENES = ["STARFIELD", "RAINSTORM", "BUBBLES", "AURORA", "SNOWFALL", "DIGITAL"]
    const PALS = [
        hex`000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad10a6dd8e2ec4a4839f5c406ce5cdc491463d000000`,
        hex`000000ffffffff2a6dff7ad9ff9a1ff5f52300b3a42bff883d5afe05f7ffc04bff6b5cc92e2366d0c8ffa8326e0b0820`,
        hex`0000000f380f0f380f3062303062305a8a1f3062303062300f380f3062300f380f3062308bac0f3062300f380f9bbc0f`,
        hex`000000fff6fbff8fabffc2e2ffc48ffff3a07fc8b8a6f5b08fa8ff93e6ffd7a6ffb48fc45c3d6ef2dcefb0607a2a1838`,
        hex`000000fff1d6e8384fff8a7aff7b1cffcf3fb5523bc9e04a7a2850ff9f5ab8336aa8604d4a1c2cf5c8a07a2a1a1a0a10`
    ]

    // ROTX/ROTY[p*4 + r][k]
    let ROTX: number[][] = []
    let ROTY: number[][] = []
    let cellImg: Image[] = []
    let miniImg: Image[] = []
    let bg: Image = null
    let board: Buffer = null

    let bag: number[] = []
    let queue: number[] = []
    let cur = 0
    let rot = 0
    let cx = 0
    let cy = 0
    let hold = -1
    let holdUsed = false
    let gravT = 0
    let lockT = 0
    let lockMoves = 0
    let dasDir = 0
    let dasT = 0
    let score = 0
    let lines = 0
    let level = 1
    let best = 0
    let isNew = false
    let over = false
    let clearRows: number[] = []
    let clearT = 0
    let msg = ""
    let msgT = 0
    let combo = -1
    let last = 0
    let lastRot = false
    let b2b = false
    let bgLevel = -1
    let pX: number[] = []
    let pY: number[] = []
    let pV: number[] = []
    let pC: number[] = []
    let pL: number[] = []
    let mode = 0
    let picking = true          // mode select screen
    let pickSel = 0
    let clock = 0               // SPRINT: time used; ULTRA: time left (s)
    let won = false             // SPRINT finished / ULTRA time up
    let theme = 0
    let modeBest = 0
    let frameMode = -1

    function buildAssets() {
        for (let p = 0; p < 7; p++) {
            const sh = SHAPES[p]
            const n = sh.length
            let xs: number[] = []
            let ys: number[] = []
            for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (sh[y].charAt(x) == "#") { xs.push(x); ys.push(y) }
            for (let r = 0; r < 4; r++) {
                ROTX.push(xs.slice(0))
                ROTY.push(ys.slice(0))
                const nx: number[] = []
                const ny: number[] = []
                for (let k = 0; k < 4; k++) { nx.push(n - 1 - ys[k]); ny.push(xs[k]) }   // rotate clockwise
                xs = nx
                ys = ny
            }
        }
        for (let p = 0; p < 7; p++) {
            const c = OS.rd(COLORS, p)
            const dk = OS.rd(DARKC, p)
            const im = image.create(CS, CS)
            im.fill(c)
            im.drawLine(0, 0, CS - 2, 0, 1)
            im.drawLine(0, 0, 0, CS - 2, 1)
            im.drawLine(1, CS - 1, CS - 1, CS - 1, dk)
            im.drawLine(CS - 1, 1, CS - 1, CS - 1, dk)
            im.setPixel(CS - 1, 0, c)
            im.setPixel(2, 2, dk)
            cellImg.push(im)
            const mi = image.create(4, 4)
            mi.fill(c)
            mi.setPixel(0, 0, 1)
            mi.setPixel(3, 3, 12)
            miniImg.push(mi)
        }
        board = Buffer.create(BW * BH)
        bg = image.create(160, 120)
        for (let i = 0; i < 40; i++) { pX.push(0); pY.push(0); pV.push(0); pC.push(0); pL.push(0) }
    }

    // static frame, redrawn only when the level (and so the theme colour) changes
    function buildFrame() {
        bgLevel = level
        frameMode = mode
        const th = OS.rd(THEME, (level - 1) % 7)
        bg.fill(15)
        for (let y = 0; y < 120; y += 4) for (let x = (y >> 2) % 2 * 2; x < 160; x += 4) bg.setPixel(x, y, (x + y) % 12 == 0 ? th : 12)
        bg.fillRect(WX - 4, WY - 4, BW * CS + 8, BH * CS + 8, th)
        bg.fillRect(WX - 3, WY - 3, BW * CS + 6, BH * CS + 6, 11)
        bg.fillRect(WX - 2, WY - 2, BW * CS + 4, BH * CS + 4, 12)
        bg.fillRect(WX, WY, BW * CS, BH * CS, 15)
        for (let x = 1; x < BW; x++) for (let y = 0; y < BH; y++) bg.setPixel(WX + x * CS, WY + y * CS + 2, 12)
        panel(4, 10, 44, 28, "HOLD", th)
        panel(112, 10, 44, 56, "NEXT", th)
        panel(4, 48, 44, 62, "", th)
        panel(112, 70, 44, 40, "", th)
        bg.print("SCORE", 8, 52, 11, image.font5)
        bg.print(mode == 2 || mode == 3 ? "TIME" : "LEVEL", 8, 72, 11, image.font5)
        bg.print(mode == 2 ? "LEFT" : "LINES", 8, 92, 11, image.font5)
        bg.print("BEST", 116, 74, 11, image.font5)
        bg.print(MODES[mode], 113, 103, th, image.font5)
    }

    function panel(x: number, y: number, w: number, h: number, label: string, th: number) {
        bg.fillRect(x, y, w, h, 15)
        bg.drawRect(x, y, w, h, 11)
        bg.drawLine(x + 1, y + 1, x + w - 2, y + 1, th)
        if (label != "") bg.print(label, x + 4, y + 4, 1, image.font5)
    }

    function nextFromBag(): number {
        if (bag.length == 0) {
            bag = [0, 1, 2, 3, 4, 5, 6]
            for (let i = 6; i > 0; i--) { const j = randint(0, i); const t = bag[i]; bag[i] = bag[j]; bag[j] = t }
        }
        return bag.pop()
    }

    function fits(p: number, r: number, x: number, y: number): boolean {
        const xs = ROTX[p * 4 + r]
        const ys = ROTY[p * 4 + r]
        for (let k = 0; k < 4; k++) {
            const bx = x + xs[k]
            const by = y + ys[k]
            if (bx < 0 || bx >= BW || by >= BH) return false
            if (by >= 0 && board[by * BW + bx]) return false
        }
        return true
    }

    function spawn(p: number) {
        cur = p
        rot = 0
        cx = p == 1 ? 4 : 3
        cy = p == 0 ? -1 : 0
        gravT = 0
        lockT = 0
        lockMoves = 0
        if (!fits(cur, rot, cx, cy)) endGame(false)
    }

    function takeNext() {
        spawn(queue.shift())
        queue.push(nextFromBag())
        holdUsed = false
    }

    function grounded(): boolean {
        return !fits(cur, rot, cx, cy + 1)
    }

    function touched() {
        if (grounded() && lockMoves < 15) { lockT = 0; lockMoves++ }
    }

    function tryMove(dx: number): boolean {
        if (fits(cur, rot, cx + dx, cy)) { cx += dx; touched(); lastRot = false; return true }
        return false
    }

    function rotate(dir: number) {
        if (cur == 1) return
        const nr = (rot + dir + 4) % 4
        for (let k = 0; k < 16; k += 2) {
            const kx = OS.rd(KICKS, k)
            if (fits(cur, nr, cx + kx, cy + OS.rd(KICKS, k + 1))) {
                cx += kx
                cy += OS.rd(KICKS, k + 1)
                rot = nr
                touched()
                lastRot = true
                OS.blip(700, 20)
                return
            }
        }
    }

    function occupied(x: number, y: number): boolean {
        if (x < 0 || x >= BW || y >= BH) return true
        if (y < 0) return false
        return board[y * BW + x] != 0
    }

    function lockPiece() {
        // T-spin: a T that just rotated with 3 of its 4 box corners filled
        let tspin = false
        if (cur == 2 && lastRot) {
            let n = 0
            if (occupied(cx, cy)) n++
            if (occupied(cx + 2, cy)) n++
            if (occupied(cx, cy + 2)) n++
            if (occupied(cx + 2, cy + 2)) n++
            tspin = n >= 3
        }
        const xs = ROTX[cur * 4 + rot]
        const ys = ROTY[cur * 4 + rot]
        let above = false
        for (let k = 0; k < 4; k++) {
            const by = cy + ys[k]
            if (by < 0) { above = true; continue }
            board[by * BW + cx + xs[k]] = cur + 1
        }
        if (above) { endGame(false); return }
        clearRows = []
        for (let y = 0; y < BH; y++) {
            let full = true
            for (let x = 0; x < BW; x++) if (!board[y * BW + x]) { full = false; break }
            if (full) clearRows.push(y)
        }
        if (clearRows.length > 0) {
            const n = clearRows.length
            combo++
            const big = n == 4 || tspin
            let pts = tspin ? [400, 800, 1200, 1600, 1600][n] : [0, 100, 300, 500, 800][n]
            if (big && b2b) pts = Math.floor(pts * 1.5)
            score += (pts * level + Math.max(0, combo) * 50 * level) * (mode == 1 ? 2 : 1)
            lines += n
            const was = level
            if (mode == 1) level = 8 + Math.idiv(lines, 5)
            else if (mode == 2 || mode == 3) level = 1 + Math.idiv(lines, 10)
            else level = Math.idiv(lines, 10) + 1
            clearT = 0.32
            msg = tspin ? "T-SPIN " + ["", "SINGLE", "DOUBLE", "TRIPLE", ""][n] : ["", "SINGLE", "DOUBLE", "TRIPLE", "QUAD!"][n]
            if (big && b2b) msg = "B2B " + msg
            if (combo > 0) msg = msg + " x" + (combo + 1)
            b2b = big
            msgT = 1.4
            if (level > was) { msg = "LV " + level + " " + SCENES[(level - 1) % 6]; msgT = 2 }
            for (const y of clearRows) sparks(y)
            if (big) music.powerUp.play()
            else music.baDing.play()
        } else {
            combo = -1
            if (tspin) { score += 400 * level; msg = "T-SPIN"; msgT = 1.2 }
            OS.blip(180, 30)
            takeNext()
        }
    }

    // per-mode record: MARATHON uses the console high score, the rest their own slot
    function readBest(): number {
        if (mode == 0) return OS.hiScore(4)
        const k = "bdm" + mode
        return settings.exists(k) ? settings.readNumber(k) : 0
    }
    function fmtTime(sec: number): string {
        const cs = Math.floor(sec * 100)
        const m = Math.idiv(cs, 6000)
        const r = cs % 6000
        const ss = Math.idiv(r, 100)
        const h = r % 100
        return m + ":" + (ss < 10 ? "0" : "") + ss + "." + (h < 10 ? "0" : "") + h
    }
    function endGame(finished: boolean) {
        over = true
        won = finished
        isNew = false
        if (mode == 0) { isNew = OS.submitScore(4, score); best = OS.hiScore(4) }
        else if (mode == 2) {
            // sprint record is the lowest time, in hundredths, only for a finished run
            const t = Math.floor(clock * 100)
            if (finished && (modeBest == 0 || t < modeBest)) { modeBest = t; isNew = true; settings.writeNumber("bdm2", t) }
        } else if (score > modeBest) { modeBest = score; isNew = true; settings.writeNumber("bdm" + mode, score) }
        if (mode != 0 && mode != 2) best = modeBest
        if (finished) music.powerUp.play()
        else music.wawawawaa.play()
    }

    function sparks(row: number) {
        let n = 8
        for (let i = 0; i < pL.length && n > 0; i++) {
            if (pL[i] > 0) continue
            pX[i] = WX + randint(0, BW * CS)
            pY[i] = WY + row * CS + 2
            pV[i] = -20 - Math.random() * 40
            pC[i] = OS.rd(COLORS, randint(0, 6))
            pL[i] = 0.5 + Math.random() * 0.4
            n--
        }
    }

    function finishClear() {
        if (mode == 2 && lines >= 40) { clearRows = []; endGame(true); return }
        let dst = BH - 1
        for (let y = BH - 1; y >= 0; y--) {
            if (clearRows.indexOf(y) >= 0) continue
            if (dst != y) for (let x = 0; x < BW; x++) board[dst * BW + x] = board[y * BW + x]
            dst--
        }
        for (let y = dst; y >= 0; y--) for (let x = 0; x < BW; x++) board[y * BW + x] = 0
        clearRows = []
        takeNext()
    }

    function gravity(): number {
        const l = Math.min(level, 15)
        return Math.pow(0.8 - (l - 1) * 0.007, l - 1)
    }

    function newGame(st: number[]) {
        board.fill(0)
        bag = []
        queue = [nextFromBag(), nextFromBag(), nextFromBag()]
        hold = -1
        score = 0
        lines = 0
        level = mode == 1 ? 8 : 1
        b2b = false
        won = false
        clock = mode == 3 ? 120 : 0
        if (st && st.length >= 4 + BH) {
            score = st[0]; lines = st[1]; level = st[2]; hold = st[3]
            if (st.length >= 7 + BH * 2) {
                // v5 save: two numbers per row (5 cells x 4 bits), then mode, clock, rise timer
                for (let y = 0; y < BH; y++)
                    for (let x = 0; x < BW; x++) board[y * BW + x] = (st[4 + y * 2 + (x >= 5 ? 1 : 0)] >> ((x % 5) * 4)) & 15
                mode = Math.min(3, st[4 + BH * 2]); clock = st[5 + BH * 2] / 10
            } else {
                for (let y = 0; y < BH; y++) {
                    const row = st[4 + y]
                    for (let x = 0; x < BW; x++) board[y * BW + x] = (row >> (x * 3)) & 7
                }
            }
        }
        modeBest = readBest()
        picking = false
        combo = -1
        over = false
        isNew = false
        clearRows = []
        best = modeBest
        takeNext()
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (msgT > 0) msgT -= dt
        for (let i = 0; i < pL.length; i++) if (pL[i] > 0) { pL[i] -= dt; pY[i] += pV[i] * dt; pV[i] += 80 * dt }
        if (over || picking) return
        // mode clocks
        if (mode == 2) clock += dt
        else if (mode == 3) { clock -= dt; if (clock <= 0) { clock = 0; endGame(true); return } }
        if (clearRows.length > 0) {
            clearT -= dt
            if (clearT <= 0) finishClear()
            return
        }

        // auto-repeat shifting
        let dir = 0
        if (controller.left.isPressed()) dir = -1
        else if (controller.right.isPressed()) dir = 1
        if (dir != dasDir) {
            dasDir = dir
            dasT = 0
            if (dir != 0) tryMove(dir)
        } else if (dir != 0) {
            dasT += dt
            while (dasT >= DAS) {
                if (!tryMove(dir)) { dasT = DAS; break }
                dasT -= ARR
            }
        }

        // gravity / soft drop
        const soft = controller.down.isPressed()
        const g = soft ? Math.min(gravity(), 0.03) : gravity()
        gravT += dt
        while (gravT >= g) {
            gravT -= g
            if (fits(cur, rot, cx, cy + 1)) {
                cy++
                if (soft) score++
            } else { gravT = 0; break }
        }
        if (grounded()) {
            lockT += dt
            if (lockT >= LOCK) lockPiece()
        }
    }

    function drawPiece(t: Image, p: number, r: number, x0: number, y0: number, ghost: boolean) {
        const xs = ROTX[p * 4 + r]
        const ys = ROTY[p * 4 + r]
        for (let k = 0; k < 4; k++) {
            const by = y0 + ys[k]
            if (by < 0) continue
            const sx = WX + (x0 + xs[k]) * CS
            const sy = WY + by * CS
            if (ghost) t.drawRect(sx, sy, CS, CS, OS.rd(COLORS, p))
            else t.drawImage(cellImg[p], sx, sy)
        }
    }

    function drawMini(t: Image, p: number, x: number, y: number) {
        const xs = ROTX[p * 4]
        const ys = ROTY[p * 4]
        const w = p == 0 ? 16 : (p == 1 ? 8 : 12)
        const ox = x + ((36 - w) >> 1)
        for (let k = 0; k < 4; k++) t.drawImage(miniImg[p], ox + xs[k] * 4, y + ys[k] * 4)
    }

    function drawPick(t: Image) {
        t.fill(15)
        for (let y = 0; y < 120; y += 6) for (let x = (y / 6) % 2 * 3; x < 160; x += 6) t.setPixel(x, y, 12)
        OS.center(t, "BLOCK DROP", 6, 5, image.font8)
        OS.center(t, "CHOOSE A MODE", 18, 11, image.font5)
        for (let i = 0; i < MODES.length; i++) {
            const y = 28 + i * 13
            const on = i == pickSel
            t.fillRect(22, y, 116, 10, on ? 9 : 12)
            if (on) t.drawRect(21, y - 1, 118, 12, 1)
            t.print(MODES[i], 27, y + 1, on ? 15 : 1, image.font8)
        }
        OS.center(t, MDESC[pickSel], 89, 1, image.font5)
        const m = mode
        mode = pickSel
        const b = readBest()
        mode = m
        const bs = pickSel == 2 ? (b > 0 ? "BEST " + fmtTime(b / 100) : "BEST --") : "BEST " + b
        OS.center(t, bs, 98, 5, image.font5)
        OS.center(t, "THEME: " + THEMES[theme] + "  (MENU)", 107, 11, image.font5)
    }

    // scene effects inside the well, behind the blocks (dim colours so pieces stay readable)
    function wellFx(t: Image) {
        const ms = control.millis()
        const e = (level - 1) % 6
        if (e == 3) {                                   // aurora: two slow waving curtains
            for (let x = 0; x < 50; x += 2) {
                const y = 18 + Math.floor(Math.sin(x * 0.13 + ms / 700) * 7 + Math.sin(x * 0.05 - ms / 1100) * 5)
                t.fillRect(WX + x, WY + y, 2, 9, 12)
                t.fillRect(WX + x, WY + y, 2, 1, 11)
                t.fillRect(WX + x, WY + y + 30, 2, 5, 12)
            }
            return
        }
        for (let k = 0; k < 16; k++) {
            let x = 0
            let y = 0
            let h = 1
            let c = 12
            if (e == 0) { x = (k * 37) % 50; y = (k * 53) % 100; if (((ms >> 8) + k) % 5 == 0) c = 11 }               // twinkling stars
            else if (e == 1) { x = (k * 23 + (ms >> 6)) % 50; y = ((ms >> 2) + k * 41) % 100; h = 5 }                  // rain
            else if (e == 2) { x = (k * 29 + 50 + Math.floor(Math.sin(ms / 400 + k) * 3)) % 50; y = 99 - ((ms >> 5) + k * 31) % 100; c = 11 }   // bubbles
            else if (e == 4) { x = (k * 31 + 50 + Math.floor(Math.sin(ms / 500 + k) * 4)) % 50; y = ((ms >> 4) + k * 29) % 100; c = 11 }        // snow
            else { x = (k * 13) % 50; y = ((ms >> 3) * (1 + k % 3) + k * 37) % 100; h = 6 }                               // digital rain
            t.fillRect(WX + x, WY + y, 1, Math.min(h, 100 - y), c)
            if (e == 2) t.setPixel(WX + x + 1, WY + y - 1, 12)
            if (e == 5) t.setPixel(WX + x, WY + Math.min(99, y + h), 11)
        }
    }

    function render(t: Image) {
        if (picking) { drawPick(t); return }
        if (bgLevel != level || frameMode != mode) buildFrame()
        t.drawImage(bg, 0, 0)
        wellFx(t)
        for (let y = 0; y < BH; y++) {
            const flashing = clearRows.indexOf(y) >= 0
            for (let x = 0; x < BW; x++) {
                const v = board[y * BW + x]
                if (!v) continue
                if (flashing) t.fillRect(WX + x * CS, WY + y * CS, CS, CS, Math.floor(clearT * 20) % 2 == 0 ? 1 : 5)
                else t.drawImage(cellImg[v - 1], WX + x * CS, WY + y * CS)
            }
        }
        if (!over && clearRows.length == 0) {
            let gy = cy
            while (fits(cur, rot, cx, gy + 1)) gy++
            if (gy != cy) drawPiece(t, cur, rot, cx, gy, true)
            drawPiece(t, cur, rot, cx, cy, false)
        }
        if (hold >= 0) drawMini(t, hold, 8, 22)
        for (let i = 0; i < 3; i++) drawMini(t, queue[i], 116, 21 + i * 14)
        t.print("" + score, 8, 60, 5, image.font5)
        if (mode == 2 || mode == 3) t.print(fmtTime(clock), 8, 80, mode == 3 && clock < 10 ? 2 : 1, image.font5)
        else t.print("" + level, 8, 80, 1, image.font5)
        t.print("" + (mode == 2 ? Math.max(0, 40 - lines) : lines), 8, 100, 1, image.font5)
        if (mode == 2) t.print(modeBest > 0 ? fmtTime(modeBest / 100) : "--", 116, 82, 5, image.font5)
        else t.print("" + Math.max(best, score), 116, 82, 5, image.font5)
        for (let i = 0; i < pL.length; i++) if (pL[i] > 0) t.setPixel(Math.floor(pX[i]), Math.floor(pY[i]), pC[i])
        if (b2b) t.print("B2B", 116, 94, 4, image.font5)
        if (msgT > 0) {
            const w = msg.length * 6 + 4
            t.fillRect(WX + 25 - (w >> 1), WY + 38, w, 9, 15)
            t.print(msg, WX + 27 - (w >> 1), WY + 40, Math.floor(msgT * 10) % 2 == 0 ? 5 : 1, image.font5)
        }
        if (over) {
            if (mode == 2 && won) {
                t.fillRect(18, 28, 124, 64, 15)
                t.drawRect(18, 28, 124, 64, 1)
                t.drawRect(20, 30, 120, 60, 7)
                t.fillRect(20, 30, 120, 16, 7)
                OS.center(t, "SPRINT CLEAR!", 34, 15, image.font8)
                OS.center(t, "TIME " + fmtTime(clock), 51, 1, image.font5)
                OS.center(t, isNew ? "NEW RECORD!" : "BEST " + fmtTime(modeBest / 100), 61, isNew ? 7 : 1, image.font5)
                if (Math.floor(control.millis() / 400) % 2 == 0) OS.center(t, "A RETRY   B MENU", 77, 1, image.font5)
            } else OS.endCard(t, won ? "TIME UP" : "TOP OUT", score, best, isNew, 15, 1, 10)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildAssets()
        theme = settings.exists("bd_th") ? settings.readNumber("bd_th") : 0
        if (theme < 0 || theme >= THEMES.length) theme = 0
        OS.palette(PALS[theme])
        OS.option(function () { return "THEME: " + THEMES[theme] }, function () {
            theme = (theme + 1) % THEMES.length
            settings.writeNumber("bd_th", theme)
            OS.palette(PALS[theme])
        })
        const st = OS.loadState()
        if (st) newGame(st)
        else picking = true
        OS.onSave(function () {
            if (over) return null
            if (picking) return null
            OS.saveLabel = MODES[mode] + " " + lines
            const a = [score, lines, level, hold]
            for (let y = 0; y < BH; y++) {
                let r0 = 0
                let r1 = 0
                for (let x = 0; x < 5; x++) { r0 |= board[y * BW + x] << (x * 4); r1 |= board[y * BW + 5 + x] << (x * 4) }
                a.push(r0)
                a.push(r1)
            }
            a.push(mode)
            a.push(Math.floor(clock * 10))
            a.push(0)
            return a
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (picking) { mode = pickSel; newGame(null); OS.blip(900, 40); return }
            if (over) { over = false; pickSel = mode; picking = true; return }
            if (clearRows.length == 0) rotate(1)
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (over || picking) { OS.toMenu(); return }
            if (clearRows.length > 0 || holdUsed) return
            const h = hold
            hold = cur
            holdUsed = true
            if (h < 0) { spawn(queue.shift()); queue.push(nextFromBag()) }
            else spawn(h)
            OS.blip(400, 30)
        })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (picking) { pickSel = (pickSel + MODES.length - 1) % MODES.length; OS.blip(660, 20); return }
            if (over || clearRows.length > 0) return
            let n = 0
            while (fits(cur, rot, cx, cy + 1)) { cy++; n++ }
            score += n * 2
            if (n > 0) lastRot = false
            lockPiece()
        })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
            if (picking) { pickSel = (pickSel + 1) % MODES.length; OS.blip(660, 20) }
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        return img`
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f a a a a a a a a f f f f f f
f f f f f f f f f f a a a a a a a a f f f f f f
f f f f f f f f f f a a a a a a a a f f f f f f
f f f f f f f f f f a a a a a a a a f f f f f f
f f f f f f f f f f f f f f a a a a f f f f f f
f f f f f f f f f f f f f f a a a a f f f f f f
f f f f f f f f f f f f f f a a a a f f f f f f
f f f f f f f f f f 1 2 2 2 a a a a f f f f f f
f f f f f f f f f f 2 2 2 2 f f f f f f f f f f
f f f f f f f f f f 2 2 2 2 f f f f f f f f f f
f f f f f f f f f f 2 2 2 2 f f f f f f f f f f
f f f f f f 1 5 5 5 f f f f f f f f f f f f f f
f f f f f f 5 5 5 5 f f f f f f f f f f f f f f
f f f f f f 5 5 5 5 f f f f f f f f f f f f f f
f f f f f f 5 5 5 5 f f f f f f f f f f f f f f
f f 1 9 9 9 1 a a a 1 7 7 7 1 2 2 2 1 8 8 8 f f
f f 9 9 9 9 a a a a 7 7 7 7 2 2 2 2 8 8 8 8 f f
f f 9 9 9 9 a a a a 7 7 7 7 2 2 2 2 8 8 8 8 f f
f f 9 9 9 9 a a a a 7 7 7 7 2 2 2 2 8 8 8 8 f f
f f 1 9 9 9 1 5 5 5 1 a a a 1 7 7 7 1 4 4 4 f f
f f 9 9 9 9 5 5 5 5 a a a a 7 7 7 7 4 4 4 4 f f
f f 9 9 9 9 5 5 5 5 a a a a 7 7 7 7 4 4 4 4 f f
f f 9 9 9 9 5 5 5 5 a a a a 7 7 7 7 4 4 4 4 f f
        `
    }

    OS.register(4, "BLOCK DROP", "Falling blocks", "PUZZLE", start, icon,
        "LEFT/RT=MOVE (HOLD);DOWN=SOFT DROP;UP=HARD DROP;A=ROTATE;B=HOLD PIECE;LINES=100-800 X LV;T-SPIN=ROTATE T IN;B2B=REPEAT X1.5;COMBO=CLEAR IN A ROW;MARATHON=LV UP/10;TURBO=FAST, X2 PTS;SPRINT=40 LINES;ULTRA=2 MIN SCORE;MENU=THEME")
}
