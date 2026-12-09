// ============================================================
//  CYTRON-RETRO  (BIT-OS 4)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 2: ARCADE
//   CITY HEIST   open-world crime
//   IRON STORM   run-and-gun
//   DASH RUSH    high-speed runner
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
        if (stFrames == 0) { stFrames = 1; game.onUpdate(storyTick) }   // hooked on first use only
    }
    export function storyPending(): boolean { return stQ != null }
    function storyTick() {
        stFrames++
        if (!stQ || stFrames < 4 || menuOn) return
        const l = stQ
        const d = stDone
        stQ = null
        if (stPal) image.setPalette(stPal)
        talk(l, stNames, stFaces, stCol, function () {
            if (gamePal) image.setPalette(gamePal)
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
        scene.createRenderable(0, function (t: Image, c: scene.Camera) {
            if (!tkLines) return
            tkN += 1.5                                  // typewriter
            t.drawImage(tkBg, 0, 0)
            t.fillRect(0, 80, 160, 40, tkCol[0])
            t.drawRect(2, 82, 156, 36, tkCol[1])
            t.fillRect(5, 86, 28, 28, 15)
            t.drawImage(tkFaces[tkWho], 7, 88)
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
    let mvKeys: string[] = []
    let mvActs: string[] = []
    let mvScroll = 0
    function loadMoves(g: Game) {
        mvKeys = []
        mvActs = []
        const parts = g.moves.split(";")
        for (let p of parts) {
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
            if (i & 1) t.fillRect(10, y - 2, 140, 9, 12)
            t.print(mvKeys[k], 13, y, 5, image.font5)
            t.print(mvActs[k], 60, y, 1, image.font5)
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
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) tView = 0; else toMenu()
        })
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
//  GAME 7: CITY HEIST - top-down open-world crime (Vice City style)
//   ON FOOT  D-pad walk, A attack with the weapon in your hand,
//            tap B steal / enter the nearest car, hold B swap weapon
//   IN A CAR (DIRECT steering, default) press the direction you want
//            to go - the car turns and drives that way; press the
//            opposite way to reverse. A drive-by shot, hold B handbrake
//            (drift), tap B when slow to get out.
//            (TANK steering in the MENU: Up gas, Down brake, L/R turn)
//   Deliver stolen cars to the pink garage for cash. Crimes raise your
//   WANTED stars (1-5). Lose the cops, then walk into the cassette at
//   the safehouse to save. Clock, radar, weapon icon, money: VC HUD.
//
//  Tech: 42x42 tile city in a Buffer (seeded, so saves rebuild it);
//  cars pre-rotated to 16 angles at load; player and police cars use
//  a grip/drift model; traffic follows lanes with a tiny grid rule;
//  police share one BFS flow field rebuilt 3x a second; the radar is
//  one pre-drawn 42x42 image.
// ============================================================
namespace Heist {
    const PAL = hex`000000ffffffe03030801818ffe04040e0ff70c8ff70e0603a9a401a6a2a505058303038a0a0a8ff70c8e8c898101010`
    // 1 white | 2 red | 3 dark red | 4 yellow | 5 cyan | 6 sky blue | 7 money green | 8 grass
    // 9 dark green | 10 asphalt | 11 dark grey | 12 light grey | 13 VC pink | 14 sand | 15 black
    const MW = 42
    const MH = 42
    const TS = 8
    const WPX = MW * TS
    const NK = 5                    // roads at k*64 px, k = 0..NK
    const T_ROAD = 0
    const T_SIDE = 1
    const T_GRASS = 2
    const T_TREE = 3                // >= 3 is solid
    const T_BLD = 4
    const DIRX = [1, 0, -1, 0]      // E S W N
    const DIRY = [0, 1, 0, -1]
    const DIRANG = [0, Math.PI / 2, Math.PI, -Math.PI / 2]
    const CIV_SPEED = 34
    const CAR_MAX = 100
    const COP_MAX = 92
    const MAX_CIV_CARS = 9
    const MAX_PEDS = 10
    const CAR_NAMES = ["STALLION", "INFERNUS", "CHEETAH", "SENTINEL", "VOODOO", "POLICE"]
    // weapons: fist, pistol, uzi, shotgun
    const W_NAME = ["FIST", "PISTOL", "UZI", "SHOTGUN"]
    const W_CD = [0.35, 0.3, 0.09, 0.8]
    const W_RANGE = [11, 110, 100, 70]
    const W_MAXAMMO = [0, 120, 300, 40]

    class Car {
        x: number; y: number; vx: number; vy: number; ang: number; spd: number; col: number; hp: number
        driver: number              // 0 empty, 1 civilian, 2 player, 3 police
        dir: number; nextDir: number; inInter: boolean; stuckT: number; revT: number; deployT: number; dead: boolean
        constructor(x: number, y: number, dir: number, col: number, driver: number) {
            this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.dir = dir; this.ang = DIRANG[dir]; this.spd = 0; this.col = col
            this.hp = 100; this.driver = driver; this.nextDir = -1; this.inInter = false
            this.stuckT = 0; this.revT = 0; this.deployT = 0; this.dead = false
        }
    }
    class Ped {
        x: number; y: number; vx: number; vy: number; t: number; cop: boolean; col: number
        alive: boolean; deadT: number; flee: number; shootT: number; anim: number
        constructor(x: number, y: number, cop: boolean, col: number) {
            this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.cop = cop; this.col = col
            this.alive = true; this.deadT = 0; this.flee = 0; this.shootT = 1; this.anim = Math.random()
        }
    }
    class Part {
        x: number; y: number; vx: number; vy: number; life: number; c: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0; this.c = 2 }
    }
    // pickups lying in the world: 0 cash, 1 pistol, 2 uzi, 3 shotgun, 4 armor, 5 health, 6 safehouse cassette
    class Pick {
        x: number; y: number; kind: number; v: number; respawn: number; t: number
        constructor(x: number, y: number, kind: number, v: number) { this.x = x; this.y = y; this.kind = kind; this.v = v; this.respawn = 0; this.t = 0 }
    }

    let map: Buffer = null
    let vis: Buffer = null
    let flow: Buffer = null
    let queue: number[] = []
    let tileImgs: Image[] = []
    let carImgs: Image[] = []       // [col*16 + angle]
    let shadowImgs: Image[] = []    // [angle]
    let wreckImg: Image = null
    let pedImgs: Image[] = []       // [col*2 + frame], col 5 = cop, col 6 = player
    let deadImg: Image = null
    let starOn: Image = null
    let starOff: Image = null
    let pickImgs: Image[] = []
    let radar: Image = null
    let heart: Image = null
    let cars: Car[] = []
    let peds: Ped[] = []
    let parts: Part[] = []
    let picks: Pick[] = []
    let clock: OS.Clock = null
    let seed = 1
    let rng = 1

    // player
    let px = 0
    let py = 0
    let fx = 0
    let fy = 1
    let hp = 100
    let armor = 0
    let car: Car = null
    let money = 0
    let deliveries = 0
    let heat = 0
    let seenT = 0
    let bustT = 0
    let fireCd = 0
    let tracerT = 0
    let trX = 0
    let trY = 0
    let trN = 1
    let trXs: number[] = [0, 0, 0, 0, 0]
    let trYs: number[] = [0, 0, 0, 0, 0]
    let hurtT = 0
    let starFlash = 0
    let walkT = 0
    let shake = 0
    let weapon = 1
    let owned = 3                   // bits: fist + pistol
    let ammo = [0, 40, 0, 0]
    let bHeld = 0
    let bDone = false
    let direct = true               // DIRECT steering (press where you want to go)
    let radarOn = true
    let gameMin = 9 * 60            // in-game clock (minutes)
    let palPhase = -1
    let pals: Buffer[] = []
    // world
    let camX = 0
    let camY = 0
    let flowT = 0
    let spawnT = 0
    let goalX = 0
    let goalY = 0
    let msg = ""
    let msgT = 0
    let carName = ""
    let carNameT = 0
    let state = 0                   // 0 play, 1 wasted, 2 busted
    let stateT = 0
    let best = 0
    let spawnX = 0
    let spawnY = 0
    let saveX = 0
    let saveY = 0
    let lastSaveT = 0

    function rnd(): number {
        rng = (rng * 1103515245 + 12345) & 0x7fffffff
        return (rng >> 8) / 8388608
    }

    // ---------- art ----------
    function tile(base: number, spk: number, sd: number): Image {
        const m = image.create(TS, TS)
        m.fill(base)
        for (let i = 0; i < 6; i++) m.setPixel((sd * 7 + i * 13) % 8, (sd * 3 + i * 5) % 8, spk)
        return m
    }

    function tint(base: Buffer, r: number, g: number, b: number, amt: number): Buffer {
        const out = Buffer.create(48)
        for (let i = 0; i < 48; i++) {
            const c = Math.idiv(i, 3)
            const v = base[i]
            if (c == 1 || c == 4 || c == 15 || c == 7) { out[i] = v; continue }     // HUD colours stay readable
            const k = i % 3
            const tgt = k == 0 ? r : (k == 1 ? g : b)
            out[i] = Math.floor(v + (tgt - v) * amt)
        }
        return out
    }

    function buildArt() {
        // tile art indices: 0 road, 1-4 lane dashes, 5 sidewalk, 6 grass, 7 palm, 8.. buildings (3 roofs x top/mid/bottom), 17 pool roof
        const road = tile(10, 11, 1)
        tileImgs = [road]
        for (let v = 0; v < 4; v++) {
            const m = road.clone()
            for (let k = 0; k < 8; k += 4) {
                if (v == 0) m.fillRect(7, k, 1, 2, 4)
                else if (v == 1) m.fillRect(0, k, 1, 2, 4)
                else if (v == 2) m.fillRect(k, 7, 2, 1, 1)
                else m.fillRect(k, 0, 2, 1, 1)
            }
            tileImgs.push(m)
        }
        const side = image.create(TS, TS)
        side.fill(12)
        side.drawLine(0, 0, 7, 0, 14); side.drawLine(0, 0, 0, 7, 14)
        side.setPixel(4, 4, 14)
        tileImgs.push(side)
        tileImgs.push(tile(8, 9, 2))
        // palm tree seen from above
        const palm = tile(8, 9, 3)
        for (let k = 0; k < 6; k++) {
            const a = k * 1.047 + 0.3
            palm.drawLine(4, 4, 4 + Math.round(Math.cos(a) * 4), 4 + Math.round(Math.sin(a) * 4), k % 2 ? 9 : 8)
        }
        palm.fillRect(3, 3, 2, 2, 14)
        tileImgs.push(palm)
        const roofs = [13, 6, 14]
        for (let r = 0; r < 3; r++)
            for (let part = 0; part < 3; part++) {
                const m = image.create(TS, TS)
                m.fill(roofs[r])
                if (part == 0) m.fillRect(0, 0, 8, 2, 1)               // lit edge
                if (part == 2) { m.fillRect(0, 5, 8, 3, 11); m.fillRect(1, 6, 2, 1, 6); m.fillRect(5, 6, 2, 1, 6) }   // facade with windows
                if (part == 1 && r != 1) { m.fillRect(2, 2, 3, 3, 12); m.setPixel(3, 3, 11) }   // AC unit
                tileImgs.push(m)
            }
        const pool = image.create(TS, TS)
        pool.fill(14); pool.fillRect(1, 1, 6, 6, 5); pool.fillRect(2, 2, 3, 1, 1)
        tileImgs.push(pool)

        // cars: draw one facing east, rotate into 16 images per colour (+ one shadow set)
        const bodies = [2, 13, 4, 12, 5, 1]          // last = police
        carImgs = []
        for (let c = 0; c <= bodies.length; c++) {
            const b = image.create(12, 12)
            const shadowSet = c == bodies.length
            if (shadowSet) b.fillRect(1, 3, 10, 6, 15)
            else {
                b.fillRect(1, 3, 10, 6, bodies[c])
                b.fillRect(1, 3, 10, 1, c == 5 ? 12 : 1)        // highlight
                b.fillRect(4, 4, 4, 4, c == 5 ? 15 : 11)        // roof (police: black)
                b.fillRect(7, 4, 1, 4, 6)                       // windscreen
                b.fillRect(4, 4, 1, 4, 6)                       // rear window
                b.setPixel(10, 3, 4); b.setPixel(10, 8, 4)      // headlights
                b.setPixel(1, 3, 3); b.setPixel(1, 8, 3)        // tail lights
                if (c == 5) { b.setPixel(5, 4, 2); b.setPixel(5, 7, 5) }   // light bar
            }
            for (let k = 0; k < 16; k++) {
                const a = k * Math.PI / 8
                const ca = Math.cos(a)
                const sa = Math.sin(a)
                const m = image.create(12, 12)
                for (let y = 0; y < 12; y++)
                    for (let x = 0; x < 12; x++) {
                        const dx = x - 5.5
                        const dy = y - 5.5
                        const sx = Math.round(ca * dx + sa * dy + 5.5)
                        const sy = Math.round(-sa * dx + ca * dy + 5.5)
                        if (sx >= 0 && sy >= 0 && sx < 12 && sy < 12) {
                            const v = b.getPixel(sx, sy)
                            if (v) m.setPixel(x, y, v)
                        }
                    }
                if (shadowSet) shadowImgs.push(m); else carImgs.push(m)
            }
        }
        wreckImg = image.create(12, 12)
        wreckImg.fillRect(1, 3, 10, 6, 11); wreckImg.fillRect(3, 4, 5, 4, 15); wreckImg.setPixel(5, 5, 4); wreckImg.setPixel(7, 6, 2)

        const shirts = ["2", "d", "5", "4", "6", "7", "1"]
        const hair = ["f", "e", "f", "b", "f", "f", "f"]
        pedImgs = []
        for (let i = 0; i < shirts.length; i++) {
            const s = i == 6 ? "d" : shirts[i]                 // player: pink Vice City shirt
            const h = i == 5 ? "b" : hair[i]
            for (let f = 0; f < 2; f++) {
                const rows = [
                    ".ffff.",
                    "f" + h + h + h + h + "f",
                    s + s + h + h + s + s,
                    s + s + s + s + s + s,
                    "f" + s + s + s + s + "f",
                    f == 0 ? "e....e" : ".e..e."]
                pedImgs.push(OS.pic(rows))
            }
        }
        deadImg = OS.pic(["..22..", ".2332.", "223322", ".2.32."])
        starOn = OS.pic(["...4...", "..444..", "4444444", ".44444.", ".44.44.", "4.....4"])
        starOff = OS.pic(["...b...", "..b.b..", "bb...bb", ".b...b.", ".b.b.b.", "b.....b"])
        heart = OS.pic([".dd.dd.", "ddddddd", "ddddddd", ".ddddd.", "..ddd..", "...d..."])
        pickImgs = [
            OS.pic(["77777", "71417", "77777"]),
            OS.pic(["bbbbbb", "bbbbbb", "...bb.", "...bb."]),
            OS.pic(["bbbbbbb", "b.bbbbb", "...bb..", "...b..."]),
            OS.pic(["eeebbbbb", "eebbbbbb", "ee......"]),
            OS.pic(["56665", "66666", "66666", ".666.", "..6.."]),
            OS.pic(["11111", "11211", "12221", "11211", "11111"]),
            OS.pic(["dddddd", "d1dd1d", "dddddd", "d.11.d"])
        ]
        for (let i = 0; i < 40; i++) parts.push(new Part())
        for (let i = 0; i < MW * MH; i++) queue.push(0)
        pals = [PAL, tint(PAL, 255, 140, 60, 0.22), tint(PAL, 20, 20, 80, 0.45), tint(PAL, 255, 180, 200, 0.15)]
    }

    // ---------- city ----------
    function buildCity() {
        rng = seed
        map = Buffer.create(MW * MH)
        vis = Buffer.create(MW * MH)
        flow = Buffer.create(MW * MH)
        const blockKind: number[] = []
        for (let i = 0; i < 36; i++) blockKind.push(rnd() < 0.22 ? -1 : Math.floor(rnd() * 3))
        blockKind[2 * 6 + 2] = -1                    // central park = safehouse / spawn
        for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) {
                const i = y * MW + x
                const rx = x % 8 < 2
                const ry = y % 8 < 2
                if (rx || ry) {
                    map[i] = T_ROAD
                    vis[i] = rx && ry ? 0 : (rx ? (x % 8 == 0 ? 1 : 2) : (y % 8 == 0 ? 3 : 4))
                    continue
                }
                const bx = x % 8
                const by = y % 8
                if (bx == 2 || bx == 7 || by == 2 || by == 7) { map[i] = T_SIDE; vis[i] = 5; continue }
                const k = blockKind[(y >> 3) * 6 + (x >> 3)]
                if (k < 0) {
                    const tree = (bx == 3 || bx == 6) && (by == 3 || by == 6) && rnd() < 0.7
                    map[i] = tree ? T_TREE : T_GRASS
                    vis[i] = tree ? 7 : 6
                } else {
                    map[i] = T_BLD
                    vis[i] = 8 + k * 3 + (by == 3 ? 0 : (by == 6 ? 2 : 1))
                    if (k == 2 && by == 4 && bx == 4 && rnd() < 0.5) vis[i] = 17       // rooftop pool
                }
            }
        spawnX = 2 * 64 + 36
        spawnY = 2 * 64 + 36
        saveX = 2 * 64 + 28
        saveY = 2 * 64 + 28
        // radar image: whole city, 1 px per tile, clipped to a circle
        radar = image.create(MW, MH)
        for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) {
                const dx = x - 20.5
                const dy = y - 20.5
                if (dx * dx + dy * dy > 21 * 21) continue
                const t = map[y * MW + x]
                radar.setPixel(x, y, t == T_ROAD ? 12 : (t == T_SIDE ? 11 : (t == T_BLD ? 15 : 9)))
            }
    }

    function placePickups() {
        picks = []
        picks.push(new Pick(saveX, saveY, 6, 0))
        // weapons and goodies in the parks
        let n = 0
        for (let b = 0; b < 36 && n < 7; b++) {
            const bx = (b % 6) * 8 + 4
            const by = Math.idiv(b, 6) * 8 + 4
            if (map[by * MW + bx] != T_GRASS || (bx == 20 && by == 20)) continue
            const kinds = [1, 2, 4, 3, 5, 2, 4]
            picks.push(new Pick(bx * TS + 4, by * TS + 4, kinds[n], 0))
            n++
        }
        picks.push(new Pick(spawnX + 10, spawnY, 1, 0))
    }

    function solidAt(x: number, y: number): boolean {
        if (x < 0 || y < 0 || x >= WPX || y >= WPX) return true
        return map[Math.floor(y / TS) * MW + Math.floor(x / TS)] >= T_TREE
    }
    function tileAt(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= WPX || y >= WPX) return T_BLD
        return map[Math.floor(y / TS) * MW + Math.floor(x / TS)]
    }
    function blocked(x: number, y: number, r: number): boolean {
        return solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r)
    }
    function angDiff(a: number, b: number): number {
        let d = b - a
        while (d > Math.PI) d -= 2 * Math.PI
        while (d < -Math.PI) d += 2 * Math.PI
        return d
    }
    function playerX(): number { return car ? car.x : px }
    function playerY(): number { return car ? car.y : py }
    function dist2(ax: number, ay: number, bx: number, by: number): number {
        return (ax - bx) * (ax - bx) + (ay - by) * (ay - by)
    }
    function hasW(w: number): boolean { return ((owned >> w) & 1) != 0 }

    function buildFlow() {
        flow.fill(255)
        const s = Math.floor(playerY() / TS) * MW + Math.floor(playerX() / TS)
        if (s < 0 || s >= MW * MH) return
        flow[s] = 0
        let head = 0
        let tail = 0
        queue[tail++] = s
        while (head < tail) {
            const i = queue[head++]
            const d = flow[i] + 1
            if (d >= 250) continue
            const x = i % MW
            if (x > 0 && map[i - 1] < T_TREE && flow[i - 1] == 255) { flow[i - 1] = d; queue[tail++] = i - 1 }
            if (x < MW - 1 && map[i + 1] < T_TREE && flow[i + 1] == 255) { flow[i + 1] = d; queue[tail++] = i + 1 }
            if (i >= MW && map[i - MW] < T_TREE && flow[i - MW] == 255) { flow[i - MW] = d; queue[tail++] = i - MW }
            if (i < MW * (MH - 1) && map[i + MW] < T_TREE && flow[i + MW] == 255) { flow[i + MW] = d; queue[tail++] = i + MW }
        }
    }

    function flowTarget(x: number, y: number): number {
        const tx = Math.floor(x / TS)
        const ty = Math.floor(y / TS)
        const i0 = ty * MW + tx
        let bi = i0
        let bd = flow[i0]
        if (tx > 0 && flow[i0 - 1] < bd) { bd = flow[i0 - 1]; bi = i0 - 1 }
        if (tx < MW - 1 && flow[i0 + 1] < bd) { bd = flow[i0 + 1]; bi = i0 + 1 }
        if (ty > 0 && flow[i0 - MW] < bd) { bd = flow[i0 - MW]; bi = i0 - MW }
        if (ty < MH - 1 && flow[i0 + MW] < bd) { bd = flow[i0 + MW]; bi = i0 + MW }
        return bi
    }

    // ---------- crime & feedback ----------
    function say(s: string, t: number) { msg = s; msgT = t }

    function addHeat(v: number) {
        const before = Math.floor(heat)
        heat = Math.min(5.99, heat + v)
        if (Math.floor(heat) > before) { starFlash = 1.5; music.siren.play() }
        seenT = 0
    }
    function burst(x: number, y: number, n: number, c: number, sp: number) {
        for (const p of parts) {
            if (n <= 0) break
            if (p.life > 0) continue
            const a = Math.random() * 6.28
            p.x = x; p.y = y; p.vx = Math.cos(a) * sp * Math.random(); p.vy = Math.sin(a) * sp * Math.random()
            p.life = 0.4 + Math.random() * 0.3; p.c = c
            n--
        }
    }
    function hurtPlayer(d: number) {
        if (state != 0) return
        if (car) { car.hp -= d; if (car.hp <= 0) explode(car); return }
        const a = Math.min(armor, Math.idiv(d * 2, 3))
        armor -= a
        hp -= d - a
        hurtT = 0.25
        if (hp <= 0) { hp = 0; endRun(1) }
    }
    function dropAt(x: number, y: number, kind: number, v: number) {
        const p = new Pick(x, y, kind, v)
        p.respawn = -1                  // one-shot drop, vanishes when taken
        p.t = 20
        picks.push(p)
    }
    function killPed(p: Ped, byPlayer: boolean) {
        if (!p.alive) return
        p.alive = false
        p.deadT = 0
        burst(p.x, p.y, 6, 2, 30)
        if (byPlayer) addHeat(p.cop ? 2 : 1)
        if (p.cop) dropAt(p.x + 3, p.y, 1, 0)
        else if (Math.random() < 0.6) dropAt(p.x + 3, p.y, 0, randint(5, 40))
        OS.blip(140, 60)
    }
    function explode(c: Car) {
        if (c.dead) return
        c.dead = true
        c.spd = 0; c.vx = 0; c.vy = 0
        burst(c.x, c.y, 16, 5, 60)
        burst(c.x, c.y, 10, 4, 40)
        burst(c.x, c.y, 6, 2, 30)
        shake = 0.4
        music.bigCrash.play()
        for (const p of peds) if (p.alive && dist2(p.x, p.y, c.x, c.y) < 400) killPed(p, c.driver == 2)
        if (c == car) { car = null; px = c.x; py = c.y + 8; hp -= 40; if (hp <= 0) { hp = 0; endRun(1) } }
        else if (!car && dist2(px, py, c.x, c.y) < 600) hurtPlayer(30)
        if (c.driver == 3) addHeat(1.5)
        c.driver = 0
    }

    function endRun(kind: number) {
        if (state != 0) return
        OS.submitScore(6, money)
        best = OS.hiScore(6)
        state = kind
        stateT = 3
        music.wawawawaa.play()
    }

    function respawn() {
        // wasted: hospital fee; busted: the cops keep your guns and a bribe
        money = Math.floor(money * (state == 2 ? 0.7 : 0.85))
        if (state == 2) { owned = 1; ammo = [0, 0, 0, 0]; weapon = 0 }
        state = 0
        hp = 100
        armor = 0
        heat = 0
        car = null
        px = spawnX
        py = spawnY
        cars = cars.filter(c => c.driver != 3)
        peds = peds.filter(p => !p.cop)
    }

    // ---------- saving ----------
    function stateArr(): number[] {
        return [seed, money, hp, armor, owned, ammo[1], ammo[2], ammo[3], deliveries, gameMin, weapon]
    }

    // ---------- spawning ----------
    function laneSpot(minD: number, maxD: number): Car {
        for (let tries = 0; tries < 20; tries++) {
            const vert = Math.random() < 0.5
            const k = randint(0, NK)
            const along = randint(16, WPX - 16)
            const dir = vert ? (Math.random() < 0.5 ? 1 : 3) : (Math.random() < 0.5 ? 0 : 2)
            let x = 0
            let y = 0
            if (vert) { x = k * 64 + (dir == 1 ? 4 : 12); y = along } else { y = k * 64 + (dir == 0 ? 12 : 4); x = along }
            const d = dist2(x, y, playerX(), playerY())
            if (d < minD * minD || d > maxD * maxD) continue
            if (Math.abs(x - playerX()) < 90 && Math.abs(y - playerY()) < 70) continue    // never pop in on screen
            return new Car(x, y, dir, 0, 1)
        }
        return null
    }

    function sideSpot(): number {
        for (let tries = 0; tries < 20; tries++) {
            const x = randint(4, WPX - 4)
            const y = randint(4, WPX - 4)
            if (tileAt(x, y) != T_SIDE) continue
            const d = dist2(x, y, playerX(), playerY())
            if (d < 110 * 110 || d > 200 * 200) continue
            return y * 1000 + x
        }
        return -1
    }

    function newGoal() {
        for (let tries = 0; tries < 60; tries++) {
            const x = randint(2, MW - 3)
            const y = randint(2, MH - 3)
            if (map[y * MW + x] != T_SIDE) continue
            const wx = x * TS + 4
            const wy = y * TS + 4
            if (dist2(wx, wy, playerX(), playerY()) < 140 * 140) continue
            goalX = wx
            goalY = wy
            return
        }
    }

    function population(dt: number) {
        const ppx = playerX()
        const ppy = playerY()
        let civ = 0
        let cops = 0
        for (let i = cars.length - 1; i >= 0; i--) {
            const c = cars[i]
            const far = dist2(c.x, c.y, ppx, ppy) > 300 * 300
            if (c != car && far && (c.driver != 3 || heat < 1)) { cars.removeAt(i); continue }
            if (c.driver == 3) cops++
            else if (c != car) civ++
        }
        for (let i = peds.length - 1; i >= 0; i--) {
            const p = peds[i]
            if (dist2(p.x, p.y, ppx, ppy) > 230 * 230 && (!p.cop || heat < 1)) peds.removeAt(i)
        }
        spawnT -= dt
        if (spawnT > 0) return
        spawnT = 0.5
        if (civ < MAX_CIV_CARS) {
            const c = laneSpot(130, 260)
            if (c) { c.col = randint(0, 4); cars.push(c) }
        }
        const stars = Math.floor(heat)
        const wantCops = stars >= 5 ? 5 : Math.min(stars, 4)
        if (cops < wantCops) {
            const c = laneSpot(150, 230)
            if (c) { c.col = 5; c.driver = 3; c.hp = 140; cars.push(c) }
        }
        let alive = 0
        for (const p of peds) if (p.alive && !p.cop) alive++
        if (alive < MAX_PEDS) {
            const s = sideSpot()
            if (s >= 0) peds.push(new Ped(s % 1000, Math.idiv(s, 1000), false, randint(0, 4)))
        }
    }

    // ---------- vehicles ----------
    function moveCar(c: Car, dt: number) {
        let hit = false
        const nx = c.x + c.vx * dt
        if (!blocked(nx, c.y, 4)) c.x = nx; else { hit = true; c.vx *= -0.3 }
        const ny = c.y + c.vy * dt
        if (!blocked(c.x, ny, 4)) c.y = ny; else { hit = true; c.vy *= -0.3 }
        if (hit) {
            if (Math.abs(c.spd) > 35) {
                c.hp -= Math.abs(c.spd) / 8
                burst(c.x + Math.cos(c.ang) * 5, c.y + Math.sin(c.ang) * 5, 3, 4, 30)
                if (c == car) { shake = 0.15; OS.blip(90, 60) }
                if (c.hp <= 0) explode(c)
            }
            c.spd *= 0.4
        }
        if (Math.abs(c.spd) > 25) {
            for (const p of peds)
                if (p.alive && dist2(p.x, p.y, c.x, c.y) < 30) killPed(p, c.driver == 2)
        }
    }

    // grip / drift model: velocity splits into forward and sideways parts,
    // tyres kill the sideways part (much less with the handbrake on)
    function drive(c: Car, throttle: number, steer: number, hand: boolean, dt: number) {
        const max = c.driver == 3 ? COP_MAX : CAR_MAX
        const ca = Math.cos(c.ang)
        const sa = Math.sin(c.ang)
        let vf = c.vx * ca + c.vy * sa
        let vl = -c.vx * sa + c.vy * ca
        if (throttle > 0) vf += (vf < 0 ? 190 : 85) * throttle * dt
        else if (throttle < 0) vf += (vf > 0 ? 190 : 70) * throttle * dt
        else vf -= OS.sgn(vf) * Math.min(Math.abs(vf), 40 * dt)
        if (hand) vf -= OS.sgn(vf) * Math.min(Math.abs(vf), 75 * dt)
        if (vf > max) vf = max
        if (vf < -40) vf = -40
        vl -= vl * Math.min(1, (hand ? 2.2 : 9) * dt)
        const turn = Math.min(1, Math.abs(vf) / 30) * (hand ? 3.9 : 3.0)
        c.ang += steer * turn * (vf < 0 ? -1 : 1) * dt
        c.vx = ca * vf - sa * vl
        c.vy = sa * vf + ca * vl
        c.spd = vf
        // tyre smoke while sliding
        if (Math.abs(vl) > 22 && Math.random() < 0.5) burst(c.x - ca * 5, c.y - sa * 5, 1, 12, 8)
        moveCar(c, dt)
    }

    function civDrive(c: Car, dt: number) {
        let target = CIV_SPEED
        for (const o of cars) {
            if (o == c || o.dead) continue
            const dx = o.x - c.x
            const dy = o.y - c.y
            const ahead = dx * DIRX[c.dir] + dy * DIRY[c.dir]
            const side = Math.abs(dx * DIRY[c.dir] - dy * DIRX[c.dir])
            if (ahead > 0 && ahead < 17 && side < 6) target = 0
        }
        if (!car) {
            const dx = px - c.x
            const dy = py - c.y
            const ahead = dx * DIRX[c.dir] + dy * DIRY[c.dir]
            if (ahead > 0 && ahead < 14 && Math.abs(dx * DIRY[c.dir] - dy * DIRX[c.dir]) < 6) target = 0
        }
        c.spd += (target - c.spd) * Math.min(1, dt * 3)
        if (c.spd < 2) c.stuckT += dt; else c.stuckT = 0
        if (c.stuckT > 2.5) { c.stuckT = 0; c.dir = (c.dir + 2) % 4; c.nextDir = -1 }
        const ox = c.x
        const oy = c.y
        const k = Math.floor(c.x / 64)
        const m = Math.floor(c.y / 64)
        const nx = c.x + DIRX[c.dir] * c.spd * dt
        const ny = c.y + DIRY[c.dir] * c.spd * dt
        if (blocked(nx, ny, 3)) { c.dir = (c.dir + 2) % 4; return }
        c.x = nx
        c.y = ny
        c.vx = DIRX[c.dir] * c.spd
        c.vy = DIRY[c.dir] * c.spd
        if (DIRX[c.dir] != 0) c.y += (m * 64 + (c.dir == 0 ? 12 : 4) - c.y) * Math.min(1, dt * 4)
        else c.x += (k * 64 + (c.dir == 1 ? 4 : 12) - c.x) * Math.min(1, dt * 4)
        const inter = (c.x % 64) < 16 && (c.y % 64) < 16
        if (inter && !c.inInter) {
            // pick a turn without allocating: straight counts twice
            let pickN = 0
            let choice = (c.dir + 2) % 4
            for (let d = 0; d < 4; d++) {
                if (d == (c.dir + 2) % 4) continue
                if ((d == 0 && k >= NK) || (d == 2 && k <= 0) || (d == 1 && m >= NK) || (d == 3 && m <= 0)) continue
                const w = d == c.dir ? 2 : 1
                pickN += w
                if (Math.random() * pickN < w) choice = d
            }
            c.nextDir = choice
        }
        c.inInter = inter
        if (c.nextDir >= 0 && c.nextDir != c.dir && inter) {
            const nd = c.nextDir
            if (DIRX[nd] == 0) {
                const tp = k * 64 + (nd == 1 ? 4 : 12)
                if ((ox - tp) * (c.x - tp) <= 0) { c.x = tp; c.dir = nd; c.nextDir = -1 }
            } else {
                const tp = m * 64 + (nd == 0 ? 12 : 4)
                if ((oy - tp) * (c.y - tp) <= 0) { c.y = tp; c.dir = nd; c.nextDir = -1 }
            }
        }
        c.ang += angDiff(c.ang, DIRANG[c.dir]) * Math.min(1, dt * 8)
        if (c.spd > 25) for (const p of peds) if (p.alive && dist2(p.x, p.y, c.x, c.y) < 25) killPed(p, false)
    }

    function copDrive(c: Car, dt: number) {
        const ppx = playerX()
        const ppy = playerY()
        const d2 = dist2(c.x, c.y, ppx, ppy)
        let tx = ppx
        let ty = ppy
        if (d2 > 36 * 36) {
            const bi = flowTarget(c.x, c.y)
            tx = (bi % MW) * TS + 4
            ty = Math.idiv(bi, MW) * TS + 4
        }
        const want = Math.atan2(ty - c.y, tx - c.x)
        const diff = angDiff(c.ang, want)
        let steer = Math.max(-1, Math.min(1, diff * 2))
        let throttle = Math.abs(diff) > 1.4 ? 0.3 : 1
        if (!car && d2 < 30 * 30) throttle = -1
        if (Math.abs(c.spd) < 6 && throttle > 0) c.stuckT += dt; else c.stuckT = 0
        if (c.stuckT > 0.8) { c.revT = 0.6; c.stuckT = 0 }
        if (c.revT > 0) { c.revT -= dt; throttle = -1; steer = -steer }
        drive(c, throttle, steer, false, dt)
        c.deployT -= dt
        if (!car && d2 < 40 * 40 && Math.abs(c.spd) < 25 && c.deployT <= 0 && heat >= 1) {
            c.deployT = 4
            peds.push(new Ped(c.x, c.y + 7, true, 5))
        }
    }

    function collideCars() {
        for (let i = 0; i < cars.length; i++) {
            const a = cars[i]
            for (let j = i + 1; j < cars.length; j++) {
                const b = cars[j]
                const d2 = dist2(a.x, a.y, b.x, b.y)
                if (d2 >= 81 || d2 < 0.01) continue
                const d = Math.sqrt(d2)
                const ux = (b.x - a.x) / d
                const uy = (b.y - a.y) / d
                const push = (9 - d) / 2
                if (!blocked(a.x - ux * push, a.y - uy * push, 4)) { a.x -= ux * push; a.y -= uy * push }
                if (!blocked(b.x + ux * push, b.y + uy * push, 4)) { b.x += ux * push; b.y += uy * push }
                const impact = Math.abs(a.spd) + Math.abs(b.spd)
                if (impact > 40) {
                    a.hp -= impact / 10
                    b.hp -= impact / 10
                    burst((a.x + b.x) / 2, (a.y + b.y) / 2, 3, 4, 30)
                    if (a == car || b == car) {
                        shake = 0.2
                        OS.blip(80, 70)
                        const other = a == car ? b : a
                        if (other.driver == 3) addHeat(0.3)
                        else if (other.driver == 1) addHeat(0.1)
                    }
                    if (a.hp <= 0) explode(a)
                    if (b.hp <= 0) explode(b)
                }
                a.spd *= 0.5; a.vx *= 0.5; a.vy *= 0.5
                b.spd *= 0.5; b.vx *= 0.5; b.vy *= 0.5
            }
        }
    }

    // ---------- guns ----------
    function ray(ox: number, oy: number, dx: number, dy: number, range: number, slot: number) {
        let wall = 0
        while (wall < range && !solidAt(ox + dx * wall, oy + dy * wall)) wall += 3
        let bestD = wall
        let hitPed: Ped = null
        let hitCar: Car = null
        for (const p of peds) {
            if (!p.alive) continue
            const rx = p.x - ox
            const ry = p.y - oy
            const along = rx * dx + ry * dy
            if (along <= 0 || along >= bestD) continue
            const perp = rx * dy - ry * dx
            if (perp * perp < 16) { bestD = along; hitPed = p; hitCar = null }
        }
        for (const c of cars) {
            if (c.dead || c == car) continue
            const rx = c.x - ox
            const ry = c.y - oy
            const along = rx * dx + ry * dy
            if (along <= 0 || along >= bestD) continue
            const perp = rx * dy - ry * dx
            if (perp * perp < 30) { bestD = along; hitCar = c; hitPed = null }
        }
        trXs[slot] = ox + dx * bestD
        trYs[slot] = oy + dy * bestD
        if (hitPed) killPed(hitPed, true)
        else if (hitCar) {
            hitCar.hp -= 15
            burst(trXs[slot], trYs[slot], 3, 4, 25)
            if (hitCar.driver == 3) addHeat(0.5)
            if (hitCar.hp <= 0) explode(hitCar)
        } else if (range > 20) burst(trXs[slot], trYs[slot], 2, 12, 20)
    }

    function attack(ox: number, oy: number, dx: number, dy: number) {
        const w = weapon
        if (w == 0) {
            // punch: knock down whoever is right in front of you
            for (const p of peds) {
                if (!p.alive) continue
                const rx = p.x - ox
                const ry = p.y - oy
                if (rx * rx + ry * ry < W_RANGE[0] * W_RANGE[0] && rx * dx + ry * dy > -1) { killPed(p, true); break }
            }
            OS.blip(160, 40)
            fireCd = W_CD[0]
            return
        }
        if (ammo[w] <= 0) {
            say("OUT OF AMMO", 1)
            weapon = 0
            return
        }
        ammo[w]--
        if (w == 3) {
            const a0 = Math.atan2(dy, dx)
            for (let k = 0; k < 5; k++) {
                const a = a0 + (k - 2) * 0.1
                ray(ox, oy, Math.cos(a), Math.sin(a), W_RANGE[3], k)
            }
            trN = 5
            music.bigCrash.play()
        } else {
            const sp = w == 2 ? (Math.random() - 0.5) * 0.12 : 0
            const a = Math.atan2(dy, dx) + sp
            ray(ox, oy, Math.cos(a), Math.sin(a), W_RANGE[w], 0)
            trN = 1
            if (w == 2) OS.blip(200 + randint(0, 60), 25); else music.pewPew.play()
        }
        trX = ox; trY = oy
        tracerT = 0.05
        fireCd = W_CD[w]
        for (const p of peds) if (p.alive && !p.cop && dist2(p.x, p.y, ox, oy) < 90 * 90) p.flee = 3
        for (const c of cars) if (c.driver == 3 && dist2(c.x, c.y, ox, oy) < 110 * 110) addHeat(0.25)
    }

    function cycleWeapon() {
        for (let k = 0; k < 4; k++) {
            weapon = (weapon + 1) % 4
            if (hasW(weapon) && (weapon == 0 || ammo[weapon] > 0)) break
        }
        say(W_NAME[weapon], 0.8)
        OS.blip(700, 30)
    }

    // ---------- people ----------
    function updatePeds(dt: number) {
        const ppx = playerX()
        const ppy = playerY()
        let near = false
        for (let i = peds.length - 1; i >= 0; i--) {
            const p = peds[i]
            if (!p.alive) {
                p.deadT += dt
                if (p.deadT > 12) peds.removeAt(i)
                continue
            }
            p.anim += dt
            if (p.cop && heat >= 1) {
                const d2 = dist2(p.x, p.y, ppx, ppy)
                if (d2 < 110 * 110) near = true
                if (d2 > 14 * 14) {
                    const bi = flowTarget(p.x, p.y)
                    let tx = (bi % MW) * TS + 4
                    let ty = Math.idiv(bi, MW) * TS + 4
                    if (d2 < 30 * 30) { tx = ppx; ty = ppy }
                    const dx = tx - p.x
                    const dy = ty - p.y
                    const l = Math.sqrt(dx * dx + dy * dy) + 0.01
                    p.vx = dx / l * 32
                    p.vy = dy / l * 32
                } else { p.vx = 0; p.vy = 0 }
                p.shootT -= dt
                if (d2 < 75 * 75 && p.shootT <= 0) {
                    p.shootT = 0.9 + Math.random() * 0.5
                    trX = p.x; trY = p.y; trXs[0] = ppx; trYs[0] = ppy; trN = 1; tracerT = 0.05
                    music.pewPew.play()
                    if (Math.random() < 0.45) hurtPlayer(car ? 4 : 6)
                }
                if (!car && d2 < 49) bustT += dt
            } else if (p.cop) {
                p.vx = 0; p.vy = 0
            } else {
                p.t -= dt
                if (p.flee > 0) {
                    p.flee -= dt
                    const dx = p.x - ppx
                    const dy = p.y - ppy
                    const l = Math.sqrt(dx * dx + dy * dy) + 0.01
                    p.vx = dx / l * 40
                    p.vy = dy / l * 40
                } else if (p.t <= 0) {
                    p.t = 1.5 + Math.random() * 3
                    const d = randint(0, 3)
                    p.vx = DIRX[d] * 13
                    p.vy = DIRY[d] * 13
                }
            }
            const nx = p.x + p.vx * dt
            const ny = p.y + p.vy * dt
            const civStays = !p.cop && p.flee <= 0
            if (blocked(nx, ny, 2) || (civStays && tileAt(nx, ny) == T_ROAD)) { p.t = 0; p.vx = -p.vx; p.vy = -p.vy }
            else { p.x = nx; p.y = ny }
        }
        if (near) seenT = 0
    }

    function updatePicks(dt: number) {
        for (let i = picks.length - 1; i >= 0; i--) {
            const k = picks[i]
            if (k.respawn > 0) { k.respawn -= dt; continue }
            if (k.respawn < 0) { k.t -= dt; if (k.t <= 0) { picks.removeAt(i); continue } }
            if (car && k.kind != 0) continue
            const ppx = playerX()
            const ppy = playerY()
            if (dist2(k.x, k.y, ppx, ppy) > 49) continue
            let taken = true
            if (k.kind == 0) { money += k.v; say("+$" + k.v, 1); OS.blip(1200, 40) }
            else if (k.kind <= 3) {
                const w = k.kind
                const first = !hasW(w)
                owned |= 1 << w
                ammo[w] = Math.min(W_MAXAMMO[w], ammo[w] + (w == 1 ? 24 : (w == 2 ? 60 : 10)))
                if (first || weapon == 0) weapon = w
                say(first ? "GOT " + W_NAME[w] + "!" : W_NAME[w] + " AMMO", 1.2)
                music.baDing.play()
            } else if (k.kind == 4) { if (armor < 100) { armor = 100; say("BODY ARMOR", 1); music.baDing.play() } else taken = false }
            else if (k.kind == 5) { if (hp < 100) { hp = 100; say("HEALTH", 1); music.baDing.play() } else taken = false }
            else {
                taken = false
                if (control.millis() - lastSaveT > 4000) {
                    lastSaveT = control.millis()
                    if (heat >= 1) say("LOSE THE COPS TO SAVE", 1.5)
                    else { OS.saveLabel = "$" + money; OS.save(false) }
                }
            }
            if (taken) {
                if (k.respawn < 0) picks.removeAt(i)
                else k.respawn = 60
            }
        }
    }

    // ---------- main update ----------
    function updateDayNight() {
        const h = Math.idiv(gameMin, 60) % 24
        const ph = h >= 20 || h < 5 ? 2 : (h >= 17 ? 1 : (h < 8 ? 3 : 0))
        if (ph != palPhase) {
            palPhase = ph
            OS.palette(pals[ph])
        }
    }

    function update() {
        const dt = clock.tick(0.05)
        if (shake > 0) shake -= dt
        for (const p of parts) {
            if (p.life <= 0) continue
            p.life -= dt
            p.x += p.vx * dt
            p.y += p.vy * dt
        }
        if (state != 0) {
            stateT -= dt
            if (stateT <= 0) respawn()
            return
        }
        gameMin += dt              // 1 real second = 1 game minute
        if (gameMin >= 24 * 60) gameMin -= 24 * 60
        updateDayNight()

        let ix = 0
        let iy = 0
        if (controller.left.isPressed()) ix -= 1
        if (controller.right.isPressed()) ix += 1
        if (controller.up.isPressed()) iy -= 1
        if (controller.down.isPressed()) iy += 1
        fireCd -= dt
        const bNow = controller.B.isPressed()

        if (car) {
            let throttle = 0
            let steer = 0
            const hand = bNow && Math.abs(car.spd) > 18
            if (direct) {
                if (ix != 0 || iy != 0) {
                    const want = Math.atan2(iy, ix)
                    const diff = angDiff(car.ang, want)
                    if (Math.abs(diff) > 2.3 && car.spd < 30) {
                        // pressing the opposite way: reverse, keeping the tail pointed where you push
                        throttle = -1
                        steer = -Math.max(-1, Math.min(1, angDiff(car.ang, want + Math.PI) * 2.5))
                    } else {
                        throttle = Math.abs(diff) > 1.6 ? 0.35 : 1
                        steer = Math.max(-1, Math.min(1, diff * 2.5))
                    }
                }
            } else {
                throttle = -iy
                steer = ix
            }
            drive(car, throttle, steer, hand, dt)
            if (controller.A.isPressed() && fireCd <= 0) {
                if (weapon > 0 && ammo[weapon] > 0) attack(car.x + Math.cos(car.ang) * 7, car.y + Math.sin(car.ang) * 7, Math.cos(car.ang), Math.sin(car.ang))
                else { fireCd = 1; say("NO GUN FOR A DRIVE-BY", 1) }
            }
        } else {
            if (ix != 0 || iy != 0) {
                const inv = ix != 0 && iy != 0 ? 0.7071 : 1
                fx = ix * inv
                fy = iy * inv
                const nx = px + fx * 44 * dt
                const ny = py + fy * 44 * dt
                if (!blocked(nx, py, 2)) px = nx
                if (!blocked(px, ny, 2)) py = ny
                walkT += dt
            }
            if (controller.A.isPressed() && fireCd <= 0) attack(px + fx * 4, py + fy * 4, fx, fy)
            // B: tap = take the nearest car, hold = swap weapon
            if (bNow) {
                bHeld += dt
                if (!bDone && bHeld > 0.35) { bDone = true; cycleWeapon() }
            } else {
                if (bHeld > 0 && !bDone) enterCar()
                bHeld = 0
                bDone = false
            }
        }

        for (const c of cars) {
            if (c.dead || c == car) continue
            if (c.driver == 1) civDrive(c, dt)
            else if (c.driver == 3) { if (heat >= 1) copDrive(c, dt); else drive(c, 0, 0, false, dt) }
            else drive(c, 0, 0, false, dt)
        }
        collideCars()
        updatePeds(dt)
        updatePicks(dt)

        // wanted level: stars only drop while no officer can see you
        seenT += dt
        for (const c of cars) if (c.driver == 3 && dist2(c.x, c.y, playerX(), playerY()) < 110 * 110) seenT = 0
        if (heat >= 1 && seenT > 7) { heat = Math.floor(heat) - 1 + 0.5; seenT = 0; OS.blip(500, 60) }
        if (heat < 1) heat = Math.max(0, heat - dt * 0.05)
        if (heat < 1 || car) bustT = Math.max(0, bustT - dt)
        if (bustT > 1.2) endRun(2)

        flowT -= dt
        if (flowT <= 0 && heat >= 1) { flowT = 0.35; buildFlow() }
        population(dt)

        // delivery mission
        if (car && dist2(car.x, car.y, goalX, goalY) < 14 * 14) {
            if (heat >= 1) { if (msgT <= 0) say("LOSE THE COPS FIRST!", 1.5) }
            else {
                deliveries++
                const pay = 150 + Math.floor(car.hp) * 3 + deliveries * 25
                money += pay
                say("DELIVERED +$" + pay, 2)
                music.powerUp.play()
                const i = cars.indexOf(car)
                if (i >= 0) cars.removeAt(i)
                px = goalX; py = goalY - 10; car = null
                OS.submitScore(6, money)
                newGoal()
            }
        }
        if (car && car.dead) car = null
        if (msgT > 0) msgT -= dt
        if (carNameT > 0) carNameT -= dt
        if (starFlash > 0) starFlash -= dt
        if (tracerT > 0) tracerT -= dt
        if (hurtT > 0) hurtT -= dt

        // camera leads the car (more at speed, so you see traffic coming)
        let cx = playerX() - 80
        let cy = playerY() - 62
        if (car) { cx += car.vx * 0.3; cy += car.vy * 0.25 }
        camX += (cx - camX) * Math.min(1, dt * 5)
        camY += (cy - camY) * Math.min(1, dt * 5)
        camX = Math.max(0, Math.min(WPX - 160, camX))
        camY = Math.max(0, Math.min(WPX - 120, camY))
    }

    function enterCar() {
        let bestC: Car = null
        let bd = 14 * 14
        for (const c of cars) {
            if (c.dead) continue
            const d = dist2(c.x, c.y, px, py)
            if (d < bd) { bd = d; bestC = c }
        }
        if (!bestC) return
        if (bestC.driver == 1 || bestC.driver == 3) {
            const out = new Ped(bestC.x, bestC.y + 7, bestC.driver == 3, bestC.driver == 3 ? 5 : randint(0, 4))
            out.flee = 4
            peds.push(out)
            addHeat(bestC.driver == 3 ? 1.5 : 0.5)
        }
        bestC.driver = 2
        bestC.nextDir = -1
        bestC.vx = Math.cos(bestC.ang) * bestC.spd
        bestC.vy = Math.sin(bestC.ang) * bestC.spd
        car = bestC
        carName = CAR_NAMES[bestC.col]
        carNameT = 2.5
        OS.blip(600, 50)
    }

    function onB() {
        if (state != 0 || !car) return
        if (Math.abs(car.spd) > 18) return
        const offs = [-10, 10]
        for (const o of offs) {
            const ex = car.x + Math.cos(car.ang + Math.PI / 2) * o
            const ey = car.y + Math.sin(car.ang + Math.PI / 2) * o
            if (!blocked(ex, ey, 2)) {
                px = ex; py = ey; car.driver = 0; car.spd = 0; car.vx = 0; car.vy = 0; car = null
                bHeld = 0; bDone = true
                OS.blip(300, 40)
                return
            }
        }
    }

    // ---------- render ----------
    function weaponIcon(t: Image, w: number, x: number, y: number) {
        if (w == 0) { t.fillRect(x + 4, y + 5, 7, 6, 13); t.fillRect(x + 4, y + 5, 7, 1, 1); t.fillRect(x + 5, y + 11, 5, 2, 13) }
        else if (w == 1) { t.fillRect(x + 2, y + 5, 11, 3, 12); t.fillRect(x + 9, y + 8, 3, 5, 11) }
        else if (w == 2) { t.fillRect(x + 1, y + 5, 13, 3, 12); t.fillRect(x + 7, y + 8, 3, 5, 11); t.fillRect(x + 3, y + 8, 2, 3, 11) }
        else { t.fillRect(x, y + 6, 14, 2, 12); t.fillRect(x + 9, y + 8, 5, 3, 14); t.fillRect(x + 4, y + 8, 3, 2, 11) }
    }

    let clkMin = -1
    let clkStr = ""
    let monVal = -1
    let monStr = ""
    function drawHud(t: Image) {
        // Vice City corner: clock + weapon circle, health, armor, money, stars
        const gm = Math.floor(gameMin)
        if (gm != clkMin) {
            clkMin = gm
            const h = Math.idiv(gm, 60)
            const mm = gm % 60
            clkStr = (h < 10 ? "0" : "") + h + ":" + (mm < 10 ? "0" : "") + mm
        }
        OS.shadow(t, clkStr, 104, 3, 1, 15, image.font8)
        t.fillCircle(147, 10, 10, 15)
        t.drawCircle(147, 10, 10, 5)
        weaponIcon(t, weapon, 140, 2)
        if (weapon > 0) {
            const a = "" + ammo[weapon]
            t.print(a, 147 - a.length * 3, 14, 1, image.font5)
        }
        t.drawTransparentImage(heart, 104, 14)
        OS.shadow(t, "" + hp, 113, 14, 13, 15, image.font5)
        if (armor > 0) OS.shadow(t, "" + armor, 113, 21, 6, 15, image.font5)
        if (money != monVal) {
            monVal = money
            let ms = "" + money
            while (ms.length < 7) ms = "0" + ms
            monStr = "$" + ms
        }
        OS.shadow(t, monStr, 108, 27, 7, 15, image.font8)
        const stars = Math.floor(heat)
        const blink = starFlash > 0 && Math.floor(starFlash * 8) % 2 == 0
        for (let i = 0; i < 5; i++) t.drawTransparentImage(i < stars && !blink ? starOn : starOff, 117 + i * 8, 38)
        // radar
        if (radarOn) {
            const rx = 3
            const ry = 75
            t.fillCircle(rx + 21, ry + 21, 22, 15)
            t.drawTransparentImage(radar, rx, ry)
            t.drawCircle(rx + 21, ry + 21, 22, 5)
            t.print("N", rx + 19, ry - 6, 1, image.font5)
            const f = Math.floor(control.millis() / 200) % 2
            t.fillRect(rx + Math.floor(goalX / TS) - 1, ry + Math.floor(goalY / TS) - 1, 3, 3, f ? 13 : 1)
            t.fillRect(rx + Math.floor(saveX / TS), ry + Math.floor(saveY / TS), 2, 2, 7)
            for (const c of cars) if (c.driver == 3 && !c.dead) t.setPixel(rx + Math.floor(c.x / TS), ry + Math.floor(c.y / TS), f ? 2 : 6)
            t.fillRect(rx + Math.floor(playerX() / TS) - 1, ry + Math.floor(playerY() / TS) - 1, 3, 3, 1)
            t.setPixel(rx + Math.floor(playerX() / TS), ry + Math.floor(playerY() / TS), 4)
        } else {
            OS.bar(t, 2, 112, 42, 6, hp / 100, hp > 30 ? 13 : 2, 3, 15)
        }
        if (car) {
            t.fillRect(118, 112, 40, 7, 15)
            OS.bar(t, 119, 113, 14, 5, Math.max(0, car.hp) / (car.col == 5 ? 140 : 100), 12, 11, 15)
            t.print(Math.floor(Math.abs(car.spd) * 1.5) + "", 136, 113, 1, image.font5)
        }
        if (carNameT > 0) {
            const c = carNameT < 0.5 && Math.floor(carNameT * 10) % 2 == 0 ? 6 : 5
            OS.shadow(t, carName, 156 - carName.length * 6, 101, c, 15, image.font5)
        }
    }

    function render(t: Image) {
        const sx = shake > 0 ? randint(-2, 2) : 0
        const cx = Math.floor(camX) + sx
        const cy = Math.floor(camY)
        const tx0 = Math.max(0, cx >> 3)
        const ty0 = Math.max(0, cy >> 3)
        for (let ty = ty0; ty <= ty0 + 15 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 20 && tx < MW; tx++)
                t.drawImage(tileImgs[vis[ty * MW + tx]], tx * TS - cx, ty * TS - cy)

        // garage marker (pink, pulsing)
        const gx = goalX - cx
        const gy = goalY - cy
        const pulse = Math.floor(control.millis() / 200) % 2
        t.drawRect(gx - 7 - pulse, gy - 7 - pulse, 14 + pulse * 2, 14 + pulse * 2, 13)
        t.drawRect(gx - 5, gy - 5, 10, 10, 1)

        // pickups (bobbing)
        const bob = Math.floor(control.millis() / 250) % 2
        for (const k of picks) {
            if (k.respawn > 0) continue
            const x = Math.floor(k.x) - cx
            const y = Math.floor(k.y) - cy
            if (x < -8 || y < -8 || x > 168 || y > 128) continue
            const im = pickImgs[k.kind]
            if (k.kind != 0) t.fillRect(x - 4, y + 3, 8, 1, 15)
            t.drawTransparentImage(im, x - (im.width >> 1), y - (im.height >> 1) - (k.kind != 0 ? bob : 0))
        }

        for (const p of peds) {
            const x = Math.floor(p.x) - cx - 3
            const y = Math.floor(p.y) - cy - 3
            if (x < -8 || y < -8 || x > 160 || y > 120) continue
            if (!p.alive) t.drawTransparentImage(deadImg, x, y + 1)
            else t.drawTransparentImage(pedImgs[p.col * 2 + (Math.floor(p.anim * 5) % 2)], x, y)
        }
        for (const c of cars) {
            const x = Math.floor(c.x) - cx - 6
            const y = Math.floor(c.y) - cy - 6
            if (x < -12 || y < -12 || x > 160 || y > 120) continue
            if (c.dead) {
                t.drawTransparentImage(wreckImg, x, y)
                if (Math.random() < 0.3) t.setPixel(x + randint(3, 8), y + randint(0, 4), 11)
                continue
            }
            let k = Math.round(c.ang / (Math.PI / 8)) % 16
            if (k < 0) k += 16
            t.drawTransparentImage(shadowImgs[k], x + 1, y + 2)
            t.drawTransparentImage(carImgs[c.col * 16 + k], x, y)
            if (c.driver == 3 && heat >= 1) {
                const f = Math.floor(control.millis() / 120) % 2
                t.setPixel(x + 5, y + 6, f == 0 ? 2 : 6)
                t.setPixel(x + 6, y + 5, f == 0 ? 6 : 2)
            }
            if (c == car && pulse) {                    // your car is always marked
                t.fillRect(x + 4, y - 4, 5, 1, 4)
                t.fillRect(x + 5, y - 3, 3, 1, 4)
                t.setPixel(x + 6, y - 2, 4)
            }
            if (palPhase == 2 && (c.driver == 1 || c == car)) {        // headlights at night
                const hx = x + 6 + Math.round(Math.cos(c.ang) * 9)
                const hy = y + 6 + Math.round(Math.sin(c.ang) * 9)
                t.fillCircle(hx, hy, 2, 4)
            }
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y) - cy, p.c)
        if (!car && state == 0) {
            const x = Math.floor(px) - cx
            const y = Math.floor(py) - cy
            t.fillRect(x - 3, y + 3, 6, 1, 15)
            if (!(hurtT > 0 && Math.floor(hurtT * 30) % 2 == 0)) t.drawTransparentImage(pedImgs[12 + (Math.floor(walkT * 6) % 2)], x - 3, y - 3)
            // the gun you hold is drawn in your hand (none for fists)
            if (weapon > 0) {
                const len = weapon == 3 ? 6 : (weapon == 2 ? 5 : 4)
                const gc = weapon == 3 ? 14 : 15
                t.drawLine(x + Math.round(fx * 2), y + Math.round(fy * 2), x + Math.round(fx * len), y + Math.round(fy * len), gc)
                if (weapon == 2) t.setPixel(x + Math.round(fx * 3 - fy), y + Math.round(fy * 3 + fx), 15)
            } else t.fillRect(x + Math.round(fx * 3), y + Math.round(fy * 3), 2, 2, 13)
            // player marker so you never lose yourself in a crowd
            if (pulse) { t.setPixel(x, y - 6, 4); t.fillRect(x - 1, y - 8, 3, 1, 4) }
        }
        if (tracerT > 0) {
            for (let k = 0; k < trN; k++)
                t.drawLine(Math.floor(trX) - cx, Math.floor(trY) - cy, Math.floor(trXs[k]) - cx, Math.floor(trYs[k]) - cy, 4)
        }
        // arrow to the garage when it is off screen
        if (gx < 0 || gy < 0 || gx > 160 || gy > 120) {
            const a = Math.atan2(gy - 60, gx - 80)
            const ax = 80 + Math.cos(a) * 60
            const ay = 60 + Math.sin(a) * 42
            const ux = Math.cos(a)
            const uy = Math.sin(a)
            t.drawLine(ax, ay, ax - ux * 7 - uy * 4, ay - uy * 7 + ux * 4, 13)
            t.drawLine(ax, ay, ax - ux * 7 + uy * 4, ay - uy * 7 - ux * 4, 13)
            t.drawLine(ax - ux * 7 - uy * 4, ay - uy * 7 + ux * 4, ax - ux * 7 + uy * 4, ay - uy * 7 - ux * 4, 13)
        }
        drawHud(t)
        if (msgT > 0) OS.shadow(t, msg, 80 - msg.length * 3, 52, 5, 15, image.font5)
        else if (!car && state == 0) {
            for (const c of cars) if (!c.dead && dist2(c.x, c.y, px, py) < 196) { OS.shadow(t, "TAP B: TAKE CAR", 35, 52, 4, 15, image.font5); break }
        }
        if (state != 0) {
            t.fillRect(0, 46, 160, 28, 15)
            OS.center(t, state == 1 ? "WASTED" : "BUSTED", 50, state == 1 ? 2 : 6, image.font8)
            OS.center(t, state == 1 ? "HOSPITAL FEE 15%" : "GUNS TAKEN, BRIBE 30%", 62, 1, image.font5)
        }
    }

    export function start() {
        OS.palette(PAL)
        OS.noCombo()
        scene.setBackgroundColor(15)
        buildArt()
        const st = OS.loadState()
        seed = st ? st[0] : randint(1, 99999)
        buildCity()
        placePickups()
        if (st && st.length >= 11) {
            money = st[1]; hp = st[2]; armor = st[3]; owned = st[4]
            ammo = [0, st[5], st[6], st[7]]
            deliveries = st[8]; gameMin = st[9]; weapon = st[10]
        }
        px = saveX + 10
        py = saveY + 6
        camX = px - 80
        camY = py - 64
        best = OS.hiScore(6)
        direct = !(settings.exists("gh_st") && settings.readNumber("gh_st") == 1)
        radarOn = !(settings.exists("gh_rd") && settings.readNumber("gh_rd") == 1)
        OS.option(function () { return direct ? "STEER: DIRECT" : "STEER: TANK" }, function () {
            direct = !direct
            settings.writeNumber("gh_st", direct ? 0 : 1)
        })
        OS.option(function () { return radarOn ? "RADAR: ON" : "RADAR: OFF" }, function () {
            radarOn = !radarOn
            settings.writeNumber("gh_rd", radarOn ? 0 : 1)
        })
        OS.onSave(function () {
            if (heat >= 1) return null
            OS.saveLabel = "$" + money
            return stateArr()
        })
        newGoal()
        say(st ? "WELCOME BACK" : "STEAL A CAR > PINK GARAGE", 4)
        for (let i = 0; i < 6; i++) {
            const c = laneSpot(30, 200)
            if (c) { c.col = randint(0, 4); cars.push(c) }
        }
        cars.push(new Car(spawnX, 23 * TS + 4, 2, 1, 0))     // a parked car by the start
        updateDayNight()
        clock = new OS.Clock()
        controller.B.onEvent(ControllerButtonEvent.Pressed, onB)
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a 1 1 a a a a a
a 7 7 7 7 7 a a a a a a a a a a a 1 1 a 1 1 a a
7 7 7 7 7 7 7 a a a a a a a a a a a a a 1 1 a a
a a a e a a a a a a a a a a a a a a a a a a a a
4 4 4 e 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4
4 4 4 e 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4
4 4 4 e 4 4 4 4 4 5 5 5 5 5 5 5 4 4 4 4 4 4 4 4
4 4 4 e 4 4 4 4 5 5 5 5 5 5 5 5 5 4 4 4 4 4 4 4
4 4 4 e 4 4 4 5 5 5 5 5 5 5 5 5 5 5 4 4 4 4 4 4
4 4 4 e 4 4 4 5 5 5 5 5 5 5 5 5 5 5 4 4 4 4 4 4
3 3 3 e 3 3 3 5 5 5 5 5 5 5 5 5 5 5 3 3 3 3 3 3
3 3 3 e 3 3 3 5 5 5 5 5 5 5 5 5 5 5 3 3 3 3 3 3
3 3 3 e 3 3 3 5 5 5 5 5 5 5 5 5 5 5 3 3 3 3 3 3
3 3 3 e 3 3 3 5 5 5 5 5 5 5 5 5 5 5 3 3 3 3 3 3
3 3 3 e 3 3 3 5 5 5 5 5 5 5 5 5 5 5 3 3 3 3 3 3
f f f e f f f f f f f 3 3 3 3 3 3 f f f f f f f
f f f f f f f f f 3 3 3 9 9 9 9 3 3 3 f f f f f
f f f f f f f f f 2 3 3 3 3 3 3 3 3 5 f f f f f
f f f f f f f f f 3 3 3 3 3 3 3 3 3 3 f f f f f
f f f f f f f f f 3 3 3 3 3 3 3 3 3 3 f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
        `
    }

    OS.register(6, "CITY HEIST", "Vice-style open world", "CRIME", start, icon,
        "D-PAD=WALK / DRIVE;CAR=STEERS TO D-PAD;OPPOSITE=REVERSE;A=SHOOT / PUNCH;TAP B=ENTER CAR;B (SLOW)=EXIT CAR;HOLD B=SWAP WEAPON;DRIVE+B=HANDBRAKE;GARAGE=DELIVER CAR;STARS=LOSE THE COPS;CASSETTE=SAVE GAME;MENU=STEER, RADAR")
}

// ============================================================
//  GAME 9: IRON STORM - run-and-gun commando
//   Left/Right run, B jump (Down+B drops through bridges)
//   A shoot (hold to keep firing), aim with the D-pad:
//   Up = up, Up+side = diagonal, Down = go prone (diagonal down in the air)
//   Shoot the flying pods for weapons: M machine gun, S spread shot,
//   L laser (pierces). Every stage has its own time of day.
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
        tileImg = [null,
            img`
8 8 9 8 8 8 9 8
8 9 8 9 8 9 8 9
a 9 a a 8 a 9 a
a a a a a a a a
a b a a a a b a
a a a a a a a a
a a a b a a a a
a a a a a a b a
`,
            img`
a a a a a a a a
a b a a a a b a
a a a a b a a a
a b a a a a a a
a a a a a a a a
b a a a a b a b
a a a a a a a a
a a b a a a a a
`,
            img`
c c c c c c c c
1 c 1 c 1 c 1 c
d c d d d c d d
d . . d . . d .
d . . d . . d .
. . . . . . . .
. . . . . . . .
. . . . . . . .
`,
            img`
c c c c c c c c
c 1 d d d d d d
c d c c c c c d
c d c 1 2 c c d
c d c d d c c d
c d c c c c c d
c d d d d d d d
d d d d d d d d
`
        ]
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
            for (let f = 0; f < 5; f++) {
                const a = -2.6 + f * 1.05
                midImg.drawLine(x + 3, top, x + 3 + Math.floor(Math.cos(a) * 9), top + Math.floor(Math.sin(a) * 5) + 3, 8)
                midImg.drawLine(x + 3, top + 1, x + 3 + Math.floor(Math.cos(a) * 8), top + Math.floor(Math.sin(a) * 5) + 4, 9)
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
        for (let i = 0; i < NB; i++) { bx.push(0); by.push(0); bvx.push(0); bvy.push(0); bl.push(0); bk.push(0) }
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
    function fire(x: number, y: number, dx: number, dy: number, kind: number) {
        for (let i = 0; i < NB; i++) if (bl[i] <= 0) {
            const sp = kind == 1 ? 260 : 190
            bx[i] = x; by[i] = y; bvx[i] = dx * sp; bvy[i] = dy * sp; bl[i] = 0.9; bk[i] = kind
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
            const maxB = weapon == 1 ? 10 : (weapon == 2 ? 15 : (weapon == 3 ? 5 : 4))
            if (count < maxB) {
                const gx = px + aimX * 8
                const gy = (prone ? py - 3 : py - 9) + aimY * 7
                if (weapon == 2) {
                    const a = Math.atan2(aimY, aimX)
                    for (let k = -2; k <= 2; k++) fire(gx, gy, Math.cos(a + k * 0.18), Math.sin(a + k * 0.18), 0)
                    fireCd = 0.26
                } else if (weapon == 3) {
                    fire(gx, gy, aimX, aimY, 1)
                    fireCd = 0.22
                } else {
                    fire(gx, gy, aimX, aimY, 0)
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
                    if (bk[i] == 1) {
                        if (e.flash <= 0) hitEnemy(e, 2)       // laser: pierces, hits each target once per pass
                        if (e.kind == E_CORE || e.kind == E_GUN) { bl[i] = 0; break }
                        continue
                    }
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
                stageScore = score
                camX = 0
                px = 24; py = 40; vx = 0; vy = 0; inv = 1.5
                for (let i = 0; i < NEB; i++) el[i] = 0
                for (let i = 0; i < NB; i++) bl[i] = 0
                spawnT = 2; podT = 5
                applyTheme()
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
            }
        }
        waveT += dt
    }

    // ---------- drawing ----------
    // sky bands per stage theme: dusk, night, day
    const SKY = hex`0e0305050f0f0e0e07070c0c`
    function applyTheme() { }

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
            const ph = Math.floor(waveT * 6 + wx * 3) % 8
            t.setPixel(x + ph, 112, 1)
            t.setPixel(x + (ph + 4) % 8, 114, 12)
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
        // fortress lights
        if (bossX - cx < 170) {
            const bxs = bossX - cx
            for (let k = 0; k < 5; k++) {
                const on = Math.floor(waveT * 3 + k) % 3 == 0
                t.fillRect(bxs + 10 + (k % 2) * 16, 10 + k * 16, 4, 3, on ? 2 : 3)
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
                    t.print(e.sub == 1 ? "M" : (e.sub == 2 ? "S" : "L"), x - 2, y - 8, 1, image.font5)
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
        if (weapon > 0) {
            t.fillRect(42, 1, 10, 9, 15)
            t.drawRect(42, 1, 10, 9, 4)
            t.print(weapon == 1 ? "M" : (weapon == 2 ? "S" : "L"), 45, 3, 4, image.font5)
        }
        OS.shadow(t, "STAGE " + stage, 58, 3, 1, 15, image.font5)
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
        lives = st ? st[1] : 3
        score = st ? st[2] : 0
        nextLife = 20000
        over = false
        isNew = false
        weapon = 0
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
        "LEFT/RT=RUN;B=JUMP;DOWN+B=DROP THROUGH;A=SHOOT (HOLD);UP=AIM UP;UP+SIDE=AIM DIAGONAL;DOWN=GO PRONE;AIR+DOWN=SHOOT DOWN;PODS=WEAPON DROPS;M=MACHINE GUN;S=SPREAD SHOT;L=PIERCING LASER;GOAL=BLAST THE CORE")
}

// ============================================================
//  GAME 12: DASH RUSH - high-speed momentum runner, 4 zones
//   Left/Right run (build speed, use the hills), A jump (hold = higher)
//   Down while running = roll, Down while still = crouch:
//   tap A to rev a SPIN DASH, let go of Down to launch.
//   Jump or roll into robots to smash them; chain smashes in the air
//   for bigger points. Break item boxes: SHIELD, SPEED SHOES, 10
//   SPARKS, 1-UP. Getting hit scatters your sparks; no sparks = a life.
//   Zones change every stage: GREEN HILLS, SUNSET CANYON (rolling
//   spike balls), NEON TECH (zappers, moving platforms), ICE CAP
//   (slippery). Every 3rd stage ends with a boss: bounce on it 6 times.
//
//  Tech: the ground is a height-map (one byte per 2 px column) so
//  slopes, angles and landing are a single lookup; momentum physics
//  uses ground speed along the slope; terrain renders as 16 px blocks
//  per 2 px column and the parallax layers are pre-rendered strips.
// ============================================================
namespace Dash {
    // zone palettes: 1 white | 2 red | 3 gold | 4 orange | 5 sky light | 6 sky deep | 7 ground top
    // 8 ground dark / far | 9 terrain A | 10 terrain B | 11 lime | 12 purple | 13 cream | 14 metal | 15 black
    const PALS = [
        hex`000000ffffffe83030ffd020ff802050c8f82878e058d0482c9030c878388a4a20a0f0709060d8e8e0a0707888101018`,
        hex`000000ffffffe83030ffd020ff8020ffb070c04830e09040904020d07040a04828a0f0709060d8e8e0a0707888101018`,
        hex`000000ffffffff3060ffd020ff802030286810103040e0ff283058586078384058a0f070c060e8e8e0a0909aa8080810`,
        hex`000000ffffffe83030ffd020ff8020c0e8ff70a8e0f0f8ff90b8d8a0d0f07090c8a0f0709060d8e8e0a0707888101018`
    ]
    const ZNAME = ["GREEN HILLS", "SUNSET CANYON", "NEON TECH", "ICE CAP"]
    const PIT = 255
    const ACC = 320
    const MAX = 430
    const SLOPE = 430
    const GRAV = 820
    const JUMP = 320
    const AIR_ACC = 230
    // thing kinds
    const K_SPARK = 0
    const K_SPRING = 1
    const K_PAD = 2
    const K_SPIKES = 3
    const K_CRAWL = 4
    const K_FLY = 5
    const K_LOST = 6
    const K_CHECK = 7
    const K_GOAL = 8
    const K_ROLLER = 9
    const K_ZAP = 10
    const K_BOX = 11
    const K_BOSS = 12
    const K_BOMB = 13

    class Thing {
        kind: number
        x: number; y: number; vx: number; vy: number; t: number; alive: boolean; a: number
        constructor(kind: number, x: number, y: number) {
            this.kind = kind; this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.t = 0; this.alive = true; this.a = 0
        }
    }

    let LW = 0
    let H: Buffer = null                // surface y per 2 px column (PIT = no ground)
    let plats: number[] = []            // packed platforms: x, y, w, swing
    let things: Thing[] = []
    let far: Image = null
    let near: Image = null
    let clock: OS.Clock = null
    let pR: Image[] = []                // idle, run1, run2, run3, fast (facing right)
    let pL: Image[] = []
    let ballImg: Image[] = []
    let crawlImg: Image = null
    let flyImg: Image[] = []
    let boxImg: Image = null
    let bossImg: Image = null

    // player
    let x = 40
    let y = 0
    let gs = 0
    let vx = 0
    let vy = 0
    let onGround = false
    let onPlat = -1
    let platDX = 0
    let ang = 0
    let face = 1
    let rolling = false
    let crouch = false
    let charge = 0
    let jumpHeld = false
    let inv = 0
    let shield = false
    let shoesT = 0
    let chain = 0
    let dead = false
    let deadT = 0
    let runT = 0
    let spinA = 0
    // game
    let camX = 0
    let camY = 60
    let stage = 1
    let zone = 0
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
    let bossOn = false
    let boss: Thing = null
    let arenaL = 0
    let popT = 0
    let popS = ""
    let popX = 0
    let popY = 0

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
    function platX(p: number): number {
        return plats[p] + plats[p + 3] * Math.sin(time * 1.4 + p)
    }

    let gI = 0
    function put(v: number) {
        if (gI < H.length) { H[gI] = v; gI++ }
    }

    function generate() {
        zone = (stage - 1) % 4
        bossOn = stage % 3 == 0
        seed = stage * 4243 + 9
        LW = Math.min(3600 + stage * 500, 6400)
        H = Buffer.create(LW >> 1)
        things = []
        plats = []
        gI = 0
        let h = 150
        const n = H.length
        const tail = bossOn ? 260 : 120
        while (gI < n - tail) {
            const r = rnd()
            const len = rint(30, 90)
            const sx = gI * 2
            if (gI < 60 || r < 0.2) {                                    // flat with a spark row
                for (let k = 0; k < (gI < 60 ? 80 : len); k++) put(h)
                if (gI > 80) for (let k = 0; k < 5; k++) things.push(new Thing(K_SPARK, sx + 30 + k * 14, h - 12))
                if (gI > 120) {
                    const q = rnd()
                    if (q < 0.3 + stage * 0.03) things.push(new Thing(zone == 1 && rnd() < 0.5 ? K_ROLLER : K_CRAWL, sx + len, h))
                    else if (q < 0.48) things.push(new Thing(zone == 2 ? K_ZAP : K_SPIKES, sx + len, h))
                    else if (q < 0.62) things.push(new Thing(K_BOX, sx + len - 20, h))
                }
            } else if (r < 0.42) {                                       // hill or valley
                const amp = rint(14, 36) * (rnd() < 0.5 ? -1 : 1)
                for (let k = 0; k < len * 2; k++) put(Math.max(70, Math.min(225, Math.round(h - amp * Math.sin(Math.PI * k / (len * 2))))))
                if (amp > 0) for (let k = 0; k < 4; k++) things.push(new Thing(K_SPARK, sx + len * 2 - 20 + k * 12, h - amp - 30 - k * 2))
                if (zone == 1 && amp < 0) things.push(new Thing(K_ROLLER, sx + 10, h))
            } else if (r < 0.58) {                                       // slope to a new level
                const nh = Math.max(80, Math.min(220, h + rint(-50, 50)))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                h = nh
            } else if (r < 0.74) {                                       // launch ramp over a pit
                const rise = rint(14, 26)
                for (let k = 0; k < 30; k++) put(Math.round(h - rise * k / 30))
                const gap = rint(20, 32) + Math.min(10, stage * 2)
                const lx = gI * 2
                for (let k = 0; k < gap; k++) put(PIT)
                for (let k = 0; k < 7; k++) things.push(new Thing(K_SPARK, lx + 10 + k * gap * 2 / 7, h - rise - 26 - Math.round(20 * Math.sin(Math.PI * k / 6))))
                if (zone == 2 && gap > 24) { plats.push(lx + gap - 20); plats.push(h - rise - 6); plats.push(40); plats.push(gap - 8) }
                h = Math.min(220, h + rint(0, 20))
                for (let k = 0; k < 20; k++) put(h)
            } else if (r < 0.86) {                                       // spring up to a platform
                for (let k = 0; k < len; k++) put(h)
                things.push(new Thing(K_SPRING, sx + 20, h))
                const py = h - 70
                if (py > 30) {
                    plats.push(sx + 40); plats.push(py); plats.push(70); plats.push(zone == 2 ? 30 : 0)
                    for (let k = 0; k < 4; k++) things.push(new Thing(K_SPARK, sx + 50 + k * 14, py - 10))
                    if (rnd() < 0.5) things.push(new Thing(K_BOX, sx + 100, py))
                    else { const f = new Thing(K_FLY, sx + 70, py - 26); f.a = py - 26; things.push(f) }
                }
            } else {                                                     // dash pad down a slope
                for (let k = 0; k < 20; k++) put(h)
                things.push(new Thing(K_PAD, sx + 16, h))
                const nh = Math.min(220, h + rint(20, 50))
                for (let k = 0; k < len; k++) put(Math.round(h + (nh - h) * k / len))
                h = nh
                if (rnd() < 0.5) { const f = new Thing(K_FLY, sx + len, h - 40); f.a = h - 40; things.push(f) }
            }
        }
        while (gI < n) put(h)
        let cx = LW >> 1
        while (surf(cx) == PIT || surf(cx - 6) == PIT || surf(cx + 6) == PIT) cx += 8
        things.push(new Thing(K_CHECK, cx, surf(cx)))
        goalX = LW - 140
        things.push(new Thing(K_GOAL, goalX, h))
        boss = null
        if (bossOn) {
            arenaL = goalX - 170
            boss = new Thing(K_BOSS, arenaL + 110, h - 50)
            boss.a = 6
            boss.vx = 50
            things.push(boss)
        }
    }

    // ---------- art ----------
    const UP = [
        "......bbbb......",
        ".....bbbbbbb....",
        "...8bbbbbbbbb...",
        "..88bbbbeeebb...",
        "....bbbbe1ebb...",
        "....bbbbbbbbbb..",
        ".....bbbbbdd....",
        "....2222222.....",
        "..2.bbbdddbb....",
        ".2..bbbdddb.b...",
        "....b.bbbbb....."]

    function buildArt() {
        pR = [
            OS.pic(UP.concat(["......b..b......", ".....bb..bb.....", ".....bb..bb.....", "....222..222....", "................"])),
            OS.pic(UP.concat(["......bb.bb.....", ".....bb...bb....", "....bb.....b2...", "...222.....22...", "................"])),
            OS.pic(UP.concat(["......bbbb......", ".......bb.......", "......bbb.......", "......222.......", "................"])),
            OS.pic(UP.concat(["......bb.bb.....", "......bb..bb....", ".....2bb...bb...", ".....22...222...", "................"])),
            OS.pic(UP.concat([".....bbbbbb.....", "....b......b....", "....2......2....", ".....222222.....", "................"]))
        ]
        pL = []
        for (const im of pR) pL.push(OS.flipped(im))
        const b0 = OS.pic([
            ".....bbbb.....",
            "...bbbbbbbb...",
            "..bbb8bbbbbb..",
            ".bbbbbbb8bbbb.",
            ".bb8bbbbbbbbb.",
            "bbbbbbeebbb8bb",
            "bbbbbe11ebbbbb",
            "bb8bbeeebbbbbb",
            "bbbbbbbbbb8bbb",
            ".bbbbb8bbbbbb.",
            ".bbbbbbbbbbbb.",
            "..bbbb222bbb..",
            "...bbbbbbbb...",
            ".....bbbb....."])
        ballImg = [b0]
        const b1 = b0.clone(); b1.flipX(); ballImg.push(b1)
        const b2 = b0.clone(); b2.flipX(); b2.flipY(); ballImg.push(b2)
        const b3 = b0.clone(); b3.flipY(); ballImg.push(b3)
        crawlImg = OS.pic([
            "....cccccc....",
            "..cccc1ccccc..",
            ".cc1ccccc1ccc.",
            "cccccccc22cc1c",
            "cccccccccccccc",
            ".eeeeeeeeeeee.",
            "..ee..ee..ee..",
            "..ff..ff..ff.."])
        flyImg = [OS.pic([
            "..11....11..",
            ".1111..1111.",
            "...cccccc...",
            "..c4c4c4cc..",
            ".cc4c4c4c22.",
            "..cccccccc..",
            "...c.cc.c...",
            "......e....."]), OS.pic([
            "............",
            "1111....1111",
            ".11cccccc11.",
            "..c4c4c4cc..",
            ".cc4c4c4c22.",
            "..cccccccc..",
            "...c.cc.c...",
            "......e....."])]
        boxImg = OS.pic([
            "eeeeeeeeeeee",
            "e1ffffffff1e",
            "effffffffffe",
            "effffffffffe",
            "effffffffffe",
            "effffffffffe",
            "effffffffffe",
            "e1ffffffff1e",
            "eeeeeeeeeeee",
            ".ee......ee.",
            ".ee......ee."])
        bossImg = OS.pic([
            "........1111111.........",
            "......11666666611.......",
            ".....1666655556661......",
            ".....16665dd5566610.....",
            "......16666666661.......",
            "..eeeeeeeeeeeeeeeeeeee..",
            ".ee2eeeeeeeeeeeeeeee2ee.",
            "eeeeeee444eeee444eeeeeee",
            "ecccccccccccccccccccccce",
            ".ecccccccccccccccccccce.",
            "..eeeeeeeeeeeeeeeeeeee..",
            ".....ee..........ee.....",
            "....eee..........eee....",
            "....4.4..........4.4...."])
        buildZoneArt()
    }

    function buildZoneArt() {
        far = image.create(160, 40)
        near = image.create(160, 50)
        if (zone == 0 || zone == 3) {
            for (let k = 0; k < 6; k++) {
                const cx = k * 29 + 6
                const cy = 8 + (k * 13) % 22
                far.fillCircle(cx, cy, 5, 1); far.fillCircle(cx + 6, cy - 2, 6, 1); far.fillCircle(cx + 12, cy, 4, 1)
            }
        } else if (zone == 1) {
            far.fillCircle(118, 22, 12, 4); far.fillCircle(118, 22, 8, 3)
            for (let k = 0; k < 5; k++) { far.drawLine(20 + k * 22, 10 + k % 2 * 4, 23 + k * 22, 8 + k % 2 * 4, 6); far.drawLine(23 + k * 22, 8 + k % 2 * 4, 26 + k * 22, 10 + k % 2 * 4, 6) }
        } else {
            for (let k = 0; k < 40; k++) far.setPixel((k * 41 + 7) % 160, (k * 17) % 40, k % 3 == 0 ? 7 : 1)
        }
        for (let i = 0; i < 160; i++) {
            const a = i * 6.2832 / 160
            let hh = Math.floor(26 + 10 * Math.sin(a * 2) + 6 * Math.sin(a * 5 + 1))
            if (zone == 1) hh = hh > 30 ? 36 : 18                                        // mesas
            if (zone == 2) hh = 16 + ((Math.idiv(i, 10) * 29) % 26)                      // skyline
            if (zone == 3) hh = Math.floor(18 + 22 * Math.abs(Math.sin(a * 3)))          // peaks
            near.fillRect(i, 50 - hh, 1, hh, 8)
            if (zone == 0 && (i >> 3) % 2 == 0) near.setPixel(i, 50 - hh + 4, 7)
            if (zone == 3 && hh > 30) near.fillRect(i, 50 - hh, 1, 3, 1)
            if (zone == 2 && i % 10 == 4) for (let w = 50 - hh + 3; w < 48; w += 5) near.setPixel(i, w, (i + w) % 3 == 0 ? 3 : 7)
        }
    }

    // ---------- player ----------
    function pop(s: string, px: number, py: number) { popS = s; popX = px; popY = py; popT = 0.8 }

    function hurt(fromX: number) {
        if (inv > 0 || dead || clearT > 0) return
        if (shield) {
            shield = false
            inv = 1.2
            vx = (x < fromX ? -1 : 1) * 110; vy = -200
            onGround = false; onPlat = -1; rolling = false
            OS.blip(300, 80)
            return
        }
        if (sparks <= 0) { die(); return }
        const n = Math.min(sparks, 12)
        for (let k = 0; k < n; k++) {
            const s = new Thing(K_LOST, x, y - 10)
            const a = -Math.PI / 2 + (k - n / 2) * 0.35
            s.vx = Math.cos(a) * 140
            s.vy = Math.sin(a) * 160 - 40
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
        shield = false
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
        for (let i = things.length - 1; i >= 0; i--) if (things[i].kind == K_LOST || things[i].kind == K_BOMB) things.removeAt(i)
        if (boss && boss.alive) boss.a = 6
    }

    function land() {
        const a = angleAt(x)
        gs = vx * Math.cos(a) + vy * Math.sin(a)
        y = surf(x)
        ang = a
        onGround = true
        onPlat = -1
        chain = 0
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
        const ice = zone == 3
        const runMax = shoesT > 0 ? 300 : 215
        const acc = shoesT > 0 ? ACC * 1.5 : ACC
        const dec = ice ? 420 : 950
        const fric = ice ? 70 : 260

        if (onGround) {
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
                    if (gs * h < 0) gs += h * dec * dt
                    else if (Math.abs(gs) < runMax) gs += h * acc * dt
                    face = h
                } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), fric * dt)
            } else if (rolling) {
                gs -= OS.sgn(gs) * Math.min(Math.abs(gs), (ice ? 30 : 70) * dt)
                if (Math.abs(gs) < 30) rolling = false
            } else gs -= OS.sgn(gs) * Math.min(Math.abs(gs), fric * 2 * dt)
            if (onPlat < 0) {
                ang = angleAt(x)
                gs += SLOPE * Math.sin(ang) * dt * (rolling ? 1.4 : 1)
            } else ang = 0
            gs = Math.max(-MAX, Math.min(MAX, gs))
            if (gs != 0) face = gs > 0 ? 1 : -1
            let nx = x + gs * Math.cos(ang) * dt
            if (boss && boss.alive && x > arenaL && nx < arenaL) nx = arenaL
            if (nx < 4) { gs = 0 } else if (onPlat >= 0) {
                const p = onPlat * 4
                x = nx + platDX
                const px0 = platX(p)
                if (x < px0 || x > px0 + plats[p + 2]) { onGround = false; onPlat = -1; vx = gs; vy = 0 }
            } else {
                const ny = surf(nx)
                if (ny == PIT || ny - y > 8 + Math.abs(gs * dt)) {
                    onGround = false
                    vx = gs * Math.cos(ang)
                    vy = gs * Math.sin(ang)
                    x = nx
                } else if (y - ny > 10 + Math.abs(gs * dt) * 1.5) {
                    gs = 0
                } else { x = nx; y = ny }
            }
            runT += Math.abs(gs) * dt / 30
        } else {
            if (h != 0) { vx += h * AIR_ACC * dt; face = h }
            vx = Math.max(-MAX, Math.min(MAX, vx))
            if (!jumpDown && jumpHeld && vy < -150) vy = -150
            vy = Math.min(420, vy + GRAV * dt)
            const oy = y
            x += vx * dt
            y += vy * dt
            if (x < 4) { x = 4; vx = 0 }
            if (boss && boss.alive && x < arenaL && camX >= arenaL - 6) { x = arenaL; vx = 0 }
            spinA += dt * 18
            if (vy >= 0) {
                for (let p = 0; p < plats.length; p += 4) {
                    const px0 = platX(p)
                    if (x >= px0 && x <= px0 + plats[p + 2] && oy <= plats[p + 1] && y >= plats[p + 1]) {
                        y = plats[p + 1]; onGround = true; onPlat = p / 4; gs = vx; ang = 0; chain = 0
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
        if (shoesT > 0) shoesT -= dt
    }

    function attacking(): boolean { return rolling || !onGround }

    function smash(t: Thing) {
        t.alive = false
        const pts = Math.min(1600, 100 << chain)
        if (!onGround) chain++
        score += pts
        pop("" + pts, t.x, t.y - 14)
        if (!onGround) vy = Math.min(vy, -240)
        OS.blip(200 + chain * 80, 60)
    }

    function updateThings(dt: number) {
        const left = camX - 40
        const right = camX + 200
        // moving platforms carry the player
        platDX = 0
        if (onPlat >= 0) {
            const p = onPlat * 4
            platDX = plats[p + 3] * (Math.sin((time + dt) * 1.4 + p) - Math.sin(time * 1.4 + p))
        }
        for (let i = things.length - 1; i >= 0; i--) {
            const t = things[i]
            if (!t.alive) { things.removeAt(i); continue }
            if ((t.x < left || t.x > right) && t.kind != K_BOSS) { if (t.kind == K_LOST || t.kind == K_BOMB) things.removeAt(i); continue }
            t.t += dt
            const dx = t.x - x
            const dy = t.y - (y - 6)
            const nearP = Math.abs(dx) < 9 && Math.abs(dy) < 12
            const k = t.kind
            if (k == K_SPARK || k == K_LOST) {
                if (k == K_LOST) {
                    t.vy += 300 * dt
                    t.x += t.vx * dt
                    t.y += t.vy * dt
                    const s = surf(t.x)
                    if (s != PIT && t.y > s - 3) { t.y = s - 3; t.vy = -Math.abs(t.vy) * 0.6 }
                    if (t.t > 4) { t.alive = false; continue }
                }
                if (nearP && !dead && (k == K_SPARK || t.t > 0.6)) {
                    t.alive = false
                    sparks++
                    score += 10
                    if (sparks % 100 == 0) { lives++; music.powerUp.play() }
                    else OS.blip(1500 + (sparks % 4) * 120, 25)
                }
            } else if (k == K_SPRING) {
                if (nearP && vy >= 0 && !dead) { vy = -470; onGround = false; onPlat = -1; t.t = 0; rolling = false; OS.blip(800, 60) }
            } else if (k == K_PAD) {
                if (nearP && onGround && !dead) { gs = Math.max(Math.abs(gs), 340) * (face > 0 ? 1 : -1); rolling = false; OS.blip(1000, 50) }
            } else if (k == K_SPIKES) {
                if (Math.abs(dx) < 9 && y > t.y - 6 && y <= t.y + 2) hurt(t.x)
            } else if (k == K_ZAP) {
                const on = Math.floor(t.t / 1.2) % 2 == 0
                if (on && Math.abs(dx) < 5 && y > t.y - 26) hurt(t.x)
            } else if (k == K_BOX) {
                if (Math.abs(dx) < 9 && Math.abs(t.y - 6 - (y - 6)) < 11 && !dead) {
                    if (attacking()) {
                        t.alive = false
                        const r = randint(0, 9)
                        if (r < 4) { sparks += 10; pop("+10", t.x, t.y - 16) }
                        else if (r < 7) { shield = true; pop("SHIELD", t.x, t.y - 16) }
                        else if (r < 9) { shoesT = 10; pop("SPEED UP", t.x, t.y - 16) }
                        else { lives++; pop("1-UP", t.x, t.y - 16) }
                        if (!onGround) vy = Math.min(vy, -200)
                        music.baDing.play()
                    } else if (onGround && Math.abs(dx) < 10) { gs = 0; x = t.x - OS.sgn(dx) * 10 }
                }
            } else if (k == K_CRAWL || k == K_FLY || k == K_ROLLER) {
                if (k == K_CRAWL || k == K_ROLLER) {
                    const sp = k == K_ROLLER ? 70 : 25
                    if (t.vx == 0) t.vx = -sp
                    t.x += t.vx * dt
                    const s = surf(t.x)
                    if (s == PIT || Math.abs(s - t.y) > 10) { t.vx = -t.vx; t.x += t.vx * dt * 2 } else t.y = s
                    if (k == K_ROLLER) t.a += t.vx * dt * 0.2
                } else t.y = t.a + Math.sin(t.t * 3) * 10
                if (Math.abs(dx) < 10 && Math.abs(dy) < 11 && !dead) {
                    if (k == K_ROLLER && !(!onGround && vy > 0)) hurt(t.x)        // spikes: only a stomp from above works
                    else if (attacking()) smash(t)
                    else hurt(t.x)
                }
            } else if (k == K_CHECK) {
                if (x > t.x && checkX < t.x) { checkX = t.x; OS.blip(1100, 100) }
            } else if (k == K_GOAL) {
                if (x > t.x && clearT <= 0 && !(boss && boss.alive)) {
                    clearT = 3
                    const tb = time < 60 ? 5000 : (time < 90 ? 3000 : (time < 150 ? 1000 : 0))
                    score += tb + sparks * 100
                    music.powerUp.play()
                }
            } else if (k == K_BOSS) {
                if (camX < arenaL - 6) continue
                t.x += t.vx * dt
                if (t.x < arenaL + 20 || t.x > arenaL + 140) t.vx = -t.vx
                t.y = t.a > 0 ? surf(t.x) - 50 + Math.sin(t.t * 2) * 6 : t.y + 60 * dt
                if (t.a > 0 && Math.floor(t.t * 10) % 16 == 0 && t.vy <= 0) {
                    t.vy = 0.3
                    const b = new Thing(K_BOMB, t.x, t.y + 10)
                    things.push(b)
                }
                if (t.vy > 0) t.vy -= dt
                if (Math.abs(dx) < 14 && Math.abs(t.y - (y - 6)) < 12 && !dead && t.a > 0) {
                    if (!onGround && vy > -50 && y < t.y + 4) {
                        t.a--
                        vy = -330
                        chain = 0
                        score += 500
                        pop(t.a > 0 ? "HIT!" : "BOOM!", t.x, t.y - 16)
                        OS.blip(150, 120)
                        if (t.a <= 0) { music.bigCrash.play(); score += 5000 }
                    } else hurt(t.x)
                }
                if (t.a <= 0 && t.y > surf(t.x)) t.alive = false
            } else if (k == K_BOMB) {
                t.vy += 400 * dt
                t.y += t.vy * dt
                if (t.y > surf(t.x) - 3) { t.alive = false; continue }
                if (Math.abs(dx) < 6 && Math.abs(dy) < 8) { t.alive = false; hurt(t.x) }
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
            if (clearT <= 0) {
                OS.submitScore(11, score)
                stage++
                newStage()
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
            }
        } else {
            time += dt
            updatePlayer(dt)
        }
        updateThings(dt)
        if (popT > 0) popT -= dt
        const lead = Math.max(-40, Math.min(40, (onGround ? gs : vx) * 0.25))
        camX += (x - 80 + lead - camX) * Math.min(1, dt * 6)
        camY += (y - 72 - camY) * Math.min(1, dt * 4)
        // boss arena: the camera locks on one screen until the boss is beaten
        if (boss && boss.alive && x > arenaL) {
            camX = arenaL - 5
            if (x > arenaL + 150) { x = arenaL + 150; gs = Math.min(gs, 0); vx = Math.min(vx, 0) }
        }
        camX = Math.max(0, Math.min(LW - 160, camX))
        camY = Math.max(0, Math.min(130, camY))
    }

    // ---------- drawing ----------
    function drawZip(t: Image, px: number, py: number) {
        if (crouch && charge > 0) { t.drawTransparentImage(ballImg[Math.floor(control.millis() / 40) % 4], px - 7, py - 13); return }
        if (attacking() && !dead) {
            const fr = Math.floor(spinA + x * 0.08) % 4
            t.drawTransparentImage(ballImg[fr < 0 ? 0 : fr], px - 7, py - 14)
            return
        }
        let fr = 0
        if (dead) fr = 2
        else if (Math.abs(gs) > 250) fr = 4
        else if (Math.abs(gs) > 8) fr = 1 + Math.floor(runT) % 3
        const im = face > 0 ? pR[fr] : pL[fr]
        if (crouch) { t.drawTransparentImage(im, px - 8, py - 13); return }
        t.drawTransparentImage(im, px - 8, py - 16)
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        const cy = Math.floor(camY)
        t.fillRect(0, 0, 160, 26, 6)
        t.fillRect(0, 26, 160, 24, 5)
        t.fillRect(0, 50, 160, 70, 5)
        const co = Math.floor(cx * 0.1) % 160
        t.drawTransparentImage(far, -co, 6 - Math.floor(cy * 0.05))
        t.drawTransparentImage(far, 160 - co, 6 - Math.floor(cy * 0.05))
        const ho = Math.floor(cx * 0.35) % 160
        const hy = 70 - Math.floor(cy * 0.2)
        t.drawTransparentImage(near, -ho, hy)
        t.drawTransparentImage(near, 160 - ho, hy)
        t.fillRect(0, hy + 50, 160, 120, 8)
        // terrain: 2 px top strip, body in 16 px pattern blocks per 4 px column
        for (let sx = 0; sx < 160; sx += 4) {
            const wx = cx + sx
            const h0 = surf(wx)
            const h1 = surf(wx + 2)
            for (let k = 0; k < 2; k++) {
                const hk = k == 0 ? h0 : h1
                if (hk == PIT) continue
                const tp = hk - cy
                if (tp >= 120) continue
                t.fillRect(sx + k * 2, tp, 2, 4, 7)
                if (zone == 0 && (((wx >> 1) + k) & 3) == 0) t.fillRect(sx + k * 2, tp - 1, 1, 1, 7)
                t.fillRect(sx + k * 2, tp + 3, 2, 1, 8)
            }
            if (h0 == PIT && h1 == PIT) continue
            const hgt = h0 == PIT ? h1 : (h1 == PIT ? h0 : Math.max(h0, h1))
            const top = hgt - cy
            if (top >= 120) continue
            const bx = h0 == PIT ? sx + 2 : sx
            const bw = h0 == PIT || h1 == PIT ? 2 : 4
            // the higher neighbour's dirt fills the step between the two halves
            if (h0 != PIT && h1 != PIT && h0 != h1) {
                const up = Math.min(h0, h1)
                t.fillRect(h0 < h1 ? sx : sx + 2, up + 4 - cy, 2, Math.abs(h0 - h1), 9)
            }
            let wy = (hgt + 4) & ~15
            while (wy - cy < 120) {
                const y0 = Math.max(top + 4, wy - cy)
                const y1 = wy + 16 - cy
                let c = 9
                if (zone == 0) c = (((wx >> 4) + (wy >> 4)) & 1) == 0 ? 9 : 10
                else if (zone == 1) c = (((wy + ((wx >> 5) & 3) * 4) >> 4) & 1) == 0 ? 9 : 10
                else if (zone == 2) c = ((wx & 15) < 4 || (wy >> 4) % 3 == 0) ? 10 : 9
                else c = ((wy >> 4) & 1) == 0 ? 9 : 10
                if (y1 > y0) t.fillRect(bx, y0, bw, y1 - y0, c)
                if (zone == 2 && y0 == wy - cy) t.fillRect(bx, y0, bw, 1, 8)
                wy += 16
            }
        }
        for (let p = 0; p < plats.length; p += 4) {
            const px = Math.floor(platX(p)) - cx
            if (px > 160 || px + plats[p + 2] < 0) continue
            const py = plats[p + 1] - cy
            t.fillRect(px, py, plats[p + 2], 8, 9)
            t.fillRect(px, py, plats[p + 2], 3, 7)
            t.fillRect(px, py + 7, plats[p + 2], 1, 10)
            if (plats[p + 3] != 0) { t.fillRect(px + 2, py + 3, 3, 3, 14); t.fillRect(px + plats[p + 2] - 5, py + 3, 3, 3, 14) }
        }
        const blink = Math.floor(control.millis() / 120) % 2
        for (const th of things) {
            const tx = Math.floor(th.x) - cx
            if (tx < -24 || tx > 184) continue
            const ty = Math.floor(th.y) - cy
            const k = th.kind
            if (k == K_SPARK || k == K_LOST) {
                if (k == K_LOST && th.t > 3 && blink) continue
                if (blink) { t.fillCircle(tx, ty, 2, 3); t.setPixel(tx - 1, ty - 1, 1) } else { t.fillRect(tx - 1, ty - 2, 2, 5, 3); t.setPixel(tx - 1, ty - 1, 1) }
            } else if (k == K_SPRING) {
                const sq = th.t < 0.2 ? 2 : 0
                t.fillRect(tx - 5, ty - 6 + sq, 10, 3, 2)
                t.fillRect(tx - 5, ty - 6 + sq, 10, 1, 1)
                t.fillRect(tx - 3, ty - 3 + sq, 6, 3 - sq, 14)
            } else if (k == K_PAD) {
                t.fillRect(tx - 6, ty - 2, 12, 2, 14)
                for (let j = 0; j < 2; j++) { t.drawLine(tx - 4 + j * 5, ty - 5, tx - 2 + j * 5, ty - 3, 4); t.drawLine(tx - 2 + j * 5, ty - 3, tx - 4 + j * 5, ty - 1, 4) }
            } else if (k == K_SPIKES) {
                for (let j = 0; j < 4; j++) { t.drawLine(tx - 8 + j * 4, ty, tx - 6 + j * 4, ty - 6, 14); t.drawLine(tx - 6 + j * 4, ty - 6, tx - 4 + j * 4, ty, 14); t.setPixel(tx - 6 + j * 4, ty - 6, 1) }
            } else if (k == K_ZAP) {
                t.fillRect(tx - 1, ty - 28, 3, 28, 14)
                t.fillRect(tx - 2, ty - 30, 5, 3, 14)
                if (Math.floor(th.t / 1.2) % 2 == 0)
                    for (let j = 0; j < 6; j++) t.setPixel(tx + randint(-3, 3), ty - 4 - j * 4, j % 2 ? 7 : 1)
            } else if (k == K_CRAWL) {
                const im = th.vx > 0 ? crawlImg : crawlImg
                t.drawTransparentImage(im, tx - 7, ty - 8)
            } else if (k == K_FLY) {
                t.drawTransparentImage(flyImg[blink], tx - 6, ty - 4)
            } else if (k == K_ROLLER) {
                t.fillCircle(tx, ty - 6, 5, 14)
                t.fillCircle(tx - 1, ty - 7, 2, 1)
                for (let j = 0; j < 6; j++) {
                    const a = th.a + j * 1.047
                    t.drawLine(tx + Math.round(Math.cos(a) * 5), ty - 6 + Math.round(Math.sin(a) * 5), tx + Math.round(Math.cos(a) * 8), ty - 6 + Math.round(Math.sin(a) * 8), 12)
                }
            } else if (k == K_BOX) {
                t.drawTransparentImage(boxImg, tx - 6, ty - 11)
                t.fillCircle(tx, ty - 7, 2, blink ? 3 : 1)
            } else if (k == K_CHECK) {
                t.fillRect(tx, ty - 24, 2, 24, 14)
                t.fillCircle(tx + 1, ty - 26, 3, checkX >= th.x ? 2 : 6)
            } else if (k == K_GOAL) {
                t.fillRect(tx, ty - 30, 2, 30, 14)
                const w = Math.abs(Math.floor(Math.cos(th.t * (clearT > 0 ? 12 : 2)) * 10)) + 1
                t.fillRect(tx + 1 - w, ty - 44, w * 2, 14, boss && boss.alive ? 14 : 3)
                t.drawRect(tx + 1 - w, ty - 44, w * 2, 14, 1)
            } else if (k == K_BOSS) {
                if (th.a > 0 || blink) t.drawTransparentImage(bossImg, tx - 12, ty - 8)
                if (th.a > 0 && camX >= arenaL - 6) {
                    for (let j = 0; j < 6; j++) t.fillRect(56 + j * 8, 30, 6, 3, j < th.a ? 2 : 14)
                }
            } else if (k == K_BOMB) {
                t.fillCircle(tx, ty, 3, 15)
                t.setPixel(tx + 1, ty - 4, blink ? 4 : 2)
            }
        }
        const zx = Math.floor(x) - cx
        const zy = Math.floor(y) - cy
        if (!(inv > 0 && blink) && !over) drawZip(t, zx, zy)
        if (shield && !dead) t.drawCircle(zx, zy - 7, 10, blink ? 5 : 1)
        if (onGround && Math.abs(gs) > 300 && !dead) {
            for (let j = 0; j < 3; j++) t.drawLine(zx - face * (10 + j * 6), zy - 4 - j * 3, zx - face * (18 + j * 6), zy - 4 - j * 3, shoesT > 0 ? 3 : 1)
        }
        if (charge > 0) t.fillRect(zx - 8, zy + 2, charge * 2, 2, 4)
        if (popT > 0) OS.shadow(t, popS, Math.floor(popX) - cx - popS.length * 3, Math.floor(popY) - cy - Math.floor((0.8 - popT) * 20), 1, 15, image.font5)
        // HUD
        OS.shadow(t, "SCORE", 3, 3, 3, 15, image.font5); OS.shadow(t, "" + score, 36, 3, 1, 15, image.font5)
        const sec = Math.floor(time)
        OS.shadow(t, "TIME", 3, 11, 3, 15, image.font5)
        OS.shadow(t, Math.idiv(sec, 60) + ":" + (sec % 60 < 10 ? "0" : "") + (sec % 60), 36, 11, 1, 15, image.font5)
        OS.shadow(t, "SPARKS", 3, 19, sparks == 0 && blink ? 2 : 3, 15, image.font5); OS.shadow(t, "" + sparks, 42, 19, 1, 15, image.font5)
        t.drawTransparentImage(ballImg[0], 128, 2)
        OS.shadow(t, "x" + Math.max(0, lives), 144, 6, 1, 15, image.font5)
        if (shoesT > 0) OS.shadow(t, "FAST", 128, 18, blink ? 3 : 4, 15, image.font5)
        if (time < 2.5 && clearT <= 0) {
            t.fillRect(30, 40, 100, 26, 15)
            t.drawRect(30, 40, 100, 26, 3)
            OS.center(t, ZNAME[zone], 44, 3, image.font8)
            OS.center(t, "STAGE " + stage + (bossOn ? "  BOSS!" : ""), 56, 1, image.font5)
        }
        if (clearT > 0) {
            t.fillRect(20, 40, 120, 30, 15)
            OS.center(t, "STAGE " + stage + " CLEAR!", 44, 3, image.font8)
            OS.center(t, "SPARK BONUS " + sparks * 100, 58, 1, image.font5)
        }
        if (over) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 3)
    }

    function newStage() {
        generate()
        OS.palette(PALS[zone])
        buildZoneArt()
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

    function newGame(st: number[]) {
        stage = st ? st[0] : 1
        lives = st ? st[1] : 3
        sparks = 0
        score = st ? st[2] : 0
        shield = false
        shoesT = 0
        over = false
        dead = false
        isNew = false
        best = OS.hiScore(11)
        newStage()
    }

    export function start() {
        scene.setBackgroundColor(5)
        buildArt()
        newGame(OS.loadState())
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), score]
        })
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (over) newGame(null) })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (over) OS.toMenu() })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 5 5 9 9
9 9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 9 9 9 5 5 5 9 9
9 1 1 1 1 1 9 9 7 7 7 7 7 7 7 7 7 9 9 5 5 5 9 9
9 9 9 9 9 9 9 9 6 6 7 7 7 1 1 1 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 6 6 7 1 1 1 7 9 9 9 9 9 9 9
9 1 1 1 1 1 9 9 7 7 7 7 6 6 7 7 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 7 7 7 7 6 6 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 7 6 9 9 9 9 9 9 9
9 1 1 1 1 1 9 9 7 7 7 7 7 7 7 7 7 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 7 7 7 7 7 7 7 9 9 9 9 9 9 9 9
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
e e e e e e e e e e e e e e e e e e e e e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
4 4 4 4 e e e e 4 4 4 4 e e e e 4 4 4 4 e e e e
        `
    }

    OS.register(11, "DASH RUSH", "High-speed runner, 4 zones", "SPEED", start, icon,
        "LEFT/RT=RUN;A=JUMP (HOLD HIGH);DOWN+RUN=ROLL ATTACK;STILL+DN=CROUCH;CROUCH+A=REV SPIN DASH;RELEASE=LAUNCH DASH;SPIN=SMASH ROBOTS;CHAIN=DOUBLE POINTS;BOXES=SHIELD, SHOES;ROLLERS=STOMP ONLY;BOSS=BOUNCE ON TOP;SPARKS=100 = 1-UP")
}

