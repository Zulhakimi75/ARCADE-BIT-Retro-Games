// ============================================================
//  BIT-OS  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 2 - six games, sized to fit a micro:bit V2 (checked with a real
//  micro:bit build: about 27-30 KB of flash left free)
//   BLOCK DROP   falling blocks
//   FIST CLASH   1-on-1 fighter
//   IRON STORM   run-and-gun
//   NIGHT HUNTER gothic action
//   CRYSTAL SAGA turn-based RPG
//   DASH RUSH    high-speed runner
//
//  HOW IT WORKS
//   Every game is a self-contained module that registers itself with
//   OS.register(). Picking a game stores its id in flash and resets the
//   board, so the chosen game boots with ALL of the RAM to itself and
//   nothing is built for games that are not running. Remove any game's
//   namespace block and the console still works (that is how the
//   smaller micro:bit volumes are made).
//
//  MENU          D-pad choose (past the edge = next page), A play
//  IN ANY GAME   hold A + B (0.6 s) to pause: A resume, B home
//                or press MENU: the red X card exits to the BIT-OS menu
//  High scores are saved per game.
// ============================================================

namespace OS {
    // ---------- game registry ----------
    export class Game {
        id: number
        name: string
        desc: string
        tag: string
        start: () => void
        icon: () => Image
        constructor(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image) {
            this.id = id; this.name = name; this.desc = desc; this.tag = tag; this.start = start; this.icon = icon
        }
    }
    export const games: Game[] = []

    // called once by each game module (at the end of its namespace)
    export function register(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image) {
        games.push(new Game(id, name, desc, tag, start, icon))
    }

    function indexOfId(id: number): number {
        for (let i = 0; i < games.length; i++) if (games[i].id == id) return i
        return -1
    }

    // frame timer on the global clock (game.runtime() restarts per scene)
    export class Clock {
        last: number
        constructor() { this.last = control.millis() }
        tick(max: number): number {
            const now = control.millis()
            const dt = Math.max(0, Math.min(max, (now - this.last) / 1000))
            this.last = now
            return dt
        }
    }

    export function flipped(src: Image): Image {
        const c = src.clone()
        c.flipX()
        return c
    }

    // read-only number tables are stored as hex buffers in flash (int16, little endian):
    // no start-up code and no RAM, unlike array literals which are built element by element
    export function rd(b: Buffer, i: number): number {
        return b.getNumber(NumberFormat.Int16LE, i << 1)
    }
    export function rdf(b: Buffer, i: number): number {
        return b.getNumber(NumberFormat.Int16LE, i << 1) / 1000
    }

    export function sgn(v: number): number {
        return v > 0 ? 1 : (v < 0 ? -1 : 0)
    }
    const KEY_LAUNCH = "os_launch"
    const KEY_SEL = "os_sel"

    // ---------- shared services ----------
    export function hiScore(id: number): number {
        const k = "hs" + id
        return settings.exists(k) ? settings.readNumber(k) : 0
    }

    // returns true when this is a new record (only writes flash when it is)
    export function submitScore(id: number, score: number): boolean {
        if (score > hiScore(id)) {
            settings.writeNumber("hs" + id, score)
            return true
        }
        return false
    }

    export function launch(id: number) {
        settings.writeNumber(KEY_SEL, id)        // remembered as a game id, so pages can change
        settings.writeNumber(KEY_LAUNCH, id)
        control.reset()
    }

    export function toMenu() {
        control.reset()
    }

    // short non-blocking beep, rate limited so it can never flood the scheduler
    let lastBlip = 0
    export function blip(freq: number, ms: number) {
        const now = control.millis()
        if (now - lastBlip < 45) return
        lastBlip = now
        control.runInParallel(function () { music.playTone(freq, ms) })
    }

    export function center(t: Image, s: string, y: number, c: number, f: image.Font) {
        t.print(s, 80 - ((s.length * f.charWidth) >> 1), y, c, f)
    }

    // image from rows of hex digits ('.' = transparent)
    export function pic(rows: string[]): Image {
        const w = rows[0].length
        const im = image.create(w, rows.length)
        for (let y = 0; y < rows.length; y++) {
            const r = rows[y]
            for (let x = 0; x < w; x++) {
                const ch = r.charAt(x)
                if (ch != "." && ch != "") im.setPixel(x, y, "0123456789abcdef".indexOf(ch))
            }
        }
        return im
    }

    // standard end-of-game card; returns nothing, games call it from their renderer
    export function endCard(t: Image, title: string, score: number, best: number, isNew: boolean,
        bg: number, fg: number, accent: number) {
        t.fillRect(20, 30, 120, 60, bg)
        t.drawRect(20, 30, 120, 60, fg)
        t.drawRect(22, 32, 116, 56, accent)
        center(t, title, 37, accent, image.font8)
        center(t, "SCORE " + score, 51, fg, image.font5)
        center(t, isNew ? "NEW RECORD!" : "BEST " + best, 60, isNew ? accent : fg, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) center(t, "A RETRY   B MENU", 76, fg, image.font5)
    }

    // ---------- in-game pause screen ----------
    // Hold A + B for 0.6 s (or pick "HOME" in the MENU-button system menu).
    // The game is frozen with game.pushScene(), so nothing keeps running
    // behind the overlay, and A resumes exactly where you left off.
    let exitHeld = 0
    let exitLast = 0
    let hintLeft = 4
    let paused = false
    let pauseBg: Image = null
    let pauseT = 0
    let curGame = 0

    function resumeGame() {
        if (!paused) return
        paused = false
        exitHeld = 0
        game.popScene()
        exitLast = control.millis()
    }

    function openPause() {
        if (paused) return
        paused = true
        exitHeld = 0
        // snapshot the frozen frame and dim it once (checkerboard), not every frame
        pauseBg = screen.clone()
        for (let y = 0; y < 120; y++)
            for (let x = y & 1; x < 160; x += 2) pauseBg.setPixel(x, y, 15)
        game.pushScene()
        pauseT = 0
        let pl = control.millis()
        controller.A.onEvent(ControllerButtonEvent.Pressed, resumeGame)
        controller.B.onEvent(ControllerButtonEvent.Pressed, toMenu)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, resumeGame)
        game.onUpdate(function () {
            const now = control.millis()
            pauseT += (now - pl) / 1000
            pl = now
        })
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            t.drawImage(pauseBg, 0, 0)
            t.fillRect(28, 30, 104, 60, 15)
            t.drawRect(28, 30, 104, 60, 1)
            t.drawRect(30, 32, 100, 56, 2)
            center(t, "PAUSED", 37, 1, image.font8)
            center(t, games[curGame].name, 49, 2, image.font5)
            const blink = Math.floor(pauseT * 3) % 2 == 0
            t.print((blink ? ">" : " ") + " A  RESUME", 44, 62, 1, image.font5)
            t.print((blink ? ">" : " ") + " B  HOME", 44, 74, 1, image.font5)
        })
    }

    // ---------- MENU button: Arcade's own card menu, but the X exits the game ----------
    // The built-in menu's CLOSE card can't be changed, so in games we open the
    // same PauseMenu ourselves with our own card list. B / MENU still resume.
    let gameMenu: scene.systemMenu.PauseMenu = null

    function buildGameMenu(): scene.systemMenu.MenuOption[] {
        const opts = scene.systemMenu.buildOptionList()
        opts.pop()      // the stock CLOSE card
        opts.push(new scene.systemMenu.MenuOption(scene.systemMenu.CLOSE_MENU_ICON,
            function () { return "EXIT TO BIT-OS" }, toMenu))
        return opts
    }

    function closeGameMenu() {
        if (!gameMenu) return
        gameMenu.dispose()
        gameMenu = null
        controller._setUserEventsEnabled(true)
        game.popScene()
        exitHeld = 0
        exitLast = control.millis()
    }

    function showGameMenu() {
        if (gameMenu || paused) return
        game.pushScene()
        gameMenu = new scene.systemMenu.PauseMenu(buildGameMenu)
        gameMenu.show()
        // show() points B and MENU at the built-in closeMenu(), which only knows
        // the built-in menu; point them at ours so they resume the game
        controller.B.onEvent(SYSTEM_KEY_DOWN, closeGameMenu)
        controller.menu.onEvent(SYSTEM_KEY_DOWN, closeGameMenu)
    }

    function installExit() {
        exitLast = control.millis()
        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - exitLast) / 1000))
            exitLast = now
            if (hintLeft > 0) hintLeft -= dt
            if (controller.A.isPressed() && controller.B.isPressed()) {
                exitHeld += dt
                if (exitHeld >= 0.6) openPause()
            } else exitHeld = 0
        })
        // MENU button opens the card menu whose X exits to BIT-OS
        controller.menu.onEvent(ControllerButtonEvent.Pressed, showGameMenu)
        // first seconds of every game: tell the player how to get out
        scene.createRenderable(1000, function (t: Image, c: scene.Camera) {
            if (hintLeft <= 0 || paused) return
            if (hintLeft < 0.5 && Math.floor(hintLeft * 10) % 2 == 0) return
            t.fillRect(0, 111, 160, 9, 15)
            center(t, "HOLD A+B: PAUSE / HOME", 113, 1, image.font5)
        })
    }

    // ---------- boot ----------
    export function boot() {
        const id = settings.exists(KEY_LAUNCH) ? settings.readNumber(KEY_LAUNCH) : -1
        const gi = indexOfId(id)
        if (gi >= 0) {
            settings.remove(KEY_LAUNCH)     // removed first: a crash always lands back in the menu
            curGame = gi
            installExit()
            games[gi].start()
        } else {
            menu()
        }
    }

    // menu state lives at namespace level: MakeCode's compiler crashes
    // ("calling non-function") when a button handler calls a function that
    // was declared inside another function, so nothing here is nested.
    let sel = 0
    let icons: Image[] = []
    let his: number[] = []
    let sx: number[] = []
    let sy: number[] = []
    let sv: number[] = []
    let t = 0                    // time since boot
    let bootDone = false
    let launching = -1           // -1 or launch progress 0..1
    let last = 0
    let slide = 0                // page-turn animation offset (-1..1)

    // sel is an index into games[]; 6 tiles per page, moving past a side edge turns the page
    function menuMove(dc: number, dr: number) {
        if (!bootDone || launching >= 0) return
        const n = games.length
        const pages = Math.idiv(n + 5, 6)
        let page = Math.idiv(sel, 6)
        let c = (sel % 6) % 3 + dc
        let r = Math.idiv(sel % 6, 3)
        if (c < 0) { c = 2; if (pages > 1) { page = (page + pages - 1) % pages; slide = -1 } }
        else if (c > 2) { c = 0; if (pages > 1) { page = (page + 1) % pages; slide = 1 } }
        if (dr != 0) r = 1 - r
        let ni = page * 6 + r * 3 + c
        if (ni >= n) ni = n - 1                  // empty slot: snap to the last game
        sel = ni
        blip(880, 25)
    }

    function menu() {
        scene.setBackgroundColor(15)
        sel = indexOfId(settings.exists(KEY_SEL) ? settings.readNumber(KEY_SEL) : -1)
        if (sel < 0) sel = 0
        for (let i = 0; i < games.length; i++) {
            icons.push(games[i].icon())
            his.push(hiScore(games[i].id))
        }
        for (let i = 0; i < 36; i++) {
            sx.push(randint(0, 159))
            sy.push(randint(12, 97))
            sv.push(randint(6, 30))
        }
        last = control.millis()

        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { menuMove(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { menuMove(1, 0) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { menuMove(0, -1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { menuMove(0, 1) })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (!bootDone) { t = 1.2; return }
            if (launching < 0) {
                launching = 0
                music.powerUp.play()
            }
        })

        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
            last = now
            t += dt
            if (t >= 1.2) bootDone = true
            slide -= OS.sgn(slide) * Math.min(Math.abs(slide), dt * 6)
            for (let i = 0; i < sx.length; i++) {
                sx[i] -= sv[i] * dt
                if (sx[i] < 0) { sx[i] += 160; sy[i] = randint(12, 97) }
            }
            if (launching >= 0) {
                launching += dt / 0.45
                if (launching >= 1) launch(games[sel].id)
            }
        })

        scene.createRenderable(0, function (s: Image, cam: scene.Camera) {
            // boot splash
            if (!bootDone) {
                s.fill(15)
                const p = Math.min(1, t / 1.0)
                center(s, "BIT-OS", 44, 1, image.font8)
                center(s, games.length + " GAMES IN 1", 56, 11, image.font5)
                s.drawRect(40, 70, 80, 6, 11)
                s.fillRect(42, 72, Math.floor(76 * p), 2, 5)
                return
            }
            for (let i = 0; i < sx.length; i++) s.setPixel(Math.floor(sx[i]), sy[i], sv[i] > 20 ? 1 : 12)

            // top bar
            s.fillRect(0, 0, 160, 11, 12)
            s.drawLine(0, 11, 159, 11, 11)
            s.print("BIT-OS", 4, 3, 1, image.font5)
            const pages = Math.idiv(games.length + 5, 6)
            s.print("SELECT GAME", 52, 3, 11, image.font5)
            for (let p = 0; p < pages; p++) s.fillRect(130 + p * 6, 4, 4, 4, p == Math.idiv(sel, 6) ? 5 : 11)

            // tiles
            const page = Math.idiv(sel, 6)
            const shift = Math.floor(slide * 160)
            for (let k = 0; k < 6; k++) {
                const i = page * 6 + k
                if (i >= games.length) break
                const c = k % 3
                const r = Math.idiv(k, 3)
                let x = 8 + c * 50 + shift
                let y = 16 + r * 41
                const on = i == sel
                if (on) y -= Math.floor(Math.abs(Math.sin(t * 6)) * 2)
                s.fillRect(x, y, 44, 37, on ? 8 : 12)
                const border = on ? (Math.floor(t * 8) % 2 == 0 ? 5 : 4) : 11
                s.drawRect(x, y, 44, 37, border)
                if (on) s.drawRect(x - 1, y - 1, 46, 39, border)
                s.drawTransparentImage(icons[i], x + 10, y + 3)
                const tag = games[i].tag
                s.print(tag, x + 22 - tag.length * 3, y + 29, on ? 1 : 11, image.font5)
            }

            // info panel
            s.fillRect(0, 99, 160, 21, 12)
            s.drawLine(0, 99, 159, 99, 11)
            s.print(games[sel].name, 4, 101, 1, image.font8)
            s.print(games[sel].desc, 4, 112, 11, image.font5)
            const hs = "HI " + his[sel]
            s.print(hs, 156 - hs.length * 6, 102, 5, image.font5)
            if (Math.floor(t * 2.5) % 2 == 0) s.print("A:PLAY", 120, 112, 7, image.font5)

            // launch transition: tile zooms to full screen
            if (launching >= 0) {
                const c = (sel % 6) % 3
                const r = Math.idiv(sel % 6, 3)
                const k = Math.min(1, launching)
                const x0 = (8 + c * 50) * (1 - k)
                const y0 = (16 + r * 41) * (1 - k)
                const w = 44 + (160 - 44) * k
                const h = 37 + (120 - 37) * k
                s.fillRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 15)
                s.drawRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 5)
                if (k > 0.6) center(s, "LOADING " + games[sel].name, 56, 1, image.font5)
            }
        })
    }
}

