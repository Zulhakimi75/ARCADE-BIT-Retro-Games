
// ============================================================
//  GAME 4: MAZE MUNCH - maze chase
//   D-pad steer Munch (turns are buffered, so press early),
//   eat every pellet, grab an energy core to turn the bugs blue
//   and eat them for 200/400/800/1600.
//
//  Four bugs with distinct brains: BRUTE hunts you directly,
//  SNEAK aims ahead of you, FLANK pincers with Brute, SHY hunts
//  only from a distance. Scatter/chase waves, tunnels slow bugs.
//
//  Six maze layouts rotate as levels go up, each with its own colours
//  and an animated background (stars, sprinkles, rings, embers,
//  bubbles, static); the background pulses blue while the bugs are.
//
//  Tech: walls and pellets pre-rendered per maze; eating a pellet clears
//  4 pixels instead of redrawing the maze. Tile-step movement with
//  exact sub-tile progress so speed is frame-rate independent.
// ============================================================
namespace Maze {
    // three layouts (one string each, row by row); the ghost house, tunnel and start never move
    // six layouts packed one bit per cell (1 = wall), row by row; the bug house, its gate
    // and the tunnel row are the same in every maze and are added when a maze loads
    const MBITS = hex`ffff3f8000b693db0000d8fa6b4308e177ddff02fa5f5b1f20027c7dfd2fa0fff5f503086082830c05851d15370000feff7fffff3f0000b66ddb1040f8baeb0341e077ddff02fa5f5b1f20027c7dfd2fa0fff5f5030060bbba4d0491abae3a0000feff7fffff3f041096eed202001aeb1a0f41f877ddff02fa5f5b1f20027c7dfd2fa0fff5f5030060ebae8d00884555340000feff7fffff3f0808766ddd000058f75d2308e277ddff02fa5f5b1f20027c7dfd2fa0fff5f50300606bad2d01a4b5b5350000feff7fffff3f0000d67dd72220daf5758380e077ddff02fa5f5b1f20027c7dfd2fa0fff5f50300605bb54d89948b357a0410ffff7fffff3f822056d7d502025a5f5f0308e077ddff02fa5f5b1f20027c7dfd2fa0fff5f5230062f55e2d88a05d55370808feff7f`
    const MCORE = hex`2b003d00270139012b003d003c014e012b003d00270139012b003d003c014e012b003d00270139012b003d0027013901`     // four energy cores per maze (cell index)
    const WALL_EDGE = hex`090003000700040006000200`
    const WALL_IN = hex`08000a0006000e0008000c00`
    const WALL_FILL = hex`0f000f000f000f000f000f00`
    const MNAME = ["CLASSIC", "CANDY", "GARDEN", "EMBERS", "DEEP SEA", "STATIC"]
    let maze = 0
    const MW = 21
    const MH = 19
    const CS = 6
    const OX = 1
    const OY = 3
    const DX = [0, -1, 0, 1]     // up, left, down, right (classic tie order)
    const DY = [-1, 0, 1, 0]
    const TUNNEL_ROW = 9

    // cell kinds
    const K_OPEN = 0
    const K_WALL = 1
    const K_GATE = 2
    const K_HOUSE = 3
    // bug states
    const ST_HOUSE = 0
    const ST_LEAVE = 1
    const ST_ACTIVE = 2
    const ST_EATEN = 3

    class Actor {
        tx: number
        ty: number
        dir: number
        prog: number
        st: number
        fright: boolean
        releaseT: number
        col: number
        id: number
        constructor(id: number) {
            this.id = id; this.tx = 0; this.ty = 0; this.dir = 1; this.prog = 0
            this.st = ST_ACTIVE; this.fright = false; this.releaseT = 0; this.col = 2
        }
    }

    let kind: Buffer = null
    let dots: Buffer = null
    let wallsImg: Image = null
    let wallsWhite: Image = null
    let dotsImg: Image = null
    let munchImg: Image[] = []      // dir*3 + mouth
    let bugImg: Image[] = []        // id*2 + frame
    let scaredImg: Image[] = []     // 0,1 blue  2,3 white
    let lifeImg: Image = null
    let gemImg: Image = null