// ============================================================
//  GAME 8: FIST CLASH - 1-on-1 fighting
//   Left/Right walk (hold AWAY from the opponent to block)
//   Up jump, Down crouch, A punch, B kick
//   Crouch + A low punch, Crouch + B sweep (knockdown), air A/B
//   KI BLAST      Down, Down-Forward, Forward + A
//   RISING STRIKE Forward, Down, Down-Forward + A  (anti-air, invincible start)
//   SUPER (meter full) Down, Down-Forward, Forward + B
//   Pick 1 of 6 fighters and a stage (or AUTO = each rival's home),
//   best of 3 rounds, beat 5 rivals to become champion.
//
//  Tech: fighters are drawn from ~14 rectangles per pose in two passes
//  (black outline, then colour), so any palette works and memory stays
//  tiny; each stage is pre-rendered once into one image; frame data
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
    // roster: name, gi, belt, skin, hair, hair style, hp, power %, speed %, ki colour, home stage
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
    const HOME = hex`000001000200030001000200`
    const SNAMES = ["ROOFTOP", "DOJO", "TEMPLE", "HARBOR", "AUTO"]

    class Fighter {
        def: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hit: boolean; stun: number
        crouch: boolean; back: boolean; cpu: boolean; wins: number; flash: number; projCd: number; walkT: number
        inDir: number; aiT: number; aiHold: number; meter: number
        constructor(def: number, cpu: boolean) {
            this.def = def; this.cpu = cpu; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = OS.rd(MAXHP, def); this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hit = false; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.projCd = 0; this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0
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
    let petals = 0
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
            const bands = [12, 12, 10, 10, 3, 3, 4]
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
            bg.fillRect(78, 36, 3, 10, 15); bg.fillRect(74, 40, 11, 2, 15); bg.fillRect(76, 52, 8, 2, 15)
            bg.fillRect(79, 54, 2, 12, 15); bg.fillRect(75, 62, 3, 6, 15); bg.fillRect(84, 66, 2, 2, 2)
            bg.fillRect(0, 84, 160, 12, 4)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 99; y < 120; y += 5) bg.drawLine(0, y, 159, y, 4)
            for (let k = 0; k < 11; k++) bg.drawLine(80 + (k - 5) * 16, 96, 80 + (k - 5) * 34, 119, 15)
        } else if (n == 2) {                   // temple courtyard at night, cherry trees
            const bands = [15, 15, 12, 12, 12, 10, 10]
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
            bg.fillRect(120, 70, 18, 16, 14); bg.drawRect(120, 70, 18, 16, 15); bg.drawLine(120, 70, 137, 85, 15)
            bg.fillRect(146, 30, 3, 66, 4); bg.fillRect(110, 30, 40, 3, 4); bg.drawLine(114, 33, 114, 60, 15)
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
        buildStage(stagePick == 4 ? OS.rd(HOME, p2.def) : stagePick)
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
            } else if (bEdge) {
                if (!air && p1.meter >= 100 && hasSeq(2, 3, 6)) startMove(p1, 8)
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

    function drawFighter(t: Image, f: Fighter) {
        const gi = f.flash > 0 ? 1 : OS.rd(GI, f.def)
        const belt = OS.rd(BELT, f.def)
        const skin = f.flash > 0 ? 1 : OS.rd(SKIN, f.def)
        const hair = OS.rd(HAIR, f.def)
        const style = OS.rd(STYLE, f.def)
        const pants = gi == 15 ? 12 : (f.def == 4 ? 8 : gi)
        const wide = f.def == 4 ? 2 : 0
        // shadow
        if (pass == 0) t.fillRect(Math.floor(f.x) - 9 + sx, FLOOR, 18, 2, 15)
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
        R(t, f, -6 + lean - wide, ty, 12 + wide * 2, 14, f.def == 4 ? skin : gi)
        if (f.def == 4) R(t, f, -6 + lean - wide, ty + 8, 12 + wide * 2, 6, gi)        // wrestler: bare chest
        else if (f.def != 5) R(t, f, -1 + lean, ty, 4, 6, skin)                       // open gi collar
        if (f.def == 2 && pass == 1) { R(t, f, -5 + lean, ty + 3, 2, 1, 15); R(t, f, 2 + lean, ty + 6, 2, 1, 15); R(t, f, -3 + lean, ty + 9, 2, 1, 15) }   // tiger stripes
        R(t, f, -6 + lean - wide, ty + 12, 12 + wide * 2, 2, belt)
        R(t, f, -3 + lean * 2, ty - 8, 7, 8, skin)
        const hx = lean * 2
        if (style == 0) { R(t, f, -4 + hx, ty - 9, 8, 3, hair); R(t, f, -4 + hx, ty - 9, 2, 6, hair) }
        else if (style == 1) { R(t, f, -5 + hx, ty - 10, 9, 3, hair); R(t, f, -4 + hx, ty - 12, 2, 2, hair); R(t, f, 0 + hx, ty - 12, 2, 2, hair); R(t, f, -5 + hx, ty - 8, 2, 5, hair) }
        else if (style == 2) { R(t, f, -4 + hx, ty - 9, 8, 3, hair); R(t, f, -7 + hx, ty - 8, 4, 3, hair); R(t, f, -9 + hx, ty - 6, 3, 8, hair) }
        else if (style == 4) { R(t, f, -4 + hx, ty - 9, 8, 4, 15); R(t, f, -4 + hx, ty - 4, 8, 4, 12) }
        if (style != 4 && f.def != 4 && pass == 1) { R(t, f, -4 + hx, ty - 7, 8, 1, belt == 15 ? 2 : belt); R(t, f, -6 + hx - (Math.floor(control.millis() / 200) % 2), ty - 7, 2, 1, belt == 15 ? 2 : belt) }   // headband
        if (pass == 1) R(t, f, 2 + hx, ty - 5, 1, 1, style == 4 ? 1 : 15)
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
        t.fillRect(x - 1, 3, w + 2, 8, 1)
        t.fillRect(x, 4, w, 6, 15)
        const hc = f.hp < max * 0.25 && Math.floor(control.millis() / 150) % 2 == 0 ? 4 : 5
        if (right) { t.fillRect(x + w - dW, 4, dW, 6, 2); t.fillRect(x + w - hpW, 4, hpW, 6, hc); t.fillRect(x + w - hpW, 4, hpW, 1, 1) }
        else { t.fillRect(x, 4, dW, 6, 2); t.fillRect(x, 4, hpW, 6, hc); t.fillRect(x, 4, hpW, 1, 1) }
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
        if (right) t.fillRect(mx + 40 - mw, my, mw, 3, mc); else t.fillRect(mx, my, mw, 3, mc)
        if (full) t.print("SUPER", right ? mx - 32 : mx + 44, my - 1, 9, image.font5)
    }

    function render(t: Image) {
        if (rstate == 5) { renderPick(t); return }
        if (rstate == 6) { renderStagePick(t); return }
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
    function portrait(t: Image, d: number, x: number, y: number) {
        const skin = OS.rd(SKIN, d)
        const hair = OS.rd(HAIR, d)
        const st = OS.rd(STYLE, d)
        t.fillRect(x + 4, y + 4, 14, 14, skin)
        t.fillRect(x + 2, y + 18, 18, 6, OS.rd(GI, d) == 15 ? 12 : OS.rd(GI, d))
        if (st == 4) { t.fillRect(x + 4, y + 2, 14, 7, 15); t.fillRect(x + 4, y + 11, 14, 7, 12) }
        else if (st != 3) {
            t.fillRect(x + 3, y + 2, 16, 5, hair)
            if (st == 1) { t.fillRect(x + 4, y, 3, 3, hair); t.fillRect(x + 10, y - 1, 3, 3, hair); t.fillRect(x + 15, y, 3, 3, hair) }
            if (st == 2) t.fillRect(x + 1, y + 4, 3, 14, hair)
        }
        t.fillRect(x + 7, y + 10, 2, 2, st == 4 ? 1 : 15); t.fillRect(x + 13, y + 10, 2, 2, st == 4 ? 1 : 15)
        if (st != 4) t.fillRect(x + 8, y + 15, 6, 1, 14)
        if (st != 4 && d != 4) t.fillRect(x + 3, y + 6, 16, 2, OS.rd(BELT, d) == 15 ? 2 : OS.rd(BELT, d))
    }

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
            portrait(t, i, x + 1, y + 2)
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

    function renderStagePick(t: Image) {
        t.drawImage(bg, 0, 0)
        t.fillRect(0, 0, 160, 12, 15)
        OS.center(t, "CHOOSE A STAGE", 3, 5, image.font5)
        t.fillRect(20, 40, 120, 40, 15)
        t.drawRect(20, 40, 120, 40, 5)
        OS.center(t, "< " + SNAMES[stagePick] + " >", 48, 1, image.font8)
        OS.center(t, stagePick == 4 ? "RIVAL'S HOME STAGES" : "EVERY FIGHT HERE", 62, 9, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) OS.center(t, "A: FIGHT!   B: BACK", 70, 5, image.font5)
    }

    function selKey(dx: number, dy: number) {
        if (rstate == 5) {
            const c = pick % 3
            const r = Math.idiv(pick, 3)
            pick = ((r + dy + 2) % 2) * 3 + (c + dx + 3) % 3
            OS.blip(880, 20)
        } else if (rstate == 6 && dx != 0) {
            stagePick = (stagePick + dx + 5) % 5
            buildStage(stagePick == 4 ? 0 : stagePick)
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
            else if (rstate == 5) { rstate = 6; OS.blip(990, 40); buildStage(stagePick == 4 ? 0 : stagePick) }
            else if (rstate == 6) { music.powerUp.play(); beginRun() }
            else aEdge = true
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate == 4) OS.toMenu()
            else if (rstate == 5) OS.toMenu()
            else if (rstate == 6) { rstate = 5; buildStage(0) }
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
        "LEFT/RT=WALK;AWAY=BLOCK;UP=JUMP;DOWN=CROUCH;A=PUNCH;B=KICK;DOWN+A=LOW PUNCH;DOWN+B=SWEEP;AIR A/B=JUMP ATTACKS;D,DF,F+A=KI BLAST;F,D,DF+A=RISING STRIKE;D,DF,F+B=SUPER (FULL);HITS=FILL SUPER")
}

// ============================================================
OS.volume("VOLUME 2: ARCADE")
OS.boot()