// ============================================================
//  GAME 5: BLOCK DROP - falling-block puzzle
//   Left/Right move (auto-repeat), Down soft drop, Up hard drop
//   A rotate, B hold piece
//
//  Modern rules: 7-bag randomiser, ghost piece, hold, 3-piece preview,
//  wall kicks, 0.5 s lock delay with move-reset (max 15), DAS/ARR,
//  guideline gravity curve and scoring (100/300/500/800 x level).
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
            const im = image.create(CS, CS)
            im.fill(c)
            im.drawLine(0, 0, CS - 2, 0, 1)
            im.drawLine(0, 0, 0, CS - 2, 1)
            im.drawLine(1, CS - 1, CS - 1, CS - 1, 12)
            im.drawLine(CS - 1, 1, CS - 1, CS - 1, 12)
            cellImg.push(im)
            const mi = image.create(4, 4)
            mi.fill(c)
            mi.setPixel(0, 0, 1)
            mi.setPixel(3, 3, 12)
            miniImg.push(mi)
        }
        // static frame
        bg = image.create(160, 120)
        bg.fill(15)
        for (let y = 0; y < 120; y += 4) for (let x = (y >> 2) % 2 * 2; x < 160; x += 4) bg.setPixel(x, y, 12)
        bg.fillRect(WX - 3, WY - 3, BW * CS + 6, BH * CS + 6, 11)
        bg.fillRect(WX - 2, WY - 2, BW * CS + 4, BH * CS + 4, 12)
        bg.fillRect(WX, WY, BW * CS, BH * CS, 15)
        for (let x = 1; x < BW; x++) for (let y = 0; y < BH; y++) bg.setPixel(WX + x * CS, WY + y * CS + 2, 12)
        panel(4, 10, 44, 28, "HOLD")
        panel(112, 10, 44, 56, "NEXT")
        panel(4, 48, 44, 62, "")
        bg.print("SCORE", 8, 52, 11, image.font5)
        bg.print("LEVEL", 8, 72, 11, image.font5)
        bg.print("LINES", 8, 92, 11, image.font5)
        bg.print("BEST", 116, 74, 11, image.font5)
        board = Buffer.create(BW * BH)
    }

    function panel(x: number, y: number, w: number, h: number, label: string) {
        bg.fillRect(x, y, w, h, 15)
        bg.drawRect(x, y, w, h, 11)
        if (label != "") bg.print(label, x + 4, y + 3, 1, image.font5)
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
        if (fits(cur, rot, cx + dx, cy)) { cx += dx; touched(); return true }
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
                OS.blip(700, 20)
                return
            }
        }
    }

    function lockPiece() {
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
            score += [0, 100, 300, 500, 800][n] * level + Math.max(0, combo) * 50 * level
            lines += n
            level = Math.idiv(lines, 10) + 1
            clearT = 0.28
            msg = ["", "SINGLE", "DOUBLE", "TRIPLE", "QUAD!"][n]
            if (combo > 0) msg = msg + " x" + (combo + 1)
            msgT = 1.2
            if (n == 4) music.powerUp.play()
            else music.baDing.play()
        } else {
            combo = -1
            OS.blip(180, 30)
            takeNext()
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

    function newGame() {
        board.fill(0)
        bag = []
        queue = [nextFromBag(), nextFromBag(), nextFromBag()]
        hold = -1
        score = 0
        lines = 0
        level = 1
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
        if (msgT > 0) t.print(msg, WX + 25 - msg.length * 3, WY + 40, Math.floor(msgT * 10) % 2 == 0 ? 5 : 1, image.font5)
        if (over) OS.endCard(t, "TOP OUT", score, best, isNew, 15, 1, 10)
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildAssets()
        newGame()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (over) { newGame(); return }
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

    OS.register(4, "BLOCK DROP", "Falling blocks", "PUZZLE", start, icon)
}

// ============================================================
//  GAME 8: FIST CLASH - 1-on-1 fighting
//   Left/Right walk (hold AWAY from the opponent to block)
//   Up jump, Down crouch, A punch, B kick
//   Crouch + A low punch, Crouch + B sweep (knockdown), air A/B
//   KI BLAST      Down, Down-Forward, Forward + A
//   RISING STRIKE Forward, Down, Down-Forward + A  (anti-air, invincible start)
//   Best of 3 rounds, beat 4 rivals to become champion.
//
//  Tech: fighters are drawn from ~12 rectangles per pose (no sprite
//  sheets), so palettes are free and memory stays tiny; frame data
//  (startup/active/recovery, hit/hurt boxes) lives in flat tables;
//  motion inputs are read from a short timestamped direction buffer.
// ============================================================
namespace Fist {
    const FLOOR = 104
    const GRAV = 820
    const ST_IDLE = 0
    const ST_JUMP = 1
    const ST_ATTACK = 2
    const ST_HIT = 3
    const ST_BLOCK = 4
    const ST_DOWN = 5
    const ST_KO = 6
    const ST_WIN = 7
    // moves: 0 jab, 1 kick, 2 low punch, 3 sweep, 4 air kick, 5 air punch, 6 ki blast, 7 rising strike
    const MV_START = hex`320064003200780032003c00c8001400`
    const MV_ACTIVE = hex`50006400500078009001900132001801`
    const MV_REC = hex`7800dc0078002c01000000005e01c201`
    const MV_DMG = hex`06000a0005000900090007000c000e00`
    const MV_X0 = hex`08000800080006000400040000000200`
    const MV_X1 = hex`16001b0015001a001400130000000e00`
    const MV_Y0 = hex`e1ffe8fff2fffaffeeffe8ff0000d2ff`
    const MV_Y1 = hex`e7fff1fff9fffffffafff4ff0000f6ff`
    const MV_LOW = hex`00000000010001000000000000000000`
    const MV_AIR = hex`00000000000000000100010000000000`
    const MV_KD = hex`00000000000001000000000000000100`
    const MV_STUN = hex`dc004001dc00f4014001180190015802`
    const MV_PUSH = hex`3200500028003c003c0032005a002800`
    // roster: name, gi, belt, skin, hair, hp, skill
    const NAMES = ["KAI", "RAZA", "TORA", "VEX", "KAGE"]
    const GI = hex`0100020006000a000f00`
    const BELT = hex`0f000f0005000f000200`
    const SKIN = hex`0d000e000d000d000d00`
    const HAIR = hex`0f000f00040001000c00`
    const MAXHP = hex`6400640069006e008200`

    class Fighter {
        def: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hit: boolean; stun: number
        crouch: boolean; back: boolean; cpu: boolean; wins: number; flash: number; projCd: number; walkT: number
        inDir: number; aiT: number; aiHold: number
        constructor(def: number, cpu: boolean) {
            this.def = def; this.cpu = cpu; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = OS.rd(MAXHP, def); this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hit = false; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.projCd = 0; this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0
        }
    }
    class Ball {
        x: number; y: number; vx: number; owner: Fighter; alive: boolean
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.owner = null; this.alive = false }
    }

    let bg: Image = null
    let p1: Fighter = null
    let p2: Fighter = null
    let balls: Ball[] = []
    let clock: OS.Clock = null
    let ladder = 1
    let round = 1
    let rstate = 0          // 0 intro, 1 fight, 2 ko, 3 match result, 4 game over / champion
    let rT = 0
    let timer = 60
    let score = 0
    let best = 0
    let isNew = false
    let champion = false
    let shake = 0
    let sparkX = 0
    let sparkY = 0
    let sparkT = 0
    let banner = ""
    let aEdge = false
    let bEdge = false
    let upEdge = false
    // direction history for motion inputs (numpad notation relative to facing)
    const hDir: number[] = [5, 5, 5, 5, 5, 5, 5, 5]
    const hTime: number[] = [0, 0, 0, 0, 0, 0, 0, 0]
    let lastDir = 5

    // ---------- stage ----------
    function buildStage() {
        bg = image.create(160, 120)
        const bands = [12, 12, 10, 10, 3, 3, 4]
        for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 11, 160, 11, bands[i])
        bg.fillCircle(118, 70, 12, 5)
        bg.fillRect(0, 74, 160, 26, 4)
        // skyline
        let x = 0
        let s = 7
        while (x < 160) {
            s = (s * 37 + 11) % 101
            const w = 10 + s % 14
            const h = 18 + (s * 3) % 30
            bg.fillRect(x, 96 - h, w, h, 15)
            for (let wy = 96 - h + 3; wy < 92; wy += 5)
                for (let wx = x + 2; wx < x + w - 2; wx += 4)
                    if ((wx * 7 + wy * 3 + s) % 5 == 0) bg.fillRect(wx, wy, 2, 2, 5)
            x += w + 1
        }
        bg.fillRect(0, 96, 160, 24, 14)
        for (let y = 98; y < 120; y += 4) bg.drawLine(0, y, 159, y, 13)
        for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 12, 96, 80 + (k - 4) * 40, 119, 13)
    }

    // ---------- round flow ----------
    function resetRound() {
        p1.x = 50; p2.x = 110; p1.y = FLOOR; p2.y = FLOOR
        p1.vx = 0; p1.vy = 0; p2.vx = 0; p2.vy = 0
        p1.hp = OS.rd(MAXHP, p1.def); p1.disp = p1.hp; p2.hp = OS.rd(MAXHP, p2.def); p2.disp = p2.hp
        p1.state = ST_IDLE; p2.state = ST_IDLE; p1.move = -1; p2.move = -1
        p1.face = 1; p2.face = -1
        for (const b of balls) b.alive = false
        timer = 60
        rstate = 0
        rT = 2.2
    }
    function newMatch() {
        p2 = new Fighter(ladder, true)
        p1.wins = 0
        round = 1
        resetRound()
    }
    function newGame() {
        p1 = new Fighter(0, false)
        ladder = 1
        score = 0
        isNew = false
        champion = false
        best = OS.hiScore(7)
        newMatch()
    }
    function endRound(winner: Fighter) {
        rstate = 2
        rT = 2.6
        if (winner) {
            winner.wins++
            if (winner == p1) {
                score += 1000 + Math.ceil(timer) * 20 + (p1.hp == OS.rd(MAXHP, p1.def) ? 2000 : 0)
                banner = p1.hp == OS.rd(MAXHP, p1.def) ? "PERFECT!" : "YOU WIN"
            } else banner = "YOU LOSE"
            const loser = winner == p1 ? p2 : p1
            if (loser.hp <= 0) { loser.state = ST_KO; loser.vy = -160; loser.vx = -loser.face * 70; banner = "K.O.  " + banner }
            winner.state = ST_WIN
            winner.move = -1
        } else banner = "TIME - DRAW"
        music.bigCrash.play()
    }
    function afterRound() {
        if (p1.wins >= 2) {
            ladder++
            if (ladder >= NAMES.length) { champion = true; finish() }
            else newMatch()
        } else if (p2.wins >= 2 || round >= 5) finish()
        else { round++; resetRound() }
    }
    function finish() {
        rstate = 4
        isNew = OS.submitScore(7, score)
        best = OS.hiScore(7)
        if (champion) music.powerUp.play()
    }

    // ---------- moves ----------
    function startMove(f: Fighter, m: number) {
        if (m == 6 && f.projCd > 0) m = 0
        f.state = ST_ATTACK
        f.move = m
        f.t = 0
        f.hit = false
        if (m == 7) { f.vy = -250; f.vx = f.face * 35 }
        if (m < 4 || m >= 6) { if (m != 7) f.vx = 0 }
        OS.blip(m == 1 || m == 3 ? 180 : 260, 20)
    }

    function canAct(f: Fighter): boolean {
        return f.state == ST_IDLE || f.state == ST_JUMP
    }

    function invincible(f: Fighter): boolean {
        return f.state == ST_KO || f.state == ST_DOWN || (f.state == ST_ATTACK && f.move == 7 && f.t < 0.15)
    }

    function applyHit(att: Fighter, tgt: Fighter, m: number, hx: number, hy: number) {
        const blocking = tgt.back && (tgt.state == ST_IDLE || tgt.state == ST_BLOCK) && tgt.y >= FLOOR - 0.5 &&
            !(OS.rd(MV_LOW, m) && !tgt.crouch) && !(OS.rd(MV_AIR, m) && tgt.crouch)
        sparkX = hx; sparkY = hy; sparkT = 0.12
        const push = OS.rd(MV_PUSH, m)
        if (blocking) {
            tgt.state = ST_BLOCK
            tgt.stun = 0.18
            tgt.vx = -tgt.face * push * 0.6
            if (m == 6) tgt.hp = Math.max(1, tgt.hp - 2)
            OS.blip(400, 20)
        } else {
            const scaled = tgt.state == ST_HIT ? Math.ceil(OS.rd(MV_DMG, m) * 0.8) : OS.rd(MV_DMG, m)
            tgt.hp = Math.max(0, tgt.hp - scaled)
            tgt.flash = 0.1
            tgt.stun = OS.rdf(MV_STUN, m)
            tgt.move = -1
            if (att == p1) score += scaled * 10
            if (OS.rd(MV_KD, m) || tgt.y < FLOOR - 1) { tgt.state = ST_DOWN; tgt.vy = -150; tgt.vx = -tgt.face * push; tgt.stun = 0.9 }
            else { tgt.state = ST_HIT; tgt.vx = -tgt.face * push }
            if (OS.rd(MV_DMG, m) >= 10) shake = 0.15
            music.smallCrash.play()
        }
        // pushback against the wall moves the attacker instead
        if ((tgt.x < 14 || tgt.x > 146) && att.y >= FLOOR - 1) att.vx = att.face * -push * 0.7
        if (tgt.hp <= 0 && rstate == 1) endRound(att)
    }

    function checkHit(f: Fighter, o: Fighter) {
        if (f.state != ST_ATTACK || f.hit || f.move == 6) return
        const m = f.move
        const st = OS.rdf(MV_START, m)
        if (f.t < st || (OS.rdf(MV_ACTIVE, m) > 0 && f.t > st + OS.rdf(MV_ACTIVE, m) && !OS.rd(MV_AIR, m))) return
        const ax0 = f.face > 0 ? f.x + OS.rd(MV_X0, m) : f.x - OS.rd(MV_X1, m)
        const ax1 = f.face > 0 ? f.x + OS.rd(MV_X1, m) : f.x - OS.rd(MV_X0, m)
        const ay0 = f.y + OS.rd(MV_Y0, m)
        const ay1 = f.y + OS.rd(MV_Y1, m)
        const top = o.crouch && o.state != ST_JUMP ? -20 : -36
        if (invincible(o)) return
        if (ax1 < o.x - 7 || ax0 > o.x + 7 || ay1 < o.y + top || ay0 > o.y) return
        f.hit = true
        applyHit(f, o, m, (Math.max(ax0, o.x - 7) + Math.min(ax1, o.x + 7)) / 2, (ay0 + ay1) / 2)
    }

    // ---------- physics / state ----------
    function stepFighter(f: Fighter, o: Fighter, dt: number) {
        if (f.flash > 0) f.flash -= dt
        if (f.projCd > 0) f.projCd -= dt
        f.disp += (f.hp - f.disp) * Math.min(1, dt * 2)
        const onGround = f.y >= FLOOR - 0.5
        if (f.state == ST_IDLE && onGround) {
            f.face = o.x > f.x ? 1 : -1
            const sp = f.inDir > 0 ? 52 : 42
            f.vx = f.crouch ? 0 : f.inDir * f.face * sp
            if (f.inDir != 0 && !f.crouch) f.walkT += dt
        } else if (f.state == ST_HIT || f.state == ST_BLOCK) {
            f.stun -= dt
            f.vx *= 0.85
            if (f.stun <= 0) f.state = ST_IDLE
        } else if (f.state == ST_DOWN) {
            f.stun -= dt
            if (onGround) f.vx *= 0.8
            if (f.stun <= 0 && onGround) f.state = ST_IDLE
        } else if (f.state == ST_ATTACK) {
            f.t += dt
            const m = f.move
            if (m == 6 && f.t >= OS.rdf(MV_START, 6) && f.projCd <= 0) {
                for (const b of balls) if (!b.alive) {
                    b.alive = true; b.owner = f; b.x = f.x + f.face * 14; b.y = f.y - 26; b.vx = f.face * 95
                    f.projCd = 1.2
                    break
                }
            }
            if (OS.rd(MV_AIR, m)) { if (onGround && f.t > 0.05) { f.state = ST_IDLE; f.move = -1 } }
            else if (f.t >= OS.rdf(MV_START, m) + OS.rdf(MV_ACTIVE, m) + OS.rdf(MV_REC, m) && (onGround || m != 7)) { f.state = onGround ? ST_IDLE : ST_JUMP; f.move = -1 }
            if (onGround && m < 4) f.vx *= 0.8
        } else if (f.state == ST_KO || f.state == ST_WIN) {
            if (onGround) f.vx *= 0.8
        } else if (f.state == ST_JUMP && onGround && f.vy >= 0) {
            f.state = ST_IDLE
        }
        // gravity & motion
        if (!onGround || f.vy < 0) {
            f.vy += GRAV * dt
            f.y += f.vy * dt
            if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; if (f.state == ST_JUMP) f.state = ST_IDLE }
        }
        f.x += f.vx * dt
        if (f.x < 10) f.x = 10
        if (f.x > 150) f.x = 150
    }

    function separate() {
        const d = p2.x - p1.x
        if (Math.abs(d) < 16 && Math.abs(p1.y - p2.y) < 30) {
            const push = (16 - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1)
            p1.x = Math.max(10, Math.min(150, p1.x - push))
            p2.x = Math.max(10, Math.min(150, p2.x + push))
        }
    }

    // ---------- input ----------
    function recordDir(d: number) {
        if (d == lastDir) return
        lastDir = d
        for (let i = 7; i > 0; i--) { hDir[i] = hDir[i - 1]; hTime[i] = hTime[i - 1] }
        hDir[0] = d
        hTime[0] = control.millis()
    }
    function hasSeq(a: number, b: number, c: number): boolean {
        const now = control.millis()
        let want = 2
        const seq = [a, b, c]
        for (let i = 0; i < 8 && want >= 0; i++) {
            if (now - hTime[i] > 500) break
            if (hDir[i] == seq[want]) want--
        }
        return want < 0
    }

    function playerInput() {
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const u = controller.up.isPressed()
        const dn = controller.down.isPressed()
        let h = (r ? 1 : 0) - (l ? 1 : 0)
        const fwd = h * p1.face
        recordDir((dn ? 1 : (u ? 7 : 4)) + (fwd > 0 ? 2 : (fwd < 0 ? 0 : 1)))
        p1.inDir = fwd
        p1.back = fwd < 0
        p1.crouch = dn && p1.state != ST_JUMP && p1.y >= FLOOR - 0.5
        if (rstate != 1) { aEdge = false; bEdge = false; upEdge = false; return }
        if (canAct(p1)) {
            const air = p1.y < FLOOR - 0.5
            if (aEdge) {
                if (!air && hasSeq(6, 2, 3)) startMove(p1, 7)
                else if (!air && hasSeq(2, 3, 6)) startMove(p1, 6)
                else startMove(p1, air ? 5 : (p1.crouch ? 2 : 0))
            } else if (bEdge) startMove(p1, air ? 4 : (p1.crouch ? 3 : 1))
            else if (upEdge && !air && p1.state == ST_IDLE) {
                p1.state = ST_JUMP
                p1.vy = -270
                p1.vx = fwd * p1.face * 65
            }
        }
        aEdge = false; bEdge = false; upEdge = false
    }

    // ---------- CPU ----------
    function cpuThink(dt: number) {
        const f = p2
        const o = p1
        const lv = ladder
        f.aiT -= dt
        if (f.aiHold > 0) f.aiHold -= dt
        else { f.back = false; f.crouch = false }
        if (rstate != 1 || !canAct(f) || f.y < FLOOR - 0.5) { if (f.state != ST_IDLE) f.inDir = 0; return }
        // react to an attack in progress
        const dx = Math.abs(o.x - f.x)
        const threat = o.state == ST_ATTACK && o.t < OS.rdf(MV_START, o.move) + OS.rdf(MV_ACTIVE, o.move) && (dx < 36 || o.move == 6)
        if (threat && Math.random() < (0.25 + lv * 0.12) * dt * 12) {
            f.back = true
            f.crouch = OS.rd(MV_LOW, o.move) == 1
            f.inDir = 0
            f.aiHold = 0.35
            return
        }
        if (f.aiT > 0) return
        f.aiT = 0.32 - lv * 0.045 + Math.random() * 0.12
        const r = Math.random()
        f.inDir = 0
        if (o.state == ST_JUMP && dx < 42 && r < 0.2 + lv * 0.1) { startMove(f, 7); return }
        if (dx > 70) {
            if (r < 0.2 + lv * 0.06 && f.projCd <= 0) startMove(f, 6)
            else f.inDir = 1
        } else if (dx > 30) {
            if (r < 0.12) { f.state = ST_JUMP; f.vy = -270; f.vx = f.face * 65 }
            else if (r < 0.65) f.inDir = 1
            else if (r < 0.75 && f.projCd <= 0) startMove(f, 6)
        } else {
            if (r < 0.3) startMove(f, 0)
            else if (r < 0.5) startMove(f, 1)
            else if (r < 0.62) { f.crouch = true; f.aiHold = 0.2; startMove(f, 2) }
            else if (r < 0.72) { f.crouch = true; f.aiHold = 0.3; startMove(f, 3) }
            else if (r < 0.86) f.inDir = -1
            else { f.back = true; f.aiHold = 0.4 }
        }
    }

    // ---------- update ----------
    function update() {
        let dt = clock.tick(0.05)
        if (rstate == 2) dt *= rT > 1.6 ? 0.3 : 1         // slow-motion on the deciding hit
        if (shake > 0) shake -= dt
        if (sparkT > 0) sparkT -= dt
        playerInput()
        cpuThink(dt)
        if (rstate == 0) {
            rT -= dt
            banner = rT > 0.8 ? "ROUND " + round : "FIGHT!"
            if (rT <= 0) { rstate = 1; banner = "" }
        } else if (rstate == 1) {
            timer -= dt
            if (timer <= 0) {
                timer = 0
                endRound(p1.hp > p2.hp ? p1 : (p2.hp > p1.hp ? p2 : null))
            }
        } else if (rstate == 2) {
            rT -= dt
            if (rT <= 0) afterRound()
        }
        if (rstate == 4) return
        stepFighter(p1, p2, dt)
        stepFighter(p2, p1, dt)
        separate()
        if (rstate == 1) { checkHit(p1, p2); checkHit(p2, p1) }
        // projectiles
        for (const b of balls) {
            if (!b.alive) continue
            b.x += b.vx * dt
            if (b.x < -8 || b.x > 168) { b.alive = false; continue }
            for (const o of balls) {
                if (o != b && o.alive && o.owner != b.owner && Math.abs(o.x - b.x) < 8) { o.alive = false; b.alive = false; sparkX = b.x; sparkY = b.y; sparkT = 0.15 }
            }
            if (!b.alive) continue
            const t = b.owner == p1 ? p2 : p1
            if (rstate == 1 && !invincible(t) && Math.abs(t.x - b.x) < 10 && b.y > t.y - (t.crouch ? 20 : 36)) {
                b.alive = false
                applyHit(b.owner, t, 6, b.x, b.y)
            }
        }
    }

    // ---------- drawing ----------
    let sx = 0
    function R(t: Image, f: Fighter, dx: number, dy: number, w: number, h: number, c: number) {
        const x = f.face > 0 ? f.x + dx : f.x - dx - w
        t.fillRect(Math.floor(x) + sx, Math.floor(f.y + dy), w, h, c)
    }

    function drawFighter(t: Image, f: Fighter) {
        const gi = f.flash > 0 ? 1 : OS.rd(GI, f.def)
        const belt = OS.rd(BELT, f.def)
        const skin = f.flash > 0 ? 1 : OS.rd(SKIN, f.def)
        const hair = OS.rd(HAIR, f.def)
        const pants = gi == 15 ? 12 : gi
        // shadow
        t.fillRect(Math.floor(f.x) - 9 + sx, FLOOR, 18, 2, 15)
        if (f.state == ST_KO || (f.state == ST_DOWN && f.y >= FLOOR - 2 && f.vy == 0)) {
            R(t, f, -16, -6, 24, 5, gi); R(t, f, 6, -5, 14, 4, pants); R(t, f, -23, -7, 7, 7, skin); R(t, f, -24, -7, 3, 7, hair)
            return
        }
        const m = f.state == ST_ATTACK ? f.move : -1
        const active = m >= 0 && f.t >= OS.rdf(MV_START, m)
        const crouch = (f.crouch && f.state != ST_JUMP && f.y >= FLOOR - 1) || m == 2 || m == 3
        const air = f.y < FLOOR - 1
        const bob = f.state == ST_IDLE && !crouch ? (Math.floor(control.millis() / 250) % 2) : 0
        const lean = f.state == ST_HIT || f.state == ST_DOWN ? -2 : 0
        const top = crouch ? 8 : 0              // everything above the legs drops when crouching
        // legs
        if (air) {
            R(t, f, -5, -13, 5, 7, pants); R(t, f, 1, -15, 5, 7, pants)
            if (m == 4 && active) { R(t, f, 2, -13, 13, 4, pants); R(t, f, 15, -14, 5, 4, skin) }
        } else if (crouch) {
            R(t, f, -7, -9, 6, 9, pants); R(t, f, 1, -9, 6, 9, pants)
            if (m == 3 && active) { R(t, f, 2, -4, 18, 4, pants); R(t, f, 20, -5, 4, 4, skin) }
        } else if (m == 1) {
            R(t, f, -5, -14, 4, 14, pants)
            if (active) { R(t, f, 0, -22, 18, 5, pants); R(t, f, 18, -23, 6, 5, skin) }
            else R(t, f, 1, -16, 8, 5, pants)
        } else {
            const st = f.inDir != 0 && f.state == ST_IDLE ? Math.floor(f.walkT * 8) % 2 * 3 - 1 : 0
            R(t, f, -6 - st, -14, 4, 14, pants); R(t, f, 2 + st, -14, 4, 14, pants)
            R(t, f, -7 - st, -2, 5, 2, skin); R(t, f, 2 + st, -2, 5, 2, skin)
        }
        // torso, belt, head
        const ty = -28 + top + bob
        R(t, f, -6 + lean, ty, 12, 14, gi)
        R(t, f, -6 + lean, ty + 12, 12, 2, belt)
        R(t, f, -3 + lean * 2, ty - 8, 7, 8, skin)
        R(t, f, -4 + lean * 2, ty - 9, 8, 3, hair)
        R(t, f, -4 + lean * 2, ty - 9, 2, 6, hair)
        R(t, f, 2 + lean * 2, ty - 5, 1, 1, 15)
        // arms
        if (f.state == ST_BLOCK || (f.back && f.state == ST_IDLE && f.stun > 0)) {
            R(t, f, 4, ty + 1, 4, 3, gi); R(t, f, 6, ty - 3, 3, 12, skin)
        } else if (m == 0 || m == 2 || m == 5) {
            if (active) {
                const ay = m == 5 ? ty + 6 : ty + 1
                R(t, f, 4, ay, 12, 3, gi); R(t, f, 16, ay - 1, 5, 5, skin)
            } else { R(t, f, 2, ty + 1, 4, 3, gi); R(t, f, 5, ty, 3, 4, skin) }
            R(t, f, -4, ty + 3, 4, 3, gi)
        } else if (m == 6) {
            R(t, f, 4, ty + 2, 10, 4, gi); R(t, f, 14, ty + 1, 4, 6, skin)
        } else if (m == 7) {
            R(t, f, 2, ty - 16, 3, 16, gi); R(t, f, 1, ty - 21, 5, 5, skin)
        } else if (f.state == ST_WIN) {
            R(t, f, 1, ty - 12, 3, 13, gi); R(t, f, 0, ty - 16, 5, 4, skin)
        } else if (f.state == ST_HIT || f.state == ST_DOWN) {
            R(t, f, -9, ty, 5, 3, gi); R(t, f, 4, ty - 2, 5, 3, gi)
        } else {
            R(t, f, -2, ty + 3, 4, 3, gi); R(t, f, 1, ty, 3, 4, skin)
            R(t, f, 4, ty + 1, 4, 3, gi); R(t, f, 7, ty - 2, 3, 5, skin)
        }
    }

    function bar(t: Image, x: number, f: Fighter, right: boolean) {
        const w = 66
        const max = OS.rd(MAXHP, f.def)
        const hpW = Math.floor(w * f.hp / max)
        const dW = Math.floor(w * f.disp / max)
        t.fillRect(x - 1, 3, w + 2, 7, 1)
        t.fillRect(x, 4, w, 5, 15)
        if (right) { t.fillRect(x + w - dW, 4, dW, 5, 2); t.fillRect(x + w - hpW, 4, hpW, 5, 5) }
        else { t.fillRect(x, 4, dW, 5, 2); t.fillRect(x, 4, hpW, 5, 5) }
        const nm = NAMES[f.def]
        t.print(nm, right ? x + w - nm.length * 6 : x, 12, 1, image.font5)
        for (let i = 0; i < f.wins; i++) t.fillRect(right ? x + w - 6 - i * 6 - nm.length * 6 - 2 : x + nm.length * 6 + 3 + i * 6, 12, 4, 4, 5)
    }

    function render(t: Image) {
        sx = shake > 0 ? randint(-2, 2) : 0
        t.drawImage(bg, sx, 0)
        if (sx != 0) t.fillRect(sx > 0 ? 0 : 158, 0, 2, 120, 15)
        drawFighter(t, p2)
        drawFighter(t, p1)
        for (const b of balls) if (b.alive) {
            const x = Math.floor(b.x) + sx
            const y = Math.floor(b.y)
            t.fillCircle(x - OS.sgn(b.vx) * 5, y, 2, 8)
            t.fillCircle(x, y, 4, 9)
            t.fillCircle(x, y, 2, 1)
        }
        if (sparkT > 0) {
            const x = Math.floor(sparkX) + sx
            const y = Math.floor(sparkY)
            t.drawLine(x - 5, y, x + 5, y, 5); t.drawLine(x, y - 5, x, y + 5, 5)
            t.drawLine(x - 3, y - 3, x + 3, y + 3, 1); t.drawLine(x - 3, y + 3, x + 3, y - 3, 1)
        }
        bar(t, 4, p1, false)
        bar(t, 90, p2, true)
        const ts = "" + Math.ceil(timer)
        t.fillRect(72, 2, 16, 11, 15)
        t.print(ts, 80 - ts.length * 3, 4, timer < 10 ? 2 : 1, image.font5)
        t.print("" + score, 80 - ("" + score).length * 3, 20, 5, image.font5)
        if (banner != "") {
            t.fillRect(0, 44, 160, 14, 15)
            OS.center(t, banner, 47, banner == "FIGHT!" ? 2 : 5, image.font8)
        }
        if (rstate == 0 && round == 1) {
            OS.center(t, "VS " + NAMES[p2.def] + "  (" + ladder + "/" + (NAMES.length - 1) + ")", 62, 1, image.font5)
            if (ladder == 1) {
                OS.center(t, "D,DF,F+A KI BLAST", 72, 1, image.font5)
                OS.center(t, "F,D,DF+A RISING STRIKE", 80, 1, image.font5)
            }
        }
        if (rstate == 4) OS.endCard(t, champion ? "CHAMPION!" : "DEFEATED", score, best, isNew, 15, 1, 5)
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildStage()
        for (let i = 0; i < 4; i++) balls.push(new Ball())
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate == 4) newGame(); else aEdge = true })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate == 4) OS.toMenu(); else bEdge = true })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { upEdge = true })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(10)
        m.fillRect(0, 17, 24, 7, 14)
        // two fighters mid-clash
        m.fillRect(3, 9, 5, 6, 1); m.fillRect(4, 5, 4, 4, 13); m.fillRect(4, 4, 4, 2, 15)
        m.fillRect(3, 15, 2, 4, 1); m.fillRect(7, 15, 2, 4, 1)
        m.fillRect(8, 10, 5, 2, 1); m.fillRect(12, 9, 3, 3, 13)
        m.fillRect(16, 9, 5, 6, 2); m.fillRect(16, 5, 4, 4, 14); m.fillRect(16, 4, 4, 2, 15)
        m.fillRect(15, 15, 2, 4, 2); m.fillRect(19, 15, 2, 4, 2)
        m.drawLine(13, 6, 15, 8, 5); m.drawLine(15, 6, 13, 8, 5)
        return m
    }

    OS.register(7, "FIST CLASH", "1-on-1 fighter", "FIGHT", start, icon)
}