    let pl: Actor = null
    let bugs: Actor[] = []
    let want = -1
    let score = 0
    let best = 0
    let lives = 3
    let level = 1
    let dotsLeft = 0
    let dotsTotal = 0
    let modeIdx = 0
    let modeT = 0
    let frightT = 0
    let combo = 0
    let freezeT = 0
    let popX = 0
    let popY = 0
    let popS = ""
    let state = 0            // 0 ready, 1 play, 2 dying, 3 level clear, 4 game over
    let stateT = 0
    let mouthT = 0
    let gemT = 0
    let gemsGiven = 0
    let extraGiven = false
    let isNew = false
    let animT = 0
    let last = 0
    const MODES = hex`07001400070014000500140005000f27`   // scatter, chase, ...

    // ---------- assets ----------
    function buildAssets() {
        // Munch: a teal round robot with a visor eye and a chomping jaw slot
        for (let d = 0; d < 4; d++)
            for (let m = 0; m < 3; m++) {
                const im = image.create(7, 7)
                im.fillRect(1, 0, 5, 7, 6)
                im.fillRect(0, 1, 7, 5, 6)
                im.setPixel(1, 1, 9); im.setPixel(2, 1, 9)
                // eye looks the travel direction
                const ex = 3 + DX[d]
                const ey = 2 + DY[d]
                im.setPixel(ex, ey, 1)
                // jaw: a dark slot that opens toward the travel direction
                const open = m          // 0 closed, 1 half, 2 open
                if (open > 0) {
                    for (let k = 0; k <= open; k++) {
                        const cx = 3 + DX[d] * (3 - k)
                        const cy = 3 + DY[d] * (3 - k)
                        if (DX[d] != 0) { im.setPixel(cx, 4, 15); if (open == 2) im.setPixel(cx, 5, 15) }
                        else { im.setPixel(2, cy, 15); if (open == 2) im.setPixel(4, cy, 15) }
                    }
                }
                munchImg.push(im)
            }
        // bugs: beetle body with two leg frames
        const cols = [2, 3, 9, 4]
        for (let i = 0; i < 4; i++)
            for (let f = 0; f < 2; f++) {
                const im = image.create(7, 7)
                im.fillRect(1, 1, 5, 5, cols[i])
                im.fillRect(2, 0, 3, 1, cols[i])
                im.setPixel(3, 1, 15)                 // shell seam
                im.setPixel(3, 4, 15); im.setPixel(3, 5, 15)
                if (f == 0) { im.setPixel(0, 2, 15); im.setPixel(6, 4, 15); im.setPixel(0, 5, 15); im.setPixel(6, 6, 15) }
                else { im.setPixel(0, 4, 15); im.setPixel(6, 2, 15); im.setPixel(0, 6, 15); im.setPixel(6, 5, 15) }
                bugImg.push(im)
            }
        for (let c = 0; c < 2; c++)
            for (let f = 0; f < 2; f++) {
                const body = c == 0 ? 8 : 1
                const face = c == 0 ? 1 : 2
                const im = image.create(7, 7)
                im.fillRect(1, 1, 5, 5, body)
                im.fillRect(2, 0, 3, 1, body)
                im.setPixel(2, 2, face); im.setPixel(4, 2, face)
                im.setPixel(1, 4 + f, face); im.setPixel(3, 4 + (1 - f), face); im.setPixel(5, 4 + f, face)
                scaredImg.push(im)
            }
        lifeImg = munchImg[3 * 3 + 2]
        gemImg = img`
. . 5 . .
. 5 4 5 .
5 4 1 4 5
. 5 4 5 .
. . 5 . .
`

        kind = Buffer.create(MW * MH)
        dots = Buffer.create(MW * MH)
        dotsImg = image.create(MW * CS, MH * CS)
    }

    function loadMaze() {
        maze = (level - 1) % 6
        for (let i = 0; i < MW * MH; i++) {
            if (i == 8 * MW + 10) kind[i] = K_GATE
            else if (i >= 9 * MW + 9 && i <= 9 * MW + 11) kind[i] = K_HOUSE
            else kind[i] = (MBITS[maze * 50 + (i >> 3)] >> (i & 7)) & 1 ? K_WALL : K_OPEN
        }
        wallsImg = renderWalls(OS.rd(WALL_EDGE, maze), OS.rd(WALL_IN, maze))
        wallsWhite = renderWalls(1, 1)
    }

