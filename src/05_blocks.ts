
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
        bg.print("LEVEL", 8, 72, 11, image.font5)
        bg.print("LINES", 8, 92, 11, image.font5)
        bg.print("BEST", 116, 74, 11, image.font5)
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
        if (!fits(cur, rot, cx, cy)) {
            over = true
            isNew = OS.submitScore(4, score)
            best = OS.hiScore(4)
            music.wawawawaa.play()
        }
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
        if (above) {
            over = true
            isNew = OS.submitScore(4, score)
            best = OS.hiScore(4)
            music.wawawawaa.play()
            return
        }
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
            score += pts * level + Math.max(0, combo) * 50 * level
            lines += n
            level = Math.idiv(lines, 10) + 1
            clearT = 0.32
            msg = tspin ? "T-SPIN " + ["", "SINGLE", "DOUBLE", "TRIPLE", ""][n] : ["", "SINGLE", "DOUBLE", "TRIPLE", "QUAD!"][n]
            if (big && b2b) msg = "B2B " + msg
            if (combo > 0) msg = msg + " x" + (combo + 1)
            b2b = big
            msgT = 1.4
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
        level = 1
        b2b = false
        if (st && st.length >= 4 + BH) {
            score = st[0]; lines = st[1]; level = st[2]; hold = st[3]
            for (let y = 0; y < BH; y++) {
                const row = st[4 + y]
                for (let x = 0; x < BW; x++) board[y * BW + x] = (row >> (x * 3)) & 7
            }
        }
        combo = -1
        over = false
        isNew = false
        clearRows = []
        best = OS.hiScore(4)
        takeNext()
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (msgT > 0) msgT -= dt
        for (let i = 0; i < pL.length; i++) if (pL[i] > 0) { pL[i] -= dt; pY[i] += pV[i] * dt; pV[i] += 80 * dt }
        if (over) return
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

    function render(t: Image) {
        if (bgLevel != level) buildFrame()
        t.drawImage(bg, 0, 0)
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
        t.print("" + level, 8, 80, 1, image.font5)
        t.print("" + lines, 8, 100, 1, image.font5)
        t.print("" + Math.max(best, score), 116, 82, 5, image.font5)
        for (let i = 0; i < pL.length; i++) if (pL[i] > 0) t.setPixel(Math.floor(pX[i]), Math.floor(pY[i]), pC[i])
        if (b2b) t.print("B2B", 116, 100, 4, image.font5)
        if (msgT > 0) {
            const w = msg.length * 6 + 4
            t.fillRect(WX + 25 - (w >> 1), WY + 38, w, 9, 15)
            t.print(msg, WX + 27 - (w >> 1), WY + 40, Math.floor(msgT * 10) % 2 == 0 ? 5 : 1, image.font5)
        }
        if (over) OS.endCard(t, "TOP OUT", score, best, isNew, 15, 1, 10)
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildAssets()
        newGame(OS.loadState())
        OS.onSave(function () {
            if (over) return null
            OS.saveLabel = "LINES " + lines
            const a = [score, lines, level, hold]
            for (let y = 0; y < BH; y++) {
                let row = 0
                for (let x = 0; x < BW; x++) row |= board[y * BW + x] << (x * 3)
                a.push(row)
            }
            return a
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (over) { newGame(null); return }
            if (clearRows.length == 0) rotate(1)
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (over) { OS.toMenu(); return }
            if (clearRows.length > 0 || holdUsed) return
            const h = hold
            hold = cur
            holdUsed = true
            if (h < 0) { spawn(queue.shift()); queue.push(nextFromBag()) }
            else spawn(h)
            OS.blip(400, 30)
        })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (over || clearRows.length > 0) return
            let n = 0
            while (fits(cur, rot, cx, cy + 1)) { cy++; n++ }
            score += n * 2
            if (n > 0) lastRot = false
            lockPiece()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(15)
        const cols = [9, 5, 10, 7, 2, 8, 4]
        const cells = [0, 20, 1, 20, 2, 20, 3, 20, 3, 16, 4, 16, 4, 20, 0, 16, 1, 12, 1, 16, 2, 16, 2, 8]
        for (let k = 0; k < cells.length; k += 2) {
            const c = cols[(k >> 1) % 7]
            const x = cells[k] * 4 + 2
            const y = cells[k + 1]
            m.fillRect(x, y, 4, 4, c)
            m.setPixel(x, y, 1)
        }
        m.fillRect(10, 1, 4, 4, 10); m.fillRect(14, 1, 4, 4, 10); m.fillRect(14, 5, 4, 4, 10)
        return m
    }

    OS.register(4, "BLOCK DROP", "Falling blocks", "PUZZLE", start, icon,
        "LEFT/RT=MOVE (HOLD);DOWN=SOFT DROP;UP=HARD DROP;A=ROTATE;B=HOLD PIECE;LINES=100-800 X LV;T-SPIN=ROTATE T IN;B2B=REPEAT X1.5;COMBO=CLEAR IN A ROW;10 LINES=LEVEL UP")
}