// ============================================================
//  GAME 9: IRON STORM - run-and-gun commando
//   Left/Right run, B jump (Down+B drops through bridges)
//   A shoot (hold to keep firing), aim with the D-pad:
//   Up = up, Up+side = diagonal, Down = go prone (diagonal down in the air)
//   Shoot the flying pods for weapons: M machine gun, S spread shot.
//   One hit costs a life. Destroy the fortress core to clear the stage.
//
//  Tech: fixed pools for bullets/enemies/explosions (no allocation in
//  play), enemies sleep until the camera reaches them, one-way bridges
//  are a tile flag, the camera only scrolls forward so the level never
//  needs to be re-simulated behind you.
// ============================================================
namespace Iron {
    const PAL = hex`000000ffffffe83838902020ffe040ff9028e8b0883878e858a8482c68308a60385a3c209098a05058607848a0101018`
    // 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 skin | 7 blue | 8 jungle | 9 dark green
    // 10 brown | 11 dark brown | 12 metal | 13 dark metal | 14 dusk | 15 black
    const TS = 8
    const LH = 15
    const T_GRASS = 1
    const T_ROCK = 2
    const T_BRIDGE = 3          // one-way: stand on it, jump up through it
    const T_METAL = 4
    const GRAV = 900
    const E_RUNNER = 0
    const E_RIFLE = 1
    const E_TURRET = 2
    const E_POD = 3
    const E_PICK = 4
    const E_CORE = 5
    const E_GUN = 6
    const NB = 16               // player bullets
    const NEB = 24              // enemy bullets
    const NX = 16               // explosions