    function isWall(x: number, y: number): boolean {
        if (x < 0 || x >= MW) return y != TUNNEL_ROW
        if (y < 0 || y >= MH) return true
        return kind[y * MW + x] == K_WALL
    }

    // classic look: black wall interiors, outlined only where they face a corridor
    function renderWalls(edgeC: number, innerC: number): Image {
        const im = image.create(MW * CS, MH * CS)
        for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) {
                const k = kind[y * MW + x]
                const px = x * CS
                const py = y * CS
                if (k == K_GATE) { im.fillRect(px, py + 2, CS, 2, 3); continue }
                if (k != K_WALL) continue
                if (edgeC != innerC) im.fillRect(px, py, CS, CS, OS.rd(WALL_FILL, maze))
                if (!isWall(x, y - 1)) { im.fillRect(px, py, CS, 1, edgeC); im.fillRect(px, py + 1, CS, 1, innerC) }
                if (!isWall(x, y + 1)) { im.fillRect(px, py + CS - 1, CS, 1, edgeC); im.fillRect(px, py + CS - 2, CS, 1, innerC) }
                if (!isWall(x - 1, y)) { im.fillRect(px, py, 1, CS, edgeC); im.fillRect(px + 1, py, 1, CS, innerC) }
                if (!isWall(x + 1, y)) { im.fillRect(px + CS - 1, py, 1, CS, edgeC); im.fillRect(px + CS - 2, py, 1, CS, innerC) }
            }
        return im
    }

    function refillDots() {
        dotsImg.fill(0)
        dotsLeft = 0
        for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) {
                const i = y * MW + x
                let d = kind[i] == K_OPEN && !(y == TUNNEL_ROW && (x < 5 || x > 15)) ? 1 : 0
                for (let k = 0; k < 4; k++) if (OS.rd(MCORE, maze * 4 + k) == i) d = 2
                dots[i] = d
                if (dots[i] == 1) dotsImg.fillRect(x * CS + 2, y * CS + 2, 2, 2, 13)
                if (dots[i]) dotsLeft++
            }
        dotsTotal = dotsLeft
        gemsGiven = 0
    }

    // ---------- rules ----------
    function passable(a: Actor, x: number, y: number, isPlayer: boolean): boolean {
        if (x < 0 || x >= MW) return y == TUNNEL_ROW
        if (y < 0 || y >= MH) return false
        const k = kind[y * MW + x]
        if (k == K_WALL) return false
        if (k == K_GATE) return !isPlayer && (a.st == ST_LEAVE || a.st == ST_EATEN)
        if (k == K_HOUSE) return !isPlayer && a.st != ST_ACTIVE
        return true
    }

    function wrapX(a: Actor) {
        if (a.tx < -1) a.tx = MW
        else if (a.tx > MW) a.tx = -1
    }

    function reverse(a: Actor) {
        if (a.dir < 0) return
        if (a.prog > 0) {
            a.tx += DX[a.dir]
            a.ty += DY[a.dir]
            a.prog = CS - a.prog
        }
        a.dir = (a.dir + 2) % 4
    }

    function targetFor(g: Actor): number[] {
        if (g.st == ST_LEAVE) return [10, 7]
        if (g.st == ST_EATEN) return [10, 9]
        const scatter = modeIdx % 2 == 0
        const corners = [[19, -2], [1, -2], [20, 20], [0, 20]]
        if (scatter) return corners[g.id]
        const pd = pl.dir < 0 ? 1 : pl.dir
        if (g.id == 0) return [pl.tx, pl.ty]
        if (g.id == 1) return [pl.tx + DX[pd] * 4, pl.ty + DY[pd] * 4]
        if (g.id == 2) {
            const ax = pl.tx + DX[pd] * 2
            const ay = pl.ty + DY[pd] * 2
            return [ax * 2 - bugs[0].tx, ay * 2 - bugs[0].ty]
        }
        const dx = pl.tx - g.tx
        const dy = pl.ty - g.ty
        return dx * dx + dy * dy > 64 ? [pl.tx, pl.ty] : corners[3]
    }

    function chooseBugDir(g: Actor) {
        let bestD = -1
        let bestV = 1e9
        const back = g.dir < 0 ? -1 : (g.dir + 2) % 4
        if (g.fright && g.st == ST_ACTIVE) {
            const start = randint(0, 3)
            for (let k = 0; k < 4; k++) {
                const d = (start + k) % 4
                if (d == back) continue
                if (passable(g, g.tx + DX[d], g.ty + DY[d], false)) { g.dir = d; return }
            }
            g.dir = back
            return
        }
        const tg = targetFor(g)
        for (let d = 0; d < 4; d++) {
            if (d == back) continue
            const nx = g.tx + DX[d]
            const ny = g.ty + DY[d]
            if (!passable(g, nx, ny, false)) continue
            const v = (nx - tg[0]) * (nx - tg[0]) + (ny - tg[1]) * (ny - tg[1])
            if (v < bestV) { bestV = v; bestD = d }
        }
        g.dir = bestD >= 0 ? bestD : back
    }

    function onBugCell(g: Actor) {
        if (g.st == ST_LEAVE && g.tx == 10 && g.ty == 7) { g.st = ST_ACTIVE; g.dir = 1 }
        else if (g.st == ST_EATEN && g.tx == 10 && g.ty == 9) { g.st = ST_LEAVE; g.fright = false; g.dir = -1 }
    }

    function onPlayerCell() {
        if (pl.tx < 0 || pl.tx >= MW) return
        const i = pl.ty * MW + pl.tx
        const d = dots[i]
        if (!d) return
        dots[i] = 0
        dotsLeft--
        if (d == 1) {
            score += 10
            dotsImg.fillRect(pl.tx * CS + 2, pl.ty * CS + 2, 2, 2, 0)
            OS.blip(mouthT % 0.3 < 0.15 ? 660 : 520, 25)
        } else {
            score += 50
            frightT = Math.max(1.5, 7 - level * 0.6)
            combo = 0
            for (const g of bugs) if (g.st == ST_ACTIVE) { g.fright = true; reverse(g) }
            music.magicWand.play()
        }
        const eaten = dotsTotal - dotsLeft
        if ((eaten == 70 && gemsGiven == 0) || (eaten == 170 && gemsGiven == 1)) { gemsGiven++; gemT = 9 }
        if (!extraGiven && score >= 10000) { extraGiven = true; lives++; music.powerUp.play() }
        if (dotsLeft <= 0) { state = 3; stateT = 2 }
    }

    // moves an actor dist pixels, making decisions at cell centres
    function advance(a: Actor, dist: number, isPlayer: boolean) {
        let guard = 0
        while (dist > 0 && guard++ < 8) {
            if (a.prog == 0) {
                if (isPlayer) {
                    if (want >= 0 && passable(a, a.tx + DX[want], a.ty + DY[want], true)) a.dir = want
                    if (a.dir < 0 || !passable(a, a.tx + DX[a.dir], a.ty + DY[a.dir], true)) return
                } else {
                    chooseBugDir(a)
                    if (a.dir < 0 || !passable(a, a.tx + DX[a.dir], a.ty + DY[a.dir], false)) return
                }
            }
            const step = Math.min(dist, CS - a.prog)
            a.prog += step
            dist -= step
            if (a.prog >= CS) {
                a.prog = 0
                a.tx += DX[a.dir]
                a.ty += DY[a.dir]
                wrapX(a)
                if (isPlayer) onPlayerCell()
                else onBugCell(a)
            }
        }
    }

    function sxOf(a: Actor): number {
        return OX + a.tx * CS + 3 + (a.dir >= 0 ? DX[a.dir] * a.prog : 0)
    }
    function syOf(a: Actor): number {
        return OY + a.ty * CS + 3 + (a.dir >= 0 ? DY[a.dir] * a.prog : 0)
    }

    function placeActors() {
        pl.tx = 10; pl.ty = 15; pl.dir = 1; pl.prog = 0
        want = 1
        const starts = [[10, 7], [10, 9], [9, 9], [11, 9]]
        const rel = [0, 1.5, 5, 9]
        for (let i = 0; i < 4; i++) {
            const g = bugs[i]
            g.tx = starts[i][0]; g.ty = starts[i][1]; g.prog = 0
            g.dir = i == 0 ? 1 : -1
            g.st = i == 0 ? ST_ACTIVE : ST_HOUSE
            g.fright = false
            g.releaseT = rel[i] / (1 + (level - 1) * 0.25)
        }
        modeIdx = 0
        modeT = OS.rd(MODES, 0)
        frightT = 0
        freezeT = 0
        gemT = 0
    }

    function newGame() {
        score = 0
        lives = 3
        level = 1
        const st = OS.loadState()
        if (st && st.length >= 3) { level = st[0]; score = st[1]; lives = st[2] }
        loadMaze()
        extraGiven = false
        isNew = false
        best = OS.hiScore(3)
        refillDots()
        placeActors()
        state = 0
        stateT = 2
    }

    function speedOf(g: Actor): number {
        const lv = Math.min(level - 1, 6)
        if (g.st == ST_EATEN) return 90
        if (g.st == ST_HOUSE || g.st == ST_LEAVE) return 24
        if (g.ty == TUNNEL_ROW && (g.tx < 5 || g.tx > 15)) return 20
        if (g.fright) return 22
        return 36 + lv * 2.2
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        animT += dt

        if (controller.up.isPressed()) want = 0
        else if (controller.left.isPressed()) want = 1
        else if (controller.down.isPressed()) want = 2
        else if (controller.right.isPressed()) want = 3

        if (state == 0) { stateT -= dt; if (stateT <= 0) state = 1; return }
        if (state == 2) {
            stateT -= dt
            if (stateT <= 0) {
                lives--
                if (lives < 0) {
                    state = 4
                    isNew = OS.submitScore(3, score)
                    best = OS.hiScore(3)
                } else { placeActors(); state = 0; stateT = 1.5 }
            }
            return
        }
        if (state == 3) {
            stateT -= dt
            if (stateT <= 0) {
                level++
                loadMaze()
                refillDots()
                placeActors()
                state = 0
                stateT = 1.5
                OS.saveLabel = "LEVEL " + level
                OS.save(true)
            }
            return
        }
        if (state == 4) return
        if (freezeT > 0) { freezeT -= dt; return }

        // global scatter/chase clock (pauses while frightened)
        if (frightT > 0) {
            frightT -= dt
            if (frightT <= 0) for (const g of bugs) g.fright = false
        } else {
            modeT -= dt
            if (modeT <= 0 && modeIdx < 8 - 1) {
                modeIdx++
                modeT = OS.rd(MODES, modeIdx)
                for (const g of bugs) if (g.st == ST_ACTIVE) reverse(g)
            }
        }
        if (gemT > 0) gemT -= dt

        // player: instant reversal mid-tile feels responsive
        if (pl.dir >= 0 && want == (pl.dir + 2) % 4) reverse(pl)
        const psp = (40 + Math.min(level - 1, 6) * 1.8) * (frightT > 0 ? 1.1 : 1)
        advance(pl, psp * dt, true)
        if (state != 1) return
        mouthT += dt

        for (const g of bugs) {
            if (g.st == ST_HOUSE) {
                g.releaseT -= dt
                if (g.releaseT <= 0) { g.st = ST_LEAVE; g.dir = -1 }
                continue
            }
            advance(g, speedOf(g) * dt, false)
        }

        // collisions
        const px = sxOf(pl)
        const py = syOf(pl)
        for (const g of bugs) {
            if (g.st == ST_EATEN || g.st == ST_HOUSE) continue
            const dx = sxOf(g) - px
            const dy = syOf(g) - py
            if (dx * dx + dy * dy < 16) {
                if (g.fright) {
                    const pts = 200 << combo
                    combo = Math.min(3, combo + 1)
                    score += pts
                    g.fright = false
                    g.st = ST_EATEN
                    freezeT = 0.45
                    popX = sxOf(g); popY = syOf(g); popS = "" + pts
                    OS.blip(1200, 80)
                } else {
                    state = 2
                    stateT = 1.4
                    music.wawawawaa.play()
                    return
                }
            }
        }
        if (gemT > 0) {
            const gx = OX + 10 * CS + 3
            const gy = OY + 11 * CS + 3
            if ((gx - px) * (gx - px) + (gy - py) * (gy - py) < 16) {
                const pts = 100 * level + 200
                score += pts
                gemT = 0
                freezeT = 0.3
                popX = gx; popY = gy; popS = "" + pts
                music.baDing.play()
            }
        }
    }

    // animated background behind the walls, one per maze (dim, so pellets stay clear);
    // while the bugs are blue it pulses in their colour
    function mazeFx(t: Image) {
        const ms = control.millis()
        const fr = frightT > 0
        if (maze == 2 || (fr && maze != 4)) {             // rings spreading from the bug house
            const r = (ms >> 4) % 64
            t.drawCircle(OX + 63, OY + 57, r, fr ? 8 : 12)
            t.drawCircle(OX + 63, OY + 57, (r + 32) % 64, fr ? 8 : 12)
            if (!fr) return
        }
        for (let k = 0; k < 18; k++) {
            let x = (k * 53) % 126
            let y = (k * 29) % 114
            let c = 12
            if (maze == 0) { if (((ms >> 8) + k) % 4 == 0) c = 11 }                           // twinkling stars
            else if (maze == 1) { x = (k * 41 + (ms >> 5)) % 126; c = k % 2 ? 3 : 12 }         // drifting sprinkles
            else if (maze == 3) { y = 113 - ((ms >> 4) + k * 37) % 114; c = k % 3 ? 14 : 4 }  // rising embers
            else if (maze == 4) { x = (x + 126 + Math.floor(Math.sin(ms / 500 + k) * 3)) % 126; y = 113 - ((ms >> 5) + k * 23) % 114; c = 8 }   // bubbles
            else if (maze == 5) { y = ((ms >> 2) * (1 + k % 3) + k * 41) % 114; c = 12 }       // falling static
            t.setPixel(OX + x, OY + y, c)
            if (maze == 4) t.setPixel(OX + x + 1, OY + y - 1, 12)
        }
        if (maze == 5) t.fillRect(OX, OY + (ms >> 3) % 114, 126, 1, 12)                       // scanline
    }

    function render(t: Image) {
        const flash = state == 3 && Math.floor(stateT * 6) % 2 == 0
        mazeFx(t)
        t.drawTransparentImage(flash ? wallsWhite : wallsImg, OX, OY)
        t.drawTransparentImage(dotsImg, OX, OY)
        // energy cores blink
        if (Math.floor(animT * 4) % 2 == 0)
            for (let y = 0; y < MH; y++)
                for (let x = 0; x < MW; x++)
                    if (dots[y * MW + x] == 2) t.fillRect(OX + x * CS + 1, OY + y * CS + 1, 4, 4, 13)
        if (gemT > 0 && (gemT > 2 || Math.floor(gemT * 8) % 2 == 0)) t.drawTransparentImage(gemImg, OX + 10 * CS + 1, OY + 11 * CS + 1)

        // bugs
        if (state != 3 && !(state == 2 && stateT < 1.0)) {
            for (const g of bugs) {
                const x = sxOf(g) - 3
                const y = syOf(g) - 3 + (g.st == ST_HOUSE ? Math.floor(Math.sin(animT * 6 + g.id) * 1.5) : 0)
                const fr = Math.floor(animT * 6) % 2
                if (g.st == ST_EATEN) {
                    // just the eyes travel home
                } else if (g.fright) {
                    const ending = frightT < 2 && Math.floor(frightT * 6) % 2 == 0
                    t.drawTransparentImage(scaredImg[(ending ? 2 : 0) + fr], x, y)
                    continue
                } else t.drawTransparentImage(bugImg[g.id * 2 + fr], x, y)
                // eyes look where the bug is heading
                const d = g.dir < 0 ? 2 : g.dir
                t.fillRect(x + 1, y + 2, 2, 2, 1); t.fillRect(x + 4, y + 2, 2, 2, 1)
                t.setPixel(x + 1 + (DX[d] > 0 ? 1 : 0), y + 2 + (DY[d] > 0 ? 1 : 0), 8)
                t.setPixel(x + 4 + (DX[d] > 0 ? 1 : 0), y + 2 + (DY[d] > 0 ? 1 : 0), 8)
            }
        }

        // Munch
        if (state == 2 && stateT < 1.0) {
            const r = Math.floor(stateT * 4)
            if (r > 0) t.fillCircle(sxOf(pl), syOf(pl), r, 6)
        } else if (freezeT <= 0 || popS == "") {
            const m = state == 1 ? [0, 1, 2, 1][Math.floor(mouthT * 14) % 4] : 0
            const d = pl.dir < 0 ? 1 : pl.dir
            t.drawTransparentImage(munchImg[d * 3 + m], sxOf(pl) - 3, syOf(pl) - 3)
        }
        if (freezeT > 0 && popS != "") t.print(popS, popX - popS.length * 3, popY - 2, 9, image.font5)
        if (freezeT <= 0) popS = ""

        if (state == 0) {
            const s0 = level > 1 ? "LEVEL " + level : "READY!"
            OS.shadow(t, s0, OX + 63 - s0.length * 3, OY + 11 * CS, 5, 15, image.font5)
            OS.shadow(t, MNAME[maze], OX + 63 - MNAME[maze].length * 3, OY + 13 * CS + 1, OS.rd(WALL_EDGE, maze), 15, image.font5)
        }

        // side panel
        const x = 130
        OS.panel(t, x - 3, 0, 33, 120, 12, OS.rd(WALL_EDGE, maze), 15)
        t.fillRect(x - 1, 2, 29, 20, 15)
        t.print("SCORE", x, 4, 1, image.font5)
        t.print("" + score, x, 13, 5, image.font5)
        t.fillRect(x - 1, 23, 29, 20, 15)
        t.print("HIGH", x, 25, 1, image.font5)
        t.print("" + Math.max(best, score), x, 34, 5, image.font5)
        t.fillRect(x - 1, 44, 29, 18, 15)
        t.print("LEVEL", x, 46, 1, image.font5)
        t.print("" + level, x, 54, 9, image.font5)
        for (let i = 0; i < Math.min(lives, 4); i++) t.drawTransparentImage(lifeImg, x + i * 7, 64)
        // bug roster
        const names = ["BRUTE", "SNEAK", "FLANK", "SHY"]
        for (let i = 0; i < 4; i++) {
            t.drawTransparentImage(bugImg[i * 2], x, 78 + i * 9)
            t.print(names[i].substr(0, 3), x + 9, 79 + i * 9, 11, image.font5)
        }
        if (state == 4) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 5)
    }

    export function start() {
        scene.setBackgroundColor(15)
        OS.onSave(function () {
            OS.saveLabel = "LEVEL " + level
            return [level, score, Math.max(0, lives)]
        })
        buildAssets()
        pl = new Actor(-1)
        bugs = []
        for (let i = 0; i < 4; i++) bugs.push(new Actor(i))
        newGame()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 4) newGame() })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 4) OS.toMenu() })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        return img`
8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8
8 f f f f f f f f f f f f f f f f f f f f f f 8
8 f f f f f f f f f f f f f f f f f f d d d f 8
8 f f f f f f f f f f f f f f f f f f d d d f 8
8 f f f f f f f f f f f f f f f f f f d d d f 8
8 f f f f 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f f f f 8
8 f f f f 8 f f f f f f f f f f f f f f f f f 8
8 f f f f 8 f f f f f f f f f f f f f f f f f 8
8 f f f f 8 f f f f f f f f f f f f f f f f f 8
8 f f f f 8 f f d f d f d f d f d f f f f f f 8
8 f f f f 8 f f f f f f f f f f f f f f f f f 8
8 f f f f 8 f f f f f f f f f f f f 8 f f f f 8
8 f f f f 8 f f f f f f 2 2 2 2 2 f 8 f f f f 8
8 f f f f f f f f f f f 2 1 2 1 2 f 8 f f f f 8
8 f f 6 6 6 6 6 f f f f 2 2 2 2 2 f 8 f f f f 8
8 f f 6 6 6 1 6 f f f f 2 2 2 2 2 f 8 f f f f 8
8 f f 6 6 6 6 f f f f f f f f f f f 8 f f f f 8
8 f f 6 6 6 6 f f f f f f f f f f f 8 f f f f 8
8 f f 6 6 6 6 6 f f 8 8 8 8 8 8 8 8 8 f f f f 8
8 f f f f f f f f f f f f f f f f f f f f f f 8
8 f f f f f f f f f f f f f f f f f f f f f f 8
8 f f f f f f f f f f f f f f f f f f f f f f 8
8 f f f f f f f f f f f f f f f f f f f f f f 8
8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8
        `
    }

    OS.register(3, "MAZE MUNCH", "Maze chase, 6 mazes", "ARCADE", start, icon,
        "D-PAD=STEER (EARLY);PELLETS=EAT THEM ALL;BIG CORE=BUGS TURN BLUE;BLUE BUG=200-1600;GEM=BONUS POINTS;TUNNEL=WRAPS AROUND;BRUTE=HUNTS YOU;SNEAK=CUTS YOU OFF;FLANK=PINCERS;SHY=KEEPS AWAY;10K PTS=EXTRA LIFE")
}
