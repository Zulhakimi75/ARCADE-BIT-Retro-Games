// ============================================================
//  CYTRON-RETRO  (BIT-OS 6)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 4: HALLOWED BOUND
//   HALLOWED BOUND  dark-fantasy beast-binding RPG (the whole cartridge)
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

    // three save slots per game: slot 0 keeps the old key, so older saves still load
    let slot = 0
    function sk(p: string, id: number, n: number): string { return p + id + (n ? "s" + n : "") }
    export function onSave(f: () => number[]) { saveHook = f }
    export function hasSave(id: number): boolean {
        for (let n = 0; n < 3; n++) if (settings.exists(sk("sv", id, n))) return true
        return false
    }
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
        settings.writeNumberArray(sk("sv", id, slot), a)
        settings.writeString(sk("sl", id, slot), saveLabel)
        toast(quiet ? "AUTOSAVED" : "GAME SAVED")
        return true
    }
    export function clearSave() {
        const id = games[curGame].id
        settings.remove(sk("sv", id, slot))
        settings.remove(sk("sl", id, slot))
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
        // (the box holds four rows; whatever is left, even a short last row, goes on a new page)
        tkRows = []
        while (txt.length > 0) {
            if (tkRows.length == 4) { tkLines.insertAt(tkI + 1, ln.substr(0, 2) + txt); break }
            let cut = txt.length
            if (cut > 19) {
                cut = 19
                while (cut > 0 && txt.charAt(cut) != " ") cut--
                if (cut == 0) cut = 19
            }
            tkRows.push(txt.substr(0, cut))
            txt = txt.substr(txt.charAt(cut) == " " ? cut + 1 : cut)
        }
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
        tkLines = lines.slice(); tkNames = names; tkFaces = faces; tkCol = col; tkDone = done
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
        if (name.length < 11) t.print(name, 148 - name.length * 6, 13, 9, image.font5)    // only when it clears the title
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

    export function closeMenu() {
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
        // banners (autosaved, low battery) along the top
        scene.createRenderable(1000, function (t: Image, c: scene.Camera) {
            if (menuOn) return
            if (toastT > control.millis()) {
                t.fillRect(0, 0, 160, 10, 15)
                t.fillRect(0, 10, 160, 1, 1)
                center(t, toastMsg, 2, 1, image.font5)
            }
        })
    }

    // ---------- title screen (same layout for every game) ----------
    let tItems: string[] = []
    let tSel = 0
    let tView = 0
    let tIcon: Image = null
    let tHas = false
    let tLabel = ""
    let tAsk = false                // asking before a new game overwrites a used slot
    // left / right on NEW GAME or CONTINUE: the save slot
    function slotTap() {
        if (tView == 1 || tSel > 1) return
        slot = (slot + (controller.right.isPressed() ? 1 : 2)) % 3; tAsk = false; readSlot(); blip(880, 20)
    }
    function readSlot() {
        const id = games[curGame].id
        tHas = settings.exists(sk("sv", id, slot))
        tLabel = tHas && settings.exists(sk("sl", id, slot)) ? settings.readString(sk("sl", id, slot)) : ""
    }

    function startGame(cont: boolean) {
        const g = games[curGame]
        loaded = null
        if (cont) {
            const a = settings.readNumberArray(sk("sv", g.id, slot))
            if (a && a.length > 0) loaded = a
        }
        settings.writeNumber("ls" + g.id, slot)
        tIcon = null
        game.popScene()
        installExit()
        g.start()
    }

    function titlePick() {
        if (tView == 1) return
        const it = tItems[tSel]
        if (it == "CONTINUE" && !tHas) { blip(220, 60); return }
        if (it == "NEW GAME" && tHas && !tAsk) { tAsk = true; blip(330, 60); return }
        music.powerUp.play()
        if (it == "NEW GAME") startGame(false)
        else if (it == "CONTINUE") startGame(true)
        else if (it == "MOVE LIST") { tView = 1; mvScroll = 0 }
        else toMenu()
    }

    function title() {
        const g = games[curGame]
        loadMoves(g)
        slot = settings.exists("ls" + g.id) ? settings.readNumber("ls" + g.id) : 0
        tAsk = false
        readSlot()
        tItems = ["NEW GAME", "CONTINUE", "MOVE LIST", "BIT-OS HOME"]
        tSel = tHas ? 1 : 0
        tIcon = g.icon().doubled()
        const hs = hiScore(g.id)
        image.setPalette(DEF)
        game.pushScene()
        scene.setBackgroundColor(15)
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(-1); else { tSel = (tSel + 3) % 4; tAsk = false; blip(660, 20) }
        })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () {
            if (tView == 1) scrollMoves(1); else { tSel = (tSel + 1) % 4; tAsk = false; blip(660, 20) }
        })
        controller.left.onEvent(ControllerButtonEvent.Pressed, slotTap)
        controller.right.onEvent(ControllerButtonEvent.Pressed, slotTap)
        controller.A.onEvent(ControllerButtonEvent.Pressed, titlePick)
        const back = function () { if (tView == 1) tView = 0; else if (tAsk) tAsk = false; else toMenu() }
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
            t.print(tAsk ? "OVERWRITE? A:YES B:NO" : "<" + (slot + 1) + "> " + (tHas ? tLabel.substr(0, 14) : "EMPTY"), 6, 111, tAsk ? 2 : (tHas ? 7 : 12), image.font5)
            if (!tAsk && Math.floor(ms / 400) % 2 == 0) t.print("A OK", 130, 111, 1, image.font5)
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
//  HALLOWED BOUND - dark-fantasy beast-binding RPG (a whole cartridge)
//   The Lantern Flame that kept the Vale of Hallow alive is guttering.
//   The Hollow King drinks what is left of it, and where its light fails
//   beasts go HOLLOW (violet aura, red eyes). Wren, the last warden's
//   child, carries her mother's soul lantern: it burns the dark out of
//   a beaten beast and binds it to her, hallowed.
//
//   OVERWORLD  D-pad walk; A talks, opens chests, reads stones and uses
//              shrines (from beside them too); B opens the field menu:
//              beasts, Wren, equipment, the bag. Faint wind blows toward
//              the next objective. Fifteen areas: Ashfall (the hub), the
//              woods, marsh, crag, chapel, crypt, deeps, the Blighted
//              Bastion, Frostfell, the Drowned Cathedral, the Ashen Forge,
//              the Gloamwood, the Catacombs, the Hollow and the Throne.
//   SHRINES    Rest (heal, save, where you wake), level Wren up with
//              embers (vigor, will, might, skill, arcana) and travel
//              between every shrine you have lit.
//   BATTLE     Wren fights beside the lead beast: FIGHT with her weapon
//              (+1 focus), SKILL (focus: guard, cleave, rally, whirl),
//              MAGIC (MP: up to eight spells), ITEM, SWAP, RUN; then the
//              beast's move, then the foe. Hollowed foes wear shadows that
//              halve your hits; they gather darkness you guard or seal.
//              A beaten wild beast may linger (30%, more with a bell or
//              binding ash): bind it, or let it rest. Beasts evolve.
//   GEAR       Twelve weapons (Grisk upgrades them with emberstones),
//              eight charms (two worn), nine kinds of item, four shops.
//   STORY      Beat Vesper at the chapel, then claim the four Lord
//              Embers (the Pale Lich, the Colossus, the Drowned Saint,
//              the Rime Wyrm) to open the Hollow. Optional bosses: the
//              Goblin King, Bog Mother, Bone Tyrant, Ashen Knight (who
//              guards Frostfell), Forge Titan, Moonlit Beast, Dungeon
//              Lord, and Sir Calder. Three endings.
//
//  Tech: maps up to 32x24 tiles, run-length coded, one palette per area;
//  a lantern light (per-row spans) in the dark places; the route to the
//  objective found by a breadth-first search over the area links.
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
        f f f f 6 f f f f f f 6 f f f f
        f d d d d d d 7 7 d d d d d d d
        b d d d d d 7 6 1 7 d d d d 6 d
        f 6 d d d d 6 1 6 6 d d d d d d
        c d d d d 7 6 1 6 6 7 d d d d d
        f d d d 7 6 6 1 6 6 6 7 d d d d
        f d d d 7 6 6 1 6 1 6 7 d d d d
        f d d d d 7 6 1 6 6 7 d d d b d
        f f c f f f 6 1 6 6 f f f f f f
        d d d d d d 7 6 6 7 d d d 6 d d
        d d 6 d d d d 7 7 d d d d d d d
        d d d d d d d d c d d d d d d d
        d d d f c c c c c c c c f d d d
        d c d f c c c c c c c c f d d d
        d d d f c c c c c c c c f d d d
        d d d f d d d d d d d d f d d b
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

    // ---- art generated by art/hb_art.py ----
    const TILE2: Image[] = [
    img`
        c d d d f d f d d d d d d d d d
        d d d d f d d d d c d d d d f c
        d d f f d d d d d f d d d f d d
        d d d f d d d d d d d d f f d d
        d d d f f d d d d d d f f d f f
        d f f d f f d d d d f f d d d d
        c d d d d f f d d d f d d d d d
        d d d d d 3 f f f f d c f d f d
        d d c d d d d f f d d f d d d d
        d d d d d d f f f d f d d d d d
        d d d d d d d f f f d d d d d d
        d d d d d d d f f d d d d d d d
        d d d d d d c f f d d f d d d d
        c d d d d d d f f d c d d d d 3
        d d d d d d d f f c d d d d d d
        d d d 3 d d f d f d d d d d d d
    `,
    img`
        d d d d e d d d d d d d d d d d
        d d d e d d d d e d d d d f d d
        f d d d d d e d d d d d d d d d
        d d d e f d d d d d d d d d d d
        d d d d e d d d d d d d d d d d
        f d d d e e d e d d e d d d d d
        d d d d d e d d e d d d d d d d
        e d d d e e d d e d e e f d d d
        d e e d e d d e d d e e d d e d
        d e d d e d d e d d e d e e d d
        d d d d c d d 1 d d d d e d d d
        d d d d c d d c d d 1 d d d d d
        d 1 d c c d d c e f c d d 1 d c
        d c f c d d c d d c c d d c d c
        c d d c d d c d d c d d c d d c
        c d d c d d c d d c d e c d d c
    `,
    img`
        1 c c c c c c c c c c c c c c c
        c c 1 c c c c c c c c c c c c c
        c c c c 1 c c c c c c c c 1 d c
        c c c c c c c c c c c c c d c c
        c c c 1 c 1 c c c c c c c c c c
        c c c c c c c c c c c c c c c c
        c c c c c c c c 6 c c c c c c c
        c c c c c c c d c c c c c c c c
        c c c c c c c 6 c c c c c 1 c c
        c c c c c c c c c c c c c c c c
        c c c c c c c c c c c c c c 1 c
        c c c c c c c c c c c c c d c c
        c c c c c c c c c c c c c c 1 c
        c c c c c c c c c c c c c c d c
        c c c c c c c c c c c c c c c c
        c c c c c c c c c c c c c c c c
    `,
    img`
        c c c c c c 1 c c c c c c c c c
        c c c c c c c 1 1 1 1 c c c c c
        c c c c c c 1 1 1 1 1 1 c c 1 c
        c c c c c c c 1 1 1 1 c c c c c
        1 1 1 1 c c c d c c c c c c c c
        1 1 1 1 1 c 1 1 c c c c c c c c
        1 1 1 1 c c c c c c c c c c c c
        d c c c c c c c c c c c c c c 1
        c c c c c c c c c c c 1 1 1 1 c
        c c c c c c c c c c 1 1 1 1 1 1
        c c c c 1 1 1 1 c c c 1 1 1 1 c
        c c 1 1 1 1 1 1 1 c c d 1 c c c
        c c d c 1 1 1 d c c c c d c c c
        c c d c d c c d c c c c d c c c
        c d c d c c d c c c c d c c c c
        c d c c 1 c d c c c c d c c c c
    `,
    img`
        c c c c c c c c c c c c c c c c
        c c 1 c c c c 6 6 c c c c c c c
        c c c c c c 6 6 1 6 6 c c c c c
        c c c c c 6 6 1 6 6 6 6 c c c c
        c c c c 6 6 1 1 7 7 6 6 6 c c c
        c c c 6 6 6 1 7 7 1 7 6 6 c c d
        c c c 6 6 1 7 7 7 1 7 7 6 c c c
        c c 6 6 6 6 7 7 7 7 1 7 6 6 d d
        c c 6 6 6 6 7 7 7 7 1 7 6 6 c c
        c c 6 6 6 7 7 7 7 7 1 7 6 6 c 6
        c c 6 6 6 7 7 7 7 7 1 7 6 6 c c
        c c 6 6 6 7 7 7 7 7 7 1 6 6 c c
        c 6 6 6 6 7 7 7 7 7 7 1 6 6 6 c
        c 6 6 6 7 7 7 7 7 7 7 7 6 6 6 c
        c 6 6 6 7 7 7 7 7 7 7 7 6 6 6 c
        d d d d d d d d d d d d d d d d
    `,
    img`
        2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2
        2 4 4 4 4 2 2 2 3 3 2 2 2 2 2 2
        4 4 4 4 4 4 2 2 2 2 3 3 3 3 2 2
        4 4 4 5 4 4 2 2 4 4 4 4 2 2 3 3
        2 4 4 4 4 2 2 4 4 4 4 4 4 2 2 2
        2 2 2 2 2 2 2 4 4 4 5 4 4 2 2 2
        2 2 2 2 2 2 2 2 4 4 4 4 2 2 2 2
        3 3 2 2 2 2 2 2 2 2 2 2 2 2 2 2
        2 2 3 3 3 2 2 2 2 2 2 2 2 2 2 2
        2 2 2 4 4 3 3 2 2 3 2 2 2 2 2 2
        2 2 4 4 4 4 4 4 2 2 3 4 4 4 4 2
        2 2 4 4 4 5 4 4 2 2 4 3 3 4 4 4
        2 2 2 4 4 4 4 2 2 2 4 4 3 3 4 4
        2 2 2 2 2 2 2 2 2 2 2 4 4 4 3 2
        2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 3
        2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d d d d d d f f d d d d d d f
        f d d d d d d f f d d d d d d f
        f d d d d d d f f d d d d d d f
        f d d d d d d f f d d d d d d f
        f d d d d d d f f d d d d d d f
        f 3 3 3 3 3 3 f f 3 3 3 3 3 3 f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        d d d f f d d d d d d f f d d d
        d d d f f d d d d d d f f d d d
        d d d f f d d d d d d f f d d d
        d d d f f e d d d d d f f d d d
        d d d f f d d d d d d f f d d d
        3 3 3 f f 3 3 3 3 3 3 f f 3 3 3
        f f f f f f f f f f f f f f f f
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d c d d d d d f d c d d d d d
        f d d d d d d d f d d d d d d d
        f d d d d d d d f d d d d d d d
        f f f f f f f f f f f f f f f f
        d d d d f d c d d d d d f d c d
        d d d d f d d d d d d d f d d d
        b d d d f d d d d d d d f d d d
        f f f f f f f f f f f f f f f f
        f d c d d d d d f d c d d d d d
        f b d d d d d d f d d d d d d d
        f d d d d d d d f d d d d d d d
        b b b b b b b b b b b b b b b b
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
    `,
    img`
        f f f f f f c f f f f f f f f f
        f c d d d d d d d d d d c d b d
        f d d c d d d d d d d d d d d d
        f d d d d d d d d d d d d d d d
        f c d d d d d d d d d d d d d d
        f d 3 3 3 3 3 3 3 3 3 3 3 3 d d
        f d 5 3 3 3 3 3 3 3 3 3 3 5 d d
        f d 5 e 4 e e e e e e 4 e 5 d d
        f f 5 e e e e 5 5 e e e e 5 f f
        d d 5 5 5 5 5 f 5 5 5 5 5 5 d d
        d d 5 e e e e 5 5 e e e e 5 c d
        d d 5 e e e e e e e e e e 5 d d
        d d 5 e e e e e e e e e e 5 d d
        d f 5 e e e e e e e e e e 5 f d
        d f f f f f f f f f f f f f f d
        d d d f f f f f f f f f f d d d
    `,
    img`
        f f f c f f f f f f f f f f f f
        f d d d d d d d d d d d d d d d
        f d d d d d d d d d d d d b d d
        f d d d d d d d d d d d d c d d
        f d d d d d 4 d d d d d d d d d
        f d d d d d 5 d d d d d 4 d c d
        f d d d d d c 1 d d d d 5 d b d
        f d d 4 d d 1 1 d d d d c 1 d d
        f f c 5 f f 1 1 f 4 f f 1 1 f f
        d d d c 1 d 1 1 f 5 d c 1 1 d d
        d d d 1 1 d 1 1 f c 1 c 1 1 d d
        d d c 1 1 d 1 1 f 1 1 d 1 1 d d
        d d d 1 1 d 1 1 f 1 1 d 1 1 d d
        d d d 1 1 d 1 1 f 1 1 d 1 1 d d
        d c c c c c c c c c c c c 1 1 d
        d c c c c c c c c c c c c 1 1 d
    `,
    img`
        f f f f f f f 1 c f f f f f f d
        f d d d d d c c c d d d d d d d
        f d d d d d c d d d d d d d d d
        f d d d d d c f c f d d d d d d
        f d d d d d c c c d d d d d d d
        f d d d d d c c c d d d d d d d
        f d d d d d c c c d d d d d d d
        f d d d d d c c c c d d d d d d
        f b f f d d c c c c d d f f f f
        d d d d d d c c c c d d d d d d
        d d d d d d c c c c d d d d d d
        d d d d d c c c c c d d d d d d
        d d d c 1 1 1 1 1 1 1 1 d d d d
        d d d c c c c c c c c c d d d d
        d d d c c c c c c c c c d d d d
        d d d d d d d d d d d d d d d d
    `,
    img`
        f f f f f f f f f f f f f f f f
        f 7 d 7 7 7 7 f f 7 7 7 7 7 7 f
        f 7 7 7 7 7 7 f f 7 7 7 7 7 7 f
        f 7 7 7 6 6 6 6 f 7 7 7 7 7 7 f
        f 7 7 7 7 7 7 f f 7 7 7 7 7 7 f
        f 7 7 7 7 7 7 f f 6 6 6 6 7 7 f
        f 7 7 7 7 7 7 f f 7 7 7 7 7 7 f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        7 7 7 f f 7 7 7 7 7 7 f f 7 7 7
        7 7 7 f f 7 7 7 7 7 7 f f 7 7 7
        7 7 6 6 6 6 d 7 7 7 7 f f 7 7 7
        7 7 7 f f 7 7 7 7 7 7 f f 7 7 7
        7 7 7 f f 7 7 7 7 7 7 6 6 6 6 7
        7 7 7 f f 7 7 7 7 7 7 f f 7 7 7
        f f f f f f f f f f f f f f f f
    `,
    img`
        f 1 f f 1 f f 1 f f 1 f f 1 f f
        f c f f c f f c f f c f f c f f
        f c f f c f f c f f c f f c f f
        d d d d d d d d d d d d d d d d
        f c f f c f f c f f c f f c f f
        f c f f c f f c f f c f f c f f
        f c f f c f e e e e c f f c f f
        f c f f c f e f e e c f f c f f
        f c f f c f e e e e c f f c f f
        f c f f c f e e e e c f f c f f
        f c f f c f f c f f c f f c f f
        d d d d d d d d d d d d d d d d
        f c f f c f f c f f c f f c f f
        f c f f c f f c f f c f f c f f
        f c f f c f f c f f c f f c f f
        f d f f d f f d f f d f f d f f
    `,
    img`
        d d e e d d d d d d d d d d e d
        d d d d d d d d d d d d d d d d
        d c c d d e d c c d d d d c c d
        d c c d d d d c c e d d d c c d
        d c c d d d d c c d d d d c c d
        d c c d d e d c c d d d d c c d
        d c c d d d d c c d d d d c c d
        d c c d e e d c c d d e d c c d
        f c c d e e d c c d e e d c c d
        d c c d e d d c c d e d d c c d
        d c c d c d d c c d e d d c c d
        d c c d d d d c c d d d d c c d
        d c c c c d d c c e c d d c c c
        d c c c d d c c c c c d d c c c
        c f c c d e c f c c d d c f c c
        c d d c d f c d d c d d c d d c
    `,
    img`
        e e e e f e e e e e e f e e e e
        e e e e e f f f f f f e e e e e
        e e e e e f 6 6 6 6 f e e d e e
        e e e e e f 6 1 6 6 f e e d e e
        e e e e e f 6 6 6 6 f e e e e e
        e e e e e f f f f f f e e e e e
        e e d e e e e f f e e e e e e e
        e e e e e d e f f e e e e e d e
        e e d e e e e f f 3 e e e e e e
        e e e d 3 e e f f e e e e e e e
        e e e e e e 3 f f e e e e e e e
        e e e e e e e f f e e e e e e e
        e e c e e e d f f e e e e e e e
        e e e d d e e f f e e e e e e e
        e e e e e f f f f f f e e e e d
        e d e e e f f f f f f e e e e e
    `,
    img`
        f f f b f f b f f f f f f f f f
        f f f f f f d f b f f f f f b f
        c c c c c c c c c c c c c c c c
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e d e f e d e f e d e f e d e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f e e e f e e e f e e e f e e e
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f d
    `,
    img`
        f f f f f f f f f f f f 9 f f f
        f f f f f f 9 9 9 f f f f f f f
        9 f 9 f b f f f f 9 b a b f f f
        f 9 f f f f f f f f b b 6 f f f
        f f b a b f f f f 9 f c f f f f
        9 f b b 6 f f f f f f c f f f f
        f f f c f f f f f b f f f f f f
        f f f c f f f f f f f 9 f f f f
        f f 9 f f b f f f 9 f f f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f b b a b b f f f f f
        f f f f f f b b b 6 b f f f f f
        f f f f f f f f c f f f b b a b
        f f f f f f f f c f f 9 f b b 6
        f f f f f f f f 9 f f f 9 f c f
        f f 9 f f f f f b f f b f f c f
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d d d d d d d d d d d d c d d
        f d d c c d d d d d d d d d d d
        f d c 1 c c d d d d d d d d d d
        f d c c c c d d d d d d d d d d
        f d d c c d d d d d 1 c d d d d
        f d d d d d d d d d c c b d d d
        f d d d d d d d d d d d d d d d
        f 1 c f f f f f f f f f f f f f
        d c c d d d d d f c d d d d d d
        d d d d d c c d f d d d d d d d
        b d d d c 1 c c f c d d d d d d
        d d d c c c c c f d d d 1 c d d
        b d d d d c c d c d d d c c d d
        d d d d d d d d f d d d d d d d
        d d d d d d d d f d d d d d d d
    `,
    img`
        f f f f c f f f f f f f f f f f
        f d d d d d d d d d d d d d d d
        f d d c d b d d d d d d c d d d
        f d d c c c c c d c c c d c c c
        f c d c c c c c d d d d d d d d
        f d d d c c c d d c c c d d c d
        f d d d c c c d c c d d d c c c
        f d d d c d d d d c c d d d d d
        f f f d d d c f c f d c c f f d
        d d d d d c c c f d d d d c d d
        d d d d d c d c d d c d d d d c
        d d d d b c d d d d d c c d d d
        d d d d d d d d c d d d 1 d d d
        d d d d d c c d f c d d d c d d
        d d d d d d c d f d d d d d c d
        d d d d d d c d d d c d d d d d
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d d d d e e e e e e d d d d d
        f d d d e e 3 3 3 3 e e c d d d
        f d d d e 3 3 3 3 3 3 e d d d d
        f d d e 3 3 3 3 3 3 3 3 e d d d
        f d d e 3 3 e e e e e 3 e d d c
        f d d e 3 3 3 3 3 3 3 3 e d d c
        f d d e e 3 3 3 5 3 3 e e d d d
        f f f f e 3 3 3 3 3 3 e f f f f
        d d d d e 3 3 3 3 3 3 e d d d d
        d d d d e 3 e e e e e e d d d d
        d d d d e 3 3 3 3 3 3 e b d d d
        d d d d e e 3 3 3 3 e e d d d d
        d d d d d e 3 3 3 3 e d d d d d
        d d d d d e e e e e e d d d d d
        d c d d d d d d f d d d d d d d
    `,
    img`
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        f c c c c c c c c c c c c c c f
        f c c c c c c c c c c c c c c f
        f f f f f f f f f f f f f f f f
        f f c c c c c c c c c c c c f f
        f f c c c c c c c c c c c c f f
        f f f f f f f f f f f f f f f f
        f f f d d d d d d d d d d f f f
        f f f d d d d d d d d d d f f f
        f f f f f f f f f f f f f f f f
        f f f f d d d d d d d d f f f f
        f f f f d d d d d d d d f f f f
        f f f f f f f f f f f f f f f f
        f f f f f d d d d d d f f f f f
        f f f f f d d d d d d f f f f f
    `,
    img`
        b f f 5 f f 5 f f 5 f f 5 f f f
        f c d 5 d d 5 d d 5 d d 5 d d d
        f d d 5 5 5 5 5 5 5 5 5 5 d d d
        f d d f b b b b b b b b f d d d
        f d d f b b b b b b b b f d d d
        f d d f b b b b 2 b b b f d b d
        f d d f b b b b b b b b f d d d
        f d d f b b b b b b b b f d d d
        f f f f b b b b b b b b f f f f
        d d b b b b b b b b b b b b d d
        d d b b b b b b b b b b b b d d
        d d b b b b b b b b b b b b d d
        d d d f f f f f f f f f f c d d
        d d b f f f f f f f f f f b d d
        d d b b b b b b b b b b b b d b
        d d b b b b b b b b b b b b d d
    `,
    img`
        f f f f f f f f f f f f f f f f
        f 7 7 7 7 7 7 f f 7 7 7 7 7 7 f
        f 7 d 7 7 7 7 f f 7 7 7 7 7 7 f
        f 7 7 7 6 6 6 6 f 7 7 7 7 7 7 f
        f c c c c c c c c c c c c c c f
        f e e e e e e e e e e e e e e f
        f e e e e e e e e e e e e e e f
        f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f
        f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f
        7 3 3 3 3 3 3 3 3 3 3 3 3 3 3 7
        7 3 3 3 3 3 3 3 3 3 3 3 3 3 3 7
        7 3 3 3 3 3 3 3 3 3 3 3 3 3 3 7
        7 f 7 f f 7 7 7 7 7 7 f f 7 f 7
        7 f 7 f f 7 7 7 7 7 7 6 6 6 f 7
        7 f 7 f f 7 7 7 7 7 7 f f 7 f 7
        f f f f f f f f f f f f f f f f
    `,
    img`
        f f f f f f f f f f f f f f f f
        f d c d d d d d 2 d c d d d d d
        f d d d d d d 4 4 d d d d d d d
        f d d d d d 4 4 4 4 d d d d d d
        f f f f f f 4 5 5 4 f f f f f f
        d d d d f d 4 5 5 4 d d f d c d
        d d d d f d 4 5 5 4 d d f d d d
        d d d d f d c 4 4 c d d f d d d
        f f f f f f f e e f f f f f f f
        f d c d d d d e e d c d d d d d
        f d d d d d d e e d d d d d d d
        f d d d d d d e e d d d d d d d
        b b b b b b b e e b b b b b b b
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
    `
    ]
    const CHEST_OPEN = img`
        f f f f b f f f f f f f f f f f
        f c d d d d d d d d d d d d d d
        f d d c c d d d d d b d d d d d
        f d b d d d d d d d d d d d d d
        f d e e e e e e e e e e e e d d
        f d e f f f f f f f f f f e c d
        f d e f f f f f f f f f f e d d
        f d e e e e e e e e e e e e d d
        f f 5 5 5 5 5 5 5 5 5 5 5 5 f f
        d d e f f f f f f f f f f e d d
        d d e f f f f d f f f f f e d d
        d d e f f f f f f f f f f e d d
        d b e f f f f f f f f f f e d c
        d f e e e e e e e e e e e e f d
        d f f f f f f f f f f f f f f d
        d d d f f f f f f f f f f d d d
    `
    const NPCS2: Image[] = [
    img`
        . . . . . . f f f 2 f . . . . .
        . . . . . f c c 2 c 2 f . . . .
        . . . . f c c c c c c f . . . .
        . . . . f c c c c c c f . . . .
        . . . f c f f f f f f c f . . .
        . . . . f c c c f c c 1 f . . .
        . . . f 1 c c c c c c d d f . .
        . . . f c c c c c c c d d f . .
        . . . f c c c c c c c d d f . .
        . . . f c c c c c c c d d f . .
        . . f 1 c c c c c c c d d f . .
        . . f c c c c c c c c d d f . .
        . . f c c c c c c c c d d f . .
        . . f d d c c d d c c d d f . .
        . . . f f f f f f f f d d f . .
        . . . . . f f . . f f f f . . .
    `,
    img`
        . . . . . . . . . . . . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f 2 f 2 f . . . . .
        . . . . f 1 1 1 1 1 f . . . . .
        . . f . f 1 1 1 1 1 1 f . f . .
        . f b f . f 1 1 1 1 f f f b f .
        . f b f f f f f f f f d f b f .
        . f b f f f f f f f f d f b f .
        . f b f f f f f f f f d f b f .
        . f b f f f f f f f f f f b f .
        . f b f f f f f f f f f d b f .
        . f b d d f f d d f f d d b f .
        . . f f f f d f f d d f f f . .
        . . . . f d d f . f f . . . . .
    `,
    img`
        . . . . . f f f f f f . . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f 1 1 d 1 d 1 f . . . .
        . . . . f 1 1 1 1 1 1 f . . . .
        . . . . f c c c c c c f . . . .
        . . . . f 1 c c 3 c 1 f . . . .
        . . . f 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 f . . . .
        . . . f 7 7 7 7 7 7 7 7 f . . .
        . . . f 1 1 1 1 1 1 1 1 f . . .
        . . f 1 1 1 1 1 1 1 1 1 f . . .
        . . . f f 1 1 f f 1 1 f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `,
    img`
        . . . . f c c c c c c f . . . .
        . . . f c c c c c c c c f . . .
        . . . f c c c c c c c c f . . .
        . . . . f e e e e e e f . . . .
        . . . . f e e e e e e f . . . .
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
        . . . . . . . . . . . . . . . .
        . . . . . f f f f f f . . . . .
        . . . . . f f f f f f . . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 5 f 5 5 f 5 f . . . .
        . . . . f 5 5 5 5 5 5 f . . . .
        . . . . f 5 3 3 3 3 5 f . . . .
        . . . . f b 1 1 3 1 b f . . . .
        . . . f b b b b b b b f f f . .
        . . . f b b b b b b b 5 5 5 f .
        . . . f b b b b b b b 5 4 5 f .
        . . . f b b b b b b b 5 5 5 f .
        . . f b b b b b b b b b f f . .
        . . . f f b b f f b b f f . . .
        . . . . . f f . . f f . . . . .
        . . . . . f f . . . . . . . . .
    `
    ]
    const PORT2: Image[] = [
    img`
        . . . . . f f 1 c 1 1 c c f f . . . . .
        . . . . f 1 c c c 1 1 c c c d f . . . .
        . . . . f c c c c c c c c c c f . . . .
        . . . f 1 c c c c c c c c c c d f . . .
        . . . f c c c c c c c c c c c c f . . .
        . . f 1 c c c c c c c c c c c c d f . .
        . . f c c c c c c c c c c c c c d f . .
        . . f c f 4 4 f f f f f f 4 4 f d f . .
        . . f c f f f f f f f f f f f f d f . .
        . . f c c c c c c c c c c c c c d f . .
        . . f d c c c c c c d c c c c c d f . .
        . . . f c c c d c c d c c d c d f . . .
        . . . f d c c c c c d c c c c d f . . .
        . . . . f c c c c c d c c c d f . . . .
        . . . . f d d c c c d c c d d f . . . .
        . . . . . f f c c c d c c f f . . . . .
        . . . f f f 1 c c c c c c c f f f . . .
        . f f 1 c c c c c c c c c c c c c f f .
        f 1 c c c c c c c c c c c c c c c c c f
        1 c c c c c c c c c c c c c c c c c c d
    `,
    img`
        . . b b b b b b f f f f b b f f f f b .
        . b f f f f f f f f f f f f b b b b . .
        . . b b b f f f f f f f f f f b . . . .
        . . . b f f f f f f f f f f f f b b b .
        . . b b f f f f f f f f f f f f f f f b
        . b f f f f 2 2 2 f f 2 2 2 f f f b f f
        b f b f f f 2 2 2 f f 2 2 2 f f f b b b
        . b b f f f f f f f f f f f f f f b . .
        . . b f f f f 1 1 1 1 1 1 f f f f b . .
        . . b f f f f 1 1 1 c 1 1 f f f f b . .
        . . b f f f f f 1 1 c 1 f f f f f b . .
        . . . b f f f f 1 1 c 1 f f f f b . . .
        . . . b f f f f 1 1 c 1 f f f f b . . .
        . . . . b f f f f 1 c f f f f b . . . .
        . . . . . b f f f 1 c f f f b . . . . .
        . . . . . . b b f 1 c f b b . . . . . .
        . . . b b b f f f f c f f f b b b . . .
        . b b f f f f f f f f f f f f f f b b .
        b f f f f f f f f f f f f f f f f f f b
        f f f f f f f f f f f f f f f f f f f f
    `,
    img`
        . . . . . f 1 1 1 1 1 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 1 1 1 1 1 1 1 f . . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 c f . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 c f . .
        . . f 1 c c c c c c c c c c c 1 c f . .
        . . f 1 c c c c c c c c c c c 1 c f . .
        . . f 1 c c c c c c c c c c c 1 c f . .
        . . f 1 c c 7 7 7 c c 7 7 7 c 1 c f . .
        . . f 1 c c c d c c c c c d c 1 c f . .
        . . f 1 c c c d c c c c c d c 1 1 f . .
        . f 1 1 c c c d c c c c c d c 1 1 c f .
        . f 1 1 c c c d c c c c c d c 1 1 c f .
        . f 1 1 c c c c c c c c c d c 1 1 c f .
        . f 1 1 c c c c c c c c c c c 1 1 c f .
        . f 1 1 1 c c c c c c c c c c 1 1 c f .
        . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 c f .
        . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f .
        f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f
        1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 c
    `,
    img`
        . . f c c c c c c c c c c c c c c f . .
        . f c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c f .
        . . f f 1 1 c c c c c c c c 1 c f f . .
        . . . f 1 1 c c c 1 1 1 c c c 1 f . . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f 1 1 1 1 1 f 1 1 1 f 1 1 1 c f . .
        . . f c c 1 1 1 1 1 1 1 1 1 1 c c f . .
        . . . f f 1 1 1 1 1 c 1 1 1 c f f . . .
        . . . . f c 1 1 1 1 1 1 1 1 c f 4 f . .
        . . . . . f c c 1 f f f c c f f 5 f . .
        . . . . . . f c c c c c c f f 1 1 1 f .
        . . . . . . f c c c c c c f f 1 1 1 f .
        . . . f f f d d d d d d d d f 1 1 1 f .
        . f f d d d d d d d d d d d d 1 1 1 f .
        f d d d d d d d d d d d d d d 1 1 1 d f
        d d d d d d d d d d d d d d d 1 1 1 d d
    `,
    img`
        . . f 5 5 f . . f f f f . . f 5 5 f . .
        . f 5 5 f . . f 6 6 6 6 f . . f 5 5 f .
        . f 5 f . . f 6 6 6 6 6 6 f . . f 5 f .
        f 5 5 f . f 6 6 6 6 6 6 6 6 f . f 5 5 f
        f 5 5 f f 6 6 6 6 6 6 6 6 6 6 f f 5 5 f
        f 5 5 f f 7 7 7 7 7 7 7 7 7 7 f f 5 5 f
        f 5 5 f 6 7 7 7 7 7 7 7 7 7 7 6 f 5 5 f
        f 5 5 f 6 7 7 7 7 7 7 7 7 7 7 6 f 5 5 f
        f 5 5 f 6 7 7 f 1 f f 1 f 7 7 6 f 5 5 f
        . f 5 f 6 7 7 f f f f f f 7 7 6 f 5 f .
        . f 5 5 6 7 7 7 7 7 7 7 7 7 7 6 5 5 f .
        . . f 5 6 7 7 7 7 7 7 7 7 7 7 6 5 f . .
        . . . f 5 7 7 7 7 7 7 7 7 7 7 5 f . . .
        . . . . f 7 7 7 7 7 7 7 7 7 7 f . . . .
        . . . . f 7 7 7 7 7 7 7 7 7 7 f . . . .
        . . . . f 7 7 7 7 7 7 7 7 7 7 f . . . .
        . . . f f 7 7 7 7 7 7 7 7 7 7 f f . . .
        . f f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f f .
        f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f
        7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
    `,
    img`
        . f b b b b b b b b b b b b b b b b f .
        . f b b b b b b b b b b b b b b b b f .
        . f b b b b b b b b b b b b b b b b f .
        . f b b b 5 b b b b b b b b 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 f 2 f 5 5 f 2 f 5 b b b f .
        . f b b b 5 f f f 5 5 f f f 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 5 5 5 5 5 5 5 5 5 b b b f .
        . f b b b 5 f f 5 5 5 5 5 f f b b b f .
        . . f f f 4 5 f f f 5 f f f 4 f f f . .
        . . . . . f 4 4 5 f f f 4 4 f . . . . .
        . . . . . . f f 5 5 5 4 f f . . . . . .
        . . . f f f b b b b b b b b f f f . . .
        . f f b b b b b b b b b b b b b b f f .
        f b b b b b b b b b b b b b b b b b b f
        b b b b b b b b b b b b b b b b b b b b
    `
    ]
    // one palette per area
    const APAL: Buffer[] = [
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b856783a22361e9a5ad04a24687c7c8a3c3c506a4a2e120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d024486a3e6a3a16281a9a5ad04a24688a8a9a3c3c5056402a120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86078c8a02a50506e7a342a34189a5ad04a24688a8a9a3c3c504e4428120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b87a6a4a3a30249a5ad04a24688a84783e3a3a6a4a34120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b84e64481e2a229a5ad04a24687a7a903636507a5030120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b85a4a7a241a349a5ad04a24686a6a862a26404a3050120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b84a5a3e2a4a2a9a5ad04a246874748a2e2e405a4434120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b83a7a8a1a34409a5ad04a24687a8aa02a36504a4a5a120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b85e6050262a229a5ad04a24688080883838445a3a2a120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d03a6aa88aa0b83e50709a5ad04a2468a0aabb4a50685a5a6a120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d01e4a5a3a70681834309a5ad04a246870808a2a34407a5030120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b88a4a2a3a1c149a5ad04a24688a7a703e2a266a3a22120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b834503a101c169a5ad04a24685e6a7022282e3a3024120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b84a4a3a1e1e189a5ad04a24686e6e7a2a2a344e4030120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a4a3a2a1a1a9a5ad04a24688a7a863a2a3a6a3a2a120c18`,
        hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b85a3a6a200e2a9a5ad04a24686a5a7a281e343a2030120c18`,
    ]
    // ---- art converted by art/hb_assets.py from licensed packs (see the README's credits) ----
    const MON3: Image[] = [
    img`
        . . . . . . f f f . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . f 3 3 f . f f . . . . . . . . . . . . . . . . . . . . . . . f . . . . .
        . . . . . f e e 3 3 f 3 e f . . . . . . . . . . . . . . . . . . . . . f 3 f . . . .
        . . . . f e 2 2 e 3 f f f e f . . . . . . . . . . . . . . . . . f . f f 3 e f . . .
        . . . f 3 3 3 3 3 3 f f f f e f . . . . . . . . . . . . . . . f d f f f 3 3 3 f . .
        . . f f f f f f f f f d 3 f e 3 f . . . . . . . . . . . . . . f f f f f f f f f f f
        f . f 3 3 3 3 3 f f f f f 3 e f . . . . . . . . . . . . . . . f f f f f 3 3 f 3 f .
        . . f 3 3 e e 3 f f f f f f f . . . . . . . . . . . . . . . f f f f f f 3 3 3 3 f .
        . . f e e 2 3 f f f f f f f f f . . . . . . . . . . . . . f 3 f f f f f f e 2 4 f .
        . . f e e 3 f f f f f f f f 3 3 f . . . . . f f . . f . . f 3 f f f f f f f e 4 f .
        . . f 3 3 f f f 3 3 f f f f e 3 f . . . . f 1 c f f 1 f f 3 3 f f f f f f f f 3 f .
        . . f f f 3 3 3 3 3 f f f f e 3 f . . . . . f e e e e c f e f f f f 3 3 3 3 f f f .
        . . f f 3 e e 2 e 3 f f 3 f e f f . . . . . f e 3 e c c e e f f f f 3 e e 3 3 f f .
        . f . . f e 4 4 e 3 f 3 3 f e e e f f f . f e 3 e e d c c e 3 3 3 f 3 e e e f . . f
        . . . . . f 4 e 3 f 3 3 3 f f f e 4 4 e f f e e f e e e e 3 3 e 3 f f e e f . . . .
        . . . . . . f e 3 f e e e 3 3 f f f e e c c e 4 e e e e 3 3 e 2 3 f f e f . . . . .
        . . . . . . f 3 f f 3 2 e 2 2 3 3 f f d 5 1 e e e e f 3 3 3 e e e 3 f f . . . . . .
        . . . . . . . f f 3 e f f 3 3 3 3 f 3 e f c c 5 5 e f f e 3 f f f 3 f . . . . . . .
        . . . . . . . f f f f . . f f 3 3 e f f e c e 5 1 3 f 3 e f . . . f f . . . . . . .
        . . . . . . . f . . . . . . . f 3 3 f f 5 1 c 5 5 e f 3 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f e f f . f c 5 4 5 5 e f f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f . . . f e e e 4 e f . f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f d f . f f f 3 3 f f . . f f . . . . . . . . . . . . .
        . . . . . . . . . f f . . f e f . f e 4 f f f e f . . . f f . . . . . . . . . . . .
        . . . . . . . . f c c f . f d f . f 3 e f f f 3 f . . . . f f . . . . . . . . . . .
        . . . . . . . f e f f . . f d d f f e f f f f f f . . . . . f . . . . . . . . . . .
        . . . . . . . f f . . . f d d f f e e f 3 f f . f f f . . . f f . . . . . . . . . .
        . . . . . . f e f . . . f d e f f c 3 f 3 f . . . f 3 f . f 3 f . . . . . . . . . .
        . . . . . . . f e f f . . f d f 3 c 3 3 f . . . . f e f . . f . . . . . . . . . . .
        . . . . . . . . f e e f f f e f e c 3 f . . . . . f e 3 f . . . . . . . . . . . . .
        . . . . . . . . . f e e 3 3 3 f 3 f f . . . . . . f f f . . . . . . . . . . . . . .
        . . . . . . . . . . f f f 3 f f f f . . . . . . . f f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f f 3 f . . . . . . . f f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 3 f . . . . . . . f f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f e f . . . . . . . . f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 d f . . . . . . . f 3 f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f f f f . . . . . . . f 3 f f f f . . . . . . . . . . . .
        . . . . . . . . . . . . . f f f . . . . . . . . . f . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . f . . . . . . . . . . . . . . . . . . . . . .
        . . . f . . . . f f . . . . . . . . . . . . . . . . . . . . .
        . . . f f . . f 3 3 f . . . . . . . . . . . . . . . . . . . .
        . . f 2 d f f 3 2 2 f . . . . . . . . . . . . . . . . . . . .
        . . f 2 d d d 3 4 4 f . . . . . . . . . . . . . . . . . . . .
        . f 3 d d e d d 4 2 4 f . . . . . . . . . . . . . . . . . . .
        . f 3 d 3 4 e d d 2 4 3 f . . . . . . . . . . . . . . . . . .
        f d d c e e d d f e 4 2 3 f . . . . . . . . . . . . . . . . .
        f d d d d d f 3 d d d 4 3 3 f . . . . . . . . . . . . . . . .
        f f f f d d f f d d e 5 4 e 3 f . . . . . . . . . . . . . . .
        f 2 e 3 2 2 f f f f d 4 3 d d f . . . f . . . . . . . . . . .
        . f 2 4 4 e f f f f 3 e f d f f f f f d f f f f f . . . . . .
        . f 4 5 e f f f f 3 3 f d 2 f d f d f f f d d d d f . . . . .
        . . f 3 3 f f f f 3 3 f 4 4 f d d f d f f d f f d f . . . . .
        . . . f f 3 f 3 f f f 3 e f d e f f d d f f f f d f f . . . .
        . . . . f 3 3 3 f f f 4 f d d e f d d d d f f f d f d f . . .
        . . . . . f 3 2 f f 3 e d c d d 3 f d d f d f f d f f . . . .
        . . . . . f f 3 f f 3 f f d d d d f f f f d d f d f d f . . .
        . . . . . f f f f 3 3 f f d d d d f f f f f f f f f d f . . .
        . . . . . f f f f 3 f f f f f d f f f f f f f f f f f f . . .
        . . . . . . f f f f f f f f f f f f f f f . . f d f f f . f f
        . . . . . . f f f f f f f f f f d f f f f . . f d d f f f d f
        . . . . . . f f f f f f f f f d d f f f f . . . f f f f f f f
        . . . . . . . f f f . . . f d d f . f f f . . . . f f f f f .
        . . . . . . . f f f . . . f d f f . . f f f . . . . f f f . .
        . . . . . . . f f f . . . f d f . . . . f f . . . . . f f . .
        . . . . . . . f f f . . . f f f . . . . f f . . . . . f f . .
        . . . . . . . f f . . . . f f f . . . . f . . . . . . f f . .
        . . . . . . . f f . . . . f d f . . . f f . . . . . . f f . .
        . . . . . . f f f . . . . f d f . . f f f . . . . . . f f . .
        . . . . . . f f f . . . . f d d f f f f . . . . . . . f f . .
        . . . . . . f f . . . . . f f f . f f f . . . . . . f f f f .
        . . . . f f f f . . . . f d d f . . . . . . . . . . . . . . .
        . . . f f f f f . . . . f d d f . . . . . . . . . . . . . . .
        . . . . f f f . . . . f f d d f . . . . . . . . . . . . . . .
        . . . . . . . . . . . f f f f . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . f . . . . . . . . . . . . .
        . f f f . . . . . . . . f d f f f f . . . . . . . . .
        f 1 1 1 f . . . . . . f f d d d d d f . . . . . . . .
        1 1 1 1 c f . . . . . . f a 1 a b f . . . . . . . . .
        c 1 1 c d f . . . . . . f a 1 1 a f . . . . . . . . .
        5 c c d c f . . . . . . f a a a a f . . . . . . . . .
        f 5 1 c d f . . . . . . f d 1 a f f f . . . . . . . .
        f c 1 c f . . . . . . f f f 1 c f f f f . . . . . . .
        f d c d d f . . . . f f f f d d f f f f f . . . . . .
        . f f f f . . . . . f f f f f f f f f f f f . . . . .
        . f d d f . . . . f f f d f d f d f f f f f . . . . .
        . . f d f . . . . f f f d d d d d f f f f f . . . . .
        . . . f . . . . . f f f f d d f f f f f f f f . . . .
        . . f d f . . . f f f f f f d f f f f f f f f . . . .
        . . f d f . . . f f f f f f f d f f f f f f f . . . .
        . . f d d f f f f f f f f f f f f f f f f f f f . . .
        . f d d f f f f f f f f f f f f f f f f f f f f . . .
        . . f f f f f f f f f f f d d f f f f f f f f f . . .
        . . . f f f f f f f f f f f f f f f f f f f d f f . .
        . . f d f f f f f f f f f f f f f f f f f f f f f . .
        . . . f f f f f f f f f f f f f f f f f f f f f f . .
        . . . . f f f f f f f f f f f f f f f f f f f f f . .
        . . . . f f f f f f f f f f f f f f f f f d c d f . .
        . . . . f f f f f f f f f f f f f f f f f d c c f . .
        . . . . f f f d f f f f f f f f f f f f f f d d f . .
        . . . . f f f f f . f f f f f f f f f f f f f f f . .
        . . . . f f f f . . f f f f f f f f f f f f f f f . .
        . . . . f . f . . . f f f f f f f f f f f f f f f . .
        . . . . f . f . . . f f f f f f f f f f f f f f . . .
        . . . . f . . . . f f f f f f f f f f f f f . f . . .
        . . . . f . . . . f f f f f f f f f f f f f . . . . .
        . . . . f . . . . f f f f f f f f f f f f f . . . . .
        . . . . f f . . . f f f f f f f f f f f f f . . . . .
        . . . . . f . . . f f f f f f f f f f f f f f . . . .
        . . . . . f . . . f f f f f f f f f f f f f f . . . .
        . . . . . f . . . f f f f f f f f f f f f f f . . . .
        . . . . . f . . . f f f f f f f f f f f f f f . . . .
        . . . . . f . . f f f f f f f f f f f f f f f f . . .
        . . . . . f . . f f f f f f f f f f f f f f f f . . .
        . . . . f d f . f f f f f f f f f f f f f f f f f f .
        . . . . . f . . f f f f f f f f f f f f f f f f f f f
        . . . . . . . . . . . . . . f f f f . f f f . . . . .
    `,
    img`
        . . . . . . . f f f f f f f f d f 3 3 d d f . . . . . . . .
        . . . . f f f e 3 e e e e c e e e e e d d e f . . . . . . .
        . . f f e c e c c c 1 c c c e e c e e d d 3 f . . . . . . .
        . f f f f c 1 c 1 1 c c e e f f f f f f f f . . . . . . . .
        . f f f f e d f f f f f f f f f f f f f f . . . . . . . . .
        . f f f f f f f f f f f f f d d f f f f 3 f . . . . . . . .
        f f d 3 3 f f f f f f f f e c c e 3 f f f . . . . . . . . .
        f f 3 f e f f f f f f f 3 4 5 e 4 e f 3 f . . . . . . . . .
        f f f f 3 f f f f f f f e e 4 c e e 3 f . . . . . . . . . .
        f 3 f 3 f f f f f f f f f f e c e 3 f . . . . . . . . . . .
        . f 3 3 f f f f 3 d f f 3 3 f 3 3 f f f . . . . . . . . . .
        . f f f f e f 3 e 3 3 3 f 3 e e 5 e f 3 f . . . . . . . . .
        f e f f d e 3 3 f f f 3 f f e 3 4 4 f f e f f f . . . . . .
        . f f f f d f f f f 3 e e 3 f f e c e 5 4 e e e f f f . . .
        . . . f f d f 3 e e e 4 5 5 5 e 3 2 e c c 4 4 4 e e e f . .
        . . . f f 3 e e e 4 4 5 4 1 1 4 e e 3 f 2 c e e f f f . . .
        . . f f f f f e e e 5 1 5 5 4 c e e c f f 2 f f f f f f . .
        . f e f f f f f f e c c e e e e f f e f f 3 f f f f 3 d f .
        f d e f f f f f f f e f f f f f f f f f 3 3 f f f f f 3 e f
        f d e f f 3 f f f f 3 f f d d d 3 3 f f 3 f f f f f f d f .
        f e e f f f f f f f e f d 3 3 d 3 3 f 3 f f f f f f e 3 d f
        3 3 e f f f f 3 3 f e 3 3 3 3 f 3 3 3 3 f f f f e f f 3 e d
        f 3 d 3 f f f 3 3 f e 3 d f 3 3 3 e e f 3 3 f f f f f f 3 3
        f d d 3 3 f f f f e e 3 d d e e e e f f f f f . . . . f 3 3
        f e e f e f f 3 e e e e e d f f f f f f f f f . . . . f f f
        f f 3 f f . . f f f e 3 f f . f . . f . f f f f . . . . . .
        . f 3 f . . . . . f f f . . . . . f d f f f f . . . . . . .
        . f 3 f . . . . f e 3 f . . . . . f 3 f f . . . . . . . . .
        . . f . . . . . . f f . . . . . . . f 3 f f f . f . . . . .
        . . . . . . . . . f f . . . . . . . . f f f 3 f 3 f . . . .
        . . . . . . . . f f f . . . . . . . . . . . f e f . . . . .
        . . . . . . . f 3 3 3 f . . . . . . . . . . . f . . . . . .
        . . . . . . f e f f e f . . . . . . . . . . . . . . . . . .
        . . . . . . . f . . f . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . f . . . . . . . f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f . . . . . f . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . f f . . . . . f f . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . f 3 f . . . . . f 3 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f 2 3 f . . . . . f 2 2 f . . . . . . . . . . . . .
        . . . . . . . . . . f f . . . f 2 2 f f . . . . f 2 2 f . . . . . . . . . . . . .
        . . . . . . . . . f 3 3 f . . f 3 2 2 3 f f f f 2 2 3 f . . . f f . . . . . . . .
        . . . . . . . . f 3 f 3 f . . f 2 3 3 3 3 3 3 2 2 f f . . . f 3 f . . . . . . . .
        . . . . . . . f 3 f f 3 f . . . f f 3 f 3 3 3 3 f f . . . . . f f f . . . . . . .
        . . . . . . f 3 f f f 3 2 f . . . f 3 f 3 2 3 f f . . . . . f f f f f . . . . . .
        . . . . . f 3 f f f f f 2 f . . . f 3 3 2 3 2 3 f . . . . f 3 f f f f f . . . . .
        . . . . f 3 f f f f f f 2 2 f . . f 3 3 2 2 3 3 f . . . f 3 3 f f f f f f . . . .
        . . . . . f f f f f f f 3 2 2 f f 3 2 2 2 2 3 f f f . f 3 3 3 f f f f f f f . . .
        . . . . f 3 3 f f f f f 3 3 3 3 3 3 3 2 2 2 3 f f f f 3 3 3 f f f f f f f f . . .
        . . . f 3 3 3 f f 3 f f f f 3 2 3 3 3 2 3 3 f f f f f f f f f f f 3 f f 3 f . . .
        . . f 3 3 3 3 3 3 3 3 f f 3 2 2 2 2 2 2 2 3 3 3 3 f f f f f f f 3 3 3 f 3 3 f . .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 3 2 2 3 3 f f f f 3 3 3 3 3 f 3 3 f . .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f 2 2 2 2 2 2 2 3 3 f f f f 3 3 3 3 3 f 3 3 3 f .
        . f 3 3 2 2 3 3 3 3 3 3 3 2 2 2 f 3 3 2 2 3 2 3 3 f f f f f 3 3 3 3 3 3 3 3 3 f .
        . f 3 2 2 2 3 3 3 3 2 3 3 2 2 3 3 3 2 2 2 3 3 3 f f f f f f 3 3 3 3 3 3 3 3 3 3 f
        f 3 3 2 2 2 2 3 3 2 3 2 3 2 3 f f 3 2 3 3 3 3 3 f f 3 f f f f 3 2 3 3 3 3 3 3 3 f
        f 3 2 2 2 2 2 3 3 2 3 2 3 3 f . . f 3 3 3 3 3 3 f f f . f f f f 2 2 3 3 3 2 3 3 f
        f 3 2 2 2 2 2 3 3 f 2 2 3 2 f . . f 3 3 3 3 3 f f . . . f f f f 3 2 3 3 3 2 2 3 f
        3 3 2 2 f f 2 2 f f 2 3 3 f . . f f 3 3 3 3 3 f f f . . . f f f f f 3 3 2 2 2 3 f
        3 2 2 f . . f 3 f f 2 3 f . f f f 3 f f f f f f f f . . . . f f f . f 3 f f 2 3 f
        3 2 f . . . . f f 2 2 3 f f f . f 3 3 f f f f f f f f . . . . f f . . f . . f 2 3
        3 f . . . . . . f 2 2 3 f f . f 3 3 3 3 f f f f f f f f . . . f f f . . . . f 3 3
        3 f . . . . . . f 2 2 2 f . f 3 3 3 3 3 f f f f f f f f . . f f f f . . . . . f 3
        3 f . f . . . . f 2 3 3 3 f f 3 2 3 3 3 f f f f f f f f f . f . f f . . . . . . f
        f . f 4 f . . . f 3 3 3 f f 3 3 3 3 3 3 f f f f f f f f f . . f f . . . . . . . f
        . . f 4 f . f f 3 f f f . f 3 3 3 3 3 3 f f f . f f f f f . . . f . . . . . . . .
        f f 4 2 f f 4 3 f . . . . f 3 3 3 3 3 f f f f . . f f f f . . . . f f . . . . . .
        2 4 4 2 f 2 4 f . . . . . f 2 2 3 3 f . f f f f . . f f f f . . . f f . . . . . .
        2 4 4 2 2 2 2 f . . . . . f 2 3 3 3 f . f 3 3 3 f f f f f f . . f 3 f . . . . . .
        5 4 4 4 2 2 f . . . . . . f 3 f 3 3 f . . f 3 3 3 f f f f . f f 3 3 f . . . . . .
        4 4 5 5 2 2 2 f . . . . . f 3 3 3 3 f . . f 3 3 3 f f f f f 3 3 3 f . . . . . . .
        2 4 5 5 4 2 f . . . . . . f 3 3 3 f . . . . f f 3 3 f f f 3 3 3 f . . . . . . . .
        f 2 4 4 4 2 f . . . . . . f 3 3 3 f . . . . . . f f f f f f f f . . . . . . . . .
        . f 2 f f f . . . . . . . f 3 3 3 f . . . . . . . . f f f . . . . . . . . . . . .
        . . f . . . . . . . . f f 3 3 3 3 f . . . . . . . . f f f f . . . . . . . . . . .
        . . . . . . . . . . f 3 3 3 3 3 3 f . . . . . . . . . f f f f f . . . . . . . . .
        . . . . . . . . . . . f f f f f f . . . . . . . . . . . f f f f . . . . . . . . .
    `
    ]
    const MON4: Image[] = [
    img`
        . . . . . . f f . f 3 8 e f f f . . . . . . . .
        . . . . . f e e f e 4 5 4 9 9 9 f f f f . . . .
        . . . . . f 4 8 8 5 e 2 8 5 5 4 8 e 5 e f . . .
        . . f f f d e 8 5 5 8 8 5 5 8 4 5 8 8 e f f . .
        . f 3 5 e 8 8 5 8 5 5 8 5 5 5 5 4 5 5 d d e f .
        . f e 4 8 8 4 5 8 2 4 5 5 5 5 8 e 4 4 e 8 c d f
        . f f d 8 8 8 8 5 8 5 5 8 8 8 8 8 e e 8 8 d b d
        f 3 e e 8 8 8 8 8 8 8 4 5 8 8 8 8 8 8 e e d d d
        f e 5 d 8 8 8 8 5 5 8 e 5 e 8 8 8 e d f f d f f
        f 3 e 8 8 8 8 e 5 4 8 8 e e e d d f f d 9 f . .
        f d d 8 8 8 8 8 e e 8 8 e e d f f f f f f . . .
        f d d d e c 8 8 e 8 8 e d f f d d c f . . . . .
        e e c 5 d d 8 8 d d d f f d d d f e 8 f . . . .
        e e 4 4 d d d d d f f d d c c d e c d f . . . .
        f d e e d d d f f f d c c 5 5 5 5 5 5 e f . . .
        f d d d f f f f f d d d 8 5 5 5 8 8 5 5 f . . .
        . f f f f f f f d d d d c 5 5 8 d 3 f f . . . .
        . . . . . . f d d d e d d c 5 8 e 2 3 f . . . .
        . . . . . f d e d 9 4 4 d d 8 5 8 e 8 9 f . . .
        . . . . . f 4 4 d e 8 8 d c e e c c 8 f . . . .
        . . . . f d e e 9 e 5 9 8 c e e c 5 9 f . . . .
        . . . . f d 8 c 9 e 5 9 e 5 c c c c c f . . . .
        . . . . f e d 4 d 8 8 5 e e 5 5 5 1 5 f . . . .
        . . . . f d d d d 9 8 8 8 8 9 5 5 1 5 f . . . .
        . . . . . f d d d 9 8 8 e f 8 5 5 5 8 f . . . .
        . . . . . . f d f d 8 e 8 9 c c 5 5 f . . . . .
        . . . . . . . f f e 9 9 d d d d d f . . . . . .
        . . . . . . . . f 8 8 5 9 f d 9 f . . . . . . .
        . . . . . . . . f d 8 8 f f d 9 f . . . . . . .
        . . . . . . . f d d 8 8 8 8 f f . . . . . . . .
        . . . . . . . . f f e e f e 8 f . . . . . . . .
        . . . . . . . . . . f f . f f . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . f . . . . . . . .
        . . . . . . . . . f f . f d f . . . . . . .
        . . . . . . f . f f f f f f . . f . . . . .
        . . . . . . f f 3 3 2 3 d f f f 9 f . . . .
        . . . . f f f d 3 2 2 3 9 f 2 e f . f f . .
        . . . f f 3 3 f 3 2 4 4 f 3 2 2 3 f d f . .
        . . f f f 3 2 2 2 2 3 2 2 2 2 f 3 2 f f . .
        . f 3 3 f f 3 2 2 3 f 2 2 2 3 f 3 2 3 f f .
        f e c 2 3 3 2 2 2 f f 2 3 2 3 3 3 2 4 e f .
        f 2 4 e 3 4 4 3 2 2 3 2 2 2 2 2 4 4 4 2 3 f
        f 3 e 2 2 2 2 c 4 2 2 1 2 4 4 2 4 2 3 3 f .
        . f f 3 3 2 3 3 3 3 3 e 3 3 3 3 3 3 f f . .
        . . f d e 3 d d c 8 e f f f 4 f 9 e f . . .
        . . f 9 e 5 c 5 8 e f d c 8 8 e 5 9 f . . .
        . . . f f f f 9 f f f d c 5 e d f e f f . .
        . . . . . f f e 5 e f f d c 9 e e 8 8 e f .
        . . . . . f 3 c c f c c d f f f e f d c e f
        . . . f f 3 e 5 f f e 5 5 d f f e e f f c e
        . . . f d 3 3 d f d e e 9 f . . f e f d e 8
        . . f b f d e 3 d f d 9 f . . f f f . f e e
        . . f f d d 2 e 2 3 f f d f f 9 9 f . f c f
        . . . f f f f d 2 2 e f f f 8 5 c f . f e f
        . f f . . f f d f 3 2 3 c 5 c 9 f f . . f .
        f 3 f f f 3 3 f f e f f 5 1 5 e e 8 f . . .
        f 3 2 3 3 2 3 f d c c f c c c c 8 c e f . .
        . f 3 3 3 f f f f f d d e e f f e c 9 f . .
        . . f f f . . . f f d d f c 5 f f f c f . .
        . . . . . . . . f d d f . f 5 e f . f . . .
        . . . . . . . f d d f f f f f e f . . . . .
        . . . . . . . . f d c 5 c c e f . . . . . .
        . . . . . . . . . f f e 5 e 9 f . . . . . .
        . . . . . . . . . . . f f e f . . . . . . .
    `,
    img`
        . . . . . . f d e d f f . . . . . .
        . . . . f f d c c c d d f f . . . .
        . . . f f c d d e d d c c d f f . .
        . . f f c e e 1 d d d c c e d d f .
        . f d d c c d c d d f d f f f f f f
        f d d d d f f f f f d f d d d d f f
        f d f f f f d d d d d d d d d f . .
        f f f d d d d 9 d d c 1 c f f . . .
        . . . f f f d d d c c 3 c f . . . .
        . . f 9 f f f d f d c e 1 9 f . . .
        . . . f 9 e f f f d d c c f . . . .
        . . . . f f 8 d f d d f f . . . . .
        . . . . f e e 8 d f d c 9 f . . . .
        . . . f f d f d d d f f f . . . . .
        . . . f f f c d f d 9 f . . . . . .
        . . . . f d 1 f f f d f . . . . . .
        . . . . f c c f f d f . . . . . . .
        . . . f 9 1 c f d f f . . . . . . .
        . . . . f d 1 9 f 9 f f . . . . . .
        . . . . . f c e f 9 9 c f . . . . .
        . . . . f f 8 e f d f d f . . . . .
        . . . f f f 9 c c f f f . . . . . .
        . . . f d f f 1 1 c f . . . . . . .
        . . f f f f e 1 1 c f . . . . . . .
        . . f f f f 9 c c e f . . . . . . .
        . . f . . . f d d d f . . . . . . .
        . . . . . f f f f f . . . . . . . .
        . . . . . f d f f f f . . . . . . .
        . . . . f c c f . . f . . . . . . .
        . . . f 9 c 1 c f . . . . . . . . .
        . . . . f d c c d f . . . . . . . .
        . . . . . f f f f f . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . f d d d d f f . . . . . . . .
        . . . . . . . . . . . . . . . . f 6 1 1 1 1 6 d f . . . . . . .
        . . . . . . . . . . . . . . . f 6 1 1 1 1 1 1 1 6 f . . . . . .
        . . . . . . . . . . . . . . f d 1 1 1 1 1 1 1 1 1 6 f . . . . .
        . . . . . . . . . . . . . . f 6 1 1 1 1 1 1 1 1 1 1 6 f f . . .
        . . . . . . . . . . . . . f 7 6 6 1 1 1 1 1 1 1 1 1 1 6 d f . .
        . . . . . . . . . . . . . f 6 1 6 1 1 1 1 1 1 1 1 1 1 1 1 c f .
        . . . . . . . . . . . . . f 6 6 1 1 1 1 1 1 1 1 1 1 6 1 1 1 c f
        . . . . . . . . . . . . f c 1 1 1 1 1 1 1 1 1 1 1 1 6 6 1 6 6 9
        . . . . . . . . . . . f d 1 6 6 1 1 1 1 1 1 1 1 1 1 6 6 6 7 7 9
        . . . . . . . . . . . f 6 1 1 6 1 1 1 6 6 1 1 1 6 6 6 9 f 9 7 f
        . . . . . . . . . . f 6 1 6 1 1 1 1 1 6 6 1 6 6 6 d f d 7 d f .
        . . . . . . . . . f 7 1 6 1 1 1 1 6 6 6 6 6 6 c f f f d 9 f . .
        . . . . . . . . . f 6 6 6 6 6 6 6 6 6 6 7 9 f f 6 d f f f . . .
        . . . . . . . . f 9 6 6 7 6 6 6 6 6 7 f 9 9 f f 1 d f . . . . .
        . . . . . . . . . f 6 6 7 c d f f f d 7 7 6 9 f f d f . . . . .
        . . . . . . . . . f 9 7 9 f f . f 7 6 6 6 6 7 d d 6 f . . . . .
        . . . . . . . . . . f f f . . f 7 6 6 6 6 6 6 6 6 7 f . . . . .
        . . . . . . f f f . . . . . f 7 6 6 6 6 6 6 6 6 6 d f . . . . .
        . . . . . f 7 6 7 f f f f f 7 6 6 6 6 6 6 6 6 6 6 9 f . . . . .
        . . . f f 6 6 6 6 7 7 d 6 6 6 6 6 6 1 6 6 6 6 6 6 f . . . . . .
        . . f d 7 6 f f 7 6 6 6 6 6 6 1 7 6 1 7 6 6 6 6 f . . . . . . .
        . . . f f f 7 d f f f d 7 6 6 6 6 1 6 7 6 1 1 7 f . . . . . . .
        . . . f f d 6 6 7 f 7 6 7 c 1 6 6 6 7 6 6 1 6 f . . . . . . . .
        . . f d f f f 6 6 7 7 6 6 1 6 6 6 6 6 6 6 6 f . . . . . . . . .
        . . . f . f 7 6 6 6 6 6 6 6 7 6 1 6 6 6 6 f . . . . . . . . . .
        f . f f f 6 6 6 6 c 6 6 6 6 6 6 7 6 6 c f . . . . . . . . . . .
        d f 6 6 6 7 f f f 7 6 6 6 7 7 7 6 6 9 f . . . . . . . . . . . .
        f 7 6 6 6 f . f 6 6 7 f f d 7 6 6 f f . . . . . . . . . . . . .
        . f f f f . f 7 6 f f . f 7 f f f . . . . . . . . . . . . . . .
        . . . . . . f d f . . . . f . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . f f d d 9 f f . . . . . .
        . . . . . f d d c c c c d f . . . . .
        . . . . f d c c 6 1 6 1 c d f . . . .
        . . . f f f f d c c c c c f f f . . .
        . . f d d d f f f f f f f f d d f . .
        . . f d c c c d c c f c c d d d f . .
        . f f f d d c 6 1 1 d 6 1 c d d f . .
        f d d d f f f f f 9 f f f f f f d f f
        f d d c d d c c d f d c c c c d d d d
        f d c c d 6 c c c d d 1 1 6 c c c d f
        f d d d c c c c 6 1 6 d 1 6 6 c c d f
        . f f f f f f d d d d f d d d f f f .
        . . . . . f f f f f d f f e f f . . .
        . . . . f e e e f f c c d 9 f f . . .
        . . . f e e e e e f d c d f e 3 f . .
        . . f 3 e 4 e 4 e 3 f d d f f f . . .
        . . f f e 4 e 4 e 3 f f f f f f . . .
        . . f f e e e 3 e f f e f e e d f . .
        . . . f f f f f f f 3 3 f e f d d f .
        . . . f f f e e f f f f f f f f d f .
        . . . f e f e e c c f f f e e f f . .
        . . f 3 4 f d c c c c f e 4 f e f . .
        . . . f 3 d c c 1 6 c d f f f e f . .
        . . . f d d d c 1 1 c d f f f f . . .
        . . . f d d d d c 6 c c 9 f f . . . .
        . . . . f f d d d c c c c f . . . . .
        . . . . f f d d d c c c c f . . . . .
        . . . . . f f d d d d c f 3 f . . . .
        . . . . . f f d f d d f e e f . . . .
        . . . . . f 9 f d d f 3 3 f f . . . .
        . . . . . . f f f f 3 f f . . . . . .
        . . . . . . . . f f f f . . . . . . .
    `,
    img`
        . . . . f f d c d d f f f . . . .
        . . . f d 6 1 1 1 6 c c c f f . .
        . . f d 6 1 1 1 1 1 6 6 1 c d f .
        . . f c 6 1 1 1 1 6 6 c c 1 c f .
        . f 7 6 6 1 1 1 6 6 1 6 c c c 7 f
        . f 7 6 6 1 1 6 6 6 6 1 c c b 7 d
        f d c 6 6 6 6 6 6 c c c c b f 7 c
        f c 7 c c 6 6 c 1 c c 7 c d f 7 c
        d c b 7 7 1 c c c c 7 b d c f f f
        f b c 7 7 1 c c c c b f d d f . .
        f b c b b c b 7 7 d c d c c c f .
        d d b b b 7 b b d c d b f f d f .
        d d d b b d f f d c d f d f f . .
        f f c f d 7 f f b c c b c d f . .
        f d 7 f d 7 f d 7 6 c f d d f . .
        . f f . f c c d 6 6 c f f f . . .
        . . . . f 1 f d 1 6 7 f . . . . .
        . . . . . f f d 6 7 c f . . . . .
        . . . . f . f c c c d f . . . . .
        . . . f 1 f f 6 c 7 d f . . . . .
        . . . . f . f 6 1 7 f . . . . . .
        . . . . . f d c c 6 d f f f . . .
        . . . . . f d d b 6 6 d d d f . .
        . . . . . f d d d c c 1 6 c d f .
        . . . . . f f b d d c 6 6 c f f .
        . . . f f b b c d f c 6 c c c d f
        . . f d 7 d c c f f d d c f c c f
        . . f b d 6 b f f d d f c f d c f
        . . . f d b f f f c f f c d d d d
        . . . f d f . . f d 9 d c f f f f
        . . . . f . . . f d d d f . . . .
        . . . . . . . . . f f f . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f . . . . . . .
        . . . . . . f f e e b e b e c f f . . . . .
        . . . . f f 3 3 e c 2 2 2 e c b b f f . . .
        . . . f d b b e 2 2 c c 2 e c e b c e f . .
        . . f c 1 e b 2 2 2 5 5 2 e b 2 b b c c f .
        . . f e e b c e e 2 2 c 2 2 3 b b c c f 3 f
        . f 3 3 b e 1 1 e e 2 c e e b d 3 f 9 d f f
        . f 3 3 b b 1 1 e 3 e e b 3 3 e 9 e e c f .
        f e d 3 b b b b b f 3 3 f d d c e e e 9 f .
        f e f 3 b b b b b f f 9 d e d 9 e 9 f f . .
        f f c 5 3 3 b b f 9 e d 9 f e 8 c e f . . .
        f f c c f f f f e d e f 9 e e e e d f . . .
        f 3 d 3 f f d e e d f e e d e e c c 9 f . .
        f f f f f e d e f f e e d 5 c e f e e f . .
        . f f f d d d f f d 4 d f 1 c f . f f . . .
        . . . f f f f f f e 5 e f 9 9 f . . . . . .
        . . . . . . f 9 e f 5 d f f f f . . . . . .
        . . . . . f f e 8 f 8 e f e e f f f . . . .
        . . . . f e f d e f e e e 1 b 2 f e f . . .
        . . . . f e f e 4 f f e e c d c c e f . . .
        . . . . f e e 8 e f f f 8 e e e c f . . . .
        . . . . . f e 4 4 9 f f f e e c e f . . . .
        . . . . . . f e 5 e f e d f f 9 9 f . . . .
        . . . . . . f 4 8 e 3 e e d f f f . . . . .
        . . . . . . f d e 8 e d 9 f . . . . . . . .
        . . . . . . f d e 8 8 3 e e f . . . . . . .
        . . . . . . f e 8 e 8 f f e f . . . . . . .
        . . . . . . f d e d e e f f f . . . . . . .
        . . . . . . f d 9 9 f f f d d f . . . . . .
        . . . . . . . f f 9 9 f f f f . . . . . . .
        . . . . . . . f f 9 e e e f . . . . . . . .
        . . . . . . . . . f d f d f . . . . . . . .
    `,
    img`
        . . f f b b d f f . . . . . . . . . . . . . .
        . f b a a a a a b f f . . . . . . . . . . . .
        f b a a a a a a a c b f . . . . . . . . . . .
        f a 7 b 7 a a a a 1 1 a f f f . . . . . . . .
        f a f f b b 7 a a a a a a b d f f f f . . . .
        f b f . f b b a a a a a a a 1 1 b b b f . . .
        . f . . f c a b a a a a a a a a a a b f . . .
        . . . . f b a 7 a a a a a a a a b f d f . . .
        . . . . f b b c 1 a a a a a a f b b f . . . .
        . . . . f b b a a a a a a b d b d f . . . . .
        . . . . f a b b a a 7 b d d a 1 f . . f . f .
        . . . f b a b b b b d b a c c 1 f . f d f d f
        . . f b a b b b d b a 1 b c 1 a f f d b b a d
        . . . f b b f f a 1 1 1 a a a 1 f f b a a d f
        . . . . f f . f f a 1 1 1 1 1 d f 9 a 7 f d d
        . . . f d c f 9 9 d c a 1 1 d f 9 e e f . f f
        . . . f d 6 9 9 8 8 8 e c d 9 d e 9 9 9 f f .
        . . . . f 9 9 c e 8 8 8 e 9 d e 9 f e d c d f
        . . . . f f 8 9 e 9 d e 8 8 f f f e c c c d f
        . . . f 6 8 e 9 f d 1 c 9 e f 9 e c a c c d f
        . . . f 9 9 9 9 9 f a 1 c f 9 e e f f d d f .
        . . . . f 9 f 9 8 9 f d c 4 e e 9 e f f f . .
        . . . . . f 9 8 8 8 8 9 e 9 f e e 9 f . . . .
        . . . . . f e e 8 8 8 9 9 f f e f e f . . . .
        . . . . . f e e e 8 8 9 e 9 9 9 9 9 f . . . .
        . . . . . f 9 9 9 9 9 9 9 9 f 9 f f . . . . .
        . . . . . f 9 f a b f 9 b f f e f . . . . . .
        . . . . . . f d 1 1 f d b f . f . . . . . . .
        . . . . . . f b 1 a f a b f . . . . . . . . .
        . . . . . . f a 1 d f f f . . . . . . . . . .
        . . . . . f b 1 1 f . . . . . . . . . . . . .
        . . . . . . f d d f . . . . . . . . . . . . .
    `,
    img`
        . . . . . . f 9 f . . . . . . . . . . . .
        . . . . . . f d f f f f f . . f f f . . .
        . . . . . . f f f 3 3 3 3 f f d c f . . .
        . . . f f f 3 f d 2 4 4 4 4 2 d d f . . .
        . . f f f 3 3 3 3 2 4 4 4 e 2 2 3 f . f f
        f f f f 3 f d e 2 2 2 4 3 d d 4 2 3 f c d
        f d d 3 3 3 3 2 2 2 d 2 3 d 3 2 2 2 e d f
        . f 3 f d 2 2 2 2 2 3 2 2 2 3 d 3 2 3 f .
        f 3 3 f d c 3 2 2 2 2 3 2 2 e d 3 3 d f f
        f 3 3 3 3 3 2 2 2 2 3 d d 2 3 3 2 d f 3 f
        f 3 3 3 3 2 2 3 3 2 3 3 3 2 2 3 2 2 3 3 f
        . f f 3 3 3 3 f c 2 3 3 2 3 3 f 3 3 3 f .
        . . f 3 f f f f 3 3 3 3 3 f f f f f f . .
        . . . f f f f f f f f f f 4 8 d f d f . .
        . . . . f f b c c d f b d e c e c c f . .
        . . . . f d d c c f d c c d c c c d f . .
        . . . f f d 1 1 d f d e f f c e d f . . .
        . . . f c e 1 c f f b d f 3 3 f d c f . .
        . . . f f 3 e 1 f f f d d c c e 1 9 f . .
        . . . f f 3 2 d c f f f f d d c d d f . .
        . . . . f d 3 f c c f b d d d f f 1 9 f .
        . . . . f f 3 3 e c c 9 d c d f f c f . .
        . . . . . f f 3 d d c c c d f . f f . . .
        . . . . . . f f b c 1 c c c f . . . . . .
        . . . . . . f f d 1 c c f f . . . . . . .
        . . . . . . f d d e c d 1 f . . . . . . .
        . . . . . . f f c d 1 f 1 e f . . . . . .
        . . . . . . f d c f 1 d d c f . . . . . .
        . . . . . . f d c f d c f f f . . . . . .
        . . . . . . f f d f 9 f d f . . . . . . .
        . . . . . . . f d c c 9 d f . . . . . . .
        . . . . . . . . f e f f f . . . . . . . .
    `
    ]
    const MON5: Image[] = [
    img`
        . . . . . . . . . . . . f f 7 f . . . . . . . . .
        . . . . . . . . . . . f 7 f 7 7 f . . . . . . . .
        . . . . . . . . . . . f 7 6 6 6 f . . . . . . . .
        . . . . . . . . . . f 7 7 6 6 6 a f . . . . . . .
        . . . . . . . . . . f 7 7 6 6 6 6 7 f . . . . . .
        . . . . . . . . f f f f 7 7 7 6 7 7 f . . . . . .
        . . . . . . . f 7 7 7 f b 7 7 7 a b f f . . . . .
        . . . . . . . f b 7 6 6 7 7 7 7 7 7 f 7 f . . . .
        . . . . . . . f b 7 7 6 a 7 b b 7 6 7 f . . . . .
        . . . . . . f f 7 7 b 7 6 6 7 7 6 a b f . . . . .
        . . . . . f 7 a 6 7 f b 7 6 6 6 7 7 b f . . . . .
        . . . . f 7 6 6 7 f b b 7 a 6 a b 7 7 f . . . . .
        . . . f 7 6 6 7 f . f b 7 a 6 7 f 7 7 7 f . . . .
        . . . f a 6 7 f . f b 7 7 6 7 f . f 7 7 6 f . . .
        . . f 7 a 7 f . f 7 7 7 6 7 7 f . . f 7 6 7 f . .
        . . f a 7 f . . f 7 7 6 6 7 7 7 f . . f 7 a f . .
        . f 7 a a f . . f 7 7 6 6 6 6 7 7 f . . f 7 a f .
        f b a a a 7 f . . f 7 7 6 6 6 7 7 f . . f 7 a 7 f
        f 7 a b b 7 7 f . . f 7 7 6 6 6 7 f . f 7 7 7 a f
        b 7 7 f f b 7 f . f 7 7 7 6 6 6 7 f . f b f f 7 7
        b b b f f b f . . f 7 7 6 6 a 7 f . . . f f b b b
        b b f b f f . . . f 7 6 6 7 f f . . . . . f b f b
        f b f f . . . . . f 7 6 6 f f . . . . . . . f . f
        . f . . . . . . . . f 7 7 7 7 f . . . . . . . . .
        . . . . . . . . . . . f f 7 7 f . . . . . . . . .
        . . . . . . . . . . . . f 7 7 f . . . . . . . . .
    `,
    img`
        . . . . . . . . f e 4 e e e e f f f e e f . . . . .
        . . . . . . . . f 4 e e 3 3 3 e e e e 4 e f . . . .
        . . . f f . . . f e 3 3 3 3 3 3 f 3 3 e e 3 f . . .
        . f f 4 4 f . f e e 3 3 3 3 3 3 3 3 3 e e 3 f . . .
        f e f 3 e f . f e 3 3 3 2 e 3 3 3 3 e e f f . . . .
        4 e 3 3 f e f f 3 3 3 3 2 4 2 3 3 3 e 3 3 f . . . .
        f f e 3 3 e 4 f 3 3 3 e 3 3 3 3 3 3 e 3 3 f . . . .
        e 3 3 3 3 f f e e 3 3 3 3 3 e 3 3 3 3 3 3 2 f f . .
        e e f f f 3 3 e 3 3 4 4 4 2 2 3 3 e e 3 3 2 2 3 f .
        3 3 f f 3 3 3 e 3 4 4 e e 4 4 3 3 e e 3 f 3 2 2 f .
        f f . f 3 f 3 3 3 e f f f f 9 e 3 e 3 3 f f f 2 3 f
        . . f 3 f f e 3 3 f f f 3 f f f 3 e 3 f . f 3 2 3 f
        . . . f . f e 3 3 9 3 2 2 f 9 3 e 3 2 3 f f e 2 2 3
        . . . . f 4 e 3 3 e 2 2 f 9 4 3 e 3 3 3 9 4 3 3 e 3
        . . . . f e e e 3 3 2 f e 4 3 3 e 3 3 3 3 e f 3 3 3
        . . . f 3 3 e e e 3 2 3 e 3 3 e e 3 3 3 3 f f e f e
        . . f 3 3 f 3 e e 3 2 3 e e e 4 e 3 3 f 3 f e e e e
        . . . f f 3 3 f f f 3 3 3 e 3 3 3 e f f f . f f e f
        . . . f e 2 3 f . f 3 3 f f 2 3 3 3 3 2 3 f . . f .
        . . . f 3 3 f . . f 3 f . f 2 3 f f f 3 2 3 f . . .
        . . . . f 3 3 f . . f . f 3 3 f . . f f 3 3 f . . .
        . . f f 3 2 2 3 f . . . f 3 f . . f 3 3 f f . . . .
        . f 4 e e e f e f . . . . f . . . f 3 3 3 3 f . . .
        . f e 3 e f . f . . . . . . . . . . f e e e e f . .
        . . f f f . . . . . . . . . . . . . f e e e e f . .
    `,
    img`
        . . . . . . . . . . f 3 3 3 2 f . . . . . . . .
        . . . . . . . . . f 3 e 3 e 4 4 f . . . . . . .
        . . . f . . . . . . f 3 f f 4 4 2 f . . f f . .
        . . f d f f . . . f f e d f f f 2 f . f e 9 f .
        . . . f c d f . f 3 f d d 3 f f f . f e c f . .
        . . . f d c 3 f f f 9 d e 9 f 9 f f 3 c d f . .
        . . . f f e e f f f f d d f d d f f e 9 f . . .
        . . . f 3 3 f f f d d d e e d d 9 f 9 3 3 f . .
        . . f f f f f 9 f d d c c c d d d f f f f . . .
        . f 9 3 f f 3 3 d d d e c c d d 3 3 f f 3 f f .
        f c c e 3 f 3 2 e d d d e e d e 2 3 f f e c e f
        f 9 f e 3 3 f 2 4 e d d d d e 4 e f 3 f e f 9 f
        . f f f f 2 3 3 e e f d d f e e 3 3 3 f f f f .
        . f f 3 f e 4 e f f 9 d d d f f e 4 e f 3 f f .
        f e c e 3 f 4 4 4 2 3 e 3 2 2 4 4 4 f 3 e c 9 f
        f 9 d e 3 f 3 2 5 4 4 4 4 4 4 4 2 3 f 3 3 d f .
        f f f f f f f 3 3 e 4 4 4 4 e 3 3 f f f f f f .
        f 9 f . f 3 e 3 f f f f 3 f f f 3 e 3 f . f f .
        f 9 f . f d c 3 f f f e e 3 f f 3 e d f . f f .
        e 4 f f 9 c d f f f 3 d c f f f 3 9 c f f 9 d f
        9 9 f f d d f . . f f e c f f . f f d d f e e f
        f f . . f f . . . . f d e f . . . . f f . f f f
        . . . . . . . . . . . f f . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . f c c c f . . . . . . .
        . . . . . . . . . . . . . . f . . . . . . . . f c a c 1 f . . . . . . .
        . . . . . . . . . . . . . f b f . . . . . . f c c a c a b f . . . . . .
        . . . . . . . . . . . . . f b f . . . . . . f c c 1 a a c f . . . . . .
        . . . . . . . . . . . . f b a b f . . . . f c c c 1 a b c c f . . . . .
        . . . . . . . . . . . . f b a b f . . . f a a c b c c d b c c f f . . .
        . . . . . . . . . . . . . f b f . . . f f c c c b d c e b b a a c f . .
        . . . . . . . . . . . . . f f f . . f a b c c c c c b b e b a c b c f .
        . . . . . . . . . . f f . f b b f f b a b 3 3 f b c b b b f b a b b b f
        . . . . . . . . . f 3 b f f f b b b a a b b b 3 3 b b b c 2 a a b b a f
        . . . . . . . . . f 3 b b b b f f b b b b b b f b b b b c b 3 b b c a f
        . . . f . f f . . f b b f b b b b d 3 b b e 3 b a b b b f f b b c a a f
        . . f b f b b f f f b b f f b b b 1 1 b 3 c d b b b b b b b b a a a 7 a
        . f b f f b b b b f b b f b f f 3 c 1 1 c c c 3 b b b f b b b b a 1 f c
        . . f f f b b b b 3 b b f b b f 3 c 1 1 c c 3 3 b b b f b b b b a c 1 f
        . f b b b b b b f f b f b b b 3 e 2 c a c b f f b b f b b b b b a a c f
        f b b b b b b f b b b b b b b 3 2 e 3 e 3 f f 3 3 b b b b b b b f f a f
        b b f b b b f f b b f f f f f f 3 f f f f d b b b b b b b b b b f . f .
        f f f b b f f 3 b b f f f b b b b b b b b b f b b b b b 3 b b b f . . .
        . f b b f f 3 b b e f b b b b b b f b b b b f b b f b f b b b b b f . .
        . . f f . f b b 3 e f b b f b b f b a b d 3 b b b f f f b b f f 3 f . .
        . . . . f b b f 3 b b f f b b f f b b 3 f 3 b b b b b b b f . . f . . .
        . . . f b b f f b b f f b b f f b b f f f b b f f f b b b f . . . . . .
        . . f b b f . f b 3 f . f f b b b 3 f f b b f . . f b b f . . . . . . .
        . . f e 3 f f d b 3 f . . f b b b f . f b f . . f . f f . . . . . . . .
        . f 3 e f . f 3 f f . . . f b b b f . . f . . . . . . . . . . . . . . .
        . f e b f . . f . . . f f b b b b f . . . . . . . . . . . . . . . . . .
        . f b b f . . . . . f b b b b b f . . . . . . . . . . . . . . . . . . .
        f b b f . . . . . . f b b f f f . . . . . . . . . . . . . . . . . . . .
        3 d f . . . . . . f b b f . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . f 3 e f f . . . . . . . . . . f f e 3 f .
        . . . . . . f e c e f . . . . . . . . f e c e f . .
        . . . . . . . f e 1 e f . . . . . . f e 1 e f . . .
        . . . . . . . f 3 e 1 e f . . . . . f 1 e 3 3 f . .
        . . . . . . . f 2 2 c 1 f . . . . f c 1 3 2 f . . .
        . . . . . . . f 2 2 2 1 c f . . . f 1 e 2 3 f . . .
        . . . . . . . . f 2 2 c 1 f f . f e c 3 2 3 f . . .
        . . . . f f . . f 3 3 e c 3 f f f c c 3 3 f . . . .
        . . . f e 3 f f 3 e 3 3 c e e e f c e 3 f . . . . .
        . . f e c e e e c 1 e 3 c e c 1 3 c e f . . . . . .
        . . f 3 2 e c c 1 c c f e 1 c 1 1 c 3 f . . . . . .
        . . . f f 1 1 2 e e e e c 1 e e 1 c e 3 f . . . . .
        . . . f c 1 e e e e e c 1 c e 3 c 1 c e f . . . . .
        . . f 3 c 1 e e 1 e e c e c c e 1 e e e f . . . . .
        . . f 3 2 2 c f c 1 c e 2 2 c c 2 2 c 3 f . . . . .
        . . f e c c e f e 1 c e c c c c c c e e f . . . . .
        . f e e c c f 3 c c e 3 f c c e 1 e f c c f . . . .
        f e c e 3 f f e 1 c e 3 f e e e e f e 2 1 e f . . .
        f c 1 f f 3 e 3 e 1 1 e f e 3 3 3 f f e 1 1 f f . .
        e 1 1 e f 3 e f 3 c 1 c f f e 2 e f . f c 1 c e f .
        e c c e f f f . f e 1 1 c f 3 3 f . f 3 c 1 1 c e f
        f f 3 f . . . . f e 1 1 1 c e f . . f 3 3 e e 2 2 e
        . . f . . . . . f c 1 c c e e f . . f 3 f 2 3 2 3 3
        . . . . . . . f 3 2 e e e 2 3 3 f . . f f 3 3 3 3 f
        . . . . . . . f 3 3 3 3 3 3 f f . . . . . f f f f .
        . . . . . . . . f f f f f f . . . . . . . . . . . .
    `,
    img`
        . . . . . . f 3 f . f . . . . . . . f f . f e f . . . . . . .
        . . . . f f e 3 f f 3 f . . . . . f 3 e f f e f f f . . . . .
        . . . f e e f e f e e f . . . . . f f 3 e f e f e 3 f . . . .
        . . . . f e e e e e f 3 f . . . f 3 f f e 3 e e 3 f . . . . .
        . . . . f f 3 e e e f e 3 f . . . f e f 3 e 3 3 f f . . f f .
        . . . f e e f f e e f 3 f . f f f f 3 3 e 2 3 f 3 3 f f 3 e f
        . f . . f 3 e 3 3 e 3 3 e f e c e f 2 3 3 f 3 3 3 f 3 f f 3 f
        f 3 f . . f 3 3 3 f f f 3 3 c 1 c 3 3 f f . f f f . f e f 3 e
        3 3 f f . . f f f . f c e e 1 2 1 e e c f . . . . f e e e e 3
        e f f e f . . . . f e e e e c c c e c e e f . . f 3 f e e e 3
        3 e e f f . . . . f e c e e e 1 c e 3 e c e f . . f e e e e f
        f e e f e f . . f c 1 1 c 3 e 1 c e 3 e e 3 f . . f e e e f .
        f 3 e e f f . f e 1 1 e e e 3 e 3 3 e 3 e c f . . . f e e f .
        . f e e e 3 f f e 1 c c e e 3 f 3 e 3 3 e 1 c f f f e e e f .
        . f 3 e c f . f e c e e e 3 3 3 3 e 3 f f e 1 c e c e 3 f . .
        . f 3 e e f f e c c 3 3 e e e e e 3 f . . f e c c 1 e f . . .
        . . f 3 2 f f c 1 e f e e e 3 e e f f f f f f e c e f . . . .
        . . f 3 e c e c e f f 3 3 3 3 3 f f 3 e c 1 c f 3 3 f . . . .
        . . . f f e c e 3 f 3 3 3 3 3 3 f e e c c c c f f f . . . . .
        . . . . f 3 e e f f 3 3 3 e e 3 3 e e e 3 e c 3 f . . . . . .
        . . . . f 3 f f f 3 e e 3 3 e 3 3 e e 3 3 c c e f . . . . . .
        . . . . . f . . f e c c 3 3 f 3 3 3 f f 3 c 1 e f . . . . . .
        . . . . . . . . f e 1 1 e 3 e 3 3 f . . f e c e f . . . . . .
        . . . . . . . f e 2 1 c 3 3 e 3 3 f . . . f e e f . . . . . .
        . . . . . f f f e 1 1 e f 3 3 3 f . . . . f e c f . . . . . .
        . . . . f c e f 1 1 e f f 3 2 3 f . . . . . f c c f . . . . .
        . . . f e c c e c 1 e f . f 3 f . . . . . f 3 c c f . . . . .
        . . . f e e c c 1 c f . . f 3 f . . . . . . f 3 2 e f . . . .
        . . f e c 3 e c 1 e f . . . f . . . . . . . f 3 2 c e f f . .
        . f e e e 3 3 c c 3 f . . . . . . . . . . . f 3 2 e e 3 3 f .
        f 3 3 3 3 3 f 3 e f . . . . . . . . . . . . . f 3 e 3 3 3 e f
        . f f f f f . f f . . . . . . . . . . . . . . . f f f f f f .
    `,
    img`
        . . . . . . . . . . . . . . . f 3 3 3 f . . . . . .
        . . . . . . . . . . . . . f f f 3 2 2 3 f . . . . .
        . . . . . . . . . . . . f 3 3 e 3 3 3 3 3 f . . . .
        . . . . . . . . . . . f 3 3 3 e e e f f 3 3 f . . .
        . . . . . . . . . . f 3 e 4 1 4 2 3 3 f 3 3 f . . .
        . . . . . . . f f f e 3 e e 4 4 1 3 3 f e 3 f . . .
        . . . . f f f 4 e e 4 4 e e 4 4 4 e 3 f f f . . . .
        . . . f 3 e e 4 e 3 3 e e c 1 e 3 3 3 f . . . . . .
        . . f 3 4 e 3 f f 3 4 4 e e e e e f f . . . . . . .
        . . f 4 4 f f . . f 4 4 e 3 e f e 4 f . . . . . . .
        . . f 4 e f . . f f e e 3 f f . f e e f f . . . . .
        . . f e 3 f . f 3 3 e e 3 3 f . . f e 4 e f f . . .
        . f e 4 3 f . f 3 3 3 3 3 3 f f . . f e 4 e 3 f . .
        . f e 4 f . . f 3 e e 3 3 3 4 e f . . f f e e f . .
        f e 1 1 4 f . . f e e f 3 f e 1 e f . . f e 1 e f .
        f 4 4 4 4 e f . f e 1 3 f . f e 4 e f . f e 4 e f .
        f 4 e e 3 e 3 f f 3 4 e f . . f e e f f e 3 e e 3 f
        e e e f e f 3 f f f e e f . . f e e f . f f e e 3 e
        3 3 e f 3 3 f f 4 4 e 3 f . . f e 4 f . . f 3 f 3 3
        f f 3 f f 3 f e 4 e f f . . . . f e f . . . f 3 f f
        . . f . . f 3 e 3 f . . . . . . f 3 f . . . . f . .
        . . . . f 3 3 f f . . . . . . . f 3 3 f . . . . . .
        . . . . f 3 e e f . . . . . . . f 3 4 4 f f . . . .
        . . . . . f 4 4 f . . . . . . . . f e e e e f . . .
        . . . . . f 3 e f . . . . . . . . . f f f f . . . .
    `,
    img`
        . . . . f e 8 f . . . . . . . . . . f 8 e f . . . .
        . . . . f e 4 f . . . . f f . . . . f 4 e f . . . .
        . . . f 5 e e e f . . f 2 3 f . . f e 4 e 5 f . . .
        . . f 5 e f e 4 f . f 3 2 2 2 f . f 4 e f e 5 f . .
        . f 4 e 3 3 3 5 e f 9 2 2 2 2 3 f f 5 3 3 3 e 5 f .
        f 4 4 3 3 2 3 e 5 f e 5 2 2 4 8 f 5 8 3 2 3 3 4 4 f
        f 4 3 3 2 2 3 3 4 4 e 4 e 3 4 e e 4 f 3 2 2 3 3 4 f
        f 4 3 3 2 3 3 3 e e 4 8 e 4 e 4 e e 3 3 3 2 3 3 4 f
        8 e 3 2 3 3 3 f e e 4 3 e 5 3 e 8 4 3 3 3 3 2 3 e e
        5 e 3 2 f 3 f e 4 e 2 3 3 e 3 2 4 e 4 f 3 f 2 3 e 8
        e 3 3 3 f f f 4 5 3 2 2 e 2 e 2 3 4 5 f f f 3 3 3 e
        e 3 3 3 f . f 8 5 e 2 2 3 4 3 2 3 5 5 3 f f 3 3 3 e
        e e f f . . f e 5 e 3 3 3 3 3 3 4 5 4 3 f f 3 f e 4
        e e f . . . f e e 2 e 4 e 3 e e 4 e 3 f . . f f e e
        e 4 f . . . . f e 5 4 e 4 4 4 4 e e 3 f . . . f e e
        f e f . . . . f e 5 5 3 e 4 e f e e f . . . . f e f
        f e e f . . . . f 4 5 e f f f e 3 f . . . . f e e f
        . f f . . . . . f e 4 4 3 f 3 e e f . . . . . f f .
        . . . . . . . . . f e 5 e f e e e e f . . . . . . .
        . . . . . . . . . f 4 5 4 8 f f e f . . . . . . . .
        . . . . . . . . f 4 e 4 e 4 c f f . . . . . . . . .
        . . . . . . . . f e f 4 e f e f . . . . . . . . . .
        . . . . . . . . . f f e e f f . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . f f 2 3 2 f f . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 3 3 3 3 3 2 f f . . . . . . . . .
        . . . . f f f f . . . f f 3 3 3 3 e b 3 3 3 3 f . . . . . . . .
        . . f f 3 3 3 3 f . f 3 3 f 3 3 3 2 3 3 f 3 3 f . . . . . . . .
        . f 3 3 3 3 f 3 3 f f 3 3 3 2 b b 3 3 b 3 2 3 3 f . . . . . . .
        . f 3 3 3 f . f 3 f f 3 3 2 3 3 3 3 3 3 3 3 3 3 f . . f f . . .
        f 3 3 3 f . . . f f f 3 2 e 3 3 2 3 3 3 b f 3 3 3 f f 3 2 f . .
        f 3 3 f . . . . f 3 3 3 2 e 3 2 3 f 3 3 3 3 3 3 3 f . f 2 e f .
        3 3 3 f . . f f 3 3 3 2 e 3 3 2 3 f 3 3 3 e b 2 3 f . f 2 2 f .
        3 3 3 f . f 3 f 3 3 3 3 3 3 3 2 3 f f 3 b 3 2 2 2 3 f f 3 2 3 f
        3 3 3 f f 3 3 3 3 3 3 2 3 3 3 2 2 2 2 3 3 3 2 2 2 3 3 3 3 2 3 f
        3 3 3 3 3 3 3 3 3 3 3 e 3 3 3 3 3 2 2 3 3 2 2 2 2 2 3 3 2 2 3 3
        f 3 3 3 3 3 3 b 3 f 3 3 3 3 f 3 3 3 3 3 3 3 3 3 3 3 3 f 3 3 3 f
        f 3 3 3 f 3 3 b f 3 b 3 3 3 f 3 3 f 3 3 3 3 e 4 2 3 3 3 f f f .
        . f 3 3 f 3 e b f 3 b b b 3 3 3 2 2 3 3 3 f 2 3 2 2 3 3 3 e 3 f
        . . f f 3 3 b 3 f 3 b 3 3 3 f 3 f 3 f 3 3 b 3 2 2 3 3 3 3 2 3 f
        . . . f 3 b b 3 3 3 b e 3 f f 3 f e 3 f 3 3 3 3 3 3 3 3 3 f f .
        . . . f 3 3 3 f 3 3 3 3 3 f f 3 3 f f 3 3 3 3 3 3 3 f f 3 f . .
        . . f 3 3 3 3 f 3 3 3 3 3 3 f f 3 3 2 3 3 2 2 2 2 2 3 3 f f . .
        . f f 3 3 3 3 f f 3 3 3 2 2 f f f 3 2 3 2 3 3 3 3 e 3 2 3 3 f .
        f 3 3 3 f f f . f f 3 3 3 3 3 f f f 3 2 3 f 3 3 3 3 3 3 3 3 f .
        . f 3 3 f . . . f f f 3 3 2 3 f . . f 3 3 3 2 3 2 3 f f 3 3 f .
        . f 3 3 3 f . . f f f 3 3 3 2 3 f f f 3 3 2 3 3 3 3 f f 3 3 f .
        . f 3 3 3 3 f . f 3 f f 3 3 3 3 3 3 f f 3 3 3 3 3 f f 3 3 3 3 f
        . f 3 2 3 3 f . f 3 f 3 3 3 3 3 f 3 f . f 3 f 3 f . f 3 3 3 3 3
        . . f 3 f f . . . f f 2 3 f 3 2 3 2 e f . f . f . . . f 3 2 3 3
        . . . f . . . . . . . f f f 3 2 3 f 3 f . . . . . . . . f 3 f f
    `,
    img`
        . . . . . . . . . f 3 f . . . . . . f 3 f . . . . . . f 3 f f . . . . . . . . .
        . . . . . . . f f 3 3 f . . . . . . f d f . . . . . . . f 3 b f . . . . . . . .
        . . . . . . f b 3 3 f . f f . . . . f c d f . . . . f f . f 3 b f . . . . . . .
        . . . . . . f d 3 f . f 3 c f . . . f d d f . . f f d 3 f . f d d f . . . . . .
        . . . . . f d 3 3 f f d 5 5 3 f . . f d d f . f 3 3 c 5 d f f 3 3 d f . . . . .
        . . . . f f b 3 f f d 5 1 5 3 3 f f f d d f f f 3 3 c 1 1 d f 3 b d f f . . . .
        . . . f f f d 3 3 3 4 1 5 1 3 f d d 3 d d d c f f 3 5 5 c 5 d 3 d b f f f . . .
        . . f f b b d 3 3 4 5 1 1 5 3 f f 3 3 d 3 d 3 f f f d 1 5 c 4 3 3 d b f f . . .
        . . f d 3 f f d 3 5 5 1 c c d f 3 3 f d d f 3 3 f d d c 5 5 c 3 d f f 3 f . . .
        . . . f 3 3 f f 4 4 5 c c c d f f c f d f d d f f d 3 d 1 c 4 3 f f 3 f f . . .
        . . . f 3 3 f 3 2 d d c 1 1 2 f d d f d d f d f f 3 d c 4 c 3 3 3 f 3 3 f . . .
        . . f 3 3 3 f 3 3 c 1 c 1 5 2 f d 3 f c d f b f f f c 1 d 5 5 d f f 3 3 f . . .
        . . f 3 f f f 3 4 5 c d 2 1 3 f 3 b d c d d b f f f 5 1 5 1 5 4 3 f f f 3 f . .
        . f 3 f f 3 f 3 4 c 4 3 3 4 3 f f d b c b d 3 f f 3 5 d 3 d 5 4 f 3 3 f f 3 f .
        f 3 f f b 3 f 3 4 4 c d 3 4 d f d f d d b d f 3 f d 4 3 2 4 c 2 f 3 3 3 f f 3 f
        . f f 3 3 3 f 3 3 f f f 2 4 d f d f 3 c 2 f f 3 f 2 c 3 d c 4 3 f 3 3 3 3 f f f
        . f f 3 3 3 f 3 f f 3 4 5 3 3 c d 3 f d f f f 3 3 d 5 3 f f f 3 f 3 3 3 3 f f f
        . f f 3 3 3 f 3 4 c 5 c c f b 2 3 f f d f f f f 3 c 5 5 4 3 f 3 f f 3 3 3 f 3 f
        f f 3 3 3 3 f 3 4 4 c d b b b f f d f f f f f f f d d 5 1 c 4 2 f f 3 3 3 3 f b
        f f 3 3 3 3 f 3 3 d 3 b b f f f f f f 3 3 3 f f d 3 f c 1 c c 3 f 3 3 f 3 3 f f
        f f 3 3 f 3 d f 3 3 b c f f f f f d 3 2 2 d f f 3 2 3 c 1 c 4 3 3 d 3 f 3 3 f f
        f 3 3 f . f 3 3 f 3 b f f 4 3 f f d 3 2 3 d f f 3 c 5 1 5 5 2 f 3 3 3 f 3 3 f d
        f f 3 3 f d 3 3 d b 3 3 3 c d f f f f 3 f f f f d 3 d 5 5 4 3 f 3 d f f 3 3 f f
        . f 3 3 d 3 f 3 f d d 3 3 c 2 f f f f f f f 3 f d c d d 5 4 3 3 3 f . f 3 3 f .
        . f 3 d f b 3 f f f 3 d d 5 c f f b f f f 3 f f 3 d 2 c 4 3 3 3 3 f f 3 3 3 f .
        . f 3 f 3 b f f f 3 3 3 d c c d f 3 3 3 3 3 f f 3 4 4 4 2 3 f f f 3 d f 3 3 f .
        . f 3 3 d f f f 3 3 3 3 3 4 c c 3 f 3 f f f 3 3 f c 1 4 3 3 f 3 3 f f f 3 3 f .
        . f 3 3 b f f 3 f f 3 d d 2 d f f 3 f 3 3 f f f d c 5 4 3 f f f 3 3 f f 3 f . .
        . f 3 3 f . f f . . f 3 2 2 3 3 f f f f f f 3 f 3 2 4 3 3 f 3 f f f . f 3 f . .
        . . f 3 f . f . f f f f 3 3 3 f f f f f 3 3 3 3 3 3 3 3 f f f 3 3 f . f 3 f . .
        . . f 3 f . . f 3 3 f f f 3 f f 3 f 3 3 3 3 2 f f f f f . f . f 3 f f b 3 f . .
        . . . f 3 f f 3 3 f . . f f f f b f 3 3 3 b f f 3 3 f f . f . . f f f 3 f . . .
        . . . . f . f 3 f . f f f f 3 f b 3 f 3 b 3 f f f f 3 3 f . . . f . . f . . . .
        . . . . . . . f . f d 3 f f 3 f f b 3 f b f f f 3 f f f . f . . . . f . . . . .
        . . . . . . . f . . f f . . f f f f b f b f f f f . . . f 3 f . . . . . . . . .
        . . . . . . . . . . . . . f d f . f f f b b f b f f . f b 3 f . . . . . . . . .
        . . . . . . . . . . . . . . f . . f 3 f f b 3 f f f f b f f f f . . . . . . . .
        . . . . . . . . . . . . . . f . . . f 3 f f b 3 f 3 b 3 f . f . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f 3 3 f f b b b 3 f . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . f f f f . f f f f . . . . . . . . . . . . .
    `
    ]
    const ICONS: Image[] = [
    img`
        . . . f e 4 e f . . . .
        . . . f e 4 e f . . . .
        . . f c c e e d f . . .
        . . f d c c c d f . . .
        . . . f c c c f . . . .
        . . f e c e e c f f . .
        . f c 5 2 2 2 2 2 d . .
        . d 2 2 2 2 2 2 2 d . .
        . e 2 3 3 3 3 3 2 e . .
        . d 3 3 3 3 3 2 2 3 . .
        . d 3 3 2 2 2 2 e f . .
        . f f d 3 3 3 d f . . .
    `,
    img`
        . . . . . . . f 1 c . .
        . . . . . . f 6 6 7 . .
        . . . . f f c 1 7 b . .
        . . f f c c 1 c c f . .
        . f c 1 1 a c c b f . .
        . f 6 6 6 6 7 7 7 f . .
        . c 6 6 6 6 7 6 6 7 . .
        . 7 6 6 6 6 7 7 6 c . .
        . 7 a 6 6 6 6 6 a 7 . .
        . d 6 6 6 6 6 6 7 d . .
        . f 7 7 7 7 6 a 7 f . .
        . . f b 7 7 7 d f . . .
    `,
    img`
        . . . . f f f f 3 f . .
        . . . f 3 2 2 2 2 3 f .
        . . f 4 2 2 2 2 3 2 3 f
        . f 1 4 2 4 2 2 2 2 2 f
        f 1 1 4 2 3 3 2 2 3 3 f
        3 2 2 3 3 2 2 2 2 3 2 f
        f 2 2 3 2 2 2 2 3 2 3 f
        f 2 2 3 2 2 2 2 3 2 f .
        f 2 2 3 2 2 2 2 2 3 f .
        f 2 2 3 3 2 2 2 f f . .
        f 2 3 3 3 f f f . . . .
        . f f f f . . . . . . .
    `,
    img`
        . . . f f e e f . . . .
        . . f 4 e e e e f . . .
        . . f e f 3 e 3 3 f . .
        . f e e 3 3 e 3 3 3 f .
        f 3 e e b e e e 3 f . .
        f 3 e e 4 e 3 e 3 3 f .
        f e b e 4 4 e b 3 3 f .
        f 3 b e 4 4 3 e 3 3 f .
        f 3 b 3 2 3 b e f 3 f .
        f e 3 3 2 2 b 3 3 3 f .
        f 3 3 3 3 3 3 3 3 3 f .
        . f f f f f f 3 f f . .
    `,
    img`
        . . . . . . . f f . . .
        . . . . . . f 4 4 f . .
        . . . . . f 2 4 4 f . .
        . . . . f e e f f . . .
        . . f f e e 3 f . . . .
        . f e 5 c 3 3 3 f . . .
        . f e c 2 2 2 3 f . . .
        . 3 e e 2 2 2 3 f . . .
        . f 3 3 3 2 2 3 f . . .
        . f 3 f 3 3 3 3 f . . .
        . . f 3 f f 3 f . . . .
        . . . f f 3 f . . . . .
    `,
    img`
        . . . . f f f f f f . .
        . . . f b a a a a b f .
        . . f a a a a b a a b f
        . f a 1 1 1 a b a a a f
        f a 1 1 a b b a a b b f
        b a a a b b a a a b a f
        f a a a b a a a b a b f
        f a a a a a a a a a f .
        f a a b a a a a a b f .
        f a a a a a a b f f . .
        f b a a b f f f . . . .
        . f f f f . . . . . . .
    `,
    img`
        . . . f e 2 f f . . . .
        . . f 2 2 2 2 2 f . . .
        . . f 3 2 4 2 2 2 f . .
        . . f e 1 1 4 2 3 f . .
        . . f 5 1 1 4 2 3 f . .
        . . f 5 1 4 4 3 f . . .
        . . f 5 5 2 f f . . . .
        . . f 5 2 3 f . . . . .
        . . f 2 3 f . . . . . .
        . . f 2 f . . . . . . .
        . . f 3 f . . . . . . .
        . . . f . . . . . . . .
    `,
    img`
        . . . . . . . . . . . .
        . . f f f f 4 5 4 f . .
        . f 4 5 4 4 5 5 5 5 f .
        f 4 5 5 5 4 4 4 5 4 2 f
        f 2 4 4 5 5 4 4 4 4 4 f
        f 4 4 4 5 5 5 4 4 5 5 4
        4 5 5 4 4 4 5 5 4 4 4 4
        4 5 4 4 4 4 5 4 5 4 4 4
        3 2 4 4 4 4 4 2 2 4 4 f
        f e 4 4 4 2 4 4 2 4 3 f
        . f f 2 2 4 e e f f f .
        . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . .
        . . . f f 2 4 4 e 2 f .
        . . f e 4 4 4 4 4 4 4 f
        . f 4 4 4 4 4 4 4 4 4 2
        f 2 4 4 4 4 4 4 4 4 4 2
        e 4 4 4 4 4 4 4 4 4 4 e
        2 4 4 4 4 4 4 4 4 4 2 3
        2 4 4 4 4 4 4 4 4 2 3 f
        e 4 4 4 4 4 4 2 2 3 f .
        f e 2 2 2 2 2 3 f f . .
        . f 3 3 3 3 f f . . . .
        . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . f 4 e
        . . . . . . . . f c c d
        . . . . . . . f 4 c d f
        . . . . . . f c c e f .
        . . . . . f c c d f . .
        . . . . f c c e f . . .
        . . f f e c d f . . . .
        . f e e c e f . . . . .
        . f e c d f . . . . . .
        f f d d e f . . . . . .
        c d f f f . . . . . . .
        e d f . . . . . . . . .
    `,
    img`
        . . . . f 5 4 f f f . .
        . . . f 4 4 5 5 5 4 f .
        . . f 4 c c 6 c 5 4 f .
        . f 4 c 6 1 1 c e e e f
        . f 4 c 1 1 6 e d d e f
        f 4 c 6 1 6 c d c d e e
        f c c 1 6 c d c c d e e
        e c c 6 c d c d d e e f
        e c 6 c d d c c e e f .
        e c c d c c e e 9 f . .
        4 e d e e e e f f . . .
        e e e e e f f . . . . .
    `,
    img`
        . . . f d e d f f f f .
        . . f d d d d d 3 d e f
        . . f d d d d d 3 e 4 e
        . f d d e e c e b b e f
        . f d d e c c d e d d e
        f d d d d e d e e e e e
        d e e d d d d d d d d f
        d e d 3 d b d e e d d f
        d e e e d d e e e d f .
        d d d c c c e e e f . .
        f d d d d e c c e f . .
        . f f f f f 3 e 3 f . .
    `,
    img`
        . . . . . . . . f f . .
        . . . . . . . f 4 4 f .
        . . . . . . f 4 5 5 f .
        . . . . . f 4 5 5 5 2 .
        . . . . . f e e 4 5 f .
        . . . . . f c d e f . .
        . . . . f e d d f . . .
        . . . f e e f f . . . .
        . . f e e f . . . . . .
        . f e d f . . . . . . .
        . e d f . . . . . . . .
        . d d f . . . . . . . .
    `,
    img`
        . . . . . . f 4 4 4 4 f
        . . . . . f 4 4 4 4 4 4
        . . . . . f 4 4 4 4 4 4
        . . . . . f 4 4 4 4 4 4
        . . . . . f 4 4 4 4 4 4
        . . . . f 4 5 4 4 4 4 f
        . f . f 5 5 e f f f f .
        f 4 f 5 5 f f . . . . .
        4 4 4 4 f . . . . . . .
        4 5 5 4 4 f . . . . . .
        f 4 4 4 f . . . . . . .
        . f 4 e f . . . . . . .
    `,
    img`
        . . . . . f f f 4 f . .
        . . . . f 4 4 4 4 4 f .
        . . . f 4 4 4 4 e 4 f .
        . . . f e 4 e 2 e 4 f .
        . . . . f e 4 4 e 4 e .
        . . . . f 4 4 e 4 e f .
        . . f f 4 4 3 f f f . .
        . f 4 4 4 e f . . . . .
        f e 4 5 4 f . . . . . .
        f 4 4 4 3 f . . . . . .
        . f 4 4 f . . . . . . .
        . . f f . . . . . . . .
    `,
    img`
        . . . . . . . . . . . .
        . . . . . f f . . . f .
        . . . . f 4 e f . f e f
        . f f . f 4 4 f f 4 2 f
        f 4 4 f f 4 5 4 f e 2 f
        f 2 4 3 f 5 2 2 4 4 2 f
        f 3 2 4 4 4 2 2 4 4 2 f
        . f 2 2 4 5 4 4 e e e 3
        . f 3 4 e e 3 f 3 3 3 f
        . f 3 3 f 3 3 f 3 f f .
        . . f f . f f . f . . .
        . . . . . . . . . . . .
    `,
    img`
        . . . f 3 3 f . . . . .
        . . f 3 3 2 3 f . . . .
        . . f 3 d d d d f . . .
        . . 3 3 d d c c d f . .
        . . 3 3 d c c c c d . .
        . . f d d d c c c d . .
        . . . f d d d c d d . .
        . . . f d d d d c d . .
        . . f d d d d d d d . .
        . . . f d d d d d f . .
        . . . . f d d d d f . .
        . . . . . f d c d f . .
    `,
    img`
        . . . . . . f . . . . .
        . . . . . f e f . . . .
        . . . . f 3 3 f . . . .
        . . . f 3 2 2 3 f . . .
        . . f 2 4 4 4 2 2 f . .
        . . 3 4 4 5 4 4 4 3 . .
        . . f 4 4 5 5 4 4 f . .
        . . f 4 4 4 5 2 3 f . .
        . . . f 3 2 3 3 f . . .
        . . . . f 3 3 f . . . .
        . . . . f 2 2 f . . . .
        . . . . . f f . . . . .
    `,
    img`
        . . . . . . . . . . . .
        . . . . . . f f f f . .
        . . . . f f a a a a f .
        . f f f a a a a a a f .
        f a a a a a b a c a f .
        f a a a a a a a c a a f
        . f a c a a a a a a a a
        f a a a a a a a a a f f
        f a a a a a a f f f . .
        . f a f f f f . . . . .
        . . . . . . . . . . . .
        . . . . . . . . . . . .
    `,
    img`
        . . . f f 8 4 e f f . .
        . . f 5 4 4 4 4 4 3 f .
        . f 5 5 4 4 4 2 4 4 f .
        f 4 4 4 5 5 5 4 2 4 e f
        f 4 4 4 5 5 4 4 4 4 4 f
        f 4 4 4 e 4 3 e 4 4 4 f
        e 4 4 4 4 4 4 4 4 5 e f
        f 4 4 2 4 4 4 2 4 4 3 f
        f 4 4 4 e e 2 4 5 2 3 f
        f 3 4 4 4 4 4 4 4 3 f .
        . f f e 4 4 4 3 3 f . .
        . . . f f f f f f . . .
    `,
    img`
        . . . . f f f 3 f f . .
        . . . f e 4 4 e e e f .
        . . f e 4 4 4 4 2 e f .
        . f e 4 4 e 2 e 3 f . .
        . . f f 3 e 3 e e f . .
        . . f 2 e e e 3 e 3 f .
        . f 4 4 4 4 2 3 e 2 3 f
        f e 2 2 4 4 4 e e e 3 f
        f e 2 2 4 2 e 3 3 3 3 f
        f 4 e e e 4 4 3 3 e 3 f
        f 4 3 f 3 4 4 4 4 4 3 f
        . f f . f f f e f f f .
    `,
    img`
        . . f f f f f f e f . .
        . f e 4 e 2 2 2 2 4 f .
        f e 3 e 5 2 4 4 4 4 4 f
        f 3 3 2 4 4 4 e e 3 3 f
        3 2 2 3 3 3 2 4 3 3 f .
        f 2 3 3 4 5 5 5 4 4 4 f
        f 3 3 2 4 5 4 4 4 2 2 f
        f e 3 3 3 2 3 e e 3 e f
        f 3 2 3 2 4 2 3 2 2 4 f
        . f 3 3 4 4 2 2 2 e e f
        . . f f 3 e f f f f f .
        . . . . . . . . . . . .
    `,
    img`
        . f e e f . . . . . . .
        f e e e e f . . . . . .
        e e f e 4 4 f f . . . .
        f e e 4 3 5 5 e f . . .
        . f 4 5 e 5 5 4 f . . .
        . f 5 5 5 4 4 4 8 f . .
        . f e 4 4 5 2 4 4 f . .
        . f e 5 4 2 5 4 4 e f .
        . . f 4 4 4 4 4 5 e f .
        . . f e 4 5 5 5 4 4 f .
        . . . f 4 4 4 f f f . .
        . . . . f f f . . . . .
    `,
    img`
        . . . . f c f f f f . .
        . . . f 1 1 1 1 5 3 f .
        . . f 5 1 1 1 1 c 2 3 .
        . . f 5 5 5 1 5 2 4 e .
        . . f c 5 5 5 c 3 e f .
        . . f 4 5 c 5 4 f f . .
        . . f 5 5 5 5 c f . . .
        . f 5 1 1 1 1 c f . . .
        f 5 1 1 1 1 c f . . . .
        f 4 5 1 1 5 e e f . . .
        . f f c 5 c 2 f . . . .
        . . . f f 3 f . . . . .
    `,
    img`
        . . . f f f e e e f f .
        . . f e 4 4 4 4 4 4 e f
        . f 8 5 5 5 5 4 4 4 4 f
        . f 3 4 5 5 5 4 4 4 3 f
        f 4 4 2 4 4 2 2 2 3 3 f
        f 4 5 4 4 4 e e 2 3 f f
        f 3 4 5 4 4 4 2 3 3 4 3
        f e 3 e 2 3 2 e e 4 4 3
        3 4 4 3 2 2 4 4 2 2 3 f
        3 2 5 5 4 4 e e 3 3 f .
        f 3 4 4 4 2 2 3 3 f . .
        . f f f 3 3 3 f f . . .
    `,
    img`
        . . . . . . . . . . . .
        . . . . . f f f . . . .
        . . . f f 4 5 4 f . . .
        . . f e 5 4 e 4 e f . .
        . . f 4 2 e 4 e 4 a f .
        . f e 4 3 4 4 3 a a b f
        f e 4 c 2 4 e 4 2 b b f
        e 2 2 2 3 e 4 4 4 2 4 f
        f 3 2 3 4 5 4 f 4 4 e f
        . f f f f e f . f e f .
        . . . . . . . . . . . .
        . . . . . . . . . . . .
    `
    ]
    const TILE3: Image[] = [
    img`
        f f f f f f f f f f f f f f f f
        f 3 f f f f f f f f f f f f f f
        d e e 3 e d f 3 e e d f 3 d 3 f
        e 4 4 e e e d e e d d d d b d d
        e e e e c e e d e e d d e e d 3
        3 e 3 f 3 f d 3 f f 3 3 3 d 3 f
        e 4 e e 3 e e e d d d b d d d d
        e 4 e c e e e e e e e e d e e d
        f 3 3 d 3 3 e d f 3 d d f d d f
        d e e 3 e e d 3 e e 3 3 d d f d
        e 4 e e c e e e c e e e e e d e
        e e e e 4 c e e c e e e e e d e
        3 3 3 3 e e 3 3 3 3 f 3 3 f 3 d
        3 f f 3 3 f f 3 3 f f 3 3 f f 3
        3 3 f f 3 f f f 3 f f 3 3 f f 3
        f f f f 3 f f f f f f f f f f 3
    `,
    img`
        f f f f f 3 3 f f f f f f f f f
        f 3 3 f 3 e 3 3 3 3 3 3 f f 3 e
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        3 3 3 e e e 3 3 3 e 3 3 3 3 3 e
        f f f f 3 3 f 3 3 3 3 3 3 3 3 3
        3 3 f f 3 f 3 3 3 3 f 3 3 3 3 f
        3 3 3 3 3 f 3 3 3 f f 3 f 3 f 3
        f 3 3 3 3 3 3 e 3 3 3 f f f 3 3
        f 3 3 3 3 3 3 e 3 3 3 3 3 f 3 f
        3 3 3 3 3 f 3 3 f f 3 3 3 3 3 f
        3 3 3 f f f f 3 f 3 3 f 3 3 f f
        3 f f 3 f 3 3 f f 3 f 3 3 3 3 f
        3 f 3 e f f f f 3 f 3 3 3 f f f
        3 f 3 3 f 3 f 3 3 f 3 3 f f f 3
        3 f f f f 3 f 3 f f f f f f f 3
        f f f f f f f f f f f f f f f f
    `,
    img`
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        2 2 2 2 2 3 2 2 2 2 2 2 2 2 2 2
        2 4 4 4 2 e 4 4 4 4 2 4 4 4 4 e
        e e e e 3 e e e e e 3 e e e e 3
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3
        f f f f f f f 3 3 3 3 3 3 f 3 3
        3 3 3 3 3 f 3 3 f f f f f f f f
        f f f 3 3 f f 3 3 3 e 3 3 3 3 3
        f 3 3 3 f f e 4 e e f 3 3 3 2 2
        3 3 3 3 3 f 4 5 5 4 f 3 3 3 3 2
        3 3 3 e 2 f 4 2 2 4 e f f 3 3 3
        3 3 3 e e f 4 4 4 4 3 f f 3 3 2
        3 3 3 3 3 f 3 4 4 e f f f f 3 3
        3 3 3 3 3 f f f f f f f f f 3 3
        3 3 3 3 3 f f f f f f f f f f f
        f f f f f f f f f f f f f f f f
    `,
    img`
        f f f f f 3 3 2 2 2 2 2 3 f f f
        f f f 4 4 4 4 4 2 2 2 2 3 3 f f
        f f f e e e e 3 e 3 3 3 3 3 f f
        f f f e 3 3 3 e 3 3 3 3 3 f f f
        f f f 4 e e 4 e 3 e 3 3 3 f f f
        f f f e e e 3 3 3 e 3 3 3 f f f
        f f f e e 3 3 3 3 3 3 f f 3 3 f
        e 4 4 e e e e e e e e 3 3 3 3 f
        e 4 2 2 2 2 2 2 2 e e 3 3 3 3 f
        3 3 3 3 3 3 3 3 3 f 3 f 3 f 3 f
        e 2 3 2 2 e 2 2 3 3 2 f 3 3 3 f
        e 2 3 3 e 2 e 3 3 e e 3 3 3 3 f
        3 2 3 2 2 e 3 3 3 3 2 3 3 3 3 f
        3 e 3 e 3 3 3 2 3 3 e 3 3 3 3 f
        e e 3 e e 2 e e e e e 3 3 3 3 f
        3 3 3 3 3 3 3 3 3 3 3 3 f f f f
    `
    ]
    const CITY = img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . b b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . b b b b . . . . . . . . . . . . . . . . . . . . . b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . b . . . . . . . . . . . . . . . . . . . . . . . . b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . b . . . . . . . . . . . . . . . . . . . . . . . b b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . b b b . . . . . . . . . . . . . . . . . . . . . . b b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . b b b b . . . . . . . . . . . . . . . . . . . . . . b b b b . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . b 4 b . . . . . . . . . . . . . . . . . . . . . . b b b b b . . . . . . . . . . . . . . . . . . . . . . . . b . . . . . . . . . . .
        . . . . . . b b . . . . . b b b b . . . . . . . . . . . . . . . . . . b b . . b b b b b . . . . . . . . . . . . . . . . . . . . . . . . b . . . . . . . . . . .
        . . . . . . . b b b b b b b b b b . . . . . . . . . . . . . . . . . . b b b b b b b b b . . . . . . . . . . b . . . . . . . . . . . . . b . . . . . . . b b . .
        . . . . . . b . . . b . . b b b . . b b . . . . . . . . . . . . . . . b b . b b b b b b . b b . . b b . . . b . . . . . . . . . . . . b b b . . . . b b . . . .
        . . . . . . b b . . . . . b b b b b b b . . . . . . . . . b . . . b b b b b b b b b b b . . . . . b b . . . b b b . . . . . b . . . . b b b . . . . b . . . . .
        . . . b b b b b b . . b b b b b b b b b . . . . . b b . b b b b b b b b b b b b b b b b . . . . . b b . . b b b b . b b b b b . . . . b b . . . b . b . . . . .
        . b . b b b b b b b . b b b b b b 4 b b . . . b . b b . b b . . b . b b b b b b b b b b b b b b b b b . b b b b b . . b . . b b b b b b b . . b b b b b . . . .
        . d d d d d d d d d d d d d d d d d d d . . d d d d d d d d . . d . d d d d d d d d d d . . d . . d d d d d d d d d . . . . d d d d d d d . . d d d d d . . d .
        d d d d d d d d d d d d d d d d d d d d . . d d d d d d d d d d d d d d d d d d d d d d d . . . d d d d d d d d d d d . . . d d d d d d d d d d d 4 d d d d d d
        d d 4 d d d d d d d d d d d d d d d d d d d d d d 4 d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d 4 d d
        d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d
        d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d
        d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d
        d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d d
    `
    const FX_SLASH: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . d d d c 1 c . . . . . .
        . . . . . . . . . . . . . d 5 1 1 d . . . .
        . . . . . . . . . . . . . . . 5 1 1 d . . .
        . . . . . . . . . . . . . . . 5 5 1 1 . . .
        . . . . . . . . . . . . . . . 5 1 1 1 . . .
        . . . . . . . . . . . . . . d 5 1 1 1 . . .
        . . . . . . . . . . . . . . 5 5 1 1 5 . . .
        . . . . . . . . . . . . . 5 5 1 1 5 c . . .
        . . . . . . . . . . . . d 5 5 1 d 5 . . . .
        . . . . . . . . . . . 5 5 5 1 5 d d . . . .
        . . . . . . . . . d d 5 5 5 d d d . . . . .
        . . . . . . . d d d 5 5 5 d d d . . . . . .
        . . . . . . . . . 5 5 d d d . . . . . . . .
        . . . . . d d d d d d d . . . . . . . . . .
        . . . . d d d d . d d . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . .
        . . . . . d 5 5 5 5 5 1 1 1 c d . . . . . .
        . . . d d d d d d d d 5 5 5 1 1 1 d . . . .
        . . . . . . . . . . . d 5 5 5 1 1 1 c . . .
        . . . . . . . . . . . . . d 5 5 5 1 1 c . .
        . . . . . . . . . . . . . . d 5 5 1 1 1 . .
        . . . . . . . . . . . . . . . 5 5 5 1 1 c .
        . . . . . . . . . . . . . . . 5 5 1 1 1 1 .
        . . . . . . . . . . . . . . . 5 5 1 1 1 1 .
        . . . . . . . . . . . . . . d 5 5 1 1 1 c .
        . . . . . . . . . . . . . . d 5 5 1 5 1 c .
        . . . . . . . . . . . . . d 5 5 1 1 5 5 . .
        . . . . . . . . . . . . d d 5 5 1 5 d d . .
        . . . . . . . . . . d d d 5 5 5 5 d d . . .
        . . . . . . . . . . . d 5 5 5 5 d d d . . .
        . . . . . . . . . . d d d d d d d d . . . .
        . . . . d d . . d d d d d d d . d . . . . .
        . . . . d d d d d d d d d d . . . . . . . .
        . . d d d d d . . d d d . . . . . . . . . .
        . . . . . . . . d . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . c 1 1 1 1 c . . . . . . . .
        . . . . 5 5 5 5 5 5 5 5 1 1 1 1 c . . . . .
        . . d d d d d d d d d 5 5 5 1 1 1 1 d . . .
        . d d . . . . . . . . c 5 5 5 1 1 1 1 d . .
        . . . . . . . . . . . . . d d 5 5 1 1 1 . .
        . . . . . . . . . . . . . . d d 5 5 1 1 c .
        . . . . . . . . . . . . . . . d d 5 5 1 1 .
        . . . . . . . . . . . . . . . . 5 5 5 1 1 c
        . . . . . . . . . . . . . . . . 5 5 1 1 1 1
        . . . . . . . . . . . . . . . . 5 5 5 1 1 1
        . . . . . . . . . . . . . . . d 5 5 5 1 1 c
        . . . . . . . . . . . . . . . d 5 5 1 1 1 d
        . . . . . . . . . . . . . . d 5 5 5 1 1 5 d
        . . . . . . . . . . . . d d 5 5 5 1 5 5 5 .
        . . . . . . . . . . d d d d 5 5 5 5 5 5 d .
        . . . . . . . . . d d . d 5 5 d 5 d d d . .
        . . . . . . . . . . . d d d d 5 d d d . . .
        . . . . . . . . . d d d d d d d d d d . . .
        . d d d d d d d d d d d d d d d d . . . . .
        . . . d d d d . . . d d d d . . . . . . . .
        . . . . . . . . . d d . . . . . . . . . . .
    `,
    img`
        . . . . . . . 5 5 5 5 1 c . . . . . . . . .
        . . . . d d d 5 d 5 5 5 1 1 1 c . . . . . .
        . . d d d . . . . d d d 5 1 5 1 c . . . . .
        . . . . . . . . . c 5 d d 5 5 5 d . . . . .
        . . . . . . . . . . . d . . . 5 d . d d . .
        . . . . . . . . . . . . . . . d . . . 1 . .
        . . . . . . . . . . . . . . . d . . . 1 1 .
        . . . . . . . . . . . . . . . d d . d 1 1 .
        . . . . . . . . . . . . . . . . 5 d 5 1 1 .
        . . . . . . . . . . . . . . . . . . 5 1 5 .
        . . . . . . . . . . . . . . . . . 5 5 5 c .
        . . . . . . . . . . . . . . . d . 5 5 5 . .
        . . . . . . . . . . . . . . d d 5 5 d d . .
        . . . . . . . . . . . 5 d d d 5 5 d . . . .
        . . . . . . . . . . . 5 d d 5 5 5 . d . . .
        . . . . . . . c 5 . . d d 5 d 5 5 d 5 . . .
        . . . . . . . d 5 . . d d d 5 d d d . . . .
        . . . . . . . . . d d d d d d . . . . . . .
        . . . . . . . . . . . d d . . . . . . . . .
        . . . d d . . . . . d . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . .
    `
    ]
    const FX_SPARK: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . 2 . . . . . .
        . . . . . . 4 4 . . . 2 . . . . . .
        . . . . . . . . 2 2 . . . . . . . .
        . . . . . . . . 4 4 2 2 . . . . . .
        . . . . . . 2 4 5 5 4 . . . . . . .
        . . . . . . . 2 5 4 . . . . . . . .
        . . . . . . 2 . 2 2 . . . . . . . .
        . . . . . 2 . . . . . 4 . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . 4 . . . . .
        . . . . . . . . . . . 4 4 . . . . .
        . . 2 . . . . 2 . . . 4 . 2 2 . . .
        . . . 4 4 . . 2 2 . . . . 2 . . 2 .
        . . . 4 5 4 2 2 2 . . . . . . 2 2 .
        . . . . 4 5 4 2 4 2 2 2 . 4 4 2 . .
        2 4 . . 2 4 5 5 5 4 4 2 4 4 2 . . .
        . 4 2 . 2 4 5 1 1 5 4 5 5 2 . . 2 2
        . . . . 2 4 4 1 1 1 1 4 2 2 2 . . .
        . 2 2 2 2 4 5 1 1 1 5 4 2 2 . . . .
        . . . 2 2 2 5 1 1 1 5 4 2 . . 4 . .
        . . . . 2 4 5 5 5 4 4 5 2 . . 4 4 4
        . 4 . . 4 5 4 2 4 2 2 4 4 2 . . . .
        . . . 4 5 2 2 2 2 2 2 2 2 2 . . . .
        . . 2 4 2 . . . 2 . . . . . 2 . . .
        . 2 2 . . 2 2 . . . . . 4 . . . . .
        . 2 . . . 2 . . . . . . 4 4 . . . .
        . . . . . . . . . . . . . 2 . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . 4 . . . . . . . . . . . .
        . . . . . 4 4 . . . . . . 2 . . . .
        . . . . . . . . . 2 . 2 2 . 4 2 . .
        . . . 2 2 . . 2 2 4 2 4 . 4 4 . . .
        . . . . 2 2 2 2 4 4 4 2 . . . . . .
        . . . . . 2 4 5 5 5 4 2 2 . . . . .
        . . . . 2 2 4 5 1 1 4 2 2 . . . . .
        . . . . . 2 2 4 5 4 4 2 . . . . . .
        . . . 4 2 . 4 2 4 2 2 2 2 2 . . . .
        . . 2 4 . 2 2 . 2 2 . . . . 2 . . .
        . . . . . 2 . . . . . 2 . . . . . .
        . . . . . . . . . . . 4 2 . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
    `
    ]
    const FX_COINS: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . 5 4 4 . . . . . . . .
        . . . . . . . . 4 e . . . . . . . .
        . . . . 4 . 5 . 4 4 . 5 . 3 . . . .
        . . . . e 4 5 5 4 . 5 5 3 3 . . . .
        . . . . . e 4 4 4 4 5 e 3 3 . . . .
        . . . . e . 4 4 5 4 e e 3 4 . . . .
        . . . . e e 5 4 4 4 4 4 4 4 . . . .
        . . . . 4 4 4 4 4 4 4 4 4 4 . . . .
        . . . . . . 3 e . 3 e . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . 5 4 4 . . . . . . .
        . . . . . . . 4 5 4 4 . . . . . . .
        . . . . . . . 5 5 4 4 . . . . . . .
        . . . e . . . . 4 4 . . . . . . . .
        . . . 4 5 . . . . . . . . . 3 3 . .
        . . . e e 5 5 . . . . 1 5 e 3 3 . .
        . . . . e 4 5 . . . . 5 4 3 3 . . .
        . . . . 3 3 4 . 5 . . e 3 . . . . .
        . . . . . 3 e 5 5 4 e e . . . . . .
        . 5 5 4 5 5 4 4 4 4 3 3 . . 5 4 . .
        . . 4 4 . 5 4 e 4 e e . . e e 3 . .
        . . . . 4 e 4 e . 4 4 5 4 3 3 . . .
        . . . . 5 e 4 . . . e 4 e . . . . .
        . . . . 4 3 3 5 4 . 4 3 3 . . . . .
        . . . . 3 e 3 4 4 4 e 4 4 . . . . .
        . . . . . . . 4 5 5 4 4 . . . . . .
        . . . . . . . 4 5 5 . . . . . . . .
        . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . 5 5 4 . . . . . . .
        . . . . . . . 4 5 4 4 . . . . . . .
        . . . . . . . . 4 4 3 . . . . . . .
        . . 3 3 . . . . . . . . . . . 3 3 .
        . 4 3 . . . . . . . . . . . . 3 3 .
        . 3 . . . 1 5 . . . . . . . 3 3 . .
        . . . . . 5 4 e . . . . . . . . . .
        . . . . 4 4 3 . . . 4 4 . . . . . .
        . . . . 3 . . . . . 4 4 4 . . . . .
        . . . . . . . . . . e e 3 . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . 4 e . . . . . . . . . .
        . 5 4 e . . 5 4 . . . . . . . . . .
        . e 4 4 . . e . . . . . . . 3 . . .
        . 3 3 e . . . . . . . . . . 3 . . .
        . . 3 3 . . . . . . 4 4 . . . . . .
        . . . . . . . . . 4 4 4 . . . . . .
        . . . . . . . . . 3 3 . . . . . . .
        . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . . . . . . 5 4 . . . . . . . . .
        . . . . . . . 5 4 4 . . . . . . . .
        . . . . . . . . . . . . . . . . . .
        . . 3 3 3 . . . . . . . . . . . . .
        . . 3 3 . . . . . . . . . . 3 3 . .
        . . . . . . 5 . . . . . . . . . . .
        . . . . . . 4 3 . . . . . . . . . .
        . . . . . . 4 . . . e 4 . . . . . .
        . . . 4 . 5 4 4 . . . . . . . . . .
        . . 5 4 3 4 e . . . . . . . . . . .
        . . . . . . . . . . . 5 . . . . . .
        . . . . . . . . . . 4 4 . . . . . .
        . . . . . . . . . . 3 . . . . . . .
    `
    ]
    // ---- maps generated by art/hb_maps.py (run-length coded, one byte per tile) ----
    const MAPS: Buffer[] = [
        hex`050301130503011a0202011a0503011304030614010d0113010d0113011a0202011a0300051402030114010d0114010d021403000502020004060100011402030214011d03140100011b01000102060004050100011402030800020206000302030002030100040602000e0201000203010004050100020203000111020001020300030201000203040003020700010203000502010304000102040004060100010203000602020005020200040501000102070001030102020001020a00020201000401020002030100010d0102010d010004060300020201000601010002030500040502000202020005010200020301130a00010205000304020002030214011301140200012104000102040005040100020306140c00030401000403011305030113060301130703`,
        hex`0c0302000f0304010203050102000301030307010203070101030302030002020601020302010100020303010103030204010103020102020601030201000103040101030102090101030202030305020503030202010203050103020301010204010203020101110102040102030101030201130201010205010102020101030100050206010202040102020203030101020203010005020301020302010702020101000201010201010203030102030901010303020601010201010203070102030701010207010102010104030a01011b0301010202010203030103020103040102030501020303010a0201000103090101130e01020201001c03`,
        hex`1b0403080309020803040208030901080304020802090204010803060208020901080204010804090208010402080309020401080305030802090408020902080204010802090208020405080204030802040408020901040208011b010803040209020804040208020402090808040403090108030402090408030901080204020806040508040903040c0802040108030903080504010801090a0802040108030902040a080204030805040108011101080304010803090208020402080204030803040508020402080409020403080204030803040208030904080b040308170403081d04`,
        hex`1b12010a0111020a0212040b030a0212030a0212030b010a0112060a050b050a0107050a020b010a0112030a0207020a020b030a03060a0a02120b0a0305020a020b0212040a0312020b020a0212080a040b050a0212020a020b050a01120b0a0107020b0212090a0112020a0107020b090a0212030b0b0a020b080a0212020b020a0112040a040b040a0212060a0112040a0112030a0107050a01120a0a0112020a0127011b140a0212040a02120a0a030b020a011b020a0a12060a0b12`,
        hex`0c1a020c0b1a011c040c011c011a080c011a011c040c011c021a010c010d010c010d020c011a020c011c020c011c020c011a020c010d010c010d010c021a150c011c021a010c010d010c010d030c010e060c010e020c010d010c010d020c021a150c011d021a070c010e060c010e060c021a1c0c010e0c0c010e060c011a080c01110d0c021a030c010e020c011c080c011c010c010e040c021a090c011b0b0c011c021a060c081a080c021a010c0127030c011c011a0624011a011c070c191a`,
        hex`0b1a020c0c1a050f011a090c011a060f021a010f010e070c011c020c011c060c010e020f021a010f140c010f021a010f030c010e0b0c010e040c010f021a160c021a030c010e100c010e010c011a160c0111011a170c021a030c010e0d0c010e040c021a010f0a0c010e090c010f021a010f020c011b110c010f021a020f040c010e090c010e020c030f021a050f0c0c050f191a`,
        hex`031a0127131a011c050c011a0725011a040c011c021a020c0126010c0126010c011a0125050b0125011a010c0126010c0126010c021a070c0525010b0125060c041a010c071a0125061a010c041a0625011a070c011a0525021a01250126012501260225090c01250126012501260125021a0625011a030c0111030c011a0425011b041a010c071a010c071a010c031a080c0725020c0125020c021a010c060b010c012505260125010c0325010c021a080c0725020c0225010c071a010c041a020c051a010c041a011c011b060c011c011a030c011a011c040c011c171a`,
        hex`1912030a0210030a0212030a0310060a0212010a0410030a0212020a04100107020a03100212020a0310010a0107060a0310040a02100312070a0212070a0212030a02120304040a0310050a03040112020a011b02120304020a0710030a03040112030a0212060a0210010e02100b0a0112020a01110c0a010703100a0a0210090a0210060a0112020a0310020a0107020a010e0b0a0212020a0210090a0210070a0312040a0410080a011b030a0512040a0310070a1f12`,
        hex`0d1a02240e1a012a0524011a050f0222050f011a0524012a021a022402140224011a050f0222050f011a0224011b0324021a012403140224011a050f0122060f011a022402140224021a162402140224041a0224061a0624061a0224041a0924011a0624011a0924021a01240214011d02140324011a032401110224011a052402140224021a012406140f2403140124021a0924011a0624011a0924041a0224061a0624061a0224041a011c011b1724011c021a02240314022401200b240120022402140224021a02240314022401200224012a0424012a032401200224021402240e1a02240d1a`,
        hex`1b17031503160215041707150316021502170115061603150217061505160115021703150316021707150217031502160215031705150317061503170515031702150216081502160915011b021701150416021502170215041603150217041502170215021603150217031502160415021701150216011503170f150111041502160115021704150317021503160c15021701150216011503170115051602150217071502170115031605150316031502170715021714150316011504170215041603150217051505160317041504160215041705150316021502170115011b16150d1702150c17`,
        hex`0a1a021e0b1a012a121e012a021a011e0229011e0229031e020c031e0229011e0229011e021a091e020c091e021a011e0229011e0229031e020c031e0229011e0229011e021a071e011c011e020c011e011c071e021a010e081e020c081e010e021a011e0229011e0229031e020c031e0229011e0229011e021a091e020c091e021a011e0229011e0229021e0111020c031e0229011e0229011e021a091e020c091e021a010e081e020c071e011b010e021a091e020c091e021a011c061e011c011e010c021e011c061e011c091a021e020c021e091a011c040c011c011a021e020c021e011a011c010c011b010c011c010c021a060c011a021e020c021e011a060c021a070c021e020c021e070c021a010c011b010c011c020c011a021c020c021c011a020c011c020c011b0b1a020c0b1a080f011a020c011d011a070f021a080f011a020c011b011a070f171a`,
        hex`191a012a04180419012a06190518012a021a03180f190418021a0218031902180319011c0319021803190318021a0118031904180519041803190218011a06190218081902180319011b0118011a0319011112190118021a0118071903180319021805190118021a021802190218031902180319031802190318021a0218021903180c190318021a0118041905180319051802190218021a0118011b12190218021a04180419011c0519011c04190318191a`,
        hex`1b0304230203062303030623011b01230303082301030a230103042303030223030305230103072302030323020305230103022302030e230203022301130923030303230113022301030223040304230111032301030c23030304230113082301130223030305230203022303030523030308230103022302030723010309230113062302030223011b042301030623010308230403042301130d23010304230203092301030e231b03`,
        hex`191a0126010c0126010c0126011a0925011a011c030c011c0126021a050c011a0125070b0125011a050c011b021a0126010c0126010c0126020c0825030c0126010c0126010c031a010c071a0125091a010c041a0725011a030c011a0a25021a0125050b0125050c012508260125021a0725011a010c0111010c011a0a25051a0125051a010c071a0125061a150c011c021a010c0126010c0126010c0126010c0925010c0126010c0126020c021a080c0125050b0125070c031a011f061a0725061a010c021a011b020c011c011a0d25011a011c010c011b021a040c011a052503260625020c0127191a`,
        hex`171a022e011b011a042d022b0121022b042d012b022e021a032b011f102b021a012e011b012e011a062b022c072b012e061a052b042c072b021a012e052b022d012b042c012b022d042b021a032b0121052b022c0111012c082b011a062b022e012b042c012b022e012b0121032b011a012e012b022d062b022c082b021a0f2b032d012b012e021a052b0121022b022e0a2b021a022e102b022e171a`,
        hex`111a040f011a011c0228011c011a040f021a040f011a040c011a040f021a030f012a050c012a040f021a030f080c030f021a020f010e080c010e020f021a020f090c030f021a020f010e080c010e020f021a020f090c030f021a020f010e080c010e020f021a020f050c0111030c030f021a020f011c080c011c020f081a020c071a`,
    ]
    // per area: width, height
    const MSIZE = hex`18111c0f1a0f1a0e180f180f160f180f1c0f1a111617180e1a0e1810160d100d`
    // warps: area, x, y, to area, to x, to y
    const WARP = hex`000c00080d0d000d00080e0d080d0e000c01080e0e000d010017070101070017080101080100070016070100080016080000090e140600000a0e14070e15060001090e150700010a010c000c0d0b010d000c0e0b0c0d0c010c010c0e0c010d01011b02030102011b03030103030002011a02030003011a03011b0c02010b011b0d02010c02000b011a0c02000c011a0d02190704010702190804010804000702180704000802180802150d0a0a0102160d0a0b010a0a0002150c0a0b0002160c03190907010803190a07010907000803180907000903180a030b0d040c01030c0d040d01040c00030b0c040d00030c0c041707050107041708050108050007041607050008041608050b000f070b050c000f080b0f070c050b010f080c050c010717080b01050717090b01060b00050716080b0006071609080d00090c0f080e00090d0f090c10080d01090d10080e0104020d06030106030004020c03030b0d150e0d160e03030a`
    // the shrine in each area (x, y)
    const SHR = hex`0c060306030a0201090916070b0702080e0711080909030607060a070c06080a`
    // what locks each area: 0 none, 1 Vesper first, 2 the four Lord Embers
    const ALOCK = hex`00000000000201000100010000000000`
    // people: area, x, y, sprite (100 + species: a beast), script
    const NPC = hex`0013040808000f050000011608810902020402010210087406031803a91a030c0503020306077507040b06010404030b0403050803820a0512060514050e09011705120b0118060c0d980b071409990c080d04ad0d0814070615090e02ae0e09150a05130a0c0907160a0b0daf0f0b0b05b0100c0f03b1110d040b05120d030eb31e0e0703091b0e0309041c0e100aa91d0f08027005`
    const N_NPC = 30
    // chests: area, x, y, kind, id, count (embers / 10)
    const CHEST = hex`000803000003010d0b01020102160401030103040b06000103160c000403040a0b01010105040b00080206140702060106020d00020207160500070207120c04001e08170200060208020b00070109180501050109020f0304010a130b0001040a110f0007020a02120005030a14120500000a0c150008010b15050303010b020b0007030c16010106010c030a0207010d16020107010d010d0201010d160d0007020e03010209010e0203000703`
    const N_CHEST = 29
    // per area: the key that opens its gates (255: none)
    const GKEY = hex`ffffffffffffffffffffffffff0001ff`
    // per tile: solid, wild grass
    const TSOLID = hex`0000000101010101000000000001010100010101000000010100010101010001010100000000010001010100000101`
    const TWILD = hex`0001000000000000000100010000000001000000010001000000000000000100000000010001000000000000000000`
    const MNAME = ["ASHFALL", "WHISPERING WOODS", "SUNKEN MARSH", "BONE CRAG", "RUINED CHAPEL", "THE HOLLOW", "SUNKEN CRYPT", "CRYSTAL DEEPS", "BLIGHTED BASTION", "FROSTFELL", "DROWNED CATHEDRAL", "ASHEN FORGE", "GLOAMWOOD", "CATACOMBS", "NIGHT MARKET", "THRONE OF ASH"]
    const LORE = [
        "HERE THE WARDENS SWORE TO TEND THE FLAME, TO THE LAST.",
        "THE TREES REMEMBER EVERY BEAST THAT WENT HOLLOW.",
        "THE BOG TOOK THE VILLAGE OF MERE IN ONE NIGHT.",
        "A BOUND BEAST'S BONES. ITS WARDEN'S LANTERN WENT OUT FIRST.",
        "THE BELL RINGS ONCE FOR EACH FALLEN WARDEN. IT RANG THRICE.",
        "THE WALLS ARE WARM. SOMETHING BENEATH THEM STILL BURNS.",
        "HERE LIES ELSA, WARDEN. SHE SEALED THE KING ONCE.",
        "EACH CRYSTAL HUMS WITH A STOLEN FLAME.",
        "THE EMBER ORDER HELD THIS WALL NINE WINTERS.",
        "IN THE ICE, A LANTERN STILL BURNS FOR NO ONE.",
        "SHE PRAYED FOR RAIN TO PUT OUT THE DARK. IT NEVER STOPPED.",
        "THE FIRST LANTERN WAS MADE HERE. THE FIRE ATE ITS SMITHS.",
        "MOONLIGHT POOLS HERE, THOUGH THERE IS NO MOON.",
        "TEN THOUSAND BONES, ALL LISTENING.",
        "A SIGN: NO REFUNDS. NO QUESTIONS. NO DAYLIGHT.",
        "THE THRONE IS STILL WARM."]
    // ---- game data generated by art/hb_data.py ----
    const SP_NAME = [
        "EMBERCAP", "BLIGHTBLOAT", "THORNCAP", "GHOSTCAP", "MAWCAP", "BRIARMAW", "COCKATRICE", "DRIFTCAP",
        "ASHHOUND", "CINDERKNIGHT", "HOLLOW KNIGHT", "SPORESHAMAN", "HOLLOW KING", "GRAVE GOBLIN", "BONEWALKER",
        "BOG SLIME", "BOG MOTHER", "BONE TYRANT", "LANTERNCAP", "DEATH HARE", "VOIDSHAMAN", "BLAZECAP", "BLOATKING",
        "THORNBRUTE", "WRAITHCAP", "HELLHOUND", "GOBLIN RAIDER", "BONE KNIGHT", "BOG OOZE", "GOBLIN KING",
        "DUNGEON LORD", "CINDERLING", "CINDERLORD", "VAELOR", "FROST", "ABYSSAL", "LEVIATHAN", "BARROW",
        "PALE HOUND", "MOON CURSE", "GRAVEWALKER", "PLAGUE GHOUL", "BANSHEE", "WAILING QUEEN", "GARGOYLE",
        "STONEWING", "TWIN GHOUL", "BONE GUARD", "BONE WARDEN", "CRAWLER", "GRAVECALLER", "CATOBLEPAS", "PALE LICH",
        "COLOSSUS", "BLOODSTALKER", "NIGHTSTALKER", "IRONCAP", "WENDIGO", "FROST WISP", "ICE WRAITH", "FROST HOUND",
        "DROWNED ACOLYTE", "GRIMOIRE", "EMBER IMP", "PIT FIEND", "EMBERSTALKER", "BOMBLING", "GLOAM MAW",
        "HOLLOW PUPPET", "MIMIC", "BONE CRAWLER", "DEATHCAP", "CALDER", "ASHEN KNIGHT", "RIME WYRM", "DROWNED SAINT",
        "PIT LORD", "MOON WITCH", "THE UNBOUND", "BONE DRAKE"]
    const N_SP = 80
    const N_TAME = 65
    const EL_NAME = [
        "EMBER", "MIRE", "WILD", "DUSK", "-"]
    // per species: element, hp, atk, def, spd, moves x3
    const SP = hex`00280d090b020003012c0b0b0a040005022e0a0c0906000703200c080d08090a03220b080e010e0a022a0d0a0c06010702320a0c06040b0c01240d090d05080100260e080c02010300340d0e050f020c03300f0e080d080c03240c090e09080a033c110f0a080d1b02220c080d01060e03280d0b09000819012e0a0a06040b1a013e0e0d07050b1a033e100c0b080f1900220d080e02090302280d090c060107032c0f0a0f0809170034100b0c031c0201380e0d0b051c04023a0d0f0a061c07032a0f090e08170a0032110a0d031c02022c0f0a0e061c180334100e09190d0c013c0c0d07050b1a0240100d0c1c18060346120e0b1b090d002a0d0a0c1002110034100b0e101118003e130d0f111218012e0c0c0a011304013a0e0e0b041305014611100c04051402280d090e00151d02320f0b1015161d023c120c12161715032c0d0a08000a010338100c091c0a0903240e080f09080e032e110a1017090a022e0d0e0a0f010c023a0f110b0f1c0c03360f0b081c010a032c0c0f080d0c1903380f12090d190c031e0c080f01190e0332110b0c1b090a003c0e11060f030c0348120f0b1b090a01501013070f050c03260d090e100e200334100b1020081c04360c12060f212e013c100d080f1e1801280f090f1e091f012c0e0a101e0e1f0132100b0f1e011f01300f0b0c05090a03280f090f09080a00280f0910020922003a130c0f2223180036110c0d220103003e0e0f06221a0c02380e0d082407010334110a1008011c043c110e0925010c032a0f0a0f26012703200c080e27010e044612100b2f2e0d00501311092a2b180156130f0d1e1f05015412100b28290a00601513072c220c0258140f0f2d1617035a15110d30311b035c14100e19201b`
    // per species: base sprite, two colour swaps, scale code, boss
    const SRC = hex`240604070301001f0000000001002700000000010022060a070b010025000000000100250e090b0803002f000000000300220000000001001b040e02030000070c040d03020023060a030b010026000000000100000000000000010100000000020002000000000200030000000002000400000000020105000000000201240605070401002c000000000300260a0b010a0300240605070203001f080a0506030027030b020a030022060b010a03001b000000000100060000000002000700000000020008000000000200090000000003010a0000000003010b0000000000000c0000000000000c0205040101000f00000000000010000000000000100406050101000d0000000000000e0000000000000e0c010b0a010015000000000200150c08040304001200000000020012060a090b04001400000000020014010c0c0d040013000000000200170000000002001704020c01040019000000000200160000000002003000000000030011000000000201180000000004012000000000010020020b030f0300230000000001002d00000000030028000000000300120a060b0702001b030704060000260a070906010029000000000300210d030c0401001e0000000000002002040d0301002a000000000300250e0b0d0f01002e0000000003001d0000000000001900000000020021000000000100170c0d02040401070c030d0e04011a03070e0d01011c0d070a0601011e0204030201012b000000000301310000000003011a000000000101`
    // per species: evolves into (255 = none), at level
    const EVO = hex`150e160e170e180d050cff00ff00ff00190eff00ff00140fff001a0c1b0e1c0cff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00200a2112ff00230a2412ff00260a2712ff00290eff002b0fff002d0eff00ff00300eff00ff00ff00ff00ff00ff00370fff00ff00ff00ff00ff00ff00ff00ff004018ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00ff00`
    const MV_NAME = [
        "SCRATCH", "BITE", "EMBER BITE", "FLAME COIL", "TIDE FANG", "DROWN", "THORN WHIP", "ROOT DRAIN", "SHADE",
        "HEX", "SOUL SIP", "MUD SLAM", "HARDEN", "CLEAVE", "SCREECH", "CRUSH", "PECK", "FLAME WING", "SOLAR FLARE",
        "BUBBLE", "TIDAL CRASH", "SILVER BITE", "MOON FANG", "LUNAR HOWL", "WAR CRY", "BONE RATTLE", "SLIME SURGE",
        "DARK BOLT", "REND", "LICK WOUNDS", "FROST BREATH", "ICE SPEAR", "GALE WING", "PETRIFY", "MAGMA", "HELLFIRE",
        "SPORE CLOUD", "GNASH", "WEB SHOT", "PLAGUE BITE", "TOLL OF BELLS", "DROWNING HYMN", "GREATSWORD",
        "ASH RIPOSTE", "TITAN SLAM", "MOONBEAM", "SHIELD WALL", "SUN STRIKE", "KING'S WRATH", "UNMAKING", "STRIKE"]
    // per move: element, power, effect, accuracy
    const MV = hex`04230064042d005f0032045f004604550132005f014605550232055f022d01640337005f03140264032d0164013c085a040003640446005a040002640441005a042807640041045f005f045001280864015f0550022d07640241055f035a025504000964033c055a0137065f0350005a0450085504000664013c025f01550055023207640428055a00550455006e044b021e055f044b015a021e05640337025f0346025a0164055504640855004607640478084b025f005a040003640050005a03780255038c015004280064`
    // per area: six wild species, lowest level
    const WILDS = hex`0000000000000103040d4701020306070f4701050608090e120036060b0e1a133618090a141b19373815282a2f312e320b2c33061207460c0a3638471b1a0d393a3b3c062d103d073e2a1c380f3f4133091942144314441718131046302931322e0e0000000000000100000000000001`
    const STARTERS = [31, 34, 37]
    // Wren's gear
    const WP_NAME = [
        "BROKEN BLADE", "WARDEN SWORD", "BONE AXE", "BOG SPEAR", "EMBER BLADE", "FROSTBRAND", "MOON GLAIVE",
        "GRAVE SCYTHE", "GREATSWORD", "SAINT MACE", "TITAN HAMMER", "KINGSLAYER"]
    const WP_INFO = [
        "A WARDEN'S SNAPPED SWORD", "STEADY AND TRUE", "CRITS MORE OFTEN", "MAY BIND THE FOE", "MAY SET FOES ALIGHT",
        "SAPS THE FOE'S STRENGTH", "CUTS THROUGH SHADOW", "DRINKS A LITTLE LIFE", "THE ASHEN KNIGHT'S STEEL",
        "MAY SHATTER A SHADOW", "FORGED FOR A GIANT", "MADE TO END A KING"]
    // per weapon: power, effect
    const WP = hex`050008000a06090209010c030d040c0510000e0712061404`
    const CH_NAME = [
        "BINDER CROWN", "KNIGHT HELM", "MOTH SCROLL", "EMBER COIN", "IRON PACT", "BEAST TAG", "GRAVE CANDLE",
        "WARDEN SEAL", "CURSED COUPON", "PAPER LANTERN"]
    const CH_INFO = [
        "+15% TO BIND BEASTS", "WREN +25% MAX HP", "+2 MP EVERY ROUND", "+30% EMBERS WON", "WREN TAKES 25% LESS",
        "BEASTS HIT 20% HARDER", "START FIGHTS WITH FOCUS", "SPELLS 25% STRONGER", "SHOPS -25%, FOES +10%",
        "MORE LIGHT IN THE DARK"]
    const CH_ICON = hex`0f1017130a160c0b1211`
    const KEY_NAME = [
        "VAULT KEY", "MARKET KEY"]
    const KEY_ICON = hex`0d0e`
    const SPL_NAME = [
        "LIGHT", "MEND", "SEAL", "FLAME", "FROST", "DRAIN", "WARD", "SUNBURST"]
    const SPL_INFO = [
        "BREAKS ONE SHADOW", "HEALS WREN + BEAST", "STOPS A DARK BURST", "FIRE, MAY BURN", "ICE, SAPS STRENGTH",
        "STEALS LIFE FOR WREN", "PARTY TAKES LESS: 3 RDS", "BURNS ALL SHADOW AWAY"]
    const SPL_MP = hex`040506060707080e`
    const SK_NAME = [
        "GUARD", "CLEAVE", "RALLY", "WHIRL"]
    const SK_INFO = [
        "HALVES DAMAGE TAKEN", "CUTS THROUGH SHADOW", "BEAST HITS X1.5", "A STORM OF BLOWS"]
    // per skill: focus, SKILL needed
    const SK = hex`0101020301050308`
    const IT_NAME = [
        "TONIC", "ETHER", "REVIVE", "SMOKE", "FIREBOMB", "SOUL GEM", "HOMEWARD BONE", "EMBERSTONE", "HEARTH BREAD"]
    const IT_INFO = [
        "WREN + BEAST +30 HP", "WREN +12 MP", "WAKES A FALLEN BEAST", "ESCAPE A WILD FIGHT", "25 FIRE DAMAGE, BURNS",
        "+40% TO BIND THIS FOE", "BACK TO YOUR SHRINE", "UPGRADES A WEAPON", "HEALS EVERYONE FULLY"]
    // shops: (kind, id, price / 5) per entry
    const SHOPS: Buffer[] = [
        hex`000003000104000303000406000605000208000507`,
        hex`00000300010400020800050700071000081e`,
        hex`010428000710000406`,
        hex`02005002026402035a02057800081e`,
        hex`03021e030650000104`,
        hex`02083c06016400050600081800070e000207`,
    ]
    // per person: left, right, top tile covered; scale x 64
    const NFP = hex`131304400f0f05401517064b020204400f110647171901400c0c05400507055c0b0b064003030b4007090146121206400e0e094012120b400b0d0b60131508600d0e0260141407400d0f004615150a400c0c09400a0c0b460a0c03460e10015104040b4002040c4607070340030309400f11084007090040`

    // ================= tables =================
    const NAMES = ["WREN", "ELDER ODO", "VESPER", "MORWEN", "GRISK", "HOLLOW KING", "SIR CALDER", "THE CROW",
        "THE MOURNER", "TALLOW", "DROWNED SAINT", "COIN-EATER"]
    const COL = [15, 10, 1, 15]
    // tiles by id (order of art/hb_maps.py's KEY)
    const T_GRAVE = 13
    const T_SHRINE = 17
    const T_LAVA = 24
    const T_CHEST = 27
    const T_CANDLE = 28
    const T_STATUE = 29
    const T_GATE = 31
    const T_TORCH = 42
    // per area: weather (0 none, 1 ash, 2 rising embers, 3 snow, 4 rain, 5 spores, 6 dust) and darkness
    const PFX = hex`01050401060106060103040205060201`
    const DARK = hex`00000000000101010000000001010001`
    // battle backdrop per area: sky, skyline colour, ground, skyline kind (0 pines, 1 crags, 2 ruins, 3 crystals, 4 city)
    const B_SKY = hex`0b090703030b0d070d070707030d0b0b`
    const B_LINE = hex`0f0f090f0d0a0d0a0d0d070f0f0d0b0a`
    const B_GND = hex`0d09070d0d0b0d0b0d0c070e090d0e0b`
    const B_KIND = hex`04000201020202030201020100020402`
    // light dims: each colour's darker neighbour
    const DIM = hex`000c030f03040d0d090f0b0f0d0f0d0f`

    const F_START = 1
    const F_LICH = 2
    const F_MORWEN = 4
    const F_GRISK = 8
    const F_CHARM = 16
    const F_SIGIL = 32
    const F_VESPER = 64
    const F_SPARED = 128
    const F_KING = 256
    const F_ENDBIND = 512
    const F_COLOSSUS = 1024
    const F_TOOKLAMP = 2048
    const F_BOGM = 4096
    const F_TYRANT = 8192
    const F_GKING = 16384
    const F_DLORD = 32768
    const F_AKNIGHT = 1 << 16
    const F_WYRM = 1 << 17
    const F_SAINT = 1 << 18
    const F_TITAN = 1 << 19
    const F_MOON = 1 << 20
    const F_CALDER1 = 1 << 21
    const F_CALDER2 = 1 << 22
    const F_CALDER3 = 1 << 23
    const F_VESPER2 = 1 << 24
    const F_DRAIN = 1 << 25
    const F_SUN = 1 << 26
    const F_WARD = 1 << 27
    const F_MIMIC1 = 1 << 28
    const F_MIMIC2 = 1 << 29
    const F_DRAKE = 1 << 30
    const SAVE_VER = 101
    // each boss: its script, its flag
    const BOSS_SC = [6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 23, 26, 29, 30]
    const BOSS_F = [F_BOGM, F_TYRANT, F_GKING, F_DLORD, F_LICH, F_COLOSSUS, F_AKNIGHT, F_WYRM, F_SAINT, F_TITAN, F_MOON,
        F_CALDER3, F_VESPER2, F_MIMIC1, F_MIMIC2, F_DRAKE]
    // the objectives: whose script to reach, and what the banner says
    const GOAL_SC = [0, 4, 11, 12, 15, 14, 5]
    const GOAL_TXT = ["TALK TO ELDER ODO", "SEEK THE RUINED CHAPEL", "THE PALE LICH: CRYPT", "THE COLOSSUS: DEEPS",
        "THE SAINT: CATHEDRAL", "THE WYRM: FROSTFELL", "THE THRONE OF ASH", "THE VALE IS QUIET"]

    // ================= state =================
    let map = 0
    let MW = 24
    let MH = 17
    let px = 5
    let py = 5
    let face = 0                    // 0 down, 1 up, 2 left, 3 right
    let mvT = 1
    let fx = 5
    let fy = 5
    let steps = 0
    let flags = 0
    let embers = 0
    let bag: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    let keys = 0
    let wHp = 0
    let wMp = 0
    let st: number[] = [3, 2, 3, 2, 2]     // vigor, will, might, skill, arcana
    let wpn = 0
    let wOwn = 1
    let wUp = Buffer.create(12)
    let cOwn = 0
    let eq1 = 255
    let eq2 = 255
    let spl = 1                     // spells known (bit per spell)
    let skl = 0                     // skills learned at shrines (bit per skill)
    let lit = 1                     // shrines lit (bit per area)
    let chA = 0                     // chests opened (bit per chest)
    let chB = 0
    let dex = Buffer.create(12)     // bit per species ever bound
    let homeMap = 0
    let mode = 0                    // 0 walk, 1 battle, 2 party, 3 choice, 4 menu
    let banner = 0
    let pSp: number[] = []
    let pLv: number[] = []
    let pHp: number[] = []
    let pXp: number[] = []
    let bSp: number[] = []          // the hearth: beasts kept at Odo's
    let bLv: number[] = []
    let bXp: number[] = []
    let heroL4: Image = null
    let heroL5: Image = null
    let vig: Image = null
    let last = 0
    let animT = 0
    let partySel = 0
    let T: Image[] = []
    let PEOPLE: Image[] = []
    let PORTS: Image[] = []
    let HALF = Buffer.create(80)
    let route = -1                  // index of the warp to head for (-1: the goal is here, -2: none)
    let routeG = -1
    let routeM = -1
    let popT = 0                    // a find: icon and text over the world
    let popIcon = 0
    let popText = ""
    let bindSp = -1                 // a beaten beast that lingers, waiting for an answer
    let bindLv = 0

    let chQ = ""
    let chO: string[] = []
    let chSel = 0
    let chId = 0

    let cur: Buffer = null
    let BASE: Image[] = []
    let SPRC: Image[] = []
    const SCL = [1, 1.25, 2, 1.5, 2.5]
    function boss(sp: number): boolean { return SRC[sp * 7 + 6] == 1 }
    function scl(sp: number): number { return SCL[SRC[sp * 7 + 5]] }
    // a species' picture: its base sprite with up to two colour swaps (kept until the next area)
    function spr(sp: number): Image {
        if (!SPRC[sp]) {
            const o = sp * 7
            let m = BASE[SRC[o]]
            if (SRC[o + 1]) { m = m.clone(); m.replace(SRC[o + 1], SRC[o + 2]); if (SRC[o + 3]) m.replace(SRC[o + 3], SRC[o + 4]) }
            SPRC[sp] = m
        }
        return SPRC[sp]
    }
    function drawBeast(t: Image, im: Image, cx: number, by: number, s: number) {
        const w = Math.round(im.width * s)
        const h = Math.round(im.height * s)
        t.blit(cx - (w >> 1), by - h, w, h, im, 0, 0, im.width, im.height, true, false)
    }
    function tile(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 26
        return cur[y * MW + x]
    }
    function has(f: number): boolean { return (flags & f) != 0 }
    function maxHp(sp: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1] * (lv + 8), 16) + lv }
    function stat(sp: number, k: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1 + k] * (lv + 8), 16) }
    function need(lv: number): number { return lv * 10 }
    function say(lines: string[], done: () => void) { OS.story(lines, NAMES, PORTS, COL, done, null) }
    function wear(c: number): boolean { return eq1 == c || eq2 == c }
    function wLevel(): number { return st[0] + st[1] + st[2] + st[3] + st[4] - 7 }
    function wMax(): number { return Math.idiv((20 + st[0] * 10) * (wear(1) ? 5 : 4), 4) }
    function mMax(): number { return 6 + st[1] * 4 }
    function fMax(): number { return 3 + (st[3] >= 6 ? 1 : 0) + (st[3] >= 12 ? 1 : 0) }
    function nMoves(lv: number): number { return lv >= 7 ? 3 : 2 }
    function lvCost(): number { const l = wLevel(); return l * l + 20 }
    function nEmbers(): number { return (has(F_LICH) ? 1 : 0) + (has(F_COLOSSUS) ? 1 : 0) + (has(F_SAINT) ? 1 : 0) + (has(F_WYRM) ? 1 : 0) }
    function price(p: number): number { return wear(8) ? Math.idiv(p * 3, 4) : p }
    function wpnPow(): number { return WP[wpn * 2] * (1 + 0.15 * wUp[wpn]) * (1 + st[2] * 0.08) }
    function wpnName(w: number): string { return WP_NAME[w] + (wUp[w] ? " +" + wUp[w] : "") }

    function bound(sp: number): boolean { return (dex[sp >> 3] >> (sp & 7) & 1) != 0 }
    function markDex(sp: number) { if (!boss(sp)) dex[sp >> 3] |= 1 << (sp & 7) }
    function addBeast(sp: number, lv: number, hp: number) {
        if (pSp.length >= 6) { bSp.push(sp); bLv.push(lv); bXp.push(0); markDex(sp); return }
        pSp.push(sp); pLv.push(lv); pHp.push(hp); pXp.push(0)
        markDex(sp)
    }
    function healAll() { for (let i = 0; i < pSp.length; i++) pHp[i] = maxHp(pSp[i], pLv[i]); wHp = wMax(); wMp = mMax() }
    function countDex(): number { let n = 0; for (let i = 0; i < N_SP; i++) if (bound(i)) n++; return n }
    function evolve(i: number): string {
        const sp = pSp[i]
        const into = EVO[sp * 2]
        if (into == 255 || pLv[i] < EVO[sp * 2 + 1]) return ""
        const old = maxHp(sp, pLv[i])
        pSp[i] = into
        pHp[i] = Math.max(1, pHp[i] + maxHp(into, pLv[i]) - old)
        markDex(into)
        return SP_NAME[sp] + " BECOMES " + SP_NAME[into] + "!"
    }
    function evolveAll(): string[] {
        const out: string[] = []
        for (let i = 0; i < pSp.length; i++) { const e = evolve(i); if (e) out.push("0:" + e) }
        return out
    }
    function pop(icon: number, text: string) { popIcon = icon; popText = text; popT = 2.4; music.baDing.play() }

    // the current objective: an index into GOAL_SC / GOAL_TXT
    function goal(): number {
        if (!has(F_START)) return 0
        if (!has(F_VESPER)) return 1
        if (!has(F_LICH)) return 2
        if (!has(F_COLOSSUS)) return 3
        if (!has(F_SAINT)) return 4
        if (!has(F_WYRM)) return 5
        return has(F_KING) ? 7 : 6
    }
    function npcOf(sc: number): number { for (let i = 0; i < N_NPC; i++) if (NPC[i * 5 + 4] == sc) return i; return 0 }
    // which warp leads toward the objective: breadth-first over the areas (it runs once per area and objective)
    function findRoute() {
        const g = goal()
        routeG = g; routeM = map; route = -2
        if (g > 6) return
        const ga = NPC[npcOf(GOAL_SC[g]) * 5]
        if (ga == map) { route = -1; return }
        const nw = WARP.length / 6
        const first: number[] = []
        for (let i = 0; i < 16; i++) first.push(-3)
        first[map] = -1
        const q = [map]
        while (q.length) {
            const c = q.shift()
            for (let i = 0; i < nw; i++) {
                const to = WARP[i * 6 + 3]
                if (WARP[i * 6] == c && first[to] == -3) { first[to] = first[c] < 0 ? i : first[c]; q.push(to) }
            }
        }
        route = first[ga] >= 0 ? first[ga] : -2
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
            bag = [3, 2, 1, 1, 1, 0, 1, 0, 0]
            embers = 40
            healAll()
            say(["1:" + SP_NAME[STARTERS[k]] + ". GOOD. IT WILL NOT LIVE LONG ALONE, AND NEITHER WILL YOU.",
                "1:BEAT A HOLLOWED BEAST AND ITS SOUL MAY LINGER. THEN BIND IT.",
                "1:BLUE SHRINES MEND AND REMEMBER YOU. SPEND EMBERS THERE TO GROW AND LEARN SKILLS.",
                "1:THE CHAPEL LIES EAST. FOLLOW THE WIND."], null)
        } else if (id == 1) {                            // Morwen
            flags |= F_MORWEN
            spl |= 2
            if (k == 0) { flags |= F_CHARM; say(["3:YOUR LANTERN BURNS BRIGHTER. LINGERING SOULS WILL COME TO IT.", "0:SHE TAUGHT ME MEND, TOO."], null) }
            else { pLv[0] += 2; healAll(); say(["3:" + SP_NAME[pSp[0]] + " DRANK THE MOONWATER. IT IS STRONGER NOW.", "0:SHE TAUGHT ME MEND, TOO."].concat(evolveAll()), null) }
        } else if (id == 2) {                            // Grisk's gift
            flags |= F_GRISK
            if (k == 0) { flags |= F_SIGIL; say(["4:THE EMBER SIGIL. YOUR BEASTS BITE HARDER. BRING STONES, I'LL MEND THAT BLADE."], null) }
            else { bag[0] += 4; bag[1] += 3; bag[7] += 1; say(["4:TONICS, ETHERS, A STONE. BRING EMBERSTONES AND I'LL TEMPER YOUR STEEL."], null) }
        } else if (id == 3) {                            // Vesper's fate
            if (k == 0) {
                flags |= F_SPARED; bag[5] += 3
                say(["2:YOU LET ME GO? TAKE THESE SOUL GEMS. WHEN YOU FACE HIM, I'LL COME.", LORDS], null)
            } else {
                flags |= F_TOOKLAMP; for (let i = 0; i < pLv.length; i++) pLv[i]++
                healAll()
                say(["0:THEIR STRENGTH IS MINE NOW. GO HOME, VESPER.", "2:...THERE IS NO HOME. NOT WITHOUT LIGHT.", LORDS].concat(evolveAll()), null)
            }
        } else if (id == 4) {                            // the end
            flags |= F_KING
            if (k == 0) ending("THE LAST WARDEN", ["0:I'LL TEND IT. AS MY MOTHER DID. AS HE DID, BEFORE IT ATE HIM.",
                "1:THE FLAME CATCHES. AND YOU WILL NOT AGE, CHILD. NOT WHILE IT BURNS."])
            else if (k == 1) ending("AN AGE OF DUSK", ["0:LET IT GO OUT. NO ONE ELSE FEEDS IT. NOT ME. NOT ANYONE.",
                "5:...THEN THE BEASTS ARE FREE. AND SO ARE YOU. IT IS SO QUIET."])
            else {
                flags |= F_ENDBIND
                addBeast(12, 25, maxHp(12, 25))
                ending("THE HALLOWED KING", ["0:YOU FED IT YOUR BEASTS. NOW YOU'LL WALK BESIDE MINE.",
                    "5:A KING ON A LEASH... I REMEMBER THIS. I WAS A WARDEN ONCE.",
                    has(F_SPARED) ? "2:THEN WE'LL ALL KEEP THE DARK TOGETHER, WREN. SMALL, AND KIND." : "0:THE DARK ANSWERS TO MY LANTERN NOW."])
            }
        } else if (id == 5) {                            // a lingering soul
            if (k == 0) {
                addBeast(bindSp, bindLv, maxHp(bindSp, bindLv))
                pop(5, SP_NAME[bindSp] + " IS BOUND" + (pSp.length >= 6 && bSp.length && bSp[bSp.length - 1] == bindSp ? ": TO THE HEARTH" : ""))
            }
            bindSp = -1
        } else if (id == 7) {                            // the warning
            if (k == 0) battle(fSp, fLv, fCtx)
        } else if (id == 6) {                            // Odo
            if (k == 0) odoTalk()
            else if (k == 1) hearth()
        }
        if (id == 7 && k == 1) say(["0:NOT YET. I'LL COME BACK STRONGER."], null)
    }

    const LORDS = "2:FOUR LORDS HOLD HIS EMBERS: LICH, COLOSSUS, SAINT, WYRM. ONLY THEY OPEN THE HOLLOW."

    function ending(title: string, lines: string[]) {
        say(lines.concat(["0:..."]), function () {
            OS.submitScore(12, countDex() * 100 + wLevel())
            music.powerUp.play()
            OS.toast("THE END: " + title)
            healAll()
            enterMap(0, 15, 7)
        })
    }

    // ================= people =================
    function npcVisible(i: number): boolean {
        const s = NPC[i * 5 + 4]
        for (let k = 0; k < BOSS_SC.length; k++) if (BOSS_SC[k] == s) {
            if (s == 20) return has(F_CALDER2) && !has(F_CALDER3)
            if (s == 23) return has(F_TOOKLAMP) && !has(F_VESPER2)
            return !has(BOSS_F[k])
        }
        if (s == 4) return !has(F_VESPER)
        if (s == 5) return !has(F_KING)
        if (s == 18) return !has(F_CALDER1)
        if (s == 19) return !has(F_CALDER2)
        if (s == 24) return has(F_SPARED) && !has(F_KING)
        return true
    }
    // a beast standing in the world (drawn at most 46 px) blocks every tile its picture
    // covers, so Wren never walks into it (NFP is worked out by tools/build_hb.py)
    function npcAt(x: number, y: number): number {
        for (let i = 0; i < N_NPC; i++)
            if (NPC[i * 5] == map && x >= NFP[i * 4] && x <= NFP[i * 4 + 1] && y >= NFP[i * 4 + 2] && y <= NPC[i * 5 + 2] && npcVisible(i)) return i
        return -1
    }
    function odoTalk() {
        const g = goal()
        const l: string[] = []
        if (nEmbers() >= 2 && !has(F_WARD)) {
            flags |= F_WARD; spl |= 64
            l.push("1:TWO LORDS FALLEN. TAKE WARD, YOUR MOTHER'S SPELL.")
        }
        l.push(g == 1 ? "1:THE CHAPEL LIES EAST. ITS BELL RANG THRICE." :
            (g < 6 ? "1:" + nEmbers() + " OF FOUR EMBERS. THE WIND KNOWS THE NEXT LORD." :
                (g == 6 ? "1:THE HOLLOW IS OPEN. CHOOSE YOUR END YOURSELF." :
                    "1:THE HEARTH IS WARM AGAIN. SIT A WHILE.")))
        say(l, null)
    }
    let lastSc = -1                 // the script that started the current fight
    let fSp: number[] = []
    let fLv: number[] = []
    let fCtx = 0
    // a boss fight: first a warning if the party is far below it
    function fight(sps: number[], lvs: number[], c: number) {
        let top = 0, mine = 0
        for (const l of lvs) top = Math.max(top, l)
        for (const l of pLv) mine = Math.max(mine, l)
        if (top > mine + 3) {
            fSp = sps; fLv = lvs; fCtx = c
            choose("IT FEELS FAR STRONGER (LV " + top + ")", ["FIGHT ANYWAY", "NOT YET"], 7)
            return
        }
        battle(sps, lvs, c)
    }
    function script(s: number) {
        lastSc = s
        if (s == 0) {
            if (!has(F_START)) {
                say(["1:THREE YOUNG ONES SLEEP IN MY CELLAR. TAKE ONE."],
                    function () { choose("CHOOSE YOUR BEAST", [SP_NAME[STARTERS[0]], SP_NAME[STARTERS[1]], SP_NAME[STARTERS[2]]], 0) })
                return
            }
            choose("ELDER ODO", ["TALK", "THE HEARTH", "LEAVE"], 6)
        } else if (s == 1) {
            if (has(F_MORWEN)) { say(["3:SPELLS ARE CHEAP. THE MOUTHS THAT SPEAK THEM COST."], function () { shop(4, "MORWEN'S SPELLS", 3) }); return }
            say(["3:A WARDEN'S CHILD. I CAN BLESS YOUR LANTERN, OR YOUR BEAST."],
                function () { choose("MORWEN'S BLESSING", ["BLESS MY LANTERN", "BLESS MY BEAST"], 1) })
        } else if (s == 2) {
            if (!has(F_GRISK)) {
                say(["4:ANOTHER FOOL WITH A LANTERN. PICK A GIFT."],
                    function () { choose("GRISK'S GIFT", ["THE EMBER SIGIL", "SUPPLIES"], 2) })
                return
            }
            smith()
        } else if (s == 3) shop(1, "PEDDLER'S CART", -1)
        else if (s == 8) { say(["9:I SELL WHAT THE DARK HASN'T EATEN."], function () { shop(0, "TALLOW'S STALL", 9) }) }
        else if (s == 21) say(["7:CAW. A WARDEN. EVERYONE ABOUT TO DIE WANTS TRINKETS."], function () { shop(3, "THE CROW'S HOARD", 7) })
        else if (s == 27) say([";:WELCOME TO THE MARKET THAT ISN'T THERE. FAIRNESS IS EXPENSIVE."], function () { shop(5, "THE COIN-EATER", 11) })
        else if (s == 28) say(["0:A BEGGAR WITH NO FACE MUMBLES:", "0:THE MARKET OPENS WHERE THE LIGHT ENDS. IT WILL BE GONE WHEN THE FLAME IS."], null)
        else if (s == 4) {
            say(["2:I'M VESPER. I BIND BEASTS TOO, THE KING'S WAY. HIS DARK MAKES THEM STRONG.",
                "0:IT'S EATING THEM ALIVE.",
                "2:THEN SHOW ME YOUR WAY IS BETTER."],
                function () { fight([4, 10], [7, 8], 1) })
        } else if (s == 5) {
            const l = ["5:I TENDED THAT FLAME A THOUSAND YEARS. I FED IT BEASTS, MEN, MYSELF.",
                "5:AND STILL IT GUTTERS. TELL ME AGAIN HOW YOUR LIGHT IS DIFFERENT."]
            if (has(F_SPARED)) l.push("2:NOT ALONE, WREN! I'LL HOLD HIS SHADOWS BACK. GO!")
            if (has(F_DLORD)) l.push("0:HIS JAILER IS DEAD. HIS DARK IS THINNER.")
            say(l, function () { fight([12, 78], [24 - (has(F_SPARED) ? 2 : 0) - (has(F_DLORD) ? 1 : 0), 25], 2) })
        } else if (s == 6) say(["0:THE BOG HEAVES. A HILL OF SLIME RISES: THE BOG MOTHER."], function () { fight([16], [9], 3) })
        else if (s == 7) say(["0:BONES RATTLE INTO A CROWNED SHAPE: THE BONE TYRANT."], function () { fight([17], [11], 3) })
        else if (s == 9) say(["0:THE GOBLINS CROWNED A KING IN THE DARK. HE BARS THE OLD TRAIL."], function () { fight([29], [8], 3) })
        else if (s == 10) say(["0:A LORD OF CHAINS GUARDS THE VAULT. THE KING'S JAILER, WITH NOTHING LEFT TO JAIL."], function () { fight([30], [23], 3) })
        else if (s == 11) say(["0:THE PALE LICH. ITS BOOK WHISPERS MY MOTHER'S NAME.",
            "5:SHE SEALED ME ONCE. MY SERVANT KEPT HER BONES. NOW IT KEEPS YOURS."], function () { fight([52], [14], 3) })
        else if (s == 12) say(["0:THE CRYSTALS RISE INTO A COLOSSUS. STOLEN LIGHT BURNS IN ITS CHEST."], function () { fight([53], [15], 3) })
        else if (s == 13) say(["0:THE ASHEN KNIGHT GUARDS THE BRIDGE.", "0:HE DOES NOT SPEAK. HE ONLY LIFTS HIS SWORD."], function () { fight([73], [16], 3) })
        else if (s == 14) say(["0:THE RIME WYRM UNCOILS FROM THE ICE.",
            "0:IT TOOK THE EMBER ORDER, ONE KNIGHT AT A TIME."], function () { fight([74], [19], 3) })
        else if (s == 15) say([":: ...RAIN, TO PUT OUT THE DARK. WHY WON'T IT STOP? PRAY WITH ME.",
            "0:YOU'RE DROWNING EVERYONE."], function () { fight([75], [18], 3) })
        else if (s == 16) say(["0:SOMETHING HORNED SITS IN THE FORGE, FEEDING ON THE FIRE OF THE FIRST LANTERN.", "0:THE PIT LORD. IT SMILES LIKE IT HAS BEEN WAITING."], function () { fight([76], [23], 3) })
        else if (s == 17) say(["0:A WITCH OF MOONLIGHT WAITS AMONG THE CAPS. SHE KNEW MY MOTHER.", "0:SHE DOESN'T ASK MY NAME. SHE ALREADY HAS IT."], function () { fight([77], [20], 3) })
        else if (s == 30) say(["0:A DRAKE OF BONE UNFOLDS. IT WAS LOCKED IN FOR A REASON."], function () { fight([79], [22], 3) })
        else if (s == 26) say(["0:THAT CHEST HAS TEETH."], function () { battle([69], [9], 0) })
        else if (s == 29) say(["0:THAT CRATE JUST BLINKED."], function () { battle([69], [16], 0) })
        else if (s == 18) {
            flags |= F_CALDER1; bag[7] += 2
            say(["6:WELL MET. SIR CALDER, OF THE EMBER ORDER. WHAT IS LEFT OF IT.",
                "6:THE RIME WYRM TOOK MY BROTHERS. TAKE THESE STONES.",
                "6:IF I FORGET YOUR NAME... DO WHAT MUST BE DONE."], null)
        } else if (s == 19) {
            if (!has(F_WYRM)) { say(["6:THE WYRM SLEEPS BEYOND. MY LEGS WON'T TAKE ME FURTHER.", "6:GO, WARDEN. I'LL... FOLLOW."], null); return }
            flags |= F_CALDER2 | F_CALDER1
            say(["6:IT'S DEAD? YOU DID WHAT TEN KNIGHTS COULD NOT.", "6:I'LL GO HOME NOW. IT'S WARM THERE, THEY SAY."], null)
        } else if (s == 20) say(["0:SIR CALDER. HIS EYES ARE VIOLET NOW.", "6:...WHO ARE YOU? GET AWAY FROM MY... MY..."], function () { fight([72], [22], 3) })
        else if (s == 22) {
            const l: string[] = []
            if (has(F_SAINT) && !has(F_DRAIN)) { flags |= F_DRAIN; spl |= 32; l.push("8:SHE IS QUIET AT LAST. TAKE HER LAST PRAYER: DRAIN.") }
            if (nEmbers() == 4 && !has(F_SUN)) { flags |= F_SUN; spl |= 128; l.push("8:FOUR EMBERS. TAKE SUNBURST, THE FIRST WARDENS' LIGHT.") }
            if (l.length == 0) l.push(has(F_SAINT) ? "8:I MOURN FOR HER STILL. SOMEONE SHOULD." : "8:SHE WAS KIND ONCE. NOW SHE DROWNS THE FAITHFUL.")
            say(l, null)
        } else if (s == 23) say(["2:WREN... THE DARK KEPT ITS PROMISE. IT MADE ME STRONG. IT MADE ME... HUNGRY."], function () { fight([55, 68], [19, 20], 1) })
        else if (s == 24) {
            say(["2:I CAME, LIKE I SAID. HE'S PAST THE NORTH DOOR. EAT. YOU LOOK LIKE A GHOST."], function () { if (bag[8] < 1) bag[8] = 1 })
        }
    }

    // ================= menus: one list screen for shops, shrines, the hearth, gear =================
    let muTitle = ""
    let muHead = ""
    let muRows: string[] = []
    let muRight: string[] = []
    let muInfo: string[] = []
    let muIcon: number[] = []
    let muCol: number[] = []
    let muSel = 0
    let muTop = 0
    let muPick: (k: number) => void = null
    let muBack: () => void = null
    function menu(title: string, head: string, rows: string[], right: string[], info: string[], icons: number[], cols: number[],
        pick: (k: number) => void, back: () => void) {
        if (title != muTitle) { muSel = 0; muTop = 0 }
        muTitle = title; muHead = head; muRows = rows; muRight = right; muInfo = info; muIcon = icons; muCol = cols
        muPick = pick; muBack = back
        if (muSel >= rows.length) muSel = Math.max(0, rows.length - 1)
        mode = 4
    }
    function closeMenu() { mode = 0; muTitle = "" }

    function fieldMenu() {
        menu("WREN'S PACK", embers + "E", ["BEASTS", "WREN", "EQUIPMENT", "BAG", "BESTIARY"],
            ["" + pSp.length, "LV " + wLevel(), "", "", countDex() + "/" + N_TAME],
            ["YOUR PARTY. A SWAPS THE LEAD.", "WREN'S STRENGTH, LEVEL AND EMBERS.", "WEAPON AND TWO CHARMS.",
                "USE AN ITEM HERE.", "BEASTS YOU HAVE BOUND."], [5, 16, 9, 0, 21], [1, 1, 1, 1, 12],
            function (k: number) {
                if (k == 0) { mode = 2; partySel = 0 }
                else if (k == 1) wrenSheet()
                else if (k == 2) equipMenu()
                else if (k == 3) bagMenu()
            }, closeMenu)
    }
    function wrenSheet() {
        menu("WREN, WARDEN", "LV " + wLevel(), ["VIGOR", "WILL", "MIGHT", "SKILL", "ARCANA", "WEAPON", "LORD EMBERS", "EMBERS"],
            ["" + st[0], "" + st[1], "" + st[2], "" + st[3], "" + st[4], wpnName(wpn), nEmbers() + "/4", "" + embers],
            ["HP " + wHp + "/" + wMax(), "MP " + wMp + "/" + mMax(), "BLADE " + Math.round(wpnPow()), "FOCUS UP TO " + fMax(),
                "SPELLS GROW WITH ARCANA", WP_INFO[wpn], "THE HOLLOW NEEDS FOUR", "SPEND THEM AT A SHRINE"],
            [16, 11, 9, 12, 11, 9, 15, 19], [1, 1, 1, 1, 1, 5, 5, 5], function (k: number) { }, fieldMenu)
    }
    function equipMenu() {
        menu("EQUIPMENT", "", ["WEAPON", "CHARM", "CHARM"],
            [wpnName(wpn), eq1 == 255 ? "-" : CH_NAME[eq1], eq2 == 255 ? "-" : CH_NAME[eq2]],
            [WP_INFO[wpn], eq1 == 255 ? "NOTHING WORN" : CH_INFO[eq1], eq2 == 255 ? "NOTHING WORN" : CH_INFO[eq2]],
            [9, eq1 == 255 ? 10 : CH_ICON[eq1], eq2 == 255 ? 10 : CH_ICON[eq2]], [1, 1, 1],
            function (k: number) { if (k == 0) weaponList(); else charmList(k) }, fieldMenu)
    }
    function weaponList() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let w = 0; w < 12; w++) if (wOwn >> w & 1) {
            ids.push(w); rows.push(WP_NAME[w]); right.push((wUp[w] ? "+" + wUp[w] + " " : "") + "P" + WP[w * 2])
            info.push(WP_INFO[w]); ic.push(9); cols.push(w == wpn ? 5 : 1)
        }
        menu("WEAPONS", "", rows, right, info, ic, cols, function (k: number) { wpn = ids[k]; OS.blip(900, 30); equipMenu() }, equipMenu)
    }
    function charmList(slot: number) {
        const ids: number[] = [255], rows = ["NONE"], right = [""], info = ["TAKE IT OFF"], ic = [10], cols = [1]
        for (let c = 0; c < 10; c++) if (cOwn >> c & 1) {
            ids.push(c); rows.push(CH_NAME[c]); right.push(wear(c) ? "WORN" : ""); info.push(CH_INFO[c]); ic.push(CH_ICON[c]); cols.push(wear(c) ? 5 : 1)
        }
        menu("CHARMS", "", rows, right, info, ic, cols, function (k: number) {
            const c = ids[k]
            const hpWas = wMax()
            if (slot == 1) { if (c != 255 && eq2 == c) eq2 = eq1; eq1 = c } else { if (c != 255 && eq1 == c) eq1 = eq2; eq2 = c }
            wHp = Math.max(1, Math.min(wMax(), wHp + wMax() - hpWas))
            OS.blip(900, 30); equipMenu()
        }, equipMenu)
    }
    function bagMenu() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < 9; i++) if (bag[i] > 0) { ids.push(i); rows.push(IT_NAME[i]); right.push("X" + bag[i]); info.push(IT_INFO[i]); ic.push(i); cols.push(1) }
        for (let k = 0; k < 2; k++) if (keys >> k & 1) { ids.push(100 + k); rows.push(KEY_NAME[k]); right.push("KEY"); info.push("IT OPENS A GATE SOMEWHERE"); ic.push(KEY_ICON[k]); cols.push(5) }
        if (rows.length == 0) { rows.push("EMPTY"); right.push(""); info.push(""); ic.push(3); cols.push(13); ids.push(-1) }
        menu("BAG", embers + "E", rows, right, info, ic, cols, function (k: number) { useField(ids[k]) }, fieldMenu)
    }
    function useField(i: number) {
        if (i < 0 || i >= 100) return
        let ok = true
        if (i == 0) { wHp = Math.min(wMax(), wHp + 30); if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + 30) }
        else if (i == 1) wMp = Math.min(mMax(), wMp + 12)
        else if (i == 2) {
            let f = -1
            for (let k = 0; k < pSp.length; k++) if (pHp[k] <= 0) { f = k; break }
            if (f < 0) ok = false; else pHp[f] = maxHp(pSp[f], pLv[f]) >> 1
        } else if (i == 6) { bag[6]--; closeMenu(); toShrine(homeMap); say(["0:THE BONE CRUMBLES. I'M BACK AT THE SHRINE."], null); return }
        else if (i == 8) healAll()
        else ok = false
        if (!ok) { OS.blip(150, 60); return }
        bag[i]--; OS.blip(1100, 40); bagMenu()
    }

    function shop(n: number, name: string, who: number) {
        const b = SHOPS[n]
        const rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < b.length; i += 3) {
            const k = b[i], id = b[i + 1], p = price(b[i + 2] * 5)
            const owned = k == 1 ? (wOwn >> id & 1) : (k == 2 ? (cOwn >> id & 1) : (k == 3 ? (spl >> id & 1) : (k == 6 ? (keys >> id & 1) : 0)))
            rows.push(k == 0 ? IT_NAME[id] : (k == 1 ? WP_NAME[id] : (k == 2 ? CH_NAME[id] : (k == 3 ? "SPELL: " + SPL_NAME[id] : KEY_NAME[id]))))
            right.push(owned ? "OWNED" : p + "E")
            info.push((k == 0 ? IT_INFO[id] + " (X" + bag[id] + ")" : (k == 1 ? WP_INFO[id] : (k == 2 ? CH_INFO[id] : (k == 3 ? SPL_INFO[id] : "OPENS A LOCKED GATE")))))
            ic.push(k == 0 ? id : (k == 1 ? 9 : (k == 2 ? CH_ICON[id] : (k == 3 ? 11 : KEY_ICON[id]))))
            cols.push(owned ? 13 : (embers >= p ? 1 : 2))
        }
        menu(name, embers + "E", rows, right, info, ic, cols, function (j: number) {
            const k = b[j * 3], id = b[j * 3 + 1], p = price(b[j * 3 + 2] * 5)
            const owned = k == 1 ? (wOwn >> id & 1) : (k == 2 ? (cOwn >> id & 1) : (k == 3 ? (spl >> id & 1) : (k == 6 ? (keys >> id & 1) : 0)))
            if (owned || embers < p || (k == 0 && bag[id] >= 99)) { OS.blip(150, 60); return }
            embers -= p
            if (k == 0) bag[id]++
            else if (k == 1) wOwn |= 1 << id
            else if (k == 2) cOwn |= 1 << id
            else if (k == 3) spl |= 1 << id
            else keys |= 1 << id
            OS.blip(1300, 40)
            shop(n, name, who)
        }, closeMenu)
    }
    function smith() {
        const u = wUp[wpn]
        menu("GRISK'S FORGE", "STONES " + bag[7], ["TEMPER " + WP_NAME[wpn], "BUY", "LEAVE"],
            [u >= 5 ? "+5 MAX" : "+" + u + ">+" + (u + 1), "", ""],
            [u >= 5 ? "IT CAN'T TAKE MORE" : "NEEDS " + (u + 1) + " EMBERSTONE, " + (40 * (u + 1)) + "E", "BLADES AND STONES", ""],
            [9, 22, 3], [u < 5 && bag[7] > u && embers >= 40 * (u + 1) ? 1 : 13, 1, 1],
            function (k: number) {
                if (k == 0) {
                    if (u >= 5 || bag[7] <= u || embers < 40 * (u + 1)) { OS.blip(150, 60); return }
                    bag[7] -= u + 1; embers -= 40 * (u + 1); wUp[wpn] = u + 1
                    music.baDing.play(); pop(9, WP_NAME[wpn] + " IS NOW +" + (u + 1)); smith()
                } else if (k == 1) shop(2, "GRISK'S RACK", 4)
                else closeMenu()
            }, closeMenu)
    }
    function hearth() {
        const rows = ["LEAVE ONE HERE"], right = [""], info = ["A BEAST FROM THE PARTY RESTS BY THE FIRE"], ic = [21], cols = [pSp.length > 1 ? 1 : 13]
        for (let i = 0; i < bSp.length; i++) { rows.push(SP_NAME[bSp[i]]); right.push("L" + bLv[i]); info.push("TAKE " + SP_NAME[bSp[i]] + " ALONG"); ic.push(5); cols.push(1) }
        menu("THE HEARTH", bSp.length + " RESTING", rows, right, info, ic, cols, function (k: number) {
            if (k == 0) { if (pSp.length > 1) partyPick("LEAVE WHICH?", -1); else OS.blip(150, 60); return }
            if (pSp.length < 6) { takeOut(k - 1); hearth() }
            else partyPick("SWAP WITH WHICH?", k - 1)
        }, closeMenu)
    }
    function takeOut(b: number) {
        pSp.push(bSp[b]); pLv.push(bLv[b]); pXp.push(bXp[b]); pHp.push(maxHp(bSp[b], bLv[b]))
        bSp.removeAt(b); bLv.removeAt(b); bXp.removeAt(b)
    }
    function partyPick(title: string, b: number) {
        const rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < pSp.length; i++) { rows.push(SP_NAME[pSp[i]]); right.push("L" + pLv[i]); info.push(EL_NAME[SP[pSp[i] * 8]]); ic.push(5); cols.push(1) }
        menu(title, "", rows, right, info, ic, cols, function (k: number) {
            bSp.push(pSp[k]); bLv.push(pLv[k]); bXp.push(pXp[k])
            pSp.removeAt(k); pLv.removeAt(k); pHp.removeAt(k); pXp.removeAt(k)
            if (b >= 0) takeOut(b)
            OS.blip(900, 30); muTitle = ""; hearth()
        }, hearth)
    }

    // ================= shrines =================
    function shrineMenu() {
        lit |= 1 << map
        menu(MNAME[map], embers + "E", ["REST", "GROW STRONGER", "LEARN SKILLS", "TRAVEL", "LEAVE"],
            ["", "LV " + wLevel(), "", "", ""],
            ["MEND EVERYONE. SAVE. WAKE HERE.", "SPEND EMBERS: " + lvCost() + " FOR ONE LEVEL", "SKILL UNLOCKS NEW ONES",
                "TO ANY SHRINE YOU HAVE LIT", ""],
            [8, 19, 12, 17, 3], [1, embers >= lvCost() ? 1 : 13, 1, 1, 1],
            function (k: number) {
                if (k == 0) {
                    healAll(); homeMap = map; closeMenu(); music.baDing.play()
                    say(["0:THE SHRINE MENDS US. I'LL WAKE HERE IF I FALL."], function () { OS.save(true) })
                } else if (k == 1) levelMenu()
                else if (k == 2) learnMenu()
                else if (k == 3) travelMenu()
                else closeMenu()
            }, closeMenu)
    }
    const ST_NAME = ["VIGOR", "WILL", "MIGHT", "SKILL", "ARCANA"]
    const ST_INFO = ["+10 HEALTH", "+4 MP", "HARDER BLADE STRIKES", "SKILLS, FOCUS AT 6 AND 12", "STRONGER SPELLS"]
    function levelMenu() {
        const c = lvCost()
        const right: string[] = []
        for (let i = 0; i < 5; i++) right.push("" + st[i])
        const cc = embers >= c ? 1 : 13
        menu("GROW STRONGER", "COST " + c, ST_NAME, right, ST_INFO, [16, 1, 9, 12, 11], [cc, cc, cc, cc, cc],
            function (k: number) {
                if (embers < c || st[k] >= 40) { OS.blip(150, 60); return }
                embers -= c
                const hm = wMax(), mm = mMax()
                st[k]++
                wHp += wMax() - hm; wMp += mMax() - mm
                music.powerUp.play()
                levelMenu()
            }, shrineMenu)
    }
    function learnMenu() {
        const right: string[] = [], info: string[] = [], cols: number[] = []
        for (let k = 0; k < 4; k++) {
            const known = skl >> k & 1, open = st[3] >= SK[k * 2 + 1]
            right.push(known ? "KNOWN" : (open ? "LEARN" : "SKILL " + SK[k * 2 + 1]))
            info.push(SK_INFO[k] + ". COSTS " + SK[k * 2] + " FOCUS")
            cols.push(known ? 13 : (open ? 1 : 2))
        }
        menu("LEARN SKILLS", "SKILL " + st[3], SK_NAME, right, info, [12, 12, 12, 12], cols, function (k: number) {
            if ((skl >> k & 1) || st[3] < SK[k * 2 + 1]) { OS.blip(150, 60); return }
            skl |= 1 << k; music.powerUp.play(); pop(12, "LEARNED " + SK_NAME[k]); learnMenu()
        }, shrineMenu)
    }
    function travelMenu() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let m = 0; m < 16; m++) if (lit >> m & 1) { ids.push(m); rows.push(MNAME[m]); right.push(m == map ? "HERE" : ""); info.push("A LIT SHRINE"); ic.push(17); cols.push(m == map ? 13 : 1) }
        menu("TRAVEL", "", rows, right, info, ic, cols, function (k: number) {
            if (ids[k] == map) return
            closeMenu(); toShrine(ids[k]); music.magicWand.play()
        }, shrineMenu)
    }
    // arrive by an area's shrine (on a free tile next to it)
    function toShrine(m: number) {
        const sx = SHR[m * 2], sy = SHR[m * 2 + 1]
        enterMap(m, sx, sy + 1)
        const tries = [0, 1, 1, 0, -1, 0, 0, -1]
        for (let i = 0; i < 8; i += 2) if (walkable(sx + tries[i], sy + tries[i + 1])) { px = fx = sx + tries[i]; py = fy = sy + tries[i + 1]; return }
    }

    // ================= overworld =================
    function enterMap(m: number, x: number, y: number) {
        MW = MSIZE[m * 2]; MH = MSIZE[m * 2 + 1]
        cur = Buffer.create(MW * MH)
        const r = MAPS[m]
        let o = 0
        for (let i = 0; i < r.length; i += 2) { cur.fill(r[i + 1], o, r[i]); o += r[i] }
        if (GKEY[m] != 255 && (keys >> GKEY[m] & 1)) openGates()
        map = m; px = x; py = y; fx = x; fy = y; mvT = 1; banner = 2.2; steps = 0
        SPRC = []
        OS.palette(APAL[m])
        routeM = -1
    }
    // a key opens every gate in the area: each becomes the floor beside it
    function openGates() {
        for (let i = 0; i < cur.length; i++) if (cur[i] == T_GATE) {
            const x = i % MW, y = Math.idiv(i, MW)
            cur[i] = 12
            for (let d = 0; d < 4; d++) { const t = tile(x + ox(d), y + oy(d)); if (!TSOLID[t]) { cur[i] = t; break } }
        }
    }
    function walkable(x: number, y: number): boolean {
        if (TSOLID[tile(x, y)]) return false
        return npcAt(x, y) < 0
    }
    function locked(to: number): string {
        const r = ALOCK[to]
        if (r == 1 && !has(F_VESPER)) return "0:BARRED. I SHOULD GO TO THE CHAPEL FIRST."
        if (r == 2 && nEmbers() < 4) return "0:THE GATE HAS FOUR EMPTY SOCKETS. " + nEmbers() + " EMBERS BURN IN MY LANTERN."
        return null
    }
    function arrive() {
        for (let i = 0; i < WARP.length; i += 6)
            if (WARP[i] == map && WARP[i + 1] == px && WARP[i + 2] == py) {
                const no = locked(WARP[i + 3])
                if (no) { px = fx = px - ox(face); py = fy = py - oy(face); say([no], null); return }
                enterMap(WARP[i + 3], WARP[i + 4], WARP[i + 5]); return
            }
        steps++
        if (TWILD[tile(px, py)] && steps > 3 && Math.random() < 0.12) {
            steps = 0
            const w = map * 7
            battle([WILDS[w + randint(0, 5)]], [WILDS[w + 6] + randint(0, 3)], 0)
        }
    }
    function ox(d: number): number { return d == 2 ? -1 : (d == 3 ? 1 : 0) }
    function oy(d: number): number { return d == 0 ? 1 : (d == 1 ? -1 : 0) }
    function chestAt(x: number, y: number): number {
        for (let i = 0; i < N_CHEST; i++) if (CHEST[i * 6] == map && CHEST[i * 6 + 1] == x && CHEST[i * 6 + 2] == y) return i
        return -1
    }
    function opened(c: number): boolean { return c < 30 ? (chA >> c & 1) != 0 : (chB >> (c - 30) & 1) != 0 }
    // what Wren can use from where she stands: the side she faces first, then any side.
    // returns side + 4 * kind (0 someone, 1 shrine, 2 chest, 3 a stone to read, 4 a locked gate), or -1
    let rN = 0
    function reach(): number {
        for (let k = -1; k < 4; k++) {
            const d = k < 0 ? face : k
            const x = px + ox(d), y = py + oy(d)
            const n = npcAt(x, y)
            if (n >= 0) { rN = n; return d }
            const t = tile(x, y)
            if (t == T_SHRINE) return d + 4
            if (t == T_CHEST) { const c = chestAt(x, y); if (c >= 0 && !opened(c)) { rN = c; return d + 8 } }
            if (t == T_STATUE) return d + 12
            if (t == T_GATE) return d + 16
        }
        return -1
    }
    function interact() {
        const r = reach()
        if (r < 0) return
        face = r & 3
        const kind = r >> 2
        if (kind == 0) script(NPC[rN * 5 + 4])
        else if (kind == 1) shrineMenu()
        else if (kind == 2) openChest(rN)
        else if (kind == 3) say(["0:" + LORE[map]], null)
        else say(["0:LOCKED. " + (GKEY[map] != 255 ? "IT WANTS THE " + KEY_NAME[GKEY[map]] + "." : "IT WON'T MOVE.")], null)
    }
    function openChest(c: number) {
        lastSc = -1
        if (c < 30) chA |= 1 << c; else chB |= 1 << (c - 30)
        const o = c * 6, k = CHEST[o + 3], id = CHEST[o + 4], n = CHEST[o + 5]
        if (k == 0) { bag[id] += n; pop(id, IT_NAME[id] + (n > 1 ? " X" + n : "")) }
        else if (k == 1) { wOwn |= 1 << id; pop(9, WP_NAME[id]) }
        else if (k == 2) { cOwn |= 1 << id; pop(CH_ICON[id], CH_NAME[id]) }
        else if (k == 3) { spl |= 1 << id; pop(11, "SPELL: " + SPL_NAME[id]) }
        else if (k == 4) { embers += n * 10; pop(25, n * 10 + " EMBERS") }
        else if (k == 6) { keys |= 1 << id; pop(KEY_ICON[id], KEY_NAME[id]) }
        else say(["0:THE CHEST OPENS... AND KEEPS OPENING. IT HAS TEETH!"], function () { battle([69], [WILDS[map * 7 + 6] + 3], 0) })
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
        // (never stuck: if a beast ever appears over Wren, she can still step away)
        if ((dx || dy) && (walkable(px + dx, py + dy) || (npcAt(px, py) >= 0 && !TSOLID[tile(px + dx, py + dy)]))) { fx = px; fy = py; px += dx; py += dy; mvT = 0 }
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
    let ctx = 0                     // 0 wild, 1 Vesper, 2 the King, 3 a boss
    let result = 0                  // 1 won, 2 lost, 3 fled
    let phase = 0                   // 0 messages, 1 Wren's menu, 2 the beast's moves, 3 swap, 4 skill/magic/item list
    let forced = false
    let sel = 0
    let top = 0
    let cat = 0                     // list in phase 4: 1 skill, 2 magic, 3 item
    let codes: number[] = []        // what the list in phase 4 holds
    let wCode = 0                   // Wren's action: cat * 16 + entry (0 = fight)
    let eSh = 0                     // shadow layers: halve your hits
    let eCharge = false
    let eAct = 0                    // the foe's plan: 0-2 a move, 3 gather darkness, 4 burst
    let eOnW = false
    let eSt = 0                     // 0 none, 1 burning, 2 bound
    let eStT = 0
    let pSt = 0
    let pStT = 0
    let guard = false
    let ward = 0
    let rally = 0
    let focus = 0
    let rounds = 0
    let pDown = false
    let eGone = false
    let ePure = false
    let ashOn = false
    let eImg: Image = null
    let eGlow: Image = null
    let pImg: Image = null
    let bg: Image = null
    let qT: string[] = []
    let qN: number[] = []
    let typeN = 0
    let curMsg = ""
    let dE = 0
    let dP = 0
    let dW = 0
    let dEH = 0
    let dPH = 0
    let lunA = -1
    let lunT = 0
    let fxK = -1
    let fxT = 0
    let fxX = 0                     // where an effect lands: -1 foe, -2 beast, -3 Wren, -4 the party
    let EX = 122
    let BX = 76
    let shakeE = 0
    let shakeP = 0
    let shakeW = 0
    let pose = 0
    let poseT = 0
    let evoT = 0
    let shown = 0
    let animK = -1                  // a sprite animation: 0 slash, 1 spark, 2 embers, 3 dust
    let animF = 0
    let animX = 0
    let animY = 0

    function push(s: string, a: number, el: number) {
        // the message box holds three rows: a longer message continues as a second message
        const r = wrap(s, 25)
        if (r.length > 3) { push(r.slice(0, 3).join(" "), a, el); push(r.slice(3).join(" "), 0, 0); return }
        qT.push(s); qN.push(eHp); qN.push(pHp.length ? pHp[0] : 0); qN.push(wHp); qN.push(a); qN.push(el)
    }
    function say1(s: string) { push(s, 0, 0) }
    function eName(): string { return (ctx == 1 ? "FOE " : (ePure ? "" : "HOLLOWED ")) + SP_NAME[eSp] }
    function lead(): string { return SP_NAME[pSp[0]] }

    function setEnemy() {
        eSp = eTeam[eI]; eLv = eLvs[eI]
        eMax = boss(eSp) ? Math.idiv(maxHp(eSp, eLv) * 3, 2) : maxHp(eSp, eLv); eHp = eMax; dEH = eMax
        eAtkM = wear(8) ? 1.1 : 1; eDefM = 1; eGone = false; ePure = false; eCharge = false; eSt = 0
        eSh = boss(eSp) ? (ctx == 2 && has(F_SPARED) ? 1 : 2) : 1
        eImg = spr(eSp).clone()
        eImg.flipX()
        eImg.replace(5, 2)                                // hollowed: the eyes burn red
        eGlow = eImg.clone()
        for (let c = 1; c < 16; c++) eGlow.replace(c, 10)
    }
    function setLead() { shown = pSp[0]; pImg = spr(shown); pAtkM = 1; pDefM = 1; dPH = pHp[0]; rally = 0; pSt = 0; pDown = pHp[0] <= 0 }

    function battle(sps: number[], lvs: number[], c: number) {
        eTeam = sps; eLvs = lvs; eI = 0; ctx = c; result = 0; rounds = 0; guard = false; ward = 0; ashOn = false
        focus = wear(6) ? 1 : 0
        for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) { swapTo(i); break }
        setEnemy(); setLead(); planFoe()
        buildBg()
        say1(c == 1 ? "VESPER SENDS " + SP_NAME[eSp] + "!" : eName() + " APPEARS!")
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
        const d = Math.max(1, Math.floor(base / (eSh > 0 && !pierce ? 2 : 1) * (0.85 + Math.random() * 0.3) / eDefM))
        eHp = Math.max(0, eHp - d)
        return d
    }
    function spellPow(b: number, k: number): number { return (b + st[4] * k) * (wear(7) ? 1.25 : 1) }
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
            const def = onW ? 4 + wLevel() : stat(mine ? eSp : pSp[0], 2, mine ? eLv : pLv[0]) * (mine ? eDefM : pDefM)
            const crit = Math.random() < 0.06
            const boost = mine ? pAtkM * (has(F_SIGIL) ? 1.2 : 1) * (wear(5) ? 1.2 : 1) * (rally > 0 ? 1.5 : 1) / (eSh > 0 ? 2 : 1)
                : 0.85 * eAtkM * (guard ? 0.5 : 1) * (ward > 0 ? 0.6 : 1) * (onW && wear(4) ? 0.75 : 1)
            const d = Math.max(1, Math.floor(pw * stat(asp, 1, alv) * boost / def * (alv + 10) / 120 * e * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15)))
            if (mine) eHp = Math.max(0, eHp - d)
            else if (onW) wHp = Math.max(0, wHp - d)
            else pHp[0] = Math.max(0, pHp[0] - d)
            if (crit) m += " A CRITICAL HIT!"
            if (e != 1) m += e > 1 ? " DEVASTATING!" : " IT BARELY HURTS."
            else if (mine && eSh > 0) m += " SHADOW DULLS IT."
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
        eAct = eCharge ? 4 : (eSh > 0 && Math.random() < (boss(eSp) ? 0.2 : 0.14) ? 3 : randint(0, nMoves(eLv) - 1))
        eOnW = Math.random() < 0.45
    }
    function enemyTurn() {
        rounds++
        if (eSt == 2 && Math.random() < 0.4) { push(SP_NAME[eSp] + " IS BOUND TIGHT.", 0, 0) }
        else if (eAct == 4 && eCharge) {
            eCharge = false
            const d = Math.max(2, Math.floor((8 + eLv * 2) * eAtkM * (boss(eSp) ? 1.2 : 1) * (guard ? 0.3 : 1) * (ward > 0 ? 0.6 : 1)))
            wHp = Math.max(0, wHp - d)
            if (pHp[0] > 0) pHp[0] = Math.max(0, pHp[0] - d)
            push("THE DARK BURSTS OUT OF " + SP_NAME[eSp] + "! " + (guard ? "THE GUARD HOLDS." : "IT HITS EVERYONE FOR " + d + "!"), 15, 3)
        } else if (eAct == 3) {
            eCharge = true
            push(SP_NAME[eSp] + " GATHERS DARK... GUARD OR SEAL!", 8, 3)
        } else attack(false, SP[eSp * 8 + 5 + Math.min(eAct, nMoves(eLv) - 1)], pHp[0] <= 0 || eOnW)
        if (eSt == 1 && eHp > 0) { const b = Math.max(1, Math.idiv(eMax, 12)); eHp = Math.max(0, eHp - b); push(SP_NAME[eSp] + " BURNS FOR " + b + ".", 18, 0) }
        if (pSt == 1 && pHp[0] > 0) { const b = Math.max(1, Math.idiv(maxHp(pSp[0], pLv[0]), 12)); pHp[0] = Math.max(0, pHp[0] - b); push(lead() + " BURNS FOR " + b + ".", 19, 0) }
        if (eSt && --eStT <= 0) eSt = 0
        if (pSt && --pStT <= 0) pSt = 0
        if (boss(eSp) && eSh == 0 && rounds % 5 == 0) { eSh = 1; push("THE SHADOW RETURNS TO " + SP_NAME[eSp] + ".", 13, 3) }
        if (wear(2)) wMp = Math.min(mMax(), wMp + 2)
        guard = false
        if (ward > 0) ward--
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
                say1(lead() + " IS NOW LV " + pLv[0] + "!")
                if (pLv[0] == 7) say1(lead() + " LEARNS " + MV_NAME[SP[pSp[0] * 8 + 7]] + "!")
            }
        }
    }
    function checkFaint(): boolean {
        if (eHp <= 0) {
            const gain = eLv * (ctx ? 14 : 10)
            const g = Math.floor((ctx == 0 ? 6 + eLv * 3 : (boss(eSp) ? 150 + eLv * 10 : 60)) * (wear(3) ? 1.3 : 1))
            embers += g
            push(SP_NAME[eSp] + " FALLS. +" + gain + " XP +" + g + " EMBERS", 4, 0)
            for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) grow(i, i == 0 ? gain : Math.idiv(gain, 3))
            if (pHp[0] > 0 && EVO[pSp[0] * 2] != 255 && pLv[0] >= EVO[pSp[0] * 2 + 1]) {
                push(lead() + " IS EVOLVING!", 16, 0)
                push(evolve(0), 17, 0)
            }
            for (let i = 1; i < pSp.length; i++) { const e = evolve(i); if (e) say1(e) }
            if (eI + 1 < eTeam.length) {
                eI++
                push(ctx == 2 ? "THE KING'S SHADOW TEARS FREE. IT STANDS ON ITS OWN." : "VESPER SENDS " + SP_NAME[eTeam[eI]] + "!", 7, 0)
            } else {
                result = 1
                // a wild beast's soul may linger for the lantern
                if (ctx == 0 && !boss(eSp) && bSp.length < 24) {
                    const ch = 0.3 + (wear(0) ? 0.15 : 0) + (ashOn ? 0.4 : 0) + (has(F_CHARM) ? 0.1 : 0) - (eLv > pLv[0] + 5 ? 0.1 : 0)
                    if (Math.random() < ch) { bindSp = eSp; bindLv = eLv; say1("ITS SOUL LINGERS IN THE LANTERN LIGHT...") }
                }
            }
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

    const W_MENU = ["FIGHT", "SKILL", "MAGIC", "ITEM", "SWAP", "RUN"]
    const B_ITEMS = [0, 1, 2, 3, 4, 5, 8]
    function fainted(): number { for (let i = 0; i < pSp.length; i++) if (pHp[i] <= 0) return i; return -1 }
    function buildList() {
        codes = []
        if (cat == 1) { for (let k = 0; k < 4; k++) if (skl >> k & 1) codes.push(16 + k) }
        else if (cat == 2) { for (let k = 0; k < 8; k++) if (spl >> k & 1) codes.push(32 + k) }
        else for (const k of B_ITEMS) codes.push(48 + k)
    }
    // why an action can't be done (null if it can)
    function canDo(code: number): string {
        const c = code >> 4, k = code & 15
        if (c == 1) {
            if (focus < SK[k * 2]) return "NOT ENOUGH FOCUS. FIGHT TO BUILD IT."
            if (k == 2 && pHp[0] <= 0) return "NO BEAST TO RALLY."
        } else if (c == 2) {
            if (wMp < SPL_MP[k]) return "NOT ENOUGH MP. DRINK AN ETHER."
            if (k == 2 && !eCharge) return "NOTHING TO SEAL YET."
        } else if (c == 3) {
            if (bag[k] <= 0) return "NONE LEFT."
            if (k == 2 && fainted() < 0) return "NO BEAST HAS FALLEN."
            if (k == 3 && ctx) return "THERE IS NO RUNNING FROM THIS."
            if (k == 5 && (ctx || ashOn)) return ctx ? "IT WILL NOT BE BOUND." : "THE GEM ALREADY GLOWS."
        }
        return null
    }
    function wrenAct(code: number) {
        const c = code >> 4, k = code & 15
        const lv = wLevel()
        if (c == 0) {
            focus = Math.min(fMax(), focus + 1)
            const ef = WP[wpn * 2 + 1]
            const crit = Math.random() < (ef == 6 ? 0.2 : 0.05)
            const d = hitFoe(wpnPow() * (crit ? 1.6 : 1), ef == 4)
            let m = "WREN STRIKES FOR " + d + "!" + (crit ? " A CRITICAL HIT!" : "") + (eSh > 0 && ef != 4 ? " SHADOW DULLS IT." : "")
            if (ef == 1 && eSt == 0 && Math.random() < 0.25) { eSt = 1; eStT = 3; m += " IT CATCHES FIRE!" }
            else if (ef == 2 && eSt == 0 && Math.random() < 0.2) { eSt = 2; eStT = 2; m += " IT IS BOUND!" }
            else if (ef == 3 && Math.random() < 0.3) { eAtkM = Math.max(0.5, eAtkM * 0.85); m += " IT WEAKENS." }
            else if (ef == 5) { const h = Math.max(1, d >> 2); wHp = Math.min(wMax(), wHp + h); m += " +" + h + " HP." }
            else if (ef == 7 && eSh > 0 && Math.random() < 0.3) { eSh--; m += " A SHADOW SHATTERS!" }
            push(m, 11, 4)
        } else if (c == 1) {
            focus -= SK[k * 2]
            if (k == 0) { guard = true; push("WREN STANDS GUARD.", 20, 4) }
            else if (k == 1) push("CLEAVE CUTS THE SHADOW FOR " + hitFoe(wpnPow() * 1.6 + st[3] * 2, true) + "!", 11, 4)
            else if (k == 2) { rally = 3; push("WREN RALLIES " + lead() + ". IT GROWS FIERCE!", 14, 4) }
            else { const d = hitFoe(wpnPow() * 2.4 + st[3] * 3, true); eSh = Math.max(0, eSh - 1); push("WHIRL! A STORM OF BLOWS FOR " + d + "!", 11, 4) }
        } else if (c == 2) {
            wMp -= SPL_MP[k]
            if (k == 0) {
                const d = hitFoe(spellPow(4, 2), true)
                eSh = Math.max(0, eSh - 1)
                push("LIGHT SEARS " + SP_NAME[eSp] + " FOR " + d + "!" + (eSh ? " THE SHADOW THINS." : " ITS SHADOW SHATTERS!"), 12, 5)
            } else if (k == 1) {
                const h = Math.floor(spellPow(10, 4))
                wHp = Math.min(wMax(), wHp + h)
                if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + h)
                push("MEND CLOSES THE WOUNDS. +" + h + " HP.", 14, 5)
            } else if (k == 2) {
                eCharge = false; eAtkM = Math.max(0.5, eAtkM * 0.8); eAct = 0
                push("SEAL SNUFFS THE DARK OUT.", 12, 5)
            } else if (k == 3) {
                const d = hitFoe(spellPow(8, 4) * eff(0, eSp), false)
                let m = "FLAME ENGULFS IT FOR " + d + "!"
                if (eSt == 0 && Math.random() < 0.4) { eSt = 1; eStT = 3; m += " IT BURNS!" }
                push(m, 1, 0)
            } else if (k == 4) {
                const d = hitFoe(spellPow(8, 4) * eff(1, eSp), false)
                eAtkM = Math.max(0.5, eAtkM * 0.8)
                push("FROST BITES FOR " + d + ". IT SLOWS.", 1, 1)
            } else if (k == 5) {
                const d = hitFoe(spellPow(6, 3), false)
                wHp = Math.min(wMax(), wHp + d)
                push("DRAIN TAKES " + d + " LIFE BACK FOR WREN.", 12, 3)
            } else if (k == 6) { ward = 3; push("WARD: A PALE DOME COVERS THE PARTY.", 20, 5) }
            else {
                const d = hitFoe(spellPow(16, 6), true)
                eSh = 0; eCharge = false
                push("SUNBURST! THE OLD LIGHT BURNS " + d + " AND EVERY SHADOW AWAY!", 12, 5)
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
            } else if (k == 2) {
                const f = fainted()
                pHp[f] = maxHp(pSp[f], pLv[f]) >> 1
                if (f == 0) { pDown = false; forced = false }
                push(SP_NAME[pSp[f]] + " WAKES!", f == 0 ? 9 : 14, 0)
            } else if (k == 3) { push("SMOKE BILLOWS. YOU SLIP AWAY.", 0, 0); result = 3 }
            else if (k == 4) {
                const d = hitFoe(25 + lv, true)
                if (eSt == 0) { eSt = 1; eStT = 3 }
                push("THE FIREBOMB BURSTS FOR " + d + "! IT BURNS.", 18, 0)
            } else if (k == 5) { ashOn = true; push("THE SOUL GEM GLOWS. IF IT FALLS, ITS SOUL WILL STAY.", 12, 5) }
            else { healAll(); push("HEARTH BREAD. EVERYONE IS WHOLE AGAIN.", 14, 0) }
        }
    }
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

    // what a boss leaves behind
    function bossDone(sp: number) {
        const lines: string[] = []
        let drop = -1
        if (sp == 52 || sp == 53 || sp == 75 || sp == 74) {
            lines.push("0:A LORD EMBER. IT BURNS IN MY LANTERN BESIDE MY OWN LIGHT. " + nEmbers() + " OF FOUR.")
            if (nEmbers() == 4) lines.push("0:ALL FOUR. THE HOLLOW'S GATE, EAST OF THE CHAPEL, WILL OPEN NOW.")
        }
        if (sp == 73) drop = 8
        else if (sp == 75) drop = 9
        else if (sp == 76) drop = 10
        else if (sp == 30) drop = 11
        if (drop >= 0) { wOwn |= 1 << drop; lines.push("0:IT LEAVES ITS WEAPON BEHIND: " + WP_NAME[drop] + ".") }
        if (sp == 72) { cOwn |= 16; lines.push("6:...THANK YOU. IT WAS SO DARK. TAKE MY PACT. KEEP IT BETTER.") }
        if (sp == 79) { bag[7] += 3; lines.push("0:THREE EMBERSTONES GLITTER IN ITS RIBS.") }
        if (sp == 77) { bag[7] += 2; lines.push("0:THE MOONLIGHT FADES. TWO EMBERSTONES REMAIN.") }
        if (sp == 16 || sp == 17 || sp == 29) { bag[0] += 2; bag[1] += 2; bag[7]++; lines.push("0:TONICS, ETHERS AND AN EMBERSTONE LIE IN WHAT REMAINS.") }
        if (sp == 73) lines.push("0:THE BRIDGE TO FROSTFELL IS CLEAR.")
        if (lines.length) say(lines, null)
    }
    function endBattle() {
        mode = 0
        if (result == 2) {
            const lost = embers >> 2
            embers -= lost
            healAll()
            toShrine(homeMap)
            say(["0:...I WAKE BY THE SHRINE. THE LIGHT CARRIED US BACK." + (lost ? " " + lost + " EMBERS ARE GONE." : "")], null)
            return
        }
        if (result != 1) return
        for (let k = 0; k < BOSS_SC.length; k++) if (BOSS_SC[k] == lastSc) flags |= BOSS_F[k]
        lastSc = -1
        if (ctx == 1) {
            if (has(F_VESPER2) && !has(F_KING) && eTeam[0] == 55) { flags |= F_VESPER2; say(["2:...IT'S QUIET. THANK YOU, WREN. LET ME SLEEP HERE."], null); return }
            flags |= F_VESPER
            say(["2:HOW? THE DARK MADE THEM STRONG... TAKE MY LANTERN, THEN. OR LET ME GO."],
                function () { choose("VESPER'S FATE", ["SPARE HER", "TAKE HER LANTERN"], 3) })
        } else if (ctx == 2) {
            say(["5:...THE LIGHT. IT BURNS. SO THIS IS WHAT I TOOK FROM THEM.",
                "5:THE FLAME IS YOURS. FEED IT, STARVE IT, OR LEASH WHAT IS LEFT OF ME."],
                function () { choose("THE LANTERN FLAME", ["REKINDLE IT", "LET IT FADE", "BIND THE KING"], 4) })
        } else if (ctx == 3) bossDone(eTeam[0])
        else {
            if (bindSp >= 0) choose("ITS SOUL LINGERS", ["BIND " + SP_NAME[bindSp], "LET IT REST"], 5)
        }
    }

    let bm: number[] = []               // the moves the beast may use this round
    function beastMoves(kind: number) {
        bm = []
        const n = nMoves(pLv[0])
        if (kind < 2) bm.push(50)
        for (let k = 0; k < n; k++) {
            const mv = SP[pSp[0] * 8 + 5 + k]
            const phys = MV[mv * 4] == 4 && MV[mv * 4 + 1] > 0
            if (kind == 3 || (kind < 2) == phys) bm.push(mv)
        }
        if (bm.length == 0) bm.push(50)
    }
    function pick(code: number) {
        const no = canDo(code)
        if (no) { say1(no); phase = 0; nextMsg(); return }
        wCode = code
        beastMoves(code >> 4)
        // the beast picks its move next, unless this action ends the fight or it can't fight
        if (pHp[0] > 0 && code != 51) { phase = 2; sel = 0; top = 0 }
        else { round(-1); phase = 0; nextMsg() }
    }
    function listLen(): number { return phase == 2 ? bm.length : (phase == 3 ? pSp.length : codes.length) }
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
                else if (sel < 4) { cat = sel; buildList(); phase = 4; sel = 0; top = 0 }
                else if (sel == 4) { phase = 3; sel = 0; top = 0 }
                else { turn(4, 0); phase = 0; nextMsg() }
            }
            OS.blip(700, 15)
            return
        }
        const n = listLen()
        if (n == 0) { if (k == 1) { sel = cat; phase = 1 } return }
        if (k == 2) sel = (sel + n - 1) % n
        else if (k == 3) sel = (sel + 1) % n
        else if (k == 1 && !forced) { sel = phase == 3 ? 4 : (phase == 4 ? cat : 0); phase = 1 }
        else if (k == 0) {
            if (phase == 4) { pick(codes[sel]); OS.blip(700, 15); return }
            if (phase == 3 && (sel == 0 || pHp[sel] <= 0)) { OS.blip(150, 40); return }
            if (phase == 2) round(bm[sel]); else turn(3, sel)
            phase = 0
            nextMsg()
        }
        if (sel < top) top = sel
        if (sel > top + 2) top = sel - 2
        OS.blip(700, 15)
    }
    function anim(k: number, x: number, y: number) { animK = k; animF = 0; animX = x; animY = y }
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
        if (a == 1 || a == 11) {
            lunA = a == 1 ? 1 : 0; lunT = 0.35; fxK = a == 11 ? -1 : el; fxT = 0.5; fxX = -1; shakeE = 0.4; pose = a == 11 ? 1 : 0; poseT = 0.4
            anim(a == 11 ? 0 : 1, EX, 36); OS.blip(180, 50)
        }
        else if (a == 2 || a == 10) {
            lunA = 2; lunT = 0.35; fxK = el; fxT = 0.5; fxX = a == 2 ? -2 : -3; if (a == 2) shakeP = 0.4; else shakeW = 0.4
            anim(1, a == 2 ? BX : 22, 72); OS.blip(140, 50)
        }
        else if (a == 12) { pose = 2; poseT = 0.6; fxK = 5; fxT = 0.6; fxX = -1; shakeE = 0.4; OS.blip(1200, 60) }
        else if (a == 14) { fxK = 6; fxT = 0.7; fxX = -4; OS.blip(900, 40) }
        else if (a == 15) { lunA = 2; lunT = 0.5; fxK = 3; fxT = 0.6; fxX = -4; shakeW = 0.6; shakeP = 0.6; anim(1, 44, 72); music.thump.play() }
        else if (a == 20) { fxK = 7; fxT = 0.8; fxX = -4 }
        else if (a == 18) { fxK = 0; fxT = 0.4; fxX = -1 }
        else if (a == 19) { fxK = 0; fxT = 0.4; fxX = -2 }
        else if (a == 3) { eImg = spr(eSp).clone(); eImg.flipX(); ePure = true; music.powerUp.play() }
        else if (a == 4) { eGone = true; anim(2, EX, 40) }
        else if (a == 7) { setEnemy(); planFoe(); dEH = eMax }
        else if (a == 8) { shakeE = 1.2; music.baDing.play() }
        else if (a == 9) { dPH = pHp[0]; anim(1, BX, 72) }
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
        bg = image.create(160, 90)
        const sky = B_SKY[map]
        bg.fill(15)
        for (let y = 14; y < 44; y++) for (let x = (y & 1); x < 160; x += 2) if (y > 16 + (x * 13 & 7)) bg.setPixel(x, y, sky)
        for (let i = 0; i < 22; i++) bg.setPixel(randint(0, 159), randint(22, 34), i % 5 ? 1 : 5)
        const kind = B_KIND[map]
        const lc = B_LINE[map]
        if (kind == 4) bg.blit(0, 0, 160, 44, CITY, 0, 0, 80, 22, true, false)
        else for (let x = -6; x < 166; x += 14) {
            const h = 8 + (x * 7 & 15)
            if (kind == 2) { bg.fillRect(x + 4, 44 - (h >> 1), 6, 2 + (h >> 1), lc); bg.fillRect(x + 3, 44 - (h >> 1), 8, 1, lc) }
            else if (kind == 3) bg.fillTriangle(x + 2, 44, x + 6, 44 - h * 2, x + 9, 44, lc)
            else bg.fillTriangle(x - (kind == 1 ? 6 : 0), 44, x + 6, 44 - h * 2, x + (kind == 1 ? 20 : 12), 44, lc)
        }
        bg.fillRect(0, 44, 160, 46, B_GND[map])
        for (let y = 46, g = 2; y < 90; y += g, g++) for (let x = (y & 1); x < 160; x += 2) bg.setPixel(x, y, 15)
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
    function drawFx(t: Image) {
        const r = Math.floor((1 - fxT / 0.6) * 14)
        if (fxK == 6) for (let i = 0; i < 8; i++) t.setPixel(14 + i * 9, 72 - r * 2 - (i & 3) * 4, i & 1 ? 6 : 1)
        else if (fxK == 7) t.drawRect(4, 52, 84, 38, 6)
        else if (fxK == 3) t.drawCircle(44, 72, 5 + r, 10)
    }
    // the sprite effects (slash, spark, embers, dust), one frame every 3 screen frames
    function drawAnim(t: Image) {
        if (animK < 0) return
        const set = animK == 0 ? FX_SLASH : (animK == 1 ? FX_SPARK : FX_COINS)
        const f = Math.idiv(animF, 3)
        if (f >= set.length) { animK = -1; return }
        const im = set[f]
        t.drawTransparentImage(im, animX - (im.width >> 1), animY - (im.height >> 1))
        animF++
    }

    function drawBattle(t: Image, dt: number) {
        t.drawImage(bg, 0, 0)
        dEH += (dE - dEH) * Math.min(1, dt * 6)
        dPH += (dP - dPH) * Math.min(1, dt * 6)
        if (shakeE > 0) shakeE -= dt
        if (shakeP > 0) shakeP -= dt
        if (shakeW > 0) shakeW -= dt
        if (lunT > 0) lunT -= dt
        if (fxT > 0) fxT -= dt
        if (evoT > 0) evoT -= dt
        if (poseT > 0) { poseT -= dt; if (poseT <= 0) pose = 0 }
        const lo = lunT > 0 ? Math.floor(Math.sin((0.35 - lunT) / 0.35 * 3.14) * 12) : 0
        // the foe, up on the right, scaled down if it would not fit
        const es = Math.min(scl(eSp), Math.min(50 / eImg.height, 64 / eImg.width))
        const ew = Math.round(eImg.width * es)
        EX = 156 - (ew >> 1)
        if (!eGone) {
            const ex = EX + (shakeE > 0 ? randint(-2, 2) : 0) - (lunA == 2 ? lo : 0)
            t.fillRect(EX - (ew >> 1), 57, ew, 2, 15)
            if (!ePure) {
                const o = Math.floor(animT * 4) % 2 + 1
                for (let k = -1; k < 2; k++) drawBeast(t, eGlow, ex + k * o, 58 - (k ? 0 : o), es)
            }
            if (!(shakeE > 0 && Math.floor(shakeE * 20) % 2 == 0 && shakeE < 0.5)) drawBeast(t, eImg, ex, 58, es)
            if (eCharge) for (let i = 0; i < 8; i++) t.setPixel(ex + randint(-14, 14), 58 - randint(0, 40), 10)
            // its plate, top left: name, level, shadows, health
            panel(t, 2, 3, 98, 19)
            t.print((ePure ? "" : "!") + SP_NAME[eSp], 5, 6, ePure ? 1 : 10, image.font5)
            for (let i = 0; i < eSh; i++) t.fillRect(5 + i * 5, 14, 3, 4, 10)
            bar(t, 5 + eSh * 5, 16, 72 - eSh * 5, dEH, eMax)
            t.print("" + eLv, 97 - ("" + eLv).length * 6, 13, eSt == 1 ? 4 : (eSt == 2 ? 8 : 5), image.font5)
        }
        // the party, down on the left: Wren and the lead beast
        const bs = Math.min(scl(shown), Math.min(38 / pImg.height, 32 / pImg.width))
        BX = 56
        t.fillRect(4, 88, 90, 2, 15)
        if (dP > 0 || dPH > 1) {
            const bx = BX + (shakeP > 0 ? randint(-2, 2) : 0) + (lunA == 1 ? lo : 0)
            if (evoT > 0 && Math.floor(evoT * 8) % 2 == 0) {
                const wh = pImg.clone()
                for (let c = 2; c < 16; c++) wh.replace(c, 1)
                drawBeast(t, wh, bx, 89, bs)
            } else drawBeast(t, pImg, bx, 89, bs)
        }
        drawBeast(t, WREN[pose], 22 + (shakeW > 0 ? randint(-2, 2) : 0) + (lunA == 0 ? lo : 0), 89, 1.5)
        if (ward > 0) t.drawCircle(42, 74, 26, 6)
        if (fxT > 0 && fxK >= 0) drawFx(t)
        drawAnim(t)
        // the party plate, lower right: the beast, then Wren's health and mana
        panel(t, 74, 61, 84, 27)
        if (pHp[0] > 0 || dPH > 1) {
            t.print(SP_NAME[shown].substr(0, 13), 77, 64, pSt == 1 ? 4 : (pSt == 2 ? 8 : 1), image.font5)
            bar(t, 77, 73, 62, dPH, maxHp(pSp[0], pLv[0]))
            t.print("" + pLv[0], 156 - ("" + pLv[0]).length * 6, 70, 5, image.font5)
        }
        t.print("W", 77, 78, 6, image.font5)
        bar(t, 84, 80, 71, dW, wMax())
        t.fillRect(84, 84, Math.ceil(71 * wMp / mMax()), 1, 6)
        // the box
        panel(t, 0, 90, 160, 30)
        if (phase == 0) {
            typeN += dt * 60
            const rows = wrap(curMsg, 25)
            let left = Math.floor(typeN)
            for (let i = 0; i < rows.length && i < 3; i++) {
                t.print(left >= rows[i].length ? rows[i] : rows[i].substr(0, Math.max(0, left)), 5, 93 + i * 8, 1, image.font5)
                left -= rows[i].length
            }
            return
        }
        if (phase == 1) {
            t.print("WHAT WILL", 5, 95, 1, image.font5)
            t.print("WREN DO?", 5, 103, 1, image.font5)
            for (let i = 0; i < focus; i++) t.fillRect(5 + i * 6, 112, 4, 3, 5)
            t.drawLine(66, 93, 66, 116, 13)
            for (let i = 0; i < 6; i++) {
                const x = 78 + (i & 1) * 40
                const y = 93 + (i >> 1) * 8
                t.print(W_MENU[i], x, y, i == sel ? 5 : (i == 5 && ctx ? 13 : 1), image.font5)
                if (i == sel) t.print(">", x - 7, y, 5, image.font5)
            }
            return
        }
        // lists: the beast's moves, the party, skills, spells or items; three rows, the icon on the right
        const n = listLen()
        let icon = -1
        for (let r = 0; r < 3 && top + r < n; r++) {
            const i = top + r
            const y = 93 + r * 8
            let s = "", right = "", c = 1
            if (phase == 2) {
                const mv = bm[i]
                s = MV_NAME[mv]
                right = MV[mv * 4 + 1] > 0 ? "" + MV[mv * 4 + 1] : "-"
                const e = eff(MV[mv * 4], eSp)
                if (e != 1) c = e > 1 ? 8 : 2
            } else if (phase == 3) {
                s = SP_NAME[pSp[i]]
                c = i == 0 ? 13 : (pHp[i] <= 0 ? 2 : 1)
                right = "" + pHp[i]
            } else {
                const code = codes[i], k = code & 15
                s = cat == 3 ? IT_NAME[k] : (cat == 1 ? SK_NAME[k] : SPL_NAME[k])
                right = cat == 3 ? "X" + bag[k] : (cat == 1 ? SK[k * 2] + "F" : SPL_MP[k] + "MP")
                c = canDo(code) ? 13 : 1
                if (i == sel) icon = cat == 3 ? k : (cat == 1 ? 12 : 11)
            }
            t.print((i == sel ? ">" : " ") + s, 4, y, i == sel ? 5 : c, image.font5)
            t.print(right, (phase == 4 ? 138 : 155) - right.length * 6, y, phase == 2 && c != 1 ? c : 12, image.font5)
        }
        if (n == 0) t.print(" NOTHING LEARNED YET", 4, 93, 13, image.font5)
        if (n > 3 && top + 3 < n) t.print("V", 150, 111, 12, image.font5)
        if (icon >= 0) t.drawTransparentImage(ICONS[icon], 144, 96)
    }

    // weather: ash, embers, snow, rain, spores, dust (drawn without keeping any state)
    function drawWeather(t: Image, n: number) {
        const k = PFX[map]
        if (k == 0) return
        for (let i = 0; i < 18; i++) {
            const q = n + i * 41
            if (k == 4) {                                   // rain: short streaks falling fast
                const x = (i * 53 + (q >> 1)) % 160, y = (i * 29 + q * 5) % 120
                t.drawLine(x, y, x - 1, y + 3, i & 1 ? 6 : 7)
            } else if (k == 3) {                            // snow
                const x = (i * 53 + ((q >> 3) & 7) + (q >> 2)) % 160, y = (i * 29 + q) % 120
                t.setPixel(x, y, 1); if (i & 1) t.setPixel(x + 1, y, 1)
            } else if (k == 2) {                            // embers rising
                const x = (i * 53 + ((q >> 4) & 3)) % 160, y = 119 - (i * 29 + q) % 120
                t.setPixel(x, y, i & 1 ? 4 : 5)
            } else if (k == 5) {                            // spores drifting
                const x = (i * 53 + (q >> 2)) % 160, y = 119 - (i * 29 + (q >> 1)) % 120
                t.setPixel(x, y, i % 3 ? 10 : 6)
            } else {                                        // ash or dust falling slowly
                const x = (i * 53 + (q >> 3)) % 160, y = (i * 29 + (q >> (k == 6 ? 2 : 1))) % 120
                t.setPixel(x, y, k == 6 ? 13 : 12)
            }
        }
    }
    // the lantern's light in the dark places: dim a ring, black beyond it (one span per row)
    function drawDark(t: Image, cx: number, cy: number) {
        const R = wear(9) ? 66 : 50
        for (let y = 0; y < 120; y++) {
            const dy = Math.abs(y - cy)
            if (dy >= R + 10) { t.fillRect(0, y, 160, 1, 15); continue }
            const outer = dy < R + 10 ? HALF[Math.idiv((dy * 64), R + 10)] * (R + 10) >> 6 : 0
            const inner = dy < R ? HALF[Math.idiv(dy * 64, R)] * R >> 6 : 0
            if (cx - outer > 0) t.fillRect(0, y, cx - outer, 1, 15)
            if (cx + outer < 160) t.fillRect(cx + outer, y, 160 - cx - outer, 1, 15)
            if (outer > inner) {
                t.mapRect(cx - outer, y, outer - inner, 1, DIM)
                t.mapRect(cx + inner, y, outer - inner, 1, DIM)
            }
        }
    }

    function drawWorld(t: Image) {
        const wx = (fx + (px - fx) * mvT) * 16
        const wy = (fy + (py - fy) * mvT) * 16
        const cx = Math.max(0, Math.min(MW * 16 - 160, Math.floor(wx) - 72))
        const cy = Math.max(0, Math.min(MH * 16 - 120, Math.floor(wy) - 52))
        const n = Math.floor(animT * 30)
        const tx0 = cx >> 4
        const ty0 = cy >> 4
        for (let ty = ty0; ty <= ty0 + 8 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 10 && tx < MW; tx++) {
                const id = cur[ty * MW + tx]
                const sx = tx * 16 - cx, sy = ty * 16 - cy
                if (id == T_CHEST) { const c = chestAt(tx, ty); t.drawImage(c >= 0 && opened(c) ? CHEST_OPEN : T[id], sx, sy) }
                else t.drawImage(T[id], sx, sy)
                // flames flicker: lava, torches and candles
                if (id == T_LAVA && ((n >> 3) + tx * 3 + ty) % 4 == 0) t.setPixel(sx + (tx * 5 & 15), sy + (ty * 7 & 15), 5)
                else if ((id == T_TORCH || id == T_CANDLE) && (n >> 2) % 3 == 0) t.setPixel(sx + 8, sy + (id == T_TORCH ? 2 : 6), 5)
            }
        for (let i = 0; i < N_NPC; i++) {
            if (NPC[i * 5] != map || !npcVisible(i)) continue
            const sx = NPC[i * 5 + 1] * 16 - cx
            const sy = NPC[i * 5 + 2] * 16 - cy
            if (sx < -48 || sx > 200 || sy < -60 || sy > 140) continue
            const s = NPC[i * 5 + 3]
            if (s >= 100) {
                const b = spr(s - 100)
                drawBeast(t, b, sx + 8, sy + 13 + Math.floor(Math.sin(animT * 2) * 2), NFP[i * 4 + 3] / 64)
            }
            else t.drawTransparentImage(PEOPLE[s], sx, sy)
        }
        const step = mvT < 1 && mvT > 0.5 ? 1 : 0
        const im = face == 2 ? (step ? heroL5 : heroL4) : HERO[face == 0 ? 0 : (face == 1 ? 1 : 2 + step)]
        const sx = Math.floor(wx) - cx
        const sy = Math.floor(wy) - cy
        t.drawTransparentImage(im, sx, sy - 2 - (face < 2 ? step : 0))
        drawWeather(t, n)
        if (DARK[map]) drawDark(t, sx + 8, sy + 6)
        else t.drawTransparentImage(vig, 0, 0)
        // the wind: faint streaks drifting toward the exit that leads to the objective
        if (routeG != goal() || routeM != map) findRoute()
        if (route != -2) {
            let gx = 0, gy = 0
            if (route == -1) { const ni = npcOf(GOAL_SC[routeG]); gx = NPC[ni * 5 + 1]; gy = NPC[ni * 5 + 2] }
            else { gx = WARP[route * 6 + 1]; gy = WARP[route * 6 + 2] }
            const ix = Math.sign(gx - px)
            const iy = Math.sign(gy - py)
            if (ix || iy) for (let i = 0; i < 280; i += 40) {
                const q = n + i
                const f = q % 60
                const k = Math.idiv(q, 60) * 7 + i
                const x = k * 53 % 160 + ix * f * 2
                const y = k * 31 % 120 + iy * f * 2 + (f >> 4 & 1)
                const L = (f < 30 ? f : 60 - f) >> 2
                t.drawLine(x, y, x + ix * L, y + iy * L, f < 12 || f > 48 ? 12 : 1)
            }
        }
        // what A does here, over Wren's head
        const r = mvT < 1 || banner > 0 ? -1 : reach()
        if (r >= 0) {
            const kind = r >> 2
            const s = kind == 1 ? "A:SHRINE" : (kind == 2 ? "A:OPEN" : (kind == 3 ? "A:READ" : (kind == 4 ? "LOCKED" : "A")))
            const w = s.length * 6 + 3
            const by = npcAt(px, py - 1) >= 0 ? sy + 17 : sy - 13      // under her feet when someone stands above
            t.fillRect(sx + 8 - (w >> 1), by, w, 9, 15)
            t.print(s, sx + 10 - (w >> 1), by + 1, kind == 4 ? 2 : 5, image.font5)
        }
        if (banner > 0) {
            const nm = MNAME[map]
            const q = GOAL_TXT[goal()]
            const w = Math.max(nm.length, q.length) * 6 + 12
            panel(t, 80 - (w >> 1), 13, w, 21)
            t.print(nm, 80 - nm.length * 3, 17, 5, image.font5)
            t.print(q, 80 - q.length * 3, 25, 6, image.font5)
        }
        if (popT > 0) {
            const w = Math.max(60, popText.length * 6 + 28)
            panel(t, 80 - (w >> 1), 92, w, 22)
            t.drawTransparentImage(ICONS[popIcon], 84 - (w >> 1), 95)
            t.print(popText, 104 - (w >> 1), 99, 5, image.font5)
        }
    }

    function drawParty(t: Image) {
        t.fill(15)
        panel(t, 0, 0, 160, 120)
        t.print("BEASTS   A: MAKE LEAD", 5, 4, 6, image.font5)
        for (let i = 0; i < pSp.length; i++) {
            const y = 13 + i * 13
            if (i == partySel) t.fillRect(2, y - 2, 80, 13, 11)
            t.print(SP_NAME[pSp[i]], 4, y, pHp[i] > 0 ? 1 : 2, image.font5)
            t.print("L" + pLv[i], 4, y + 7, 5, image.font5)
            bar(t, 24, y + 9, 54, pHp[i], maxHp(pSp[i], pLv[i]))
        }
        const s = pSp[partySel]
        const lv = pLv[partySel]
        drawBeast(t, spr(s), 120, 42, Math.min(scl(s), Math.min(32 / spr(s).height, 64 / spr(s).width)))
        t.print(EL_NAME[SP[s * 8]], 84, 50, 6, image.font5)
        t.print("XP " + pXp[partySel] + "/" + need(lv), 84, 57, 12, image.font5)
        for (let k = 0; k < nMoves(lv); k++) t.print(MV_NAME[SP[s * 8 + 5 + k]].substr(0, 12), 84, 65 + k * 7, 1, image.font5)
        if (EVO[s * 2] != 255) t.print("EVOLVES L" + EVO[s * 2 + 1], 84, 85, 12, image.font5)
        t.drawLine(3, 92, 156, 92, 13)
        t.print("WREN " + wHp + "/" + wMax() + "  MP " + wMp + "/" + mMax(), 5, 96, 6, image.font5)
        t.print("EMBERS " + embers + "   HEARTH " + bSp.length, 5, 105, 5, image.font5)
    }

    const ST_LORE = ["A SOOT-BLACK CHICK", "GUARDING ONE LAST SPARK.", "IT BURNS, OR IS REBORN.",
        "A PALE WHELP THAT LEAKS", "COLD MIST, AND DREAMS", "OF DROWNED STARS.",
        "A GAUNT PUP OF THE TOMBS", "THAT HUNTS UNDER A DEAD", "MOON AND NEVER BARKS."]
    function drawChoice(t: Image) {
        banner = 0
        drawWorld(t)
        if (chId == 0) {
            panel(t, 2, 2, 156, 116)
            t.print(chQ, 80 - chQ.length * 3, 6, 5, image.font5)
            for (let i = 0; i < 3; i++) {
                const x = 30 + i * 50
                if (i == chSel) t.fillRect(x - 22, 16, 44, 48, 11)
                const im = spr(STARTERS[i])
                drawBeast(t, im, x, 60, Math.min(1, Math.min(40 / im.height, 40 / im.width)))
            }
            t.drawLine(6, 68, 153, 68, 13)
            const nm = SP_NAME[STARTERS[chSel]]
            t.print(nm, 80 - nm.length * 4, 74, 5, image.font8)
            for (let k = 0; k < 3; k++) { const l = ST_LORE[chSel * 3 + k]; t.print(l, 80 - l.length * 3, 88 + k * 9, 1, image.font5) }
            return
        }
        const w = 140
        panel(t, 10, 50, w, 20 + chO.length * 10)
        t.print(chQ, 80 - chQ.length * 3, 55, 5, image.font5)
        for (let i = 0; i < chO.length; i++) {
            const y = 66 + i * 10
            if (i == chSel) t.fillRect(14, y - 2, 132, 9, 11)
            t.print(chO[i], 22, y, i == chSel ? 5 : 1, image.font5)
        }
    }

    function drawMenu(t: Image) {
        t.fill(15)
        panel(t, 0, 0, 160, 120)
        t.print(muTitle, 5, 4, 5, image.font5)
        if (muHead) t.print(muHead, 155 - muHead.length * 6, 4, 12, image.font5)
        t.drawLine(3, 12, 156, 12, 13)
        const n = muRows.length
        if (muSel < muTop) muTop = muSel
        if (muSel > muTop + 8) muTop = muSel - 8
        for (let r = 0; r < 9 && muTop + r < n; r++) {
            const i = muTop + r
            const y = 16 + r * 9
            if (i == muSel) t.fillRect(2, y - 2, 156, 9, 11)
            t.print(muRows[i], 6, y, i == muSel ? 5 : muCol[i], image.font5)
            const rt = muRight[i]
            if (rt) t.print(rt, 154 - rt.length * 6, y, i == muSel ? 1 : 12, image.font5)
        }
        if (muTop > 0) t.print("^", 150, 14, 12, image.font5)
        if (muTop + 9 < n) t.print("V", 150, 90, 12, image.font5)
        t.drawLine(3, 98, 156, 98, 13)
        if (n > 0) {
            t.drawTransparentImage(ICONS[muIcon[muSel]], 4, 101)
            const rows = wrap(muInfo[muSel], 22)
            for (let i = 0; i < rows.length && i < 2; i++) t.print(rows[i], 24, 102 + i * 8, 6, image.font5)
        }
    }

    // ================= loop =================
    function update() {
        const now = control.millis()
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        animT += dt
        if (banner > 0) banner -= dt
        if (popT > 0) popT -= dt
        if (OS.talking() || OS.storyPending()) return
        if (mode == 0) updateWalk(dt)
    }

    function render(t: Image) {
        if (mode == 1) drawBattle(t, 1 / 30)
        else if (mode == 2) drawParty(t)
        else if (mode == 3) drawChoice(t)
        else if (mode == 4) drawMenu(t)
        else drawWorld(t)
    }

    function onKey(k: number) {
        if (OS.talking() || OS.storyPending()) return
        if (mode == 1) { battleKey(k); return }
        if (mode == 0) {
            if (mvT < 1) return
            if (k == 0) interact()
            else if (k == 1 && pSp.length > 0) fieldMenu()
            return
        }
        if (mode == 2) {
            if (k == 2) partySel = (partySel + pSp.length - 1) % pSp.length
            else if (k == 3) partySel = (partySel + 1) % pSp.length
            else if (k == 0 && partySel > 0) { swapTo(partySel); partySel = 0; OS.blip(900, 30) }
            else if (k == 1) fieldMenu()
            return
        }
        if (mode == 3) {
            if (k == 2 || k == 4) chSel = (chSel + chO.length - 1) % chO.length
            else if (k == 3 || k == 5) chSel = (chSel + 1) % chO.length
            else if (k == 0) { music.baDing.play(); chosen(chId, chSel) }
            else if (k == 1 && chId == 6) mode = 0
            return
        }
        if (mode == 4) {
            const n = muRows.length
            if (k == 2 && n) muSel = (muSel + n - 1) % n
            else if (k == 3 && n) muSel = (muSel + 1) % n
            else if (k == 0 && n && muPick) muPick(muSel)
            else if (k == 1 && muBack) { muTitle = ""; muBack() }
            if (k > 1) OS.blip(700, 10)
        }
    }

    function buildVignette() {
        vig = image.create(160, 120)
        for (let y = 0; y < 120; y++)
            for (let x = 0; x < 160; x++) {
                if ((x - 80) * (x - 80) * 3 + (y - 60) * (y - 60) * 5 > 10400 + ((x & 1) * 2 + (y & 1) * 3 + ((x >> 1) & 1)) * 1600) vig.setPixel(x, y, 15)
            }
        // half-widths of a circle of radius 64, for the lantern light
        for (let d = 0; d < 64; d++) HALF[d] = Math.floor(Math.sqrt(64 * 64 - d * d))
    }

    // ================= saves =================
    // [100, map, x, y, flags, embers, home, wHp, wMp, wpn, eq1, eq2, wOwn, cOwn, spl, lit, chA, chB, keys,
    //  stats x5, bag x9, upgrades x12, dex x12, party n, (sp, lv, hp, xp) x n, hearth n, (sp, lv, xp) x n]
    function saveState(): number[] {
        const a = [SAVE_VER, map, px, py, flags, embers, homeMap, wHp, wMp, wpn, eq1, eq2, wOwn, cOwn, spl, lit, chA, chB, keys, skl]
        for (let i = 0; i < 5; i++) a.push(st[i])
        for (let i = 0; i < 9; i++) a.push(bag[i])
        for (let i = 0; i < 12; i++) a.push(wUp[i])
        for (let i = 0; i < 12; i++) a.push(dex[i])
        a.push(pSp.length)
        for (let i = 0; i < pSp.length; i++) { a.push(pSp[i]); a.push(pLv[i]); a.push(pHp[i]); a.push(pXp[i]) }
        a.push(bSp.length)
        for (let i = 0; i < bSp.length; i++) { a.push(bSp[i]); a.push(bLv[i]); a.push(bXp[i]) }
        return a
    }
    function load(s: number[]) {
        if (s[0] == SAVE_VER) {
            map = s[1]; px = s[2]; py = s[3]; flags = s[4]; embers = s[5]; homeMap = s[6]; wHp = s[7]; wMp = s[8]
            wpn = s[9]; eq1 = s[10]; eq2 = s[11]; wOwn = s[12]; cOwn = s[13]; spl = s[14]; lit = s[15]; chA = s[16]; chB = s[17]; keys = s[18]; skl = s[19]
            let o = 20
            for (let i = 0; i < 5; i++) st[i] = s[o++]
            for (let i = 0; i < 9; i++) bag[i] = s[o++]
            for (let i = 0; i < 12; i++) wUp[i] = s[o++]
            for (let i = 0; i < 12; i++) dex[i] = s[o++]
            let n = s[o++]
            for (let i = 0; i < n; i++) { pSp.push(s[o]); pLv.push(s[o + 1]); pHp.push(s[o + 2]); pXp.push(s[o + 3]); o += 4 }
            n = s[o++]
            for (let i = 0; i < n; i++) { bSp.push(s[o]); bLv.push(s[o + 1]); bXp.push(s[o + 2]); o += 3 }
            enterMap(map, px, py)
        }
        // (saves from other versions can't reach this cartridge: flashing it clears them)
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(15)
        T = TILE.concat(TILE2).concat(TILE3)
        PEOPLE = NPCS.concat(NPCS2)
        PORTS = PORT.concat(PORT2)
        BASE = [KING].concat(BUNDLE).concat(REFS).concat(UNDEAD).concat(MON3).concat(MON4).concat(MON5)
        heroL4 = HERO[2].clone(); heroL4.flipX()
        heroL5 = HERO[3].clone(); heroL5.flipX()
        buildVignette()
        const sv = OS.loadState()
        if (sv && sv[0] == SAVE_VER) load(sv)
        else {
            enterMap(0, 15, 7)
            say(["1:WAKE, CHILD. THE HEARTH STILL BURNS, IF BARELY.",
                "1:THE LANTERN FLAME IS GUTTERING. THE HOLLOW KING DRINKS WHAT IS LEFT.",
                "1:WHERE ITS LIGHT FAILS, BEASTS GO HOLLOW. MEN TOO, IN TIME.",
                "0:AND THE WARDENS?",
                "1:DUST. YOUR MOTHER WAS THE LAST. HER LANTERN IS YOURS NOW.",
                "1:IT BINDS FALLEN BEASTS TO YOU, HALLOWED. COME, TALK TO ME."], null)
        }
        OS.onSave(function () {
            if (mode != 0 || !has(F_START)) return null
            OS.saveLabel = MNAME[map]
            return saveState()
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

    OS.register(12, "HALLOWED BOUND", "Dark fantasy RPG", "RPG", start, icon,
        "A=TALK/OPEN;B=PACK + GEAR;FIGHT=+FOCUS;SKILL=USES FOCUS;MAGIC=USES MP;SHADOW=HALF DAMAGE;BIND=30% ON A WIN;SHRINE=REST/LV/GO;WIND=THE WAY ON;ART=NIGHTCAT WORKS")
}

// ============================================================
OS.volume("VOLUME 4: HALLOWED BOUND")
OS.boot()