    class En {
        kind: number; x: number; y: number; vx: number; vy: number; hp: number; t: number; cd: number
        alive: boolean; awake: boolean; face: number; flash: number; sub: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0
            this.cd = 1 + Math.random(); this.alive = true; this.awake = false; this.face = -1; this.flash = 0; this.sub = 0
            this.hp = kind == E_TURRET ? 6 : (kind == E_CORE ? 30 : (kind == E_GUN ? 8 : 1))
        }
    }

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let farImg: Image = null
    let ens: En[] = []
    let clock: OS.Clock = null
    // bullet pools (struct of arrays: no objects created while playing)
    const bx: number[] = []
    const by: number[] = []
    const bvx: number[] = []
    const bvy: number[] = []
    const bl: number[] = []
    const ex: number[] = []
    const ey: number[] = []
    const evx: number[] = []
    const evy: number[] = []
    const el: number[] = []
    const xx: number[] = []
    const xy: number[] = []
    const xt: number[] = []
    const xr: number[] = []

    // player
    let px = 0
    let py = 0
    let vx = 0
    let vy = 0
    let face = 1
    let onGround = false
    let prone = false
    let aimX = 1
    let aimY = 0
    let weapon = 0              // 0 rifle, 1 machine gun, 2 spread
    let fireCd = 0
    let inv = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spin = 0
    let dropT = 0
    // game
    let camX = 0
    let stage = 1
    let lives = 3
    let score = 0
    let nextLife = 20000
    let spawnT = 2
    let podT = 6
    let bossX = 0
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

    // ---------- art ----------
    function buildArt() {
        tileImg = [null,
            OS.pic(["88888888", "89888898", "a8aa8a8a", "aaaaaaaa", "abaaaaba", "aaaaaaaa", "aaabaaaa", "aaaaaaba"]),
            OS.pic(["aaaaaaaa", "abaaaaba", "aaaaaaaa", "aaabaaaa", "aaaaaaaa", "baaaaaab", "aaaaaaaa", "aaabaaaa"]),
            OS.pic(["cccccccc", "dcdddcdd", "d..d..d.", "........", "........", "........", "........", "........"]),
            OS.pic(["cccccccc", "c1dddddd", "cdcccccd", "cdcddccd", "cdcddccd", "cdcccccd", "cddddddd", "dddddddd"])
        ]
        farImg = image.create(160, 50)
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            const h = Math.floor(28 + 8 * Math.sin(a * 3) + 6 * Math.sin(a * 7 + 1) + 3 * Math.sin(a * 13))
            farImg.fillRect(i, 50 - h, 1, h, 9)
            if (i % 23 == 5) { farImg.fillRect(i, 50 - h - 10, 1, 10, 11); farImg.fillCircle(i, 50 - h - 11, 4, 9) }
        }
        for (let i = 0; i < NB; i++) { bx.push(0); by.push(0); bvx.push(0); bvy.push(0); bl.push(0) }
        for (let i = 0; i < NEB; i++) { ex.push(0); ey.push(0); evx.push(0); evy.push(0); el.push(0) }
        for (let i = 0; i < NX; i++) { xx.push(0); xy.push(0); xt.push(0); xr.push(0) }
    }

    // ---------- level ----------
    function setT(tx: number, ty: number, v: number) {
        if (tx >= 0 && ty >= 0 && tx < LW && ty < LH) tiles[ty * LW + tx] = v
    }
    function getT(tx: number, ty: number): number {
        if (tx < 0 || tx >= LW) return T_METAL
        if (ty < 0 || ty >= LH) return 0
        return tiles[ty * LW + tx]
    }
    function groundTop(tx: number): number {
        for (let ty = 0; ty < LH; ty++) { const t = getT(tx, ty); if (t == T_GRASS || t == T_METAL || t == T_BRIDGE) return ty }
        return LH + 2
    }

    function generate() {
        seed = stage * 9973 + 5
        LW = Math.min(170 + stage * 25, 280)
        tiles = Buffer.create(LW * LH)
        ens = []
        let tx = 0
        let h = 3
        while (tx < LW - 34) {
            let len = rint(5, 10)
            if (tx < 12) { len = 12; h = 3 }
            else if (rnd() < 0.16) {
                const g = rint(2, 3)
                const bridge = rnd() < 0.55
                for (let k = 0; k < g; k++) if (bridge) setT(tx + k, LH - h, T_BRIDGE)
                tx += g
                continue
            } else h = Math.max(2, Math.min(6, h + rint(-1, 1) * rint(1, 2)))
            for (let k = 0; k < len; k++)
                for (let yy = LH - h; yy < LH; yy++) setT(tx + k, yy, yy == LH - h ? T_GRASS : T_ROCK)
            const top = LH - h
            if (tx > 14) {
                if (len >= 6 && rnd() < 0.45 && top - 4 > 2) {
                    const pl = rint(3, 5)
                    const p0 = tx + rint(0, len - pl)
                    for (let k = 0; k < pl; k++) setT(p0 + k, top - 4, T_BRIDGE)
                    if (rnd() < 0.6) ens.push(new En(E_RIFLE, (p0 + 1) * TS + 4, (top - 4) * TS))
                }
                if (rnd() < 0.18 + stage * 0.04) {
                    const b0 = tx + rint(1, len - 3)
                    setT(b0, top - 1, T_METAL); setT(b0 + 1, top - 1, T_METAL)
                    setT(b0, top - 2, T_METAL); setT(b0 + 1, top - 2, T_METAL)
                    ens.push(new En(E_TURRET, b0 * TS + 8, (top - 2) * TS))
                } else if (rnd() < 0.4) ens.push(new En(E_RIFLE, (tx + rint(2, len - 2)) * TS + 4, top * TS))
            }
            tx += len
        }
        // fortress: flat ground, then a metal wall with guns and a core
        for (let k = tx; k < LW; k++) for (let yy = LH - 3; yy < LH; yy++) setT(k, yy, yy == LH - 3 ? T_GRASS : T_ROCK)
        const wall = LW - 6
        for (let k = wall; k < LW; k++) for (let yy = 0; yy < LH - 3; yy++) setT(k, yy, T_METAL)
        bossX = wall * TS
        const core = new En(E_CORE, bossX - 4, (LH - 3) * TS - 22)
        core.hp = 26 + stage * 8
        ens.push(core)
        ens.push(new En(E_GUN, bossX - 4, (LH - 3) * TS - 58))
        ens.push(new En(E_GUN, bossX - 4, (LH - 3) * TS - 84))
    }

    // ---------- collision ----------
    function solidAt(x: number, y: number): boolean {
        const t = getT(Math.floor(x / TS), Math.floor(y / TS))
        return t == T_GRASS || t == T_ROCK || t == T_METAL
    }
    // floor for something falling: solid tiles, or a bridge top when coming from above
    function landAt(x: number, yOld: number, yNew: number): number {
        const tx = Math.floor(x / TS)
        for (let ty = Math.floor(yOld / TS); ty <= Math.floor(yNew / TS); ty++) {
            const t = getT(tx, ty)
            if (t == T_GRASS || t == T_ROCK || t == T_METAL) return ty * TS
            if (t == T_BRIDGE && yOld <= ty * TS + 0.5 && dropT <= 0) return ty * TS
        }
        return -1
    }

    // ---------- pools ----------
    function fire(x: number, y: number, dx: number, dy: number) {
        for (let i = 0; i < NB; i++) if (bl[i] <= 0) {
            bx[i] = x; by[i] = y; bvx[i] = dx * 190; bvy[i] = dy * 190; bl[i] = 0.9
            return
        }
    }
    function enemyFire(x: number, y: number, tx: number, ty: number, sp: number, spread: number) {
        const a = Math.atan2(ty - y, tx - x) + spread
        for (let i = 0; i < NEB; i++) if (el[i] <= 0) {
            ex[i] = x; ey[i] = y; evx[i] = Math.cos(a) * sp; evy[i] = Math.sin(a) * sp; el[i] = 4
            return
        }
    }
    function boom(x: number, y: number, r: number) {
        let k = 0
        for (let i = 1; i < NX; i++) if (xt[i] <= 0) { k = i; break } else if (xt[i] > xt[k]) k = i
        xx[k] = x; xy[k] = y; xt[k] = 0.35; xr[k] = r
    }
    function addScore(n: number) {
        score += n
        if (score >= nextLife) { nextLife += 20000; lives++; music.powerUp.play() }
    }

    // ---------- player ----------
    function killPlayer() {
        if (dead || inv > 0 || clearT > 0) return
        dead = true
        deadT = 0
        vy = -220
        vx = -face * 60
        music.wawawawaa.play()
    }

    function respawn() {
        lives--
        if (lives < 0) {
            over = true
            isNew = OS.submitScore(8, score)
            best = OS.hiScore(8)
            return
        }
        dead = false
        px = camX + 24
        py = 8
        vx = 0
        vy = 0
        inv = 2.2
        weapon = 0
        for (let i = 0; i < NEB; i++) el[i] = 0
    }

    function updatePlayer(dt: number) {
        if (dead) {
            deadT += dt
            vy += GRAV * dt
            px += vx * dt
            py += vy * dt
            if (deadT > 1.3) respawn()
            return
        }
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const u = controller.up.isPressed()
        const d = controller.down.isPressed()
        let h = (r ? 1 : 0) - (l ? 1 : 0)
        if (h != 0) face = h
        prone = onGround && d && h == 0
        vx = prone ? 0 : h * 56
        if (onGround && h != 0) runT += dt
        // aim
        if (u && h == 0) { aimX = 0; aimY = -1 }
        else if (u) { aimX = face * 0.7071; aimY = -0.7071 }
        else if (d && !onGround && h == 0) { aimX = 0; aimY = 1 }
        else if (d && !onGround) { aimX = face * 0.7071; aimY = 0.7071 }
        else { aimX = face; aimY = 0 }
        if (dropT > 0) dropT -= dt
        // move
        const nx = px + vx * dt
        if (!solidAt(nx + 3 * OS.sgn(vx), py - 4) && !solidAt(nx + 3 * OS.sgn(vx), py - 11)) px = nx
        if (px < camX + 4) px = camX + 4
        if (px > LW * TS - 4) px = LW * TS - 4
        vy = Math.min(320, vy + GRAV * dt)
        const ny = py + vy * dt
        onGround = false
        if (vy >= 0) {
            const land = landAt(px, py, ny)
            if (land >= 0) { py = land; vy = 0; onGround = true; spin = 0 }
            else py = ny
        } else {
            if (solidAt(px, ny - 12)) { vy = 0 } else py = ny
        }
        if (!onGround) spin += dt * 14
        if (py > LH * TS + 10) { inv = 0; killPlayer() }
        // shoot
        fireCd -= dt
        if (controller.A.isPressed() && fireCd <= 0) {
            let count = 0
            for (let i = 0; i < NB; i++) if (bl[i] > 0) count++
            const maxB = weapon == 1 ? 10 : (weapon == 2 ? 15 : 4)
            if (count < maxB) {
                const gx = px + aimX * 8
                const gy = (prone ? py - 3 : py - 9) + aimY * 7
                if (weapon == 2) {
                    const a = Math.atan2(aimY, aimX)
                    for (let k = -2; k <= 2; k++) fire(gx, gy, Math.cos(a + k * 0.18), Math.sin(a + k * 0.18))
                    fireCd = 0.26
                } else {
                    fire(gx, gy, aimX, aimY)
                    fireCd = weapon == 1 ? 0.08 : 0.16
                }
                OS.blip(weapon == 2 ? 330 : 900, 15)
            }
        }
        if (inv > 0) inv -= dt
    }

    function onJump() {
        if (dead || over || clearT > 0) return
        if (!onGround) return
        if (controller.down.isPressed() && getT(Math.floor(px / TS), Math.floor(py / TS)) == T_BRIDGE) {
            dropT = 0.25
            py += 2
            onGround = false
            return
        }
        vy = -310
        onGround = false
        OS.blip(500, 30)
    }

    // ---------- enemies ----------
    function hitEnemy(e: En, dmg: number) {
        e.hp -= dmg
        e.flash = 0.06
        if (e.hp > 0) { OS.blip(1400, 10); return }
        e.alive = false
        boom(e.x, e.y - 4, e.kind >= E_TURRET ? 10 : 6)
        OS.blip(150, 60)
        if (e.kind == E_RUNNER) addScore(100)
        else if (e.kind == E_RIFLE) addScore(200)
        else if (e.kind == E_TURRET) addScore(500)
        else if (e.kind == E_GUN) addScore(1000)
        else if (e.kind == E_POD) {
            addScore(300)
            const p = new En(E_PICK, e.x, e.y)
            p.sub = Math.random() < 0.5 ? 1 : 2
            p.vy = -120
            p.awake = true
            ens.push(p)
        } else if (e.kind == E_CORE) {
            addScore(5000)
            clearT = 3
            for (const o of ens) if (o.kind == E_GUN && o.alive) { o.alive = false; boom(o.x, o.y, 12) }
            for (let k = 0; k < 6; k++) boom(bossX - 10 + Math.random() * 30, (LH - 3) * TS - Math.random() * 90, 12)
            music.bigCrash.play()
        }
    }

    function enemyBox(e: En): number {
        // returns half width * 100 + height (packed to avoid allocating)
        if (e.kind == E_RUNNER || e.kind == E_RIFLE) return 400 + 12
        if (e.kind == E_TURRET) return 800 + 10
        if (e.kind == E_CORE) return 800 + 16
        if (e.kind == E_GUN) return 600 + 10
        return 500 + 8
    }

    function updateEnemies(dt: number) {
        const right = camX + 168
        for (let i = ens.length - 1; i >= 0; i--) {
            const e = ens[i]
            if (!e.alive) { ens.removeAt(i); continue }
            if (!e.awake) { if (e.x < right) e.awake = true; else continue }
            if (e.x < camX - 24 && e.kind != E_PICK) { ens.removeAt(i); continue }
            e.t += dt
            if (e.flash > 0) e.flash -= dt
            const dxp = px - e.x
            const dyp = (py - 8) - e.y
            if (e.kind == E_RUNNER || e.kind == E_PICK) {
                if (e.kind == E_RUNNER) {
                    // run, turn at walls, jump gaps
                    const ahead = e.x + OS.sgn(e.vx) * 5
                    if (solidAt(ahead, e.y - 6)) e.vx = -e.vx
                    if (e.vy == 0 && groundTop(Math.floor(ahead / TS)) > LH && rnd() < 0.9) e.vy = -250
                }
                e.vy = Math.min(320, e.vy + GRAV * dt)
                const ny = e.y + e.vy * dt
                if (e.vy >= 0) {
                    const land = landAt(e.x, e.y, ny)
                    if (land >= 0) { e.y = land; e.vy = 0 } else e.y = ny
                } else e.y = ny
                e.x += e.vx * dt
                if (e.y > LH * TS + 10) { e.alive = false; continue }
            } else if (e.kind == E_RIFLE) {
                e.face = dxp < 0 ? -1 : 1
                e.cd -= dt
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) { e.cd = Math.max(0.9, 2.1 - stage * 0.15) + Math.random(); enemyFire(e.x + e.face * 6, e.y - 8, px, py - 8, 80, 0) }
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                // snap aim to 8 directions
                const a = Math.round(Math.atan2(dyp, dxp) / (Math.PI / 4)) * (Math.PI / 4)
                e.sub = a
                e.cd -= dt
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) {
                    e.cd = e.kind == E_GUN ? 1.6 : Math.max(0.9, 1.6 - stage * 0.1)
                    const ox = e.x + Math.cos(a) * 9
                    const oy = e.y + Math.sin(a) * 9
                    if (e.kind == E_GUN) { for (let k = -1; k <= 1; k++) enemyFire(ox, oy, px, py - 8, 75, k * 0.25) }
                    else enemyFire(ox, oy, ox + Math.cos(a), oy + Math.sin(a), 85, 0)
                }
            } else if (e.kind == E_POD) {
                e.x += 42 * dt
                e.y = e.vy + Math.sin(e.t * 3) * 14
                if (e.x > camX + 180) { e.alive = false; continue }
            }
            // touching the player
            if (!dead && inv <= 0 && e.kind != E_CORE && e.kind != E_GUN && e.kind != E_TURRET) {
                const box = enemyBox(e)
                const hw = Math.idiv(box, 100)
                const hh = box % 100
                const ptop = prone ? py - 5 : py - 13
                if (Math.abs(e.x - px) < hw + 3 && e.y - hh < py && e.y > ptop) {
                    if (e.kind == E_PICK) {
                        weapon = e.sub
                        e.alive = false
                        addScore(500)
                        music.baDing.play()
                    } else if (e.kind != E_POD) killPlayer()
                }
            }
        }
        // runners keep coming from ahead (and later from behind too)
        spawnT -= dt
        if (spawnT <= 0 && camX < bossX - 200) {
            spawnT = Math.max(0.8, 2.6 - stage * 0.25) + Math.random()
            const fromBack = stage > 1 && Math.random() < 0.25
            const sxp = fromBack ? camX - 4 : camX + 164
            const top = groundTop(Math.floor(sxp / TS))
            if (top < LH) {
                const e = new En(E_RUNNER, sxp, top * TS)
                e.vx = fromBack ? 52 : -52
                e.awake = true
                ens.push(e)
            }
        }
        podT -= dt
        if (podT <= 0 && camX < bossX - 220) {
            podT = 14 + Math.random() * 8
            const pod = new En(E_POD, camX - 8, 0)
            pod.vy = 24 + Math.random() * 20
            pod.awake = true
            ens.push(pod)
        }
    }

    function updateBullets(dt: number) {
        for (let i = 0; i < NB; i++) {
            if (bl[i] <= 0) continue
            bl[i] -= dt
            bx[i] += bvx[i] * dt
            by[i] += bvy[i] * dt
            if (bx[i] < camX - 4 || bx[i] > camX + 164 || by[i] < -4 || by[i] > 124 || solidAt(bx[i], by[i])) {
                // bullets stop on walls, except the fortress face where the core sits
                if (!(bx[i] >= bossX - 2 && bx[i] < bossX + 6)) { bl[i] = 0; continue }
            }
            for (const e of ens) {
                if (!e.alive || !e.awake || e.kind == E_PICK) continue
                const box = enemyBox(e)
                const hw = Math.idiv(box, 100)
                const hh = box % 100
                const cy = e.kind == E_TURRET || e.kind == E_GUN || e.kind == E_CORE || e.kind == E_POD ? e.y + hh : e.y   // top-anchored kinds
                if (Math.abs(bx[i] - e.x) < hw && by[i] < cy && by[i] > cy - hh) {
                    bl[i] = 0
                    hitEnemy(e, 1)
                    break
                }
            }
        }
        const ptop = prone ? py - 5 : py - 13
        for (let i = 0; i < NEB; i++) {
            if (el[i] <= 0) continue
            el[i] -= dt
            ex[i] += evx[i] * dt
            ey[i] += evy[i] * dt
            if (ex[i] < camX - 8 || ex[i] > camX + 168 || ey[i] > 124 || ey[i] < -8) { el[i] = 0; continue }
            if (!dead && inv <= 0 && Math.abs(ex[i] - px) < 4 && ey[i] < py && ey[i] > ptop) { el[i] = 0; killPlayer() }
        }
        for (let i = 0; i < NX; i++) if (xt[i] > 0) xt[i] -= dt
    }

    function update() {
        const dt = clock.tick(0.04)
        if (over) return
        updatePlayer(dt)
        // camera only moves forward; it locks at the fortress
        const target = Math.min(px - 64, LW * TS - 160)
        if (target > camX) camX = target
        updateEnemies(dt)
        updateBullets(dt)
        if (clearT > 0) {
            clearT -= dt
            if (Math.random() < 0.3) boom(bossX - 10 + Math.random() * 40, (LH - 3) * TS - Math.random() * 100, 10)
            if (clearT <= 0) {
                addScore(3000)
                stage++
                generate()
                camX = 0
                px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
                for (let i = 0; i < NEB; i++) el[i] = 0
                for (let i = 0; i < NB; i++) bl[i] = 0
                spawnT = 2; podT = 5
            }
        }
    }

    // ---------- drawing ----------
    function drawSoldier(t: Image, x: number, y: number, f: number, legs: number, uniform: number, skin: number, head: number, flash: boolean) {
        const c = flash ? 1 : uniform
        t.fillRect(x - 2, y - 12, 4, 6, c)                      // torso
        t.fillRect(x - 2, y - 15, 4, 3, flash ? 1 : skin)        // face
        t.fillRect(x - 2, y - 16, 4, 2, head)                    // helmet / bandana
        if (legs == 0) { t.fillRect(x - 2, y - 6, 2, 6, c); t.fillRect(x, y - 6, 2, 6, c) }
        else if (legs == 1) { t.fillRect(x - 3, y - 6, 2, 6, c); t.fillRect(x + 1, y - 6, 2, 5, c) }
        else { t.fillRect(x - 1, y - 6, 2, 6, c); t.fillRect(x - 3, y - 3, 2, 3, c) }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        t.fillRect(0, 0, 160, 30, 14)
        t.fillRect(0, 30, 160, 20, 3)
        t.fillRect(0, 50, 160, 20, 5)
        const f = Math.floor(cx * 0.3) % 160
        t.drawTransparentImage(farImg, -f, 40)
        t.drawTransparentImage(farImg, 160 - f, 40)
        t.fillRect(0, 90, 160, 30, 9)
        const tx0 = cx >> 3
        const ox = cx & 7
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            for (let ty = 0; ty < LH; ty++) {
                const id = tiles[ty * LW + wx]
                if (id) t.drawTransparentImage(tileImg[id], tx * TS - ox, ty * TS)
            }
        }
        // enemies
        for (const e of ens) {
            if (!e.awake) continue
            const x = Math.floor(e.x) - cx
            const y = Math.floor(e.y)
            if (x < -20 || x > 180) continue
            const fl = e.flash > 0
            if (e.kind == E_RUNNER) drawSoldier(t, x, y, OS.sgn(e.vx), 1 + Math.floor(e.t * 8) % 2, 10, 6, 11, fl)
            else if (e.kind == E_RIFLE) {
                drawSoldier(t, x, y, e.face, 0, 13, 6, 3, fl)
                t.fillRect(e.face > 0 ? x + 2 : x - 7, y - 10, 5, 1, 15)
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                t.fillRect(x - 6, y, 12, 9, fl ? 1 : 13)
                t.fillCircle(x, y + 4, 4, fl ? 1 : 12)
                t.drawLine(x, y + 4, x + Math.round(Math.cos(e.sub) * 9), y + 4 + Math.round(Math.sin(e.sub) * 9), 15)
                t.setPixel(x, y + 4, 2)
            } else if (e.kind == E_CORE) {
                t.fillRect(x - 7, y, 14, 18, 13)
                const pulse = Math.floor(e.t * 6) % 2
                t.fillCircle(x, y + 9, 5, fl ? 1 : (pulse ? 2 : 3))
                t.fillCircle(x, y + 9, 2, 4)
            } else if (e.kind == E_POD) {
                t.fillRect(x - 5, y + 2, 10, 5, 12)
                t.fillRect(x - 7, y + 3, 2, 3, 1); t.fillRect(x + 5, y + 3, 2, 3, 1)
                t.setPixel(x, y + 4, Math.floor(e.t * 8) % 2 ? 2 : 4)
            } else if (e.kind == E_PICK) {
                if (Math.floor(e.t * 6) % 2 == 0 || e.vy == 0) {
                    t.fillRect(x - 4, y - 8, 9, 8, 15)
                    t.drawRect(x - 4, y - 8, 9, 8, 4)
                    t.print(e.sub == 1 ? "M" : "S", x - 2, y - 7, 4, image.font5)
                }
            }
        }
        // player
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) {
            const x = Math.floor(px) - cx
            const y = Math.floor(py)
            if (dead) {
                t.fillRect(x - 6, y - 4, 12, 4, 7); t.fillRect(x - 8, y - 5, 3, 3, 6)
            } else if (prone) {
                t.fillRect(x - 6, y - 3, 8, 3, 7); t.fillRect(x + 2 * face - 1, y - 4, 4, 3, 6)
                t.fillRect(x + (face > 0 ? 3 : -4) - 1, y - 5, 4, 1, 2)
                t.fillRect(face > 0 ? x + 5 : x - 10, y - 3, 6, 1, 13)
            } else if (!onGround) {
                const a = spin
                t.fillCircle(x, y - 7, 4, 7)
                t.setPixel(x + Math.round(Math.cos(a) * 3), y - 7 + Math.round(Math.sin(a) * 3), 6)
                t.setPixel(x - Math.round(Math.cos(a) * 3), y - 7 - Math.round(Math.sin(a) * 3), 2)
            } else {
                const legs = Math.abs(vx) > 1 ? 1 + Math.floor(runT * 9) % 2 : 0
                drawSoldier(t, x, y, face, legs, 7, 6, 2, false)
                t.fillRect(x - 2, y - 12, 4, 4, 6)                          // bare arms/chest
                const gx = x + Math.round(aimX * 3)
                const gy = y - 10 + Math.round(aimY * 3)
                t.drawLine(gx, gy, gx + Math.round(aimX * 6), gy + Math.round(aimY * 6), 13)
            }
        }
        for (let i = 0; i < NB; i++) if (bl[i] > 0) t.fillRect(Math.floor(bx[i]) - cx - 1, Math.floor(by[i]) - 1, 2, 2, weapon == 2 ? 2 : 1)
        for (let i = 0; i < NEB; i++) if (el[i] > 0) { t.fillRect(Math.floor(ex[i]) - cx - 1, Math.floor(ey[i]) - 1, 3, 3, 5); t.setPixel(Math.floor(ex[i]) - cx, Math.floor(ey[i]), 1) }
        for (let i = 0; i < NX; i++) if (xt[i] > 0) {
            const k = 1 - xt[i] / 0.35
            const r = Math.floor(xr[i] * (0.4 + k * 0.6))
            t.fillCircle(Math.floor(xx[i]) - cx, Math.floor(xy[i]), r, k < 0.5 ? 4 : 5)
            if (k > 0.3) t.fillCircle(Math.floor(xx[i]) - cx, Math.floor(xy[i]), Math.floor(r / 2), 2)
        }
        // HUD
        for (let i = 0; i < Math.min(lives, 6); i++) { t.fillRect(3 + i * 6, 3, 4, 6, 7); t.fillRect(4 + i * 6, 2, 2, 2, 4) }
        t.print("" + score, 156 - ("" + score).length * 6, 3, 1, image.font5)
        t.print(weapon == 1 ? "M" : (weapon == 2 ? "S" : ""), 44, 3, 4, image.font5)
        t.print("STAGE " + stage, 58, 3, 1, image.font5)
        if (clearT > 0) OS.center(t, "FORTRESS DESTROYED", 40, Math.floor(clearT * 6) % 2 ? 4 : 1, image.font5)
        if (camX >= LW * TS - 161 && clearT <= 0 && !over) OS.center(t, "SHOOT THE CORE!", 22, 2, image.font5)
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 4)
    }

    function newGame() {
        stage = 1
        lives = 3
        score = 0
        nextLife = 20000
        over = false
        isNew = false
        weapon = 0
        dead = false
        best = OS.hiScore(8)
        generate()
        camX = 0
        px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
        for (let i = 0; i < NB; i++) bl[i] = 0
        for (let i = 0; i < NEB; i++) el[i] = 0
        spawnT = 2; podT = 4
        clearT = 0
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(14)
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu(); else onJump() })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(3)
        m.fillRect(0, 0, 24, 8, 12)
        m.fillRect(0, 18, 24, 6, 7)
        m.fillRect(0, 17, 24, 1, 7)
        m.fillRect(4, 9, 4, 6, 9); m.fillRect(4, 6, 4, 3, 13); m.fillRect(4, 5, 4, 2, 2)
        m.fillRect(4, 15, 2, 3, 8); m.fillRect(7, 15, 2, 3, 8)
        m.fillRect(8, 10, 7, 2, 15)
        for (let k = 0; k < 3; k++) m.fillRect(14 + k * 3, 9 + k, 2, 2, 5)
        m.fillCircle(20, 13, 3, 4); m.fillCircle(20, 13, 1, 2)
        return m
    }

    OS.register(8, "IRON STORM", "Run-and-gun commando", "SHOOTER", start, icon)
}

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

