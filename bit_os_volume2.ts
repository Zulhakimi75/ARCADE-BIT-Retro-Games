// ============================================================
//  CYTRON-RETRO  (BIT-OS 6)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 2: ARCADE
//   GLOOMBOUND   dark monster-taming RPG
//   IRON STORM   run-and-gun
//   FIST CLASH   1-on-1 fighter
//
//  HOW IT WORKS
//   Every game is a self-contained module that registers itself with
//   OS.register(). Picking a game stores its id in flash and resets the
//   board, so the chosen game boots with ALL of the RAM to itself and
//   nothing is built for games that are not running.
//
//  HOME          Left/Right choose, A open
//  GAME TITLE    Up/Down + A: NEW GAME, CONTINUE (saved game), MOVE LIST, EXIT
//  IN ANY GAME   MENU button (or hold A+B in most games) opens the game menu:
//                RESUME, MOVE LIST, SAVE GAME, game options, SOUND, EXIT
//  High scores and saved games are kept in flash per game.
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
        moves: string
        constructor(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image, moves: string) {
            this.id = id; this.name = name; this.desc = desc; this.tag = tag; this.start = start; this.icon = icon; this.moves = moves
        }
    }
    export const games: Game[] = []
    let volName = "BIT-OS"
    let volShort = "BIT-OS"

    // called once by each game module (at the end of its namespace)
    // moves: "KEY=ACTION;KEY=ACTION;..." shown in the MOVE LIST
    export function register(id: number, name: string, desc: string, tag: string, start: () => void, icon: () => Image, moves: string) {
        games.push(new Game(id, name, desc, tag, start, icon, moves))
    }

    export function volume(name: string) {
        volName = name
        const c = name.indexOf(": ")
        volShort = name.indexOf("VOLUME ") == 0 && c > 0 ? "V" + name.substr(7, c - 7) + " " + name.substr(c + 2) : name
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
    export function clamp(v: number, a: number, b: number): number {
        return v < a ? a : (v > b ? b : v)
    }
    const KEY_LAUNCH = "os_launch"
    const KEY_SEL = "os_sel"
    const KEY_MUTE = "os_mute"

    // stock Arcade palette: the OS screens always use it, so every game's menus look the same
    const DEF = hex`000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad10a6dd8e2ec4a4839f5c406ce5cdc491463d000000`
    let gamePal: Buffer = null

    // games set their palette through here so the menu can restore it
    export function palette(p: Buffer) {
        gamePal = p
        if (!menuOn) image.setPalette(p)      // from a menu option: applied on RESUME
    }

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
        settings.writeNumber(KEY_SEL, id)        // remembered as a game id
        settings.writeNumber(KEY_LAUNCH, id)
        control.reset()
    }

    export function toMenu() {
        control.reset()
    }

    // short non-blocking beep, rate limited so it can never flood the scheduler
    let lastBlip = 0
    export function blip(freq: number, ms: number) {
        if (muted) return
        const now = control.millis()
        if (now - lastBlip < 45) return
        lastBlip = now
        control.runInParallel(function () { music.playTone(freq, ms) })
    }

    export function center(t: Image, s: string, y: number, c: number, f: image.Font) {
        t.print(s, 80 - ((s.length * f.charWidth) >> 1), y, c, f)
    }

    // text with a 1-pixel drop shadow
    export function shadow(t: Image, s: string, x: number, y: number, c: number, sh: number, f: image.Font) {
        t.print(s, x + 1, y + 1, sh, f)
        t.print(s, x, y, c, f)
    }

    // bevelled panel: fill, light top/left edge, dark bottom/right edge
    export function panel(t: Image, x: number, y: number, w: number, h: number, fill: number, lite: number, dark: number) {
        t.fillRect(x, y, w, h, fill)
        t.fillRect(x, y, w, 1, lite)
        t.fillRect(x, y, 1, h, lite)
        t.fillRect(x, y + h - 1, w, 1, dark)
        t.fillRect(x + w - 1, y, 1, h, dark)
    }

    // horizontal meter
    export function bar(t: Image, x: number, y: number, w: number, h: number, frac: number, c: number, back: number, edge: number) {
        t.fillRect(x, y, w, h, edge)
        t.fillRect(x + 1, y + 1, w - 2, h - 2, back)
        const f = Math.floor((w - 2) * clamp(frac, 0, 1))
        if (f > 0) t.fillRect(x + 1, y + 1, f, h - 2, c)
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

    // standard end-of-game card; games call it from their renderer
    export function endCard(t: Image, title: string, score: number, best: number, isNew: boolean,
        bg: number, fg: number, accent: number) {
        t.fillRect(18, 28, 124, 64, bg)
        t.drawRect(18, 28, 124, 64, fg)
        t.drawRect(20, 30, 120, 60, accent)
        t.fillRect(20, 30, 120, 16, accent)
        center(t, title, 34, bg, image.font8)
        center(t, "SCORE " + score, 51, fg, image.font5)
        center(t, isNew ? "NEW RECORD!" : "BEST " + best, 61, isNew ? accent : fg, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) center(t, "A RETRY   B MENU", 77, fg, image.font5)
    }

    // ---------- saved games ----------
    // A game calls onSave() in start() with a function that returns its state
    // as a number array (or null when it can't be saved right now) and sets
    // saveLabel (e.g. "LEVEL 3"). CONTINUE on the title screen hands that
    // array back through loadState().
    let saveHook: () => number[] = null
    let loaded: number[] = null
    export let saveLabel = ""

    export function onSave(f: () => number[]) { saveHook = f }
    export function hasSave(id: number): boolean { return settings.exists("sv" + id) }
    // the saved state when the player chose CONTINUE, otherwise null (only returned once)
    export function loadState(): number[] {
        const l = loaded
        loaded = null
        return l
    }
    // save now; quiet = no banner (used for autosaves at checkpoints)
    export function save(quiet: boolean): boolean {
        if (!saveHook) return false
        const a = saveHook()
        if (!a) { if (!quiet) toast("CAN'T SAVE HERE"); return false }
        const id = games[curGame].id
        settings.writeNumberArray("sv" + id, a)
        settings.writeString("sl" + id, saveLabel)
        toast(quiet ? "AUTOSAVED" : "GAME SAVED")
        return true
    }
    export function clearSave() {
        const id = games[curGame].id
        settings.remove("sv" + id)
        settings.remove("sl" + id)
    }

    // ---------- story dialogue (shared by the story games) ----------
    // talk(lines, names, faces, colours, done): each line is "S:text" where S is a
    // speaker digit indexing names[] and faces[]. The game is frozen under the box
    // (pushScene); A types out / advances, B skips the scene; done() runs at the end.
    // colours = [box, border, text, name tag]
    let tkLines: string[] = null
    let tkNames: string[] = null
    let tkFaces: Image[] = null
    let tkCol: number[] = null
    let tkDone: () => void = null
    let tkBg: Image = null
    let tkI = 0
    let tkN = 0
    let tkWho = 0
    let tkRows: string[] = []

    export function talking(): boolean { return tkLines != null }

    // story(): queue a scene; it opens a few frames later from the game's own update loop,
    // so a game can call it anywhere (even in start()). pal: colours to show it in (or null).
    let stQ: string[] = null
    let stNames: string[] = null
    let stFaces: Image[] = null
    let stCol: number[] = null
    let stDone: () => void = null
    let stPal: Buffer = null
    let stFrames = 0
    export function story(lines: string[], names: string[], faces: Image[], col: number[], done: () => void, pal: Buffer) {
        if (lines.length == 0) { if (done) done(); return }
        stQ = lines; stNames = names; stFaces = faces; stCol = col; stDone = done; stPal = pal
        if (stFrames == 0) game.onUpdate(storyTick)   // hooked on first use only
        stFrames = 1                                    // wait a few frames so the screen behind is current
    }
    export function storyPending(): boolean { return stQ != null }
    function storyTick() {
        stFrames++
        if (!stQ || stFrames < 4 || menuOn) return
        const l = stQ
        const d = stDone
        stQ = null
        // a scene with its own palette stands in as the game's palette while it is open,
        // so the menu dims and restores it correctly
        const g = gamePal
        if (stPal) { image.setPalette(stPal); gamePal = stPal }
        talk(l, stNames, stFaces, stCol, function () {
            gamePal = g
            if (g) image.setPalette(g)
            if (d) d()
        })
    }

    function tkLoad() {
        const ln = tkLines[tkI]
        tkWho = ln.charCodeAt(0) - 48
        let txt = ln.substr(2)
        // greedy word wrap, 19 characters a row beside the face
        tkRows = []
        while (txt.length > 19) {
            if (tkRows.length == 4) {                  // too long for the box: continue on a new page
                tkLines.insertAt(tkI + 1, ln.substr(0, 2) + txt)
                txt = ""
                break
            }
            let cut = 19
            while (cut > 0 && txt.charAt(cut) != " ") cut--
            if (cut == 0) cut = 19
            tkRows.push(txt.substr(0, cut))
            txt = txt.substr(cut + 1)
        }
        if (txt.length > 0) tkRows.push(txt)
        tkN = 0
    }

    function tkNext() {
        if (tkN < 80) { tkN = 80; return }
        tkI++
        if (tkI < tkLines.length) { tkLoad(); return }
        const d = tkDone
        tkLines = null
        tkBg = null
        game.popScene()
        if (d) d()
    }

    export function talk(lines: string[], names: string[], faces: Image[], col: number[], done: () => void) {
        tkLines = lines; tkNames = names; tkFaces = faces; tkCol = col; tkDone = done
        tkI = 0
        tkLoad()
        tkBg = screen.clone()
        game.pushScene()
        controller.A.onEvent(ControllerButtonEvent.Pressed, tkNext)
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { tkI = tkLines.length; tkN = 80; tkNext() })
        controller.menu.onEvent(ControllerButtonEvent.Pressed, openMenu)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            if (!tkLines) return
            tkN += 1.5                                  // typewriter
            t.drawImage(tkBg, 0, 0)
            t.fillRect(0, 80, 160, 40, tkCol[0])
            t.drawRect(2, 82, 156, 36, tkCol[1])
            t.fillRect(5, 86, 28, 28, 15)
            const fc = tkFaces[tkWho]
            t.drawImage(fc, 19 - (fc.width >> 1), 100 - (fc.height >> 1))
            const nm = tkNames[tkWho]
            t.fillRect(4, 72, nm.length * 6 + 6, 10, tkCol[1])
            t.print(nm, 7, 73, tkCol[3], image.font5)
            let left = Math.floor(tkN)
            for (let i = 0; i < tkRows.length && i < 4; i++) {
                const r = tkRows[i]
                t.print(left >= r.length ? r : r.substr(0, Math.max(0, left)), 38, 87 + i * 8, tkCol[2], image.font5)
                left -= r.length
            }
            if (left > 0 && (control.millis() >> 8) % 2 == 0) t.fillRect(150, 112, 4, 3, tkCol[3])
        })
    }

    // ---------- banner messages ----------
    let toastMsg = ""
    let toastT = 0
    export function toast(s: string) {
        toastMsg = s
        toastT = control.millis() + 1600
    }

    // ---------- game options shown in the game menu ----------
    let optLabel: (() => string)[] = []
    let optAct: (() => void)[] = []
    export function option(label: () => string, act: () => void) {
        optLabel.push(label)
        optAct.push(act)
    }

    // the A+B hold also opens the menu, unless a game needs that combo
    let combo = true
    export function noCombo() { combo = false }

    let muted = false
    export function isMuted(): boolean { return muted }
    function applySound() {
        music.setVolume(muted ? 0 : 128)
    }

    // ---------- move list (shared by the title screen and the game menu) ----------
    // each row: key (yellow), then its action (white) just after the key, never under it
    let mvKeys: string[] = []
    let mvActs: string[] = []
    let mvScroll = 0
    function loadMoves(g: Game) {
        mvKeys = []
        mvActs = []
        for (let p of g.moves.split(";")) {
            const e = p.indexOf("=")
            if (e < 0) continue
            mvKeys.push(p.substr(0, e))
            mvActs.push(p.substr(e + 1))
        }
        mvScroll = 0
    }

    function drawMoves(t: Image, name: string) {
        panel(t, 8, 8, 144, 104, 15, 8, 12)
        t.fillRect(9, 9, 142, 14, 8)
        shadow(t, "MOVE LIST", 12, 12, 1, 12, image.font8)
        t.print(name, 148 - name.length * 6, 13, 9, image.font5)
        const rows = 8
        for (let i = 0; i < rows; i++) {
            const k = i + mvScroll
            if (k >= mvKeys.length) break
            const y = 28 + i * 9
            if (i & 1) t.fillRect(10, y - 2, 137, 9, 12)
            t.print(mvKeys[k], 13, y, 5, image.font5)
            t.print(mvActs[k], Math.max(60, 19 + mvKeys[k].length * 6), y, 1, image.font5)
        }
        if (mvKeys.length > rows) {
            const h = Math.max(6, Math.idiv(72 * rows, mvKeys.length))
            const y = 26 + Math.idiv((72 - h) * mvScroll, mvKeys.length - rows)
            t.fillRect(148, 26, 2, 72, 12)
            t.fillRect(148, y, 2, h, 9)
        }
        t.print("UP/DOWN SCROLL   B BACK", 12, 102, 11, image.font5)
    }

    function scrollMoves(d: number) {
        mvScroll = clamp(mvScroll + d, 0, Math.max(0, mvKeys.length - 8))
    }

    function drawList(t: Image, items: string[], sel: number, x: number, y: number, w: number, step: number) {
        const blink = Math.floor(control.millis() / 250) % 2 == 0
        for (let i = 0; i < items.length; i++) {
            const yy = y + i * step
            if (i == sel) {
                t.fillRect(x, yy - 2, w, step - 1, 8)
                t.fillRect(x, yy - 2, 2, step - 1, 5)
                t.print((blink ? ">" : " ") + items[i], x + 4, yy, 1, image.font5)
            } else t.print(" " + items[i], x + 4, yy, 11, image.font5)
        }
    }

    // ---------- in-game menu ----------
    // MENU button (or holding A+B). The game is frozen with game.pushScene(),
    // the stock palette is switched in so this screen is identical in every
    // game, and the frozen frame is shown dimmed grey behind it.
    let exitHeld = 0
    let exitLast = 0
    let hintLeft = 4
    let menuOn = false
    let menuBg: Image = null
    let curGame = 0
    let mItems: string[] = []
    let mSel = 0
    let mView = 0           // 0 list, 1 move list, 2 confirm exit

    function dimMap(): Buffer {
        const p = gamePal ? gamePal : DEF
        const m = control.createBuffer(16)
        for (let i = 1; i < 16; i++) {
            const l = (p[i * 3] * 3 + p[i * 3 + 1] * 6 + p[i * 3 + 2]) / 10
            m[i] = l < 45 ? 15 : (l < 120 ? 12 : 11)
        }
        return m
    }

    function buildItems() {
        mItems = ["RESUME", "MOVE LIST"]
        if (saveHook) mItems.push("SAVE GAME")
        for (let f of optLabel) mItems.push(f())
        mItems.push(muted ? "SOUND: OFF" : "SOUND: ON")
        mItems.push("EXIT TO BIT-OS")
    }

    function closeMenu() {
        if (!menuOn) return
        menuOn = false
        menuBg = null
        game.popScene()
        if (gamePal) image.setPalette(gamePal)
        exitHeld = 0
        exitLast = control.millis()
    }

    function menuPick() {
        if (mView == 1) return
        if (mView == 2) { toMenu(); return }
        const it = mItems[mSel]
        blip(988, 30)
        if (it == "RESUME") closeMenu()
        else if (it == "MOVE LIST") { mView = 1; mvScroll = 0 }
        else if (it == "SAVE GAME") { save(false); }
        else if (it == "EXIT TO BIT-OS") mView = 2
        else if (it.indexOf("SOUND") == 0) {
            muted = !muted
            settings.writeNumber(KEY_MUTE, muted ? 1 : 0)
            applySound()
        } else {
            const base = saveHook ? 3 : 2
            const k = mSel - base
            if (k >= 0 && k < optAct.length) optAct[k]()
        }
        buildItems()
    }

    function menuBack() {
        if (mView != 0) { mView = 0; return }
        closeMenu()
    }

    function menuUpDown(d: number) {
        if (mView == 1) { scrollMoves(d); return }
        if (mView == 2) return
        mSel = (mSel + d + mItems.length) % mItems.length
        blip(660, 20)
    }

    export function openMenu() {
        if (menuOn) return
        menuOn = true
        exitHeld = 0
        mSel = 0
        mView = 0
        loadMoves(games[curGame])
        buildItems()
        menuBg = screen.clone()
        menuBg.mapRect(0, 0, 160, 120, dimMap())
        image.setPalette(DEF)
        game.pushScene()
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { menuUpDown(-1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { menuUpDown(1) })
        controller.A.onEvent(ControllerButtonEvent.Pressed, menuPick)
        controller.B.onEvent(ControllerButtonEvent.Pressed, menuBack)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, closeMenu)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            t.drawImage(menuBg, 0, 0)
            if (mView == 1) { drawMoves(t, games[curGame].name); return }
            if (mView == 2) {
                // quit confirmation: every line is at most 16 characters so it stays inside the box
                panel(t, 16, 30, 128, 60, 15, 8, 12)
                t.fillRect(17, 31, 126, 15, 8)
                center(t, "QUIT TO BIT-OS?", 35, 1, image.font8)
                if (saveHook) {
                    center(t, "UNSAVED PROGRESS", 52, 2, image.font5)
                    center(t, "WILL BE LOST", 60, 2, image.font5)
                } else center(t, "BACK TO THE MENU", 56, 11, image.font5)
                center(t, "A: YES    B: NO", 76, 5, image.font5)
                return
            }
            t.fillRect(118, 0, 42, 13, 15)
            drawBattery(t)
            const h = 34 + mItems.length * 10
            const y0 = 60 - (h >> 1)
            panel(t, 24, y0, 112, h, 15, 8, 12)
            t.fillRect(25, y0 + 1, 110, 15, 8)
            const n = games[curGame].name
            shadow(t, n, 80 - n.length * 4, y0 + 5, 1, 12, image.font8)
            drawList(t, mItems, mSel, 28, y0 + 21, 104, 10)
            if (toastT > control.millis()) {
                t.fillRect(24, y0 + h + 2, 112, 10, 7)
                center(t, toastMsg, y0 + h + 4, 15, image.font5)
            }
        })
    }

    function installExit() {
        exitLast = control.millis()
        battNimh = settings.exists("os_bat") && settings.readNumber("os_bat") == 1
        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - exitLast) / 1000))
            exitLast = now
            if (hintLeft > 0) hintLeft -= dt
            readBattery(false)
            if (!battWarned && battPct >= 0 && battPct <= 10) {
                battWarned = true                      // once per game: time to save
                toast("LOW BATTERY " + battStr + " - SAVE!")
            }
            if (combo && controller.A.isPressed() && controller.B.isPressed()) {
                exitHeld += dt
                if (exitHeld >= 0.6) openMenu()
            } else exitHeld = 0
        })
        controller.menu.onEvent(ControllerButtonEvent.Pressed, openMenu)
        // first seconds of every game: where the menu is; then banners
        scene.createRenderable(1000, function (t: Image, c: scene.Camera) {
            if (menuOn) return
            if (toastT > control.millis()) {
                t.fillRect(0, 0, 160, 10, 15)
                t.fillRect(0, 10, 160, 1, 1)
                center(t, toastMsg, 2, 1, image.font5)
            }
            if (hintLeft <= 0) return
            if (hintLeft < 0.5 && Math.floor(hintLeft * 10) % 2 == 0) return
            t.fillRect(0, 111, 160, 9, 15)
            center(t, "MENU: PAUSE, MOVES, SAVE", 113, 1, image.font5)
        })
    }

    // ---------- title screen (same layout for every game) ----------
    let tItems: string[] = []
    let tSel = 0
    let tView = 0
    let tIcon: Image = null
    let tHas = false
    let tLabel = ""

    function startGame(cont: boolean) {
        const g = games[curGame]
        loaded = null
        if (cont) {
            const a = settings.readNumberArray("sv" + g.id)
            if (a && a.length > 0) loaded = a
        }
        tIcon = null
        game.popScene()
        installExit()
        g.start()
    }

    function titlePick() {
        if (tView == 1) return
        const it = tItems[tSel]
        if (it == "CONTINUE" && !tHas) { blip(220, 60); return }
        music.powerUp.play()
        if (it == "NEW GAME") startGame(false)
        else if (it == "CONTINUE") startGame(true)
        else if (it == "MOVE LIST") { tView = 1; mvScroll = 0 }
        else toMenu()
    }

    function title() {
        const g = games[curGame]
        loadMoves(g)
        tHas = hasSave(g.id)
        tLabel = tHas && settings.exists("sl" + g.id) ? settings.readString("sl" + g.id) : ""
        tItems = ["NEW GAME", "CONTINUE", "MOVE LIST", "BIT-OS HOME"]
        tSel = tHas ? 1 : 0
        tIcon = g.icon().doubled()
        const hs = hiScore(g.id)
        image.setPalette(DEF)
        game.pushScene()
        scene.setBackgroundColor(15)
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(-1); else { tSel = (tSel + 3) % 4; blip(660, 20) }
        })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(1); else { tSel = (tSel + 1) % 4; blip(660, 20) }
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, titlePick)
        const back = function () { if (tView == 1) tView = 0; else toMenu() }
        controller.B.onEvent(ControllerButtonEvent.Pressed, back)
        controller.menu.onEvent(ControllerButtonEvent.Pressed, back)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            if (!tIcon) return
            const ms = control.millis()
            // diagonal light stripes drifting across the backdrop
            const o = Math.idiv(ms, 60) % 16
            for (let x = -120 + o; x < 160; x += 16) t.drawLine(x, 119, x + 119, 0, 12)
            if (tView == 1) { drawMoves(t, g.name); return }
            t.fillRect(0, 0, 160, 25, 8)
            t.fillRect(0, 25, 160, 1, 9)
            shadow(t, g.name, 80 - g.name.length * 4, 4, 1, 12, image.font8)
            center(t, g.desc, 15, 9, image.font5)
            // cover art
            const bob = Math.floor(Math.sin(ms / 400) * 2)
            panel(t, 6, 32 + bob, 54, 54, 12, 11, 15)
            t.drawTransparentImage(tIcon, 9, 35 + bob)
            panel(t, 66, 32, 88, 54, 15, 12, 12)
            for (let i = 0; i < 4; i++) {
                const dim = i == 1 && !tHas
                const yy = 38 + i * 12
                if (i == tSel) {
                    t.fillRect(68, yy - 3, 84, 11, 8)
                    t.fillRect(68, yy - 3, 2, 11, 5)
                }
                t.print(tItems[i], 74, yy, dim ? 12 : (i == tSel ? 1 : 11), image.font5)
            }
            // footer
            t.fillRect(0, 96, 160, 24, 15)
            t.fillRect(0, 96, 160, 1, 8)
            t.print("BEST " + hs, 6, 101, 5, image.font5)
            t.print(g.tag, 154 - g.tag.length * 6, 101, 11, image.font5)
            t.print(tHas ? "SAVE: " + tLabel : "NO SAVED GAME", 6, 111, tHas ? 7 : 12, image.font5)
            if (Math.floor(ms / 400) % 2 == 0) t.print("A OK", 130, 111, 1, image.font5)
        })
    }

    // ---------- boot ----------
    export function boot() {
        muted = settings.exists(KEY_MUTE) && settings.readNumber(KEY_MUTE) == 1
        applySound()
        const id = settings.exists(KEY_LAUNCH) ? settings.readNumber(KEY_LAUNCH) : -1
        const gi = indexOfId(id)
        if (gi >= 0) {
            settings.remove(KEY_LAUNCH)     // removed first: a crash always lands back in the menu
            curGame = gi
            title()
        } else {
            home()
        }
    }

    // ---------- home screen ----------
    // state lives at namespace level: MakeCode's compiler crashes
    // ("calling non-function") when a button handler calls a function that
    // was declared inside another function, so nothing here is nested.
    let sel = 0
    let icons: Image[] = []
    let big: Image[] = []
    let his: number[] = []
    let saved: boolean[] = []
    let sx: number[] = []
    let sy: number[] = []
    let sv: number[] = []
    let t = 0
    let bootDone = false
    let launching = -1
    let last = 0
    let slide = 0

    const BOOT_T = 1.8

    // ---------- battery gauge (home screen and game menu, top right) ----------
    // The ARCADE:BIT runs on 4 x AA cells in series (about 6.4 V fresh, 4.0 V flat)
    // and the micro:bit has no battery sensor, so the pack is read on an edge pin
    // through a voltage divider: pack + -- R1 --+-- R2 -- GND, with the middle to BATT_PIN.
    // BATT_DIV = (R1 + R2) / R2. The default 3.0 (R1 = 200k, R2 = 100k) keeps the pin
    // under 2.5 V even with fresh lithium AA cells (7.2 V).
    // The percentage comes from the cell voltage under load through a real discharge
    // curve (alkaline or NiMH), not a straight line: AA cells sag fast at first,
    // stay flat in the middle and drop off at the end.
    const BATT_PIN = DAL.CFG_PIN_P1
    const BATT_DIV = 3.0            // divider ratio (R1 + R2) / R2
    const BATT_VREF = 3.3           // ADC reference = the micro:bit supply
    const BATT_CELLS = 4            // AA cells in series
    const BATT_CAL = 1.0            // trim: multimeter pack volts / gauge pack volts
    const BATT_MIN_VALID = 300      // raw reading below this = nothing wired: "--%"
    // percentage at each cell voltage, 0.90 V .. 1.60 V in 0.05 V steps
    // alkaline (Energizer E91-class curve at a ~100 mA load) and NiMH (flat 1.2 V plateau)
    const BATT_ALK = hex`0001020509101b26323f4b565f6364`
    const BATT_NIMH = hex`00000103060c234158616464646464`
    let battNimh = false            // chemistry, chosen on the home screen (B button)
    let battPct = -1
    let battV = -1                  // smoothed cell voltage
    let battNext = 0
    let battStr = "--%"
    let battWarned = false
    let battMsgT = 0

    function battCurve(v: number): number {
        const tb = battNimh ? BATT_NIMH : BATT_ALK
        const f = (v - 0.9) / 0.05
        if (f <= 0) return tb[0]
        if (f >= 14) return tb[14]
        const i = Math.floor(f)
        return tb[i] + (tb[i + 1] - tb[i]) * (f - i)
    }

    // one reading = 8 samples averaged; then smoothed, with hysteresis so the number
    // never creeps upward from noise (it only rises by 5 or more, e.g. new batteries)
    function readBattery(force: boolean) {
        const now = control.millis()
        if (!force && now < battNext) return
        battNext = now + 1000
        const pin = pins.pinByCfg(BATT_PIN) as AnalogInPin
        if (!pin) return
        let raw = 0
        for (let i = 0; i < 8; i++) raw += pin.analogRead()
        raw = raw / 8
        if (raw < BATT_MIN_VALID) { battPct = -1; battV = -1; battStr = "--%"; return }
        const v = raw * BATT_VREF / 1023 * BATT_DIV * BATT_CAL / BATT_CELLS
        battV = battV < 0 ? v : battV + (v - battV) * 0.25
        const p = clamp(Math.round(battCurve(battV)), 0, 100)
        if (battPct < 0 || p < battPct || p >= battPct + 5) {
            battPct = p
            battStr = p + "%"
        }
    }

    function drawBattery(s: Image) {
        // icon: 13 x 7 body with a tip, level bar inside, percentage to its left
        const x = 142
        const y = 3
        s.drawRect(x, y, 13, 7, 1)
        s.fillRect(x + 13, y + 2, 2, 3, 1)
        if (battPct >= 0) {
            const w = Math.ceil(11 * battPct / 100)
            const c = battPct > 50 ? 7 : (battPct > 20 ? 5 : 2)
            if (w > 0) s.fillRect(x + 1, y + 1, w, 5, c)
        }
        const low = battPct >= 0 && battPct <= 10
        if (low && (control.millis() >> 9) % 2 == 0) s.fillRect(x + 1, y + 1, 11, 5, 2)   // blink when nearly flat
        s.print(battStr, x - 2 - battStr.length * 6, 3, battPct >= 0 && battPct <= 20 ? 2 : 1, image.font5)
    }

    // boot screen: the Cytron logo (blue disc, white stepped C) with CYTRON-RETRO under it
    function drawBoot(s: Image) {
        s.fill(1)
        const pop = Math.min(1, t / 0.35)
        const cx = 80
        const cy = 40
        const r = Math.floor(24 * pop)
        if (r > 0) s.fillCircle(cx, cy, r, 9)
        if (pop >= 1) {
            s.fillRect(cx - 7, cy - 17, 20, 7, 1)        // top bar
            s.fillRect(cx - 14, cy - 10, 7, 20, 1)       // stem
            s.fillRect(cx - 7, cy + 10, 20, 7, 1)        // bottom bar
            s.fillRect(cx - 8, cy - 11, 2, 2, 1)         // the curved joins
            s.fillRect(cx - 8, cy + 9, 2, 2, 1)
            s.setPixel(cx + 12, cy - 17, 9); s.setPixel(cx + 12, cy - 11, 9)   // rounded corners
            s.setPixel(cx + 12, cy + 10, 9); s.setPixel(cx + 12, cy + 16, 9)
            s.setPixel(cx - 14, cy - 10, 9); s.setPixel(cx - 14, cy + 9, 9)
            s.setPixel(cx - 7, cy - 17, 9); s.setPixel(cx - 7, cy + 16, 9)
        }
        if (t > 0.45) {
            center(s, "CYTRON-RETRO", 72, 9, image.font8)
            center(s, volName, 85, 12, image.font5)
        }
        const p = Math.min(1, t / (BOOT_T - 0.1))
        s.drawRect(40, 100, 80, 6, 9)
        s.fillRect(42, 102, Math.floor(76 * p), 2, 9)
    }

    function homeMove(d: number) {
        if (!bootDone || launching >= 0) return
        sel = (sel + d + games.length) % games.length
        slide = d
        blip(880, 25)
    }

    function home() {
        image.setPalette(DEF)
        scene.setBackgroundColor(15)
        sel = indexOfId(settings.exists(KEY_SEL) ? settings.readNumber(KEY_SEL) : -1)
        if (sel < 0) sel = 0
        for (let i = 0; i < games.length; i++) {
            icons.push(games[i].icon())
            big.push(icons[i].doubled())
            his.push(hiScore(games[i].id))
            saved.push(hasSave(games[i].id))
        }
        for (let i = 0; i < 40; i++) {
            sx.push(randint(0, 159))
            sy.push(randint(13, 96))
            sv.push(randint(6, 34))
        }
        last = control.millis()

        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(-1) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(-1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { homeMove(1) })
        battNimh = settings.exists("os_bat") && settings.readNumber("os_bat") == 1
        readBattery(true)
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (!bootDone || launching >= 0) return
            battNimh = !battNimh                      // battery type: alkaline / rechargeable
            settings.writeNumber("os_bat", battNimh ? 1 : 0)
            battPct = -1
            readBattery(true)
            battMsgT = t + 1.6
            blip(660, 30)
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (!bootDone) { t = BOOT_T; return }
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
            if (t >= BOOT_T) bootDone = true
            readBattery(false)
            slide -= sgn(slide) * Math.min(Math.abs(slide), dt * 7)
            for (let i = 0; i < sx.length; i++) {
                sx[i] -= sv[i] * dt
                if (sx[i] < 0) { sx[i] += 160; sy[i] = randint(13, 96) }
            }
            if (launching >= 0) {
                launching += dt / 0.45
                if (launching >= 1) launch(games[sel].id)
            }
        })

        scene.createRenderable(0, function (s: Image, cam: scene.Camera) {
            if (!bootDone) {
                drawBoot(s)
                return
            }
            for (let i = 0; i < sx.length; i++) s.setPixel(Math.floor(sx[i]), sy[i], sv[i] > 22 ? 1 : 12)

            // top bar
            s.fillRect(0, 0, 160, 12, 8)
            s.fillRect(0, 12, 160, 1, 9)
            shadow(s, "BIT-OS", 4, 3, 1, 12, image.font5)
            s.print(volShort, 46, 3, 5, image.font5)
            const n = games.length
            drawBattery(s)

            // carousel: selected game in the middle, neighbours at the sides
            const sh = Math.floor(slide * 44)
            if (n > 1) {
                const L = (sel + n - 1) % n
                const R = (sel + 1) % n
                panel(s, 2 + sh, 30, 40, 50, 12, 11, 15)
                s.drawTransparentImage(icons[L], 10 + sh, 36)
                s.print("<", 4, 76, 11, image.font5)
                panel(s, 118 + sh, 30, 40, 50, 12, 11, 15)
                s.drawTransparentImage(icons[R], 126 + sh, 36)
                s.print(">", 151, 76, 11, image.font5)
            }
            const bob = Math.floor(Math.abs(Math.sin(t * 4)) * 2)
            const x = 50 + sh
            const y = 17 - bob
            panel(s, x, y, 60, 76, 8, 9, 12)
            const border = Math.floor(t * 8) % 2 == 0 ? 5 : 4
            s.drawRect(x - 1, y - 1, 62, 78, border)
            s.drawTransparentImage(big[sel], x + 6, y + 6)
            const tag = games[sel].tag
            s.print(tag, x + 30 - tag.length * 3, y + 60, 1, image.font5)
            if (saved[sel]) {
                s.fillRect(x + 36, y + 2, 22, 8, 7)
                s.print("SAVE", x + 37, y + 3, 15, image.font5)
            }

            // info panel
            s.fillRect(0, 97, 160, 23, 12)
            s.fillRect(0, 97, 160, 1, 8)
            shadow(s, games[sel].name, 4, 100, 1, 15, image.font8)
            s.print(games[sel].desc, 4, 111, 13, image.font5)
            const hs = "HI " + his[sel]
            s.print(hs, 156 - hs.length * 6, 101, 5, image.font5)
            if (Math.floor(t * 2.5) % 2 == 0) { s.fillRect(x + 45, y + 67, 13, 8, 7); s.print("A", x + 49, y + 68, 15, image.font5) }

            if (t < battMsgT) {
                const m = battNimh ? "AA: RECHARGEABLE" : "AA: ALKALINE"
                s.fillRect(158 - m.length * 6 - 4, 13, m.length * 6 + 6, 9, 8)
                s.print(m, 158 - m.length * 6 - 1, 15, 5, image.font5)
            }
            // launch transition: the card zooms to full screen
            if (launching >= 0) {
                const k = Math.min(1, launching)
                const x0 = 50 * (1 - k)
                const y0 = 17 * (1 - k)
                const w = 60 + 100 * k
                const h = 76 + 44 * k
                s.fillRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 15)
                s.drawRect(Math.floor(x0), Math.floor(y0), Math.floor(w), Math.floor(h), 5)
                if (k > 0.6) center(s, "LOADING " + games[sel].name, 56, 1, image.font5)
            }
        })
    }
}
// ============================================================
//  GAME 7: GLOOMBOUND - dark monster-taming RPG
//   The Hollow King has woken and his shadow is turning the beasts of
//   the vale into HOLLOWED monsters (violet aura, red eyes). Wren, a
//   warden's child, carries a soul lantern that can burn the dark out
//   of a weakened beast and bind it as a companion.
//
//   OVERWORLD  D-pad walk, A talk / shrine / shop, B beasts and bag.
//              Grass, reeds, bone fields and crystals hide wild Hollowed.
//              Every area has a shrine (heal, save, where you wake if
//              you fall). Tallow's stall in Ashfall and the chapel
//              peddler sell tonics, ethers, lanterns, revives, smoke.
//   BATTLE     Wren fights beside the lead beast. Each round: Wren's
//              FIGHT (+1 focus) / SKILL (guard, cleave, rally: focus) /
//              MAGIC (light, mend, seal: MP) / ITEM / SWAP / RUN, then
//              the beast's move (it lunges, with an element effect),
//              then the foe. Hollowed foes wear a shadow (half damage,
//              no taming) that LIGHT breaks; they gather darkness for a
//              burst you GUARD or SEAL. Burn and bind, crits, accuracy.
//              Taming: shadow broken, lantern, the lower its HP the
//              better. Beasts evolve by level; three starter lines
//              (phoenix, dragon, wolf). EMBER > WILD > MIRE > EMBER.
//   ROUTE      Beat Vesper at the chapel, break the two seals (the Pale
//              Lich in the Sunken Crypt, the Colossus in the Crystal
//              Deeps), then the King's gate opens. A gold mark by Wren
//              always points to the next exit or the objective.
//   CHOICES    Your first beast; Morwen's or Grisk's blessing (or
//              both); spare Vesper or take her lantern; tame or destroy
//              the Hollow King. Four endings. Optional bosses: the
//              Goblin King (woods) and the Dungeon Lord (the Hollow).
//
//  Tech: 20x15 maps of 16x16 tiles (one byte per tile), grid walking
//  with tweening, a pre-built vignette for the dark places, battle
//  backdrops painted once per fight, messages queued with the HP
//  values they should show so bars drain in step with the text.
// ============================================================
namespace Gloom {
    const PAL = hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18`
    // 1 bone | 2 blood | 3 dark red | 4 ember | 5 gold | 6 spirit | 7 deep teal | 8 moss
    // 9 dark green | 10 violet | 11 dark violet | 12 grey | 13 slate | 14 brown | 15 black

    // ---- art generated by art/gloom_art.py ----
    const TILE: Image[] = [
    img`
        9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
        9 9 8 9 9 9 8 9 9 9 9 8 8 8 9 9
        9 9 9 9 9 9 9 f 9 f 9 9 9 8 9 9
        9 9 8 8 8 9 9 9 9 9 9 8 9 9 9 9
        9 8 9 8 9 9 9 9 9 9 8 9 9 9 9 9
        9 9 9 9 9 9 9 f 9 8 9 9 9 9 9 9
        9 9 9 8 9 9 9 9 9 9 9 9 9 9 9 9
        9 8 9 8 9 9 9 9 9 9 9 9 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 9 8 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 9 8 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 9 9 9 8 9 9
        9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
        9 8 9 9 9 9 8 9 9 9 9 9 9 9 9 9
        9 9 8 9 9 9 8 9 9 8 9 9 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 f 9 9 9 8 9
        9 9 9 9 9 9 8 9 9 f 9 9 9 9 9 9
    `,
    img`
        f f f f f f f f f f f f f f f f
        f f 8 f f f 8 f f f 8 f f f 8 f
        f f 9 f f f 9 f f f 9 f f f 9 f
        f f 9 f f f 9 f f f 9 f f f 9 f
        f 9 9 f f 9 9 f f 9 9 f f 9 9 f
        f 9 f 9 f 9 f f f 9 f 9 f 9 f f
        f 9 f 9 f 9 f f f 9 f 9 f 9 f 9
        f 9 f 9 f 9 f 9 f 9 f 9 f 9 f 9
        b f f 9 f 8 f 9 f f f 9 f 8 b 8
        f f f 9 f 8 f 9 f f f 9 b 8 f 8
        f f 9 9 f 8 f 9 f 8 b 9 9 8 f 8
        f 8 9 8 9 8 9 9 b 8 f 8 9 8 9 8
        9 8 9 8 9 8 b 8 9 8 9 8 9 8 9 8
        9 8 9 8 b 8 9 8 9 8 9 8 9 8 9 8
        9 8 b 8 9 8 9 8 9 8 9 8 9 8 9 8
        9 8 9 8 9 8 9 8 9 8 9 8 9 8 9 8
    `,
    img`
        e e e e e e e e e e e d e e e e
        e e d e e e e e e e e e e d e 3
        e e d e e e e e e e e e e e e 3
        e e e e e 3 e e e e e e e e e e
        e e e e e e e e e e e e e e e e
        e e e e e e e e e e e e e e e e
        e e e e e e e e e e e e e e e e
        e e e e 3 e e e e e e e e e e e
        e e e e e e e e e e e e 3 e e e
        e e e e e e 3 e e e e e e e e e
        e e d e e d e e e e e e e e e e
        e e e e e e e e e e d e e e d e
        e e e e e e e e e d e c 3 e e e
        e e e d c e e e c e e e e e e e
        e e e e e 3 e e e d e e e e e d
        e e e e d e e e d e e e e e e e
    `,
    img`
        9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 f f 9 9 9 9
        9 9 9 9 8 8 8 8 9 9 9 f f 9 9 9
        9 9 9 8 8 8 8 8 8 9 9 9 f f 9 9
        9 9 9 f 8 f 8 8 8 9 9 f 9 f f 9
        9 9 9 8 f 8 8 8 8 9 9 9 f f f 9
        9 9 9 8 8 8 8 8 8 9 9 9 9 f f 9
        9 9 9 9 8 8 8 8 9 9 9 9 9 f f 9
        9 f 9 9 9 9 9 9 9 9 9 9 f f f 9
        9 f f 9 9 9 9 9 9 9 9 f f f f 9
        9 9 f f 9 9 9 9 9 9 f f f f 9 9
        9 9 9 f f f f f f f f f f 9 9 9
        9 9 9 9 f f f e e f f f 9 9 9 9
        9 9 9 9 9 9 9 e f 9 9 9 9 9 9 9
        9 9 9 9 9 9 9 e e 9 9 9 9 9 9 9
        9 9 9 9 9 9 9 e e 9 9 9 9 9 9 9
    `,
    img`
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 6 6 6 7 7 7 6 6 6 7 7 7 6
        f 7 7 7 7 7 7 7 7 7 f 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 6 6 6 7 7 7 6 f 6 7 7 7 6 6 6
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 f 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 f 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 f 6 6 6 7 7 7 6 6 6 7 7 7 6 6
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
    `,
    img`
        f f f f f f f f f f f f f f f f
        f e e e e e e e f e e e e e e e
        f e e e e e e e f e e e e e e e
        f e e e e e e e f e e e e e e e
        f f f f f f f f f f f f f f f f
        e e e e f f f f f f f e f e e e
        e e e e f f 5 5 4 5 f e f e e e
        e e e e f f 5 5 4 5 f e f e e e
        f f f f f f 4 4 4 4 f f f f f f
        f e e e e f 5 5 4 5 f e e e e e
        f e e e e f f f f f f e e e e e
        f e e e e e e e f e e e e e e e
        f f f f f f f f f f f f f f f f
        e e e e f e e e e e e e f e e e
        e e e e f e e e e e e e f e e e
        e e e e f e e e e e e e f e e e
    `,
    img`
        f f f f f f f f f f f f f f f f
        2 3 3 3 3 3 2 3 3 3 3 3 2 3 3 3
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f f f f f f f f f f
        3 3 3 2 3 3 3 3 3 2 3 3 3 3 3 2
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f f f f f f f f f f
        2 3 3 3 3 3 2 3 3 3 3 3 2 3 3 3
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f f f f f f f f f f
        3 3 3 2 3 3 3 3 3 2 3 3 3 3 3 2
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f f f f f f f f f f
        2 3 3 3 3 3 2 3 3 3 3 3 2 3 3 3
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f f f f f f f f f f
    `,
    img`
        9 9 9 8 9 9 9 9 9 9 9 8 9 9 9 9
        9 9 9 9 9 9 9 9 9 9 8 9 8 9 9 9
        9 9 9 9 9 9 8 9 9 8 9 9 9 9 9 9
        9 9 9 8 8 d d d d d d 9 9 9 9 9
        9 9 9 f c c c c d d d d f 9 9 9
        9 9 f c c c c c c d d d d f 9 8
        8 9 d c c c c c c d d d d d 9 9
        9 f d d c c c f d d d d d d f 9
        9 f d d d d d d d d d d d d f 9
        f f d d d d d d d d d d d d f 9
        9 f f d d d d d d d d d d f f 9
        9 9 f f d d d d d d f d f f 9 9
        9 9 f f f d d d d d d f f f 9 9
        9 9 9 f f f f f f f f f f 9 9 9
        9 9 9 9 9 f f f f f f 9 9 9 9 8
        9 9 9 8 9 9 9 9 9 9 9 8 9 9 9 8
    `,
    img`
        9 7 7 7 7 f 9 7 7 7 7 7 7 7 7 9
        7 7 7 f 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 9 7 7 7 7 7 7 7 7 7 7 7 7 7
        9 7 7 9 f 9 7 7 7 7 7 7 7 f 9 7
        7 7 9 7 f 7 7 7 7 7 7 7 7 7 7 9
        7 7 7 7 7 7 7 7 9 7 9 7 9 9 7 9
        7 7 9 9 7 7 7 7 7 9 7 7 7 7 7 7
        7 7 7 7 7 7 7 7 7 7 f 7 7 7 7 7
        7 7 7 7 7 7 7 f 7 7 7 7 f 7 7 7
        7 7 7 7 7 7 7 f 7 7 7 7 f 9 7 7
        7 f 7 7 7 7 7 7 7 7 7 9 7 7 7 9
        7 7 9 7 7 7 7 7 7 7 7 7 7 7 9 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 f 7
        f 7 7 7 7 7 7 7 7 7 7 9 7 7 7 7
        7 7 7 7 f 7 7 7 9 7 7 7 7 7 7 7
    `,
    img`
        7 7 7 7 7 7 7 7 7 7 7 9 7 7 f 7
        7 7 7 9 7 7 7 7 9 7 7 7 7 7 7 7
        9 7 7 f 7 7 7 7 7 f 9 7 7 9 7 7
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        7 7 7 9 7 e 7 7 f 7 7 9 f 7 7 7
        7 f e 7 7 e 7 9 7 7 7 7 7 7 e 9
        7 7 e 7 7 e 7 9 7 7 7 e 7 7 e 7
        7 7 e f 7 8 7 7 e 7 7 e 7 7 e 7
        7 7 8 7 7 8 9 9 e 7 7 e 7 f 8 7
        7 7 8 7 7 8 9 f e 7 7 8 f 7 8 7
        7 7 8 7 8 8 7 f 8 7 7 8 f 7 8 7
        7 8 7 7 8 7 9 7 8 7 8 8 7 8 7 7
        7 8 7 9 8 7 7 8 7 7 8 7 7 8 7 7
        7 8 7 7 8 7 7 8 7 7 8 7 7 8 7 7
        7 8 7 9 8 7 9 8 7 7 8 7 7 8 7 7
        7 8 7 7 8 7 7 8 7 7 8 7 7 8 9 7
    `,
    img`
        f d d d d d d d c d d f d d d d
        d d d d c d d d f d d d d d d d
        d d d d d d d d d d d d d c d d
        d d d d d d d c d d d d d d d d
        d d d d d d d d d d d d d d d d
        d c d d d d d d d d d d d d d d
        d d d d d d d d d 3 d d d d d d
        d d c d d d d d d d d d d d d d
        d d c d d f d d d d d d d c d d
        d d d d d d c d d d d d d d d d
        c d d d d d d d d d d d d d d c
        d d d d d d d d d d d d d d d d
        d d d d d d d d d d d d d d d 3
        d d d 3 d d d d d d d d d d d d
        d d d c d d d f d f d d d d d d
        d d d d d d f d d d d d d d d d
    `,
    img`
        d d d d d d d d d d d d d d c d
        d d d d d c d c d c d d d d d d
        f d d d d d d d f d d d f d d d
        d d d d d d d d d d 1 1 1 1 d d
        d c d d d d c d d d 1 1 1 1 d d
        d d d d d d d d d d 1 f 1 f c d
        d d d d d d d d d f 1 1 1 1 d d
        d d d d d d f d d c d d 1 d d d
        d d d d d c d d d 1 d d d d d f
        3 d d d d d d d 1 1 1 d d d d d
        f d d d d d 1 1 1 d c d d d d d
        d c d 1 c 1 d c c d c d c c d d
        d c 1 1 c d d c d d c d d c d d
        c c 1 c c d c c c c c d c c d c
        c d d c d d c d d c d d c d d c
        c d d c d d c d d c d d c d d c
    `,
    img`
        f f f f c f f f f f f f f f f f
        b d d d d d d d d d d d d d b d
        f d d d d d d c d d d d d d d d
        f d d d d d d d d d d d d d d d
        f d c d d d d d d c d d d d d c
        f d d d d d d d d d d d d d d d
        f d d d d d d d d d d d d d d d
        f d d d d d d d d c d d d d d d
        f f f f f f f f f f f f f f f f
        d d d d d d d d f d d d d d d d
        d d d d d d d d f d d d c d d d
        d d d d b d d d f d d d d d d d
        d d d b d d d d f d d d d d d d
        d c d d d d d d f d d d d d d d
        d d d d d d d d f d d d d d d d
        d d d d d d d d f d d d d d d d
    `,
    img`
        9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
        9 9 9 9 9 9 f f f f 9 9 9 9 9 9
        9 9 8 9 f f c c c c f f 8 9 f 9
        9 9 9 8 f c c c c c c f 9 9 8 9
        9 9 8 8 f c c c c c c f 9 9 9 9
        9 9 9 9 f c c c d c c f 9 9 9 9
        9 8 9 9 f c c c d c c f f 9 9 9
        8 9 9 9 f c d d d d d f 9 9 9 9
        9 9 9 9 f c c c d c c f 9 9 f 8
        f 9 9 9 f c c c d c c f 9 9 9 8
        9 9 9 9 f c c c d c c f 9 9 9 9
        9 9 9 9 f c c c c c c f 9 9 9 9
        9 9 9 9 f c c c c c c f 9 9 9 9
        9 9 9 e e e e e e e e e e 9 9 9
        8 9 9 e e e e e e e e e e 9 8 9
        8 8 f 9 9 9 8 9 9 9 9 9 9 9 8 9
    `,
    img`
        f f f f f 1 1 c c c c f f f f f
        f d d d f 1 1 c c c c f d d d d
        f d d d f 1 1 c c c c f d d d d
        f d d d f 1 1 c d c c f d d d d
        f d c d f 1 1 c d d c f d d d d
        c d d d f 1 1 c c d c f d d d d
        f d d d f 1 1 c c d c f d d d d
        f d d d f 1 1 c c d d f d d d d
        f f f f f 1 1 c c c d f f f f f
        d d d d f 1 1 c c c c f d d d d
        d d d d f 1 1 c c c c f d d d d
        d d d c f 1 1 c c c c f d b d d
        d d d d f 1 1 c c c c f d d b c
        d d d d d d d d d d d d d d d d
        d d d d d d d d d d d d d d d d
        b d d d d d d d d d d d d d d d
    `,
    img`
        f f f f f f f f f f f f f f f f
        f f f f f f f f b f f f f f f f
        f f f f f f d f f f f f b f f f
        f f f f f f f f b f f f f f f f
        f d b b f f f f f f f f f f d f
        f f f b b b f f f f f f f f f f
        f f f b f b b f f f b f f f f f
        f f f f b f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        b b f f f f f f f f f f f b b f
        b f f b f f f f f f f b b b f f
        f f f f f f f f b f b b f f f f
        b f b f f f f f f f b f f f f f
        f d f f f f f f b f f b f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f d f f f f f f
    `,
    img`
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f f b f f f f f f f f
        f f f f f f f f f f f a b f f f
        f f b b f f f f f f b 1 f f f f
        f f f b b b f f f f b a f f f f
        f f b f b 1 b f b f b a f f f f
        f f f f a a f f f f b a b f f b
        f f f f a a f f b b b a b f f f
        f f f f a a a f f b b a b b b f
        f f b f a a a f d b b a b b b f
        f f f f a a a b f b b a b f f f
        f f f a a a a f f b b a b f f f
        d f f a a a a a b b b a b b b f
        f f f a a a a a b b b a b b f f
        f d f f f b f f f b f f f f f f
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d d d d d d d d d d d d d d d
        b d d d d d d d d d d d d d d d
        f f f f f f f f f f f f f f f d
        c d e e e e e e e e e e e e d d
        f d e e e e e e e e e e e e d d
        f d e e e e e e e e e e e e d d
        f d d f c c c c c c c c f d b d
        f f c f c c c 6 6 c c c f f f f
        d d d f c c 6 6 1 6 c c f c d d
        d d d f c c 6 6 6 6 c c f d d d
        d d d f c c 6 6 6 6 c c f d d d
        d d d f c c 6 6 6 6 c c f d d d
        d c d f c c c 6 6 c c c f d d d
        d d d f c c c c c c c c f d d d
        d d d f c c c c c c c c f d d b
    `,
    img`
        f f f f d d d d d d d d d d d d
        d d c d f f f c f f f f d d d d
        d d d d d d d d d d d d f f f f
        d d d c d d d d d d d d d d d d
        c d d d c d d d d c d d d d d d
        f f f f d d d d d d d d d d d d
        d d d d f f f f f f f f d d d d
        d d d c d d d d d d d d f f f f
        d d d d d d d d d d d d d d d d
        d d c d d d d d d d d d d d d d
        f f f f d d d d d d d d d d d d
        d d d d f f f f f f f f d d d d
        d d d d d d d d d d d d f f f f
        d d d d d d d d c d d d d d d d
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
    `
    ]
    const HERO: Image[] = [
    img`
        . . . . . f f f f f f . . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 7 1 1 3 1 7 f . . . .
        . . . f 7 7 7 7 7 7 7 f . f . .
        . . . f 7 7 7 7 7 7 7 f f f f .
        . . . f 7 7 7 7 7 7 7 f f 5 f .
        . . . f 7 7 7 7 7 7 7 7 f 5 f .
        . . f 7 7 7 7 7 7 7 7 7 f f f .
        . . . f f 7 7 f f 7 7 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . f f e e f f . . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
        . . . . f 7 1 e e 1 7 f . . . .
        . . . . f 7 7 7 7 7 7 f . . . .
        . . . f f f 7 7 7 7 7 f . . . .
        . . . f 5 f 7 7 7 7 7 f . . . .
        . . . f 5 f 7 7 7 7 7 7 f . . .
        . . . f f f 7 7 7 7 7 7 f . . .
        . . . f f 7 7 f f 7 7 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . f f f f f . . . . . .
        . . . . f e e e e 1 f . . . . .
        . . . f e e e e e e 1 f . . . .
        . . . f e e e e e e 1 f . . . .
        . . . f e e e e e e 1 f . . . .
        . . . . f e e e e 1 f . . . . .
        . . . . f e e 1 1 1 1 f . . . .
        . . . . f 7 1 1 1 1 7 f . . . .
        . . . f 7 7 7 7 7 7 7 f . f . .
        . . . f 7 7 7 7 7 7 7 f f f f .
        . . . f 7 7 7 7 7 7 7 f f 5 f .
        . . . f 7 7 7 7 7 7 7 7 f 5 f .
        . . f 7 7 7 7 7 7 7 7 7 f f f .
        . . . f f 7 7 f f 7 7 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . f f f f f . . . . . .
        . . . . f e e e e 1 f . . . . .
        . . . f e e e e e e 1 f . . . .
        . . . f e e e e e e 1 f . . . .
        . . . f e e e e e e 1 f . . . .
        . . . . f e e e e 1 f . . . . .
        . . . . f e e 1 1 1 1 f . . . .
        . . . . f 7 1 1 1 1 7 f . . . .
        . . . f 7 7 7 7 7 7 7 f . . . .
        . . . f 7 7 7 7 7 7 7 f . f . .
        . . . f 7 7 7 7 7 7 7 f f f f .
        . . . f 7 7 7 7 7 7 7 7 f 5 f .
        . . f 7 7 7 7 7 7 7 7 7 f 5 f .
        . . . f f 7 7 f f 7 7 f f f f .
        . . . . . f f . . f f . . . . .
        . . . . . . . . . f f . . . . .
    `
    ]
    const NPCS: Image[] = [
    img`
        . . . . . f f f f f f . . . . .
        . . . . f c c c c c c f . . . .
        . . . . f c c c c c c f . . . .
        . . . . f c c c c c c f . . . .
        . . . . f c c c c c c f . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f e 1 1 3 1 e f . . . .
        . . . f e e e e e e e f . . . .
        . . . f e e e e e e e f . . . .
        . . . f e e e e e e e f . . . .
        . . . f e e e e e e e e f . . .
        . . f e e e e e e e e e f . . .
        . . . f f e e f f e e f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f b 1 1 3 1 b f . . . .
        . . . f b b b b b b b f . f . .
        . . . f b b b b b b b f f f f .
        . . . f b b b b b b b f f 5 f .
        . . . f b b b b b b b b f 5 f .
        . . f b b b b b b b b b f f f .
        . . . f f b b f f b b f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . f f f f f f . . . . .
        . . . . f f f f f f f f . . . .
        . . . . f f f f f f f f . . . .
        . . . . f a a a a a a f . . . .
        . . . . f a a a a a a f . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 9 1 1 3 1 9 f . . . .
        . . . f 9 9 9 9 9 9 9 f . . . .
        . . . f 9 9 9 9 9 9 9 f . . . .
        . . . f 9 9 9 9 9 9 9 f . . . .
        . . . f 9 9 9 9 9 9 9 9 f . . .
        . . f 9 9 9 9 9 9 9 9 9 f . . .
        . . . f f 9 9 f f 9 9 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . f e e e e e e f . . . .
        . . . f e e e e e e e e f . . .
        . . . f e e e e e e e e f . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f d 1 1 3 1 d f . . . .
        . . . f d d d d d d d f . . . .
        . . . f d d d d d d d f . . . .
        . . . f d d d d d d d f . . . .
        . . . f d d d d d d d d f . . .
        . . f d d d d d d d d d f . . .
        . . . f f d d f f d d f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . . f f f f f f . . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 1 f 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 1 3 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 1 f . . .
        . . f 1 1 1 1 1 1 1 1 1 f . . .
        . . . f f 1 1 f f 1 1 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `
    ]
    const PORT: Image[] = [
    img`
        . . . f e e e e 4 e e e e e e e f . . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e 1 1 1 1 1 1 1 1 1 1 e e f . .
        . . f e e 1 e e e 1 1 1 e e e e e f . .
        . . f e e 1 1 1 1 1 1 1 1 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f c c 1 1 1 1 1 1 1 1 1 1 c c f . .
        . . . f f 1 1 1 1 1 c 1 1 1 c f f . . .
        . . . . f c 1 1 1 1 1 1 1 1 c f . . . .
        . . . . . f c c 1 3 3 3 c c f . . . . .
        . . . . . . f f c c c c f f . . . . . .
        . . . . . . f f f f f f f f . . . . . .
        . . . f f f d d d d d d d d f f f f f f
        . f f 7 7 7 7 d d d d d d 7 7 7 f 5 5 f
        f 7 7 7 7 7 7 7 d d d d 7 7 7 7 f 5 5 f
        7 7 7 7 7 7 7 7 7 d d 7 7 7 7 7 f 5 5 f
    `,
    img`
        . . . . f c c c c c c c c c c f . . . .
        . . . f c c c c c c c c c c c c f . . .
        . . . f c c c c c c c c c c c c f . . .
        . . . . f c c c c c c c c c c f . . . .
        . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 1 1 1 1 c f . . .
        . . . f 1 1 1 1 1 1 1 1 1 1 1 1 f . . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f c c 1 1 1 1 1 1 1 1 1 1 c c f . .
        . . . f f 1 1 1 1 1 c 1 1 1 c f f . . .
        . . . . f c 1 1 1 1 1 1 1 1 c f . . . .
        . . . . . f 1 1 1 c c c 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . .
        . . . f f f 1 1 1 1 1 1 1 1 f f f . . .
        . f f e e e e 1 1 1 1 1 1 e e e e f f .
        f e e e e e e e e e e e e e e e e e e f
        e e e e e e e e e e e e e e e e e e e e
    `,
    img`
        . . . f f f f f f f f f f a a f f . . .
        . . f f f f f f f f f f f f a f f f . .
        . . f f f f f f f f f f f f a f f f . .
        . . f f f f f f f f f f f f f a f f . .
        . . f f f f f f f f f f f f f a f f . .
        . . f f f f f f f f f f f f f a a f . .
        . . f f f f f f f f f f f f f f a f . .
        . . f f f 1 1 1 1 1 1 1 1 1 1 f f f . .
        . . f f f 1 1 1 a 1 1 1 a 1 1 f f f . .
        . . f f f 1 1 1 a 1 1 1 a 1 1 f f f . .
        . . f f f 1 1 1 1 1 1 1 1 1 1 f f f . .
        . . f f f 1 1 1 1 1 c 1 1 1 c f f f . .
        . . f f f c 1 1 1 1 1 1 1 1 c f f f . .
        . . f f f f c c 1 3 3 3 c c f f f f . .
        . . f f f . f f c c c c f f . f f f . .
        . . . . . . f f f f f f f f . . . . . .
        . . . f f f b a a a a a a b f f f . . .
        . f f b b b b b a a a a b b b b b f f .
        f b b b b b b b b a a b b b b b b b b f
        b b b b b b b b b b b b b b b b b b b b
    `,
    img`
        . . . . . f f f f f f f f f f . . . . .
        . . . . f f f f f f f f f f f f . . . .
        . . . . f f f f f f f f f f f f . . . .
        . . . f f f f f f f f f f f f f f . . .
        f f f f f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f f f f f
        . . f a a 8 f f f 8 8 8 f f f a a f . .
        . . f a a 8 8 8 8 8 8 8 8 8 8 a a f . .
        . . f a a 8 8 1 5 8 8 8 5 1 8 a a f . .
        . . f a a 8 8 1 5 8 8 8 5 1 8 a a f . .
        . . f a a 8 8 8 8 8 8 8 8 8 8 a a f . .
        . . f a a 8 8 8 8 8 9 8 8 8 9 a a f . .
        . . f a a 9 8 8 8 8 8 8 8 8 9 a a f . .
        . . f a a f 9 9 8 f f f 9 9 f a a f . .
        . . f a a f f f 9 9 9 9 f f f a a f . .
        . . . f f . f f f f f f f f . f f . . .
        . . . f f f 9 9 9 9 9 9 9 9 f f f . . .
        . f f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f f .
        f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f
        9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
    `,
    img`
        . . . f f f f f f f f f f f f f f . . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e e e e e e e e e e e e e f . .
        . . f e e e e e e e e e e e e e e f . .
        . f f f f f f f f f f f f f f f f f f .
        . . . f e e e e e e e e e e e 3 f . . .
        . . . f e e c c c e e e c c c e f . . .
        . . f e e e e e e e e e e e e e 3 f . .
        . . f e e e e 1 f e e e f 1 e e 3 f . .
        . . f e e e 3 1 f e e e f 1 e e 3 f . .
        . . f 3 3 e e 3 c c c c c e e 3 3 f . .
        . . . f f c c c c c c c c c c f f . . .
        . . . f c c c c c c c c c c c c f . . .
        . . . f c c c c f f f f f c c c f . . .
        . . . f c c c c c c c c c c c c f . . .
        . . . f c c c c c c c c c c c c f . . .
        . . . f f c c c c c c c c c c f f . . .
        . f f d d d d c c c c c c d d d d f f .
        f d d d d d d d d d d d d d d d d d d f
        d d d d d d d d d d d d d d d d d d d d
    `,
    img`
        f c 5 f . f 5 5 f f 5 f f 5 f . f 5 5 c
        f c 5 f f f f 5 f f 5 f b 5 f f f 5 f c
        c f f 5 5 5 5 5 5 5 2 5 5 5 5 5 5 5 f f
        c f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f
        f f b b f f f f f f f f f f f f b b f .
        . f b b f f f f f f f f f f f f b b f .
        f b b f f f f f f f f f f f f f f b b f
        f b b f f f 2 5 2 f f 2 5 2 f f f b b f
        b b b f f f 2 2 2 f f 2 2 2 f f f b b b
        b b b f f f f f f f f f f f f f f b b b
        b b b f f f f f f f f f f f f f f b b b
        b b b f f f f f f f f f f f f f f b b b
        b b b b f f f f f f f f f f f f b b b b
        b b b b f f f f f f f f f f f f b b b b
        f b b b b f f a a a a a a a f b b b b f
        f b b b b b f f 1 f 1 f 1 f b b b b b f
        . f b b b b b b f f f f b b b b b b f .
        . f b b b b b b b b b b b b b b b b f .
        . . f b b b b b b b b b b b b b b f . .
        . . . f f b b b b b b b b b b f f . . .
    `
    ]
    const MON: Image[] = [
    img`
        . . . . . . . . . . . . . . . . f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f 3 f . . . . . f . . . . . .
        . . . . . . . . . . . . . . . f 3 3 f . . . f 3 f . . . . .
        . . . . . . . . . . . . . . . . f 3 3 f . . f 3 f . . . . .
        . . . . . . . . . . . . . . . . f 3 3 3 f . f 3 3 f . . . .
        . . . . . . . . . . . . . . . . f 3 3 3 3 f 3 3 3 f . . . .
        . . . . . . . . . . . . . . . . . f 3 3 4 4 3 3 3 f . . . .
        . . . . . . . . . . . . . . . . f 5 4 4 4 4 4 4 4 f . . . .
        . . . . . . . . . . . . . . . f 5 4 4 4 4 4 4 4 4 3 f . . .
        . . . . . . . . . . . . . . f 5 4 4 4 4 4 4 4 4 4 3 3 f . .
        . . . . . . . . . . . . . . f 4 4 4 4 4 4 4 5 f 4 4 3 f . .
        . . . . . . . . . . . . . . f 3 4 4 4 4 4 4 5 5 4 4 4 f f .
        . . . . . . . . . . . . . . f 3 4 4 4 4 4 4 4 4 4 4 3 3 3 f
        . . . . . . . . . . . . . f f f 4 4 4 4 4 4 4 4 3 3 3 3 3 f
        . . f f . . . . . . . f f 5 4 4 4 4 4 4 4 4 3 3 3 3 f f f f
        . f 1 1 f . . . . f f 5 3 4 4 3 4 4 3 4 4 4 3 3 f f . . . .
        f 1 1 1 1 f . . f 5 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . . . .
        f 1 1 1 1 5 f f 5 4 4 4 4 4 4 4 4 4 4 4 4 4 3 f . . . . . .
        f 1 1 1 1 5 5 5 4 4 4 4 4 4 4 4 4 4 4 4 4 4 3 3 f . . . . .
        f 1 1 1 1 5 5 4 4 4 4 3 3 5 5 5 5 5 5 4 4 4 3 3 f . . . . .
        f 5 1 1 5 5 5 4 4 4 3 3 5 5 5 5 5 5 5 5 4 4 3 3 f . . . . .
        f 5 5 5 5 5 5 4 4 4 3 5 5 5 5 5 5 5 5 5 5 4 3 3 f . . . . .
        . f 5 5 5 5 5 4 4 4 4 5 5 5 5 5 5 5 5 5 5 3 3 f . . . . . .
        . . f 5 5 3 3 3 3 3 4 4 5 5 5 5 5 5 5 5 3 3 f . . . . . . .
        . . . f f 3 3 3 3 3 3 4 3 3 5 5 5 5 5 5 3 3 f . . . . . . .
        . . . . . f f f f f 3 4 4 4 3 3 3 3 3 4 3 3 f . . . . . . .
        . . . . . . . . . . f 4 3 3 f f f f f 4 3 3 f . . . . . . .
        . . . . . . . . . . f 3 3 3 f . . . f 3 3 3 f . . . . . . .
        . . . . . . . . . . f f f f f . . . f f f f f . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . f f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 7 7 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 7 7 f . . . . f . . . . . . . .
        . . . . . . . . . . . . . f 7 7 7 f . . . f 7 f . . . . . . .
        . . . . . . . . . . . . . f 7 7 7 7 f . . f 7 7 f . . . . . .
        . . . . . . . . . . . . f 7 7 7 7 7 f . f 7 7 7 f . . . . . .
        . . . . . . . . . . . . f 7 7 7 7 7 f . f 7 7 7 f . . . . . .
        f . . . . . . . . . . f 7 7 7 7 7 7 7 f 7 7 7 7 7 f . . . . .
        7 f . . . . . . . f f 1 6 6 6 6 6 6 6 6 6 6 7 7 7 f . . . . .
        7 6 f f . . . . f 1 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f . . . .
        f 6 6 6 f . f f 1 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f . . .
        f 7 6 6 6 f 1 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 5 f 6 6 f . .
        f 7 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 5 5 6 6 7 f .
        . f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 7 7 f
        . f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f f f 7 f
        . f 6 6 6 7 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f f 1 f 1 f 7 f .
        f 1 6 6 7 7 7 6 7 6 6 6 7 6 6 6 7 6 6 6 7 6 6 f f f f 7 f . .
        f 6 7 7 7 f 7 7 6 7 6 6 6 7 6 6 6 7 6 6 6 7 6 f f f 7 1 f . .
        f 7 7 7 f . f 7 7 6 7 6 6 6 7 6 6 6 7 6 6 6 7 6 f 1 f f . . .
        7 7 f f . . . f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f . . . . .
        7 f . . . . . . f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f . . . . . .
        f . . . . . . . . f f f f f f f f f f f f f f f . . . . . . .
    `,
    img`
        . . . . . . . . . . . . f . . . . . . . . . f . .
        . . . . . . . . . . . f 8 f . . . . . . . f 8 f .
        . . . . . . . . . . . f 8 2 f . . . . . f 2 8 f .
        . . . . . . . . . . f f f 8 f . . . . . f 8 f f f
        . . . . . . . . . f 8 2 8 8 8 f . . . . f 8 f 2 8
        . . . . . . . . . . f f 8 8 8 f . . . f 8 8 8 f f
        . . . . . . . . . . . . f f 8 2 f . . f 8 f f . .
        . . . . . . . . . . . . . . f 8 f . . f 8 f . . .
        . . . . . . . . . . . . . . f 8 8 f f 8 8 f . . .
        . . . . . . . . . . . . . . . f 8 e e 8 f . . . .
        . . . . . . . . . . . . . . f 5 e e e e e f . . .
        . . . . . . . . . . . . . f 5 e e e e e e f . . .
        . . . . . . . . . . . . . f e e e e 5 f e f . . .
        . . . . . . . . . . . . . f e e e e 5 5 e e f . .
        . . . . f . f f f f f f f f f e e e e e e e f . .
        . . . f 9 f 5 9 e e 9 e e 9 f e 9 e e e f f . f .
        . . f 8 5 e 8 e e 8 e e 8 e e 8 e e f f . . . . .
        . f 5 e e e e e e e e e e e e e e e f . . . . . .
        f 5 e e e e e e e e e e e e e e e e f . . . . . .
        f e e e e e e e e e e e e e e e e e f . . . . . .
        f e e e e e f 1 1 1 1 1 1 e e e e e f . . . . . .
        . f e e f 1 1 1 1 1 1 1 1 1 1 e e e f . . . . . .
        . . f f e 1 1 1 1 1 1 1 1 1 1 e e f . . . . . . .
        . . . f e e e 1 1 1 1 1 1 5 e f e f . . . . . . .
        . . . f e e f e e f f f f e f f e f . . . . . . .
        . . . f e f f e f . . . f e f f e f . . . . . . .
        . . . f e f f e f . . . f e f f e f . . . . . . .
        . . . f e f f e f . . . f e f f e f . . . . . . .
        . . . f e f f e f . . . f e f f e f . . . . . . .
        . . . f e f f e f . . . f e f f e f . . . . . . .
        . . . . f f . f f . . . . f f . f f . . . . . . .
    `,
    img`
        . . . . . . . . . . . . f f . . . . . . . . . . . .
        . . . . . . . . . . . f a a f . . . . . . . . . . .
        . . . . . . . . . . f a a a a f . . . . . . . . . .
        . . . . . . . . . f a a a a a a f . . . . . . . . .
        . . . . . . . . . f a a a a a a f . . . . . . . . .
        . . . f . . . . f a a a a a a a a f . . . . . . . .
        . . f a f . . f a a a a b b a a a a f . . . . . . .
        . . . f . . f a a a a b b b b a a a a f . . . . . .
        . . . . . . f a a a a b b b b a a a a f . . . . . .
        . . . . . . f a a a b b b b b b a a a f . . . f . .
        . . . . . . f a a a b b b b b b a a a f . . f a f .
        . . . . . . f a a a b 1 1 1 1 b a a a f . . . f . .
        . . . . . f a a a 1 1 1 1 1 1 1 1 a a a f . . . . .
        . . . . . f a a a 1 1 1 1 1 1 1 1 a a a f . . . . .
        . . . . . f a a 1 1 5 f 1 1 5 f 1 1 a a f . . . . .
        . . . . . f a a 1 1 f f 1 1 f f 1 1 a a f . . . . .
        . . . . . f a a 1 1 f f 1 1 f f 1 1 a a f . . . . .
        . f . . . f a a 1 1 1 1 1 1 1 1 1 1 a a f . . . . .
        f a f . . f a a a 1 1 1 1 1 1 1 1 a a a f . . . . .
        . f . . . f a a b 1 1 1 1 1 1 1 1 b a a f . . . . .
        . . . . f a a a b b 1 1 1 1 1 1 b b a a a f . . . .
        . . . . f a a a b b 1 f 1 f 1 f b b a a a f . . f .
        . . . . f a a a a a a a a a a a a a a a a f . f a f
        . . . . f a a a a a a a a a a a a a a a a f . . f .
        . . . . . f a a a a a a a a a a a a a a f . . . . .
        . . . . . . f f a a a a a a a a a a f f . . . . . .
        . . . . . . . . f f a a a a a a f f . . . . . . . .
        . . . . . . . . . . f f a a f f . . . . . . . . . .
        . . . . . . . . . . . . f f . . . . . . . . . . . .
    `,
    img`
        . . f . . . . . . . . . . . . . . . . . . . . . . . . . . f .
        . f b f f . . . . . . . . . . . . . . . . . . . . . . f f b f
        . f b c b f . . . . . f . . . . . . . . . . . . . . f b b f .
        . . f b c d f f . . f c f . . . . . . f f . . . f f b c f . .
        . . f b b b c d f f . f f . . . . . f c f . f f b c f b b f .
        . . f b b b b b c d f f d f . . . . . f f f b c f b b b b f .
        . . f b b b b b b b c d d d f f f f f d b c f b b b b b b f .
        . . . f b b b b b b b b d d d d d d f d f b b b b b b b f . .
        . . . f b b b b b b b b b d d d d d d b b b b b b b b b f . .
        . . . f b b b b b b b b c d d d d d d d b b b b b b b b f . .
        . . f b b b b b b b b c d d d d d d d d f b b b b b b b b f .
        . f b b b b b b b b b d d 5 d d d d 5 d d b b b b b b b b f .
        . f b b b b b b c d d d d d d d d d d d d d d d d b b b b b f
        f b b c f f f f b b b d d d d d d d d d f b b b f f f f d b f
        b f f f . . . f b b b d d d d d d d d d f b b b f . . . f f f
        f . . . . . . . f b b d d d f f f f f d f b b f . . . . . . .
        . . . . . . . . f b b b f d 1 d d d 1 f b b b f . . . . . . .
        . . . . . . . . f b b f . f d d d d f . f b b f . . . . . . .
        . . . . . . . . . f f . . . f f f f . . . f f . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . f f f f f . . . . . . . . . . f .
        . . . . . . . . . . . . . . f 7 1 6 6 6 f . . . . . . . . f 7 f
        . . . . . . . . . . . . . f 7 7 6 6 6 6 1 f . . . . . . f 7 7 f
        . . . . . . . . . . . . f 7 7 7 6 6 6 6 6 6 f . . . f f 7 7 f .
        . . . . . . . . . . . . f 7 7 7 6 6 6 6 6 6 f . . f 6 6 7 7 f .
        . . . . . . . . . . . . f 6 7 7 7 7 6 6 6 6 f . f 6 6 6 6 7 6 f
        . . f f f f . . . . . f 6 6 6 7 7 f 6 6 6 6 f f 6 6 6 6 6 6 6 6
        . f 7 7 1 7 f . . . f 6 6 6 6 6 6 f f f f f f f 6 6 6 6 1 f 6 6
        f 7 7 7 7 7 7 f . . f 6 6 6 6 6 6 f . f 7 7 7 7 6 6 6 6 1 1 6 6
        f 7 7 7 7 7 7 f . . f 6 1 6 6 6 f . . f 7 7 7 7 6 6 6 6 6 6 6 6
        f 7 7 7 7 7 7 f . f 6 6 6 6 6 f . . . f 7 7 7 7 f 6 6 6 6 6 6 f
        f 7 7 7 7 7 7 f f 6 6 6 6 6 6 f . . . f 7 7 7 7 f f 6 6 6 6 f f
        . f 7 7 6 6 6 6 f 6 6 6 6 6 6 f . . . . f f f f 1 f f f f f . .
        . . f 6 6 6 6 6 7 7 6 6 6 6 f . . . . . . . f 6 6 f . f 1 f . .
        . . f 6 6 6 6 7 1 7 7 6 6 f . . . . . . . f 6 6 6 6 f 7 7 f . .
        . . f 6 6 6 6 7 7 7 7 7 7 f . . . . . . . f 6 6 6 6 7 7 7 7 f .
        . . f 6 6 6 6 7 7 7 7 7 7 f . . . . . . . . f 6 6 6 7 7 7 7 f .
        . . . f 6 6 6 7 7 7 7 7 7 f . . . . . . . . . f 6 6 6 7 7 f . .
        . . . . f 6 6 6 7 7 7 7 f . . . . . . . . . . . f 6 6 f f . . .
        . . . . . f 6 6 6 6 f f . . . . . . . . . . . . . f f . . . . .
        . . . . . . f f f f . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . f f f f . . . . . . . .
        . . . . . . . . . . . . . . . . . . . f 4 4 4 4 f . . . . . . .
        . . . . . . . . . . . . . . . . . . . f 4 4 5 4 f . . . . . . .
        f f . . . . . . . . . . . . . . . . f f 4 4 4 4 f . . . . . . .
        4 4 f . . . . . . . . . . . . . . f 4 4 4 4 4 4 f f f f . . . .
        4 4 f . . . . . . . . . . . . . . f 4 4 5 4 f f c c c c f f . .
        4 4 f . . . . . . . . . . f f f f f 4 4 4 4 c c c c c c c c f .
        4 4 f . . . . . . . f f f 4 4 4 4 4 4 4 4 4 c c c c c c c c c f
        f f c f . . . . . f 4 4 4 4 4 5 4 4 5 4 f c c c f 4 c c c c c f
        . . f c f . . . . f 4 4 5 4 4 4 4 4 4 4 f c c c f f c c c c c f
        . . f c c f . . . f 4 4 4 4 4 4 4 4 4 4 f c c c c c c c c c c f
        . . . f c f . . . f 4 4 4 4 f f f f f f f f c c c c c c c c f .
        . . . . f c f f f c f f c f f c f f c f f c f f c c c c c f . .
        . . . . . f c c c c c c c c c c c c c c c c c c c f f f f . . .
        . . . . . . f c c c c c c c c c c c c c c c c c c f . . . . . .
        . . . . . . f f f c f f c f f c f f c f f c f f f f . . . . . .
        . . . . . . . f f c f f c f f c f f c f f c f f f . . . . . . .
        . . . . . . . . f c f f c f f c f f c f f c f f f f . . . . . .
        . . . . . . . f c c f f c f f c f f c f f c c f c c f . . . . .
        . . . . . . . f c c f c c f . f . . f . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . f c c f c c f . . . . . . f c c f c c f . . . . .
        . . . . . . . . f c f f c f . . . . . . . f c f f c f . . . . .
        . . . . . . . . . f . . f . . . . . . . . . f . . f . . . . . .
    `,
    img`
        . . . . . . . . . . . . . f 2 2 f . . . . . . . . .
        . . . . . . . . . . . . f 2 2 2 f . . . . . . . . .
        . . . . . . . . . . . f f c 2 f . . . . . . . . . .
        . . . . . . . . . f f c d c d f f . . . . . . . . .
        . . . . . . . . f c d d d d d d d f . . . f . . . .
        . . . . . . . f c d d d d d d d d f . . f 1 f . . .
        . . . . . . . f d d d d d d d d d d f . f c c f . .
        . . . . . . f c d d d d d d d d d d f . f c c f . .
        . . . . . . f d d d d d d d d d d d f . f c c f . .
        . . . . . . f d d f a a a a a a f d f . f c c f . .
        . . . . . . f d d f f f f f f f f d f . f c c f . .
        . . . . . . f d d d d d d d d d d d f . f c c f . .
        . . . . . . f d d d d d d d d d d d f f f c c f . .
        . . . . . f 3 3 d d d d d d d d d f 3 3 f c c f . .
        . . . . . f 3 3 d d d d d d d d d f 3 3 f c c f . .
        . f f f f f 3 3 d d d d d d d d d f 3 3 f c c f . .
        f d d d d d d 3 d d d d d d d d d f 3 3 f c c f . .
        f d b b b b d 3 d d d d d d d d d f 3 3 3 c c f f .
        f d b b b b d 3 d d d d d d d d d d 3 e e e e e e f
        f d b b b b d c d d d d d d d d d d f e e e e e e f
        f d b b a b d d d d d d d d d d d d f 3 3 c c f f .
        f d b b b b d d d d d d d d d d d d f 3 3 c c f . .
        f d b b b b d d d d d d d d d d d d f 3 3 c c f . .
        f d b b b b d d d d d d d d d d d d f 3 3 c c f . .
        f d d d d d d d d d d d d d d d d d f 3 3 c c f . .
        . f f f f 3 3 d d d d d d d d d d d d 3 3 c c f . .
        . . . f 3 3 c d d d d d d d d d d d d f 3 c c f . .
        . . . f 3 3 d d d d d d d d d d d d d f 3 c c f . .
        . . . f 3 3 d d d d d d d d d d d d d f 3 3 f . . .
        . . . f 3 3 f f f f f f f f f f f f f f 3 3 f . . .
        . . . . f f . . . . . . . . . . . . . . f f . . . .
    `,
    img`
        . . . . . . . . . . f 5 f . . . . . . . f 5 f . . . . . . . . .
        . . . . . . . . . . . f 5 f . . . . . f 5 f . . . . . . . . . .
        . . . . . . . . . . . f 5 5 f . . . f 5 5 f . . . . . . . . . .
        . . . . . f f f f f f . f 5 f . . . f 5 f f f f f f f . . . . .
        . . . f f 1 c c c c c f f 5 5 f f f 5 5 f 1 c c c c c f f . . .
        . . f 1 c c c c c c c c c f 5 1 1 1 5 1 c c c c c c c c c f . .
        . f 1 c c c c c c c c c c 1 1 5 1 5 1 c c c c c c c c c c c f .
        f 1 c c c c c c c c c c c 1 5 1 1 5 1 c c c c c c c c c c c d f
        f c c c c c c c c c c c c 1 1 1 1 1 1 c c c c c c c c c c c c f
        1 c c c c c b b b b c c c 1 1 1 1 1 1 c c c b b b b c c c c c d
        c c c c c b b a a b b c c c 1 1 1 1 c c c b b a a b b c c c c d
        c c c c c b a a a a b c c c 1 1 1 1 c c c b a a a a b c c c c d
        c c c c c b a a f a b c c 1 c c c c c c c b a a f a b c c c c d
        c c c c c b b a a b b c c 1 1 1 1 1 1 c c b b a a b b c c c c d
        d c c c c c b b b b c c c 1 1 1 1 1 1 c c c b b b b c c c c c d
        f c c c c c c c c c c c c 1 c c c c c c c c c c c c c c c c d f
        f d c c c c c c c c c c c 1 1 1 1 1 1 c c c c c c c c c c c d f
        . f d c c c c c c c c c c 1 1 1 1 1 1 c c c c c c c c c c d f .
        . . f d d c c c c c c c d 1 c c c c c d c c c c c c c d d f . .
        . . . f f d d d d d d d f 1 1 1 1 1 1 f d d d d d d d f f . . .
        . . . . f d d d d d d d d 1 1 1 1 1 1 d d d d d d d d f . . . .
        . . . f d d d d d d d d d 1 c c c c c d d d d d d d d d f . . .
        . . f d d d d d d d d d d d 1 1 1 1 d d d d d d d d d d d f . .
        . . f d d d d d d d d d d d 1 1 1 1 d d d d d d d d d d d f . .
        . . f d d d d d d d d d d d c c c c c d d d d d d d d d d f . .
        . . f d d d d d d d d d d d d 1 1 d d d d d d d d d d d d f . .
        . . . f d d d d d d d d d d f f f f d d d d d d d d d d f . . .
        . . . . f d d d d d d d d f . . . . f d d d d d d d d f . . . .
        . . . . . f d d d d d d f . . . . . . f d d d d d d f . . . . .
        . . . . . . f f f f f f . . . . . . . . f f f f f f . . . . . .
    `
    ]
    const KING = img`
        . f f f c f . . . . . . f . . . f . . . f . . . f . . f . . . . . . . f c f f f
        f c c c f c f . . . . f 5 f . f 5 f . f 5 f . f 5 f f 5 f . . . . . f c f c c c
        . f f f c c c f . . . f 5 f . f 5 f . f 5 f . f 5 f f 5 f . . . . f c c c f f f
        . . . . f f f c f . . f 5 f . f 5 f . f 5 f . f 5 f f 5 f . . . f c f f f . . .
        . . . f f f c c c f . f 5 f f f 5 f f f 5 f f f 5 f f 5 f . . f c c c f f f . .
        . . f c c c f f f c f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . f c f f f c c c f .
        . . . f f f . . . f c f 5 5 5 5 5 5 5 5 2 5 5 5 5 5 5 5 f f c f . . . f f f . .
        . . . . . . . . . . f c 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f c f . . . . . . . . .
        . . . . . . . . . . . f c f f f f f f f f f f f f f f f c f . . . . . . . . . .
        . . . . . . . . . . . . f . f f f f f f f f f f f f . . f . . . . . . . . . . .
        . . . . . . . . . . . . . f f f f f f f f f f f f f f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f f f f f f f f f f f f f f . . . . . . . . . . . . .
        . . . . . . . . . . . . f f f f f f f f f f f f f f f f . . . . . . . . . . . .
        . . . . . . . . . . . . f f f 2 2 2 f f f f 2 2 2 f f f . . . . . . . . . . . .
        . . . . . . . . . . . . f f f 2 2 2 f f f f 2 2 2 f f f . . . . . . . . . . . .
        . . . . . . . . . . f f f f f f f f f f f f f f f f f f f f . . . . . . . . . .
        . . . . . . . . . f b b f f f f f f f f f f f f f f f f b b f . . . . . . . . .
        . . . . . . . . f b b b f f f f f f f f f f f f f f f f b b b f . . . . . . . .
        . . . . . . . f b b b b b f f f f f f f f f f f f f f b b b b b f . . . . . . .
        . . . . . . . f b b b b b f f f f f f f f f f f f f f b b b b b f . . . . . . .
        . . . . . . f b b b b b b b f f a a a a a a a a a f b b b b b b b f . . . . . .
        . . . . . . f b b b b b b f f f f 1 f 1 f 1 f 1 f f f b b b b b b f . . . . . .
        . . . . . . f b b b b b f f f f f f f f f f f f f f f f b b b b b f . . . . . .
        . . . . . . f b b b b b f f f f f f f f f f f f f f f f b b b b b f . . . . . .
        . . . . . f b b b b b f f f f f f f f f f f f f f f f f f b b b b b f . . . . .
        . . . . . f b b b b b f f f f f f f f f f f f f f f f f f b b b b b f . . . . .
        . . . . . f b b b b b f f f f f f f f f f f f f f f f f f b b b b b f . . . . .
        . . . . . f b b b b b f f f f f f f f f f f f f f f f f f b b b b b f . . . . .
        . . . . f b a b b b f f f f f f f f f f a f f f f f f f f f b b b b b f . . . .
        . . . . f b b b b b f f f f f f f f f f f f f f f f f f f f b b b b b f . . . .
        . . . . f b b b b b f f f f f f f f f f f f f f f f f f f f b b b b a f . . . .
        . . . . f b b b b b f f f f f f f f f f f f f f f f f f f f b b b b b f . . . .
        . . . . f b b b b b f f f f f f f f f f f f f f f f f f f f b b b b b f . . . .
        . . . f b b b b b f f f f f f f f f f f f f f f f f f a f f f b b b b b f . . .
        . . . f b b b b b f f f f f a f f f f f f f f f f f f f f f f b b b b b f . . .
        . . . f b b b b b f f f f f f f f f f f f f f f f f f f f f f b b b b b f . . .
        . . . f b b b b b f f f f f f f f f f f f f f f f f f f f f f b b b b b f . . .
        . . f b b b b b f f f f f f f f f f f f f f f f f f f f f f f f b b b b b f . .
        . . f b b b b b f f f f f f f f f f f f f f f f f f f f f f f f b b b b b f . .
        . . . f f f f f . . . . . . . . . . . . . . . . . . . . . . . . f f f f f . . .
    `
    const ICON = img`
        f f f f f f f f f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f a f f f f f f f f f
        f f f f f f f f f f f f c f f f f f f f f f f f
        a f f f f f f f f f f f c f f f f f f f f f f f
        f f f f f f f f f b b b c b b f f f f f f f f f
        f f f f f f f b b b b b c b b b b f f f f f f f
        f f f f f f b b b c c c c c c b b b f f f a f f
        f f f f f b b b b c c c c c c b b b b f f f f f
        f f f f b b b b f f f f f f f f b b b b f f f f
        f f f f b b b a f 5 5 5 5 5 5 f a b b b f f f f
        f f f b b b b a f 5 5 1 1 5 5 f a b b b b f f f
        f f f b b b a a f 5 1 1 1 1 5 f a a b b b f f f
        f f f b b b a a f 5 1 1 1 1 5 f a a b b b f f f
        f f f b b b a a f 5 1 1 1 1 5 f a a b b b f f f
        f f f b b b a a f 5 1 1 1 1 5 f a a b b b f f f
        f f f b b b b a f 5 5 1 1 5 5 f a b b b b f f f
        f f f f b b b a f 5 5 5 5 5 5 f a b b b f f f f
        f f f f b b b b f f f f f f f f b b b b f f f f
        f f f f f b b b c c c c c c c c b b b f f f f f
        f f f f f f b b c c c c c c c c b b f f f f f f
        f f d d d d d d d d d d d d d d d d d d d d f f
        f f d d a d d d d d d d d d d d d d d a d d f f
        f f d d d d d d d d d d d d d d d d d d d d f f
        f f d d d d d d d d d d d d d d d d d d d d f f
    `
    // Wren in battle: idle, sword swing, scepter cast (Roguelike Dungeon bundle, drawn at 2x)
    const WREN: Image[] = [
        img`
            . . . . f f . . . . . . . . . . .
            . . . f 1 1 f f . . . . . . . . .
            . . f c f f 6 6 f . . . . . . . .
            . . . f . f 6 5 5 f . . . . . . .
            . . . f f f 7 5 f . . . . . . . .
            . . f 6 6 d d f f . . . . . . . .
            . . f 7 d 6 d d 7 f . . . . . . .
            . . f d d 7 6 6 f . . . . . . . .
            . f 6 f 7 7 6 6 d f . . . . . . .
            f d f f d 7 7 7 d f . . . . . . .
            f d f f d 7 6 6 d f . f . . . . .
            f 6 f f d c c c f 7 f c f f f f .
            f 7 f f d d d d f 3 7 c c c c 1 f
            . f . f d f f f d f f c f f f f .
            . . . f d f . f d f . f . . . . .
            . . . f 6 f . f 7 6 f . . . . . .
            . f f 6 7 f f f 7 f f . . . . . .
            f d d 6 d d d d 7 d d f . . . . .
            . f f f f f f f f f f . . . . . .
        `,
        img`
            . . . . . . . f f f . . . . . . . . . . . . . . .
            . . . . . . f c 1 1 f f . . . . . . . . . . . . .
            . . . . . . . f f f 6 6 f . . . . . . . . . . . .
            . . . . . . . . . f 6 5 5 f . . . . . . . . . . .
            . . . . . . f f f f 7 5 f . . . . f . . . . . . .
            . . . . . f 6 6 d d d f f f f f f c f f f f f . .
            . . . f f d 7 d 6 d d 7 d d d 3 7 c c c c c 1 f .
            . . f d 6 f f d 7 6 6 f f 7 f f f c c c c c c c f
            . f 6 f f . f 7 7 6 6 f . f . f f c c c c c c f .
            f 7 f . . f d 7 7 7 f . f f f c c c c c c c f . .
            . f . . . f d 7 6 6 f f c c c c c c c f f f . . .
            . . . . f f d c c c c c c c c f f f f . . . . . .
            . . . f c c c c d d d f f f f . . . . . . . . . .
            . . . . f d f f f f f d f f . . . . . . . . . . .
            . . . f 6 f . . . . . f d 6 f . . . . . . . . . .
            . . f 7 f . . . . . . . f 7 f . . . . . . . . . .
            . f 6 f f f f f f f f f f 7 f f f . . . . . . . .
            f 6 d d d d d d d d d d d 7 d d d f . . . . . . .
            . f f f f f f f f f f f f f f f f . . . . . . . .
        `,
        img`
            . . . . f 1 1 f f . . . . . . . . . . . . . . . .
            . . . f c f f 6 6 f . . . . . . . . . f . . f . .
            . . . . f . f 6 5 5 f . . . . . . . f 3 f f 3 f .
            . . . . f f f 7 5 f . . . . . . . f 3 5 f f 2 3 f
            . . . f 6 6 d d f f f f f f f f f f 4 f 2 3 f f .
            . . f f 7 d 6 d d 7 d d d 5 4 7 4 3 4 f 3 3 f f .
            . f 6 f d d 7 6 6 f f f 6 f f f f f 3 4 f f 2 3 f
            . f d d f 7 7 6 6 f . . f . . . . . f 3 f f 3 f .
            . f d f f d 7 7 7 f . . . . . . . . . f . . f . .
            f 6 f . f d 7 6 6 f . . . . . . . . . . . . . . .
            f 7 f . f d c c c f . . . . . . . . . . . . . . .
            . f . . f d d d d f . . . . . . . . . . . . . . .
            . . . . f d f f f d f . . . . . . . . . . . . . .
            . . . . f d f . . f d f . . . . . . . . . . . . .
            . . . . f 6 f . . f 7 6 f . . . . . . . . . . . .
            . . . . f 7 f . . f 7 f . . . . . . . . . . . . .
            . f f f 6 f f f f f 7 f f f f f . . . . . . . . .
            f d d 6 d d d d d d 7 d d d d d f . . . . . . . .
            . f f f f f f f f f f f f f f f . . . . . . . . .
        `
    ]

    // creatures from the Roguelike Dungeon asset bundle (art/bundle/convert.py): goblin, skeleton, slime,
    // slime king, skeleton king, goblin raider, bone knight, bog ooze, goblin king, dungeon master
    const BUNDLE: Image[] = [
        img`
            . . . f . f f . . . . . .
            . . f 8 f 9 8 f . . . . .
            . . f 9 8 8 8 f . . . . .
            . . . f 8 8 8 f . . . . .
            . . f d f f f . . . . . .
            . f 3 3 d 3 f . . . f . .
            f 3 d 3 3 d f f f f 5 f .
            . f d d d f d 9 4 5 f f .
            . f d 8 5 f 4 4 f f 4 5 f
            f 3 f d f d f f . . f f .
            . f d 3 f 3 f . . . . . .
            . f f f f d f f . . . . .
            f d d d d 3 d d f . . . .
            . f f f f f f f . . . . .
        `,
        img`
            . . . . . . . f f . . . . . .
            . . . . . . f 1 1 f . . . f .
            . . . f f . f 1 1 f . . f 1 f
            . . f 3 3 f d f 1 f . . f c f
            . f b b c d c d d b f f c f .
            f b 3 3 c c b c c f . f c b f
            f b 3 c 3 c b c c d f b b f .
            f b b 3 3 c d b b f 3 3 f . .
            . f b b b d d d f . f b f . .
            . . f f d 3 3 c f . . f . . .
            . . . f d 3 3 d 3 f f . . . .
            . . . f d f f f f d c f . . .
            . . . f d f . . . f d f . . .
            . . f d f . . . . f 3 f . . .
            . . f c f . . . f 3 f . . . .
            . f d f . . . . . f . . . . .
            . f 3 f . . . . . . . . . . .
            f 3 f . . . . . . . . . . . .
            . f f f f f f f f f f . . . .
            . f d d d d d d d d d f . . .
            . . f f f f f f f f f . . . .
        `,
        img`
            . . . . . f f f f . . . . . . . . . . . . . . . .
            . . . f f 9 8 8 8 f f f . . . . . . . . . . . . .
            . . f 9 9 8 8 8 8 8 8 8 f f . . . . . . . . . . .
            . f 9 9 9 8 8 8 8 8 8 8 8 8 f f f f f . . . . . .
            f 9 9 9 9 8 8 8 9 d 8 d d 8 8 8 8 8 8 f f . f f .
            f 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f 8 8 f
            f d d 9 d 9 9 8 8 d d d d d 9 9 8 8 8 f f f d d f
            . f f d f d d d d f f f f f d d d d d f . . f f .
            . . . f . f f f f . . . . . f f f f f . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . f f . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . f f b c f f f f f 1 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . f b f 8 9 8 8 8 8 d 1 f f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f f b b 9 8 8 8 8 9 b c 8 c f . . . . . . . . . . . .
            . . . . . . . . . . . . . f 8 8 8 9 8 8 d 8 d 8 8 b 9 9 f . . . . . . . . . . . .
            . . . . . . . . . . . . . f 8 8 8 8 8 8 8 d 8 8 8 8 8 8 8 f f f . . . . . . . . .
            . . . . . . . . . . . . f 8 8 8 8 8 8 9 9 d d d 8 8 8 8 8 9 9 e f f . . . . . . .
            . . . . . . . . . . . f 9 8 8 8 8 8 9 d d d d d 9 8 8 8 8 8 8 e 3 e f . . . . . .
            . . . . . . . . . . f 9 9 8 8 8 8 8 9 d d d d d 9 9 8 8 8 8 8 e 8 3 f . . . . . .
            . . . . . . . . f f 9 9 9 8 8 8 8 9 9 d d d d d 9 9 8 8 8 8 8 8 9 8 f . . . . . .
            . . . . . . . f 3 d 9 9 9 8 8 8 8 9 9 d d d d d 9 9 8 8 8 8 8 8 8 8 f . . . . . .
            . . . . . . f b 3 d 9 9 9 8 8 8 8 9 8 d d 3 d d 9 9 8 8 8 8 8 8 8 8 8 f f . . . .
            . . . . . f 9 3 d 9 9 9 9 9 8 8 8 8 8 d d d d d 9 9 8 8 8 8 8 8 8 8 8 b c f . . .
            . . . . f 9 9 9 9 9 9 9 9 9 8 8 8 8 8 d d d d d 9 8 8 8 8 8 8 8 8 8 8 9 9 f . . .
            . . f f 9 9 9 b 9 9 9 9 9 9 9 8 8 8 8 d 8 d d d d 8 8 8 8 8 8 8 8 9 c 8 9 b f . .
            . f 9 9 9 9 d 3 d 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 3 8 8 8 f . .
            f 9 9 9 9 9 9 d 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 8 8 8 8 f .
            f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
            . f d 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 d f
            . . f f d 9 9 9 9 9 9 9 9 d d d d 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 9 9 9 9 9 9 d f .
            . . . . f f f f d d d d 9 d d d 9 d 9 d 9 9 9 9 9 9 9 9 9 9 9 9 d d f f f f f . .
            . . . . . . . . f f f f d d d d d d d d d d d d d 9 9 d d d d d d d f . . . . . .
            . . . . . . . . . . . . f d d d d d d d d d d d d d d d d d d d f f . . . . . . .
            . . . . . . . . . . . . . f d d d d d d d d d d d d d d d f f f . . . . . . . . .
            . . . . . . . . . . . . . f d d d d d d d d d d d d d d f . . . . . . . . . . . .
            . . . . . . . . . . . . . . f f d d d d d d d d d d d d f . . . . . . . . . . . .
            . . . . . . . . . . . . . . . f d f d d d d d d d d f f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . f f d d f f f f f d f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . f f . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . f . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . f f 6 f f . . . f d d f . . . . . . . . . . . . .
            . . . . . . f 6 d 6 6 6 f . f f d d f f . . . . . . . . . . . .
            . . . . . f 6 d d d d 6 f f d d d d d d f . . . . . . . . . . .
            . . . f f d d d d d d 6 6 f d d d d d d f . . . . . . . . . . .
            . . f 6 d d d d f d d d 6 d d d d d d d d f . . . . . . . . . .
            . f d d d f f f f d d d 6 d d 1 8 8 1 d d f . . . . . . . . . .
            f d f f f . . . . f d d d 8 1 1 d d 1 1 1 f f . f f f f . . . .
            f d f . . . . . . f d d 8 1 1 1 1 1 1 1 1 1 6 f 6 6 6 6 f . . .
            f d f . . . . . . . f d 8 1 1 d d d d 1 1 1 6 6 d 6 d d f . . .
            f d f . . . . . . . . f 8 1 d d 1 1 d d 1 1 d d d d d d d f . .
            f 8 f . . . . . . . f d 8 8 8 d 1 1 d 8 1 1 d d f f f d d 6 f .
            f d f . . . . . . f 6 d 8 8 1 1 d d 1 1 8 1 f f . f d f d d f .
            f d f . . . . . f d d d f d 1 1 1 1 1 8 d f . . . f d f f d d f
            f d f . . . . f d d f f . f d d d d d d f . . . . . f 6 f f d f
            f d f . . . f d f f . . f 8 d f f f f d 1 f . . . . f d f f d f
            f 6 f . . . f d f . . . f 8 1 d d d d 1 1 f . . . . . f . f d f
            f 6 6 f . . . f 8 f . . . f 1 1 1 1 1 1 f . . . . . . . . f d f
            . f f . . . . . f . . . . . f 1 1 1 1 f . . . . f . . . . f d f
            . . . . . . . f d f . . . . . f f f 1 f . . . f 6 f . . . f d f
            . . . . . . . f d f . . . . . f . . f . . . . . f . . . f 1 f .
            . . . . . . . f d f . . . . f 8 f . . . . . . . . f f f f 6 f .
            . . . . . . f d d f . . . . . f . . . . . . . . f d d d f f 6 f
            . . . . . . . f f . . . . . . . . . . . . . . . . f f f f d f .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . f 6 d 6 f
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . f f f .
        `,
        img`
            . . . . f . f . . . . . .
            . . . f e f 5 f . . . . .
            . . f 4 5 5 2 f . . . . .
            . . f 9 8 8 8 f . . . . .
            . . . f 8 8 8 f . . . . .
            . . f d f f f . . . . . .
            . f 5 5 d 4 f . . . f . .
            f 5 d 4 5 d f f f f 5 f .
            . f d d d f d 9 4 5 f f .
            . f d 8 5 f 4 4 f f 4 5 f
            f 4 f d f d f f . . f f .
            . f d 5 f 5 f . . . . . .
            . f f f f d f f . . . . .
            f d d d d 4 d d f . . . .
            . f f f f f f f . . . . .
        `,
        img`
            . . . . . . . f . . . . . . . .
            . . . . . . f 6 f . . . . . f .
            . . . . . . f 6 6 f . . . f 1 f
            . . . . . f 6 1 1 f . . . f c f
            . . . f f . f 1 1 f . . f 1 f .
            . . f 3 3 f d f 1 f . . f c f .
            . f b b c d 3 d d 3 f f c f . .
            f b 3 3 c c 3 3 3 f . f c b f .
            f b 3 c 3 c 3 3 3 d f b b f . .
            f b 3 c 3 c d 3 3 f 3 3 f . . .
            f b 3 3 3 c d d f . f b f . . .
            . f b 3 c 3 3 c f . . f . . . .
            . . f b d 3 3 d 3 f f . . . . .
            . . . f d f f f f d 3 f . . . .
            . . . f d f . . . f d f . . . .
            . . f d f . . . . f 3 f . . . .
            . . f 3 f . . . f 3 f . . . . .
            . f d f . . . . . f . . . . . .
            . f 3 f . . . . . . . . . . . .
            f 3 f . . . . . . . . . . . . .
            . f f f f f f f f f f . . . . .
            . f d d d d d d d d d f . . . .
            . . f f f f f f f f f . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 3 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 3 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . f 2 2 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 2 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . f 2 f . . . . . . . . . . . . . .
            . f f . . . . . . . . . . f 3 f . . . . f . . . . . . . . .
            f 3 3 f f . . . . . f f f f 3 f . . . f 3 f . . . . . . . .
            . f f 3 3 f f . f f 9 8 8 8 3 f f . f f 3 f . . . . . . . .
            . f 3 f f 2 3 f 9 9 8 8 8 8 8 8 8 f b 3 f . . . . . . . . .
            . . f . . f f 3 3 b 8 8 8 8 8 8 8 8 8 b c f f f . . . . . .
            . . . . . f 9 9 b 9 8 8 8 9 d 8 d d 8 8 8 8 8 8 f f . f f .
            . . . . . f 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f 8 8 f
            . . . . . f d d 9 d 9 9 8 8 d d d d d 9 9 8 8 8 f f f d d f
            . . . . . . f f d f d d d d f f f f f d d d d d f . . f f .
            . . . . . . . . f . f f f f . . . . . f f f f f . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . . f f . . .
            . . . . . . . . . . . . . . . . . . . . f 3 2 f . .
            . . . . . . . . . . . . . . . . . . . f f 3 3 f f .
            . . . . . . . . . . . . . . . . . . f 4 f f f f 5 f
            . . . . . . . . . . . . . . . . . . . f 4 4 5 5 f .
            . . . . . . . . . . . . f . . . . . . . f 5 f f . .
            . . . . . . . . f . f f 5 f . . . . . . f 5 f . . .
            . . . . . . . f 8 f 3 f 5 9 f . . . . . f 5 f . . .
            . . . . . . . f 8 4 5 5 3 5 f . . . . . f 5 f . . .
            . . . . . . . f 9 8 8 2 8 2 f . . . . f 4 f . . . .
            . . . . . . . . f 9 8 8 8 8 f . . . . f 5 f . . . .
            . . . . . . . . f 9 8 8 8 8 f . . . . f 5 f . . . .
            . . . . f f f . f 9 9 8 8 8 f . . . . f 5 f . . . .
            . . . f 5 5 5 f d f f f f f 5 f . . f f 9 f . . . .
            . . f 5 4 5 5 d d d d d d d d 5 f f d d 5 f . . . .
            . . f 4 4 4 4 5 d d d 3 d 3 d 4 d d f f 5 f . . . .
            . . f 4 d d d d 5 d d 5 d 5 d f f f . f 5 f . . . .
            . . f d d d d d 4 5 5 5 5 5 5 f . . . f 5 f . . . .
            . f d d d d d d 4 5 5 5 5 5 5 f . . . f 5 f . . . .
            f 5 d f f 3 d d 4 5 5 5 5 5 5 f . . f 4 f . . . . .
            f d f . f d 3 3 4 4 5 5 5 5 5 f . . f 5 f . . . . .
            . f 8 f . f d d 4 4 5 5 5 5 5 f . . f 5 f . . . . .
            . . f . . f d d d 4 4 4 5 5 5 f . . f 5 f . . . . .
            . . . . . f d d d 4 4 4 4 4 4 f . . f 5 f . . . . .
            . . . . . f d d d d d d d d d f . . f 5 f . . . . .
            . . . . f d d d d 3 3 5 5 5 3 f . . f 5 f . . . . .
            . . . . f d d d d d d 5 5 5 d f . . f 5 f . . . . .
            . . . . f d d d d d d d d d d f . . f 5 f . . . . .
            . . . . f d d d d d f d d d d f . . f 5 f . . . . .
            . . . . . f f f d 5 d f f f f . . f 4 f . . . . . .
            . . . . . . f 4 f f f . . . . . . f 4 f . . . . . .
            . . . . . . . f . . . . . . . . . f 4 f . . . . . .
            . . . . . . . . . . . . . . . . . f 4 f . . . . . .
            . . . . . . . . . . . . . . . . . f 5 f . . . . . .
            . . . f f f f f f f f f f f f f f f f . . . . . . .
            . . f d d d d d d d d d d d d d d d d f . . . . . .
            . . . f f f f f f f f f f f f f f f f f f f f . . .
            . . . . . . . . . . . . . . . . . f d d d d d f . .
            . . . . . . . . . . . . . . . . . . f f f f f . . .
        `,
        img`
            . . . . . . . . . . . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 6 f . . . . . . . . f f . . .
            . . . . . . . . . . . . . . f 6 6 f . . . . . . . f 3 2 f . .
            . . . . . . . . . . . f . f 6 6 d 6 f . . . . . f f 3 3 f f .
            . . . . . . . . . . f d f f f f 6 f f . . . . f 4 f f f f 5 f
            . . . . . . . . . . f d d 2 3 f f f d f . . . . f 4 4 5 5 f .
            . . . . . . . . . . . f 2 2 2 3 3 3 2 f . . . . . f 5 f f . .
            . . . . . . . . . . . . f f 2 2 2 2 f . . . . . . f 5 f . . .
            . . . . . . . . . . . . f 2 2 5 5 2 5 f . . . . . f 5 f . . .
            . . . . . . f . . . . . f 3 2 5 2 2 f . . f . . . f 5 f . . .
            . . . . . f 2 f f f f f d d 2 d 5 5 f f f 2 f . f 4 f . . . .
            . . . . . f 2 3 2 2 2 d d d 2 2 d 5 f 2 3 2 f . f 5 f . . . .
            . . f . . f 2 2 2 2 2 d d d d 3 2 2 d 2 2 2 f . f 5 f . . . .
            . f 8 f . f 3 3 2 2 3 d d d d d 3 d d 2 2 3 f . f 5 f . . . .
            . f 8 8 f f d d 3 3 d 3 3 2 d d d d 2 3 3 d f . f 5 f . . . .
            f 8 9 9 f d d d d d d 3 3 3 d d d d 3 d d f . . f 2 f . . . .
            f 9 2 3 f d d d d d d 3 3 2 2 2 3 2 2 d d f f f 3 5 f . . . .
            . f f d d d d f d d d 3 3 3 2 2 3 2 2 d d d d d f 5 f . . . .
            . . f d d d 2 f d d d 3 3 3 3 3 3 3 3 f 3 d d d f 5 f . . . .
            . . . f f f f . f 3 3 3 3 3 2 2 3 2 3 f f f f f f 5 f . . . .
            . . . . . . . . f d d 3 3 3 3 3 3 3 3 f . . . f 4 f . . . . .
            . . . . . . . . f 3 d 3 3 3 2 2 3 2 3 f . . . f 5 f . . . . .
            . . . . . . . . f 3 d 3 3 3 3 3 3 3 3 f . . . f 5 f . . . . .
            . . . . . . . . f d d d d d 4 5 5 5 e f . . . f 5 f . . . . .
            . . . . . . . . f d d 3 3 3 d d d d d f . . . f 5 f . . . . .
            . . . . . . . f d d d d d d d d d d d d f . . f 5 f . . . . .
            . . . . . . . f d d d d d d 3 3 3 d d d d f . f 5 f . . . . .
            . . . . . . . f d d d d d f f f f d d 3 2 f . f 5 f . . . . .
            . . . . . . f d 3 2 d f f . . . f f d 3 3 f . f 5 f . . . . .
            . . . . . . f d 3 3 f . . . . f 2 3 d d f . . f 5 f . . . . .
            . . . . . . f d d f . . . . . f 2 2 f f . . f 4 f . . . . . .
            . . . . . f 2 3 f . . . . . f 3 f f . . . . f 4 f . . . . . .
            . . . . . f 2 2 f . . . . . f 2 f . . . . . f 4 f . . . . . .
            . . . . f 3 f f . . . . . . . f . . . . . . f 4 f . . . . . .
            . . . . f 2 f . . . . . . . . . . . . . . . f 5 f . . . . . .
            . . . . . f . . . . . . . . . . . . . . . . . f . . . . . . .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
            . . . f f f f f f f f f f f f f f f f f f f f f f f f . . . .
            . . f d d d d d d d d d d d d d d d d d d d d d d d d f . . .
            . . . f f f f f f f f f f f f f f f f f f f f f f f f . . . .
        `
    ]

    // phoenix, wolf and dragon lines from reference pictures (art/gloom_refs.py): base form, second stage
    const REFS: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . f . . . . . . . . . . . . . . . . . . .
        . . . . . . . f 5 f . . . . . . . . . . . f . . . . . .
        . . . . . f f 4 5 f . . . . . . . . . . f 4 f f . . . .
        . . . . f 2 2 5 f 2 f . . . . . . . . f f 5 5 4 f . . .
        . . . f 2 4 4 5 f 2 f . . . . . f . f 4 5 5 5 4 f . . .
        . . . f 2 4 5 5 4 2 f . . . . f 4 f f 2 5 5 4 2 f . . .
        . . . f 2 4 5 5 5 4 f . . . . f 4 4 2 4 5 5 4 f f . . .
        . . f 2 4 4 5 5 5 5 5 f . . . f 4 5 4 5 5 4 2 f 4 f . .
        . . . f 2 4 4 5 5 5 f . . . f 4 4 5 5 5 5 5 4 2 2 f . .
        . . . . f 2 4 5 5 5 f . f f f f f 5 5 5 5 5 2 2 f . . .
        . . . f 4 2 5 5 5 f . f 2 2 4 f 4 5 5 5 4 4 2 f . . . .
        . . . . f 4 5 5 5 f f 5 4 4 f 2 5 5 5 4 2 2 2 f . . . .
        . . . . f 2 4 5 5 f 5 5 4 f f 4 5 5 5 4 4 4 f . . . . .
        . . . f 2 2 2 4 5 f 2 4 f f 5 5 5 5 5 4 4 2 2 f . . . .
        . . . . f f f 4 4 f f 5 4 2 5 5 5 4 4 2 f f f . . . . .
        . . . . . f 2 4 f 2 5 5 5 f 4 5 4 f 2 2 2 f . . . . . .
        . . . . . . f f 2 f 5 5 5 2 f f 2 f f 2 f . . . . . . .
        . . . . . . . . f f 5 5 5 f . . f . . f . . . . . . . .
        . . . . . . . . . f 4 5 5 f . f . . . . . . . . . . . .
        . . . . . . . . . . f 4 2 2 f 2 f . . . . . . . . . . .
        . . . . . . . . . . . f 2 2 4 4 4 f . . . . . . . . . .
        . . . . . . . . . . . f 2 2 4 2 5 5 f . . . . . . . . .
        . . . . . . . . . . f 5 5 4 4 4 f 5 5 f . . . . . . . .
        . . . . . . . . . . . f f 4 5 4 f f 5 f . . . . . . . .
        . . . . . . . . . . . . f 5 f 5 4 f f . . . . . . . . .
        . . . . . . . . . . . . . f . f 4 f . . . . . . . . . .
        . . . . . . . . . . . . . . . . f . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . f f . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . f 5 4 f . . . . . . . . .
        . . . . . . . . . . . f . . . . . . . . . . . . . f 4 f 5 5 f . . . . . . . .
        . . . . . . . . . f f 5 f . . . . . . . . . . . . . f 4 f 1 2 f . . . . . . .
        . . . . . . . . f 2 4 5 f . . . . . . . . . . . . . . f f 5 4 f . . . . . . .
        . . . . . . f . f 2 5 1 f . . . . . . . . . . . . . . . f 5 5 f f . . . . . .
        . . . . . f 2 f 2 4 5 f 2 f . . . . . . . . . . . . . f f 5 5 f 4 f . . . . .
        . . . . . f 2 4 4 5 5 f 2 f . . . . . . . . f . . . f 2 5 5 5 f 4 f . . . . .
        . . . . . f 2 4 4 5 4 4 2 f . . . . . . . f 5 f f f f 2 5 5 4 4 4 f . . . . .
        . . . f f f 4 4 5 5 5 5 4 f . . . . . . . f 5 4 2 2 f 2 5 5 4 4 2 f . f . . .
        . . f 2 2 f 2 4 5 5 5 5 5 f f . . . . . . . f 4 4 2 2 4 5 5 4 2 2 f f 2 f . .
        . . . f 2 4 2 4 5 5 5 5 5 5 1 f . . . . f f f 4 5 5 4 5 5 5 4 2 2 2 4 2 f . .
        . . . . f 2 4 4 4 5 5 5 5 5 f . . . . f 2 2 f 4 5 5 5 5 5 5 5 4 2 2 2 f . . .
        . . . . . f 2 4 4 5 5 5 5 5 f . . . . . f 4 2 f 5 5 5 5 5 5 5 4 2 2 f . . . .
        . . . . f f 2 2 4 5 5 5 5 f . . . f f f . f 2 f 5 5 5 5 5 5 4 2 2 f . . . . .
        . . . f 2 4 2 2 4 5 5 5 5 f . . f 2 2 2 f f 2 4 5 5 5 5 4 5 2 2 f . . . . . .
        . . . f 2 2 4 4 4 5 5 5 f . f f 4 2 4 5 f f f 5 5 5 5 4 2 2 2 f . . . . . . .
        . . . . f f f 4 4 5 5 5 f f 5 5 5 4 2 f f 2 4 5 5 5 4 4 4 4 2 2 f . . . . . .
        . . . . f 2 2 2 2 5 5 5 f 2 5 1 5 2 f . f 4 5 5 5 5 5 4 4 4 2 f f . . . . . .
        . . . . . f 2 2 2 2 4 5 5 f 2 f 4 f f f 4 5 5 5 5 5 5 4 4 4 2 2 2 f . . . . .
        . . . . . . f f f f 4 4 f . f 5 4 f 2 4 5 5 5 5 4 4 4 2 f f f f 2 f . . . . .
        . . . . . . f 2 2 4 2 4 4 f 4 5 5 4 2 4 5 5 4 4 4 2 2 2 2 2 f . f . . . . . .
        . . . . . . . f 2 4 f f 4 f 4 5 5 4 f 4 4 5 4 4 f 2 2 2 2 2 f . . . . . . . .
        . . . . . . . . f f f 2 f f 5 5 5 5 2 2 f f 2 2 f f f 2 2 f . . . . . . . . .
        . . . . . . . . . f 2 2 f 2 5 5 5 5 f 2 2 f f 2 2 f . f f . . . . . . . . . .
        . . . . . . . . . . f f f 2 5 5 5 5 f f 2 2 f f f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 4 5 5 5 f . f f . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 4 4 5 2 2 f 2 f . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 2 2 2 f 2 2 2 f f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f f 2 2 f 2 4 2 4 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . f 2 2 4 4 4 4 5 5 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f f 4 2 4 4 2 f 5 f f f . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 5 f 5 4 4 4 4 f f 5 5 4 f . . . . . . . . . . .
        . . . . . . . . . . . . . f 1 5 f 5 4 4 5 4 2 f f 5 4 f . . . . . . . . . . .
        . . . . . . . . . . . . . . f f . f 5 4 f 5 2 f . f 5 f . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . f 4 4 f f 4 f . . f . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f 4 f f 5 5 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . f . . f 4 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . f d d f f f f . f . . . . . . .
        . . . . . . . . . . . . . . . . f f f d d d f d f d f . . . . . .
        . . . . . . . . . . . f f f f f d d d d d c d d f d f . . . . . .
        . . . . . . . . . f f d d d c c d d c c c c d c d d f f . . . . .
        . . . . . . . . f d d c c c c d d f d c c c c c c c d d f . . . .
        . . . . . . . . f d c c c c c d d d c c c c c d c c d d f . . f .
        . . . . . . . f d c c c c c c c d d c c c c d d d c c d f f f d f
        . . . . . . . f d c c c c c c c d d c c c d d c d c c c d d d f .
        . . . . . . . f c c c c c c c c c d d c c d c c d d c c c d d f .
        . . . . . . . f c c c c d c c c c f d c c d c c d c c c c d f . .
        . . . . . . f f d c c c f d c c d d d d c c c c c c c c c c f . .
        . . . . . . f f d c c c f f d d c d d d c c c c c c c c c d c f .
        . . . . . f f f d c c d f f f c c c d d d d c c c d 1 1 c c d f .
        . . . . f d f f d c c f . . f c c c d d d c c c c d 2 c c d 2 f .
        . f . f d f f f f f d f . f d c c c d f d c c c 1 c c d c c f . .
        . f f f f f f f f f f . . f d c c c c f d c c c c c 1 1 c c d f .
        . . f f f f f f f f . . . f d c c c f . f d d c d d d c 1 1 c d f
        . . . . f f f d f f . . . . f c c c f . . f f f f c d f c c d f .
        . . . . . . f d d d f . . . f c c c d f . . . . f d c d c d f . .
        . . . . . . f d c c c f . . . f c c d f . . . . . f d c d d f . .
        . . . . . . . f d f d f . . . f d c d f . . . . . f d c c c f . .
        . . . . . . . . f . f . . . . f d c c f f . . . . . f d d d f . .
        . . . . . . . . . . . . . . . . f c c c d f . . . . . f f f . . .
        . . . . . . . . . . . . . . . . f c c c c d f . . . . . . . . . .
        . . . . . . . . . . . . . . . . . f d d d f . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f f f . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . f f f . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . f b b f . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . f b b b f . f f . . f f . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . f f f f f b c b f f b f . f c f . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . f f f f b b b b b b c b f b b f f c f . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . f f b b f b b c c b b c c b b c b f b f . . . . . . . . .
        . . . . . . . . . . . . . . . f f f f b c c c b b b c c c c c c b c c b b b f f f . . . . . . .
        . . . . . . . . . . . . . f f b b c c c c c c c b b b b c c c c c c c c b b f b f . . . . . . .
        . . . . . . . . . . . . f b b c c c c c c c b b f f b b b c c c c c c c c c b c f f . . . . . .
        . . . . . . . . . . . . f b c c c c c c c c b b b b c c c c c c c c b c c c b c f f . . . . . .
        . . . . . . . . . . . f b c c c c c c c c c c b b b b c c c c c b b b b c c b c b b f . f f f .
        . . . . . . . . . . . f b c c c c c c c c c c c f b c c c c c c b b b f b c c c b b f f b b f .
        . . . . . . . . . . . f c c c c c c c c c c c b b c c c c c c b b c c b b c c c c c b b b f f .
        . . . . . . . . . . f b c c c c c c c c c c c b b b b c c c c b b c c b f c c c c c b f b b f .
        . . . . . . . . . . f b c c c c c b c c c c c c b f f b c c c b c 1 1 b b c c c c c b b b b f .
        . . . . . . . . . f f b c c c c c f b c c c c c c f b c c c c b b c c b c c c c c c c f f f . .
        . . . . . . . . . f f f c c c c c f f c c c c c f b c b b c c b b c c c c c c c c c c c f f . .
        . . . . . . . . f f f f b c c c c f f b c b b c b b b b b b c c c c c c c c c c c c c c b b f .
        . . . . . . . . f f f f c c c c c f f f f f b c c b b b b b c c c c c c c 1 1 c c c b b c b f .
        . . . . . . . f f f f f b c c c b f f f f f c c c c b b b b c c c c c c b c 1 1 c c b c c b f .
        . . . . . . f f f f f b b c c c b f f . . f c c c c b b b b b c c c c c b f c c 1 c b b b f . .
        . . . . . f b b f f f b b c c b f . . . f b c c c c b b b b b c c c c c c b 5 c c c b f 5 f . .
        . f . . f b b f f f f b f f b f . . . . f b c c c c b f f f b c c c c 1 1 c b b f b c b f . . .
        . f f f b b f f f f f b f f f . . . . . f c c c c c c c f b b c c c c c 1 1 1 1 c c c c b f . .
        . f f f f f f f f f f b f f . . . . . f b c c c c c c f f f b c c c c c c b c 1 1 1 c c c f . .
        . . . f f f f f f f f b f f . . . . . . f c c c c c b f . . f b b c c c f 2 b b 1 1 1 c c c f .
        . . . . f f f f f . f b f f . . . . . . f b c c c c b f . . . f f f b b f 1 b f b 1 1 c c c f .
        . . . . . . . . . . f b f f f . . . . . f b c c c c b f . . . . . . f f b c b b f c 1 c f f f .
        . . . . . . . . . . f c b b c f . . . . . f c c c c c f . . . . . . . . f b c 2 b c b f f f . .
        . . . . . . . . . . f 1 c c b c f . . . . f b c c c c f . . . . . . . . . f b b 2 c b f . . . .
        . . . . . . . . . . f c c c b c f . . . . . f b c c c f . . . . . . . . . f f b 1 b b c f . . .
        . . . . . . . . . . f b f f f b f . . . . . f f c c c b f . . . . . . . . f c c b c b c f . . .
        . . . . . . . . . . . f . . . f . . . . . . . f b c c b f . . . . . . . . . f b c b b c f . . .
        . . . . . . . . . . . . . . . . . . . . . . . . f c c c b f . . . . . . . . . f f f f f . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . f c c c c b f . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . f c 1 c c c c f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . f b c c b b c f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . f b b f f b f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . f f . . f . . . . . . . . . . . . . . . . .
    `,
    img`
        . . f f . f f . . . . . . . . . . . . . . . . . . . . . . . . f f f f .
        . f b b f b b f . . . . . . . . . . . . . . . . . . . . . f f b b b b f
        . . f a 2 b b b f f f f . . . . . . . . . . . . . . . . f b b 2 2 4 f .
        . . . f 2 2 2 b b b f b f f . . . . . . . . . . . f f f b 2 4 4 f f . .
        . . . f 2 2 2 2 2 b b b b 7 f . . . . . . . . . f 7 b b 2 4 4 4 f . . .
        . . . f 2 2 4 2 2 2 b b b f 7 f f . . . . . f f 7 f b b 4 4 4 4 f . . .
        . . . f b b b b b b b b f f f b 7 f . . . f b b f f f b b b b 4 f . . .
        . . f 2 2 2 2 2 2 b b b b f f b f . . . . . f f f b b 2 2 2 2 b b f . .
        . . . f 4 4 4 4 b b 2 2 b f f 7 f . . . . . . f b b b 2 4 4 4 f b f . .
        . . . . f 4 2 2 4 4 2 b b b b 6 f . . . . . f b b 2 4 2 b 4 f . f . . .
        . . . . f 2 2 4 4 4 2 b 2 b b 7 f . . . . f 7 b 2 b 2 4 4 2 f . . . . .
        . . . . f 2 4 4 4 2 b 2 2 2 2 b 6 f . . f b b b 2 4 b 4 4 4 f . . . . .
        . . . . . f f f 4 b 4 4 4 4 2 b b 6 f f f 7 7 7 b 2 2 f f f . . . . . .
        . . . . . . . f b 2 4 4 4 4 4 2 b b 7 b 7 6 a 7 7 b 2 f . . . . . . . .
        . . . . . . . f b 4 f f f f 4 4 2 b b 6 6 6 4 a 6 6 7 f . . . . . . . .
        . . . . . . . . f f . . . . f 7 b 7 6 6 a 5 4 f 7 a 1 f . . . . . . . .
        . . . . . f . . . . . . . f 7 6 6 7 6 a 5 5 f . f 7 6 6 f . . . . . . .
        . . . . f 7 f . . . . . f b 7 6 a a 6 5 4 2 f . f b 2 a f . . . . . . .
        . . . f 7 6 f . . . . f b 7 6 1 2 b 6 a f f b f . f f f . . . . . . . .
        . . . f 7 6 f . . . f b b b 7 5 f f b b b f f f . . . . . . . . . . . .
        . . f b 7 6 f . . . f b b f b b f f f b b f . . . . . . . . . . . . . .
        . . f b 7 f . . . . f 7 b b f f . . . f f . . . . . . . . . . . . . . .
        . . f 7 f . . . . f b a f b f . . . . . . . . . . . . . . . . . . . . .
        . . f 7 7 f . . . f 6 4 f f . . . . . . . . . . . . . . . . . . . . . .
        . . . f b f f f f 7 a 4 f . . . . . . . . . . . . . . . . . . . . . . .
        . . . f b b 7 7 7 6 5 f . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . f f b a a 4 f . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . f f f f . . . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . f f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . f . f f f .
        . f b b b f f f f f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . f f f b f b b b f
        . . f a b b b b b b b f f . . . . . . . . . . . . . . . . . . . . . . . . . . f b b b b b a a f .
        . . . f a a a a b b b b f f f f f . . . . . . . . . . . . . . . . . . . . . f f b b a a 4 4 f . .
        . . . . f a a a a a b b b b f b 7 f . . . . . . . . . . . . . . . . . f . f b b a 4 4 4 f f . . .
        . . . . . f a 4 a a a a b b b f b 7 f f . . . . . . . . . . . . . . f 7 f b b a 4 4 4 4 f . . . .
        . . . . . f a 4 4 4 a 4 a b b b b f b 7 f . f . . . . . . . . . . f 7 f b b a a 4 4 4 4 f . . . .
        . . . . . f a a a a a a a a b b b b f f 6 f b f . . . . . . f f f 7 f f b b a 4 4 4 4 4 f . . . .
        . . f f f b b b b b b b b b b b f f f f b b b f . . . . . f b b b f f f f b b b b b 4 4 f . . . .
        . f b b b b a a b b b b b b b f f f f f b b 6 f . . . . . . f f f f f b b b b a a b b b f . . . .
        . f b a 4 a 4 4 4 4 4 a b b b b b b f f f 7 f . . . . . . . . f f b b f b a 4 4 4 4 a b b f . . .
        . . f f f 4 4 4 4 4 a b b b a a b b f b b 6 f . . . . . . . . f f b b a b b a 4 4 4 f f f . . . .
        . . . . . f 4 4 4 a a a 4 4 a a b f b b 7 1 f . . . . . . . f b b f b a a a b a 4 f . . . . . . .
        . . . . . . f 4 b a 4 4 4 4 a b b b b b b 1 f . . . . . . f f b b b b b 4 4 4 a b f . . . . . . .
        . . . . . . f b 4 4 4 4 4 4 b b a a a b b 6 f . . . . . f b 7 b a a a b 4 4 4 4 a f . . . . . . .
        . . . . . . f b 4 f 4 4 4 b b a a a a a b 7 f f . . . . f b b b b 4 4 b b 4 f 4 4 f . . . . . . .
        . . . . . . . f f f 4 4 a b 4 4 4 4 4 a a b 7 6 f . . . f 7 b 7 b b 4 4 a f . f f . . . . . . . .
        . . . . . . . . . . f a b 4 4 4 4 4 4 4 a a b 7 6 f f f f 7 7 7 7 b b 4 a f . . . . . . . . . . .
        . . . . . . . . . . f b a 4 4 4 4 4 4 4 4 a b f b 7 7 b 7 6 a 7 6 6 b b a b f . . . . . . . . . .
        . . . . . . . . . . . f 4 4 f f f f f 4 4 a a b f 7 6 7 6 6 4 a a 6 6 7 f b f . . . . . . . . . .
        . . . . . . . . . . f b f f . . . . . f f f b b 7 7 6 6 6 5 4 f 7 6 a 1 7 f . . . . . . . . . . .
        . . . . . . . . . . . f . . . . . . . f 7 7 7 7 6 6 6 a 5 4 4 f f 7 6 a 1 f . . . . . . . . . . .
        . . . . . . f . . . . . . . . . . . f 7 6 6 6 7 6 6 a 6 5 4 1 f . f 7 7 6 6 f . . . . . . . . . .
        . . . . . f b f . . . . . . . . . f b 6 6 6 a a 6 6 5 4 4 a 6 f . f 7 a 7 6 5 f . . . . . . . . .
        . . . . . f 7 7 f . . . . . . . f f 7 6 6 1 a a 6 6 a 4 f b b f . . f b f f f . . . . . . . . . .
        . . . . f 7 7 1 f . . . . . . f b b 7 6 1 1 b f b 6 a f . f f f f . . f . . . . . . . . . . . . .
        . . . . f 7 7 6 f . . . . . f b 7 f b 7 1 a f f f b b b f . . f f . . . . . . . . . . . . . . . .
        . . . . f 7 6 6 f . . . . . f b 7 f f b b b f f f f f b b f . f b f . . . . . . . . . . . . . . .
        . . . f b 7 6 6 f . . . . f b b a b f f f f . . . . f b b f . . f . . . . . . . . . . . . . . . .
        . . . f b 7 b f . . . . f b b 7 a b b 7 f . . . . . . f f . . . . . . . . . . . . . . . . . . . .
        . . . f b 6 f . . . . . . f b 6 4 b b b f . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . f 7 7 f . . . . . f f 7 a f f f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . f 7 7 f . . . . f b 7 6 4 f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . f b 7 f . f f f b 6 a 4 f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . f b 7 f 7 7 7 6 6 4 f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . f a f b 7 6 6 6 6 4 4 f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . f f b b b b b a f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    `
    ]


    // creatures from the Undead Monsters, Golems and skeleton packs (art/undead_convert.py), drawn at 2x:
    // pale lich, banshee, twin ghoul, gargoyle, gravewalker, gravecaller, bone guard, colossus, crawler
    const UNDEAD: Image[] = [
        img`
            . . . . . . . . . . . . . . f . . . . . . .
            . . . . . . . . . . f . . f e f f f . . . .
            . . . . . . . . . f 4 f f f 2 5 5 e f f . .
            . . . . . . . . . f 2 e 1 f 4 e 4 e f c f .
            . . . . . . . . . f 4 5 5 5 5 5 4 f f 1 c f
            . . . . . . . . . . f f 5 5 5 5 f . f 1 1 f
            . . . . . . . . . . f 1 1 1 1 1 1 f c 1 c f
            . . . . . . . . . . f 1 f f 1 1 f . f c f .
            . . . . . . . . . . f 1 1 f 1 1 c f . f f .
            . . . . . . . . . . . f f 1 f f c f f f c f
            . . . . . . f f f f f f f f f f f f 1 f f .
            . . . . . f f a 5 e f f f f d f . f f . . .
            . . . . f d d e 4 a f f a a 4 f f f f f . .
            . . . f d a a d f a a a a d f f d 5 f a f .
            . . . f a a a d d d f d 4 d f d a 4 a a f .
            . . f d a a f d d a 5 4 5 a f d a a 5 f . .
            . f 4 5 5 5 f d d a 5 5 5 a f f f f f . . .
            . f a d d a f d a a 5 5 5 a f . . . . . . .
            . f f 1 1 f f d a a 5 5 5 a f . . . . . . .
            . f f 1 f f f f f a 5 5 5 a d f . . . . . .
            . f a f f f f a a a 5 5 5 a d f . . . . . .
            . . f d f f d a a a 5 e 5 a d f . . . . . .
            . . . f . f a a a a 5 e e 5 a f . . . . . .
            . . . . f d d a a 5 e d d 5 a f . . . . . .
            . . . . . f 4 d 5 e f f f e 4 d f . . . . .
            . . . . . . f f f f . . . f f f . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . .
            . . . . . . . . . f . . f . . . . . . . .
            . . . . . f f f f 9 f f f f . f . . . . .
            . . . f f 9 d f d 9 d 9 f 9 f d f . . . .
            . . f d f f d d d d d d d d f d f . . . .
            . . . f d d 9 d d d d d d d d f d f . . .
            . . f f f f d d d d d 9 d d d d d f . . .
            . f f 9 d d d d d 9 9 d d 9 9 d f . . . .
            . f d d f 9 d d 9 6 6 9 6 9 9 d d f . . .
            . . f f d d d 9 6 6 6 6 6 f 9 f 9 f . . .
            . f d d d 9 9 d f f f 6 f f 9 9 d f . . .
            . . f f 9 d f c c d 4 c c f 9 f f . . . .
            . f d d f f 9 f 9 c 6 6 6 6 9 9 d f . . .
            . . f 9 d 9 9 9 f c f f f d 9 f f . . . .
            . . . f f f 9 9 9 f 6 f 6 d f 9 f . f . .
            . . f f f f f f f c d c d f . f . f d f .
            . f 6 f d f f f c 6 6 c c f f . . f c f .
            . . f f 6 f c 1 1 6 6 c 6 f 1 f f 6 f d f
            . . . f c c c f c 1 1 1 1 f c c 6 f . f .
            . . . . f 6 c f f c 1 c f f f f f . . . .
            . . . . . f f f f 1 1 1 f f c f . . . . .
            . . . . . f 1 f c 1 1 1 f c 1 f . f f . .
            . . . f . . f c 1 1 1 1 c f c f f 1 1 f .
            . . f 1 f f 1 1 1 1 c 1 1 1 f f f f f . .
            . f f f f f 1 1 1 1 1 1 1 f 1 1 1 f . . .
            f c c f f 1 1 f f 1 1 1 f f f f f . . . .
            . f f 1 1 f f f 6 f 1 1 f f c f f f . . .
            . . . f f . f c f 1 f 1 f f f 1 1 c f . .
            . . . . . f 1 f f 1 f f 1 f f f f f . . .
            . . . . . f f f 1 f . . f 1 c f . . . . .
            . . . . . . . f 1 f . . . f f . . . . . .
            . . . . . . . . f . . . . . . . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . f f f . . . . . . . .
            . . . . . . . . f f f . . f f e e e f . . . . . . .
            . . . . . . f f c d d f f e e e 4 4 4 f . . . . . .
            . . . . . f c c c c c d e f a e e 4 e f . . . . . .
            . . . . . f c c c c c c f a a a e e e f . . . . . .
            . . . . . f c f c c c f f a f a a a a f . . . . . .
            . . . . f c c f c c c f f a a a a a f . . . . . . .
            . . . . f c f 5 5 c c d f a f f a a a f . . . . . .
            . . . . . f c c c c c c a a 5 4 a a d f . . . . . .
            . . . . . . f f c c d f f a a a a a a f . . . . . .
            . . . . . f c c c f f f a a f a a d f . . . . . . .
            . . . . f a c c c c c a a a a c c f . . . . . . . .
            . . . f a a c c c c c c a a a f 8 f f f . f . f f .
            . . . f a a a f c c c c a a a f f c c d f d f f e f
            . . f a a a f c f d c c a a f 8 f c c 5 5 f f 8 f .
            . . f a a d f f f c c c a a f 8 f f f f f 8 c f . .
            . . f a d f . f c c c c c a f 5 f . . . f c f . . .
            . f a a a f . . f c c c c c f 8 5 f f . f d f . . .
            . f f d d f . . f c c c c c f f f 5 e f f d f . . .
            . f c c 1 f . f c c c c c c f . . f 5 e f d f . . .
            . f a a f d f f c c c c c c c f . . f 5 f f . . . .
            . f a f f d f c c c c f f c c c f . . f . . . . . .
            . . f f f d f c c c c f c c c c f . . . . . . . . .
            . . . . f d f c c c c f f c c c d f . . . . . . . .
            . . . . f f f c c c d f f c c c e f . . . . . . . .
            . . . . . . f c c c f . . f c 5 e f . . . . . . . .
            . . . . . . f c c d f . . . f 5 5 f . . . . . . . .
            . . . . . . f c c c f . . . f 8 f . . . . . . . . .
            . . . . . . f c c c f . . . f 5 f . . . . . . . . .
            . . . . . . . f c f . . . . f 5 f . . . . . . . . .
            . . . . . . . f f d f . . f c c 1 f . . . . . . . .
            . . . . . . . f c c f . f f f 8 f e f . . . . . . .
            . . . . . . . . f f . . . . . f . f . . . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . f f . . . . . . .
            . . . . . . . . . . . . . f f f c c f . . . . . .
            . . . . . . . . . . . . f c c 1 1 1 c f . . . . .
            . . . . . . . . . . . f f c 1 1 1 1 1 c f . . f .
            . . . . . . . . . f f c 1 c c 1 1 1 1 c f f f c f
            . . . . . . . . f c f f c c f f c c f f f c c f .
            . . f f f f . f c c c c f c f 4 f c d f f c f . .
            . f c 1 c c f f 1 1 1 1 c f c 1 1 1 c c 1 c c f .
            f c 1 1 1 c c c 1 1 f 1 1 1 c f f f c c 1 c c c f
            . f c 1 1 c c 1 f f f f c c f c f c c 1 c c c 1 f
            . f c c c 1 c 1 1 c c c c c f f c f f c c c c c f
            . . f 1 c c c c c 1 1 1 c f f f f f c c c 1 1 c f
            . . . f f f f c c c f f c c 1 1 f f f c 1 1 1 c f
            . . . . . . . f f 1 c f f c 1 1 1 c f c c 1 f c f
            . . . . . . f c c 1 c f f c c 1 c 1 f f c 1 f f .
            . . . . . . f c 1 c c f . f f f c c f f c f . . .
            . . . . . . . f c c f . . . f c f f . . f . . . .
            . . . . . . . f c f . . . . f f . . . . . . . . .
            . . . . . . f c 1 f . . . f c 1 f f . . . . . . .
            . . . . . . . f f . . . . . f f . . . . . . . . .
        `,
        img`
            . . . . . . f f f . . . . . . .
            . . . . . f d d a f f . . . . .
            . . . . f c c c d 1 a f . . . .
            . . . f c c c c c c d f . . . .
            . . f 1 1 1 c f c c c f . . . .
            . . f c f 1 c f c c c f . . . .
            . . f c f c f 5 c c f f . . . .
            . . . f c f c c c c c f . . . .
            . . . . f c f f f f f . . . . .
            . . . . f a c c f f . . . . . .
            . . . f a a d c c d f . . . . .
            . . f c c c c c c c f . . . . .
            . . f c c f c c c c f . . . . .
            . . f c f f c c c f . . . . . .
            . . f c d f f c c c f . . . . .
            . f c c f . f f f f f . . . . .
            . f c d f f d e 4 9 4 f . . . .
            . f c d f f e e e e e e f . . .
            . f c d f f e 4 e f e 4 d f . .
            . f f f f e e 4 4 e e 4 d f . .
            . f f . f e 4 4 f f e 4 4 f . .
            . . f . f e 4 4 d f e 4 4 d f .
            . . . . f e 4 4 f . f e 4 f . .
            . . . . . f 4 4 f . f e 4 f . .
            . . . . . f f 4 f . f e f f . .
            . . . . . f 4 f . . f f 4 f . .
            . . . . . f c f . . f e f d f .
            . . . . . . f . . . . f . f . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . . . . . .
            . . . . . . . . f f f f f . . . . . . . . . . . .
            . . . . . . f f c c c c c f . . . . . . . f . . .
            . . . . . f c c c c c f f c f . . . . f f d f . .
            . . . . . f c c c c f 1 1 1 f . . . f e e e d f .
            . . . . f c c c c f 1 1 1 1 f . . f e 4 4 4 4 d f
            . . . . f c c c f 1 f f 1 f f . . f e c c c 4 4 f
            . . . f c c c c f 1 f f 1 f f . . f e c c c 4 4 f
            . . . f c c c c f f 1 1 1 1 f . . f f c c c e d f
            . . . . f f f c c f f f f f f . f e f e d e f f .
            . . . . . f c f c f f f f c f . f e f f f f . . .
            . . . . . f f f f c c c f f . . f e f . . . . . .
            . . . . . f f f f f f f f . . . f 4 f . . . . . .
            . . . . f f f f f f c f f . . . f f . . . . . . .
            . . . f 1 f f f f f c f f f . . f f . . . . . . .
            . . . f c f f f f f c f f c f f e f . . . . . . .
            . . . f c f . f f f f . f c f f e f . . . . . . .
            . . f f f . f f f f f f . f f f f f . . . . . . .
            . f c c f f c f f f f f f . f f 1 f . . . . . . .
            . f c f f c f f f f f f f . f f f . . . . . . . .
            . f 1 1 f c c f f 4 f c f . f f f . . . . . . . .
            . f 1 f f c c c f f f c f . f e f . . . . . . . .
            . . f f f c c c c c f c c f f e f . . . . . . . .
            . . . . f c c c c c c c c f f e f . . . . . . . .
            . . . f c c c c c c c c c f f f . . . . . . . . .
            . . . f c c c c c c c c c f f f . . . . . . . . .
            . . . f c c c c c c c c c f f f . . . . . . . . .
            . . . f c c c c c c c c c f e f . . . . . . . . .
            . . . f c c c c c c c c c f e f . . . . . . . . .
            . . . f c f c f c c c c f f e f . . . . . . . . .
            . . . f c c f 1 f c c c c f f f . . . . . . . . .
            . . . . f f . f . f f f f . . . . . . . . . . . .
        `,
        img`
            . . . . . . . . . . . . . f f . . . . . .
            . . . . . . . . . . . . f d d f . . . . .
            . . . . . . . . . . . f e e 4 d f . . . .
            . . . . . . . . . . f e e 4 4 e f . . . .
            . . . . . . . . . . f e d d 4 d d f . . .
            . . . . . . . . . f e e 4 e 4 d e f . . .
            . . . . . . . . . f e 4 d d 4 4 e d f . .
            . . . . . . . . . f d d f f d c f d f . .
            . . . . . . . . . f 4 4 f f 1 f f e f . .
            . . . . . . . . . . f f 1 1 1 1 c f . . .
            . . . . . . . . f f c f f f f f f . . . .
            . . . . . . . f f c f f f f f . f f . . .
            . . . . . . . f f c f f f c f f d e f . .
            . . . . . . f f f f c f c c f f e e 4 f .
            . . . . . f c f f f c e c f f e e e 4 e f
            . . . . f 1 f . f f c 5 5 f f e f e d 4 f
            . . . . f c f f c f c c c f f f f e d 4 f
            . f f . f c f f f c c c f . f f f d d e f
            f d d f 1 f . f f f f f f . f f f f d 4 f
            . f e f 1 f f f c f e f f . f c f f d 4 f
            . . f f 1 e d c c f c f f . f f f d d d f
            . . . . f f e 4 d c c c f f f e f e e d f
            . . . . . f c f e 4 d c f 1 f f e e d f .
            . . . . . . f f f f e 4 f c f . f f f . .
            . . . . . . f 1 1 c f c f f c f . . . . .
            . . . . . . . f 1 1 f f f 1 f . . . . . .
            . . . . . . . f f f f . f f . . . . . . .
            . . . . . . . f f . . . f f f . . . . . .
            . . . . . . . . . . . . . . . . . . . . .
        `,
        img`
            . . . . . . . . f . . . . . . . . . . . .
            . . . . . . . f 6 f . . . . . . . . . . .
            . . . . . . . f 6 6 f . . . . f f . . . .
            . . . . . . . f b 6 6 f . . f 7 6 f . . .
            . . . . . . f f f f 6 6 f f b 6 6 f . . .
            . . . . f f f f f f f f f f f 6 f . . . .
            . . . . . f f f f 9 d c c c c c f . . . .
            . . . . . f f f 9 9 6 d d d d c c f . . .
            . f f f f f 9 f 9 f 7 6 d d d d c f . . .
            f 6 6 6 f f 9 f 9 f 9 9 c c 9 d c f . . .
            . f 6 6 6 f 9 f f f f 9 d d c d c f . . .
            . f b 6 6 f 9 f f f f f f f c d c f . . .
            . . f f f f d f 9 f f 6 9 d c 9 d f . . .
            . . . f f f d f 9 f 9 f f d f 9 d c f f .
            . . f f 9 f f f f 9 9 9 d f f f d 6 6 6 f
            . . f f 9 9 f f f f f f f . f f 9 6 6 f .
            . . f 9 6 f f f . f f f . . f f f c f . .
            . f f 7 6 f f f . f f f f . f f d f c f .
            . f f b 6 6 f 9 f f f 9 9 f f f f d c f .
            . f f f f f f 9 f f f f 9 9 f f f 9 c f .
            . . . . . . . f . . . . f f . . . f f . .
        `,
        img`
            . . . . f f f f . . . . . . . . . . . . . . . . . . . . .
            . . . f d c e e f . . . . . . . . . . . . . . . . . . . .
            . . f d c c c c e f . . . . . . . . . . . . . . . . . . .
            . . f e c c e c e d f . . . . . . . . . . . . . . . . . .
            . . . f e f c e e f f f . . . . . . . . . . . . . . . . .
            . . . f c e c e f f 9 9 f . . . . . . . . . . . . . . . .
            . . . f c c e f f f 9 c 9 f . . . . . . . . . . . . . . .
            . . . . f e f f f d d e e f f . . . . . . . . . . . . . .
            . . . . f f f c e f f f e e d f . . . . . . . . . . . . .
            . . . f 9 f d e c e f . f f c d f . . . . . f . . . . . .
            . . f 9 f 9 e c e e f . f f c f . . . . . f 9 f . . . . .
            . f d e c f c d f f f f d f e f . f . . f 9 c f . f . . .
            . . f d f f 9 c d e e c 9 9 e d f 9 f . f 9 9 f f 9 f . .
            . . f f f f f f e f c 9 f f f c f c 9 f 9 c c c c f . . .
            . . f c d e f c e c d f f f e f e f 9 f c f 1 1 c f . . .
            . . f c e f . f 9 f f f f d d f d f f 9 8 8 c c c 9 f f .
            . . . f e d f f f f f f f f f f c f f 9 c c c c c 9 f 9 f
            . . . f e f f f c 9 9 f f . . f f f c f 9 9 c c 9 f f f .
            . f f f f f 9 f f f f f . . . f . . f f 9 f f 9 9 f . . .
            . f f f f f f . . . . . . . . . . . . . f f f f f f . . .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        `
    ]

    // ---- maps generated by art/gloom_maps.py (20 x 15 tiles each, run-length coded) ----
    const MAPS: Buffer[] = [
        hex`15031200020301000406060004060300020301000405030001070200040503000203040001020700010204000107020304000902050002030100010701020100010202000111030001020200010201070200020301000e020100030201030400010207000702010301000406090001020300020301000405030001070500010203000203030001020a0001020300020301000207010202070300030402000102030002030900030406001503`,
        hex`150304010203040103030301010301010203070102020501050202030301010303020401010301010502010304010103010208010103010207030302020102030401020202010203020101110102040102030101030201070102020101030602060102020201010202010103060203010203020105020101020303010203090101030202010102030601020307010102020104030d0104020103040102030501020302010402010312011503`,
        hex`1504030803090208030402080309010803040108030602080209010802040108040902080204010803050308020904080209020803040508020403080204040802090204020902080404020802040209040802040309010803040209040803090108040405080409030406080204010803090308050401080209030802040108030902040a080404010801110108030401080309020802040208020405080204020804090204030802040208030904083304`,
        hex`1512010a0111020a0212040b030a0212030a0112060a050b050a0107020a0112030a0207020a020b030a0306040a02120b0a0305020a020b0312010a030b020a0207060a030b0212020a030b040a0212050a020b0212030a010b030a0412020a030b020a02120107070a0212020a030b030a0212020a040b090a0207020a0112020a040b050a020b050a0312060a0207020a030b030a05120e0a0a12060a1012020a0912`,
        hex`0912020c0a120100010d0100010d0100010d0100040c0100010d0100010d03000212020002010300040c0500020102120100010d0201010d0200040c0300040102120500010e070c010e01000301021202010300030c0111060c0300021203010200010c0107050c0107020c03000112120c0102140c021202010300010e070c010e0100010d0100010d021203010300080c0300010102120100010d0100010d0200010d0100010d0100010d0400030102120500030104000401020002120100010d010c010d010003010100010d0100010d0100040101000412010c1012`,
        hex`1512030f0210030f010e030f0210040f0212010f0310080f0310030f0212030f010e030f0310030f010e040f0312060f0310070f0512020f010e060f010e050f0312010f0111100f0112040f0210020f010e0a0f0112030f0310060f010e060f0212120f0312030f010e030f0310020f010e030f0312070f0510060f0212010f03100a0f0310010f0212050f010e060f010e050f1512`,
        hex`0312010c1112040c010e060c010e060c0212010c0111020c030b020c010d020c030b030c0212030c040b020c010d020c040b020c0212010e060c010e0312010e060c0412020c0312040c0312020b010c0312030b040c020b050c030b010c0212030b020c010e020c020b010c010e050c010b0212060c0612020c020b020c0212010c020d030c0112040f0112020c030b010c0212030c020b010c0112040f0112060c0212040b0a0c010e020c010e0212010e040c040b060c020b010c02120c0c010d050c1512`,
        hex`1512030a0210030a0212030a0310020a0212010a0410030a0212020a04100107010a0212020a0310010a0107060a0310020a0312070a0212070a03120304040a0310050a030402120304020a0710030a03040212060a0210010e0210070a0212010a01110b0a01070310010a0112050a0210080a0210020a0212020a0310020a0107020a010e070a0212020a0210090a0210030a0312040a0410080a0512040a0310070a1712`,
    ]
    // warps: map, x, y, to map, to x, to y
    const WARP = hex`00130701010700130801010801000700120701000800120801130203010201130303010301130b02010b01130c02010c02000b01120b02000c01120c02130704010702130804010803000201120203000301120303090e040901030a0e040a0104000702120704000802120804090003090d040a00030a0d04130705010705000704110705000804110704030e06030106030004030d031309070109070009031209`
    // the shrine in each area (x, y): you wake on the tile below it
    const SHR = hex`08060306030a02010905020602020208`
    // objectives (map, x, y), and per objective the tile to head for from each area
    const GOAL = hex`000905041207060d0c07100a051007`
    const ROUTE = hex`09050007000b00020007000703000009130713021307090e1207000703000009130713021307090e030e00070d0c000913071302000b1309090000070300100a130713021307090e1307100703000009`
    const MNAME = ["ASHFALL", "WHISPERING WOODS", "SUNKEN MARSH", "BONE CRAG", "RUINED CHAPEL", "THE HOLLOW", "SUNKEN CRYPT", "CRYSTAL DEEPS"]

    const MW = 20
    const MH = 15
    // tile ids: solid ones, and the grass that hides the Hollowed
    const SOLID = hex`00000001010101010000000000010100000101`
    const WILD = hex`00010000000000000001000100000000010000`
    const T_SHRINE = 17

    // ---- game data generated by art/gloom_data.py ----
    const SP_NAME = [
        "CINDRAKE", "MIREFANG", "BRAMBLEHART", "GLOOMWISP", "ROTBAT", "BRIARBAT", "FROSTDRAKE", "WRAITHEEL",
        "ASHHOUND", "CINDERKNIGHT", "HOLLOW KNIGHT", "SORROWMOTH", "HOLLOW KING", "GRAVE GOBLIN", "BONEWALKER",
        "BOG SLIME", "BOG MOTHER", "BONE TYRANT", "PYREWISP", "MOSSHOUND", "VOIDMOTH", "CINDRAGON", "MIREJAW",
        "THORNSTAG", "WRAITHWISP", "HELLHOUND", "GOBLIN RAIDER", "BONE KNIGHT", "BOG OOZE", "GOBLIN KING",
        "DUNGEON LORD", "EMBERLING", "FLAREWING", "SOLPHOENIX", "TIDELING", "TIDEDRAKE", "LEVIATHAN", "SILVERPUP",
        "SILVERFANG", "MOONFANG", "GRAVEWALKER", "PLAGUE GHOUL", "BANSHEE", "WAILING QUEEN", "GARGOYLE", "STONEWING",
        "TWIN GHOUL", "BONE GUARD", "BONE WARDEN", "CRAWLER", "GRAVECALLER", "EMBER GOLEM", "PALE LICH", "COLOSSUS"]
    const N_SP = 54
    const N_TAME = 47
    const EL_NAME = [
        "EMBER", "MIRE", "WILD", "DUSK", "-"]
    // per species: element, hp, atk, def, spd, moves x3
    const SP = hex`00280d090b020003012c0b0b0a040005022e0a0c0906000703200c080d08090a03220b080e010e0a022a0d0a0c06010701320a0c06040b0c01240d090d05080100260e080c02010300340d0e050f020c03300f0e080d080c03240c090e09080a033c110f0a080d1b02220c080d01060e03280d0b09000819012e0a0a06040b1a013e0e0d07050b1a033e100c0b080f1900220d080e02090302280d090c060107032c0f0a0f0809170034100b0c031c0201380e0d0b051c04023a0d0f0a061c07032a0f090e08170a0032110a0d031c02022c0f0a0e061c180334100e09190d0c013c0c0d07050b1a0240100d0c1c18060346120e0b1b090d002a0d0a0c1002110034100b0e101118003e130d0f111218012e0c0c0a011304013a0e0e0b041305014611100c04051402280d090e00151d02320f0b1015161d023c120c12161715032c0d0a08000a010338100c091c0a0903240e080f09080e032e110a1017090a022e0d0e0a0f010c023a0f110b0f1c0c03360f0b081c010a032c0c0f080d0c1903380f12090d190c031e0c080f01190e0332110b0c1b090a003c0e11060f030c0348120f0b1b090a01501013070f050c`
    // per species: base sprite, two colour swaps, scale code, boss
    const SRC = hex`0000000000000001000000000000020000000000000300000000000004000000000000040b090d080100000406030700000500000000000006000000000000070d030a0400000700000000000008000000000000090000000000010a0000000002000b0000000002000c0000000002000d0000000002010e000000000201030a040b030000060c0804060000080c0b0d0f010000040205040100010607070b0100020e0308090100030a0b05020100060e03040201000f000000000200100000000002001100000000020012000000000301130000000003011400000000000015000000000000150205040101001800000000000019000000000000190406050101001600000000000017000000000000170c010b0a01001e0000000002001e0c08040304001b0000000002001b060a090b04001d0000000002001d010c0c0d04001c000000000200200000000002002004020c010400220000000002001f000000000200210605070402001a00000000020121000000000401`
    // per species: evolves into (255 = none), at level
    const EVO = hex`150e160e170e180d050cff00ff00ff00190eff00ff00140fff001a0c1b0e1c0cff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00200a2112ff00230a2412ff00260a2712ff00290eff002b0fff002d0eff00ff00300eff00ff00ff00ff00ff00ff00`
    const MV_NAME = [
        "SCRATCH", "BITE", "EMBER BITE", "FLAME COIL", "TIDE FANG", "DROWN", "THORN WHIP", "ROOT DRAIN", "SHADE",
        "HEX", "SOUL SIP", "MUD SLAM", "HARDEN", "CLEAVE", "SCREECH", "CRUSH", "PECK", "FLAME WING", "SOLAR FLARE",
        "BUBBLE", "TIDAL CRASH", "SILVER BITE", "MOON FANG", "LUNAR HOWL", "WAR CRY", "BONE RATTLE", "SLIME SURGE",
        "DARK BOLT", "REND", "LICK WOUNDS"]
    // per move: element, power, effect, accuracy
    const MV = hex`04230064042d005f0032045f004604550132005f014605550232055f022d01640337005f03140264032d0164013c085a040003640446005a040002640441005a042807640041045f005f045001280864015f0550022d07640241055f035a025504000964033c055a0137065f0350005a0450085504000664`
    // per area: six wild species, lowest level
    const WILDS = hex`0000000000000103040d0001020306070f0301050608090e12000d060b0e1a131c18090a141b1916170d282a2f312e320a2c33061207080a`
    const STARTERS = [31, 34, 37]

    const NAMES = ["WREN", "ELDER ODO", "VESPER", "MORWEN", "GRISK", "HOLLOW KING"]
    const COL = [15, 10, 1, 15]
    // npcs: map, x, y, sprite, script. Sprites 0-4 are people; 5+ are bosses (BOSS_SP)
    const NPC = [0, 9, 5, 0, 0, 2, 5, 4, 2, 1, 3, 14, 5, 3, 2, 4, 10, 5, 4, 3, 4, 18, 7, 1, 4, 5, 16, 7, 5, 5,
        2, 15, 9, 6, 6, 3, 9, 12, 7, 7, 0, 11, 6, 4, 8, 1, 16, 6, 8, 9, 5, 4, 12, 9, 10, 6, 13, 12, 10, 11, 7, 16, 10, 11, 12]
    const N_NPC = 13
    // hollow king, bog mother, bone tyrant, goblin king, dungeon lord, pale lich, colossus
    const BOSS_SP = hex`0c10111d1e3435`
    // the bag: tonic, ether, lantern, great lantern, revive, smoke
    const IT_NAME = ["TONIC", "ETHER", "LANTERN", "GREAT LANTERN", "REVIVE", "SMOKE"]
    const IT_INFO = ["WREN + BEAST +30 HP", "WREN +12 MP", "BIND A BROKEN BEAST", "BIND, BETTER ODDS", "WAKE A FALLEN BEAST", "ESCAPE A WILD FIGHT"]
    const PRICE = hex`0f14193c280f`
    const SHOP_A = hex`00010205`               // Tallow's stall in Ashfall
    const SHOP_B = hex`000102030405`           // the chapel peddler
    // flags
    const F_START = 1
    const F_SEAL1 = 2               // the crypt seal
    const F_SEAL2 = 1024            // the deeps seal
    const F_MORWEN = 4
    const F_GRISK = 8
    const F_CHARM = 16
    const F_SIGIL = 32
    const F_VESPER = 64
    const F_SPARED = 128
    const F_KING = 256
    const F_TAMEDKING = 512
    const F_TOOKLAMP = 2048
    const F_BOGM = 4096
    const F_TYRANT = 8192
    const F_GKING = 16384
    const F_DLORD = 32768
    const SAVE_VER = 77

    // ---- state ----
    let map = 0
    let px = 5
    let py = 5
    let face = 0                    // 0 down, 1 up, 2 left, 3 right
    let mvT = 1
    let fx = 5
    let fy = 5
    let steps = 0
    let flags = 0
    let gold = 0
    let bag: number[] = [0, 0, 0, 0, 0, 0]
    let wHp = 0                     // Wren fights beside the lead beast
    let wMp = 0
    let dexA = 0                    // bit per species ever bound (0-29, 30+)
    let dexB = 0
    let homeMap = 0                 // where you wake after a defeat
    let mode = 0                    // 0 walk, 1 battle, 2 party, 3 choice, 6 shop
    let banner = 0
    let pSp: number[] = []
    let pLv: number[] = []
    let pHp: number[] = []
    let pXp: number[] = []
    let heroL4: Image = null
    let heroL5: Image = null
    let vig: Image = null
    let last = 0
    let animT = 0
    let partySel = 0
    // choice box
    let chQ = ""
    let chO: string[] = []
    let chSel = 0
    let chId = 0
    // shop
    let shop: Buffer = null
    let shopSel = 0
    let shopName = ""

    let cur: Buffer = null
    let BASE: Image[] = []
    let SPRC: Image[] = []
    const SCL = [1, 1.25, 2, 1.5, 2.5]
    function boss(sp: number): boolean { return SRC[sp * 7 + 6] == 1 }
    function scl(sp: number): number { return SCL[SRC[sp * 7 + 5]] }
    // a species' picture: its base sprite with up to two colour swaps, built on first use
    function spr(sp: number): Image {
        if (!SPRC[sp]) {
            const o = sp * 7
            let m = BASE[SRC[o]]
            if (SRC[o + 1]) { m = m.clone(); m.replace(SRC[o + 1], SRC[o + 2]); if (SRC[o + 3]) m.replace(SRC[o + 3], SRC[o + 4]) }
            SPRC[sp] = m
        }
        return SPRC[sp]
    }
    // draw a picture standing on (cx, bottom) at scale s
    function drawBeast(t: Image, im: Image, cx: number, by: number, s: number) {
        const w = Math.round(im.width * s)
        const h = Math.round(im.height * s)
        t.blit(cx - (w >> 1), by - h, w, h, im, 0, 0, im.width, im.height, true, false)
    }
    function tile(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 18
        return cur[y * MW + x]
    }
    function has(f: number): boolean { return (flags & f) != 0 }
    function maxHp(sp: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1] * (lv + 8), 16) + lv }
    function stat(sp: number, k: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1 + k] * (lv + 8), 16) }
    function need(lv: number): number { return lv * 10 }
    function say(lines: string[], done: () => void) { OS.story(lines, NAMES, PORT, COL, done, null) }
    function wLv(): number { let m = 1; for (const l of pLv) m = Math.max(m, l); return m }
    function wMax(): number { return 30 + wLv() * 5 }
    function mMax(): number { return 10 + wLv() * 2 }
    function nMoves(lv: number): number { return lv >= 7 ? 3 : 2 }

    function bound(sp: number): boolean { return sp < 30 ? (dexA & (1 << sp)) != 0 : (dexB & (1 << (sp - 30))) != 0 }
    function addBeast(sp: number, lv: number, hp: number) {
        pSp.push(sp); pLv.push(lv); pHp.push(hp); pXp.push(0)
        if (!boss(sp)) { if (sp < 30) dexA |= 1 << sp; else dexB |= 1 << (sp - 30) }
    }
    function healAll() { for (let i = 0; i < pSp.length; i++) pHp[i] = maxHp(pSp[i], pLv[i]); wHp = wMax(); wMp = mMax() }
    function countDex(): number { let n = 0; for (let i = 0; i < N_SP; i++) if (bound(i)) n++; return n }
    // evolve beast i if it is due: returns the line to announce it ("" if nothing happens)
    function evolve(i: number): string {
        const sp = pSp[i]
        const into = EVO[sp * 2]
        if (into == 255 || pLv[i] < EVO[sp * 2 + 1]) return ""
        const old = maxHp(sp, pLv[i])
        pSp[i] = into
        pHp[i] = Math.max(1, pHp[i] + maxHp(into, pLv[i]) - old)
        if (into < 30) dexA |= 1 << into; else dexB |= 1 << (into - 30)
        return SP_NAME[sp] + " EVOLVED INTO " + SP_NAME[into] + "!"
    }
    function evolveAll(): string[] {
        const out: string[] = []
        for (let i = 0; i < pSp.length; i++) { const e = evolve(i); if (e) out.push("0:" + e) }
        return out
    }

    const SEALS = "2:TWO SEALS HOLD HIS GATE: A LICH IN THE CRYPT BELOW US, A COLOSSUS IN THE DEEPS EAST OF THE CRAG."
    const GOAL_TXT = ["TALK TO ELDER ODO", "REACH THE RUINED CHAPEL", "BREAK THE CRYPT SEAL", "BREAK THE DEEPS SEAL", "FACE THE HOLLOW KING", "THE VALE IS FREE"]
    // the current objective: an index into GOAL / GOAL_TXT (5 = none left)
    function goal(): number {
        if (!has(F_START)) return 0
        if (!has(F_VESPER)) return 1
        if (!has(F_SEAL1)) return 2
        if (!has(F_SEAL2)) return 3
        return has(F_KING) ? 5 : 4
    }

    // ================= choices =================
    function choose(q: string, opts: string[], id: number) {
        chQ = q; chO = opts; chSel = 0; chId = id; mode = 3
    }
    function chosen(id: number, k: number) {
        mode = 0
        if (id == 0) {                                   // first beast
            addBeast(STARTERS[k], 5, maxHp(STARTERS[k], 5))
            flags |= F_START
            bag = [3, 2, 5, 0, 0, 1]
            gold = 40
            healAll()
            say(["1:" + SP_NAME[STARTERS[k]] + " IT IS. TAKE HER BLADE AND SCEPTER TOO, AND FIGHT BESIDE IT.",
                "1:THE HOLLOWED WEAR A SHADOW THAT TURNS STEEL. BURN IT OFF WITH LIGHT, WEAKEN THE BEAST, THEN RAISE A LANTERN.",
                "1:STRIKES BUILD FOCUS FOR YOUR SKILLS. WHEN ONE GATHERS DARKNESS, GUARD OR SEAL IT.",
                "1:TALLOW SELLS TONICS AND LANTERNS BY THE WELL. THE HOLLOW LIES PAST THE RUINED CHAPEL. GO EAST."], null)
        } else if (id == 1) {                            // Morwen
            flags |= F_MORWEN
            if (k == 0) { flags |= F_CHARM; bag[2] += 3; say(["3:YOUR LANTERNS WILL BURN BRIGHTER. THE DARK LETS GO MORE EASILY NOW."], null) }
            else { pLv[0] += 2; healAll(); say(["3:" + SP_NAME[pSp[0]] + " DRANK THE MOONWATER. IT IS STRONGER NOW."].concat(evolveAll()), null) }
        } else if (id == 2) {                            // Grisk
            flags |= F_GRISK
            if (k == 0) { flags |= F_SIGIL; say(["4:THE EMBER SIGIL. ALL YOUR BEASTS WILL BITE HARDER."], null) }
            else { bag[0] += 4; bag[1] += 3; say(["4:FOUR TONICS, THREE ETHERS. DON'T WASTE THEM ON SCRATCHES."], null) }
        } else if (id == 3) {                            // Vesper's fate
            if (k == 0) {
                flags |= F_SPARED; bag[2] += 4
                say(["2:YOU LET ME GO? TAKE MY LANTERNS. WHEN YOU FACE HIM, I'LL BE THERE.", SEALS], null)
            } else {
                flags |= F_TOOKLAMP; for (let i = 0; i < pLv.length; i++) pLv[i]++
                healAll()
                say(["0:THEIR STRENGTH IS MINE NOW. GO HOME, VESPER.", SEALS].concat(evolveAll()), null)
            }
        } else if (id == 4) {                            // the Hollow King
            flags |= F_KING
            const spared = has(F_SPARED)
            if (k == 0) {
                flags |= F_TAMEDKING
                if (pSp.length >= 6) { pSp.pop(); pLv.pop(); pHp.pop(); pXp.pop() }
                addBeast(12, 16, maxHp(12, 16))
                ending("THE LANTERN KING", spared ?
                    ["5:THE LIGHT... I REMEMBER. I WAS A GUARDIAN ONCE.",
                        "2:HE'S FREE, WREN. EVERY HOLLOWED BEAST IN THE VALE IS FREE."] :
                    ["5:THE LIGHT... I REMEMBER.",
                        "0:THE DARK ANSWERS TO MY LANTERN NOW.", "5:THEN YOU ARE THE NEW KING, WARDEN."])
            } else {
                ending("ASHES", spared ?
                    ["2:IT'S OVER, WREN. THE HOLLOW IS FALLING. RUN!"] :
                    ["0:THE HOLLOW FALLS. NO ONE WILL RULE IT AGAIN. NOT EVEN ME."])
            }
        }
    }

    function ending(title: string, lines: string[]) {
        say(lines, function () {
            OS.submitScore(12, countDex() * 100 + wLv())
            music.powerUp.play()
            OS.toast("THE END: " + title)
            healAll()
            enterMap(0, 8, 7)
        })
    }

    // ================= scripts =================
    function npcVisible(i: number): boolean {
        const s = NPC[i * 5 + 4]
        if (s == 4) return !has(F_VESPER)
        if (s == 5) return !has(F_KING)
        if (s == 6) return !has(F_BOGM)
        if (s == 7) return !has(F_TYRANT)
        if (s == 9) return !has(F_GKING)
        if (s == 10) return !has(F_DLORD)
        if (s == 11) return !has(F_SEAL1)
        if (s == 12) return !has(F_SEAL2)
        return true
    }
    function npcAt(x: number, y: number): number {
        for (let i = 0; i < N_NPC; i++)
            if (NPC[i * 5] == map && NPC[i * 5 + 1] == x && NPC[i * 5 + 2] == y && npcVisible(i)) return i
        return -1
    }
    function openShop(list: Buffer, name: string) { shop = list; shopSel = 0; shopName = name; mode = 6 }
    function script(s: number) {
        if (s == 0) {
            if (!has(F_START)) {
                say(["1:WREN, CHOOSE ONE. EACH HAS SLEPT IN MY CELLAR SINCE THE SHADOW CAME."],
                    function () { choose("CHOOSE YOUR BEAST", ["EMBERLING", "TIDELING", "SILVERPUP"], 0) })
                return
            }
            const g = goal()
            say([g == 1 ? "1:THE WOODS FORK: MORWEN IN THE MARSH, GRISK ON THE CRAG. BOTH ROADS REACH THE CHAPEL." :
                (g < 4 ? "1:TWO SEALS HOLD HIS GATE: IN THE CRYPT UNDER THE CHAPEL, AND THE DEEPS EAST OF THE CRAG." :
                    "1:THE GATE IS OPEN. END THIS, WREN."),
                "1:THE GOLD MARK BY YOUR FEET POINTS THE WAY."], null)
        } else if (s == 1) {
            if (has(F_MORWEN)) { healAll(); say(["3:REST, CHILD. YOUR BEASTS ARE MENDED."], null); return }
            say(["3:A WARDEN'S CHILD. I CAN BLESS YOUR LANTERNS, OR YOUR BEAST. CHOOSE."],
                function () { choose("MORWEN'S BLESSING", ["BLESS MY LANTERNS", "BLESS MY BEAST"], 1) })
        } else if (s == 2) {
            if (has(F_GRISK)) { healAll(); say(["4:SIT BY THE FIRE. YOUR BEASTS ARE RESTED."], null); return }
            say(["4:HAH. ANOTHER FOOL WITH A LANTERN. I WAS A WARDEN ONCE. PICK A GIFT."],
                function () { choose("GRISK'S GIFT", ["THE EMBER SIGIL", "TONICS AND ETHERS"], 2) })
        } else if (s == 3) openShop(SHOP_B, "PEDDLER'S CART")
        else if (s == 8) openShop(SHOP_A, "TALLOW'S STALL")
        else if (s == 4) {
            say(["2:I'M VESPER. MY BEASTS KEEP THE KING'S DARK. IT MAKES THEM STRONGER.",
                "0:IT'S EATING THEM ALIVE.",
                "2:THEN TAKE THE GATE FROM ME."],
                function () { battle([4, 10, 26], [9, 10, 11], 1) })
        } else if (s == 5) {
            const lines = ["5:A LITTLE LIGHT, COME TO DIE IN MY DARK. EVERY BEAST YOU BOUND WAS MINE FIRST."]
            if (has(F_SPARED)) lines.push("2:NOT THIS TIME! WREN, I'LL HOLD HIS SHADOWS BACK. GO!")
            if (has(F_DLORD)) lines.push("0:WITHOUT HIS JAILER, HIS DARK IS THINNER.")
            say(lines, function () { battle([12], [(has(F_SPARED) ? 14 : 16) - (has(F_DLORD) ? 1 : 0)], 2) })
        } else if (s == 6) say(["0:THE BOG HEAVES. A HILL OF SLIME RISES: THE BOG MOTHER."], function () { battle([16], [9], 3) })
        else if (s == 7) say(["0:BONES RATTLE. A CROWNED SKELETON CLAWS OUT: THE BONE TYRANT."], function () { battle([17], [10], 3) })
        else if (s == 9) say(["0:THE GOBLINS HAVE CROWNED A KING IN THE DARK. HE BARS THE OLD TRAIL."], function () { battle([29], [8], 3) })
        else if (s == 10) say(["0:A LORD OF CHAINS GUARDS THE HOLLOW'S VAULT. THE KING'S JAILER."], function () { battle([30], [13], 3) })
        else if (s == 11) say(["0:A PALE LICH SITS ON THE FIRST SEAL. ITS BOOK WHISPERS MY MOTHER'S NAME.",
            "5:SHE SEALED ME ONCE. MY SERVANT WILL NOT LET YOU UNDO IT."], function () { battle([52], [13], 3) })
        else say(["0:THE CRYSTALS RISE: A COLOSSUS, THE SECOND SEAL GLOWING IN ITS CHEST."], function () { battle([53], [13], 3) })
    }

    // ================= overworld =================
    function enterMap(m: number, x: number, y: number) {
        // maps are run-length coded: (count, tile) pairs
        cur = Buffer.create(MW * MH)
        const r = MAPS[m]
        let o = 0
        for (let i = 0; i < r.length; i += 2) { cur.fill(r[i + 1], o, r[i]); o += r[i] }
        map = m; px = x; py = y; fx = x; fy = y; mvT = 1; banner = 2.2; steps = 0
    }
    function walkable(x: number, y: number): boolean {
        if (SOLID[tile(x, y)]) return false
        return npcAt(x, y) < 0
    }
    function arrive() {
        for (let i = 0; i < WARP.length; i += 6)
            if (WARP[i] == map && WARP[i + 1] == px && WARP[i + 2] == py) {
                if (WARP[i + 3] == 5 && !(has(F_SEAL1) && has(F_SEAL2))) {      // the King's gate stays shut
                    px = fx = px - 1
                    say([has(F_VESPER) ? "0:THE GATE WON'T MOVE. BOTH SEALS MUST BREAK FIRST." :
                        "0:A SEALED GATE. SOMEONE HERE MUST KNOW MORE."], null)
                    return
                }
                enterMap(WARP[i + 3], WARP[i + 4], WARP[i + 5]); return
            }
        steps++
        if (WILD[tile(px, py)] && steps > 3 && Math.random() < 0.13) {
            steps = 0
            const w = map * 7
            battle([WILDS[w + randint(0, 5)]], [WILDS[w + 6] + randint(0, 3)], 0)
        }
    }
    // shrines heal, save, and mark where you wake
    function shrine() {
        healAll(); homeMap = map
        music.baDing.play()
        say(["0:THE SHRINE MENDS US ALL. I'LL WAKE HERE IF I FALL."], function () { OS.save(true) })
    }
    function interact() {
        const dx = face == 2 ? -1 : (face == 3 ? 1 : 0)
        const dy = face == 0 ? 1 : (face == 1 ? -1 : 0)
        const n = npcAt(px + dx, py + dy)
        if (n >= 0) { script(NPC[n * 5 + 4]); return }
        if (tile(px + dx, py + dy) == T_SHRINE) shrine()
    }
    function updateWalk(dt: number) {
        if (mvT < 1) {
            mvT = Math.min(1, mvT + dt * 6)
            if (mvT >= 1) { fx = px; fy = py; arrive() }
            return
        }
        let dx = 0
        let dy = 0
        if (controller.left.isPressed()) { dx = -1; face = 2 }
        else if (controller.right.isPressed()) { dx = 1; face = 3 }
        else if (controller.up.isPressed()) { dy = -1; face = 1 }
        else if (controller.down.isPressed()) { dy = 1; face = 0 }
        if ((dx || dy) && walkable(px + dx, py + dy)) { fx = px; fy = py; px += dx; py += dy; mvT = 0 }
    }

    // ================= battle =================
    let eTeam: number[] = []
    let eLvs: number[] = []
    let eI = 0
    let eSp = 0
    let eLv = 0
    let eHp = 0
    let eMax = 0
    let eAtkM = 1
    let eDefM = 1
    let pAtkM = 1
    let pDefM = 1
    let ctx = 0                     // 0 wild, 1 Vesper, 2 the King, 3 a boss on the road
    let result = 0                  // 1 won, 2 lost, 3 fled, 4 tamed
    let phase = 0                   // 0 messages, 1 Wren's menu, 2 the beast's moves, 3 swap, 4 skill/magic/item list
    let forced = false
    let sel = 0
    let top = 0                     // first row shown in a scrolling list
    let cat = 0                     // list in phase 4: 1 skill, 2 magic, 3 item
    let wCode = 0                   // Wren's action: cat * 8 + entry (0 = fight)
    let eSh = 0                     // shadow layers: halve physical hits, block taming
    let eCharge = false             // gathering darkness: a burst next turn
    let eAct = 0                    // the foe's planned move: 0-2 a move slot, 3 gather darkness, 4 burst
    let eOnW = false                // ... and whether it aims at Wren
    let eSt = 0                     // status: 0 none, 1 burning, 2 bound
    let eStT = 0
    let pSt = 0
    let pStT = 0
    let guard = false
    let rally = 0
    let focus = 0
    let rounds = 0
    let pDown = false
    let eGone = false
    let ePure = false
    let eImg: Image = null
    let eGlow: Image = null
    let pImg: Image = null
    let bg: Image = null
    // message queue: text, the health each bar shows meanwhile, and what to animate
    const qT: string[] = []
    const qN: number[] = []         // eHp, beast hp, wHp, action, element per message
    let typeN = 0
    let curMsg = ""
    let dE = 0
    let dP = 0
    let dW = 0
    let dEH = 0
    let dPH = 0
    // animation: who lunges (0 Wren, 1 beast, 2 foe), the effect and where
    let lunA = -1
    let lunT = 0
    let fxK = -1
    let fxT = 0
    let fxX = 0                     // where an effect lands: -1 foe, -2 beast, -3 Wren, -4 the party
    let EX = 122                    // where the foe and the lead beast stand (set each frame from their widths)
    let BX = 76
    let fxY = 0
    let shakeE = 0
    let shakeP = 0
    let shakeW = 0
    let pose = 0
    let poseT = 0
    let evoT = 0
    let shown = 0                   // the species on screen (it changes only when the evolution is shown)

    function push(s: string, a: number, el: number) { qT.push(s); qN.push(eHp); qN.push(pHp[0]); qN.push(wHp); qN.push(a); qN.push(el) }
    function say1(s: string) { push(s, 0, 0) }
    function eName(): string { return (ctx == 1 ? "FOE " : (ePure ? "" : "HOLLOWED ")) + SP_NAME[eSp] }
    function lead(): string { return SP_NAME[pSp[0]] }

    function setEnemy() {
        eSp = eTeam[eI]; eLv = eLvs[eI]
        eMax = maxHp(eSp, eLv) * (boss(eSp) ? 2 : 1); eHp = eMax; dEH = eMax
        eAtkM = 1; eDefM = 1; eGone = false; ePure = false; eCharge = false; eSt = 0
        eSh = boss(eSp) ? 2 : 1
        eImg = spr(eSp).clone()
        eImg.flipX()
        eImg.replace(5, 2)                                // hollowed: the eyes burn red
        eGlow = eImg.clone()
        for (let c = 1; c < 16; c++) eGlow.replace(c, 10)
    }
    function setLead() { shown = pSp[0]; pImg = spr(shown); pAtkM = 1; pDefM = 1; dPH = pHp[0]; rally = 0; pSt = 0; pDown = pHp[0] <= 0 }

    function battle(sps: number[], lvs: number[], c: number) {
        eTeam = sps; eLvs = lvs; eI = 0; ctx = c; result = 0; rounds = 0; focus = 0; guard = false
        // the first beast still standing leads
        for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) { swapTo(i); break }
        setEnemy(); setLead(); planFoe()
        buildBg()
        say1(c == 1 ? "VESPER SENDS OUT " + SP_NAME[eSp] + "!" : (c >= 2 ? "THE " + SP_NAME[eSp] + " ATTACKS!" : "A " + eName() + " LUNGES FROM THE DARK!"))
        mode = 1; phase = 0; nextMsg()
        music.zapped.play()
    }
    function swapTo(i: number) {
        if (i == 0) return
        const a = [pSp, pLv, pHp, pXp]
        for (const arr of a) { const v = arr[i]; arr[i] = arr[0]; arr[0] = v }
    }

    function eff(mel: number, target: number): number {
        const tel = SP[target * 8]
        if (mel == 3 && tel == 3) return 1.5
        if (mel > 2 || tel > 2) return 1
        if ((mel + 2) % 3 == tel) return 1.5            // ember>wild, wild>mire, mire>ember
        if ((tel + 2) % 3 == mel) return 0.67
        return 1
    }
    // damage from Wren: halved by the foe's shadow unless it pierces
    function hitFoe(base: number, pierce: boolean): number {
        const d = Math.max(1, Math.floor(base * (has(F_SIGIL) ? 1.2 : 1) / (eSh > 0 && !pierce ? 2 : 1) * (0.85 + Math.random() * 0.3) / eDefM))
        eHp = Math.max(0, eHp - d)
        return d
    }
    // a beast's move. mine: our lead attacks the foe; otherwise the foe attacks our lead, or Wren (onW)
    function attack(mine: boolean, mv: number, onW: boolean) {
        const asp = mine ? pSp[0] : eSp
        const alv = mine ? pLv[0] : eLv
        const o = mv * 4
        const el = MV[o]
        const pw = MV[o + 1]
        const fk = MV[o + 2]
        let m = (mine ? lead() : eName()) + " USES " + MV_NAME[mv] + (onW ? " ON WREN!" : "!")
        let anim = mine ? 1 : (onW ? 10 : 2)
        if (Math.random() * 100 >= MV[o + 3]) { push(m + " IT MISSES!", anim, el); return }
        if (pw) {
            const e = onW ? 1 : eff(el, mine ? eSp : pSp[0])
            const def = onW ? 5 + wLv() : stat(mine ? eSp : pSp[0], 2, mine ? eLv : pLv[0]) * (mine ? eDefM : pDefM)
            const crit = Math.random() < 0.06
            const d = Math.max(1, Math.floor(pw * stat(asp, 1, alv) * (mine ? pAtkM * (has(F_SIGIL) ? 1.2 : 1) * (rally > 0 ? 1.5 : 1) / (eSh > 0 ? 2 : 1) : eAtkM * (guard ? 0.5 : 1))
                / def * (alv + 10) / 120 * e * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15)))
            if (mine) eHp = Math.max(0, eHp - d)
            else if (onW) wHp = Math.max(0, wHp - d)
            else pHp[0] = Math.max(0, pHp[0] - d)
            if (crit) m += " A CRITICAL HIT!"
            if (e != 1) m += e > 1 ? " IT'S DEVASTATING!" : " IT BARELY HURTS."
            else if (mine && eSh > 0) m += " THE SHADOW DULLS IT."
            if (fk == 1) {
                const h = Math.max(1, d >> 1)
                if (mine) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + h); else eHp = Math.min(eMax, eHp + h)
                m += " IT DRINKS " + h + " LIFE."
            }
        }
        if (fk == 2) { if (mine) eAtkM = Math.max(0.5, eAtkM * 0.75); else pAtkM = Math.max(0.5, pAtkM * 0.75); m += " ITS FOE WEAKENS." }
        else if (fk == 3) { if (mine) pDefM = Math.min(2, pDefM * 1.3); else eDefM = Math.min(2, eDefM * 1.3); m += " ITS HIDE HARDENS." }
        else if (fk == 8) { if (mine) eDefM = Math.max(0.6, eDefM * 0.8); else pDefM = Math.max(0.6, pDefM * 0.8); m += " ITS FOE'S GUARD CRACKS." }
        else if (fk == 9) { if (mine) pAtkM = Math.min(2, pAtkM * 1.3); else eAtkM = Math.min(2, eAtkM * 1.3); m += " ITS FURY RISES." }
        else if (fk == 6) {
            if (mine) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + (maxHp(pSp[0], pLv[0]) * 3 >> 3))
            else eHp = Math.min(eMax, eHp + (eMax >> 2))
            m += " ITS WOUNDS CLOSE."
            anim = 14
        } else if ((fk == 4 || fk == 5) && Math.random() < 0.3 && !onW) {
            if (mine && eSt == 0) { eSt = fk - 3; eStT = 3; m += fk == 4 ? " IT CATCHES FIRE!" : " IT IS BOUND!" }
            else if (!mine && pSt == 0) { pSt = fk - 3; pStT = 3; m += fk == 4 ? " " + lead() + " CATCHES FIRE!" : " " + lead() + " IS BOUND!" }
        }
        push(m, anim, el)
    }
    function planFoe() {
        eAct = eCharge ? 4 : (eSh > 0 && Math.random() < (boss(eSp) ? 0.28 : 0.16) ? 3 : randint(0, nMoves(eLv) - 1))
        eOnW = Math.random() < 0.45
    }
    function enemyTurn() {
        rounds++
        if (eSt == 2 && Math.random() < 0.4) { push(SP_NAME[eSp] + " STRAINS AGAINST ITS BONDS.", 0, 0) }
        else if (eAct == 4 && eCharge) {                   // the burst it gathered last turn
            eCharge = false
            const d = Math.max(2, Math.floor((8 + eLv * 2) * eAtkM * (boss(eSp) ? 1.5 : 1) * (guard ? 0.3 : 1)))
            wHp = Math.max(0, wHp - d)
            if (pHp[0] > 0) pHp[0] = Math.max(0, pHp[0] - d)
            push("THE DARK BURSTS OUT OF " + SP_NAME[eSp] + "! " + (guard ? "THE GUARD HOLDS." : "IT HITS EVERYONE FOR " + d + "!"), 15, 3)
        } else if (eAct == 3) {
            eCharge = true
            push(SP_NAME[eSp] + " GATHERS DARKNESS... GUARD OR SEAL!", 8, 3)
        } else attack(false, SP[eSp * 8 + 5 + Math.min(eAct, nMoves(eLv) - 1)], pHp[0] <= 0 || eOnW)
        // end of the round: burns, bonds, guard and rally wear off, bosses grow their shadow back
        if (eSt == 1 && eHp > 0) { const b = Math.max(1, Math.idiv(eMax, 12)); eHp = Math.max(0, eHp - b); push(SP_NAME[eSp] + " BURNS FOR " + b + ".", 18, 0) }
        if (pSt == 1 && pHp[0] > 0) { const b = Math.max(1, Math.idiv(maxHp(pSp[0], pLv[0]), 12)); pHp[0] = Math.max(0, pHp[0] - b); push(lead() + " BURNS FOR " + b + ".", 19, 0) }
        if (eSt && --eStT <= 0) eSt = 0
        if (pSt && --pStT <= 0) pSt = 0
        if (boss(eSp) && eSh == 0 && rounds % 4 == 0) { eSh = 1; push("THE SHADOW CREEPS BACK OVER " + SP_NAME[eSp] + ".", 13, 3) }
        guard = false
        if (rally > 0) rally--
        planFoe()
    }
    function grow(i: number, xp: number) {
        pXp[i] += xp
        while (pXp[i] >= need(pLv[i])) {
            pXp[i] -= need(pLv[i])
            const old = maxHp(pSp[i], pLv[i])
            pLv[i]++
            if (pHp[i] > 0) pHp[i] += maxHp(pSp[i], pLv[i]) - old
            if (i == 0) {
                say1(lead() + " GROWS TO LV " + pLv[0] + "!")
                if (pLv[0] == 7) say1(lead() + " LEARNS " + MV_NAME[SP[pSp[0] * 8 + 7]] + "!")
            }
        }
    }
    function checkFaint(): boolean {
        if (eHp <= 0) {
            const gain = eLv * (ctx ? 12 : 8)
            const g = ctx == 0 ? 4 + eLv * 2 : (boss(eSp) ? 120 + eLv * 5 : 40)
            gold += g
            push(eName() + " COLLAPSES. +" + gain + " XP, +" + g + " GOLD", 4, 0)
            // the lead learns most; the rest of the party a third
            for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) grow(i, i == 0 ? gain : Math.idiv(gain, 3))
            if (pHp[0] > 0 && EVO[pSp[0] * 2] != 255 && pLv[0] >= EVO[pSp[0] * 2 + 1]) {
                push("WHAT? " + lead() + " IS EVOLVING!", 16, 0)
                push(evolve(0), 17, 0)
            }
            for (let i = 1; i < pSp.length; i++) { const e = evolve(i); if (e) say1(e) }
            if (eI + 1 < eTeam.length) {
                eI++
                push("VESPER SENDS OUT " + SP_NAME[eTeam[eI]] + "!", 7, 0)
            } else result = 1
            return true
        }
        if (wHp <= 0) {
            say1("WREN FALLS. THE LANTERN GUTTERS OUT...")
            result = 2
            return true
        }
        if (pHp[0] <= 0 && !pDown) {
            pDown = true
            push(lead() + " FALLS...", 5, 0)
            for (let i = 1; i < pSp.length; i++) if (pHp[i] > 0) forced = true
            if (!forced) say1("WREN FIGHTS ON ALONE!")
            return true
        }
        return false
    }

    // Wren's options. COST: focus for GUARD CLEAVE RALLY, MP for LIGHT MEND SEAL
    const COST = hex`010201040506`
    const W_MENU = ["FIGHT", "SKILL", "MAGIC", "ITEM", "SWAP", "RUN"]
    const W_HELP = ["+1F", "SKILL", "SPELL", "BAG", "SWAP", "FLEE"]
    const W_LIST = ["GUARD", "CLEAVE", "RALLY", "LIGHT", "MEND", "SEAL"]
    const W_INFO = ["HALVES DAMAGE TAKEN", "CUTS THROUGH SHADOW", "BEAST HITS X1.5",
        "BREAKS ONE SHADOW", "HEALS WREN + BEAST", "STOPS A DARK BURST"]
    function fainted(): number { for (let i = 0; i < pSp.length; i++) if (pHp[i] <= 0) return i; return -1 }
    // why an action can't be done (null if it can)
    function canDo(code: number): string {
        const c = code >> 3, k = code & 7
        if (c == 1) {
            if (focus < COST[k]) return "NOT ENOUGH FOCUS. STRIKE WITH THE BLADE FIRST."
            if (k == 2 && pHp[0] <= 0) return "NO BEAST TO RALLY."
        } else if (c == 2) {
            if (wMp < COST[3 + k]) return "NOT ENOUGH MP. DRINK AN ETHER."
            if (k == 2 && !eCharge) return "NOTHING TO SEAL YET."
        } else if (c == 3) {
            if (bag[k] <= 0) return "NONE LEFT."
            if (k == 2 || k == 3) {
                if (ctx) return "IT CAN'T BE BOUND."
                if (eSh > 0) return "THE SHADOW REPELS THE LANTERN. USE LIGHT FIRST."
                if (pSp.length >= 6) return "YOU CAN ONLY BIND SIX BEASTS."
            }
            if (k == 4 && fainted() < 0) return "NO BEAST HAS FALLEN."
            if (k == 5 && ctx) return "THERE IS NO RUNNING FROM THIS."
        }
        return null
    }
    function wrenAct(code: number) {
        const c = code >> 3, k = code & 7
        const lv = wLv()
        if (c == 0) {
            focus = Math.min(3, focus + 1)
            push("WREN SLASHES FOR " + hitFoe(3 + lv, false) + "!" + (eSh > 0 ? " THE SHADOW DULLS IT." : ""), 11, 4)
        } else if (c == 1) {
            focus -= COST[k]
            if (k == 0) { guard = true; push("WREN STANDS GUARD. THE PARTY BRACES.", 20, 4) }
            else if (k == 1) push("CLEAVE! THE BLADE BITES THROUGH THE SHADOW FOR " + hitFoe(8 + lv * 2, true) + "!", 11, 4)
            else { rally = 3; push("WREN RALLIES " + lead() + ". ITS BLOWS GROW FIERCE!", 14, 4) }
        } else if (c == 2) {
            wMp -= COST[3 + k]
            if (k == 0) {
                const d = hitFoe(3 + lv, true)
                eSh = Math.max(0, eSh - 1)
                push("LIGHT SEARS " + SP_NAME[eSp] + " FOR " + d + "!" + (eSh ? " THE SHADOW THINS." : " ITS SHADOW SHATTERS!"), 12, 5)
            } else if (k == 1) {
                wHp = Math.min(wMax(), wHp + 10 + lv * 2)
                if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + 10 + lv * 2)
                push("MEND. SOFT LIGHT CLOSES THE WOUNDS.", 14, 5)
            } else {
                eCharge = false; eAtkM = Math.max(0.5, eAtkM * 0.8); eAct = 0
                push("SEAL! THE GATHERED DARK SNUFFS OUT.", 12, 5)
            }
        } else {
            bag[k]--
            if (k == 0) {
                wHp = Math.min(wMax(), wHp + 30)
                if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + 30)
                push("A TONIC FOR WREN AND " + lead() + ". +30 HP.", 14, 0)
            } else if (k == 1) {
                wMp = Math.min(mMax(), wMp + 12)
                push("THE ETHER BURNS COLD. +12 MP.", 14, 5)
            } else if (k == 4) {
                const f = fainted()
                pHp[f] = maxHp(pSp[f], pLv[f]) >> 1
                if (f == 0) { pDown = false; forced = false }
                push(SP_NAME[pSp[f]] + " WAKES!", f == 0 ? 9 : 14, 0)
            } else if (k == 5) {
                push("SMOKE BILLOWS. YOU SLIP AWAY.", 0, 0)
                result = 3
            } else {
                push("YOU RAISE THE " + IT_NAME[k] + "...", 8, 5)
                // the weaker the beast, the better the odds; a bound beast struggles less
                const f = eHp / eMax
                const ch = (1 - f) * (1 - f) * 0.85 + 0.04 + (k == 3 ? 0.22 : 0) + (has(F_CHARM) ? 0.1 : 0) + (eSt == 2 ? 0.1 : 0)
                    - (eLv > pLv[0] + 3 ? 0.15 : 0)
                if (Math.random() < ch) {
                    push("THE LIGHT TAKES HOLD!", 3, 5)
                    say1(SP_NAME[eSp] + " IS BOUND TO YOU.")
                    addBeast(eSp, eLv, Math.max(1, eHp))
                    result = 4
                } else say1(SP_NAME[eSp] + (f > 0.5 ? " TEARS FREE. WEAKEN IT MORE!" : " TEARS FREE OF THE LIGHT!"))
            }
        }
    }
    // a full round: Wren, the lead beast (mv < 0: none) and the foe; a quick move or a faster foe changes the order
    function round(mv: number) {
        const quick = mv >= 0 && MV[mv * 4 + 2] == 7
        const foeFirst = !quick && mv >= 0 && stat(eSp, 4, eLv) > stat(pSp[0], 4, pLv[0]) + 2
        if (quick && pHp[0] > 0) { attack(true, mv, false); if (checkFaint()) return; mv = -1 }
        wrenAct(wCode)
        if (result || checkFaint()) return
        if (foeFirst) { enemyTurn(); if (checkFaint() || result) return }
        if (mv >= 0 && pHp[0] > 0) {
            if (pSt == 2 && Math.random() < 0.4) say1(lead() + " IS BOUND AND CAN'T MOVE!")
            else attack(true, mv, false)
            if (checkFaint()) return
        }
        if (!foeFirst) { enemyTurn(); checkFaint() }
    }
    // swap or run: the whole round
    function turn(act: number, arg: number) {
        if (act == 3) {
            const out = lead()
            swapTo(arg)
            setLead()
            dPH = 0
            push((forced ? "" : out + ", COME BACK! ") + "GO, " + lead() + "!", 9, 0)
            if (forced) { forced = false; return }
        } else {
            if (ctx) { say1("THERE IS NO RUNNING FROM THIS."); return }
            if (Math.random() < 0.7) { say1("YOU SLIP INTO THE FOG."); result = 3; return }
            say1("THE DARK WON'T LET YOU GO!")
        }
        enemyTurn()
        checkFaint()
    }

    function endBattle() {
        mode = 0
        if (result == 2) {
            // wake at the last shrine you prayed at, healed; the foe stays where it was
            const lost = gold >> 2
            gold -= lost
            healAll()
            enterMap(homeMap, SHR[homeMap * 2], SHR[homeMap * 2 + 1] + 1)
            say(["0:...I WAKE BY THE SHRINE. THE LIGHT CARRIED US BACK." + (lost ? " " + lost + " GOLD IS GONE." : "")], null)
            return
        }
        if (ctx == 1 && result == 1) {
            flags |= F_VESPER
            say(["2:HOW? THE DARK MADE THEM STRONGER... FINE. TAKE MY LANTERN. OR LET ME GO."],
                function () { choose("VESPER'S FATE", ["SPARE HER", "TAKE HER LANTERN"], 3) })
        } else if (ctx == 3 && result == 1) {
            const sp = eTeam[0]
            flags |= sp == 16 ? F_BOGM : (sp == 17 ? F_TYRANT : (sp == 29 ? F_GKING : (sp == 30 ? F_DLORD : (sp == 52 ? F_SEAL1 : F_SEAL2))))
            if (sp > 50) {
                say(["0:THE SEAL SHATTERS." + (has(F_SEAL1) && has(F_SEAL2) ? " BOTH ARE BROKEN. THE KING'S GATE IS OPEN!" : " ONE MORE HOLDS THE GATE."),
                    "0:TONICS, ETHERS AND A REVIVE LIE IN THE DUST."], function () { bag[0] += 2; bag[1] += 2; bag[4]++ })
                return
            }
            bag[0] += 2; bag[1] += 2
            if (sp >= 29) bag[3] += 1
            if (sp == 30) bag[4] += 2
            say(["0:IT CRUMBLES. TONICS AND ETHERS" + (sp >= 29 ? ", AND A GREAT LANTERN," : "") + " LIE IN WHAT REMAINS."], null)
        } else if (ctx == 2 && result == 1) {
            say(["5:...THE LIGHT. IT BURNS. FINISH IT, LITTLE WARDEN.",
                "0:I COULD BIND HIM. OR I COULD END HIM FOREVER."],
                function () { choose("THE HOLLOW KING", ["TAME HIM", "DESTROY HIM"], 4) })
        }
    }

    function pick(code: number) {
        const no = canDo(code)
        if (no) { say1(no); phase = 0; nextMsg(); return }
        wCode = code
        // the beast picks its move next, unless this action ends the fight or it can't fight
        if (pHp[0] > 0 && code != 26 && code != 27 && code != 29) { phase = 2; sel = 0; top = 0 }
        else { round(-1); phase = 0; nextMsg() }
    }
    function listLen(): number { return phase == 2 ? nMoves(pLv[0]) : (phase == 3 ? pSp.length : (cat == 3 ? 6 : 3)) }
    function battleKey(k: number) {
        // k: 0 A, 1 B, 2 up, 3 down, 4 left, 5 right
        if (phase == 0) {
            if (k != 0) return
            if (typeN < 99) { typeN = 99; return }
            nextMsg()
            return
        }
        if (phase == 1) {
            if (k == 2 || k == 3) sel = (sel & 1) + ((sel >> 1) + (k == 2 ? 2 : 1)) % 3 * 2
            else if (k == 4 || k == 5) sel ^= 1
            else if (k == 0) {
                if (sel == 0) pick(0)
                else if (sel < 4) { cat = sel; phase = 4; sel = 0; top = 0 }
                else if (sel == 4) { phase = 3; sel = 0; top = 0 }
                else { turn(4, 0); phase = 0; nextMsg() }
            }
            OS.blip(700, 15)
            return
        }
        const n = listLen()
        if (k == 2) sel = (sel + n - 1) % n
        else if (k == 3) sel = (sel + 1) % n
        else if (k == 1 && !forced) { sel = phase == 3 ? 4 : (phase == 4 ? cat : 0); phase = 1 }
        else if (k == 0) {
            if (phase == 4) { pick(cat * 8 + sel); OS.blip(700, 15); return }
            if (phase == 3 && (sel == 0 || pHp[sel] <= 0)) { OS.blip(150, 40); return }
            if (phase == 2) round(SP[pSp[0] * 8 + 5 + sel]); else turn(3, sel)
            phase = 0
            nextMsg()
        }
        if (sel < top) top = sel
        if (sel > top + 2) top = sel - 2
        OS.blip(700, 15)
    }
    function nextMsg() {
        if (qT.length == 0) {
            if (result) { endBattle(); return }
            if (forced) { phase = 3; sel = 1; top = 0; return }
            phase = 1; sel = 0
            return
        }
        const a = qN[3]
        const el = qN[4]
        typeN = 0
        // who lunges, and what shows where it lands
        if (a == 1 || a == 11) { lunA = a == 1 ? 1 : 0; lunT = 0.35; fxK = el; fxT = 0.5; fxX = -1; shakeE = 0.4; pose = a == 11 ? 1 : 0; poseT = 0.4; OS.blip(180, 50) }
        else if (a == 2 || a == 10) { lunA = 2; lunT = 0.35; fxK = el; fxT = 0.5; fxX = a == 2 ? -2 : -3; if (a == 2) shakeP = 0.4; else shakeW = 0.4; OS.blip(140, 50) }
        else if (a == 12) { pose = 2; poseT = 0.6; fxK = 5; fxT = 0.6; fxX = -1; shakeE = 0.4; OS.blip(1200, 60) }
        else if (a == 14) { fxK = 6; fxT = 0.7; fxX = -4; OS.blip(900, 40) }
        else if (a == 15) { lunA = 2; lunT = 0.5; fxK = 3; fxT = 0.6; fxX = -4; shakeW = 0.6; shakeP = 0.6; music.thump.play() }
        else if (a == 20) { fxK = 7; fxT = 0.8; fxX = -4 }
        else if (a == 18) { fxK = 0; fxT = 0.4; fxX = -1 }
        else if (a == 19) { fxK = 0; fxT = 0.4; fxX = -2 }
        else if (a == 3) { eImg = spr(eSp).clone(); eImg.flipX(); ePure = true; music.powerUp.play() }
        else if (a == 4) eGone = true
        else if (a == 7) { setEnemy(); planFoe(); dEH = eMax }
        else if (a == 8) { shakeE = 1.2; music.baDing.play() }
        else if (a == 9) dPH = pHp[0]
        else if (a == 16) { evoT = 2; music.magicWand.play() }
        else if (a == 17) { setLead(); evoT = 0; music.powerUp.play() }
        if (a == 12 && eSh == 0) ePure = true
        if (a == 13) ePure = false
        curMsg = qT[0]
        dE = a == 7 ? eMax : qN[0]
        dP = qN[1]
        dW = qN[2]
        qT.removeAt(0)
        for (let i = 0; i < 5; i++) qN.removeAt(0)
        phase = 0
    }

    // ---- battle backdrop, painted once per fight: sky, the place's skyline, open ground ----
    function buildBg() {
        bg = image.create(160, 80)
        const sky = hex`0b0907030b0b0d07`[map]
        bg.fill(15)
        for (let y = 12; y < 40; y++) for (let x = (y & 1); x < 160; x += 2) if (y > 14 + (x * 13 & 7)) bg.setPixel(x, y, sky)
        for (let i = 0; i < 22; i++) bg.setPixel(randint(0, 159), randint(0, 16), i % 5 ? 1 : 5)
        bg.fillCircle(132, 12, 7, map == 5 ? 10 : 1); bg.fillCircle(128, 10, 6, 15)
        // the place's skyline on the horizon: pines, crags, graves, crystals
        for (let x = -6; x < 166; x += 14) {
            const h = 8 + (x * 7 & 15)
            if (map == 4 || map == 6) bg.fillRect(x + 4, 40 - (h >> 1), 6, 2 + (h >> 1), 12)
            else bg.fillTriangle(x - (map == 3 ? 6 : 0), 40, x + 6, 40 - h * 2, x + (map == 3 ? 20 : 12), 40, hex`0f0f090f000a0d0a`[map])
        }
        // open ground that everyone stands on: bands widening toward you
        bg.fillRect(0, 40, 160, 40, hex`0d09070d0d0b0d0b`[map])
        for (let y = 42, g = 2; y < 80; y += g, g++) for (let x = (y & 1); x < 160; x += 2) bg.setPixel(x, y, 15)
    }

    // ================= drawing =================
    function wrap(s: string, n: number): string[] {
        const out: string[] = []
        while (s.length > n) {
            let c = n
            while (c > 0 && s.charAt(c) != " ") c--
            if (c == 0) c = n
            out.push(s.substr(0, c))
            s = s.substr(c + 1)
        }
        out.push(s)
        return out
    }
    function bar(t: Image, x: number, y: number, w: number, v: number, m: number) {
        OS.bar(t, x, y - 1, w, 5, v / m, v * 2 > m ? 8 : (v * 5 > m ? 5 : 2), 15, 13)
    }
    function panel(t: Image, x: number, y: number, w: number, h: number) { OS.panel(t, x, y, w, h, 15, 11, 13) }
    // a name plate floating over a fighter: name, level, health (and a thin second bar)
    // pips: shadow layers, shown as violet marks before the level
    function plate(t: Image, cx: number, y: number, name: string, nc: number, lv: number, v: number, m: number, pips: number) {
        const w = Math.max(50, (name.length + ("" + lv).length) * 6 + 12 + pips * 6)
        const x = Math.max(1, Math.min(159 - w, cx - (w >> 1)))
        panel(t, x, y, w, 17)
        t.print(name, x + 3, y + 3, nc, image.font5)
        if (lv > 0) t.print("" + lv, x + w - 3 - ("" + lv).length * 6, y + 3, 5, image.font5)
        for (let i = 0; i < pips; i++) t.fillRect(x + w - 10 - ("" + lv).length * 6 - i * 6, y + 3, 4, 5, 10)
        bar(t, x + 3, y + 11, w - 6, v, m)
    }
    // the effect where a blow lands: fire, water, claws, darkness, plain slash, light, healing, guard
    function drawFx(t: Image) {
        const p = 1 - fxT / 0.6
        const x = fxX == -1 ? EX : (fxX == -2 ? BX : (fxX == -3 ? 30 : 52))
        const y = fxX == -1 ? 44 : 64
        if (fxK == 0) for (let i = 0; i < 6; i++) t.fillCircle(x + randint(-10, 10), y + 8 - Math.floor(p * 18) + randint(-4, 4), randint(1, 3), i & 1 ? 4 : 5)
        else if (fxK == 1) { t.drawCircle(x, y, 4 + Math.floor(p * 14), 6); t.drawCircle(x, y, 2 + Math.floor(p * 8), 1) }
        else if (fxK == 2) for (let i = 0; i < 3; i++) t.drawLine(x - 10 + i * 6, y - 10, x - 4 + i * 6, y + 10, i == 1 ? 1 : 8)
        else if (fxK == 3) { t.fillCircle(x, y, 3 + Math.floor(p * 10), 11); t.drawCircle(x, y, 5 + Math.floor(p * 12), 10) }
        else if (fxK == 4) { t.drawLine(x - 12, y - 12, x + 12, y + 12, 1); t.drawLine(x - 11, y - 12, x + 13, y + 12, 12) }
        else if (fxK == 5) for (let i = 0; i < 8; i++) t.drawLine(x, y, x + Math.floor(Math.cos(i * 0.785) * (6 + p * 14)), y + Math.floor(Math.sin(i * 0.785) * (6 + p * 14)), i & 1 ? 5 : 1)
        else if (fxK == 6) for (let i = 0; i < 8; i++) t.setPixel(x - 30 + i * 9, y - Math.floor(p * 30) - (i & 3) * 4, i & 1 ? 6 : 1)
        else if (fxK == 7) t.drawRect(10, 36, 88, 44, 6)
    }

    function drawBattle(t: Image, dt: number) {
        t.drawImage(bg, 0, 0)
        // health drains toward the value the current message carries
        dEH += (dE - dEH) * Math.min(1, dt * 6)
        dPH += (dP - dPH) * Math.min(1, dt * 6)
        if (shakeE > 0) shakeE -= dt
        if (shakeP > 0) shakeP -= dt
        if (shakeW > 0) shakeW -= dt
        if (lunT > 0) lunT -= dt
        if (fxT > 0) fxT -= dt
        if (evoT > 0) evoT -= dt
        if (poseT > 0) { poseT -= dt; if (poseT <= 0) pose = 0 }
        // a lunge: out toward the target and back
        const lo = lunT > 0 ? Math.floor(Math.sin((0.35 - lunT) / 0.35 * 3.14) * 14) : 0
        // the foe, standing back on the field, its plate over its head
        const es = scl(eSp)
        const eh = Math.round(eImg.height * es)
        // the beast stands right of Wren, the foe right of the beast, both kept on screen
        const bw = Math.round(pImg.width * scl(shown)) >> 1
        const ew = Math.round(eImg.width * es) >> 1
        BX = Math.max(76, 42 + bw)
        EX = Math.min(158 - ew, Math.max(122, BX + bw + ew + 4))
        if (!eGone) {
            const ex = EX + (shakeE > 0 ? randint(-2, 2) : 0) - (lunA == 2 ? lo : 0)
            t.fillRect(EX - 16, 59, 32, 3, 15)
            if (!ePure) {                                   // the Hollow's aura
                const o = Math.floor(animT * 4) % 2 + 1
                for (let k = -1; k < 2; k++) drawBeast(t, eGlow, ex + k * o, 60 - (k ? 0 : o), es)
            }
            if (!(shakeE > 0 && Math.floor(shakeE * 20) % 2 == 0 && shakeE < 0.5)) drawBeast(t, eImg, ex, 60, es)
            if (eCharge) for (let i = 0; i < 8; i++) t.setPixel(ex + randint(-16, 16), 60 - randint(0, eh), 10)
            const py0 = Math.max(1, 60 - eh - 20)
            const sx = py0 > 1 ? EX : 70
            plate(t, sx, py0, (ePure ? "" : "!") + SP_NAME[eSp], ePure ? 1 : 10, eLv, dEH, eMax, eSh)
            if (eSt) t.print(eSt == 1 ? "BURN" : "BOUND", sx - 12, py0 + 18, eSt == 1 ? 4 : 8, image.font5)
        }
        // the party in front: Wren and the lead beast
        t.fillRect(10, 77, 88, 3, 15)
        if (dP > 0 || dPH > 1) {
            const bx = BX + (shakeP > 0 ? randint(-2, 2) : 0) + (lunA == 1 ? lo : 0)
            if (evoT > 0 && Math.floor(evoT * 8) % 2 == 0) {     // evolving: a white silhouette flickers
                const wh = pImg.clone()
                for (let c = 2; c < 16; c++) wh.replace(c, 1)
                drawBeast(t, wh, bx, 78, scl(shown))
            } else drawBeast(t, pImg, bx, 78, scl(shown))
        }
        const wi = WREN[pose]
        drawBeast(t, wi, 16 + wi.width + (shakeW > 0 ? randint(-2, 2) : 0) + (lunA == 0 ? lo : 0), 78, 2)
        if (fxT > 0) drawFx(t)
        // the command panel: a status strip, then messages or menus
        panel(t, 0, 80, 160, 40)
        t.print("WREN", 4, 83, 6, image.font5)
        bar(t, 30, 84, 40, dW, wMax())
        t.fillRect(31, 88, Math.ceil(38 * wMp / mMax()), 1, 6)
        for (let i = 0; i < focus; i++) t.fillRect(4 + i * 6, 89, 5, 2, 5)
        if (pHp[0] > 0 || dPH > 1) {
            t.print(SP_NAME[shown].substr(0, 9), 74, 83, pSt == 1 ? 4 : (pSt == 2 ? 8 : 1), image.font5)
            bar(t, 130, 84, 27, dPH, maxHp(pSp[0], pLv[0]))
            t.fillRect(131, 88, Math.floor(25 * pXp[0] / need(pLv[0])), 1, 12)
        }
        t.drawLine(2, 91, 157, 91, 13)
        if (phase == 0) {
            typeN += dt * 60
            const rows = wrap(curMsg, 25)
            let left = Math.floor(typeN)
            for (let i = 0; i < rows.length && i < 3; i++) {
                t.print(left >= rows[i].length ? rows[i] : rows[i].substr(0, Math.max(0, left)), 5, 94 + i * 8, 1, image.font5)
                left -= rows[i].length
            }
            return
        }
        if (phase == 1) {
            for (let i = 0; i < 6; i++) {
                const x = 12 + (i & 1) * 44
                const y = 94 + (i >> 1) * 8
                t.print(W_MENU[i], x, y, i == sel ? 5 : (i == 5 && ctx ? 13 : 1), image.font5)
                if (i == sel) t.print(">", x - 7, y, 5, image.font5)
            }
            t.drawLine(96, 93, 96, 117, 13)
            const nm = eAct < 3 ? MV_NAME[SP[eSp * 8 + 5 + Math.min(eAct, nMoves(eLv) - 1)]] : (eAct == 3 ? "GATHER" : "DARK BURST")
            t.print("NEXT>" + (eAct == 4 ? "ALL" : (eAct == 3 ? "" : (eOnW || pHp[0] <= 0 ? "WREN" : "BEAST"))), 100, 94, eAct > 2 ? 2 : 12, image.font5)
            t.print(nm.substr(0, 10), 100, 102, eAct > 2 ? 10 : 1, image.font5)
            t.print("MP" + wMp + " " + W_HELP[sel], 100, 110, 6, image.font5)
            return
        }
        // lists: moves, the party, or a skill / magic / item list, three rows at a time
        const n = listLen()
        let info = ""
        for (let r = 0; r < 3 && top + r < n; r++) {
            const i = top + r
            const y = 93 + r * 7
            let s = "", right = "", c = 1
            if (phase == 2) {
                const mv = SP[pSp[0] * 8 + 5 + i]
                s = MV_NAME[mv]
                right = EL_NAME[MV[mv * 4]] + " " + (MV[mv * 4 + 1] > 0 ? MV[mv * 4 + 1] : "-")
                const e = eff(MV[mv * 4], eSp)
                if (e != 1) c = e > 1 ? 8 : 2
                if (i == sel) info = c == 8 ? "STRONG HERE!" : (c == 2 ? "WEAK HERE" : "PICK " + lead() + "'S MOVE")
            } else if (phase == 3) {
                s = SP_NAME[pSp[i]] + " L" + pLv[i]
                c = i == 0 ? 13 : (pHp[i] <= 0 ? 2 : 1)
                right = pHp[i] + "/" + maxHp(pSp[i], pLv[i])
                if (i == sel) info = i == 0 ? "ALREADY FIGHTING" : (pHp[i] <= 0 ? "FALLEN" : "SEND IN " + SP_NAME[pSp[i]])
            } else {
                const code = cat * 8 + i
                s = cat == 3 ? IT_NAME[i] : W_LIST[(cat - 1) * 3 + i]
                right = cat == 3 ? "X" + bag[i] : (cat == 1 ? COST[i] + "F" : COST[3 + i] + "MP")
                c = canDo(code) ? 13 : 1
                if (i == sel) info = cat == 3 ? IT_INFO[i] : W_INFO[(cat - 1) * 3 + i]
            }
            t.print((i == sel ? ">" : " ") + s, 4, y, i == sel ? 5 : c, image.font5)
            t.print(right, 156 - right.length * 6, y, phase == 2 && c != 1 ? c : 12, image.font5)
        }
        if (n > 3 && top + 3 < n) t.print("V", 150, 114, 12, image.font5)
        t.print(info, 4, 114, 6, image.font5)
    }

    function drawWorld(t: Image) {
        const wx = (fx + (px - fx) * mvT) * 16
        const wy = (fy + (py - fy) * mvT) * 16
        const cx = Math.max(0, Math.min(MW * 16 - 160, Math.floor(wx) - 72))
        const cy = Math.max(0, Math.min(MH * 16 - 120, Math.floor(wy) - 52))
        const m = cur
        const tx0 = cx >> 4
        const ty0 = cy >> 4
        for (let ty = ty0; ty <= ty0 + 8 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 10 && tx < MW; tx++)
                t.drawImage(TILE[m[ty * MW + tx]], tx * 16 - cx, ty * 16 - cy)
        for (let i = 0; i < N_NPC; i++) {
            if (NPC[i * 5] != map || !npcVisible(i)) continue
            const sx = NPC[i * 5 + 1] * 16 - cx
            const sy = NPC[i * 5 + 2] * 16 - cy
            const s = NPC[i * 5 + 3]
            if (s >= 5) { const b = spr(BOSS_SP[s - 5]); const im = b.clone(); im.flipX(); drawBeast(t, im, sx + 8, sy + 16 + Math.floor(Math.sin(animT * 2) * 2), 1) }
            else t.drawTransparentImage(NPCS[s], sx, sy)
        }
        // Wren, with the lantern's swing
        const step = mvT < 1 && mvT > 0.5 ? 1 : 0
        const im = face == 2 ? (step ? heroL5 : heroL4) : HERO[face == 0 ? 0 : (face == 1 ? 1 : 2 + step)]
        t.drawTransparentImage(im, Math.floor(wx) - cx, Math.floor(wy) - cy - 2 - (face < 2 ? step : 0))
        if (map > 0) t.drawTransparentImage(vig, 0, 0)
        const g = goal()
        if (g < 5) {
            const o = (g * 8 + map) * 2
            const dx = ROUTE[o] * 16 - wx
            const dy = ROUTE[o + 1] * 16 - wy
            const d = Math.sqrt(dx * dx + dy * dy)
            if (d > 20 && Math.floor(animT * 3) % 3) {
                const mx = Math.floor(wx) - cx + 8 + Math.floor(dx / d * 13)
                const my = Math.floor(wy) - cy + 8 + Math.floor(dy / d * 13)
                t.fillCircle(mx, my, 2, 5)
                t.drawLine(mx, my, mx + Math.floor(dx / d * 5), my + Math.floor(dy / d * 5), 5)
            }
        }
        if (banner > 0) {
            const n = MNAME[map]
            const q = GOAL_TXT[g]
            const w = Math.max(n.length, q.length) * 6 + 12
            panel(t, 80 - (w >> 1), 6, w, 21)
            t.print(n, 80 - n.length * 3, 10, 5, image.font5)
            t.print(q, 80 - q.length * 3, 18, 6, image.font5)
        }
    }

    function drawParty(t: Image) {
        t.fill(15)
        panel(t, 0, 0, 160, 120)
        t.print(GOAL_TXT[goal()], 5, 4, 6, image.font5)
        for (let i = 0; i < pSp.length; i++) {
            const y = 13 + i * 13
            if (i == partySel) t.fillRect(2, y - 2, 78, 12, 11)
            t.print(SP_NAME[pSp[i]].substr(0, 9), 5, y, pHp[i] > 0 ? 1 : 2, image.font5)
            t.print("" + pLv[i], 76 - ("" + pLv[i]).length * 6, y, 5, image.font5)
            bar(t, 5, y + 7, 70, pHp[i], maxHp(pSp[i], pLv[i]))
        }
        const s = pSp[partySel]
        const lv = pLv[partySel]
        drawBeast(t, spr(s), 120, 40, Math.min(scl(s), 30 / spr(s).height))
        t.print(SP_NAME[s], 120 - SP_NAME[s].length * 3, 42, 1, image.font5)
        t.print(EL_NAME[SP[s * 8]] + " XP " + pXp[partySel] + "/" + need(lv), 84, 51, 6, image.font5)
        for (let k = 0; k < nMoves(lv); k++) t.print(MV_NAME[SP[s * 8 + 5 + k]], 84, 59 + k * 7, 1, image.font5)
        if (EVO[s * 2] != 255) t.print("EVOLVES L" + EVO[s * 2 + 1], 84, 81, 12, image.font5)
        t.drawLine(3, 92, 156, 92, 13)
        t.print("WREN " + wHp + "/" + wMax() + " MP " + wMp + "  GOLD " + gold, 5, 95, 6, image.font5)
        t.print("TONIC " + bag[0] + " ETHER " + bag[1] + " LANTERN " + bag[2], 5, 103, 5, image.font5)
        t.print("GREAT " + bag[3] + " REVIVE " + bag[4] + " SMOKE " + bag[5], 5, 111, 5, image.font5)
        t.print(countDex() + "/" + N_TAME, 155 - (countDex() + "/" + N_TAME).length * 6, 4, 12, image.font5)
    }

    function drawChoice(t: Image) {
        drawWorld(t)
        if (chId == 0) {                                  // the starters, side by side
            panel(t, 4, 16, 152, 92)
            t.print(chQ, 80 - chQ.length * 3, 21, 5, image.font5)
            for (let i = 0; i < 3; i++) {
                const sp = STARTERS[i]
                const x = 30 + i * 50
                if (i == chSel) t.fillRect(x - 23, 30, 46, 72, 11)
                drawBeast(t, spr(sp), x, 70, 1 + (i == chSel ? 0.25 * (Math.floor(animT * 3) % 2) : 0))
                t.print(EL_NAME[SP[sp * 8]], x - EL_NAME[SP[sp * 8]].length * 3, 76, hex`040608`[i], image.font5)
            }
            const nm = SP_NAME[STARTERS[chSel]]
            t.print(nm, 80 - nm.length * 4, 86, 5, image.font8)
            const d = ["A PHOENIX CHICK", "A YOUNG DRAGON", "A SILVER WOLF PUP"][chSel]
            t.print(d, 80 - d.length * 3, 98, 12, image.font5)
            return
        }
        panel(t, 10, 50, 140, 20 + chO.length * 10)
        t.print(chQ, 80 - chQ.length * 3, 55, 5, image.font5)
        for (let i = 0; i < chO.length; i++) {
            const y = 66 + i * 10
            if (i == chSel) t.fillRect(14, y - 2, 132, 9, 11)
            t.print(chO[i], 22, y, i == chSel ? 5 : 1, image.font5)
        }
    }

    function drawShop(t: Image) {
        drawWorld(t)
        panel(t, 6, 10, 148, 100)
        t.print(shopName, 10, 14, 5, image.font5)
        t.print(gold + "G", 150 - (gold + "G").length * 6, 14, 5, image.font5)
        for (let i = 0; i < shop.length; i++) {
            const k = shop[i]
            const y = 26 + i * 10
            if (i == shopSel) t.fillRect(8, y - 2, 144, 9, 11)
            t.print(IT_NAME[k], 12, y, i == shopSel ? 5 : 1, image.font5)
            t.print("X" + bag[k], 100, y, 12, image.font5)
            t.print(PRICE[k] + "G", 150 - (PRICE[k] + "G").length * 6, y, gold >= PRICE[k] ? 8 : 2, image.font5)
        }
        t.print(IT_INFO[shop[shopSel]], 10, 92, 6, image.font5)
        t.print("A BUY   B LEAVE", 10, 101, 12, image.font5)
    }

    // ================= loop =================
    function update() {
        const now = control.millis()
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        animT += dt
        if (banner > 0) banner -= dt
        if (OS.talking() || OS.storyPending()) return
        if (mode == 0) updateWalk(dt)
    }

    function render(t: Image) {
        if (mode == 1) drawBattle(t, 1 / 30)
        else if (mode == 2) drawParty(t)
        else if (mode == 3) drawChoice(t)
        else if (mode == 6) drawShop(t)
        else drawWorld(t)
    }

    function onKey(k: number) {
        if (OS.talking() || OS.storyPending()) return
        if (mode == 1) { battleKey(k); return }
        if (mode == 0) {
            if (mvT < 1) return
            if (k == 0) interact()
            else if (k == 1 && pSp.length > 0) { mode = 2; partySel = 0 }
            return
        }
        if (mode == 2) {
            if (k == 2) partySel = (partySel + pSp.length - 1) % pSp.length
            else if (k == 3) partySel = (partySel + 1) % pSp.length
            else if (k == 0 && partySel > 0) { swapTo(partySel); partySel = 0; OS.blip(900, 30) }
            else if (k == 1) mode = 0
            return
        }
        if (mode == 3) {
            if (k == 2 || k == 4) chSel = (chSel + chO.length - 1) % chO.length
            else if (k == 3 || k == 5) chSel = (chSel + 1) % chO.length
            else if (k == 0) { music.baDing.play(); chosen(chId, chSel) }
            return
        }
        if (mode == 6) {
            if (k == 2) shopSel = (shopSel + shop.length - 1) % shop.length
            else if (k == 3) shopSel = (shopSel + 1) % shop.length
            else if (k == 0) {
                const it = shop[shopSel]
                if (gold >= PRICE[it] && bag[it] < 99) { gold -= PRICE[it]; bag[it]++; OS.blip(1300, 40) }
                else OS.blip(150, 60)
            } else if (k == 1) mode = 0
        }
    }

    function buildVignette() {
        vig = image.create(160, 120)
        for (let y = 0; y < 120; y++)
            for (let x = 0; x < 160; x++) {
                // ordered dither: the further out, the more black
                if ((x - 80) * (x - 80) * 3 + (y - 60) * (y - 60) * 5 > 10600 + ((x & 1) * 2 + (y & 1) * 3 + ((x >> 1) & 1)) * 1600) vig.setPixel(x, y, 15)
            }
    }

    // saves: [version, map, x, y, flags, gold, dexA, dexB, homeMap, wHp, wMp, bag x6, n, (species, lv, hp, xp) x n]
    function load(st: number[]) {
        let o = 0
        if (st[0] == SAVE_VER) {
            map = st[1]; px = st[2]; py = st[3]; flags = st[4]; gold = st[5]; dexA = st[6]; dexB = st[7]; homeMap = st[8]
            wHp = st[9]; wMp = st[10]
            for (let i = 0; i < 6; i++) bag[i] = st[11 + i]
            o = 17
        } else {                                          // an older save: [map, x, y, flags, lanterns, tonics, dex, homeMap, ...]
            map = st[0]; px = st[1]; py = st[2]; flags = st[3]; bag[2] = st[4]; bag[0] = st[5]; dexA = st[6]; homeMap = st[7]
            gold = 50
            o = 8
        }
        for (let i = 0; i < st[o]; i++) addBeast(st[o + 1 + i * 4], st[o + 2 + i * 4], st[o + 3 + i * 4])
        for (let i = 0; i < st[o]; i++) pXp[i] = st[o + 4 + i * 4]
        if (st[0] != SAVE_VER) healAll()
        enterMap(map, px, py)
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(15)
        BASE = MON.concat([KING]).concat(BUNDLE).concat(REFS).concat(UNDEAD)
        heroL4 = HERO[2].clone(); heroL4.flipX()
        heroL5 = HERO[3].clone(); heroL5.flipX()
        buildVignette()
        const st = OS.loadState()
        if (st && st.length >= 9) load(st)
        else {
            enterMap(0, 5, 5)
            say(["1:WREN, WAKE UP. THE CHAPEL BELL RANG THREE TIMES IN THE NIGHT.",
                "1:THE HOLLOW KING HAS WOKEN. HIS SHADOW TURNS THE VALE'S BEASTS INTO HOLLOWED MONSTERS.",
                "0:THE OLD STORIES ARE TRUE, THEN.",
                "1:YOUR MOTHER WAS A WARDEN. HER SOUL LANTERN BURNS THE DARK OUT OF A BEAST AND BINDS IT TO YOU.",
                "1:I KEPT THREE YOUNG ONES SAFE IN MY CELLAR: A PHOENIX, A DRAGON AND A WOLF. CHOOSE ONE."],
                function () { choose("CHOOSE YOUR BEAST", ["EMBERLING", "TIDELING", "SILVERPUP"], 0) })
        }
        OS.onSave(function () {
            if (mode != 0 || !has(F_START)) return null
            OS.saveLabel = MNAME[map]
            const a = [SAVE_VER, map, px, py, flags, gold, dexA, dexB, homeMap, wHp, wMp].concat(bag)
            a.push(pSp.length)
            for (let i = 0; i < pSp.length; i++) { a.push(pSp[i]); a.push(pLv[i]); a.push(pHp[i]); a.push(pXp[i]) }
            return a
        })
        last = control.millis()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { onKey(0) })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { onKey(1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { onKey(2) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { onKey(3) })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { onKey(4) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { onKey(5) })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image { return ICON }

    OS.register(12, "GLOOMBOUND", "Dark monster-taming RPG", "RPG", start, icon,
        "D-PAD=WALK;A=TALK + SHOP;B=BEASTS + BAG;FIGHT=SLASH +1 FOCUS;SKILL=SPEND FOCUS;MAGIC=SPEND MP;LIGHT=BREAKS SHADOW;SHADOW=HALF DAMAGE;DARKNESS=GUARD OR SEAL;TAME=WEAK + LANTERN;WREN FALLS=YOU LOSE;EVOLVE=BY LEVEL;EMBER>WILD>MIRE;DUSK=HURTS DUSK;SHRINE=HEAL + SAVE;CHOICES=4 ENDINGS")
}

// ============================================================
//  GAME 9: IRON STORM - run-and-gun commando
//   Left/Right run, B jump (Down+B drops through bridges)
//   A shoot (hold to keep firing), aim with the D-pad:
//   Up = up, Up+side = diagonal, Down = go prone (diagonal down in the air)
//   Shoot the flying pods for weapons: M machine gun, S spread shot,
//   L laser (pierces).
//   Grab the gun you already hold to POWER it up (+). Three hearts per
//   life; a hit costs a heart and your power-up. Col. Stone briefs you
//   (and General Krag taunts you) before every stage.
//   Destroy the fortress core to clear the stage.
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

    // ---- art generated by art/iron_art.py ----
    const TILES: Image[] = [
    img`
        9 8 9 8 8 8 9 8
        8 8 9 8 8 8 8 9
        9 a 9 8 a 9 9 a
        a a b a a a b a
        a b a a a a a a
        a a a a b a a b
        b a a a a a a a
        a a a b a a b a
    `,
    img`
        a a a a b a a a
        a b b a a a b a
        a a a a a a a a
        b b a a a b b a
        a a a b a a a a
        a a a a a a b a
        b a a b b a a a
        a a a a a a a b
    `,
    img`
        b b b b b b b b
        a 1 a a a 1 a a
        a b b a b b a b
        b . . b . . b .
        b . . b . . b .
        . . . . . . . .
        . . . . . . . .
        . . . . . . . .
    `,
    img`
        c c c c c c c c
        c 1 d d d d d 1
        c d c c c c c d
        c d c 1 c d c d
        c d c d c c d d
        c d c c c c c d
        c 1 d d d d d 1
        d d d d d d d d
    `
    ]
    const PORT: Image[] = [
    img`
        . . . . f f f f f f f f f f f f . . . .
        . . . f f f f f f f f f f f f f f . . .
        . . . f f f f f f f f f f f f f f . . .
        . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . .
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 3 f f
        . . . f f 6 6 6 6 6 6 6 6 6 6 f f 2 3 3
        . . . f 6 6 f f f 6 6 6 f f f 6 f 2 2 f
        . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 a f 2 f
        . . f 6 6 6 6 1 f 6 6 6 f 1 6 6 a f f 2
        . . f 6 6 6 6 1 f 6 6 6 f 1 6 6 a f . f
        . . f a a 6 6 6 6 6 6 6 6 6 6 a a f . .
        . . . f f 6 6 6 6 6 a 6 6 6 a f f . . .
        . . . . f a 6 6 6 6 6 6 6 6 a f . . . .
        . . . . . f a b 6 f f f a a b f . . . .
        . . . . . . f f a b a a b f f . . . . .
        . . . . . . f f f f f f f f . . . . . .
        . . . f f f 6 6 6 6 6 6 6 a f f f . . .
        . f f 6 6 a a 6 6 6 6 6 6 a a 6 6 f f .
        f 6 6 6 6 6 a a 6 6 6 6 a a a 6 6 6 6 f
        6 6 6 6 6 6 a a 6 6 6 6 a a 6 6 6 6 6 a
    `,
    img`
        . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . .
        . f 9 9 9 9 9 9 9 9 9 9 9 9 4 4 9 9 f .
        . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f .
        . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . .
        . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . . .
        . . f c 6 6 6 6 6 6 6 6 6 6 6 a c f . .
        . . f c 6 6 c c c 6 6 6 c c c 6 c f . .
        . . f c 6 6 6 6 6 6 6 6 6 6 6 6 c f . .
        . . f c 6 6 6 1 f 6 6 6 f 1 6 6 c f . .
        . . f 6 6 6 6 1 f 6 6 6 f 1 6 6 a f . .
        . . f a a 6 6 6 6 6 6 6 6 6 6 a a f . .
        . . . f f 6 6 6 6 6 a 6 6 6 a f f . . .
        . . . . f a 6 c c c c c c c a f . . . .
        . . . . . f a a 6 f f f a a f . . . . .
        . . . . . . f f 6 6 6 a f f . . . . . .
        . . . . . . f f 9 9 9 9 f f . . . . . .
        . . . f f f 8 8 9 9 9 9 8 8 f f f . . .
        . f f 8 8 8 8 8 9 9 9 9 8 8 8 8 8 f f .
        f 8 8 8 4 2 4 8 9 9 9 9 8 8 8 8 8 8 8 f
        8 8 8 8 8 8 8 8 9 9 9 9 8 8 8 8 8 8 8 8
    `,
    img`
        . . f d d d d d 2 2 2 2 d d d d d f . .
        . f d d d d d d d d d d d d d d d d f .
        . f d d d d d d d d d d d d d d d d f .
        . . f d d d d d d d d d d d d d d f . .
        . f c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c f .
        . . f f 6 6 f f f 6 6 6 3 3 f 6 f f . .
        . . f 6 6 6 6 6 6 6 6 6 6 3 6 6 a f . .
        . . f 6 6 6 6 2 2 6 6 6 2 2 6 6 a f . .
        . . f 6 6 6 6 1 2 6 6 6 2 1 3 6 a f . .
        . . f a a 6 6 6 6 6 6 6 6 6 3 a a f . .
        . . . f f 6 6 6 6 6 a 6 6 6 3 3 f . . .
        . . . . f a 6 6 6 6 6 6 6 6 a 3 f . . .
        . . . . . f a a 6 3 3 3 a a f f . . . .
        . . . . . . f f a a a a f f . . . . . .
        . . f f f . f f f f f f f f . f f f . .
        . f 4 4 4 f d d d d d d d d f 4 4 4 f .
        . f 4 4 4 d d d d d d d d d d 4 4 4 f .
        f d d d d d d d d d d d d d d d d d d f
        d d d d d d d d d d d d d d d d d d d d
    `
    ]
    const NAMES = ["ACE", "COL. STONE", "GEN. KRAG"]
    const BRIEF: string[][] = [
        ["1:ACE, BLOW UP KRAG'S FORTRESS CORE. GRAB A GUN TWICE TO POWER IT UP."],
        ["2:SO THE DOG SURVIVED. MY NIGHT PATROLS WILL FINISH YOU."],
        ["1:KRAG IS FALLING BACK. KEEP PUSHING."],
        ["2:YOU WILL NEVER REACH MY LAST CORE!"]
    ]
    const WNAME = "RMSL"

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let farImg: Image = null
    let midImg: Image = null
    let pR: Image[] = []          // player: stand, run1, run2, run3 (facing right)
    let pL: Image[] = []
    let proneR: Image = null
    let proneL: Image = null
    let ball: Image[] = []
    let e1R: Image[] = []         // runner frames
    let e1L: Image[] = []
    let e2R: Image = null         // rifleman
    let e2L: Image = null
    let turretImg: Image = null
    let podImg: Image[] = []
    let capImg: Image = null
    let coreImg: Image = null
    let medal: Image = null
    let ens: En[] = []
    let clock: OS.Clock = null
    // bullet pools (struct of arrays: no objects created while playing)
    const bx: number[] = []
    const by: number[] = []
    const bvx: number[] = []
    const bvy: number[] = []
    const bl: number[] = []
    const bk: number[] = []          // 0 normal, 1 laser (pierces)
    const bd: number[] = []          // damage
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
    let weapon = 0              // 0 rifle, 1 machine gun, 2 spread, 3 laser
    let wlv = 0                 // 1 = powered up (same gun picked twice)
    let hp = 3                  // hits per life
    let fireCd = 0
    let inv = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spin = 0
    let dropT = 0
    let muzzleT = 0
    let waveT = 0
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
    let stageScore = 0

    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number { return a + Math.floor(rnd() * (b - a + 1)) }

    // ---------- art ----------
    // soldier template: f hair, 6 face/arms, 2 bandana, 8 torso, 7 pants, b boots
    const UPPER = [
        "...fff....",
        "..ff666...",
        "..222266..",
        "...6666...",
        "...666....",
        "..8888....",
        ".888886...",
        ".68.886...",
        ".6..888...",
        "....777..."]
    function soldier(legs: string[], map: Buffer): Image {
        const im = OS.pic(UPPER.concat(legs))
        im.mapRect(0, 0, im.width, im.height, map)
        return im
    }
    function cmap(torso: number, pants: number, band: number): Buffer {
        const m = control.createBuffer(16)
        for (let i = 0; i < 16; i++) m[i] = i
        m[8] = torso; m[7] = pants; m[2] = band
        return m
    }

    function buildArt() {
        tileImg = [null, TILES[0], TILES[1], TILES[2], TILES[3]]
        // far mountains and a closer jungle layer (palms)
        farImg = image.create(160, 50)
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            const h = Math.floor(28 + 8 * Math.sin(a * 3) + 6 * Math.sin(a * 7 + 1) + 3 * Math.sin(a * 13))
            farImg.fillRect(i, 50 - h, 1, h, 13)
            farImg.setPixel(i, 50 - h, 12)
        }
        midImg = image.create(160, 44)
        for (let i = 0; i < 160; i++) {
            const h = Math.floor(10 + 4 * Math.sin(i * 0.21) + 3 * Math.sin(i * 0.57 + 2))
            midImg.fillRect(i, 44 - h, 1, h, 9)
        }
        for (let k = 0; k < 6; k++) {
            const x = 12 + k * 27
            const top = 6 + (k * 7) % 9
            midImg.drawLine(x, 44, x + 2, top, 11)
            midImg.drawLine(x + 1, 44, x + 3, top, 11)
            for (let f = -2; f < 3; f++) {               // a crown of five fronds, drooping at the ends
                midImg.drawLine(x + 3, top, x + 3 + f * 4, top + f * f - 2, 8)
                midImg.drawLine(x + 3, top + 1, x + 3 + f * 4, top + f * f - 1, 9)
            }
        }
        const pm = cmap(6, 7, 2)
        const legStand = ["...7777...", "...77.77..", "...77..77.", "...77..77.", "...bb..bb.", "..bbb..bbb"]
        const legRun1 = ["...7777...", "..777.77..", ".77....77.", "77.....77.", "bb.....bb.", "b.......bb"]
        const legRun2 = ["...7777...", "...7777...", "...777....", "...77.7...", "...bb.b...", "..bbb.bb.."]
        const legRun3 = ["...7777...", "...77777..", "..77...77.", "..77....7b", ".bb.....bb", ".bb......."]
        pR = [soldier(legStand, pm), soldier(legRun1, pm), soldier(legRun2, pm), soldier(legRun3, pm)]
        pL = []
        for (const im of pR) pL.push(OS.flipped(im))
        proneR = img`
. . . . . . . . . . . f f f . .
b b b 7 7 7 7 8 8 8 6 6 2 6 6 .
b b b 7 7 7 7 8 8 8 6 6 2 2 2 .
`
        proneL = OS.flipped(proneR)
        const b0 = img`
. . . b b b . . . .
. . b 7 7 7 f . . .
. b 7 7 f 6 6 6 . .
. 7 7 8 8 6 6 . . .
b 7 8 8 8 8 8 6 6 .
b 7 8 8 8 8 8 6 . .
. 7 8 8 8 8 6 6 . .
. . 2 2 8 6 . . . .
. . . 6 6 6 . . . .
. . . . . . . . . .
`
        ball = [b0, OS.flipped(b0)]
        const b2 = b0.clone(); b2.flipX(); b2.flipY(); ball.push(b2)
        const b3 = b0.clone(); b3.flipY(); ball.push(b3)
        const rm = cmap(13, 12, 13)
        e1R = [soldier(legRun1, rm), soldier(legRun3, rm)]
        e1L = [OS.flipped(e1R[0]), OS.flipped(e1R[1])]
        e2R = soldier(legStand, cmap(10, 11, 3))
        e2L = OS.flipped(e2R)
        turretImg = img`
. . . d d d d d d d d . . .
. . d c c c c c c c c d . .
. d c c 1 c c c c 1 c c d .
d c c c c c c c c c c c d .
d c d d d d d d d d d c d .
d c d 2 d 2 d 2 d 2 d c d .
d c d d d d d d d d d d d .
d d d d d d d d d d d d d .
`
        podImg = [img`
1 . . . . . . . . . . 1
1 1 . c c c c c c . 1 1
. 1 c c 4 c c 4 c c 1 .
. . c c c c c c c c . .
. . . d d d d d d . . .
. . . . d 2 2 d . . . .
`, img`
. . . . . . . . . . . .
. . . c c c c c c . . .
1 1 c c 4 c c 4 c c 1 1
1 1 c c c c c c c c 1 1
. . . d d d d d d . . .
. . . . d 2 2 d . . . .
`]
        capImg = img`
4 . . . . . . . . . 4
4 4 . 2 2 2 2 2 . 4 4
. 4 4 2 4 4 4 2 4 . .
. . 4 2 2 2 2 2 4 . .
. . . 2 2 2 2 2 . . .
. . . . 2 2 2 . . . .
`
        coreImg = image.create(16, 22)
        coreImg.fill(13)
        coreImg.drawRect(0, 0, 16, 22, 12)
        coreImg.fillRect(2, 2, 12, 1, 12)
        coreImg.fillRect(2, 19, 12, 1, 15)
        for (let k = 0; k < 4; k++) { coreImg.setPixel(2 + k * 4, 4, 1); coreImg.setPixel(2 + k * 4, 17, 1) }
        coreImg.fillCircle(8, 11, 6, 15)
        medal = img`
. 7 7 .
7 4 4 7
. 4 4 .
. 4 4 .
. 1 . .
`
        for (let i = 0; i < NB; i++) { bx.push(0); by.push(0); bvx.push(0); bvy.push(0); bl.push(0); bk.push(0); bd.push(1) }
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
        core.hp = 18 + stage * 5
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
    function fire(x: number, y: number, dx: number, dy: number, kind: number) {
        for (let i = 0; i < NB; i++) if (bl[i] <= 0) {
            const sp = kind == 1 ? 260 : 190
            bx[i] = x; by[i] = y; bvx[i] = dx * sp; bvy[i] = dy * sp; bk[i] = kind; bl[i] = 0.9
            bd[i] = kind + 1 + wlv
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
        if (hp > 1) { hp--; wlv = 0; inv = 1.4; vy = -150; OS.blip(200, 80); return }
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
        hp = 3
        wlv = 0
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
        if (py > LH * TS + 10) { inv = 0; hp = 1; killPlayer() }
        // shoot
        fireCd -= dt
        if (controller.A.isPressed() && fireCd <= 0) {
            let count = 0
            for (let i = 0; i < NB; i++) if (bl[i] > 0) count++
            const maxB = (weapon == 1 ? 10 : (weapon == 2 ? 15 : (weapon == 3 ? 5 : 4))) + wlv * 6
            if (count < maxB) {
                const gx = px + aimX * 8
                const gy = (prone ? py - 3 : py - 9) + aimY * 7
                if (weapon == 2) {
                    const a = Math.atan2(aimY, aimX)
                    const n = 2 + wlv
                    for (let k = -n; k <= n; k++) fire(gx, gy, Math.cos(a + k * 0.16), Math.sin(a + k * 0.16), 0)
                    fireCd = 0.26
                } else if (weapon == 3) {
                    fire(gx, gy, aimX, aimY, 1)
                    fireCd = 0.22
                } else {
                    fire(gx, gy, aimX, aimY, 0)
                    // powered machine gun: a second barrel
                    if (wlv && weapon == 1) fire(gx - aimY * 3, gy + aimX * 3, aimX, aimY, 0)
                    fireCd = weapon == 1 ? 0.08 : 0.16
                }
                muzzleT = 0.05
                OS.blip(weapon == 2 ? 330 : (weapon == 3 ? 1500 : 900), 15)
            }
        }
        if (inv > 0) inv -= dt
        if (muzzleT > 0) muzzleT -= dt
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
            p.sub = randint(1, 3)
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
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) { e.cd = Math.max(1.4, 2.8 - stage * 0.15) + Math.random(); enemyFire(e.x + e.face * 6, e.y - 8, px, py - 8, 64, 0) }
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                // snap aim to 8 directions
                const a = Math.round(Math.atan2(dyp, dxp) / (Math.PI / 4)) * (Math.PI / 4)
                e.sub = a
                e.cd -= dt
                if (e.cd <= 0 && Math.abs(dxp) < 150 && !dead) {
                    e.cd = e.kind == E_GUN ? 2.2 : Math.max(1.3, 2.2 - stage * 0.1)
                    const ox = e.x + Math.cos(a) * 9
                    const oy = e.y + Math.sin(a) * 9
                    if (e.kind == E_GUN) { for (let k = -1; k <= 1; k++) enemyFire(ox, oy, px, py - 8, 62, k * 0.25) }
                    else enemyFire(ox, oy, ox + Math.cos(a), oy + Math.sin(a), 70, 0)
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
                        if (e.sub == weapon) wlv = 1
                        else { weapon = e.sub; wlv = 0 }
                        if (e.sub == weapon && wlv) OS.toast("POWER UP!")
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
            spawnT = Math.max(1.4, 3.4 - stage * 0.25) + Math.random()
            const fromBack = stage > 1 && Math.random() < 0.15
            const sxp = fromBack ? camX - 4 : camX + 164
            const top = groundTop(Math.floor(sxp / TS))
            if (top < LH) {
                const e = new En(E_RUNNER, sxp, top * TS)
                e.vx = fromBack ? 46 : -46
                e.awake = true
                ens.push(e)
            }
        }
        podT -= dt
        if (podT <= 0 && camX < bossX - 220) {
            podT = 9 + Math.random() * 5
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
                    if (bk[i] > 0) {
                        if (e.flash <= 0) hitEnemy(e, bd[i])   // laser: pierces, hits each target once per pass
                        if (e.kind == E_CORE || e.kind == E_GUN) { bl[i] = 0; break }
                        continue
                    }
                    bl[i] = 0
                    hitEnemy(e, bd[i])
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
                stageScore = score
                camX = 0
                px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
                for (let i = 0; i < NEB; i++) el[i] = 0
                for (let i = 0; i < NB; i++) bl[i] = 0
                spawnT = 2; podT = 5
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
                brief()
            }
        }
        waveT += dt
    }

    // ---------- drawing ----------
    // sky bands per stage theme: dusk, night, day
    const SKY = hex`0e0305050f0f0e0e07070c0c`
    function brief() { OS.story(BRIEF[(stage - 1) % 4], NAMES, PORT, [15, 4, 1, 15], null, null) }

    function drawWater(t: Image, cx: number) {
        // pits are flooded: animated water where the bottom row is empty
        const tx0 = cx >> 3
        const ox = cx & 7
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            if (tiles[(LH - 1) * LW + wx] != 0) continue
            const x = tx * TS - ox
            t.fillRect(x, 112, TS, 8, 7)
            t.setPixel(x + Math.floor(waveT * 6 + wx * 3) % 8, 112, 1)
        }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        const th = ((stage - 1) % 3) * 4
        t.fillRect(0, 0, 160, 24, SKY[th])
        t.fillRect(0, 24, 160, 14, SKY[th + 1])
        t.fillRect(0, 38, 160, 14, SKY[th + 2])
        t.fillRect(0, 52, 160, 42, SKY[th + 3])
        if (th == 0) t.fillCircle(120, 36, 9, 4)
        else if (th == 4) { t.fillCircle(126, 16, 6, 1); t.fillCircle(129, 14, 5, SKY[th]) }
        else t.fillCircle(30, 14, 7, 4)
        if (th == 4) for (let k = 0; k < 14; k++) t.setPixel((k * 37 + 11) % 160, (k * 23) % 40, 12)
        const f = Math.floor(cx * 0.2) % 160
        t.drawTransparentImage(farImg, -f, 34)
        t.drawTransparentImage(farImg, 160 - f, 34)
        const m = Math.floor(cx * 0.5) % 160
        t.drawTransparentImage(midImg, -m, 50)
        t.drawTransparentImage(midImg, 160 - m, 50)
        t.fillRect(0, 94, 160, 26, 9)
        drawWater(t, cx)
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
            if (e.kind == E_RUNNER) {
                const fr = Math.floor(e.t * 8) % 2
                const im = e.vx > 0 ? e1R[fr] : e1L[fr]
                if (fl) t.fillRect(x - 3, y - 16, 6, 16, 1); else t.drawTransparentImage(im, x - 5, y - 16)
            } else if (e.kind == E_RIFLE) {
                if (fl) t.fillRect(x - 3, y - 16, 6, 16, 1)
                else t.drawTransparentImage(e.face > 0 ? e2R : e2L, x - 5, y - 16)
                const gx = e.face > 0 ? x + 2 : x - 9
                t.fillRect(gx, y - 10, 7, 2, 13)
                t.fillRect(gx + (e.face > 0 ? 5 : 0), y - 11, 2, 1, 15)
            } else if (e.kind == E_TURRET || e.kind == E_GUN) {
                if (fl) t.fillRect(x - 7, y, 14, 8, 1); else t.drawTransparentImage(turretImg, x - 7, y)
                const ax = Math.round(Math.cos(e.sub) * 9)
                const ay = Math.round(Math.sin(e.sub) * 9)
                t.drawLine(x, y + 3, x + ax, y + 3 + ay, 15)
                t.drawLine(x + 1, y + 3, x + 1 + ax, y + 3 + ay, 13)
                t.fillCircle(x, y + 3, 2, fl ? 1 : 12)
                t.setPixel(x, y + 3, 2)
            } else if (e.kind == E_CORE) {
                t.drawTransparentImage(coreImg, x - 8, y - 2)
                const pulse = Math.floor(e.t * 6) % 2
                t.fillCircle(x, y + 9, 5, fl ? 1 : (pulse ? 2 : 3))
                t.fillCircle(x, y + 9, 2, 4)
                t.setPixel(x - 1, y + 8, 1)
            } else if (e.kind == E_POD) {
                t.drawTransparentImage(podImg[Math.floor(e.t * 8) % 2], x - 6, y + 1)
            } else if (e.kind == E_PICK) {
                if (Math.floor(e.t * 6) % 2 == 0 || e.vy == 0) {
                    t.drawTransparentImage(capImg, x - 5, y - 9)
                    t.print(WNAME.charAt(e.sub), x - 2, y - 8, 1, image.font5)
                }
            }
        }
        // player
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) {
            const x = Math.floor(px) - cx
            const y = Math.floor(py)
            if (dead) {
                t.drawTransparentImage(face > 0 ? proneL : proneR, x - 8, y - 4)
            } else if (prone) {
                t.drawTransparentImage(face > 0 ? proneR : proneL, x - 8, y - 4)
                const gx = face > 0 ? x + 6 : x - 13
                t.fillRect(gx, y - 3, 7, 2, 13)
                if (muzzleT > 0) t.fillCircle(face > 0 ? gx + 8 : gx - 1, y - 3, 2, 4)
            } else if (!onGround) {
                t.drawTransparentImage(ball[Math.floor(spin) % 4], x - 5, y - 12)
            } else {
                const fr = Math.abs(vx) > 1 ? 1 + Math.floor(runT * 10) % 3 : 0
                t.drawTransparentImage(face > 0 ? pR[fr] : pL[fr], x - 5, y - 16)
                // rifle follows the aim
                const sx = x + face
                const sy = y - 9
                const ex2 = sx + Math.round(aimX * 9)
                const ey2 = sy + Math.round(aimY * 9)
                t.drawLine(sx, sy, ex2, ey2, 13)
                t.drawLine(sx, sy + 1, ex2, ey2 + 1, 15)
                t.setPixel(sx + Math.round(aimX * 3), sy + Math.round(aimY * 3), 6)
                if (muzzleT > 0) { t.fillCircle(ex2 + Math.round(aimX * 2), ey2 + Math.round(aimY * 2), 2, 4); t.setPixel(ex2 + Math.round(aimX * 2), ey2 + Math.round(aimY * 2), 1) }
            }
        }
        for (let i = 0; i < NB; i++) if (bl[i] > 0) {
            const x = Math.floor(bx[i]) - cx
            const y = Math.floor(by[i])
            if (bk[i] == 1) {
                t.drawLine(x, y, x - Math.round(bvx[i] / 40), y - Math.round(bvy[i] / 40), 7)
                t.drawLine(x, y - wlv, x - Math.round(bvx[i] / 40), y - wlv - Math.round(bvy[i] / 40), 7)
                t.drawLine(x, y, x - Math.round(bvx[i] / 80), y - Math.round(bvy[i] / 80), 1)
            } else if (weapon == 2) { t.fillCircle(x, y, 2, 2); t.setPixel(x, y, 1) }
            else { t.fillRect(x - 1, y - 1, 2, 2, 1); t.setPixel(x - 2, y, 4) }
        }
        for (let i = 0; i < NEB; i++) if (el[i] > 0) { t.fillRect(Math.floor(ex[i]) - cx - 1, Math.floor(ey[i]) - 1, 3, 3, 5); t.setPixel(Math.floor(ex[i]) - cx, Math.floor(ey[i]), 1) }
        for (let i = 0; i < NX; i++) if (xt[i] > 0) {
            const k = 1 - xt[i] / 0.35
            const r = Math.floor(xr[i] * (0.4 + k * 0.6))
            const X = Math.floor(xx[i]) - cx
            const Y = Math.floor(xy[i])
            t.fillCircle(X, Y, r, k < 0.5 ? 4 : 5)
            if (k > 0.3) t.fillCircle(X, Y, Math.floor(r / 2), k > 0.7 ? 3 : 2)
            if (k < 0.4) t.fillCircle(X, Y, Math.max(1, Math.floor(r / 3)), 1)
            if (k > 0.5) for (let d = 0; d < 4; d++) t.setPixel(X + Math.floor(Math.cos(d * 1.6 + xr[i]) * r * 1.4), Y + Math.floor(Math.sin(d * 1.6 + xr[i]) * r * 1.4), 11)
        }
        // HUD: medals = lives, weapon box, stage, score
        for (let i = 0; i < Math.min(lives, 6); i++) t.drawTransparentImage(medal, 3 + i * 6, 2)
        for (let i = 0; i < hp; i++) t.fillRect(3 + i * 5, 10, 4, 3, i == 0 && hp == 1 ? 2 : 7)
        t.fillRect(42, 1, wlv ? 16 : 10, 9, 15)
        t.drawRect(42, 1, wlv ? 16 : 10, 9, wlv ? 5 : 4)
        t.print(WNAME.charAt(weapon) + (wlv ? "+" : ""), 45, 3, 4, image.font5)
        OS.shadow(t, "STAGE " + stage, 62, 3, 1, 15, image.font5)
        OS.shadow(t, "" + score, 156 - ("" + score).length * 6, 3, 1, 15, image.font5)
        if (clearT > 0) {
            t.fillRect(26, 34, 108, 14, 15)
            OS.center(t, "FORTRESS DESTROYED", 38, Math.floor(clearT * 6) % 2 ? 4 : 1, image.font5)
        }
        if (camX >= LW * TS - 161 && clearT <= 0 && !over) OS.center(t, "SHOOT THE CORE!", 22, 2, image.font5)
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 4)
    }

    function newGame() {
        const st = OS.loadState()
        stage = st ? st[0] : 1
        lives = st ? st[1] : 5
        score = st ? st[2] : 0
        nextLife = 20000
        over = false
        isNew = false
        weapon = 0
        wlv = 0
        hp = 3
        dead = false
        best = OS.hiScore(8)
        generate()
        stageScore = score
        camX = 0
        px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
        for (let i = 0; i < NB; i++) bl[i] = 0
        for (let i = 0; i < NEB; i++) el[i] = 0
        spawnT = 2; podT = 4
        clearT = 0
        brief()
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(14)
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), stageScore]
        })
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu(); else onJump() })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c 2 2 2 2 c c c c c c c c c c c c c c c c
c c c c 2 2 2 2 c c c c c c c c c c c c c c c c
c c c c d d d d c c c c c c c c c c c c c c c c
3 3 3 3 d d d d 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 5 5 3 3 3 3 3 3 3 3
3 3 3 3 9 9 9 9 f f f f f f 5 5 3 5 5 3 3 3 3 3
3 3 3 3 9 9 9 9 f f f f f f f 3 3 5 4 4 4 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 2 4 4 3
3 3 3 3 9 9 9 9 3 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 8 8 3 8 8 3 3 3 3 3 3 3 3 3 4 4 4 4 4 3
3 3 3 3 8 8 3 8 8 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
7 7 7 7 8 8 7 8 8 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
        `
    }

    OS.register(8, "IRON STORM", "Run-and-gun commando", "SHOOTER", start, icon,
        "LEFT/RT=RUN;B=JUMP;DOWN+B=DROP THROUGH;A=SHOOT (HOLD);UP=AIM UP;UP+SIDE=AIM DIAGONAL;DOWN=GO PRONE;AIR+DOWN=SHOOT DOWN;PODS=WEAPON DROPS;M=MACHINE GUN;S=SPREAD SHOT;L=PIERCING LASER;SAME GUN=POWERS UP;GOAL=BLAST THE CORE")
}

// ============================================================
//  GAME 8: FIST CLASH - 1-on-1 fighting
//   Left/Right walk (hold AWAY from the opponent to block)
//   Up jump, Down crouch, A punch, B kick
//   Crouch + A low punch, Crouch + B sweep (knockdown), air A/B
//   KI BLAST      Forward + A
//   RISING STRIKE Back + A  (anti-air, invincible start)
//   SUPER         Forward + B when the meter is full
//   COMBOS        keep tapping A while your hits land: jab, jab, kick,
//                 ki blast; press B in the chain for a sweep finisher
//   Pick 1 of 6 fighters; the fights start on a random stage and the
//   stage changes after every fight. Best of 3 rounds, beat 5 rivals.
//
//  Tech: fighters are drawn from ~14 rectangles per pose in two passes
//  (black outline, then colour), so any palette works and memory stays
//  tiny; each stage is pre-rendered once into one image; frame data
//  (startup/active/recovery, hit/hurt boxes) lives in flat tables;
//  specials are one direction + one button, combos cancel a move that
//  connected into the next link of a fixed chain.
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
    const MV_START = hex`320064003200780032003c00c8001400fa00`
    const MV_ACTIVE = hex`500064005000780090019001320018019001`
    const MV_REC = hex`7800dc0078002c01000000005e01c201c201`
    const MV_DMG = hex`06000a0005000900090007000c000e001600`
    const MV_X0 = hex`080008000800060004000400000002000000`
    const MV_X1 = hex`16001b0015001a001400130000000e000000`
    const MV_Y0 = hex`e1ffe8fff2fffaffeeffe8ff0000d2ff0000`
    const MV_Y1 = hex`e7fff1fff9fffffffafff4ff0000f6ff0000`
    const MV_LOW = hex`000000000100010000000000000000000000`
    const MV_AIR = hex`000000000000000001000100000000000000`
    const MV_KD = hex`000000000000010000000000000001000100`
    const MV_STUN = hex`dc004001dc00f40140011801900158025802`
    const MV_PUSH = hex`3200500028003c003c0032005a0028005a00`
    // roster: name, gi, belt, skin, hair, hair style, hp, power %, speed %, ki colour
    const NAMES = ["KAI", "RAZA", "TORA", "LIN", "BRUNO", "KAGE"]
    const GI = hex`010002000400060008000f00`
    const BELT = hex`0f000f000500050005000200`
    const SKIN = hex`0d000e000d000d000e000d00`
    const HAIR = hex`0f000f00050003000e000f00`
    const STYLE = hex`000001000100020003000400`       // 0 short, 1 spiky, 2 ponytail, 3 bald, 4 ninja mask
    const MAXHP = hex`6400640069005a007d007800`
    const POW = hex`64006e0069005a007d007300`
    const SPD = hex`64005f006900780050006e00`
    const KI = hex`090004000500060002000a00`
    const SNAMES = ["ROOFTOP", "DOJO", "TEMPLE", "HARBOR", "RANDOM"]
    const CHAIN = [0, 0, 1, 6]          // tap A while hits land: jab, jab, kick, ki blast

    class Fighter {
        def: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hit: boolean; stun: number
        crouch: boolean; back: boolean; cpu: boolean; wins: number; flash: number; projCd: number; walkT: number
        inDir: number; aiT: number; aiHold: number; meter: number; chain: number
        constructor(def: number, cpu: boolean) {
            this.def = def; this.cpu = cpu; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = OS.rd(MAXHP, def); this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hit = false; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.projCd = 0; this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0; this.chain = 0
        }
    }
    class Ball {
        x: number; y: number; vx: number; owner: Fighter; alive: boolean; big: boolean
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.owner = null; this.alive = false; this.big = false }
    }

    let bg: Image = null
    let p1: Fighter = null
    let p2: Fighter = null
    let balls: Ball[] = []
    let clock: OS.Clock = null
    let ladder = 1
    let round = 1
    let rstate = 0          // 0 intro, 1 fight, 2 ko, 3 match result, 4 game over / champion, 5 select fighter, 6 select stage
    let pick = 0
    let stagePick = 4
    let stage = 0
    let order: number[] = []
    let flashT = 0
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
    let startStage = 0          // first fight's stage; each new rival brings the next one
    let combo = 0               // hits in the current combo (yours)
    let comboT = 0

    // ---------- stages (pre-rendered once per match) ----------
    function skyline(c: number, win: number) {
        let x = 0
        let sd = 7
        while (x < 160) {
            sd = (sd * 37 + 11) % 101
            const w = 10 + sd % 14
            const h = 18 + (sd * 3) % 30
            bg.fillRect(x, 96 - h, w, h, c)
            for (let wy = 96 - h + 3; wy < 92; wy += 5)
                for (let wx = x + 2; wx < x + w - 2; wx += 4)
                    if ((wx * 7 + wy * 3 + sd) % 5 == 0) bg.fillRect(wx, wy, 2, 2, win)
            x += w + 1
        }
    }

    function buildStage(n: number) {
        stage = n
        bg = image.create(160, 120)
        if (n == 0) {                          // city rooftop at sunset
            const bands = hex`0c0c0a0a030304`
            for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 11, 160, 11, bands[i])
            bg.fillCircle(118, 70, 12, 5)
            bg.fillRect(0, 74, 160, 26, 4)
            skyline(15, 5)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 98; y < 120; y += 4) bg.drawLine(0, y, 159, y, 13)
            for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 12, 96, 80 + (k - 4) * 40, 119, 13)
            bg.fillRect(0, 92, 160, 4, 11); bg.fillRect(0, 92, 160, 1, 1)
        } else if (n == 1) {                   // dojo: paper walls, beams, lanterns, wooden floor
            bg.fill(14)
            for (let x = 0; x < 160; x += 40) {
                bg.fillRect(x + 4, 14, 32, 70, 13)
                for (let gx = x + 4; gx < x + 36; gx += 8) bg.drawLine(gx, 14, gx, 83, 11)
                for (let gy = 14; gy < 84; gy += 10) bg.drawLine(x + 4, gy, x + 35, gy, 11)
                bg.fillRect(x, 0, 4, 96, 15)
            }
            bg.fillRect(0, 0, 160, 14, 15); bg.fillRect(0, 10, 160, 2, 14)
            for (let k = 0; k < 3; k++) { const lx = 30 + k * 50; bg.drawLine(lx, 12, lx, 20, 15); bg.fillCircle(lx, 26, 6, 2); bg.fillRect(lx - 6, 25, 13, 1, 4); bg.fillRect(lx - 2, 32, 5, 2, 15) }
            // hanging scroll with brush strokes
            bg.fillRect(70, 30, 20, 46, 1); bg.fillRect(68, 28, 24, 3, 14); bg.fillRect(68, 75, 24, 3, 14)
            bg.fillRect(78, 36, 3, 30, 15); bg.fillRect(74, 40, 11, 2, 15); bg.fillRect(84, 66, 2, 2, 2)
            bg.fillRect(0, 84, 160, 12, 4)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 99; y < 120; y += 5) bg.drawLine(0, y, 159, y, 4)
            for (let k = 0; k < 11; k++) bg.drawLine(80 + (k - 5) * 16, 96, 80 + (k - 5) * 34, 119, 15)
        } else if (n == 2) {                   // temple courtyard at night, cherry trees
            const bands = hex`0f0f0c0c0c0a0a`
            for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 13, 160, 13, bands[i])
            for (let k = 0; k < 24; k++) bg.setPixel((k * 53 + 9) % 160, (k * 29) % 50, 1)
            bg.fillCircle(30, 22, 10, 13); bg.fillCircle(33, 20, 9, 1)
            // pagoda
            for (let k = 0; k < 4; k++) {
                const w = 60 - k * 12
                const y = 80 - k * 16
                bg.fillRect(110 - w / 2, y, w, 4, 15)
                bg.fillRect(110 - w / 2 + 6, y + 4, w - 12, 12, 12)
                bg.fillRect(110 - 3, y + 7, 6, 9, 2)
            }
            bg.fillRect(108, 6, 4, 12, 15)
            for (let k = 0; k < 2; k++) {
                const tx = k == 0 ? 10 : 150
                bg.fillRect(tx - 2, 50, 4, 46, 14)
                for (let j = 0; j < 9; j++) bg.fillCircle(tx + ((j * 7) % 22) - 11, 40 + ((j * 5) % 18), 6, j % 2 ? 3 : 11)
            }
            bg.fillRect(0, 96, 160, 24, 11)
            for (let y = 100; y < 120; y += 6) bg.drawLine(0, y, 159, y, 12)
            for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 14, 96, 80 + (k - 4) * 36, 119, 12)
        } else {                               // harbour by day
            bg.fillRect(0, 0, 160, 50, 9)
            bg.fillRect(0, 30, 160, 20, 1)
            bg.fillCircle(130, 14, 8, 5)
            bg.fillRect(0, 50, 160, 46, 8)
            for (let y = 54; y < 96; y += 5) for (let x = (y * 7) % 12; x < 160; x += 12) bg.fillRect(x, y, 5, 1, 9)
            // ship
            bg.fillRect(20, 58, 60, 10, 2); bg.fillRect(24, 68, 52, 4, 3); bg.fillRect(34, 48, 26, 10, 1)
            bg.fillRect(40, 38, 6, 10, 15); bg.fillRect(52, 40, 4, 8, 15)
            for (let k = 0; k < 5; k++) bg.fillRect(36 + k * 5, 51, 2, 2, 8)
            // crates + crane
            bg.fillRect(120, 70, 18, 16, 14); bg.drawRect(120, 70, 18, 16, 15)
            bg.fillRect(146, 30, 3, 66, 4); bg.fillRect(110, 30, 40, 3, 4)
            bg.fillRect(0, 86, 160, 10, 14)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 96; y < 120; y += 4) bg.drawLine(0, y, 159, y, 15)
            for (let x = 0; x < 160; x += 20) bg.fillRect(x, 86, 3, 34, 15)
        }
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
        p2 = new Fighter(order[ladder - 1], true)
        p1.wins = 0
        p1.meter = 0
        round = 1
        buildStage((startStage + ladder - 1) % 4)
        resetRound()
    }
    function buildOrder() {
        // everyone but you, KAGE (or BRUNO if you are KAGE) saved for last
        order = []
        const boss = pick == 5 ? 4 : 5
        for (let i = 0; i < 6; i++) if (i != pick && i != boss) order.push(i)
        order.push(boss)
    }
    function beginRun() {
        startStage = randint(0, 3)
        p1 = new Fighter(pick, false)
        buildOrder()
        newMatch()
    }
    function newGame() {
        ladder = 1
        score = 0
        isNew = false
        champion = false
        best = OS.hiScore(7)
        rstate = 5
        buildStage(0)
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
            if (ladder > order.length) { champion = true; finish(); OS.clearSave() }
            else {
                newMatch()
                OS.saveLabel = NAMES[pick] + " " + ladder + "/5"
                OS.save(true)
            }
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
        if (m == 8) { f.meter = 0; flashT = 0.5; music.powerUp.play() }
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
            if (m == 6 || m == 8) tgt.hp = Math.max(1, tgt.hp - (m == 8 ? 5 : 2))
            tgt.meter = Math.min(100, tgt.meter + 3)
            OS.blip(400, 20)
        } else {
            const base = Math.ceil(OS.rd(MV_DMG, m) * OS.rd(POW, att.def) / 100)
            const scaled = tgt.state == ST_HIT ? Math.ceil(base * 0.8) : base
            att.meter = Math.min(100, att.meter + 9)
            tgt.meter = Math.min(100, tgt.meter + 6)
            tgt.hp = Math.max(0, tgt.hp - scaled)
            tgt.flash = 0.1
            tgt.stun = OS.rdf(MV_STUN, m)
            tgt.move = -1
            if (att == p1) {
                score += scaled * 10
                combo = comboT > 0 ? combo + 1 : 1
                comboT = 1.2
                if (combo >= 2) score += combo * 50
            }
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
        if (f.state != ST_ATTACK || f.hit || f.move == 6 || f.move == 8) return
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
            const sp = (f.inDir > 0 ? 52 : 42) * OS.rd(SPD, f.def) / 100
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
            if ((m == 6 || m == 8) && f.t >= OS.rdf(MV_START, m) && f.projCd <= 0) {
                for (const b of balls) if (!b.alive) {
                    b.alive = true; b.owner = f; b.x = f.x + f.face * 14; b.y = f.y - 26; b.vx = f.face * (m == 8 ? 120 : 95); b.big = m == 8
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
    function playerInput() {
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const u = controller.up.isPressed()
        const dn = controller.down.isPressed()
        let h = (r ? 1 : 0) - (l ? 1 : 0)
        const fwd = h * p1.face
        p1.inDir = fwd
        p1.back = fwd < 0
        p1.crouch = dn && p1.state != ST_JUMP && p1.y >= FLOOR - 0.5
        if (rstate != 1) { aEdge = false; bEdge = false; upEdge = false; return }
        // combo: a move that connected can be cancelled into the next link of the chain
        if (p1.state == ST_ATTACK && p1.hit && p1.move <= 2 && p1.chain < 3 && (aEdge || bEdge)) {
            p1.chain++
            startMove(p1, aEdge ? CHAIN[p1.chain] : 3)
            if (bEdge) p1.chain = 3
            aEdge = false; bEdge = false; upEdge = false
            return
        }
        if (canAct(p1)) {
            const air = p1.y < FLOOR - 0.5
            p1.chain = 0
            if (aEdge) {
                if (!air && fwd < 0) startMove(p1, 7)                 // Back + A: rising strike
                else if (!air && fwd > 0) startMove(p1, 6)            // Forward + A: ki blast
                else startMove(p1, air ? 5 : (p1.crouch ? 2 : 0))
            } else if (bEdge) {
                if (!air && fwd > 0 && p1.meter >= 100) startMove(p1, 8)   // Forward + B, meter full: super
                else startMove(p1, air ? 4 : (p1.crouch ? 3 : 1))
            }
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
        const lv = Math.min(4, ladder)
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
        if (f.meter >= 100 && dx > 40 && r < 0.4) { startMove(f, 8); return }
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
        if (rstate >= 5) return
        if (flashT > 0) { flashT -= dt; dt *= 0.25 }               // super flash: the world slows
        if (rstate == 2) dt *= rT > 1.6 ? 0.3 : 1         // slow-motion on the deciding hit
        if (shake > 0) shake -= dt
        if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0 }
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
                if (o != b && o.alive && o.owner != b.owner && Math.abs(o.x - b.x) < 8) {
                    o.alive = o.big && !b.big
                    b.alive = b.big && !o.big
                    sparkX = b.x; sparkY = b.y; sparkT = 0.15
                }
            }
            if (!b.alive) continue
            const t = b.owner == p1 ? p2 : p1
            if (rstate == 1 && !invincible(t) && Math.abs(t.x - b.x) < (b.big ? 14 : 10) && (b.big || b.y > t.y - (t.crouch ? 20 : 36))) {
                b.alive = false
                applyHit(b.owner, t, b.big ? 8 : 6, b.x, b.y)
            }
        }
    }

    // ---------- drawing ----------
    let sx = 0
    let pass = 0
    function R(t: Image, f: Fighter, dx: number, dy: number, w: number, h: number, c: number) {
        const x = Math.floor(f.face > 0 ? f.x + dx : f.x - dx - w) + sx
        const y = Math.floor(f.y + dy)
        if (pass == 0) t.fillRect(x - 1, y - 1, w + 2, h + 2, 15)      // outline pass
        else t.fillRect(x, y, w, h, c)
    }

    // a fixed group of body parts: (dx + 64, dy + 64, w, h, colour slot) per part
    let cols: number[] = []
    function P(t: Image, f: Fighter, b: Buffer, ox: number, oy: number) {
        for (let i = 0; i < b.length; i += 5) R(t, f, b[i] - 64 + ox, b[i + 1] - 64 + oy, b[i + 2], b[i + 3], cols[b[i + 4]])
    }

    function drawFighter(t: Image, f: Fighter) {
        const gi = f.flash > 0 ? 1 : OS.rd(GI, f.def)
        const belt = OS.rd(BELT, f.def)
        const skin = f.flash > 0 ? 1 : OS.rd(SKIN, f.def)
        const hair = OS.rd(HAIR, f.def)
        const style = OS.rd(STYLE, f.def)
        const pants = gi == 15 ? 12 : (f.def == 4 ? 8 : gi)
        const wide = f.def == 4 ? 2 : 0
        cols = [gi, pants, skin, hair, belt, 15, 12, 1]
        // shadow
        if (pass == 0) t.fillRect(Math.floor(f.x) - 9 + sx, FLOOR, 18, 2, 15)
        if (f.state == ST_KO || (f.state == ST_DOWN && f.y >= FLOOR - 2 && f.vy == 0)) {
            P(t, f, hex`303a180500463b0e040129390707022839030703`, 0, 0)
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
            P(t, f, hex`3b330507014131050701`, 0, 0)
            if (m == 4 && active) { P(t, f, hex`42330d04014f32050402`, 0, 0) }
        } else if (crouch) {
            P(t, f, hex`39370609014137060901`, 0, 0)
            if (m == 3 && active) { P(t, f, hex`423c120401543b040402`, 0, 0) }
        } else if (m == 1) {
            R(t, f, -5, -14, 4, 14, pants)
            if (active) { P(t, f, hex`402a1205015229060502`, 0, 0) }
            else R(t, f, 1, -16, 8, 5, pants)
        } else {
            const st = f.inDir != 0 && f.state == ST_IDLE ? Math.floor(f.walkT * 8) % 2 * 3 - 1 : 0
            R(t, f, -6 - st, -14, 4, 14, pants); R(t, f, 2 + st, -14, 4, 14, pants)
            R(t, f, -7 - st, -2, 5, 2, skin); R(t, f, 2 + st, -2, 5, 2, skin)
        }
        // torso, belt, head
        const ty = -28 + top + bob
        R(t, f, -6 + lean - wide, ty, 12 + wide * 2, 14, f.def == 4 ? skin : gi)
        if (f.def == 4) R(t, f, -6 + lean - wide, ty + 8, 12 + wide * 2, 6, gi)        // wrestler: bare chest
        else if (f.def != 5) R(t, f, -1 + lean, ty, 4, 6, skin)                       // open gi collar
        if (f.def == 2 && pass == 1) P(t, f, hex`3b4302010542460201053d49020105`, lean, ty)   // tiger stripes
        R(t, f, -6 + lean - wide, ty + 12, 12 + wide * 2, 2, belt)
        R(t, f, -3 + lean * 2, ty - 8, 7, 8, skin)
        const hx = lean * 2
        if (style == 0) { P(t, f, hex`3c370803033c37020603`, hx, ty) }
        else if (style == 1) { P(t, f, hex`3b360903033c3402020340340202033b38020503`, hx, ty) }
        else if (style == 2) { P(t, f, hex`3c370803033938040303373a030803`, hx, ty) }
        else if (style == 4) { P(t, f, hex`3c370804053c3c080406`, hx, ty) }
        if (style != 4 && f.def != 4 && pass == 1) { R(t, f, -4 + hx, ty - 7, 8, 1, belt == 15 ? 2 : belt); R(t, f, -6 + hx - (Math.floor(control.millis() / 200) % 2), ty - 7, 2, 1, belt == 15 ? 2 : belt) }   // headband
        if (pass == 1) R(t, f, 2 + hx, ty - 5, 1, 1, style == 4 ? 1 : 15)
        // arms
        if (f.state == ST_BLOCK || (f.back && f.state == ST_IDLE && f.stun > 0)) {
            P(t, f, hex`4441040300463d030c02`, 0, ty)
        } else if (m == 0 || m == 2 || m == 5) {
            if (active) {
                const ay = m == 5 ? ty + 6 : ty + 1
                R(t, f, 4, ay, 12, 3, gi); R(t, f, 16, ay - 1, 5, 5, skin)
            } else { P(t, f, hex`42410403004540030402`, 0, ty) }
            R(t, f, -4, ty + 3, 4, 3, gi)
        } else if (m == 6) {
            P(t, f, hex`44420a04004e41040602`, 0, ty)
        } else if (m == 7) {
            P(t, f, hex`4230031000412b050502`, 0, ty)
        } else if (f.state == ST_WIN) {
            P(t, f, hex`4134030d004030050402`, 0, ty)
        } else if (f.state == ST_HIT || f.state == ST_DOWN) {
            P(t, f, hex`3740050300443e050300`, 0, ty)
        } else {
            P(t, f, hex`3e430403004140030402`, 0, ty)
            P(t, f, hex`4441040300473e030502`, 0, ty)
        }
    }

    function bar(t: Image, x: number, f: Fighter, right: boolean) {
        const w = 66
        const max = OS.rd(MAXHP, f.def)
        const hpW = Math.floor(w * f.hp / max)
        const dW = Math.floor(w * f.disp / max)
        t.fillRect(x - 1, 3, w + 2, 8, 1)
        t.fillRect(x, 4, w, 6, 15)
        const hc = f.hp < max * 0.25 && Math.floor(control.millis() / 150) % 2 == 0 ? 4 : 5
        const hx = right ? x + w - hpW : x
        t.fillRect(right ? x + w - dW : x, 4, dW, 6, 2); t.fillRect(hx, 4, hpW, 6, hc); t.fillRect(hx, 4, hpW, 1, 1)
        const nm = NAMES[f.def]
        OS.shadow(t, nm, right ? x + w - nm.length * 6 : x, 13, 1, 15, image.font5)
        for (let i = 0; i < f.wins; i++) t.fillRect(right ? x + w - 6 - i * 6 - nm.length * 6 - 2 : x + nm.length * 6 + 3 + i * 6, 13, 4, 4, 5)
        // super meter
        const mw = Math.floor(40 * f.meter / 100)
        const my = 113
        const mx = right ? 116 : 4
        t.fillRect(mx - 1, my - 1, 42, 5, 15)
        const full = f.meter >= 100
        const mc = full ? (Math.floor(control.millis() / 120) % 2 == 0 ? 9 : 1) : 8
        t.fillRect(right ? mx + 40 - mw : mx, my, mw, 3, mc)
        if (full) t.print("SUPER", right ? mx - 32 : mx + 44, my - 1, 9, image.font5)
    }

    function render(t: Image) {
        if (rstate == 5) { renderPick(t); return }
        sx = shake > 0 ? randint(-2, 2) : 0
        t.drawImage(bg, sx, 0)
        if (sx != 0) t.fillRect(sx > 0 ? 0 : 158, 0, 2, 120, 15)
        if (stage == 2) {                     // falling cherry blossoms
            const ms = control.millis()
            for (let k = 0; k < 10; k++) t.setPixel((k * 37 + Math.idiv(ms, 40 + k * 3)) % 160, (k * 23 + Math.idiv(ms, 25 + k)) % 100, 3)
        }
        if (flashT > 0) t.fillRect(0, 20, 160, 76, Math.floor(flashT * 20) % 2 == 0 ? 12 : 15)
        for (pass = 0; pass < 2; pass++) { drawFighter(t, p2); drawFighter(t, p1) }
        for (const b of balls) if (b.alive) {
            const x = Math.floor(b.x) + sx
            const y = Math.floor(b.y)
            const kc = OS.rd(KI, b.owner.def)
            const r = b.big ? 8 : 4
            t.fillCircle(x - OS.sgn(b.vx) * (r + 1), y, r >> 1, kc)
            t.fillCircle(x - OS.sgn(b.vx) * (r + 4), y, r >> 2, kc)
            t.fillCircle(x, y, r, kc)
            t.fillCircle(x, y, r >> 1, 1)
        }
        if (sparkT > 0) {
            const x = Math.floor(sparkX) + sx
            const y = Math.floor(sparkY)
            t.drawLine(x - 5, y, x + 5, y, 5); t.drawLine(x, y - 5, x, y + 5, 5)
            t.drawLine(x - 3, y - 3, x + 3, y + 3, 1); t.drawLine(x - 3, y + 3, x + 3, y - 3, 1)
        }
        bar(t, 4, p1, false)
        bar(t, 90, p2, true)
        if (combo >= 2 && comboT > 0) {
            const cs = combo + " HITS!"
            t.print(cs, 4, 30, Math.floor(comboT * 10) % 2 == 0 ? 5 : 4, image.font8)
        }
        const ts = "" + Math.ceil(timer)
        t.fillRect(72, 2, 16, 11, 15)
        t.print(ts, 80 - ts.length * 3, 4, timer < 10 ? 2 : 1, image.font5)
        t.print("" + score, 80 - ("" + score).length * 3, 20, 5, image.font5)
        if (banner != "") {
            t.fillRect(0, 44, 160, 14, 15)
            OS.center(t, banner, 47, banner == "FIGHT!" ? 2 : 5, image.font8)
        }
        if (rstate == 0 && round == 1) {
            OS.center(t, NAMES[p1.def] + " VS " + NAMES[p2.def] + "  (" + ladder + "/" + order.length + ")", 62, 1, image.font5)
            OS.center(t, SNAMES[stage], 71, 5, image.font5)
            if (ladder == 1) OS.center(t, "MENU: MOVE LIST", 80, 9, image.font5)
        }
        if (rstate == 4) OS.endCard(t, champion ? "CHAMPION!" : "DEFEATED", score, best, isNew, 15, 1, 5)
    }

    // ---------- fighter / stage select ----------
    function renderPick(t: Image) {
        t.drawImage(bg, 0, 0)
        t.fillRect(0, 0, 160, 12, 15)
        OS.center(t, "CHOOSE YOUR FIGHTER", 3, 5, image.font5)
        for (let i = 0; i < 6; i++) {
            const x = 8 + (i % 3) * 30
            const y = 16 + Math.idiv(i, 3) * 32
            const on = i == pick
            t.fillRect(x - 2, y - 2, 28, 30, on ? 5 : 12)
            t.fillRect(x, y, 24, 26, on ? 8 : 15)
            // a tile in the fighter's colours with their initial
            t.fillRect(x + 3, y + 3, 18, 20, OS.rd(GI, i) == 15 ? 12 : OS.rd(GI, i))
            t.fillRect(x + 6, y + 6, 12, 8, OS.rd(SKIN, i))
            OS.shadow(t, NAMES[i].charAt(0), x + 8, y + 14, 1, 15, image.font8)
        }
        const px = 104
        t.fillRect(px - 4, 14, 58, 60, 15)
        OS.shadow(t, NAMES[pick], px, 18, 5, 12, image.font8)
        t.print("POWER", px, 32, 1, image.font5); OS.bar(t, px, 39, 52, 4, (OS.rd(POW, pick) - 80) / 50, 2, 12, 11)
        t.print("SPEED", px, 46, 1, image.font5); OS.bar(t, px, 53, 52, 4, (OS.rd(SPD, pick) - 70) / 60, 7, 12, 11)
        t.print("HEALTH", px, 60, 1, image.font5); OS.bar(t, px, 67, 52, 4, (OS.rd(MAXHP, pick) - 80) / 50, 5, 12, 11)
        t.fillCircle(px + 46, 22, 4, OS.rd(KI, pick)); t.fillCircle(px + 46, 22, 2, 1)
        // the chosen fighter strikes a pose on the stage
        const f = p1
        if (f) {
            f.def = pick; f.x = 130; f.y = 119; f.face = -1; f.state = ST_WIN; f.flash = 0
            for (pass = 0; pass < 2; pass++) drawFighter(t, f)
        }
        t.fillRect(0, 84, 96, 36, 15)
        t.print("D-PAD: CHOOSE", 4, 90, 1, image.font5)
        t.print("A: NEXT", 4, 100, 5, image.font5)
        t.print("B: BIT-OS", 4, 110, 11, image.font5)
    }

    function selKey(dx: number, dy: number) {
        if (rstate == 5) {
            const c = pick % 3
            const r = Math.idiv(pick, 3)
            pick = ((r + dy + 2) % 2) * 3 + (c + dx + 3) % 3
            OS.blip(880, 20)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        for (let i = 0; i < 4; i++) balls.push(new Ball())
        p1 = new Fighter(0, false)
        newGame()
        const st = OS.loadState()
        if (st && st.length >= 4) {
            pick = st[0]; stagePick = st[1]; ladder = st[2]; score = st[3]
            beginRun()
        }
        OS.onSave(function () {
            if (rstate >= 5) return null
            OS.saveLabel = NAMES[pick] + " " + ladder + "/5"
            return [pick, stagePick, ladder, score]
        })
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate == 4) newGame()
            else if (rstate == 5) { music.powerUp.play(); beginRun() }
            else aEdge = true
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate == 4) OS.toMenu()
            else if (rstate == 5) OS.toMenu()
            else bEdge = true
        })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { selKey(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { selKey(1, 0) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { selKey(0, 1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate >= 5) selKey(0, -1); else upEdge = true })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a f f f f a a a a a a a a f f f f a a a a
a a a a f f f f a a a a a a a a f f f f a a a a
a a a a d d d d a a a a a 5 a 5 e e e e a a a a
a a a a d d d d a a a a a a 5 a e e e e a a a a
a a a a d d d d a a a a a 5 a 5 e e e e a a a a
a a a 1 1 1 1 1 a a a a d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 1 1 1 1 d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 1 1 1 1 d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 a a 1 1 a a a a a a 2 2 a a 2 2 a a a
a a a 1 1 a a 1 1 a a a a a a 2 2 a a 2 2 a a a
e e e 1 1 e e 1 1 e e e e e e 2 2 e e 2 2 e e e
e e e 1 1 e e 1 1 e e e e e e 2 2 e e 2 2 e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
        `
    }

    OS.register(7, "FIST CLASH", "6 fighters, 4 stages", "FIGHT", start, icon,
        "LEFT/RT=WALK;AWAY=BLOCK;UP=JUMP;DOWN=CROUCH;A=PUNCH;B=KICK;FWD+A=KI BLAST;BACK+A=RISING STRIKE;FWD+B=SUPER (FULL);TAP A ON HIT=COMBO;B IN CHAIN=SWEEP;DOWN+A=LOW PUNCH;DOWN+B=SWEEP;AIR A/B=JUMP ATTACKS;HITS=FILL SUPER")
}

// ============================================================
OS.volume("VOLUME 2: ARCADE")
OS.boot()