// ============================================================
//  GAME 11: CRYSTAL SAGA - turn-based fantasy RPG (Active Time Battle)
//   MAP     D-pad walk, B party status. Visit the town (inn, shop),
//           clear the CAVE in the east, then climb the sealed TOWER
//           in the north-west and defeat the Void King.
//   BATTLE  Gauges fill by speed; when a hero is ready pick a command
//           with Up/Down, A confirm, B back. Time waits while you choose.
//   Party: ARIN knight (POWER strike), LYRA mage (FIRE, ICE, BOLT),
//          BRAM cleric (CURE, LIFE, CURA). Enemies have weaknesses.
//
//  Tech: map and all game data are compact tables; battle sprites are
//  drawn from primitives; damage popups and effects use small fixed
//  pools; nothing is allocated per frame.
// ============================================================
namespace Saga {
    // 32 x 24 world map, row by row
    const MAP = "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^^^~~~~~~~~~~^^^^^^^~~~~~~~~^^^ff.^^~~~~~~~^^^fffC^^~~~~~~~^^fff...^^~~~~~^^ff....^^~~~~~~^^ff..X...^~~~~~^f....ff.^~~~~~~^ff......^^~~~~^^ff......^~~~~~~^^f.....^^~~~~~~^^f......^^~~~~~~^^^..^^^~~~~~~~~^^.......^~~~~~~~~^^.^^~~~~~~~~~~^^......^~~~~~~~~~~=~~~~~~~~~~~~~^f.....^~~~~~~~~~~=~~~~~~~~~~~~~^ff....^~~~~~~~~~f.f~~~~~~~~~~~~~^.....^~~~~~~~~ff..ff~~~~~~~~~~~^^...^^~~~~~~~ff.....f~~~~~~~~~~~~^.^~~~~~~~~ff..:....ff~~~~~~~~~~~=~~~~~~~~~f..:::.....ff~~~~~~~~~=~~~~~~~~f...:T:.......fff~~~~f.f.~~~~~~~f....::..........ffff....f~~~~~~ff.......:::::::::::::...f~~~~~~~ff.................ff..ff~~~~~~~~fff.....fff.....fff..f~~~~~~~~~~~~fff~~~~~fff~~~~~ffff~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~"
    const MW = 32
    const MH = 24
    const TILECH = "~.f^:=TCX"          // tile index = position in this string
    const DXS = [1, 0, -1, 0]
    const DYS = [0, 1, 0, -1]
    // ---- heroes ----
    const H_NAME = ["ARIN", "LYRA", "BRAM"]
    const H_HP = [60, 38, 46]
    const H_MP = [6, 24, 20]
    const H_ATK = [14, 6, 8]
    const H_DEF = [10, 5, 7]
    const H_MAG = [3, 15, 11]
    const H_SPD = [8, 10, 7]
    const G_HP = [12, 6, 8]
    const G_MP = [1, 4, 4]
    const G_ATK = [3, 1, 2]
    const G_DEF = [2, 1, 1]
    const G_MAG = [0, 3, 2]
    // ---- spells: owner, min level, mp, power, target (0 foe, 1 all foes, 2 ally, 3 all allies, 4 revive), element (1 fire 2 ice 3 bolt)
    const S_NAME = ["POWER", "FIRE", "ICE", "BOLT", "CURE", "LIFE", "CURA"]
    const S_OWN = hex`0000010001000100020002000200`
    const S_LV = hex`0100010003000500010004000600`
    const S_MP = hex`030004000400080003000a000800`
    const S_POW = hex`0000120012000e000c0000000a00`
    const S_TGT = hex`0000000000000100020004000300`
    const S_EL = hex`0000010002000300000000000000`
    // ---- items ----
    const I_NAME = ["POTION", "ETHER", "PHOENIX"]
    const I_COST = [15, 40, 60]
    // ---- foes: hp atk def mag spd exp gold weakness kind colour ----
    const F_NAME = ["SLIME", "BAT", "WOLF", "GOBLIN", "CRAB", "WISP", "GOLEM", "WRAITH", "DRAKE", "CAVE WYRM", "VOID KING"]
    const F_HP = hex`160012001e002d00370023006e00500078004001f802`
    const F_ATK = hex`08000a000c000f0010000800160012001a0016001e00`
    const F_DEF = hex`03000200040007000c000500100009000e000c001200`
    const F_MAG = hex`00000000000000000000100000001600120010001c00`
    const F_SPD = hex`05000c000a00080006000b0004000a00090009000b00`
    const F_EXP = hex`060007000a0010001200120028002a003700c8000000`
    const F_GOLD = hex`0500060008000e0010000f001e0022002d0096000000`
    const F_WEAK = hex`01000300010002000300020003000100020002000000`
    const F_KIND = hex`00000100020003000400050006000500070007000800`      // 0 blob 1 bat 2 beast 3 goblin 4 crab 5 ghost 6 golem 7 dragon 8 king
    const F_COL = hex`07000a000d000700020009000d000c00020006000a00`

    class Hero {
        idx: number; lv: number; exp: number; hp: number; maxhp: number; mp: number; maxmp: number
        atk: number; def: number; mag: number; spd: number; atb: number; defend: boolean; flash: number
        constructor(i: number) {
            this.idx = i; this.lv = 1; this.exp = 0
            this.maxhp = H_HP[i]; this.hp = this.maxhp; this.maxmp = H_MP[i]; this.mp = this.maxmp
            this.atk = H_ATK[i]; this.def = H_DEF[i]; this.mag = H_MAG[i]; this.spd = H_SPD[i]
            this.atb = Math.random() * 50; this.defend = false; this.flash = 0
        }
    }
    class Foe {
        k: number; hp: number; atb: number; x: number; y: number; flash: number; turns: number
        constructor(k: number, x: number, y: number) {
            this.k = k; this.hp = OS.rd(F_HP, k); this.atb = Math.random() * 60; this.x = x; this.y = y; this.flash = 0; this.turns = 0
        }
    }

    // modes
    const M_MAP = 0
    const M_BATTLE = 1
    const M_TOWN = 2
    const M_DUNGEON = 3
    const M_STATUS = 4
    const M_OVER = 5
    const M_END = 6
    // battle sub-states
    const B_TIME = 0
    const B_CMD = 1
    const B_SPELL = 2
    const B_ITEM = 3
    const B_TARGET = 4
    const B_ANIM = 5
    const B_WIN = 6

    let tileImg: Image[] = []
    let heroMap: Image = null
    let party: Hero[] = []
    let save: number[] = []             // snapshot taken at the inn: restore on defeat
    let items: number[] = [3, 1, 1]
    let gold = 60
    let foes: Foe[] = []
    let clock: OS.Clock = null
    let mode = M_MAP
    // map
    let mx = 7
    let my = 16
    let moveDir = -1
    let moveP = 0
    let steps = 15
    let caveDone = false
    let msg = ""
    let msgT = 0
    let camX = 0
    let camY = 0
    // town
    let townSel = 0
    let shop = false
    // dungeon
    let dKind = 0                       // 1 cave, 2 tower
    let dFloor = 0
    let dFloors = 0
    // battle
    let bstate = B_TIME
    let bKind = 0                       // backdrop: 0 field, 1 cave, 2 tower
    let bBoss = false
    let actor = -1                      // hero choosing / acting
    let cmdSel = 0
    let subSel = 0
    let subList: number[] = []
    let pendType = 0                    // 0 attack, 1 spell, 2 item
    let pendId = 0
    let tSide = 0
    let tIdx = 0
    let animT = 0
    let animSide = 0                    // 0 hero acting, 1 foe acting
    let animWho = 0
    let animFx = 0                      // 0 slash 1 fire 2 ice 3 bolt 4 heal 5 dark
    let animTargets = 0                 // bitmask of targets (heroes bits 0-2, foes bits 4-8)
    let winLines: string[] = []
    let ready: number[] = []
    // popups
    const popX: number[] = []
    const popY: number[] = []
    const popS: string[] = []
    const popC: number[] = []
    const popT: number[] = []
    let best = 0
    let isNew = false
    let animClock = 0

    // ---------- art ----------
    function buildArt() {
        tileImg = [
            OS.pic(["88888888", "88988888", "89898888", "88888888", "88888988", "88889898", "88888888", "88888888"]),
            OS.pic(["77777777", "77767777", "77777777", "77777677", "76777777", "77777777", "77777767", "77777777"]),
            OS.pic(["77767777", "77666777", "76666677", "77ee7767", "7777766a", "77776666", "777777e7", "77777777"]),
            OS.pic(["77711777", "77111177", "7711dd77", "71dddde7", "7ddddee7", "dddeeeee", "ddeeeeee", "eeeeeeee"]),
            OS.pic(["dddddddd", "dddddedd", "dddddddd", "dedddddd", "dddddddd", "dddddded", "dddddddd", "ddeddddd"]),
            OS.pic(["e8e8e8e8", "eeeeeeee", "8e8e8e8e", "eeeeeeee", "e8e8e8e8", "eeeeeeee", "8e8e8e8e", "eeeeeeee"]),
            OS.pic(["77222277", "72222227", "22222222", "7dddddd7", "7dfddfd7", "7dddddd7", "7ddffdd7", "77777777"]),
            OS.pic(["77711777", "77111177", "7711dd77", "71dfffe7", "7dfffff7", "ddfffffe", "ddfffffe", "eeeeeeee"]),
            OS.pic(["777c7777", "77cccc77", "77cbcc77", "77cccc77", "77cbbc77", "77cccc77", "7cccccc7", "77777777"])
        ]
        heroMap = OS.pic(["..bbbb..", ".b1111b.", ".b1d1db.", ".bdddd..", "b99999b.", ".9b99b9.", "..9..9..", ".bb..bb."])
        for (let i = 0; i < 10; i++) { popX.push(0); popY.push(0); popS.push(""); popC.push(1); popT.push(9) }
    }

    function tileAt(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 0
        return TILECH.indexOf(MAP.charAt(y * MW + x))
    }
    function walkable(t: number): boolean { return t != 0 && t != 3 }
    function tierAt(x: number, y: number): number {
        if (y >= 14) return 0
        if (x >= 16) return 1
        return 2
    }

    // ---------- party ----------
    function expNeed(lv: number): number { return lv * lv * 10 + 10 }
    function levelUp(h: Hero) {
        const i = h.idx
        h.lv++
        h.maxhp += G_HP[i] + randint(0, 3); h.maxmp += G_MP[i]
        h.atk += G_ATK[i]; h.def += G_DEF[i]; h.mag += G_MAG[i]; h.spd += h.lv % 2
        h.hp = h.maxhp
        h.mp = h.maxmp
    }
    function snapshot() {
        save = []
        for (const h of party) { save.push(h.lv); save.push(h.exp); save.push(h.maxhp); save.push(h.maxmp); save.push(h.atk); save.push(h.def); save.push(h.mag); save.push(h.spd) }
        save.push(gold); save.push(items[0]); save.push(items[1]); save.push(items[2]); save.push(caveDone ? 1 : 0)
    }
    function restore() {
        let k = 0
        for (const h of party) {
            h.lv = save[k++]; h.exp = save[k++]; h.maxhp = save[k++]; h.maxmp = save[k++]
            h.atk = save[k++]; h.def = save[k++]; h.mag = save[k++]; h.spd = save[k++]
            h.hp = h.maxhp; h.mp = h.maxmp
        }
        gold = save[k++]; items[0] = save[k++]; items[1] = save[k++]; items[2] = save[k++]; caveDone = save[k++] == 1
        mx = 7; my = 17; mode = M_MAP; moveDir = -1
    }
    function totalExp(): number { let s = 0; for (const h of party) s += h.exp + h.lv * 20; return s }

    function newGame() {
        party = [new Hero(0), new Hero(1), new Hero(2)]
        items = [3, 1, 1]
        gold = 60
        caveDone = false
        mx = 7; my = 17; moveDir = -1
        steps = 15
        mode = M_MAP
        isNew = false
        best = OS.hiScore(10)
        snapshot()
        say("FIND THE CAVE IN THE EAST", 3)
    }
    function say(s: string, t: number) { msg = s; msgT = t }

    // ---------- map ----------
    function updateMap(dt: number) {
        if (moveDir >= 0) {
            moveP += dt * 48
            if (moveP >= 8) {
                mx += DXS[moveDir]
                my += DYS[moveDir]
                moveDir = -1
                moveP = 0
                arrive()
            }
        }
        if (moveDir < 0 && mode == M_MAP) {
            let d = -1
            if (controller.right.isPressed()) d = 0
            else if (controller.down.isPressed()) d = 1
            else if (controller.left.isPressed()) d = 2
            else if (controller.up.isPressed()) d = 3
            if (d >= 0 && walkable(tileAt(mx + DXS[d], my + DYS[d]))) { moveDir = d; moveP = 0 }
        }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0)
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0)
        camX = Math.max(0, Math.min(MW * 8 - 160, fx - 76))
        camY = Math.max(0, Math.min(MH * 8 - 120, fy - 56))
    }

    function arrive() {
        const t = tileAt(mx, my)
        if (t == 6) { mode = M_TOWN; townSel = 0; shop = false; snapshot(); return }
        if (t == 7) { enterDungeon(1); return }
        if (t == 8) {
            if (!caveDone) { say("A DARK SEAL BLOCKS THE TOWER", 2.5); my++; return }
            enterDungeon(2)
            return
        }
        if (t == 1 || t == 2 || t == 4) {
            steps -= t == 2 ? 2 : 1
            if (steps <= 0) {
                steps = randint(12, 24)
                const tier = tierAt(mx, my)
                const n = randint(1, tier == 0 ? 2 : 3)
                const g: number[] = []
                for (let i = 0; i < n; i++) g.push(tier * 3 + randint(0, 2))
                startBattle(g, 0, false)
            }
        }
    }

    function enterDungeon(kind: number) {
        dKind = kind
        dFloor = 0
        dFloors = kind == 1 ? 3 : 4
        mode = M_DUNGEON
    }
    function dungeonBattle() {
        dFloor++
        const kind = dKind
        if (dFloor >= dFloors) { startBattle([kind == 1 ? 9 : 10], kind, true); return }
        const tier = kind == 1 ? 1 : 2
        const g: number[] = []
        const n = randint(2, 3)
        for (let i = 0; i < n; i++) g.push(tier * 3 + randint(0, 2))
        startBattle(g, kind, false)
    }

    // ---------- battle ----------
    function startBattle(group: number[], kind: number, boss: boolean) {
        foes = []
        const n = group.length
        for (let i = 0; i < n; i++) {
            const big = OS.rd(F_KIND, group[i]) >= 7
            foes.push(new Foe(group[i], big ? 18 : 12 + (i % 2) * 22, big ? (OS.rd(F_KIND, group[i]) == 8 ? 28 : 38) : 16 + i * 19))
        }
        for (const h of party) { h.atb = Math.random() * 40; h.defend = false }
        bKind = kind
        bBoss = boss
        bstate = B_TIME
        ready = []
        actor = -1
        mode = M_BATTLE
        music.siren.play()
    }

    function aliveFoes(): number { let n = 0; for (const f of foes) if (f.hp > 0) n++; return n }
    function aliveHeroes(): number { let n = 0; for (const h of party) if (h.hp > 0) n++; return n }

    function pop(x: number, y: number, s: string, c: number) {
        let k = 0
        for (let i = 0; i < popT.length; i++) if (popT[i] > popT[k]) k = i
        popX[k] = x; popY[k] = y; popS[k] = s; popC[k] = c; popT[k] = -0.25    // appears at the impact
    }
    // heroes stand on a diagonal so each one reads clearly
    function heroX(i: number): number { return 120 + i * 12 }
    function heroY(i: number): number { return 8 + i * 23 }

    function physDmg(atk: number, def: number, mult: number): number {
        return Math.max(1, Math.floor((atk * 2 - def) * mult * (0.85 + Math.random() * 0.3)))
    }

    function heroAct(hi: number) {
        const h = party[hi]
        animSide = 0
        animWho = hi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        if (pendType == 0 || (pendType == 1 && pendId == 0)) {
            const f = foes[tIdx].hp > 0 ? foes[tIdx] : firstFoe()
            if (!f) return
            const mult = pendType == 1 ? 2 : 1
            if (pendType == 1) h.mp -= OS.rd(S_MP, 0)
            const d = physDmg(h.atk, OS.rd(F_DEF, f.k), mult)
            f.hp = Math.max(0, f.hp - d)
            f.flash = 0.5
            pop(f.x + 8, f.y, "" + d, 1)
            animFx = 0
            animTargets = 1 << (4 + foes.indexOf(f))
        } else if (pendType == 1) {
            const s = pendId
            h.mp -= OS.rd(S_MP, s)
            animFx = s == 1 ? 1 : (s == 2 ? 2 : (s == 3 ? 3 : 4))
            if (OS.rd(S_TGT, s) == 0 || OS.rd(S_TGT, s) == 1) {
                for (let i = 0; i < foes.length; i++) {
                    const f = foes[i]
                    if (f.hp <= 0) continue
                    if (OS.rd(S_TGT, s) == 0 && i != tIdx) continue
                    const weak = OS.rd(F_WEAK, f.k) == OS.rd(S_EL, s)
                    const d = Math.max(1, Math.floor((OS.rd(S_POW, s) + h.mag * 2.2) * (weak ? 2 : 1) * (0.9 + Math.random() * 0.2) - OS.rd(F_DEF, f.k) / 2))
                    f.hp = Math.max(0, f.hp - d)
                    f.flash = 0.5
                    pop(f.x + 8, f.y, "" + d, weak ? 5 : 1)
                    animTargets |= 1 << (4 + i)
                }
            } else {
                for (let i = 0; i < 3; i++) {
                    const a = party[i]
                    if (OS.rd(S_TGT, s) == 3 ? a.hp <= 0 : i != tIdx) continue
                    if (OS.rd(S_TGT, s) == 4) {
                        if (a.hp > 0) continue
                        a.hp = Math.floor(a.maxhp / 2)
                        pop(heroX(i), heroY(i), "LIFE", 7)
                    } else {
                        if (a.hp <= 0) continue
                        const v = Math.floor(OS.rd(S_POW, s) + h.mag * 2.5)
                        a.hp = Math.min(a.maxhp, a.hp + v)
                        pop(heroX(i), heroY(i), "" + v, 7)
                    }
                    animTargets |= 1 << i
                }
            }
        } else {
            const it = pendId
            items[it]--
            const a = party[tIdx]
            animFx = 4
            animTargets = 1 << tIdx
            if (it == 0 && a.hp > 0) { a.hp = Math.min(a.maxhp, a.hp + 60); pop(heroX(tIdx), heroY(tIdx), "60", 7) }
            else if (it == 1 && a.hp > 0) { a.mp = Math.min(a.maxmp, a.mp + 25); pop(heroX(tIdx), heroY(tIdx), "MP", 9) }
            else if (it == 2 && a.hp <= 0) { a.hp = Math.floor(a.maxhp / 2); pop(heroX(tIdx), heroY(tIdx), "LIFE", 7) }
        }
        h.atb = 0
        OS.blip(animFx == 0 ? 200 : 700, 40)
    }

    function firstFoe(): Foe { for (const f of foes) if (f.hp > 0) return f; return null }

    function foeAct(fi: number) {
        const f = foes[fi]
        f.atb = 0
        f.turns++
        animSide = 1
        animWho = fi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        // pick a target, preferring someone already hurt
        let ti = randint(0, 2)
        for (let k = 0; k < 3 && party[ti].hp <= 0; k++) ti = (ti + 1) % 3
        if (Math.random() < 0.3) for (let i = 0; i < 3; i++) if (party[i].hp > 0 && party[i].hp < party[ti].hp) ti = i
        const nova = f.k == 10 && f.turns % 3 == 0
        const cast = OS.rd(F_MAG, f.k) > 0 && (nova || Math.random() < 0.4)
        if (cast) {
            animFx = 5
            const all = nova || (f.k >= 9 && Math.random() < 0.5)
            for (let i = 0; i < 3; i++) {
                const h = party[i]
                if (h.hp <= 0 || (!all && i != ti)) continue
                let d = Math.max(1, Math.floor((OS.rd(F_MAG, f.k) * (nova ? 2.2 : 1.6)) * (0.85 + Math.random() * 0.3) - h.mag / 2))
                if (h.defend) d = Math.floor(d / 2)
                h.hp = Math.max(0, h.hp - d)
                h.flash = 0.5
                pop(heroX(i), heroY(i), "" + d, 2)
                animTargets |= 1 << i
            }
        } else {
            animFx = 0
            const h = party[ti]
            let d = physDmg(OS.rd(F_ATK, f.k), h.def, 1)
            if (h.defend) d = Math.floor(d / 2)
            h.hp = Math.max(0, h.hp - d)
            h.flash = 0.5
            pop(heroX(ti), heroY(ti), "" + d, 2)
            animTargets = 1 << ti
        }
        music.zapped.play()
    }

    function battleTick(dt: number) {
        for (const f of foes) if (f.flash > 0) f.flash -= dt
        for (const h of party) if (h.flash > 0) h.flash -= dt
        if (bstate == B_ANIM) {
            animT += dt
            if (animT > 0.8) {
                if (aliveFoes() == 0) { victory(); return }
                if (aliveHeroes() == 0) {
                    mode = M_OVER
                    isNew = OS.submitScore(10, totalExp())
                    best = OS.hiScore(10)
                    music.wawawawaa.play()
                    return
                }
                bstate = B_TIME
            }
            return
        }
        if (bstate != B_TIME) return
        // ready heroes get the menu (time waits while choosing)
        for (let i = 0; i < ready.length; i++) if (party[ready[i]].hp <= 0) { ready.removeAt(i); i-- }
        if (ready.length > 0) { openCmd(ready.shift()); return }
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            if (h.hp <= 0) { h.atb = 0; continue }
            if (h.atb < 100) {
                h.atb += h.spd * dt * 7
                if (h.atb >= 100) { h.atb = 100; h.defend = false; ready.push(i); OS.blip(1200, 20) }
            }
        }
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i]
            if (f.hp <= 0) continue
            f.atb += OS.rd(F_SPD, f.k) * dt * 7
            if (f.atb >= 100) { foeAct(i); return }
        }
    }

    function openCmd(i: number) {
        actor = i
        cmdSel = 0
        bstate = B_CMD
    }

    function victory() {
        let exp = 0
        let g = 0
        for (const f of foes) { exp += OS.rd(F_EXP, f.k); g += OS.rd(F_GOLD, f.k) }
        gold += g
        winLines = ["VICTORY!", "EXP " + exp + "   GOLD " + g]
        for (const h of party) {
            if (h.hp <= 0) continue
            h.exp += exp
            while (h.exp >= expNeed(h.lv) && h.lv < 30) {
                levelUp(h)
                winLines.push(H_NAME[h.idx] + " IS NOW LEVEL " + h.lv)
                for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) == h.lv) winLines.push(" LEARNED " + S_NAME[s])
            }
        }
        if (bBoss && dKind == 1) { caveDone = true; winLines.push("THE TOWER SEAL IS BROKEN!") }
        bstate = B_WIN
        music.powerUp.play()
    }

    function afterVictory() {
        if (bBoss && dKind == 2) {
            mode = M_END
            isNew = OS.submitScore(10, totalExp() + gold)
            best = OS.hiScore(10)
            return
        }
        if (bKind > 0 && !bBoss) { mode = M_DUNGEON; return }
        if (bBoss) { mode = M_MAP; my++; say(dKind == 1 ? "NOW CLIMB THE TOWER (NORTH-WEST)" : "", 3); return }
        mode = M_MAP
    }

    // command list for the acting hero
    function cmdNames(): string[] {
        return ["FIGHT", party[actor].idx == 0 ? "SKILL" : "MAGIC", "ITEM", "DEFEND", "RUN"]
    }
    function buildSpellList() {
        subList = []
        const h = party[actor]
        for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) <= h.lv) subList.push(s)
        subSel = 0
    }

    // ---------- input ----------
    function onDir(dx: number, dy: number) {
        if (mode == M_BATTLE) {
            if (bstate == B_CMD) cmdSel = (cmdSel + dy + 5) % 5
            else if (bstate == B_SPELL) { if (subList.length > 0) subSel = (subSel + dy + subList.length) % subList.length }
            else if (bstate == B_ITEM) subSel = (subSel + dy + 3) % 3
            else if (bstate == B_TARGET) {
                const n = tSide == 0 ? foes.length : 3
                for (let k = 0; k < n; k++) {
                    tIdx = (tIdx + (dy != 0 ? dy : dx) + n) % n
                    if (tSide == 0 ? foes[tIdx].hp > 0 : true) break
                }
            }
            OS.blip(900, 10)
        } else if (mode == M_TOWN) {
            const n = shop ? 4 : 3
            townSel = (townSel + dy + n) % n
            OS.blip(900, 10)
        }
    }

    function chooseTarget(side: number) {
        tSide = side
        tIdx = 0
        if (side == 0) { while (tIdx < foes.length && foes[tIdx].hp <= 0) tIdx++ }
        else tIdx = actor
        bstate = B_TARGET
    }

    function onA() {
        if (msgT > 0 && mode == M_MAP) { msgT = 0; return }
        if (mode == M_OVER) { restore(); return }
        if (mode == M_END) { newGame(); return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_DUNGEON) { dungeonBattle(); return }
        if (mode == M_TOWN) {
            if (!shop) {
                if (townSel == 0) {
                    if (gold >= 10) { gold -= 10; for (const h of party) { h.hp = h.maxhp; h.mp = h.maxmp } snapshot(); say("YOU REST AT THE INN", 2); music.baDing.play() }
                    else say("NOT ENOUGH GOLD", 2)
                } else if (townSel == 1) { shop = true; townSel = 0 }
                else { mode = M_MAP; my++ }
            } else {
                if (townSel == 3) { shop = false; townSel = 1; return }
                if (gold >= I_COST[townSel] && items[townSel] < 9) { gold -= I_COST[townSel]; items[townSel]++; OS.blip(1300, 30) }
                else say(items[townSel] >= 9 ? "YOU CAN'T CARRY MORE" : "NOT ENOUGH GOLD", 1.5)
            }
            return
        }
        if (mode != M_BATTLE) return
        if (bstate == B_WIN) {
            if (winLines.length > 4) { winLines.removeAt(2); return }
            afterVictory()
            return
        }
        if (bstate == B_CMD) {
            if (cmdSel == 0) { pendType = 0; chooseTarget(0) }
            else if (cmdSel == 1) { buildSpellList(); bstate = B_SPELL }
            else if (cmdSel == 2) { subSel = 0; bstate = B_ITEM }
            else if (cmdSel == 3) { party[actor].defend = true; party[actor].atb = 0; bstate = B_TIME }
            else {
                if (!bBoss && Math.random() < 0.6) { mode = bKind > 0 ? M_DUNGEON : M_MAP; if (bKind > 0) dFloor-- }
                else { say("CAN'T ESCAPE!", 1); party[actor].atb = 0; bstate = B_TIME }
            }
        } else if (bstate == B_SPELL) {
            if (subList.length == 0) return
            const s = subList[subSel]
            if (party[actor].mp < OS.rd(S_MP, s)) { OS.blip(120, 60); return }
            pendType = 1
            pendId = s
            if (OS.rd(S_TGT, s) == 1 || OS.rd(S_TGT, s) == 3) heroAct(actor)
            else chooseTarget(OS.rd(S_TGT, s) == 0 ? 0 : 1)
        } else if (bstate == B_ITEM) {
            if (items[subSel] <= 0) { OS.blip(120, 60); return }
            pendType = 2
            pendId = subSel
            chooseTarget(1)
        } else if (bstate == B_TARGET) {
            heroAct(actor)
        }
    }

    function onB() {
        if (mode == M_MAP && moveDir < 0) { mode = M_STATUS; return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_OVER || mode == M_END) { OS.toMenu(); return }
        if (mode == M_DUNGEON) { mode = M_MAP; my++; return }      // retreat
        if (mode == M_TOWN) { if (shop) { shop = false; townSel = 1 } else { mode = M_MAP; my++ } return }
        if (mode != M_BATTLE) return
        if (bstate == B_SPELL || bstate == B_ITEM) bstate = B_CMD
        else if (bstate == B_TARGET) bstate = pendType == 0 ? B_CMD : (pendType == 1 ? B_SPELL : B_ITEM)
    }

    function update() {
        const dt = clock.tick(0.05)
        animClock += dt
        for (let i = 0; i < popT.length; i++) if (popT[i] < 2) popT[i] += dt
        if (msgT > 0) msgT -= dt
        if (mode == M_MAP) updateMap(dt)
        else if (mode == M_BATTLE) battleTick(dt)
    }

    // ---------- drawing ----------
    function win(t: Image, x: number, y: number, w: number, h: number) {
        t.fillRect(x, y, w, h, 8)
        t.fillRect(x, y + h - (h >> 2), w, h >> 2, 12)
        t.drawRect(x, y, w, h, 1)
        t.drawRect(x + 1, y + 1, w - 2, h - 2, 9)
    }

    function drawHeroB(t: Image, i: number, x: number, y: number) {
        const h = party[i]
        if (h.hp <= 0) { t.fillRect(x - 6, y + 10, 14, 4, i == 0 ? 11 : (i == 1 ? 10 : 1)); t.fillRect(x + 8, y + 10, 4, 4, 13); return }
        const fl = h.flash > 0 && Math.floor(h.flash * 20) % 2 == 0
        const body = fl ? 1 : (i == 0 ? 11 : (i == 1 ? 10 : 1))
        t.fillRect(x - 3, y + 4, 8, 8, body)
        t.fillRect(x - 3, y + 12, 3, 4, i == 0 ? 12 : body)
        t.fillRect(x + 2, y + 12, 3, 4, i == 0 ? 12 : body)
        t.fillRect(x - 2, y - 1, 6, 5, 13)
        t.setPixel(x - 1, y + 1, 15)
        if (i == 0) { t.fillRect(x - 3, y - 2, 8, 2, 11); t.drawLine(x - 6, y + 2, x - 6, y + 12, 1); t.fillRect(x - 8, y + 9, 5, 2, 14) }
        else if (i == 1) { t.fillRect(x - 3, y - 2, 8, 2, 10); t.fillRect(x - 1, y - 5, 4, 3, 10); t.fillRect(x, y - 7, 2, 2, 10); t.drawLine(x - 6, y - 2, x - 6, y + 14, 14); t.setPixel(x - 6, y - 3, 5) }
        else { t.fillRect(x - 3, y - 2, 8, 2, 1); t.fillRect(x, y + 6, 2, 5, 2); t.fillRect(x - 1, y + 7, 4, 1, 2) }
        if (h.defend) t.drawRect(x - 9, y - 3, 3, 8, 9)
        if (bstate == B_CMD || bstate == B_SPELL || bstate == B_ITEM || bstate == B_TARGET) if (actor == i) t.fillRect(x + 1, y - 10, 2, 3, 5)
    }

    function drawFoe(t: Image, f: Foe) {
        if (f.hp <= 0) return
        const fl = f.flash > 0 && Math.floor(f.flash * 20) % 2 == 0
        const c = fl ? 1 : OS.rd(F_COL, f.k)
        const x = f.x
        const y = f.y
        const k = OS.rd(F_KIND, f.k)
        const bob = Math.floor(animClock * 3 + f.x) % 2
        if (k == 0) { t.fillCircle(x + 8, y + 10 + bob, 7, c); t.fillRect(x + 1, y + 10, 15, 6, c); t.fillRect(x + 4, y + 7, 2, 2, 15); t.fillRect(x + 10, y + 7, 2, 2, 15) }
        else if (k == 1) { t.fillCircle(x + 8, y + 8, 3, c); for (let s = -1; s <= 1; s += 2) { t.drawLine(x + 8, y + 8, x + 8 + s * 9, y + 3 + bob * 6, c); t.drawLine(x + 8 + s * 9, y + 3 + bob * 6, x + 8 + s * 5, y + 11, c) } t.setPixel(x + 7, y + 7, 2); t.setPixel(x + 9, y + 7, 2) }
        else if (k == 2) { t.fillRect(x + 2, y + 6, 14, 7, c); t.fillRect(x, y + 3, 6, 6, c); t.setPixel(x + 1, y + 5, 2); for (let l = 0; l < 4; l++) t.fillRect(x + 3 + l * 4, y + 13, 2, 4 - (l + bob) % 2, c); t.drawLine(x + 16, y + 7, x + 19, y + 4, c) }
        else if (k == 3) { t.fillRect(x + 4, y + 5, 8, 8, c); t.fillCircle(x + 8, y + 2, 4, c); t.setPixel(x + 6, y + 1, 2); t.setPixel(x + 10, y + 1, 2); t.fillRect(x + 4, y + 13, 3, 4, 14); t.fillRect(x + 9, y + 13, 3, 4, 14); t.drawLine(x + 13, y + 6, x + 17, y + bob, 13) }
        else if (k == 4) { t.fillCircle(x + 8, y + 11, 6, c); t.fillCircle(x + 1, y + 6 - bob, 3, c); t.fillCircle(x + 15, y + 6 - bob, 3, c); t.setPixel(x + 6, y + 8, 15); t.setPixel(x + 10, y + 8, 15) }
        else if (k == 5) { t.fillCircle(x + 8, y + 7, 6, c); t.fillRect(x + 2, y + 7, 13, 6, c); for (let w = 0; w < 4; w++) t.fillRect(x + 2 + w * 4, y + 13, 2, 2 + (w + bob) % 2 * 2, c); t.fillRect(x + 5, y + 5, 2, 3, 15); t.fillRect(x + 10, y + 5, 2, 3, 15) }
        else if (k == 6) { t.fillRect(x, y, 18, 20, c); t.fillRect(x - 4, y + 4, 4, 12, c); t.fillRect(x + 18, y + 4, 4, 12, c); t.fillRect(x + 4, y + 4, 3, 2, 2); t.fillRect(x + 11, y + 4, 3, 2, 2); t.drawLine(x + 2, y + 12, x + 15, y + 12, 14) }
        else if (k == 7) {
            t.fillRect(x + 6, y + 10, 22, 12, c); t.fillRect(x, y + 2, 9, 8, c); t.fillRect(x + 4, y + 8, 5, 6, c)
            t.setPixel(x + 2, y + 4, 5); t.setPixel(x + 3, y + 4, 5)
            t.drawLine(x + 14, y + 10, x + 22, y - 6 + bob * 3, c); t.drawLine(x + 22, y - 6 + bob * 3, x + 30, y + 8, c); t.drawLine(x + 14, y + 10, x + 30, y + 8, c)
            for (let l = 0; l < 3; l++) t.fillRect(x + 9 + l * 7, y + 22, 3, 4, c)
            t.drawLine(x + 28, y + 16, x + 36, y + 12, c)
        } else {
            t.fillRect(x + 4, y + 8, 22, 28, c); t.fillRect(x, y + 12, 6, 18, c); t.fillRect(x + 24, y + 12, 6, 18, c)
            t.fillCircle(x + 15, y + 4, 6, 12); t.fillRect(x + 12, y + 2, 2, 2, 2); t.fillRect(x + 17, y + 2, 2, 2, 2)
            for (let p = 0; p < 4; p++) t.fillRect(x + 9 + p * 4, y - 4, 2, 3, 5)
            t.fillCircle(x + 15, y + 20, 3 + bob, 2)
        }
    }

    function drawFx(t: Image) {
        if (bstate != B_ANIM || animT > 0.45) return
        const p = animT / 0.45
        for (let i = 0; i < 3; i++) if (animTargets & (1 << i)) fxAt(t, heroX(i), heroY(i) + 6, p)
        for (let i = 0; i < foes.length; i++) if (animTargets & (1 << (4 + i))) fxAt(t, foes[i].x + 9, foes[i].y + 9, p)
    }
    function fxAt(t: Image, x: number, y: number, p: number) {
        if (animFx == 0) { const o = Math.floor(p * 12) - 6; t.drawLine(x - 6 + o, y - 8, x + 2 + o, y + 6, 1); t.drawLine(x - 3 + o, y - 8, x + 5 + o, y + 6, 9) }
        else if (animFx == 1) { t.fillCircle(x, y, Math.floor(3 + p * 8), 2); t.fillCircle(x, y, Math.floor(2 + p * 4), 4); t.fillCircle(x, y, 2, 5) }
        else if (animFx == 2) { for (let k = 0; k < 4; k++) { const a = k * 1.57 + p * 3; const r = 10 - p * 8; t.fillRect(x + Math.round(Math.cos(a) * r) - 1, y + Math.round(Math.sin(a) * r) - 1, 3, 3, 9) } t.fillRect(x - 1, y - 1, 3, 3, 1) }
        else if (animFx == 3) { let lx = x; let ly = y - 30; for (let k = 0; k < 5; k++) { const nx = x + randint(-4, 4); const ny = ly + 7; t.drawLine(lx, ly, nx, ny, 5); lx = nx; ly = ny } }
        else if (animFx == 4) { for (let k = 0; k < 5; k++) t.setPixel(x - 6 + k * 3, y + 6 - Math.floor(p * 14) - (k % 2) * 3, 7) }
        else { t.fillCircle(x, y, Math.floor(10 - p * 8), 12); t.fillCircle(x, y, Math.floor(6 - p * 5), 10) }
    }

    function renderMap(t: Image) {
        const cx = Math.floor(camX)
        const cy = Math.floor(camY)
        const tx0 = cx >> 3
        const ty0 = cy >> 3
        for (let ty = ty0; ty <= ty0 + 15 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 20 && tx < MW; tx++) {
                let k = tileAt(tx, ty)
                if (k == 0 && (Math.floor(animClock * 2) + tx + ty) % 2 == 0) { t.drawImage(tileImg[0], tx * 8 - cx + 1, ty * 8 - cy); continue }
                t.drawImage(tileImg[k], tx * 8 - cx, ty * 8 - cy)
            }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0) - cx
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0) - cy
        t.drawTransparentImage(heroMap, Math.floor(fx), Math.floor(fy) - (moveDir >= 0 ? Math.floor(moveP / 4) % 2 : 0))
        const region = my >= 14 ? "MEADOWS" : (mx >= 16 ? "EAST HILLS" : "DARK WOODS")
        win(t, 0, 0, 74, 11)
        t.print(region, 4, 3, 1, image.font5)
        win(t, 112, 0, 48, 11)
        t.print(gold + "G", 116, 3, 5, image.font5)
    }

    function renderBattle(t: Image) {
        const top = bKind == 0 ? 9 : (bKind == 1 ? 12 : 10)
        const ground = bKind == 0 ? 7 : (bKind == 1 ? 14 : 12)
        t.fillRect(0, 0, 160, 50, top)
        t.fillRect(0, 50, 160, 28, ground)
        for (let k = 0; k < 6; k++) t.drawLine(0, 52 + k * 5, 159, 52 + k * 5, bKind == 0 ? 6 : 15)
        for (const f of foes) {
            const step = bstate == B_ANIM && animSide == 1 && foes[animWho] == f && animT < 0.3 ? 6 : 0
            f.x += step
            drawFoe(t, f)
            f.x -= step
        }
        for (let i = 0; i < 3; i++) {
            const step = bstate == B_ANIM && animSide == 0 && animWho == i && animT < 0.35 ? -10 : 0
            drawHeroB(t, i, heroX(i) + step, heroY(i))
        }
        drawFx(t)
        for (let i = 0; i < popT.length; i++) {
            if (popT[i] < 0 || popT[i] > 0.9) continue
            const y = Math.floor(popY[i] - popT[i] * 14)
            t.print(popS[i], popX[i] - popS[i].length * 3 + 1, y + 1, 15, image.font5)
            t.print(popS[i], popX[i] - popS[i].length * 3, y, popC[i], image.font5)
        }
        // target cursor
        if (bstate == B_TARGET) {
            const blink = Math.floor(animClock * 6) % 2
            if (tSide == 0) { const f = foes[tIdx]; t.fillRect(f.x - 6 + blink, f.y + 6, 4, 3, 5); OS.center(t, F_NAME[f.k], 2, 1, image.font5) }
            else { t.fillRect(heroX(tIdx) - 14 + blink, heroY(tIdx) + 4, 4, 3, 5); OS.center(t, H_NAME[tIdx], 2, 1, image.font5) }
        }
        // status window
        win(t, 0, 78, 160, 42)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 82 + i * 12
            const nameC = actor == i && bstate >= B_CMD && bstate <= B_TARGET ? 5 : (h.hp <= 0 ? 2 : 1)
            t.print(H_NAME[i], 4, y, nameC, image.font5)
            t.print(h.hp + "/" + h.maxhp, 32, y, h.hp < h.maxhp / 4 ? 5 : 1, image.font5)
            t.print("M" + h.mp, 82, y, 9, image.font5)
            t.fillRect(110, y + 1, 46, 4, 15)
            t.fillRect(110, y + 1, Math.floor(46 * h.atb / 100), 4, h.atb >= 100 ? 5 : 9)
        }
        // command / sub menus
        if (bstate == B_CMD) {
            const names = cmdNames()
            win(t, 62, 22, 46, 54)
            for (let i = 0; i < 5; i++) t.print((cmdSel == i ? ">" : " ") + names[i], 65, 26 + i * 10, cmdSel == i ? 5 : 1, image.font5)
        } else if (bstate == B_SPELL) {
            win(t, 42, 22, 64, 54)
            if (subList.length == 0) t.print("NONE", 48, 28, 1, image.font5)
            for (let i = 0; i < subList.length; i++) {
                const s = subList[i]
                const ok = party[actor].mp >= OS.rd(S_MP, s)
                t.print((subSel == i ? ">" : " ") + S_NAME[s] + " " + OS.rd(S_MP, s), 45, 26 + i * 10, subSel == i ? 5 : (ok ? 1 : 11), image.font5)
            }
        } else if (bstate == B_ITEM) {
            win(t, 36, 22, 70, 40)
            for (let i = 0; i < 3; i++) t.print((subSel == i ? ">" : " ") + I_NAME[i] + " " + items[i], 39, 26 + i * 10, subSel == i ? 5 : (items[i] > 0 ? 1 : 11), image.font5)
        } else if (bstate == B_WIN) {
            win(t, 6, 14, 148, 56)
            for (let i = 0; i < Math.min(4, winLines.length); i++) OS.center(t, winLines[i], 20 + i * 11, i == 0 ? 5 : 1, i == 0 ? image.font8 : image.font5)
        }
        if (bBoss && bstate == B_TIME) OS.center(t, F_NAME[foes[0].k], 2, 2, image.font5)
    }

    function renderTown(t: Image) {
        t.fill(14)
        for (let k = 0; k < 5; k++) { t.fillRect(8 + k * 32, 20, 24, 20, 13); t.fillRect(6 + k * 32, 14, 28, 7, 2); t.fillRect(17 + k * 32, 30, 6, 10, 15) }
        t.fillRect(0, 40, 160, 80, 13)
        win(t, 30, 50, 100, 56)
        OS.center(t, shop ? "ITEM SHOP" : "TOWN OF ELM", 54, 5, image.font5)
        const opts = shop ? [I_NAME[0] + " " + I_COST[0] + "G", I_NAME[1] + " " + I_COST[1] + "G", I_NAME[2] + " " + I_COST[2] + "G", "BACK"] : ["INN 10G", "SHOP", "LEAVE"]
        for (let i = 0; i < opts.length; i++) t.print((townSel == i ? ">" : " ") + opts[i], 40, 66 + i * 9, townSel == i ? 5 : 1, image.font5)
        if (shop && townSel < 3) t.print("HAVE " + items[townSel], 96, 66 + townSel * 9, 9, image.font5)
        win(t, 112, 0, 48, 11)
        t.print(gold + "G", 116, 3, 5, image.font5)
    }

    function renderStatus(t: Image) {
        renderMap(t)
        win(t, 6, 14, 148, 98)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 19 + i * 24
            t.print(H_NAME[i] + "  LV " + h.lv, 12, y, 5, image.font5)
            t.print("HP " + h.hp + "/" + h.maxhp + "  MP " + h.mp + "/" + h.maxmp, 12, y + 8, 1, image.font5)
            t.print("NEXT " + (expNeed(h.lv) - h.exp) + " EXP", 12, y + 15, 9, image.font5)
        }
        t.print("POT " + items[0] + "  ETH " + items[1] + "  PHX " + items[2], 12, 92, 1, image.font5)
        t.print("GOLD " + gold, 12, 101, 5, image.font5)
    }

    function render(t: Image) {
        if (mode == M_MAP) renderMap(t)
        else if (mode == M_BATTLE) renderBattle(t)
        else if (mode == M_TOWN) renderTown(t)
        else if (mode == M_STATUS) renderStatus(t)
        else if (mode == M_DUNGEON) {
            t.fill(dKind == 1 ? 15 : 12)
            for (let k = 0; k < 8; k++) t.fillRect(k * 20 + 4, 30, 12, 60, dKind == 1 ? 14 : 10)
            win(t, 16, 36, 128, 48)
            OS.center(t, (dKind == 1 ? "CAVE" : "TOWER") + " - FLOOR " + (dFloor + 1) + "/" + dFloors, 41, 5, image.font5)
            OS.center(t, dFloor + 1 >= dFloors ? "A GREAT EVIL WAITS..." : "MONSTERS LURK AHEAD", 53, 1, image.font5)
            OS.center(t, "A: GO ON   B: RETREAT", 70, 9, image.font5)
        } else if (mode == M_OVER) {
            t.fill(15)
            OS.center(t, "THE PARTY HAS FALLEN", 40, 2, image.font5)
            OS.center(t, "A: RETRY FROM THE INN", 60, 1, image.font5)
            OS.center(t, "B: MENU", 72, 1, image.font5)
        } else if (mode == M_END) {
            t.fill(12)
            t.fillCircle(80, 38, 12, 9); t.fillCircle(80, 38, 6, 1)
            OS.center(t, "THE CRYSTAL SHINES AGAIN", 60, 5, image.font5)
            OS.center(t, "SCORE " + (totalExp() + gold) + (isNew ? "  NEW RECORD!" : "  BEST " + best), 74, 1, image.font5)
            OS.center(t, "A: NEW GAME   B: MENU", 90, 9, image.font5)
        }
        if (msgT > 0 && (mode == M_MAP || mode == M_TOWN || mode == M_BATTLE)) {
            win(t, 4, 100, 152, 16)
            OS.center(t, msg, 105, 1, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, onA)
        controller.B.onEvent(ControllerButtonEvent.Pressed, onB)
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { onDir(0, -1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { onDir(0, 1) })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { onDir(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { onDir(1, 0) })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(8)
        m.fillRect(0, 17, 24, 7, 12)
        m.drawRect(0, 0, 24, 24, 1)
        // a crystal and a sword
        m.fillRect(14, 4, 5, 9, 9); m.fillRect(15, 2, 3, 2, 9); m.fillRect(15, 13, 3, 2, 9); m.fillRect(15, 5, 1, 6, 1)
        m.drawLine(4, 18, 11, 5, 1); m.drawLine(5, 18, 12, 5, 11); m.drawLine(3, 14, 9, 17, 14)
        m.fillRect(3, 19, 3, 2, 5)
        return m
    }

    OS.register(10, "CRYSTAL SAGA", "Turn-based fantasy RPG", "RPG", start, icon)
}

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

// ============================================================
OS.boot()
