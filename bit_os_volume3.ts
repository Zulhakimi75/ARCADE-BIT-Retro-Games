// ============================================================
//  CYTRON-RETRO  (BIT-OS 6)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 3: RPG
//   PIP'S QUEST  platformer
//   NIGHT HUNTER gothic action
//   CRYSTAL SAGA turn-based RPG
//   MAZE MUNCH   maze chase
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
//  GAME 6: PIP'S QUEST - side-scrolling platformer
//   Left/Right run, A or Up jump (hold for higher), jump again in the
//   air for a DOUBLE JUMP, B hold to sprint, Down in the air for a
//   GROUND POUND (crushes even spiky shells, opens gem blocks below).
//   Stomp beetles, hoppers and bats (not the spiky shells!). Collect
//   coins (100 = extra life), bump gem blocks: hearts and STAR (a few
//   seconds of invincibility),
//   bounce on springs, ride moving platforms, reach the flag.
//   Five worlds rotate: GRASSLAND, DESERT, CAVE, SNOWFIELD, CASTLE.
//   Levels are built from set pieces (staircases, platform hops, wide
//   gaps and tall walls that need the double jump, spring towers...).
//
//  Feel: acceleration + friction, variable jump height, coyote time
//  (jump just after leaving a ledge), jump buffering (press just
//  before landing), smooth look-ahead camera, sub-stepped collision.
//
//  Tech: only on-screen tiles are drawn (21x15 max), backgrounds are
//  pre-rendered strips scrolled for parallax, deterministic level PRNG.
// ============================================================
namespace Pip {
    const TS = 8
    const LH = 15
    const VW = 160
    // tiles
    const T_GRASS = 1
    const T_DIRT = 2
    const T_STONE = 3
    const T_GEM = 4
    const T_USED = 5
    const T_SPIKE = 6
    const T_COIN = 7
    const T_POLE = 8
    const T_FLAG = 9
    const T_BUSH = 10
    const T_SPRING = 11
    const WNAME = ["GRASSLAND", "DESERT", "CAVE", "SNOWFIELD", "CASTLE"]
    // per world: sky, ground top, ground top dark, dirt, dirt dark, block, block dark, far hills, near hills, deco
    const WCOL = hex`0900070006000e000d000d000e000600070007000d000500040004000e000b000c000e00040007000f000b000c000c000f000b000c000c000f00090008000100090009000800010009000900010006000a000b000c000c000f000b000c000c000f000400`
    // physics (px, s)
    const ACC = 520
    const ACC_AIR = 340
    const FRICTION = 700
    const RUN = 78
    const SPRINT = 118
    const GRAV = 1000
    const JUMP_V = 285
    const JUMP_CUT = 110
    const MAX_FALL = 300
    const COYOTE = 0.09
    const BUFFER = 0.11
    const PW = 6
    const PH = 8

    class Bug {
        x: number
        y: number
        vx: number
        vy: number
        dead: number
        flat: boolean
        kind: number            // 0 beetle, 1 hopper, 2 bat, 3 spiky shell
        t: number
        constructor(x: number, y: number, k: number) { this.x = x; this.y = y; this.vx = -22; this.vy = 0; this.dead = 0; this.flat = false; this.kind = k; this.t = Math.random() * 2 }
    }
    class Part {
        x: number
        y: number
        vx: number
        vy: number
        life: number
        c: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0; this.c = 1 }
    }

    let LW = 0
    let tiles: Buffer = null
    let tileImg: Image[] = []
    let coin2: Image = null
    let heroR: Image[] = []      // idle, run1, run2, jump
    let heroL: Image[] = []
    let bugFlat: Image = null
    let heartImg: Image = null
    let hillsFar: Image = null
    let hillsNear: Image = null
    let cloudImg: Image = null
    let bugs: Bug[] = []
    let parts: Part[] = []
    let mpX: number[] = []          // moving platforms: base x, range, y, width (px)
    let mpR: number[] = []
    let mpY: number[] = []
    let mpW: number[] = []
    let mpT = 0
    let onMP = -1
    let world = 0
    let canDouble = false
    let flipT = 0
    let boost = false               // spring launch: the jump-height cut is off until the peak
    let coinsAt = 0                 // coins and score when the level started (restored on death)
    let scoreAt = 0
    let starT = 0                   // STAR: invincible, enemies burst on touch
    let pound = false               // ground pound in progress

    // player
    let x = 0
    let y = 0
    let vx = 0
    let vy = 0
    let onGround = false
    let coyote = 0
    let jumpBuf = 0
    let jumpHeld = false
    let facing = 1
    let hp = 3
    let inv = 0
    let animT = 0
    // run
    let lives = 3
    let coins = 0
    let score = 0
    let level = 1
    let camX = 0
    let checkX = 0
    let flagX = 0
    let state = 0      // 0 play, 1 dying, 2 level clear, 3 game over, 4 intro
    let stateT = 0
    let bumpT = 0
    let bumpI = -1
    let best = 0
    let isNew = false
    let seed = 1
    let last = 0

    // ---------- deterministic PRNG so a level is the same every attempt ----------
    function rnd(): number {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return (seed >> 8) / 8388608
    }
    function rint(a: number, b: number): number {
        return a + Math.floor(rnd() * (b - a + 1))
    }

    // ---------- assets ----------
    function wc(i: number): number { return OS.rd(WCOL, world * 10 + i) }

    // ---- art generated by art/pip_art.py ----
    const HERO: Image[] = [
    img`
        . f 4 4 f f f 4 4 f
        . . f 3 4 4 4 3 f .
        . f 4 4 4 4 4 4 f .
        . f 4 4 4 4 1 f . .
        . f 4 4 4 4 1 1 f f
        . f 7 7 7 7 7 7 f .
        f 7 4 4 4 4 4 4 f .
        7 f 4 1 1 1 1 4 f .
        f 4 f 1 1 1 1 f . .
        1 f f e e f e e f .
        f . f e e f e e f .
    `,
    img`
        . f 4 4 f f f 4 4 f
        . . f 3 4 4 4 3 f .
        . f 4 4 4 4 4 4 f .
        . f 4 4 4 4 1 f . .
        . f 4 4 4 4 1 1 f f
        . f 7 7 7 7 7 7 f .
        f 7 4 4 4 4 4 4 f .
        7 f 4 1 1 1 1 4 f .
        f 4 f 1 1 1 1 f f .
        1 f e e f f f e e f
        f f e e f . f e e f
    `,
    img`
        . f 4 4 f f f 4 4 f
        . . f 3 4 4 4 3 f .
        . f 4 4 4 4 4 4 f .
        . f 4 4 4 4 1 f . .
        . f 4 4 4 4 1 1 f f
        . f 7 7 7 7 7 7 f .
        f 7 4 4 4 4 4 4 f .
        7 f 4 1 1 1 1 4 f .
        f 4 f 1 1 1 1 f . .
        1 f . f e e e f . .
        f . . f e e e f . .
    `,
    img`
        . f 4 4 f f f 4 4 f
        . . f 3 4 4 4 3 f .
        . f 4 4 4 4 4 4 f .
        . f 4 4 4 4 1 f . .
        f f 4 4 4 4 1 1 f f
        7 7 7 7 7 7 7 7 f .
        f 7 4 4 4 4 4 4 f .
        . f 4 1 1 1 1 4 f .
        f 4 f 1 1 1 1 f f .
        1 f e e f f f e e f
        f f e e f . f e e f
    `
    ]
    const BUGS: Image[] = [
    img`
        . . f f f f f f . .
        . f a a a c a a f .
        f a b b b c a a a f
        f a b b b c a c 1 f
        f a a a a c a c c c
        f a a a a c a c c c
        . f a a a c a a f f
        . . f f f f f f f .
    `,
    img`
        . . f f f f f f . .
        . f a a a c a a f .
        f a b b b c a a a f
        f a b b b c a c 1 f
        f a a a a c a c c c
        f a a a a c a c c c
        . f a a a c a a f f
        . . f f f f f f . f
    `,
    img`
        . . f f . . f f . .
        . f 7 1 f f 7 1 f .
        . f 7 f 7 7 7 f f .
        f 7 7 7 7 7 7 7 7 f
        f 7 7 f f f f f 7 f
        f 7 7 7 7 7 7 7 7 f
        f 7 7 6 6 6 6 7 7 f
        f 7 f f 7 7 f f 7 f
    `,
    img`
        . . f f . . f f . .
        . f 7 1 f f 7 1 f .
        . f 7 f f f 7 f . .
        . f 7 7 7 7 7 7 f .
        f 7 7 f f f f f 7 f
        f 7 7 7 7 7 7 7 7 f
        f f 7 6 6 6 6 7 f f
        7 f f f f f f f f 7
    `,
    img`
        c f . . f . f . f c
        c c f f c f c f c c
        c c c f c c f c c c
        c c f c 2 c 2 f c c
        c f f c c c c f f c
        f . . f c c f . . f
        . . . . f 1 f . . .
        . . . . . f . . . .
    `,
    img`
        . . . . f . f . . .
        . . . f c f c f . .
        . f . f c c f . f .
        f c f c 2 c 2 f c f
        c c f c c c c f c c
        c f . f c c f . f c
        f . . . f 1 f . . f
        . . . . . f . . . .
    `,
    img`
        . f . . . f . . . f
        f 1 f f f 1 f f f 1
        f 1 f 1 2 1 2 1 f 1
        f 2 3 3 3 3 2 2 2 f
        f 2 3 3 3 3 2 2 2 f
        f 2 2 2 2 2 2 2 f .
        f 2 2 2 2 2 2 2 2 f
        f e e 2 2 2 2 e e f
    `,
    img`
        . f . . . f . . . f
        f 1 f f f 1 f f f 1
        f 1 f 1 2 1 2 1 f 1
        f 2 3 3 3 3 2 2 2 f
        f 2 3 3 3 3 2 2 2 f
        f 2 2 2 2 2 2 2 f .
        f 2 2 2 2 2 2 2 2 f
        . f e e 2 2 e e f .
    `
    ]
    const TPL: Image[] = [
    img`
        1 1 1 1 1 1 1 1
        1 1 2 1 1 1 2 1
        2 1 2 2 2 2 1 2
        3 2 3 3 3 2 3 3
        3 3 3 4 3 3 3 3
        3 3 3 3 3 3 4 3
        3 4 3 3 3 3 3 3
        3 3 3 3 3 4 3 3
    `,
    img`
        3 3 3 3 3 3 3 3
        3 3 3 4 3 3 3 3
        3 4 3 3 3 3 3 4
        3 3 3 3 3 3 3 3
        3 3 3 3 4 3 3 3
        4 3 3 3 3 3 3 3
        3 3 3 3 3 3 4 3
        3 3 4 3 3 3 3 3
    `,
    img`
        6 6 6 6 6 6 6 6
        6 7 7 7 7 7 5 6
        6 7 5 5 5 5 5 6
        6 7 5 5 5 5 5 6
        6 7 5 5 5 5 5 6
        6 7 5 5 5 5 5 6
        6 5 5 5 5 5 5 6
        6 6 6 6 6 6 6 6
    `
    ]

    function buildAssets() {
        coin2 = img`
. . . 5 5 . . .
. . 5 4 4 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 5 5 . .
. . 5 4 4 5 . .
. . . 5 5 . . .
`
        heroR = HERO
        heroL = []
        for (const im of heroR) { const c = im.clone(); c.flipX(); heroL.push(c) }
        bugFlat = img`
. a a a a a a a a .
a b a a a a a a b a
f f f f f f f f f f
`
        heartImg = img`
. 2 2 . 2 2 .
2 2 2 2 2 2 2
2 2 2 2 2 2 2
. 2 2 2 2 2 .
. . 2 2 2 . .
. . . 2 . . .
`
        cloudImg = img`
. . . . 1 1 1 1 . . . . . .
. . 1 1 1 1 1 1 1 1 . 1 1 .
. 1 1 1 1 1 1 1 1 1 1 1 1 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1
. 1 1 1 1 1 1 1 1 1 1 1 1 .
`
        for (let i = 0; i < 28; i++) parts.push(new Part())
    }

    // tiles, hills and decorations in the current world's colours
    function buildWorldArt() {
        const top = wc(1), topD = wc(2), dirt = wc(3), dirtD = wc(4), blk = wc(5), blkD = wc(6)
        const m = control.createBuffer(16)
        m[1] = top; m[2] = topD; m[3] = dirt; m[4] = dirtD; m[5] = blk; m[6] = blkD; m[7] = 1
        const g = TPL[0].clone(); g.mapRect(0, 0, 8, 8, m)
        if (world == 3) { g.fillRect(0, 0, 8, 2, 1); g.setPixel(3, 2, 1) }       // snow cap
        const d = TPL[1].clone(); d.mapRect(0, 0, 8, 8, m)
        if (world == 4) { d.fillRect(0, 3, 8, 1, dirtD); d.fillRect(3, 0, 1, 3, dirtD); d.fillRect(7, 4, 1, 4, dirtD) }   // brickwork
        const st = TPL[2].clone(); st.mapRect(0, 0, 8, 8, m)
        const spring = img`
. . . . . . . .
. . . . . . . .
2 2 2 2 2 2 2 2
2 . 1 . . 1 . 2
. e . . . . e .
. . e . . e . .
. e . . . . e .
b b b b b b b b
`
        let deco: Image = null
        if (world == 0) deco = img`
. . . . . . . .
. . . . . . . .
. . . . . . . .
. . 7 7 7 . . .
. 7 7 6 7 7 . .
7 7 7 7 6 7 7 .
7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7
`
        else if (world == 1) deco = img`
. . . 7 . . . .
. . . 7 7 . . .
7 . . 7 7 . . .
7 7 . 7 7 . 7 .
. 7 7 7 7 . 7 .
. . . 7 7 7 7 .
. . . 7 7 . . .
. . . 7 7 . . .
`
        else if (world == 2) deco = img`
. . . . . . . .
. . . . . . . .
. . . 9 . . . .
. . 9 9 9 . . .
. . 9 1 9 . . .
. 9 9 9 9 9 . .
. 9 1 9 9 9 . .
9 9 9 9 9 9 9 .
`
        else if (world == 3) deco = img`
. . . 6 . . . .
. . 6 6 6 . . .
. 6 6 6 6 6 . .
. . 6 6 6 . . .
. 6 6 6 6 6 . .
6 6 6 6 6 6 6 .
. . . e . . . .
. . . e . . . .
`
        else deco = img`
. . . 4 . . . .
. . 4 2 4 . . .
. . 4 2 4 . . .
. . . 2 . . . .
. . e e e . . .
. . . e . . . .
. . . e . . . .
. . e e e . . .
`
        tileImg = [null, g, d, st,
            img`
4 4 4 4 4 4 4 4
4 5 5 5 5 5 5 4
4 5 5 1 1 5 5 4
4 5 1 1 1 1 5 4
4 5 5 1 1 5 5 4
4 5 5 5 5 5 5 4
4 5 5 5 5 5 5 4
4 4 4 4 4 4 4 4
`,
            img`
e e e e e e e e
e d d d d d d e
e d e e e e d e
e d e e e e d e
e d e e e e d e
e d e e e e d e
e d d d d d d e
e e e e e e e e
`,
            img`
. . . . . . . .
. . . . . . . .
. . 1 . . . 1 .
. . 1 . . . 1 .
. 1 1 1 . 1 1 1
. 1 1 1 . 1 1 1
1 1 1 1 1 1 1 1
b b b b b b b b
`,
            img`
. . 5 5 5 5 . .
. 5 5 4 4 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 4 5 5 5 5 .
. 5 5 4 4 5 5 .
. . 5 5 5 5 . .
`,
            img`
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
. . . 1 b . . .
`,
            img`
. . . 5 5 . . .
. . 5 4 4 5 . .
. . . 1 2 2 2 .
. . . 1 2 2 2 2
. . . 1 2 2 2 2
. . . 1 2 2 2 .
. . . 1 2 2 . .
. . . 1 b . . .
`,
            deco, spring
        ]
        hillsFar = image.create(VW, 40)
        hillsNear = image.create(VW, 30)
        for (let i = 0; i < VW; i++) {
            const a = i * 6.2832 / VW
            let h1 = Math.floor(22 + 8 * Math.sin(a * 2) + 4 * Math.sin(a * 5 + 1))
            let h2 = Math.floor(14 + 6 * Math.sin(a * 3 + 2) + 3 * Math.sin(a * 7))
            if (world == 1) { h1 = Math.max(0, 30 - Math.abs((i % 64) - 32)) ; h2 = Math.floor(10 + 5 * Math.sin(a * 2)) }        // pyramids + dunes
            if (world == 4) { h1 = (i % 40) < 12 ? 34 : 20; if ((i % 40) < 12 && i % 4 == 0) h1 = 37 }                         // castle towers
            hillsFar.fillRect(i, 40 - h1, 1, h1, wc(7))
            hillsNear.fillRect(i, 30 - h2, 1, h2, wc(8))
            if ((i * 7) % 11 == 0) hillsNear.setPixel(i, 30 - h2 + 3, wc(7))
            if (world == 3 && h1 > 26) hillsFar.fillRect(i, 40 - h1, 1, 3, 1)
        }
        if (world == 2) {                     // cave: stalactites hang from the top instead of clouds
            cloudImg = image.create(40, 20)
            for (let k = 0; k < 6; k++) { const x = k * 7 + 2; const h = 6 + (k * 5) % 12; for (let y = 0; y < h; y++) cloudImg.fillRect(x + (y >> 2), y, Math.max(1, 5 - (y >> 1)), 1, 12) }
        } else cloudImg = img`
. . . . 1 1 1 1 . . . . . .
. . 1 1 1 1 1 1 1 1 . 1 1 .
. 1 1 1 1 1 1 1 1 1 1 1 1 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1
. 1 1 1 1 1 1 1 1 1 1 1 1 .
`
    }

    // ---------- level generation ----------
    function setT(tx: number, ty: number, t: number) {
        if (tx < 0 || ty < 0 || tx >= LW || ty >= LH) return
        tiles[ty * LW + tx] = t
    }
    function getT(tx: number, ty: number): number {
        if (tx < 0 || tx >= LW) return T_STONE
        if (ty < 0 || ty >= LH) return 0
        return tiles[ty * LW + tx]
    }
    function solidT(t: number): boolean {
        return t >= T_GRASS && t <= T_USED
    }
    function groundAt(tx: number): number {
        for (let ty = 0; ty < LH; ty++) if (solidT(getT(tx, ty))) return ty
        return LH
    }
    function column(tx: number, h: number) {
        for (let yy = LH - h; yy < LH; yy++) setT(tx, yy, yy == LH - h ? T_GRASS : T_DIRT)
    }

    // levels are strings of set pieces; each piece writes its columns and returns the new ground height
    function generate() {
        world = (level - 1) % 5
        seed = level * 7919 + 17
        LW = Math.min(170 + level * 20, 320)
        tiles = Buffer.create(LW * LH)
        bugs = []
        mpX = []; mpR = []; mpY = []; mpW = []
        const hard = Math.min(level, 8)
        let tx = 0
        let h = 3
        while (tx < LW) {
            if (tx < 14) { for (let k = 0; k < 14; k++) column(k, 3); tx = 14; continue }
            if (tx > LW - 20) { while (tx < LW) { column(tx, h); tx++ } break }
            let r = rint(0, 9)
            if (level == 1 && (r == 5 || r == 7) && rnd() < 0.6) r = 0     // world 1-1 is gentle: fewer pits
            const sx = tx
            if (r <= 2) {                                 // flat run with an enemy and maybe a block row
                const len = rint(6, 10)
                for (let k = 0; k < len; k++) { column(tx + k, h); if (rnd() < 0.12) setT(tx + k, LH - h - 1, T_BUSH) }
                if (rnd() < 0.55 && LH - h - 4 > 2) {
                    const px = tx + rint(1, 3)
                    for (let k = 0; k < 4; k++) { setT(px + k, LH - h - 4, rnd() < 0.35 ? T_GEM : T_STONE); if (rnd() < 0.5) setT(px + k, LH - h - 5, T_COIN) }
                }
                spawnBug(tx + rint(2, len - 2), LH - h - 1, hard)
                tx += len
            } else if (r == 3) {                          // staircase up then down
                const steps = rint(3, 4)
                for (let k = 0; k < steps; k++) { column(tx, h + k); column(tx + 1, h + k); tx += 2 }
                for (let k = 0; k < 3; k++) setT(tx - 2 + k, LH - h - steps - 2, T_COIN)
                for (let k = steps - 1; k >= 0; k--) { column(tx, h + k); column(tx + 1, h + k); tx += 2 }
            } else if (r == 4) {                          // gap: wide ones need the double jump
                const g = level == 1 ? rint(2, 3) : rint(3, 5)
                for (let k = 0; k < g; k++) setT(tx + k, LH - h - 3 - (k > 0 && k < g - 1 ? 1 : 0), T_COIN)
                tx += g
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 5) {                          // floating platform hops over a long pit
                const n = rint(2, 3)
                for (let k = 0; k < n; k++) {
                    const py = LH - h - rint(1, 3)
                    for (let j = 0; j < 3; j++) { setT(tx + 2 + j, py, T_STONE); setT(tx + 2 + j, py - 1, j == 1 ? T_COIN : 0) }
                    if (k == 1 && hard > 3) bugs.push(new Bug((tx + 3) * TS, (py - 1) * TS, 2))
                    tx += 5
                }
                tx += 1
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 6 && level > 1) {             // tall wall: double jump over it
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
                const wallH = Math.min(LH - 4, h + 4)
                column(tx, wallH); column(tx + 1, wallH)
                setT(tx, LH - wallH - 2, T_COIN); setT(tx + 1, LH - wallH - 2, T_COIN)
                tx += 2
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 7) {                          // moving platform across a pit
                for (let k = 0; k < 2; k++) column(tx + k, h)
                tx += 2
                const span = rint(6, 8)
                mpX.push((tx + 1) * TS); mpR.push((span - 4) * TS); mpY.push((LH - h - 1) * TS); mpW.push(24)
                for (let k = 1; k < span - 1; k += 2) setT(tx + k, LH - h - 4, T_COIN)
                tx += span
                for (let k = 0; k < 3; k++) column(tx + k, h)
                tx += 3
            } else if (r == 8) {                          // spring up to a high ledge with coins
                for (let k = 0; k < 6; k++) column(tx + k, h)
                setT(tx + 2, LH - h - 1, T_SPRING)
                const ly = Math.max(2, LH - h - 8)
                for (let k = 0; k < 5; k++) { setT(tx + 4 + k, ly, T_STONE); setT(tx + 4 + k, ly - 1, T_COIN) }
                tx += 6
                for (let k = 0; k < 4; k++) column(tx + k, h)
                tx += 4
            } else {                                      // new ground height, spikes on harder levels
                h = Math.max(2, Math.min(6, h + rint(-2, 2)))
                const len = rint(5, 8)
                for (let k = 0; k < len; k++) column(tx + k, h)
                if (level > 1 && rnd() < 0.3 + hard * 0.04) setT(tx + rint(2, len - 2), LH - h - 1, T_SPIKE)
                else spawnBug(tx + rint(1, len - 2), LH - h - 1, hard)
                tx += len
            }
            if (tx == sx) tx++
        }
        flagX = LW - 9
        const gy = groundAt(flagX)
        for (let k = 1; k <= 7; k++) setT(flagX, gy - k, k == 7 ? T_FLAG : T_POLE)
    }

    function spawnBug(tx: number, ty: number, hard: number) {
        if (rnd() > 0.45 + hard * 0.05) return
        let k = 0
        const r = rnd()
        if (hard >= 3 && r < 0.25) k = 1
        else if (hard >= 5 && r < 0.4) k = 3
        else if ((world == 2 || world == 4) && r < 0.6) k = 2
        const b = new Bug(tx * TS, ty * TS - (k == 2 ? 16 : 0), k)
        bugs.push(b)
    }

    // ---------- collision ----------
    function solidAt(px: number, py: number): boolean {
        return solidT(getT(Math.floor(px / TS), Math.floor(py / TS)))
    }

    function moveX(dx: number) {
        x += dx
        if (dx > 0) {
            if (solidAt(x + PW - 1, y) || solidAt(x + PW - 1, y + PH - 1) || solidAt(x + PW - 1, y + PH / 2)) {
                x = Math.floor((x + PW - 1) / TS) * TS - PW
                vx = 0
            }
        } else if (dx < 0) {
            if (solidAt(x, y) || solidAt(x, y + PH - 1) || solidAt(x, y + PH / 2)) {
                x = (Math.floor(x / TS) + 1) * TS
                vx = 0
            }
        }
    }

    function moveY(dy: number) {
        y += dy
        if (dy > 0) {
            if (solidAt(x + 1, y + PH) || solidAt(x + PW - 2, y + PH)) {
                y = Math.floor((y + PH) / TS) * TS - PH
                if (vy > 160) dust(x + PW / 2, y + PH, 3)
                vy = 0
                onGround = true
                return
            }
            for (let i = 0; i < mpX.length; i++) {
                const px = mpPos(i)
                const top = mpY[i]
                if (x + PW > px && x < px + mpW[i] && y + PH >= top && y + PH - dy <= top + 1) {
                    y = top - PH
                    vy = 0
                    onGround = true
                    onMP = i
                    return
                }
            }
        } else if (dy < 0) {
            const lx = Math.floor((x + 1) / TS)
            const rx = Math.floor((x + PW - 2) / TS)
            const ty = Math.floor(y / TS)
            if (solidT(getT(lx, ty)) || solidT(getT(rx, ty))) {
                y = (ty + 1) * TS
                vy = 0
                const cx = Math.floor((x + PW / 2) / TS)
                bump(solidT(getT(cx, ty)) ? cx : (solidT(getT(lx, ty)) ? lx : rx), ty)
            }
        }
    }

    function mpPos(i: number): number {
        return mpX[i] + (Math.sin(mpT * 1.3 + i) + 1) * 0.5 * mpR[i]
    }

    function bump(tx: number, ty: number) {
        bumpT = 0.15
        bumpI = ty * LW + tx
        if (getT(tx, ty) == T_GEM) {
            setT(tx, ty, T_USED)
            const r = (tx * 7 + ty * 3 + level) % 7
            if (r == 0 && hp < 3) { hp++; OS.toast("HEART +1"); music.baDing.play() }
            else if (r == 1) { starT = 7; OS.toast("STAR POWER!"); music.powerUp.play() }
            else { coins++; OS.blip(1300, 60) }
            score += 200
            sparkle(tx * TS + 4, ty * TS - 4, 5)
            checkCoins()
        } else OS.blip(160, 30)
        // bumping kills a beetle standing on top
        for (const b of bugs) {
            if (b.dead) continue
            if (Math.abs(b.x + 4 - (tx * TS + 4)) < 8 && Math.abs(b.y + 6 - ty * TS) < 3) { b.dead = 1; b.vy = -150; score += 100 }
        }
    }

    function checkCoins() {
        if (coins >= 100) { coins -= 100; lives++; music.powerUp.play() }
    }

    function dust(px: number, py: number, n: number) {
        for (const p of parts) {
            if (n <= 0) break
            if (p.life > 0) continue
            p.x = px; p.y = py; p.vx = (Math.random() - 0.5) * 40; p.vy = -Math.random() * 20; p.life = 0.3; p.c = 13
            n--
        }
    }
    function sparkle(px: number, py: number, n: number) {
        for (const p of parts) {
            if (n <= 0) break
            if (p.life > 0) continue
            p.x = px; p.y = py; p.vx = (Math.random() - 0.5) * 70; p.vy = -40 - Math.random() * 50; p.life = 0.5; p.c = 5
            n--
        }
    }

    function hurt() {
        if (inv > 0 || state != 0 || starT > 0) return
        hp--
        inv = 1.3
        vy = -170
        vx = -facing * 60
        music.zapped.play()
        if (hp <= 0) die()
    }

    function die() {
        state = 1
        stateT = 1.6
        vy = -260
        music.wawawawaa.play()
    }

    function respawn() {
        x = checkX
        y = 0
        for (let yy = 0; yy < LH; yy++) if (solidAt(x + 2, yy * TS)) { y = yy * TS - PH - 1; break }
        vx = 0; vy = 0; hp = 3; inv = 1
        camX = Math.max(0, Math.min(LW * TS - VW, x - 60))
    }

    function startLevel() {
        generate()
        buildWorldArt()
        scene.setBackgroundColor(wc(0))
        checkX = 3 * TS
        coinsAt = coins
        scoreAt = score
        boost = false
        canDouble = false
        pound = false
        starT = 0
        flipT = 0
        onMP = -1
        for (const p of parts) p.life = 0
        respawn()
        state = 4
        stateT = 1.6
    }

    function newGame(st: number[]) {
        lives = 3
        coins = 0
        score = 0
        level = 1
        if (st && st.length >= 4) { level = st[0]; lives = st[1]; coins = st[2]; score = st[3] }
        isNew = false
        best = OS.hiScore(5)
        startLevel()
    }

    // ---------- update ----------
    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.04, (now - last) / 1000))
        last = now
        animT += dt
        if (bumpT > 0) bumpT -= dt
        for (const p of parts) {
            if (p.life <= 0) continue
            p.life -= dt
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.vy += 300 * dt
        }

        if (state == 4) { stateT -= dt; if (stateT <= 0) state = 0; return }
        if (state == 3) return
        if (state == 1) {
            vy = Math.min(MAX_FALL, vy + GRAV * dt)
            y += vy * dt
            stateT -= dt
            if (stateT <= 0) {
                lives--
                if (lives < 0) {
                    state = 3
                    isNew = OS.submitScore(5, score)
                    best = OS.hiScore(5)
                } else {
                    // a lost life restarts this level from its beginning, as it was
                    coins = coinsAt
                    score = scoreAt
                    startLevel()
                }
            }
            return
        }
        if (state == 2) {
            stateT -= dt
            if (stateT <= 0) {
                level++
                startLevel()
                OS.saveLabel = "LEVEL " + level
                OS.save(true)
            }
            return
        }

        // ----- input -----
        let dir = 0
        if (controller.left.isPressed()) dir -= 1
        if (controller.right.isPressed()) dir += 1
        const jumpDown = controller.A.isPressed() || controller.up.isPressed()
        const top = controller.B.isPressed() ? SPRINT : RUN
        const pressed = jumpDown && !jumpHeld
        if (pressed) jumpBuf = BUFFER
        jumpHeld = jumpDown
        mpT += dt
        // ride the moving platform you stand on
        if (onMP >= 0) {
            const before = mpX[onMP] + (Math.sin((mpT - dt) * 1.3 + onMP) + 1) * 0.5 * mpR[onMP]
            moveX(mpPos(onMP) - before)
        }

        // ----- horizontal: accelerate, turn fast, brake with friction -----
        if (dir != 0) {
            facing = dir
            const a = onGround ? ACC : ACC_AIR
            const turning = vx * dir < 0
            vx += dir * a * (turning ? 1.8 : 1) * dt
            if (Math.abs(vx) > top) vx = vx > 0 ? Math.max(top, vx - FRICTION * dt) : Math.min(-top, vx + FRICTION * dt)
        } else if (onGround) {
            const f = FRICTION * dt
            vx = Math.abs(vx) <= f ? 0 : vx - (vx > 0 ? f : -f)
        }

        // ----- jumping: buffer + coyote + variable height -----
        if (onGround) { coyote = COYOTE; canDouble = true }
        else coyote -= dt
        if (jumpBuf > 0) jumpBuf -= dt
        if (jumpBuf > 0 && coyote > 0) {
            vy = -JUMP_V - Math.abs(vx) * 0.25
            onGround = false
            coyote = 0
            jumpBuf = 0
            OS.blip(520, 40)
        } else if (pressed && !onGround && coyote <= 0 && canDouble) {
            // double jump: a second, slightly weaker boost with a puff of air
            canDouble = false
            boost = false
            vy = -JUMP_V * 0.92
            jumpBuf = 0
            flipT = 0.35
            dust(x + PW / 2, y + PH, 5)
            OS.blip(780, 40)
        }
        if (flipT > 0) flipT -= dt
        if (vy >= 0) boost = false
        if (!jumpDown && !boost && vy < -JUMP_CUT) vy = -JUMP_CUT
        // GROUND POUND: Down in the air slams straight down (it even breaks spiky shells)
        if (!onGround && !pound && controller.down.isPressed() && coyote <= 0) { pound = true; vx = 0; vy = 80; OS.blip(200, 40) }
        vy = Math.min(pound ? 440 : MAX_FALL, vy + GRAV * dt)
        if (starT > 0) starT -= dt


        // ----- move with sub-steps (never more than 3px at once) -----
        onGround = false
        onMP = -1
        let mx = vx * dt
        let my = vy * dt
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 3))
        for (let s = 0; s < steps; s++) {
            moveX(mx / steps)
            moveY(my / steps)
        }
        // the screen's left edge is a wall: no going back
        if (x < camX) { x = camX; if (vx < 0) vx = 0 }

        if (onGround && pound) {
            pound = false
            dust(x + PW / 2, y + PH, 8)
            OS.blip(90, 90)
            const gx = Math.floor((x + PW / 2) / TS)
            const gy = Math.floor((y + PH + 1) / TS)
            if (getT(gx, gy) == T_GEM) bump(gx, gy)            // pound a gem block open from above
            for (const b of bugs) if (!b.dead && Math.abs(b.x + 4 - x - 3) < 18 && Math.abs(b.y + 6 - y - PH) < 6) { b.dead = 1; b.vy = -150; score += 100 }
        }
        if (onGround && Math.abs(vx) > 1) animT += dt * Math.abs(vx) / 40

        // ----- tiles touched: coins, spikes, flag -----
        const tx0 = Math.floor(x / TS)
        const tx1 = Math.floor((x + PW - 1) / TS)
        const ty0 = Math.floor(y / TS)
        const ty1 = Math.floor((y + PH - 1) / TS)
        for (let ty = ty0; ty <= ty1; ty++)
            for (let tx = tx0; tx <= tx1; tx++) {
                const t = getT(tx, ty)
                if (t == T_COIN) {
                    setT(tx, ty, 0)
                    coins++
                    score += 50
                    sparkle(tx * TS + 4, ty * TS + 4, 3)
                    OS.blip(1500, 30)
                    checkCoins()
                } else if (t == T_SPIKE) {
                    if (y + PH - 1 >= ty * TS + 3) hurt()
                } else if (t == T_SPRING) {
                    if (vy >= 0 && y + PH - 1 >= ty * TS + 2) {
                        y = ty * TS + 2 - PH
                        vy = -JUMP_V * 1.55
                        boost = true
                        onGround = false
                        coyote = 0
                        jumpBuf = 0
                        canDouble = true
                        bumpT = 0.15; bumpI = ty * LW + tx
                        dust(x + PW / 2, y + PH, 4)
                        OS.blip(900, 60)
                    }
                } else if (t == T_POLE || t == T_FLAG) {
                    if (state == 0) {
                        state = 2
                        stateT = 2.2
                        score += 1000 + Math.max(0, (LH - ty) * 100)
                        music.powerUp.play()
                    }
                }
            }
        if (y > LH * TS + 8) die()

        // ----- beetles -----
        for (let i = bugs.length - 1; i >= 0; i--) {
            const b = bugs[i]
            let bx = b.x
            let by = b.y
            let bv = b.vy
            if (bx < camX - 24 || by > LH * TS + 8) { bugs.removeAt(i); continue }   // left behind the wall / fell out
            if (Math.abs(bx - x) > 200) continue        // asleep off-screen
            if (b.dead) {
                b.dead += dt
                if (!b.flat) { bv += GRAV * dt; b.y = by + bv * dt; b.vy = bv }   // knocked off: tumble out
                if (b.dead > 2) bugs.removeAt(i)
                continue
            }
            b.t += dt
            const k = b.kind
            if (k == 2) {                            // bat: swoops in a wave
                if (bv == 0) bv = by
                bx += b.vx * 0.8 * dt
                by = bv + Math.sin(b.t * 3) * 12
                if (b.t > 4) { b.t = 0; b.vx = -b.vx }
            } else {
                bv = Math.min(MAX_FALL, bv + GRAV * dt)
                by += bv * dt
                if (solidAt(bx + 1, by + 6) || solidAt(bx + 6, by + 6)) {
                    by = Math.floor((by + 6) / TS) * TS - 6
                    bv = 0
                    if (k == 1 && b.t > 1.2) { b.t = 0; bv = -230 }       // hopper
                    // turn at walls and ledges
                    const ahead = b.vx > 0 ? bx + 8 : bx - 1
                    if (solidAt(ahead, by + 2) || !solidAt(ahead, by + 8) || getT(Math.floor(ahead / TS), Math.floor((by + 2) / TS)) == T_SPIKE) b.vx = -b.vx
                }
                bx += b.vx * dt * (k == 3 ? 0.7 : 1)
            }
            b.x = bx
            b.y = by
            b.vy = bv
            // player contact
            if (x + PW > bx + 1 && x < bx + 9 && y + PH > by + 1 && y < by + 7) {
                if (starT > 0 || (vy > 0 && y + PH - by < 7 && (k < 3 || pound))) {
                    b.dead = 1
                    b.flat = k == 0 && starT <= 0
                    b.vy = -150
                    if (starT <= 0) vy = jumpDown ? -JUMP_V : -190
                    pound = false
                    score += 100
                    dust(bx + 4, by + 4, 4)
                    OS.blip(300, 60)
                } else hurt()
            }
        }
        if (inv > 0) inv -= dt

        // ----- camera: eased look-ahead, but it only ever scrolls forward -----
        const target = Math.max(0, Math.min(LW * TS - VW, x + 22 - VW / 2))
        if (target > camX) camX += (target - camX) * Math.min(1, dt * 5)
    }

    // ---------- render ----------
    function render(t: Image) {
        const cx = Math.floor(camX)
        t.fill(wc(0))
        if (world == 2) t.fillRect(0, 0, VW, 30, 12)
        if (world == 4) t.fillCircle(30, 22, 9, 13)
        // parallax
        const cOff = Math.floor(cx * 0.15) % 200
        for (let k = 0; k < 3; k++) t.drawTransparentImage(cloudImg, ((k * 70 - cOff) % 210 + 210) % 210 - 30, world == 2 ? 0 : 12 + k * 7)
        const f = Math.floor(cx * 0.3) % VW
        t.drawTransparentImage(hillsFar, -f, 60)
        t.drawTransparentImage(hillsFar, VW - f, 60)
        const n = Math.floor(cx * 0.55) % VW
        t.drawTransparentImage(hillsNear, -n, 80)
        t.drawTransparentImage(hillsNear, VW - n, 80)
        t.fillRect(0, 110, VW, 10, wc(8))
        if (world == 4) {                         // lava glows in the castle pits
            t.fillRect(0, 114, VW, 6, 2)
        }

        // tiles on screen only
        const tx0 = cx >> 3
        const ox = cx & 7
        const coinFrame = Math.floor(animT * 5) % 2 == 0
        for (let tx = 0; tx <= 20; tx++) {
            const wx = tx0 + tx
            if (wx >= LW) break
            for (let ty = 0; ty < LH; ty++) {
                const id = tiles[ty * LW + wx]
                if (!id) continue
                const im = id == T_COIN && !coinFrame ? coin2 : tileImg[id]
                const lift = bumpT > 0 && bumpI == ty * LW + wx ? -2 : 0
                t.drawTransparentImage(im, tx * TS - ox, ty * TS + lift)
            }
        }
        // moving platforms
        for (let i = 0; i < mpX.length; i++) {
            const px = Math.floor(mpPos(i)) - cx
            if (px > VW || px + mpW[i] < 0) continue
            t.fillRect(px, mpY[i], mpW[i], 5, wc(5))
            t.fillRect(px, mpY[i], mpW[i], 1, 1)
            t.fillRect(px, mpY[i] + 4, mpW[i], 1, wc(6))
        }
        // enemies
        for (const b of bugs) {
            const sx = Math.floor(b.x) - cx
            if (sx < -8 || sx > VW) continue
            const fr = Math.floor(animT * 6) % 2
            const im = BUGS[b.kind * 2 + fr]
            if (b.dead && b.flat) t.drawTransparentImage(bugFlat, sx - 1, Math.floor(b.y) + 3)
            else t.drawTransparentImage(im, sx - 1, Math.floor(b.y) - 2)
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y), p.c)


        // hero
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0)) {
            let fr = 0
            if (state == 1 || !onGround) fr = 3
            else if (Math.abs(vx) > 5) fr = 1 + Math.floor(animT * 2) % 2
            let im = facing > 0 ? heroR[fr] : heroL[fr]
            if (flipT > 0 && Math.floor(flipT * 12) % 2 == 0) im = facing > 0 ? heroL[3] : heroR[3]   // double-jump twirl
            const hx = Math.floor(x) - cx - 2
            const hy = Math.floor(y) - 3
            t.drawTransparentImage(im, hx, hy)
            if (starT > 0) t.drawRect(hx - 1, hy - 1, 12, 13, [5, 2, 7, 9][Math.floor(animT * 12) % 4])
        }

        // HUD
        for (let i = 0; i < 3; i++) {
            if (i < hp) t.drawTransparentImage(heartImg, 3 + i * 9, 3)
            else t.drawRect(3 + i * 9, 3, 7, 6, 2)
        }
        t.drawTransparentImage(tileImg[T_COIN], 34, 2)
        OS.shadow(t, "x" + coins, 43, 3, 1, 15, image.font5)
        OS.shadow(t, "" + score, 74, 3, 1, 15, image.font5)
        OS.shadow(t, "L" + level + " x" + Math.max(0, lives), 124, 3, 1, 15, image.font5)

        if (state == 4) {
            t.fillRect(30, 40, 100, 30, 15)
            t.drawRect(30, 40, 100, 30, 5)
            OS.center(t, "LEVEL " + level, 44, 5, image.font8)
            OS.center(t, WNAME[world], 55, 1, image.font5)
            OS.center(t, "LIVES " + lives, 62, 11, image.font5)
        }
        if (state == 2) OS.center(t, "LEVEL CLEAR!", 40, Math.floor(stateT * 6) % 2 == 0 ? 5 : 1, image.font8)
        if (state == 3) {
            OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 5)
            OS.center(t, "RETRY = LEVEL " + level, 69, 5, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(9)
        buildAssets()
        newGame(OS.loadState())
        OS.onSave(function () {
            if (state == 1 || state == 3) return null          // not while dying
            OS.saveLabel = "LEVEL " + level
            return [level, Math.max(0, lives), coinsAt, scoreAt]
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state != 3) return
            // GAME OVER: try the same level again with fresh lives
            lives = 3
            coins = 0
            score = 0
            startLevel()
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) OS.toMenu() })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        return img`
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 1 1 1 1 1 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 5 5 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 4 5 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 5 5 5 9 9 9 9 9
9 9 9 9 9 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 1 f 9 9 9 9 e e e e e e e e 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 e d d d d d d e 9 9
9 9 9 9 7 7 7 7 7 7 9 9 9 9 e e e e e e e e 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 4 4 4 4 4 4 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 f 9 9 f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 f 9 9 f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
        `
    }

    OS.register(5, "PIP'S QUEST", "Platformer, 5 worlds", "ACTION", start, icon,
        "LEFT/RT=RUN;A / UP=JUMP (HOLD);JUMP AIR=DOUBLE JUMP;B HOLD=SPRINT;AIR+DOWN=GROUND POUND;STOMP=BEETLE,HOP,BAT;SPIKY=POUND IT;HEAD BUMP=GEM BLOCKS;STAR=INVINCIBLE;SPRING=SUPER BOUNCE;100 COINS=EXTRA LIFE;FLAG=LEVEL CLEAR")
}

// ============================================================
//  GAME 10: NIGHT HUNTER - gothic action platformer
//   Left/Right walk, Down crouch, B jump (committed arc: choose
//   your jump before you leave the ground), A crack the whip,
//   Up + A throw your sub-weapon (costs 1 heart): DAGGER, AXE,
//   HOLY WATER (flames on the floor) or CROSS (flies back to you).
//   Whip candles for hearts and items, whip cracked walls for
//   meat. Getting hit knocks you back - mind the pits.
//   Under the blood moon: odd stages end with the VAMPIRE LORD
//   (teleports, fireballs, bat swarms), even stages with the NIGHT WYRM.
//   STORY: the hunter KAEL climbs Count VORAS's castle to save his sister
//   ELIN before the full moon turns her, helped by old OSWIN and SISTER
//   MARA. Seven story stages with portrait dialogue, then ENDLESS NIGHT.
//
//  Tech: enemies and candles sleep until on screen; one shared pool for
//  enemy projectiles; the night sky is pre-rendered once and the
//  pillars are 2 fillRects each for parallax; all actors are drawn
//  from rectangles so no sprite sheets are stored.
// ============================================================
namespace Night {
    const PAL = hex`000000f0f0e8d02828701818ffd848ff8020e8c8b06a3a2a6a6a803a3a503a1848180820e03838e0d8c058a0480a0810`
    // 1 white | 2 blood | 3 dark blood | 4 flame | 5 orange | 6 pale skin | 7 leather | 8 stone | 9 dark stone
    // 10 night purple | 11 deep night | 12 blood moon | 13 bone | 14 ghoul green | 15 black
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
    const M_LORD = 6
    const I_HEART = 0
    const I_BIG = 1
    const I_BAG = 2
    const I_DAGGER = 3
    const I_AXE = 4
    const I_WHIP = 5
    const I_MEAT = 6
    const I_HOLY = 7
    const I_CROSS = 8
    const NP = 12

    // ---- story art (generated by art/night_art.py) ----
    const PORT: Image[] = [
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 4 4 4 4 4 4 f f . . . . . . .
        . . . . . . f 4 4 4 4 4 4 4 4 4 4 f . . . . . .
        . . . . . f 4 4 4 4 1 4 4 4 4 4 4 4 f . . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 6 4 4 4 4 4 4 6 4 4 4 f . . . .
        . . . . f 4 4 4 5 5 5 6 6 6 5 5 4 4 4 f . . . .
        . . . . f 4 4 4 6 6 6 6 6 6 6 6 6 6 7 f . . . .
        . . . . f 6 6 6 6 1 a 6 6 6 a 1 6 6 7 f . . . .
        . . . . f 6 6 6 6 1 a 6 6 6 a 1 6 6 7 f . . . .
        . . . . f 7 7 6 6 3 6 6 6 6 6 6 6 7 7 f . . . .
        . . . . . f f 6 3 3 6 6 7 6 6 6 7 f f . . . . .
        . . . . . . f 7 3 6 6 6 6 6 6 6 7 f . . . . . .
        . . . . . . . f 7 7 6 f f f 7 7 f . . . . . . .
        . . . . . . f f f f 6 6 6 7 f f f f . . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . f f 7 2 2 2 2 2 2 2 2 2 2 2 2 7 f f . . .
        . . f 7 7 7 7 7 7 7 7 7 7 7 2 2 2 2 7 7 7 f . .
        . f 7 7 7 7 7 7 7 7 7 7 7 7 2 2 2 2 7 7 7 7 f .
        f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 3 3 3 3 3 f
    `,
    img`
        . . . . . . . . . 9 9 9 9 9 9 . . . . . . . . .
        . . . . . . . 9 9 f f f f f f 9 9 . . . . . . .
        . . . . . . 9 f f f f f f f f f f 9 . . . . . .
        . . . . . 9 f f f f f f f f f f f f 9 . . . . .
        . . . . 9 1 1 1 1 1 1 1 1 1 1 1 1 1 1 9 . . . .
        . . . . 9 1 1 1 1 1 1 1 1 1 1 1 1 1 1 9 . . . .
        . . . 9 f f f 6 6 6 6 6 6 6 6 6 d f f f 9 . . .
        . . . 9 f f 1 6 6 6 6 6 6 6 6 6 6 1 f f 9 . . .
        . . . 9 f f 6 6 6 6 6 6 6 6 6 6 6 d f f 9 . . .
        . . . 9 f f 6 6 6 6 6 6 6 6 6 6 6 6 f f 9 . . .
        . . . 9 f 6 6 6 6 6 6 6 6 6 6 6 6 6 d f 9 . . .
        . . . 9 f 6 6 6 6 1 b 6 6 6 b 1 6 6 d f 9 . . .
        . . . 9 f 6 6 6 6 1 b 6 6 6 b 1 6 6 d f 9 . . .
        . . . 9 f 6 6 6 6 6 6 6 6 6 6 6 6 6 d f 9 . . .
        . . . . 9 f 1 6 6 6 6 6 d 6 6 6 d 1 f 9 . . . .
        . . . . 9 f f 6 6 6 6 6 6 6 6 6 d f f 9 . . . .
        . . . . . 9 f f 6 6 6 3 3 3 6 d f f 9 . . . . .
        . . . . . . 9 f f 1 6 6 6 d 1 f f 9 . . . . . .
        . . . . . . . 9 9 f f f f f f 9 9 . . . . . . .
        . . . . . 9 9 9 f 1 1 4 4 1 1 f 9 9 9 . . . . .
        . . . 9 9 f f f f 1 4 4 4 4 1 f f f f 9 9 . . .
        . . 9 f f f f f f 1 1 4 4 1 1 f f f f f f 9 . .
        . 9 f f f f f f f 1 1 4 4 1 1 f f f f f f f 9 .
        . 9 9 9 9 9 9 9 9 1 1 1 1 1 1 9 9 9 9 9 9 9 9 .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . f f f f f f f f f f f f . . . . . .
        . . . . . f f f f f f f f f f f f f f . . . . .
        . . . . . f f f f f f f f f f f f f f . . . . .
        . . . . . f f f f f f f f f f f f f f . . . . .
        . . . . . f f f f f f f f f f f f f f . . . . .
        . . . . . f f 1 f f f f f f f f 1 f f . . . . .
        . . . . . f f 1 1 1 1 1 1 1 1 1 1 f f . . . . .
        . . . . . f f 1 f f f 1 1 1 f f f f f . . . . .
        . . . . . f f 1 1 1 1 1 1 1 1 1 1 f f . . . . .
        . f f . f 1 1 1 1 1 2 1 1 1 2 1 1 1 d f . f f .
        f 3 3 f f 1 1 1 1 1 2 1 1 1 2 1 1 1 d f f 3 3 f
        . f 3 3 f d d 1 1 1 1 1 1 1 1 1 1 d d f 3 3 f .
        . f 2 3 3 f f 1 1 1 1 1 d 1 1 1 d f f 3 3 2 f .
        f 2 2 2 2 3 f d 1 1 1 1 1 1 1 1 d f 3 2 2 2 2 f
        f 2 2 2 2 2 2 f d d 1 3 3 3 d d f 2 2 2 2 2 2 f
        f 2 2 2 2 2 2 f f f 1 d d d 1 f f 2 2 2 2 2 2 f
        f 2 2 2 2 2 f . . . f f f f f . . f 2 2 2 2 2 f
        f 2 2 2 2 f . . f f f c c f f f . . f 2 2 2 2 f
        f 2 2 2 f f f f f f f c c f f f f f f f 2 2 2 f
        2 2 2 f f f f f f f f f f f f f f f f f f 2 2 2
        2 2 f f f f f f f f f f f f f f f f f f f f 2 2
        2 b b b b b b b b b b b b b b b b b b b b b b 2
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 4 4 4 4 4 4 f f . . . . . . .
        . . . . . . f 4 4 4 4 4 4 4 4 4 4 f . . . . . .
        . . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 f . . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 6 6 4 4 4 4 4 4 6 6 4 4 f . . . .
        . . . . f 4 4 6 6 6 6 6 6 6 6 6 6 4 4 f . . . .
        . . . . f 4 4 6 6 6 6 6 6 6 6 6 6 4 4 f . . . .
        . . . . f 4 4 6 6 1 a 6 6 6 a 1 6 4 4 f . . . .
        . . . . f 4 4 6 6 1 a 6 6 6 a 1 6 4 4 f . . . .
        . . . . f 4 4 6 6 6 6 6 6 6 6 6 6 4 4 f . . . .
        . . . . f 4 4 6 6 6 6 6 d 6 6 6 d 4 4 f . . . .
        . . . . f 4 4 6 6 6 6 6 6 6 6 6 d 4 4 f . . . .
        . . . . f 4 4 4 6 2 2 2 2 2 6 d 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 6 6 6 d 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f f . . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f .
        f d d d d d d d d d d d d d d d d d d d d d d f
    `,
    img`
        . . . . . . . f f 8 8 8 8 8 8 f f . . . . . . .
        . . . . . . f 8 8 8 8 8 8 8 8 8 8 f . . . . . .
        . . . . . f 8 8 8 8 8 8 8 8 8 8 8 8 f . . . . .
        . . . . f 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f . . . .
        . . . f 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 f . . .
        . . . f 8 8 8 8 8 8 6 6 6 6 8 8 8 8 8 9 f . . .
        . . . f 8 8 8 8 6 6 6 6 6 6 6 6 8 8 8 8 f . . .
        . . f 8 8 8 8 6 6 6 6 6 6 6 6 6 7 8 8 8 9 f . .
        . . f 8 8 8 8 6 6 6 6 6 6 6 6 6 6 8 8 8 9 f . .
        . . f 8 8 8 6 6 6 6 6 6 6 6 6 6 6 7 8 8 9 f . .
        . . f 8 8 8 6 6 1 1 1 6 6 6 1 1 1 6 8 8 9 f . .
        . . f 8 8 6 6 6 6 6 6 6 6 6 6 6 6 6 7 8 9 f . .
        . . f 9 8 6 6 6 6 1 4 6 6 6 4 1 6 6 7 8 9 f . .
        . . . f 8 6 6 6 6 1 4 6 6 6 4 1 6 6 7 9 f . . .
        . . . f 8 6 6 6 6 6 6 6 6 6 6 6 6 6 7 9 f . . .
        . . . f 9 8 8 6 6 6 6 6 7 6 6 6 7 8 8 9 f . . .
        . . . . f 9 8 6 1 1 1 1 1 1 1 1 7 8 9 f . . . .
        . . . . . f 9 8 1 1 1 1 1 1 1 1 8 9 f . . . . .
        . . . . . . f 9 8 1 1 1 1 1 1 8 9 f . . . . . .
        . . . . . f f f 9 1 1 1 1 1 1 9 f f f . . . . .
        . . . f f 9 9 9 9 1 1 1 1 1 1 9 9 9 9 f f . . .
        . . f 9 9 9 9 9 9 9 1 1 1 1 9 9 9 9 9 9 9 f . .
        . f 9 9 9 9 9 9 9 9 9 1 1 9 9 9 9 9 9 9 9 9 f .
        . f f f f f f f f f f f f f f f f f f f f f f .
    `
    ]
    const NPC: Image[] = [
    img`
        . . f 8 8 8 8 f . . . .
        . f 8 8 8 8 8 8 f . . .
        . f 8 8 8 8 8 8 f . . .
        . f 8 8 8 8 8 8 f . . .
        . f 8 6 6 6 6 8 f . . .
        . f 8 6 f 6 6 8 f f . .
        . f 9 6 6 6 6 9 9 7 f .
        . f 9 1 1 1 1 1 9 7 f .
        . f 9 1 1 1 1 1 9 7 f .
        . f 9 9 9 9 9 9 9 7 f .
        . f 9 9 9 9 9 9 4 4 4 f
        . f 9 9 9 9 9 9 4 1 4 f
        . f 9 9 9 9 9 9 4 4 4 f
        . f 9 9 9 9 9 9 4 4 4 f
        . f 9 9 9 9 9 9 9 f f .
        . . f f f f f f f . . .
    `,
    img`
        . . 9 f f f f 9 . . . .
        . 9 f f f f f f 9 . . .
        . 9 f f f f f f 9 . . .
        . 9 f 1 1 1 1 f 9 . . .
        . 9 f 1 f 6 1 f 9 . . .
        . 9 f 1 6 6 1 f 9 . . .
        . 9 f 1 1 1 1 f 9 . . .
        . 9 f f f f f f 9 . . .
        . 9 f f 4 4 f f 9 . . .
        . 9 f 4 4 4 4 f 9 . . .
        . 9 f f 4 4 f f 9 . . .
        9 f f f 4 4 f f f 9 . .
        9 f f f f f f f f 9 . .
        9 f f f f f f f f 9 . .
        9 f f f f f f f f 9 . .
        . 9 9 9 9 9 9 9 9 . . .
    `
    ]

    // ---- story: KAEL climbs Count Voras's castle to save his sister ELIN (stages 1-7) ----
    const NAMES = ["KAEL", "SISTER MARA", "COUNT VORAS", "ELIN", "OSWIN"]
    const STORY_END = 7
    let npcK = -1                   // the character standing at the stage start (0 Oswin, 1 Mara)
    function story(lines: string[], done: () => void) { OS.story(lines, NAMES, PORT, [15, 2, 1, 4], done, null) }
    function stageLines(): string[] {
        if (stage == 1) return [
            "4:YOU'RE THE HUNTER? GOOD. THE COUNT TOOK YOUR SISTER AT MOONRISE.",
            "0:ELIN... WHERE IS SHE?",
            "4:THE CASTLE ON THE HILL. UNDER THE BLOOD MOON, VORAS CANNOT DIE.",
            "0:THEN I'M GOING IN AFTER HER."]
        if (stage == 2) return [
            "1:STOP, YOU'RE BLEEDING! I AM SISTER MARA, OF THE OLD CHAPEL.",
            "1:HOLY WATER BURNS THEM, AND THE CROSS RETURNS TO A TRUE HAND.",
            "1:THE NIGHT WYRM STANDS BETWEEN YOU. IT FEARS ONLY STEEL."]
        if (stage == 3) return [
            "3:(A WHISPER) KAEL... I CAN HEAR YOU. THE MOON IS SO RED...",
            "0:ELIN! HOLD ON - I'M COMING!"]
        if (stage == 4) return [
            "4:HUNTER! THE GRAVES ARE EMPTY. THE DEAD ARE RISING."]
        if (stage == 5) return [
            "1:KAEL, LISTEN TO ME. ELIN ISN'T SLEEPING. SHE IS BEING TURNED.",
            "1:WHEN THE MOON IS FULL, HIS BITE TAKES HER FOREVER."]
        if (stage == 6) return [
            "3:KAEL... I CAN'T FEEL MY HANDS. THE BLOOD SINGS TO ME...",
            "0:FIGHT IT, ELIN! REMEMBER HOME! I'M ALMOST THERE!"]
        if (stage == 7) return [
            "4:THE KEEP. VORAS WAITS ON THE HIGHEST STAIR, AND ELIN WITH HIM.",
            "1:I WILL PRAY FOR YOU. NOW GO - THE MOON IS NEARLY FULL."]
        if (stage == STORY_END + 1) return ["4:THE NIGHT IS ENDLESS NOW, HUNTER. HOW FAR CAN YOU CLIMB?"]
        return []
    }
    function bossLines(): string[] {
        if (stage == 1) return [
            "2:A HUNTER. HOW QUAINT. YOUR FATHER CAME HERE TOO.",
            "0:WHERE IS ELIN, VORAS?",
            "2:SAFE. ASLEEP. SHE WILL WAKE AS MY BRIDE WHEN THE MOON IS FULL.",
            "0:NOT WHILE I'M BREATHING."]
        if (stage == 2) return ["0:SO THAT'S THE WYRM. HE KEEPS PETS NOW."]
        if (stage == 3) return [
            "2:STILL CLIMBING? ELIN CALLS YOUR NAME IN HER SLEEP.",
            "0:SHE'LL CALL IT AWAKE, VORAS. WHEN YOU'RE DUST."]
        if (stage == 4) return ["0:ANOTHER WYRM... THE COUNT IS AFRAID OF ME."]
        if (stage == 5) return [
            "2:YOUR FATHER STOOD WHERE YOU STAND. HE FELL. YOU WILL FALL.",
            "0:MY FATHER DIDN'T HAVE SISTER MARA'S HOLY WATER."]
        if (stage == 6) return ["0:THE LAST GUARD. THE KEEP IS RIGHT BEHIND IT."]
        if (stage == 7) return [
            "2:ENOUGH! TONIGHT THE MOON IS MINE - AND SO IS SHE.",
            "3:KAEL... RUN... HE'S TOO STRONG...",
            "0:FOR ELIN. FOR FATHER. THIS ENDS NOW, VORAS!"]
        return []
    }
    function clearLines(): string[] {
        if (stage == 1 || stage == 3 || stage == 5) return ["2:(FADING) YOU WOUND ONLY MY SHADOW... CLIMB HIGHER, HUNTER."]
        if (stage == STORY_END) return [
            "2:IMPOSSIBLE... THE BLOOD MOON... FADES...",
            "3:KAEL? KAEL! THE COLD IS GONE... I'M ME AGAIN!",
            "0:I'VE GOT YOU. WE'RE GOING HOME.",
            "4:BUT EVIL NEVER SLEEPS FOREVER. ENDLESS NIGHT AWAITS."]
        return []
    }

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
    let heroR: Image[] = []         // stand, walk1, walk2, jump, crouch
    let heroL: Image[] = []
    let ghoulImg: Image[] = []
    let skelImg: Image[] = []
    let knightImg: Image = null
    let batImg: Image[] = []
    let lordImg: Image = null
    let lordCast: Image = null
    let lordL: Image = null
    let lordCastL: Image = null
    let mobs: Mob[] = []
    let items: Item[] = []
    let candles: number[] = []          // packed x*1000 + y, -1 when broken
    let clock: OS.Clock = null
    // projectile pool: kind 0 bone, 1 fireball, 2 dagger, 3 axe, 4 holy water flask, 5 holy fire, 6 cross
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
    let sub = 0                 // 0 none, 1 dagger, 2 axe, 3 holy water, 4 cross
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
    function flipAll(src: Image[]): Image[] {
        const out: Image[] = []
        for (const im of src) out.push(OS.flipped(im))
        return out
    }

    function buildArt() {
        tileImg = [null,
            img`
8 8 8 8 8 8 8 8
8 1 1 1 1 1 1 8
8 9 9 9 9 9 9 8
9 9 9 9 9 9 9 9
8 9 9 9 9 8 9 9
9 9 9 9 3 9 9 9
9 9 8 9 9 9 9 9
9 9 9 9 9 9 9 9
`,
            img`
9 9 9 9 9 9 9 9
9 b 9 9 9 b 9 9
b b b b b b b b
9 9 9 b 9 9 9 9
9 9 9 b 9 9 3 9
b b b b b b b b
9 b 9 9 9 9 b 9
9 9 9 9 9 9 9 9
`,
            img`
8 8 8 8 8 8 8 8
8 1 1 1 1 1 8 9
8 1 8 8 8 8 8 9
8 1 8 8 8 8 8 9
8 1 8 8 8 8 8 9
8 1 8 8 8 8 8 9
8 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9
`,
            img`
8 8 8 8 8 8 8 8
8 1 1 1 1 1 8 9
8 1 8 b 8 8 8 9
8 1 8 b b 8 8 9
8 1 8 8 b 8 8 9
8 1 8 8 8 b 8 9
8 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9
`
        ]
        heroR = [
            img`
. . . . 4 4 4 . . . . .
. . . 4 4 4 4 4 . . . .
. . . 4 6 6 6 . . . . .
. . . 6 6 f 6 . . . . .
. . . . 6 6 6 . . . . .
. . 2 3 7 7 7 7 . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 6 6 . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 . . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 . . 7 7 . . . .
. . 7 7 . . 7 7 . . . .
. . 7 7 . . 7 7 . . . .
. . 9 9 . . 9 9 . . . .
. . 9 9 . . 9 9 . . . .
. 9 9 9 . 9 9 9 . . . .
`,
            img`
. . . . 4 4 4 . . . . .
. . . 4 4 4 4 4 . . . .
. . . 4 6 6 6 . . . . .
. . . 6 6 f 6 . . . . .
. . . . 6 6 6 . . . . .
. . 2 3 7 7 7 7 . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 6 6 . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 . . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 . . . 7 7 . . .
. 7 7 . . . . . 7 7 . .
. 7 7 . . . . . 7 7 . .
. 9 9 . . . . . 9 9 . .
9 9 . . . . . . . 9 9 .
9 . . . . . . . . . 9 .
`,
            img`
. . . . 4 4 4 . . . . .
. . . 4 4 4 4 4 . . . .
. . . 4 6 6 6 . . . . .
. . . 6 6 f 6 . . . . .
. . . . 6 6 6 . . . . .
. . 2 3 7 7 7 7 . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 6 6 . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 . . . . .
. . 7 7 7 7 7 7 . . . .
. . . 7 7 7 7 . . . . .
. . . 7 7 7 . . . . . .
. . . 7 7 . 7 . . . . .
. . . 9 9 . 9 . . . . .
. . . 9 9 . 9 9 . . . .
. . 9 9 9 . . . . . . .
`,
            img`
. . . . 4 4 4 . . . . .
. . . 4 4 4 4 4 . . . .
. . . 4 6 6 6 . . . . .
. . . 6 6 f 6 . . . . .
. . . . 6 6 6 . . . . .
. . 2 3 7 7 7 7 . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 6 6 . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 . . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 . . 7 7 . . . .
. . 9 9 9 . 9 9 . . . .
. . . 9 9 . 9 9 9 . . .
. . . . . . . . . . . .
. . . . . . . . . . . .
`,
            img`
. . . . 4 4 4 . . . . .
. . . 4 4 4 4 4 . . . .
. . . 4 6 6 6 . . . . .
. . . 6 6 f 6 . . . . .
. . . . 6 6 6 . . . . .
. . 7 7 7 7 7 7 . . . .
. . 7 7 7 7 7 7 6 6 . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 7 7 . . .
. . 7 7 3 7 7 . . . . .
. . 9 9 . . 9 9 . . . .
. 9 9 9 . 9 9 9 . . . .
`
        ]
        heroL = flipAll(heroR)
        ghoulImg = [img`
. . e e e . . .
. e e e e e . .
. e 2 e 2 e . .
. e e e e e . .
. . e 3 e . . .
. a a a a a . .
e a a a a a e .
e . a a a . e .
e . a a a . . .
. . a a a . . .
. . a . a . . .
. . a . a . . .
. a a . a . . .
. e . . e e . .
. . . . . . . .
. . . . . . . .
`]
        ghoulImg.push(OS.flipped(ghoulImg[0]))
        skelImg = [img`
. . d d d . . .
. d d d d d . .
. d f 2 f d . .
. d d d d d . .
. . f d f . . .
. . . d . . . .
. d d d d d . .
d . d d d . d .
d . d d d . d .
. . d d d . . .
. . . d . . . .
. . d d d . . .
. . d . d . . .
. . d . d . . .
. d d . d d . .
. . . . . . . .
`]
        skelImg.push(OS.flipped(skelImg[0]))
        knightImg = img`
. . . 8 8 8 8 . . .
. . 8 8 8 8 8 8 . .
. . 8 f 2 f 8 8 . .
. . 8 8 8 8 8 8 . .
. . . 8 8 8 8 . . .
. 2 2 8 8 8 8 2 2 .
8 8 8 8 8 8 8 8 8 8
8 8 9 9 8 8 9 9 8 8
8 8 8 8 8 8 8 8 8 8
8 . 8 8 8 8 8 8 . 8
8 . 8 8 9 9 8 8 . 8
. . 8 8 8 8 8 8 . .
. . 8 8 . . 8 8 . .
. . 8 8 . . 8 8 . .
. . 9 9 . . 9 9 . .
. . 9 9 . . 9 9 . .
. 9 9 9 . . 9 9 9 .
. . . . . . . . . .
`
        batImg = [img`
b . . . . . . . . b
b b . . b b . . b b
. b b b b b b b b .
. . b 2 b b 2 b . .
. . . b b b b . . .
. . . . b b . . . .
`, img`
. . . . . . . . . .
. . . . b b . . . .
. b b b b b b b b .
b b b 2 b b 2 b b b
b . . b b b b . . b
. . . . b b . . . .
`]
        lordImg = img`
. . . . . f f . . . . . . .
. . . . f f f f . . . . . .
. . . . 6 6 6 6 . . . . . .
. . . . 2 f 2 f . . . . . .
. . . . 6 6 6 6 . . . . . .
. f f . . 6 6 . . f f . . .
f f f 3 f f f f 3 f f f . .
f f 3 3 f 2 2 f 3 3 f f . .
f f 3 3 f 2 2 f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 3 f f f f 3 3 f f . .
f f 3 f f f f f f f 3 f . .
f f f . f f . f f . f f f .
f f . . f f . . f f . . f .
. . . . f f . f f . . . . .
. . . . 9 9 . 9 9 . . . . .
. . . 9 9 9 . 9 9 9 . . . .
. . . . . . . . . . . . . .
`
        lordCast = lordImg.clone()
        lordCast.fillRect(0, 5, 3, 3, 0); lordCast.fillRect(10, 5, 3, 3, 0)
        lordCast.fillRect(0, 2, 3, 4, 15); lordCast.fillRect(10, 2, 3, 4, 15)
        lordCast.fillRect(1, 1, 2, 2, 6); lordCast.fillRect(11, 1, 2, 2, 6)
        lordL = OS.flipped(lordImg)
        lordCastL = OS.flipped(lordCast)
        // sky: purple night, a huge blood moon, castle with burning windows, bat silhouettes
        sky = image.create(160, 120)
        const bands = [11, 11, 11, 10, 10, 10]
        for (let i = 0; i < bands.length; i++) sky.fillRect(0, i * 20, 160, 20, bands[i])
        for (let y = 58; y < 62; y++) for (let x = (y & 1); x < 160; x += 2) sky.setPixel(x, y, 11)
        for (let i = 0; i < 40; i++) sky.setPixel((i * 53 + 7) % 160, (i * 29 + 3) % 56, i % 3 == 0 ? 13 : 1)
        sky.fillCircle(118, 30, 17, 3)
        sky.fillCircle(118, 30, 15, 12)
        sky.fillCircle(112, 25, 3, 2); sky.fillCircle(124, 35, 4, 2); sky.fillCircle(121, 22, 2, 2)
        for (let k = 0; k < 5; k++) {
            const bx = 20 + k * 27
            const by = 14 + (k * 11) % 26
            sky.drawLine(bx - 3, by - 1, bx, by + 1, 15); sky.drawLine(bx, by + 1, bx + 3, by - 1, 15)
        }
        sky.fillRect(6, 72, 148, 48, 15)
        const towers = [10, 34, 66, 98, 128]
        for (let k = 0; k < towers.length; k++) {
            const h = 30 + (k * 17) % 22
            const x = towers[k]
            sky.fillRect(x, 72 - h, 12, h, 15)
            for (let j = 0; j < 3; j++) sky.fillRect(x - 1 + j * 5, 69 - h, 3, 3, 15)
            sky.fillRect(x + 4, 76 - h, 3, 5, 4)
            sky.fillRect(x + 4, 86 - h, 3, 5, 2)
            sky.drawLine(x + 6, 72 - h - 10, x + 6, 72 - h - 2, 15)
        }
        for (let k = 0; k < 8; k++) sky.fillRect(14 + k * 18, 92, 3, 4, k % 2 ? 2 : 4)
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
        else if (r < 0.29) k = I_DAGGER
        else if (r < 0.33) k = I_AXE
        else if (r < 0.37) k = I_HOLY
        else if (r < 0.41) k = I_CROSS
        else if (r < 0.47 && !whipLong) k = I_WHIP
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
        if (boss) { boss.x = arenaX + 120; boss.y = boss.kind == M_LORD ? (LH - 2) * TS : 30; boss.st = 0; boss.t = 0 }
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
                else if (sub == 2) project(3, px + face * 4, py - 12, face * 70, -230)
                else if (sub == 3) project(4, px + face * 4, py - 12, face * 80, -120)
                else project(6, px + face * 6, py - 10, face * 150, 0)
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
            score += m.kind >= M_BOSS ? 3000 : (m.kind == M_KNIGHT ? 500 : (m.kind == M_SKEL || m.kind == M_WISP ? 300 : (m.kind == M_BAT ? 200 : 100)))
            if (m.kind >= M_BOSS) { clearT = 3.5; music.bigCrash.play(); story(clearLines(), null) }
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
                else if (it.kind == I_HOLY) sub = 3
                else if (it.kind == I_CROSS) sub = 4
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
            if (m.kind < M_BOSS && (m.x < left - 60 || m.x > right + 60)) { if (m.kind == M_ZOMBIE || m.kind == M_WISP) mobs.removeAt(i); continue }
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
            else if (m.kind == M_LORD) lordThink(m, dt)
            // contact
            const ghost = m.kind == M_LORD && m.st != 0
            const hw = m.kind == M_BOSS ? 11 : (m.kind == M_LORD ? 6 : 5)
            const top = m.kind == M_BOSS ? m.y - 8 : (m.kind == M_BAT || m.kind == M_WISP ? m.y - 4 : (m.kind == M_LORD ? m.y - 21 : m.y - 15))
            const bot = m.kind == M_BOSS ? m.y + 7 : (m.kind == M_BAT || m.kind == M_WISP ? m.y + 4 : m.y)
            if (!dead && !ghost && Math.abs(m.x - px) < hw + 3 && top < py && bot > py - (crouch ? 8 : 14)) {
                if (!(m.kind == M_ZOMBIE && m.t < 0.6)) hurt(m.kind >= M_BOSS || m.kind == M_KNIGHT ? 3 : 2, m.x)
            }
            if (!ghost && whipHits(m.x, (top + bot) / 2, hw)) { damageMob(m, 1); }
        }
        // projectiles
        for (let i = 0; i < NP; i++) {
            if (ql[i] <= 0) continue
            ql[i] -= dt
            const k = qk[i]
            if (k == 0 || k == 3 || k == 4) qvy[i] += 500 * dt
            if (k == 6) {                                      // cross: slows, turns, flies home
                const dir = px > qx[i] ? 1 : -1
                if (ql[i] < 2.55) qvx[i] += dir * 300 * dt
                qvx[i] = Math.max(-160, Math.min(160, qvx[i]))
                if (ql[i] < 2.2 && Math.abs(qx[i] - px) < 6 && Math.abs(qy[i] - (py - 10)) < 10) { ql[i] = 0; continue }
            }
            if (k != 5) {
                qx[i] += qvx[i] * dt
                qy[i] += qvy[i] * dt
            }
            if (k == 4 && solidAt(qx[i], qy[i])) {               // flask breaks: holy fire on the floor
                qk[i] = 5; ql[i] = 1.2; qy[i] = Math.floor(qy[i] / TS) * TS; qvx[i] = 0; qvy[i] = 0
                OS.blip(300, 60)
            }
            if (qy[i] > 130 || qx[i] < camX - 10 || qx[i] > camX + 170) { ql[i] = 0; continue }
            if (qk[i] >= 2) {
                for (const m of mobs) {
                    if (!m.alive || !m.awake) continue
                    const hw = m.kind == M_BOSS ? 12 : 6
                    const cy = m.kind == M_BOSS || m.kind == M_BAT || m.kind == M_WISP ? m.y : m.y - 8
                    if (m.kind == M_LORD && m.st != 0) continue
                    const ry = qk[i] == 5 ? 14 : (m.kind == M_BOSS ? 10 : 9)
                    const ty = qk[i] == 5 ? qy[i] - 6 : qy[i]
                    if (Math.abs(m.x - qx[i]) < hw + (qk[i] == 5 ? 4 : 0) && Math.abs((m.kind == M_LORD ? m.y - 10 : cy) - ty) < ry) {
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
        // boss trigger: the Vampire Lord on odd stages, the Night Wyrm on even ones
        if (!bossOn && px > arenaX + 40) {
            bossOn = true
            const lord = stage % 2 == 1
            boss = new Mob(lord ? M_LORD : M_BOSS, arenaX + 130, lord ? (LH - 2) * TS : 30)
            boss.hp = bossMax()
            boss.awake = true
            mobs.push(boss)
            music.siren.play()
            OS.toast(lord ? "THE VAMPIRE LORD" : "THE NIGHT WYRM")
            story(bossLines(), null)
        }
    }

    function bossMax(): number { return 14 + stage * 4 }

    // Vampire Lord: stand and cast, vanish in mist, reappear elsewhere (bats join at half health)
    function lordThink(m: Mob, dt: number) {
        const half = m.hp <= bossMax() / 2
        m.face = px < m.x ? -1 : 1
        if (m.st == 0) {
            m.cd -= dt
            if (m.cd <= 0.5 && m.cd + dt > 0.5) OS.blip(200, 200)
            if (m.cd <= 0) {
                for (let k = -1; k <= 1; k++) project(1, m.x + m.face * 6, m.y - 16, m.face * 70, k * 35)
                m.st = 1
                m.t = 0
            }
        } else if (m.st == 1) {          // fade out
            if (m.t > 0.7) {
                let nx = arenaX + 20 + Math.random() * 120
                if (Math.abs(nx - px) < 40) nx = px < arenaX + 80 ? arenaX + 140 : arenaX + 20
                m.x = nx
                m.st = 2
                m.t = 0
                if (half) for (let k = 0; k < 2; k++) { const b = new Mob(M_BAT, m.x, m.y - 30 - k * 10); b.awake = true; b.st = 1; mobs.push(b) }
            }
        } else if (m.t > 0.5) { m.st = 0; m.cd = half ? 1.1 : 1.6 }
    }

    function bossThink(m: Mob, dt: number) {
        const half = m.hp <= bossMax() / 2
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
                OS.saveLabel = "STAGE " + stage
                OS.save(true)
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
    function drawHero(t: Image, x: number, y: number) {
        const L = face > 0 ? heroR : heroL
        if (dead) { t.drawTransparentImage(L[4], x - 6, y - 12); return }
        const air = !onGround
        const cr = crouch && onGround
        let fr = 0
        if (cr) fr = 4
        else if (air) fr = 3
        else if (vx != 0) fr = 1 + Math.floor(walkT * 8) % 2
        const im = L[fr]
        const top = cr ? 6 : 0
        t.drawTransparentImage(im, x - 6, y - im.height)
        if (hurtT > 0 && Math.floor(hurtT * 20) % 2 == 0) t.fillRect(x - 3, y - 12 + top, 6, 4, 2)
        // whip: wind-up behind, then a lashing chain with a glowing tip
        const hx = face > 0 ? x + 3 : x - 3
        const wy = y - 11 + top
        if (whipT >= 0 && whipT < 0.1) {
            t.drawLine(hx, wy, face > 0 ? x - 10 : x + 10, wy - 7, 7)
        } else if (whipActive()) {
            const len = whipLen()
            const ex = face > 0 ? hx + len : hx - len
            t.drawLine(hx, wy, ex, wy, whipLong ? 13 : 7)
            for (let k = 4; k < len; k += 4) t.setPixel(face > 0 ? hx + k : hx - k, wy - 1, 9)
            t.fillRect(ex - 1, wy - 1, 3, 3, whipLong ? 4 : 13)
        }
    }

    function drawMob(t: Image, m: Mob, x: number, y: number) {
        const fl = m.flash > 0 && Math.floor(m.flash * 20) % 2 == 0
        if (fl && m.kind != M_BOSS) {
            // hit flash: a white silhouette box is enough at this size
            t.fillRect(x - 3, y - (m.kind == M_BAT || m.kind == M_WISP ? 3 : 14), 6, m.kind == M_BAT || m.kind == M_WISP ? 6 : 14, 1)
            return
        }
        if (m.kind == M_ZOMBIE) {
            // rising from the grave: drawn lower, the floor in front hides the legs
            const rise = Math.min(1, m.t / 0.6)
            const off = Math.floor(14 * (1 - rise))
            t.drawTransparentImage(ghoulImg[m.face > 0 ? 0 : 1], x - 4, y - 14 + off)
            if (off > 0) {
                const tx = Math.floor(m.x / TS)
                const ty = Math.floor(y / TS)
                for (let k = -1; k <= 1; k++) { const id = getT(tx + k, ty); if (id) t.drawImage(tileImg[id], (tx + k) * TS - Math.floor(camX), ty * TS) }
            }
        } else if (m.kind == M_BAT) {
            t.drawTransparentImage(batImg[m.st == 0 ? 0 : Math.floor(m.t * 10) % 2], x - 5, y - 3)
        } else if (m.kind == M_SKEL) {
            t.drawTransparentImage(skelImg[m.face > 0 ? 0 : 1], x - 4, y - 15)
        } else if (m.kind == M_WISP) {
            t.fillCircle(x, y, 3, 12)
            t.fillCircle(x, y, 1, 4)
            t.drawLine(x - Math.floor(m.vx / 15), y, x - Math.floor(m.vx / 6), y + 2, 3)
        } else if (m.kind == M_KNIGHT) {
            t.drawTransparentImage(knightImg, x - 5, y - 18)
            t.drawLine(m.face > 0 ? x + 4 : x - 4, y - 11, m.face > 0 ? x + 13 : x - 13, y - 11, 13)
            t.setPixel(m.face > 0 ? x + 13 : x - 13, y - 12, 1)
        } else if (m.kind == M_LORD) {
            if (m.st != 0 && Math.floor(m.t * 20) % 2 == 0) {
                for (let k = 0; k < 6; k++) t.setPixel(x - 6 + randint(0, 12), y - randint(0, 22), 3)   // red mist
                return
            }
            const casting = m.st == 0 && m.cd < 0.5
            const im = m.face > 0 ? (casting ? lordCast : lordImg) : (casting ? lordCastL : lordL)
            t.drawTransparentImage(im, x - 7, y - 22)
        } else if (m.kind == M_BOSS) {
            const flap = Math.floor(m.t * 8) % 2
            const c = fl ? 1 : 3
            t.fillRect(x - 6, y - 6, 12, 12, c)
            t.fillRect(x - 4, y - 10, 8, 4, c)
            t.fillRect(x - 3, y - 12, 2, 2, c); t.fillRect(x + 1, y - 12, 2, 2, c)
            t.setPixel(x - 2, y - 8, 4); t.setPixel(x + 2, y - 8, 4)
            t.fillRect(x - 2, y - 5, 4, 1, 1)
            for (let s = -1; s <= 1; s += 2) {
                const wy = flap ? -8 : 5
                t.drawLine(x + s * 6, y - 3, x + s * 14, y + wy, c)
                t.drawLine(x + s * 14, y + wy, x + s * 20, y + wy + 4, c)
                t.drawLine(x + s * 6, y + 2, x + s * 20, y + wy + 4, 11)
                t.drawLine(x + s * 10, y + 1, x + s * 14, y + wy, 2)
            }
        }
    }

    function render(t: Image) {
        const cx = Math.floor(camX)
        t.drawImage(sky, 0, 0)
        // parallax gothic arcade: pillars, pointed arches, stained glass and red banners
        const po = Math.floor(cx * 0.5) % 48
        for (let k = -1; k < 5; k++) {
            const x = k * 48 - po
            t.fillRect(x, 20, 10, 100, 9); t.fillRect(x, 20, 2, 100, 8)
            t.drawLine(x + 10, 20, x + 29, 4, 9); t.drawLine(x + 29, 4, x + 48, 20, 9)
            t.drawLine(x + 10, 21, x + 29, 5, 9); t.drawLine(x + 29, 5, x + 48, 21, 9)
            t.fillRect(x + 25, 24, 8, 18, 3); t.fillRect(x + 26, 25, 6, 16, 2); t.fillRect(x + 28, 25, 2, 16, 4); t.fillRect(x + 26, 32, 6, 1, 4)
            t.fillRect(x + 14, 22, 5, 16, 2); t.fillRect(x + 14, 38, 2, 3, 2); t.fillRect(x + 17, 38, 2, 3, 2)
        }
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
        // blood-red mist drifting over the floor
        const mo = Math.floor(control.millis() / 60) % 160
        for (let k = 0; k < 8; k++) { const fx = (k * 23 + mo) % 176 - 8; t.fillRect(fx, 108 + (k % 3), 12, 1, 3) }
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
            else if (it.kind == I_HOLY) { t.fillRect(x - 2, y - 6, 4, 6, 1); t.fillRect(x - 1, y - 5, 2, 4, 2); t.fillRect(x - 1, y - 8, 2, 2, 13) }
            else if (it.kind == I_CROSS) { t.fillRect(x - 1, y - 8, 2, 8, 4); t.fillRect(x - 3, y - 6, 6, 2, 4) }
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
            else if (qk[i] == 3) { const a = ql[i] * 12; t.drawLine(x - Math.round(Math.cos(a) * 3), y - Math.round(Math.sin(a) * 3), x + Math.round(Math.cos(a) * 3), y + Math.round(Math.sin(a) * 3), 8); t.setPixel(x, y, 7) }
            else if (qk[i] == 4) { t.fillRect(x - 1, y - 2, 3, 4, 1); t.setPixel(x, y - 1, 2) }
            else if (qk[i] == 5) { for (let k = -6; k <= 6; k += 3) { const h = 4 + ((k + Math.idiv(control.millis(), 60)) & 3); t.fillRect(x + k, y - h, 2, h, k % 2 == 0 ? 2 : 4) } }
            else { const a = ql[i] * 16; const ca = Math.round(Math.cos(a) * 4); const sa = Math.round(Math.sin(a) * 4); t.drawLine(x - ca, y - sa, x + ca, y + sa, 4); t.drawLine(x + sa, y - ca, x - sa, y + ca, 4) }
        }
        // story characters in the level: Oswin / Mara at the start, Elin chained in the final keep
        if (npcK >= 0 && 44 - cx > -12) t.drawTransparentImage(NPC[npcK], 44 - cx, (LH - 2) * TS - 16)
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0) && !over) drawHero(t, Math.floor(px) - cx, Math.floor(py))

        // HUD
        t.fillRect(0, 0, 160, 13, 15)
        t.fillRect(0, 13, 160, 1, 3)
        t.print("P", 1, 1, 1, image.font5)
        for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 1, 2, 4, i < hp ? 2 : 9)
        if (bossOn && boss) {
            t.print("E", 1, 7, 1, image.font5)
            const bmax = bossMax()
            const segs = Math.ceil(16 * Math.max(0, boss.alive ? boss.hp : 0) / bmax)
            for (let i = 0; i < 16; i++) t.fillRect(8 + i * 3, 7, 2, 4, i < segs ? 5 : 9)
        }
        t.fillRect(60, 2, 2, 2, 2); t.fillRect(63, 2, 2, 2, 2); t.fillRect(61, 3, 3, 2, 2)
        t.print("" + hearts, 67, 1, 1, image.font5)
        t.drawRect(84, 1, 10, 10, 8)
        if (sub == 1) t.drawLine(86, 6, 92, 6, 1)
        else if (sub == 2) { t.drawLine(86, 9, 91, 3, 7); t.fillRect(89, 2, 3, 3, 8) }
        else if (sub == 3) { t.fillRect(87, 4, 4, 6, 1); t.fillRect(88, 5, 2, 4, 2) }
        else if (sub == 4) { t.fillRect(88, 2, 2, 8, 4); t.fillRect(86, 4, 6, 2, 4) }
        t.print("T" + Math.ceil(time), 98, 1, time < 60 ? 2 : 1, image.font5)
        t.print("" + score, 158 - ("" + score).length * 6, 1, 4, image.font5)
        t.print((stage > STORY_END ? "EN" : "ST") + stage + " x" + Math.max(0, lives), 60, 7, 13, image.font5)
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
        npcK = stage == 2 || stage == 5 || stage == 7 ? 1 : (stage <= STORY_END + 1 && stage != 3 && stage != 6 ? 0 : -1)
        story(stageLines(), null)
    }

    function newGame() {
        stage = 1
        lives = 3
        score = 0
        hearts = 5
        sub = 0
        whipLong = false
        const st = OS.loadState()
        if (st && st.length >= 6) { stage = st[0]; lives = st[1]; score = st[2]; hearts = st[3]; sub = st[4]; whipLong = st[5] == 1 }
        dead = false
        over = false
        isNew = false
        best = OS.hiScore(9)
        newStage()
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(11)
        buildArt()
        newGame()
        OS.onSave(function () {
            OS.saveLabel = "STAGE " + stage
            return [stage, Math.max(0, lives), score, hearts, sub, whipLong ? 1 : 0]
        })
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, onAttack)
        controller.B.onEvent(ControllerButtonEvent.Pressed, onJump)
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c c c c c c c c c
c c c c c c c c c c c c c c c c 1 1 c c c c c c
c c c c c c c c c c c c c c c 1 1 1 c c c c c c
c c c c c c c c c c c c c c c 1 1 1 c c c c c c
c c c c c c c c c c c c c c c 1 1 1 c c c c c c
c f f f f f c c c c c c c c c 1 1 1 c c c c c c
c f f f f f c 2 2 2 2 c c c c 1 1 1 1 1 1 1 c c
c f f f f f c 2 2 2 2 c c c c c 1 1 1 1 1 c c c
c c f f f c c d d d d c c c c c c c c c c c c c
c c f f f c c d d d d c c c c c c c c c c c c c
c c f f f c c e e e e c c c c c c c c c c 5 5 c
c c f f f c c e e e e e e e e e e e e e e 5 5 c
c c f f f c c e e e e c c c c c c c c c c c c c
c c f f f c c e e e e c c c 5 c c c c c c c c c
c c f f f c c e e e e c c c 1 c c c c c c c c c
c c f f f c c f f f f c c c 1 c c c c c c c c c
c c f f f c c f f f f c c c 1 c c c c c c c c c
c c f f f c c f f f f c c c 1 c c c c c c c c c
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
        `
    }

    OS.register(9, "NIGHT HUNTER", "Vampire-hunting action", "GOTHIC", start, icon,
        "STORY=7 STAGES;B (TALK)=SKIP SCENE;LEFT/RT=WALK;DOWN=CROUCH;B=FIXED-ARC JUMP;A=CRACK THE WHIP;UP+A=SUB-WEAPON;SUB COST=1 HEART;DAGGER=FAST, STRAIGHT;AXE=HIGH ARC;WATER=FLOOR FLAMES;CROSS=COMES BACK;CANDLES=WHIP FOR ITEMS;CRACKS=HIDDEN MEAT")
}

// ============================================================
//  GAME 11: CRYSTAL SAGA - turn-based fantasy RPG (Active Time Battle)
//   STORY   The Void King is draining the crystals. Elder Alm sends Arin,
//           Lyra and Bram after them: EARTH (Elm Isle cave), SUN (Sand
//           Isle pyramid), FROST (Frost Isle ice cave). All three raise the
//           Void Isle, whose seven-floor tower holds General Morg, the Void
//           King and, behind him, the thing he serves: THE HOLLOW.
//           Story scenes play with portraits; TALK in towns for hints.
//   MAP     D-pad walk, B party status. Step onto a DOCK to sail (Captain
//           Rey takes you to any isle you hold a crystal for). Day turns to
//           night as you walk: night brings undead and better rewards.
//   TOWN    INN (heal + save), SHOP (items, gear tiers), TALK.
//   BATTLE  Gauges fill by speed; pick a command with Up/Down, A, B back.
//           POISON drains HP each turn, SLEEP stops the gauge until hit.
//
//  Tech: island maps and 36 monsters are compact tables; monster, hero
//  and portrait art are 4-bit img literals, monsters recoloured per
//  species at battle start; battle backdrops are drawn once per fight;
//  day/night is one palette swap; dialogue is the shared OS.talk box.
// ============================================================
namespace Saga {
    // four 24 x 18 islands, row by row, run-length packed (edit tools/maps/saga.txt, then tools/pack_maps.py)
    const MAPS = [
        hex`1d7e045e077e045e077e025e0266022e025e037e025e02660143015e067e015e0266042e0166025e017e025e0166032e025e057e015e0166022e0154052e025e0166052e015e057e015e0166022e013a052e043a042e015e057e015e0266012e073a032e0266022e015e067e015e0166012e013a022e0266072e025e077e015e022e013a022e0366052e015e0a7e015e012e013a092e015e0b7e015e012e013a052e0266022e015e0c7e015e013a072e025e0e7e015e013a052e015e117e015e013a022e025e137e015e013a012e015e157e01443e7e`,
        hex`227e055e117e025e037301500173025e0e7e015e08730143015e0c7e015e037301500273033a0173015e0b7e015e0673013a0573015e097e015e027301500373013a027301500373015e097e015e0573013a0773015e087e015e02730154053a037301500273015e087e015e0873013a0573015e087e015e017301500673013a0473015e0a7e015e047301500273013a0373015e0c7e015e0673013a0273015e0e7e015e0573013a0173015e107e025e0473015e137e015e01440173015e3b7e`,
        hex`1b7e055e127e015e024e0269014e025e107e015e014e016901430469035e0d7e015e014e0269013a0269014e0369025e0c7e015e0269013a0569014e0269015e0b7e015e014e0169053a0569015e0b7e015e0369014e0169013a0269014e0369015e0a7e015e0569043a016901540169015e0b7e015e0169014e0669013a0269015e0b7e015e0469014e0369013a0169014e015e0c7e015e0769013a0169015e0e7e025e0269014e0269013a015e117e015e0469013a015e127e025e0269013a015e147e025e0144397e`,
        hex`237e035e137e025e016601580166025e107e015e0266012e013a012e0266015e0e7e015e0266022e013a022e0266015e0c7e015e0266032e013a032e0166015e0c7e015e0166012e0266012e013a012e0266012e015e0c7e015e0166042e013a032e0166015e0c7e015e0266012e0166012e013a012e0166012e0166015e0d7e015e0166032e013a022e0166015e0e7e015e0266022e013a012e0266015e0f7e015e0166022e013a012e0166015e117e015e0166012e013a0166015e137e015e012e013a015e157e015e013a015e167e01443b7e`
    ]
    const MW = 24
    const MH = 18
    const TILECH = "~.f^:=TCXDsiPN"    // tile index = position in this string
    // 0 sea 1 grass 2 forest 3 mountain 4 road 5 bridge 6 town 7 dungeon 8 tower 9 dock 10 sand 11 snow 12 palm 13 pine
    const ISLE = ["ELM ISLE", "SAND ISLE", "FROST ISLE", "VOID ISLE"]
    const TOWN = ["ELM", "DUNE", "RIME", ""]
    const DUNG = ["CAVE", "PYRAMID", "ICE CAVE", "VOID TOWER"]
    const CRYS = ["EARTH", "SUN", "FROST"]
    const DFLOORS = [3, 4, 4, 7]
    const DXS = [1, 0, -1, 0]
    const DYS = [0, 1, 0, -1]
    const DAY = hex`000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad87f2ff8e2ec4a4839f5c406ce5cdc491463d000000`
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
    // ---- spells: owner, level, mp, power, target (0 foe, 1 all foes, 2 ally, 3 all allies, 4 revive, 5 cure status, 6 haste), element (1 fire 2 ice 3 bolt 4 earth)
    const S_NAME = ["POWER", "BLITZ", "FIRE", "ICE", "BOLT", "QUAKE", "FLARE", "CURE", "PURE", "LIFE", "CURA", "HASTE"]
    const S_OWN = hex`000000000100010001000100010002000200020002000200`
    const S_LV = hex`0100060001000300050009000e0001000300040006000800`
    const S_MP = hex`030008000400040008000e001600030004000a0008000600`
    const S_POW = hex`00000000120012000e001a0046000c00000000000a000000`
    const S_TGT = hex`000001000000000001000100000002000500040003000600`
    const S_EL = hex`000000000100020003000400000000000000000000000000`
    // ---- items ----
    const I_NAME = ["POTION", "ETHER", "PHOENIX", "ANTIDOTE"]
    const I_COST = [15, 40, 60, 10]
    const GEAR = ["NONE", "BRONZE", "IRON", "MITHRIL"]
    const W_COST = [0, 60, 220, 600]
    const A_COST = [0, 50, 200, 550]
    const W_ATK = [0, 3, 7, 12]
    const A_DEF = [0, 2, 5, 9]
    // ---- foes (36): island sets of day x3, night x3, dungeon x3, boss (void: 4); then MORG, THE HOLLOW ----
    const F_NAME = ["SLIME", "BAT", "WOLF", "GHOUL", "WISP", "VAMP BAT", "GOBLIN", "CRAB", "GOLEM", "CAVE WYRM", "SCORPION", "SAND WORM", "VULTURE", "MUMMY", "SHADE", "COBRA", "SPHINX", "EVIL EYE", "GUARDIAN", "SAND TITAN", "YETI", "ICE BAT", "SNOW SLIME", "BANSHEE", "FROST WOLF", "WIGHT", "ICE GOLEM", "FROST EYE", "MAMMOTH", "FROST DRAKE", "VOID SPAWN", "DARK KNIGHT", "NIGHTMARE", "VOID KING", "GENERAL MORG", "THE HOLLOW"]
    const F_HP = hex`160012001e0028001c001a002d0037006e0040013c00500032005a004600410082005a00aa00580296005a006e0078008c00a00004019600f0008403040154011801d007dc05280a`
    const F_ATK = hex`08000a000c000d0006000c000f0010001600160012001400130015000a00140019000c001c001e001e001a0018000e0020001e0024001200280026002e0034001a00340036002800`
    const F_DEF = hex`03000200040005000400030007000c0010000c000a00080006000a00080008000e000a00140010000e000a0010000c000e0010001a000e00140016001800200016001c001e001a00`
    const F_MAG = hex`00000000000000000e000000000000000000100000000000000000001400000000001800000016000000000000001c00000000000000200000001e00220000002c002e0000003400`
    const F_SPD = hex`05000c000a0006000b000d000800060004000900090006000e0006000b000c0009000a000500090009000f0007000c000c00080005000b0007000a000a0009000c000b000a000c00`
    const F_EXP = hex`060007000a000e000e000c00100012002800c80018001c00180022002200200030002e003c0090013c0037003a0046004400480064005f006900bc02a000be00b400000084030000`
    const F_GOLD = hex`0500060008000a000c000a000e0010001e0096001400180014001a001c001a002800280032002c012d0028002a00370032003700460046004b0090016e00820078000000f4010000`
    const F_WEAK = hex`010003000100010002000100020003000300020002000200030001000100020002000300030002000100010001000100010001000100010001000100030003000200000003000300`
    const F_KIND = hex`0000010002000a000500010003000400060007000900000001000a000500090002000b0006000800020001000000050002000a0006000b0002000700000003000b00080003000b00`
    const F_COL = hex`07000a000d00070009000200070002000d00060004000d000e000d000c00070005000a0005000400010009000100030009000900090009000b0009000c000f000c000a000b000c00`
    const F_STAT = hex`000000000000010000000100000000000000000001000000000002000000010000000200000000000000000000000200000001000000020000000000010000000200000000000200`

    // ---- art (generated by art/gen_saga.py) ----
    const FOE_ART: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . . f 3 3 3 3 3 3 f . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . .
        . . . . . f 3 1 1 3 3 3 3 3 3 3 6 6 f . . . . .
        . . . . f 3 1 1 1 1 3 3 3 3 3 3 3 6 6 f . . . .
        . . . . f 3 1 1 1 1 3 3 3 3 3 3 3 3 6 f . . . .
        . . . . f 3 3 1 1 3 3 3 3 3 3 3 3 3 3 f . . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . .
        . . f 3 3 3 3 3 3 1 f 3 3 3 3 1 f 3 3 6 6 f . .
        . f 3 3 3 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 f 3 3 3 3 3 f 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 f f f f f 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f . .
        . f f f f f f f f f f f f f f f f f f f f . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . f . . . . . . . f . . . . f . . . . . . . f .
        f 6 f f . . . . f 6 f . . f 6 f . . . . f f 6 f
        . f 3 3 f . . . f 3 f . . f 6 f . . . f 3 6 f .
        . f 3 3 3 f f . f 3 3 f f 3 6 f . f f 3 3 6 f .
        . f 6 3 3 3 3 f f 3 3 3 3 3 3 f f 3 3 3 3 6 f .
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . .
        . . f 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 . .
        . f 3 3 6 6 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6 3 f .
        f 3 3 6 6 3 6 6 6 3 5 3 3 3 5 3 6 6 6 6 6 3 3 f
        6 6 6 f f 6 6 6 6 6 2 3 3 3 2 6 6 6 6 6 f 6 6 6
        f f f . . f 3 6 6 6 3 3 3 3 3 6 6 6 f . . f f f
        . . . . . f 6 3 6 3 3 3 3 3 3 6 3 6 f . . . . .
        . . . . . . f 6 f 6 3 1 3 1 6 f 6 f . . . . . .
        . . . . . . . f . f 6 1 6 1 f . f . . . . . . .
        . . . . . . . . . . f f f f . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f . . f . . . . .
        . . . . . . . . . . . . . . f 6 f f 6 f . . . .
        . . . . . . . . . . . . . . f 6 f f 6 f . . . .
        f . . . . . . . . . . . . f 3 3 f f 6 6 f . . .
        6 f . . . . . . . . . . . f 3 3 3 3 3 6 f . . .
        6 3 f . . . . . . . . . . f 3 3 3 3 3 6 f . . .
        f 6 3 f . . . . . . . . f 3 3 3 3 3 3 3 6 f . .
        f 6 6 3 f f f f f f f f f 3 3 3 3 3 2 5 3 f f .
        . f 6 3 3 3 3 6 6 6 6 6 6 3 3 3 3 3 3 3 3 6 6 f
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 1 1 1 1 1
        . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . 1 . 1 .
        . f 6 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f . . . . .
        . . f 6 3 3 6 3 3 6 6 6 6 3 3 6 6 f . . . . . .
        . . . f 3 3 6 3 3 6 6 6 6 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f f f f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f f f f f f f . . f f f f f f f . . . . .
        . . . . f f . f f . . . . f f . f f . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . f f f .
        . . . . . . . . . f f f f . . . . . . f e e e f
        . f . . . . . f f 3 3 3 3 f f . . . f e e 4 e e
        f 6 f f . . f 3 3 3 3 3 3 3 6 f . . f e e e e e
        . f 6 6 f . f 3 3 3 3 3 3 3 3 f . f 6 e e e e d
        . . f 6 6 f 3 3 3 3 3 3 3 3 3 3 f 6 6 f e e e f
        . . . f 6 6 3 3 3 5 5 3 3 5 5 3 6 6 f f e e f .
        . . . . f 6 6 3 3 5 f 3 3 5 f 6 6 f f e e e f .
        . . . . . f 6 3 3 3 3 3 3 3 6 6 f . f e e e f .
        . . . . . . f 3 3 3 3 3 3 3 6 f . . f e e f . .
        . . . . . . f 3 3 f f f f f 3 f . f e e e f . .
        . . . . . f f 3 3 3 1 3 1 3 3 3 f f e e e f . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 6 e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 6 e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 e e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 e e f . . . .
        . . . . f 6 6 4 4 4 4 4 4 4 4 4 6 e e f . . . .
        . . . . f 6 6 e e e e e e e e e f f f . . . . .
        . . . . . f f e e e e e e e e e f . . . . . . .
        . . . . . . . f 3 6 6 f 3 6 6 f . . . . . . . .
        . . . . . . . f 3 6 6 f 3 6 6 f . . . . . . . .
        . . . . . . . f 6 6 6 f 6 6 6 f . . . . . . . .
        . . . . . . . f 6 6 6 f 6 6 6 f . . . . . . . .
        . . . . . . . . f f f . f f f . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . f f . . . . . . . . . . .
        . . . . . . . . . . f 3 6 f . . . . . . . . . .
        . . . . . . . . . . f 3 3 f . . . . . . . . . .
        . . . . . . . . . f 3 3 3 6 f . . . . . . . . .
        . . . . . f . . f 3 3 3 3 3 6 f . . f . . . . .
        . . . . f 3 f . f 3 3 3 3 3 3 f . f 6 f . . . .
        . . . . f 3 3 f 3 3 3 3 3 3 3 3 f 6 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . .
        . . . f f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f . . .
        . . f 3 f 3 3 3 3 3 5 5 5 5 3 3 3 3 3 f 6 f . .
        . . f 3 3 3 3 3 5 5 5 5 5 5 5 5 3 3 3 6 6 f . .
        . . f 6 3 3 3 3 5 5 5 5 5 5 5 5 3 3 3 6 6 f . .
        . . f 6 3 3 3 5 5 5 1 1 1 1 5 5 5 3 3 6 6 f . .
        . . . f 3 3 3 5 5 1 1 1 1 1 1 5 5 3 6 6 f . . .
        . . . f 3 3 3 5 5 1 f 1 1 f 1 5 5 3 6 6 f . . .
        . . . f 6 3 3 5 5 1 f 1 1 f 1 5 5 3 6 6 f . . .
        . . . f 6 6 3 3 5 1 1 1 1 1 1 5 3 3 6 6 f . . .
        . . . . f 6 6 6 5 5 1 1 1 1 5 5 6 6 6 f . . . .
        . . . . . f 6 6 6 6 5 5 5 5 6 6 6 6 f . . . . .
        . . . . . . f f 6 6 6 3 3 6 6 6 f f . . . . . .
        . . . . . . . . f f 6 6 6 6 f f . . . . . . . .
        . . . . . . . . . . f 6 6 f . . . . . . . . . .
        . . . . . . . . . . . f f . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 3 3 3 3 3 3 f f . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 3 f . . . . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 f . . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . . .
        . . . f 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 6 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 6 6 f . . .
        . . . f 3 3 3 f f 2 f 3 3 f f 2 f 3 3 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 3 3 f . . .
        . . f 3 3 3 3 3 f f 3 3 3 3 f f 3 3 3 3 3 f . .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f .
        f 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 3 6 f
        6 3 6 6 3 3 3 3 3 3 f f f f 3 3 3 3 3 3 6 6 6 6
        6 6 6 f 3 3 3 3 3 3 f f f f 3 3 3 3 6 6 f 6 6 6
        f 6 f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f 6 f
        . f . f 6 3 3 6 6 3 3 6 6 3 3 6 6 3 6 6 f f f f
        . . . f 6 3 3 6 6 6 6 6 6 3 3 6 6 6 6 6 6 3 6 6
        . . . . f 6 6 f f 6 6 f f 6 6 f f 6 6 f f 6 6 f
        . . . . f 6 6 f . f f . f 6 6 f . f f . f 6 6 f
        . . . . f 6 6 f . . . . f 6 6 f . . . . f 6 6 f
        . . . . . f f . . . . . . f f . . . . . . f f .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 6 6 f . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 6 6 f . . . . . . .
        . . . . . . . f 3 5 2 3 3 5 2 6 f . . . . . . .
        . . . . . f f f 3 2 2 3 3 2 2 3 f f f . . . . .
        f f f f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f f f f f
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 6 6 3 3 3 3 3 6 6
        3 3 6 3 3 3 3 3 6 3 3 5 5 3 3 3 6 3 3 3 6 3 6 6
        3 3 6 3 3 3 3 3 6 6 5 5 5 5 3 3 6 6 3 3 6 3 6 6
        3 3 6 6 3 3 3 3 3 6 5 5 1 5 3 3 3 6 3 3 3 6 6 6
        3 3 3 6 3 3 3 3 3 3 6 5 5 3 3 3 3 3 3 3 3 6 6 6
        3 3 3 6 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        6 6 6 6 6 3 3 3 3 6 3 3 3 3 3 3 3 3 3 6 6 6 6 6
        6 6 6 6 6 6 3 3 3 3 3 6 6 3 3 3 3 3 6 6 6 6 6 6
        f f f f f 6 3 3 3 3 3 6 6 3 3 3 3 6 6 f f f f f
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 f f 6 6 6 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 f f 6 6 6 6 6 f . . . . .
        . . . . . . f f f f f . . f f f f f . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . f . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . f f . . f 6 f . d . . d . . . . .
        . . . . . . . . . . . . . . . . . . . . . . f 6 6 f . . f 3 f . . f 6 f . . . .
        . . . . . . . . . . . . . . . . . . . f f f 6 6 6 f . . f 6 3 f f 3 6 6 f . . .
        . . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 f . . f 6 3 3 f 3 6 6 f . . .
        . . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 6 f . . f 3 3 3 3 3 6 f . . .
        . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 6 6 f . f 3 3 3 3 3 3 3 f . . .
        . . . . . . . . . . . . . . . . f 3 3 6 3 6 6 6 6 6 f f 3 3 3 3 3 3 3 3 3 f . .
        . . . . . . . . . . . . . . . . f 3 3 6 3 6 6 6 6 6 6 3 3 3 3 3 3 3 3 3 3 3 f .
        . . . . . . . . . . . . . . . f 3 3 6 6 3 6 3 6 6 6 3 3 3 3 3 3 3 3 2 5 3 3 6 f
        . . . . . . . . . . . . . . . f 3 3 6 3 3 6 3 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        . . . . . . . . . . . . . . f 3 3 3 6 3 6 3 3 6 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6
        . . . . . . . . . . . . . . f 3 3 6 6 3 6 3 6 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6
        . . . . . . . . . . . . . f 3 3 3 6 3 6 3 3 6 3 6 6 3 3 3 3 3 3 3 6 6 6 1 1 1 1
        . . . . . . . . . . . . f 3 3 3 3 6 3 6 3 6 3 6 6 3 3 3 3 3 3 3 6 6 6 6 6 1 . 1
        . . . . . . . . . . . . f 3 3 3 6 6 6 6 3 6 3 6 3 3 3 3 3 3 3 6 6 6 6 6 f . . .
        . . . . . . . . . . . f 6 6 3 3 6 3 6 3 6 3 6 3 3 3 3 3 3 3 6 6 6 6 6 f . . . .
        . . . . . . . . . . . . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 6 f . . . . .
        . f . . . . . . . . . f f f 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 6 6 6 6 f . . . . . .
        f 3 f . . . . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 f . . . . . . .
        f 3 3 f f . . . f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f f . . . . . . . .
        f 3 3 3 3 f . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        f 3 3 3 3 3 f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        6 6 6 3 3 6 6 f 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . .
        6 6 6 6 6 6 6 f 6 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . .
        f f f 6 6 6 f . f f 6 3 5 3 3 5 3 3 5 3 3 5 3 3 5 6 f f . . . . . . . . . . . .
        . . . f f f . . . . f 3 3 3 3 6 3 3 3 3 6 6 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 3 3 6 3 3 3 3 6 6 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 6 6 6 6 f 6 6 6 6 f f 6 6 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 1 1 1 1 f 1 1 1 1 f f 1 1 1 1 f . . . . . . . . . . . . .
        . . . . . . . . . . . f f f f . f f f f . . f f f f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . f 5 f f 5 5 f f 5 f f 5 5 f f 5 f . . . . . . . . . .
        . . . . . . . . . . . . . f 5 f f 5 5 f f 5 f f 5 5 f f 5 f . . . . . . . . . .
        . . . . . . . . . . . . f 5 5 5 5 5 5 5 2 5 5 5 5 5 5 5 5 5 f . . . . . . . . .
        . . . . . . . . . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f f . . . . . . . . . .
        . . . . . . . . . . . . . f f 3 3 3 3 3 3 3 3 3 6 f f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 3 5 2 2 3 3 3 5 2 2 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 6 3 2 2 2 3 3 3 2 2 2 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 6 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . . . . . . . . . .
        . . . . . . . . . . . f f f f 3 3 f f f f f f f 3 f f f f . . . . . . . . . . .
        . . . . f f f f f f f b b b b b b b b b b b b b b b b b b f f f f f f f . . . .
        . . . f b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 b b b b b b b f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 1 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . .
        . . f f 3 3 3 3 3 3 3 e e e e e e e 5 5 5 5 e e e e e e e 3 3 3 3 3 3 3 f f . .
        . f 3 3 3 3 3 3 3 3 3 e e e e e e e 5 5 5 5 e e e e e e e 3 3 3 3 3 3 3 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 6 6 6 6 3 3 3 3 3 3 6 3 3 3 3 3 3 3 6 6 f .
        . f 3 3 3 3 3 3 3 6 6 f 3 3 3 3 6 6 f f f f 3 3 3 3 6 6 f 3 3 3 3 3 3 3 6 6 f .
        . f 6 6 6 6 6 6 6 6 6 f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f 6 6 6 6 6 6 6 6 6 f .
        . f 6 6 6 6 6 6 6 6 6 f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f 6 6 6 6 6 6 6 6 6 f .
        . . f f f f f f f f f f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f f f f f f f f f f . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 6 6 6 6 6 6 f . . f 6 6 6 6 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 6 6 6 6 6 6 f . . f 6 6 6 6 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . . f f f f f f . . . . f f f f f f . . . . . . . . . . . .
    `,
    img`
        . . . . . . f f f . . . . . . . . . . . . . . .
        . . . . f f 3 3 3 f . . . . . . . . . . . . . .
        . . f f 3 3 3 3 3 6 2 . . . . . . . . . . . . .
        . f 3 3 3 3 6 6 6 6 f . . . . . . . . . . . . .
        . f 3 3 3 6 f f f f . . . . . . . . . . . . . .
        f 3 3 3 3 6 f . . . . . . . . . . . . . . . . .
        f 3 3 3 6 f . . . . . . . . . . . . . . . . . .
        f 3 3 3 6 f . . . . . . . . . . . . . . . . . .
        f 3 3 6 f . . . . . . . . . . . . . . . . . . f
        f 3 3 6 f . . . . . . . . . . . . . . . . . f 6
        f 3 3 3 f . . . . . . . . . . . . . . . . f 3 6
        f 3 3 3 6 f . . . . . . . . . . f f f f f 3 6 f
        f 6 3 3 3 f f f f f f f f f f f 3 3 3 3 3 3 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f
        . f 3 3 3 3 6 3 3 3 6 3 3 6 3 3 6 3 3 2 5 3 3 6
        . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f f
        . . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 6 6 3 3 6 3 3 6 3 3 6 3 3 6 f f . . . .
        . . . . f f 3 6 f 3 6 f 3 6 f 3 6 f . . . . . .
        . . . . . f 6 f f 6 f f 6 f f 6 f . . . . . . .
        . . . . f 3 6 f 3 6 f 3 6 f 3 6 f . . . . . . .
        . . . . f 6 f f 6 f f 6 f f 6 f . . . . . . . .
        . . . . . f . . f . . f . . f . . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f . . . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 f . . . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . b .
        . . . . . . f 3 2 f 3 3 2 f 3 f . . . . . . b 1
        . . . . . . f 3 f f 3 3 f f 3 f . . . . . b . 1
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . b 1 .
        . . . . . . f 3 3 3 3 f 3 3 3 f . . . . . b 1 .
        . . . . . . . f 3 3 3 3 3 3 f . . . . . b b 1 .
        . . . . . . . f 3 f f f f f f . . . . . b 1 . .
        . . . . . . . f f f 3 3 f f f f . . . . b 1 . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 f . . b b 1 . .
        . . . . . f 3 3 f f 3 3 f f f f 3 f . b 1 . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 f 3 f . b 1 . . .
        . . . . f 3 3 f f f 3 3 f f f . f 3 f b 1 . . .
        . . . . f 3 f 3 3 3 3 3 3 3 3 f e e e e e . . .
        . . . f 3 3 f f f f 3 3 f f f . . f b 1 . . . .
        . . . f 3 f . . f f 3 3 f f . . . . f . . . . .
        . . . . f . . f 3 3 3 3 3 3 f . . . . . . . . .
        . . . . . . . . f f 3 f 3 f . . . . . . . . . .
        . . . . . . . . f 3 3 f 3 3 f . . . . . . . . .
        . . . . . . . . f 3 f . f 3 f . . . . . . . . .
        . . . . . . . f 3 3 f . f 3 3 f . . . . . . . .
        . . . . . . . f 3 f . . . f 3 f . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . f f 3 3 3 3 3 3 3 3 f f . . . . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 f . . . . .
        . . . . f 3 3 3 3 1 1 1 1 1 1 3 3 3 6 f . . . .
        . . . f 3 3 3 3 1 1 1 1 1 1 1 1 3 3 3 6 f . . .
        . . . f 3 3 3 1 1 1 1 1 1 1 1 1 1 2 3 6 f . . .
        . . f 3 3 3 2 1 1 1 1 1 1 1 1 1 2 1 3 6 6 f . .
        . . f 3 3 1 1 2 2 1 1 3 3 3 3 1 2 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 2 3 3 f f 3 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 f 1 f f 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 f f f f 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 3 f f 3 3 1 1 1 6 6 f . .
        . . f 6 3 1 1 1 1 2 1 3 3 3 3 2 1 1 1 6 6 f . .
        . . f 6 3 3 1 2 2 1 1 1 1 1 1 1 2 2 3 6 6 f . .
        . . . f 6 3 2 1 1 1 1 1 1 1 1 1 1 3 2 6 f . . .
        . . . f 6 6 3 3 1 1 1 1 1 1 1 1 3 3 6 6 f . . .
        . . . . f 6 6 6 3 1 1 1 1 1 1 3 3 6 6 f f . . .
        . . . f 6 f 6 6 3 6 6 6 3 6 6 6 6 6 f f 6 f . .
        . . . f 6 f f f 3 6 6 6 3 6 6 6 6 f . f 6 f . .
        . . . f 6 f . f 6 f f f 6 f f f 6 f . f 6 f . .
        . . f 6 6 f . f 6 6 f 6 6 f . f 6 6 f 6 6 f . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
    `
    ]
    const PORT: Image[] = [
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f e e e e e e f f . . . . . . .
        . . . . . . f e e e e e e e e e e f . . . . . .
        . . . . . f e e e 4 e e e 4 e e e e f . . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e d e e e e e e d e e e f . . . .
        . . . . f e e e e e e d d d e e e d f . . . . .
        . . . . f e e e d d d d d d d d d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f d d d d 1 f d d d 2 1 d d b f . . . .
        . . . . f b b d d d d d d d d 2 d b b f . . . .
        . . . . . f f d d d d d b d d 2 b f f . . . . .
        . . . . . . f b d d d d d d d d 2 f . . . . . .
        . . . . . . . f b b d f f f b b f . . . . . . .
        . . . . . . f f f f d d d b f f f f . . . . . .
        . . . . . f 9 9 9 9 9 9 9 9 9 9 9 9 f . . . . .
        . . . . . f 9 9 9 9 b b b b 9 9 9 9 f . . . . .
        . . . f f 8 8 8 8 8 b b b b 8 8 8 8 8 f f . . .
        . . f 8 8 8 8 8 8 8 b b b b 8 8 8 8 8 8 8 f . .
        . f 8 8 8 8 8 8 8 8 b b b b 8 8 8 8 8 8 8 8 f .
        f c c c c c c c c c b b b b c c c c c c c c c f
    `,
    img`
        . . . . . . . . f a a a a a a f . . . . . . . .
        . . . . . . . f a a a a a a a 5 f . . . . . . .
        . . . . . . f a a a a a a a a a 5 f . . . . . .
        . . . . . f a a a a a a a a a a a a f . . . . .
        . . . . f a a a a a a a a a a a a a a f . . . .
        . . . f a a a a a a a a a a a a a a a a f . . .
        . . f a a a a a a a a a a a a a a a a a a f . .
        . f c c c c c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c c c c c f .
        . . f f 4 4 4 4 4 4 4 d d d d d d 4 4 4 f f . .
        . . . f 4 4 4 4 4 4 4 d d d d d d 4 4 4 f . . .
        . . . f 4 4 4 d d 1 7 d d d 7 1 d 4 4 4 f . . .
        . . . f 4 4 4 d d 1 7 d d d 7 1 d 4 4 4 f . . .
        . . . f 4 4 4 d d d d d d d d d d 4 4 4 f . . .
        . . . f 4 4 4 d d d d d b d d d b 4 4 4 f . . .
        . . . f 4 4 4 d d d d d d d d d b 4 4 4 f . . .
        . . . f 4 4 4 4 d d d 2 2 2 d b 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 d d d b 4 4 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . .
        . . . f f a a a a a 5 5 5 5 a a a a a f f . . .
        . . f a a a a a a a a 5 5 a a a a a a a a f . .
        . f a a a a a a a a a a a a a a a a a a a a f .
        f c c c c c c c c c c c c c c c c c c c c c c f
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 1 1 1 1 1 1 f f . . . . . . .
        . . . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . . . .
        . . . . . f 1 1 1 1 1 1 1 1 1 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 e e e e 1 1 1 1 b f . . . .
        . . . . f 1 1 1 e e e e e e e e 1 1 1 f . . . .
        . . . f 1 1 1 e e e e e e e e e c 1 1 b f . . .
        . . . f 1 1 1 e e e e e e e e e e 1 1 b f . . .
        . . . f 1 1 e e e e e e e e e e e c 1 b f . . .
        . . . f 1 1 e e f f f e e e f f f e 1 b f . . .
        . . . f 1 e e e e e e e e e e e e e c b f . . .
        . . . f b e e e e 1 f e e e f 1 e e c b f . . .
        . . . . f e e e e 1 f e e e f 1 e e c f . . . .
        . . . . f c e e e e e e e e e e e e c f . . . .
        . . . . . f b e f f f f f f f f c b f . . . . .
        . . . . . . f f f f e e e e e f f f . . . . . .
        . . . . . . . f f f f 3 3 3 f f f . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . f f f 1 b 5 5 5 5 1 1 f f f . . . . .
        . . . f f 1 1 b 5 5 5 5 5 5 5 5 1 1 1 f f . . .
        . . f 1 1 1 1 1 5 5 5 5 5 5 5 5 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 b 5 5 5 5 1 1 1 1 1 1 1 b f .
        f b b b b b b b b b 5 5 5 5 b b b b b b b b b f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f b b b b b b f f . . . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . . f 1 d b b b b b b d d 1 f . . . . .
        . . . . . f d d d d d d d d d d d b f . . . . .
        . . . . . f d d 1 1 1 d d d 1 1 1 d f . . . . .
        . . . . f d d d d d d d d d d d d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f b b d d d d d d d d d d b b f . . . .
        . . . . . f f 1 1 1 1 1 1 1 1 1 1 f f . . . . .
        . . . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . . . .
        . . . . . . . f 1 1 1 f f f 1 1 f . . . . . . .
        . . . . . . . f 1 1 1 1 1 1 1 1 f . . . . . . .
        . . . . . . . f 1 1 1 1 1 1 1 1 f . . . . . . .
        . . . . . f f f 1 1 1 1 1 1 1 1 f f f . . . . .
        . . . f f 7 7 7 7 1 1 1 1 1 1 7 7 7 7 f f . . .
        . . f 7 7 7 7 7 7 1 1 1 1 1 1 7 7 7 7 7 7 f . .
        . f 7 7 7 7 7 7 7 7 1 1 1 1 7 7 7 7 7 7 7 7 f .
        f 6 6 6 6 6 6 6 6 6 6 1 1 6 6 6 6 6 6 6 6 6 6 f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . f f f f . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . f f f f f f f 1 f f f f f f . . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . f f f f f f f f f f f f f f f f f f . . .
        . . f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f . .
        . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . .
        . . . . f f 4 f f 4 4 4 4 4 4 4 4 e f f . . . .
        . . . . . f 4 4 f f f f 4 4 f f f 4 f . . . . .
        . . . . f 4 4 4 4 4 4 f f f f f f 4 e f . . . .
        . . . . f 4 4 4 4 1 f 4 4 f f f f f e f . . . .
        . . . . f 4 4 4 4 1 f 4 4 f f f f f f . . . . .
        . . . . f e e 4 4 4 4 4 4 4 4 4 4 e e f . . . .
        . . . . . f f 4 4 e e e e e e 4 e f f . . . . .
        . . . . . . f e e e e e e e e e e f . . . . . .
        . . . . . . . f e e e f f f e e f . . . . . . .
        . . . . . . . . f e e e e e e f . . . . . . . .
        . . . . . . . . f f 1 1 1 1 f f . . . . . . . .
        . . . . . f f f 2 2 1 1 1 1 2 2 f f f . . . . .
        . . . f f 2 2 2 2 2 1 1 1 1 2 2 2 2 2 f f . . .
        . . f 2 2 2 2 2 2 2 1 1 1 1 2 2 2 2 2 2 2 f . .
        . f 2 2 2 2 2 2 2 2 1 1 1 1 2 2 2 2 2 2 2 2 f .
        f e e e e e e e e e 1 1 1 1 e e e e e e e e e f
    `,
    img`
        . f a f . . . . . . . . . . . . . . . . f a f .
        . . f a f f . . . . . . . . . . . . f f a f . .
        . . f a a a f . . . f f f f . . . f a a a f . .
        . . . f a a a f f f c c a c f f f a a a f . . .
        . . . f a a a f c c c c a c c c f a a a f . . .
        . . . . f a f c c c c c a c c c c f a f . . . .
        . . . . . f c c c c c c a c c c c f f . . . . .
        . . . . . f c c c c c c a c c c c c f . . . . .
        . . . . f c c c c c c c a c c c c c f . . . . .
        . . . . f c c c c c c c c c c c c c f . . . . .
        . . . . f c c f f f f f f f f f f c f . . . . .
        . . . . f c c f 2 5 f f f f 2 5 f c f . . . . .
        . . . . f c c f f f f f f f f f f c f . . . . .
        . . . . f c c c c c c c c c c c c c f . . . . .
        . . . . f a c c c c c c c c c c c f a f . . . .
        . . . f a a c c c f f f f f f c c f a a f . . .
        . . f a a a a f c c f c f c f c f a a a a f . .
        . f a a a a a f f f c c c c f f f a a a a a f .
        f a a a a a a a f f c c c c f f a a a a a a a f
        . f f f a a a a c c c c c c c c a a a a f f f .
        . . . f f c c c c c c c c c c c c c c f f . . .
        . . f c c c c c c c c c c c c c c c c c c f . .
        . f c c c c c c c c c c c c c c c c c c c f . .
        . f f f f f f f f f f f f f f f f f f f f f f .
    `,
    img`
        . . . . . . . . . f f 2 2 f f . . . . . . . . .
        . . . . . . . f f b b 2 2 b b f f . . . . . . .
        . . . . . . f b b b b 2 2 b b b b f . . . . . .
        . . . . . f b b b b b 2 2 b b b b b f . . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . . f 6 6 b b b b b b 6 6 f . . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 c f . . . . .
        . . . . . f 6 6 f f f 6 6 6 f f f 6 f . . . . .
        . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 c f . . . .
        . . . . f 6 6 6 6 1 2 6 6 6 2 1 6 6 c f . . . .
        . . . . f 6 6 6 6 1 2 6 6 6 2 1 6 6 c f . . . .
        . . . . f c c 6 6 6 6 6 6 6 6 6 6 c c f . . . .
        . . . . . f f 6 6 6 6 6 c 6 6 6 c f f . . . . .
        . . . . . . f c 6 1 6 6 6 6 6 1 c f . . . . . .
        . . . . . . . f c 1 6 f f f c 1 f . . . . . . .
        . . f f f f f f f f c c c c f f f f f f f f . .
        . f e e e e e e f f f f f f f f e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f b b b b b b b b b b b b b b b b b b b b f .
        f c c c c c c c c c c c c c c c c c c c c c c f
    `,
    img`
        . . . . . . . . . . f 5 5 f . . . . . . . . . .
        . . . . . . . . . f 5 5 6 5 f . . . . . . . . .
        . . . . . f f f f 5 5 5 5 5 5 f f f f . . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f f 5 5 5 5 5 5 5 5 5 5 5 5 f f . . . .
        . . . . f f f 4 4 4 4 4 4 4 4 4 4 f f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 e f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 4 4 4 1 6 4 4 4 6 1 4 4 f f . . . .
        . . . . f f 4 4 4 1 6 4 4 4 6 1 4 4 f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 5 4 4 4 4 4 e 4 4 4 e 5 f f . . . .
        . . . . f f f 4 4 4 4 4 4 4 4 4 e f f f . . . .
        . . . . f f f f 4 4 4 2 2 2 4 e f f f f . . . .
        . . . . f f f f f f 4 4 4 e f f f f f f . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f . . .
        . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . .
        . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f .
        f e e e e e e e e e e e e e e e e e e e e e e f
    `,
    img`
        . f 1 f . . . . . f f f f f f . . . . . f 1 f .
        . . f 1 f . . f f 5 5 5 5 5 5 f f . . f 1 f . .
        . . . f 1 f f 5 5 5 5 5 5 5 5 5 5 f f 1 f . . .
        . . . f b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b b b b b b b b b b f . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 d d 5 5 5 5 5 5 d d 5 5 f . . . .
        . . . . f 5 5 d 5 5 5 d d d 5 5 5 5 5 f . . . .
        . . . . f 5 5 d d d d d d d d d d 5 5 f . . . .
        . . . . f 5 5 d d 1 8 d d d 8 1 d 5 5 f . . . .
        . . . . f 5 5 d d 1 8 d d d 8 1 d 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . . f f 5 5 5 5 5 5 5 5 5 5 f f . . . . .
        . . . . . . f 5 5 5 5 5 5 5 5 5 5 f . . . . . .
        . . . . . . . f 5 5 2 2 2 2 2 5 f . . . . . . .
        . . . f f f f f 5 5 5 5 5 5 5 5 f f f f f . . .
        . . f e e e e e 5 5 5 5 5 5 5 5 e e e e e f . .
        . . f e e e e e e e 5 5 5 5 e e e e e e e f . .
        . . f e e e e e e e e e e e e e e e e e e f . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f .
        f b b b b b b b b b b b b b b b b b b b b b b f
    `
    ]
    const HERO_B: Image[] = [
    img`
        . . . . . f f f f 2 f . . .
        f . . . f 9 9 9 2 f . . . .
        1 f . f 9 9 9 9 9 9 f . . .
        b 1 f f b b b b b b b f . .
        b 1 f . f d d 9 9 9 f . . .
        f b f f d d d 9 9 9 f . . .
        f b 1 f f 9 9 9 9 f f . . .
        f b 1 f 8 8 8 8 8 8 c f f .
        . f b 1 8 8 8 8 8 8 c 2 2 f
        f 5 5 5 5 8 8 8 8 8 c 2 2 f
        . f b b b 8 8 8 8 8 c 2 2 f
        . f b b b 8 8 8 8 8 c 2 2 f
        . . f f e e e e e e e 2 2 f
        . . . f 8 8 8 8 8 8 c 2 2 f
        . . . f 8 8 8 c 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c f f .
        . . . f c c c f c c c f . .
        . . . . f f f . f f f . . .
    `,
    img`
        . . . . . f a a a f . . . .
        . . . . f a a a a a f . . .
        . f f f a a a a a a c f . .
        f 5 5 c c c c c c c c c f .
        5 5 1 5 d d d d d d f f . .
        f 5 5 f d 7 d d d 4 4 f . .
        . f e f d d d d d 4 4 f . .
        . f e f 4 d d d d 4 4 f . .
        . f e f a a a a c 4 4 f . .
        . f e f a a a a a 4 4 f . .
        . f e d d a a a a a c f . .
        . f e d d a a a a a c f . .
        . f e f a a a a a a c f . .
        . f e a 5 5 5 5 5 5 5 5 f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e c c c c c c c c c f .
        . f e f f f f f f f f f . .
    `,
    img`
        . . . . . . . . . . . . . .
        . . . . . f f f f . . . . .
        . . . . f 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 b f . . .
        f f f f e e e e 1 b f . . .
        5 5 5 f e f e e 1 b f . . .
        5 b 5 f e e e e 1 b f . . .
        5 5 5 f f f f 1 1 f f . . .
        f 5 f f 1 1 1 1 1 1 b f . .
        f 5 f f 1 1 b 5 5 1 b f . .
        f 5 f f 1 1 b 5 5 1 b f . .
        f 5 e e b 5 5 5 5 5 5 f . .
        f 5 e e 1 5 5 5 5 5 5 f . .
        f 5 f 1 1 1 b 5 5 1 1 b f .
        f 5 f 1 1 1 b 5 5 1 1 b f .
        f 5 f 1 1 1 1 5 5 1 1 b f .
        f 5 f 1 1 1 1 1 1 1 1 b f .
        f 5 f 1 1 1 1 1 1 1 1 b f .
        f 5 f b b b b b b b b b f .
        . f . f f f f f f f f f . .
    `
    ]
    const TILE_ART: Image[] = [
    img`
        8 8 8 8 8 8 8 8
        8 8 8 8 8 8 8 8
        8 9 9 8 8 8 8 8
        8 8 8 9 9 8 8 8
        8 8 8 8 8 8 8 8
        8 8 8 8 8 9 9 8
        8 8 8 8 8 8 8 9
        8 8 8 8 8 8 8 8
    `,
    img`
        7 7 7 7 7 7 7 7
        7 7 7 6 7 7 7 7
        7 7 6 6 6 7 7 7
        7 7 7 7 7 7 7 7
        7 7 7 7 7 7 6 7
        7 6 7 7 7 7 7 7
        6 6 7 7 7 7 7 7
        7 7 7 7 7 7 7 7
    `,
    img`
        7 7 6 6 6 6 7 7
        7 6 6 1 1 6 6 7
        6 6 6 6 6 6 6 6
        6 6 6 6 6 6 6 6
        7 6 6 6 6 6 6 7
        7 7 6 6 6 6 7 7
        7 7 7 e e 7 7 7
        7 7 7 e e 7 7 7
    `,
    img`
        7 7 7 b b 7 7 7
        7 7 b 1 1 b 7 7
        7 b b 1 b b d 7
        7 b b b b b d 7
        b b b b b b d d
        b b b b b d d e
        b b b b d d e e
        e e e e e e e e
    `,
    img`
        d d d d d d d d
        d d d d e d d d
        d e d d d d d d
        d d d d d d d d
        d d d d d d d e
        d d d e d d d d
        d d d d d d d d
        e d d d d d d d
    `,
    img`
        8 8 8 8 8 8 8 8
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
    `,
    img`
        7 7 7 2 2 7 7 7
        7 7 2 2 2 2 7 7
        7 2 2 2 2 2 2 7
        2 2 2 2 2 2 2 f
        7 d d 5 d d d 7
        7 d 5 5 e d d 7
        7 d d e e d d 7
        7 7 7 7 7 7 7 7
    `,
    img`
        7 7 7 b b 7 7 7
        7 7 b b b b 7 7
        7 b b f f b b 7
        7 b f f f c b 7
        b b f f f b c b
        b b f f f c b c
        b c f f f c c c
        c c c c c c c c
    `,
    img`
        7 7 7 c c 7 7 7
        7 7 c c c c 7 7
        7 7 c 5 c c 7 7
        7 7 c c c c 7 7
        7 7 c c a c 7 7
        7 c c c c c c 7
        7 c c 5 5 c c 7
        c c c c c c c c
    `,
    img`
        8 8 8 8 8 8 8 8
        e e e e e e e e
        e d e e e e d e
        e e e e e e e e
        8 e 8 8 8 8 e 8
        8 e 8 8 8 8 e 8
        8 8 8 8 8 8 8 8
        8 8 8 8 8 8 8 8
    `,
    img`
        d d d d d d d d
        d d d 4 d d d d
        d d d d d d d d
        d 4 d d d d d d
        d d d d d d d 4
        d d d d d d d d
        d d d d 4 d d d
        d d d d d d d d
    `,
    img`
        1 1 1 1 1 1 1 1
        1 1 1 9 1 1 1 1
        1 1 1 1 1 1 1 1
        1 1 1 1 1 9 1 1
        1 9 1 1 1 1 1 1
        1 1 1 1 1 1 1 1
        1 1 1 1 1 1 9 1
        1 1 1 1 1 1 1 1
    `,
    img`
        d 7 7 d 7 7 d d
        7 7 7 7 7 7 7 d
        d 7 e 7 7 e 7 d
        d d d 7 d d d d
        d d d e e d d d
        d d d e e d d d
        d d e e e e d d
        d d d d d d d d
    `,
    img`
        1 1 1 6 6 1 1 1
        1 1 6 6 6 6 1 1
        1 6 6 6 6 6 6 1
        1 1 6 6 6 6 1 1
        1 6 6 6 6 6 6 1
        6 6 6 6 6 6 6 6
        1 1 1 e e 1 1 1
        1 1 1 e e 1 1 1
    `
    ]
    const HERO_MAP = img`
        . . e e e e . .
        . e e d d e e .
        . e d f d f e .
        . . d d d d . .
        . 2 8 9 9 8 9 2
        . 2 8 9 9 8 8 2
        . . 8 . . 8 . .
        . f f . . f f .
    `

    // ---- story ----
    // speakers: 0 ARIN 1 LYRA 2 BRAM 3 ELDER 4 CAPTAIN 5 VOID KING 6 MORG 7 NEFRA 8 SKALD
    const NAMES = ["ARIN", "LYRA", "BRAM", "ELDER ALM", "CAPT. REY", "VOID KING", "GEN. MORG", "QUEEN NEFRA", "SKALD"]
    const F_INTRO = 1
    const F_CAPT = 2
    const F_SEEN = 4            // << isle: first landing on each island
    const F_MORG = 128
    const F_MET = 256           // << isle: first talk in each town

    class Hero {
        idx: number; lv: number; exp: number; hp: number; maxhp: number; mp: number; maxmp: number
        atk: number; def: number; mag: number; spd: number; atb: number; defend: boolean; flash: number
        status: number; sleepT: number
        constructor(i: number) {
            this.idx = i; this.lv = 1; this.exp = 0
            this.maxhp = H_HP[i]; this.hp = this.maxhp; this.maxmp = H_MP[i]; this.mp = this.maxmp
            this.atk = H_ATK[i]; this.def = H_DEF[i]; this.mag = H_MAG[i]; this.spd = H_SPD[i]
            this.atb = Math.random() * 50; this.defend = false; this.flash = 0; this.status = 0; this.sleepT = 0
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
    const M_SAIL = 7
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
    let heroImg: Image[] = []
    let nightPal: Buffer = null
    let party: Hero[] = []
    let inn: number[] = []              // snapshot taken at the inn: restore on defeat
    let items: number[] = [3, 1, 1, 1]
    let gold = 60
    let foes: Foe[] = []
    let clock: OS.Clock = null
    let mode = M_MAP
    // world
    let isle = 0
    let crystals = 0
    let wTier = 0
    let aTier = 0
    let tod = 10                        // time of day in steps (0..119): night is 70..109
    let palNight = false
    let mx = 9
    let my = 14
    let moveDir = -1
    let moveP = 0
    let steps = 15
    let msg = ""
    let msgT = 0
    let camX = 0
    let camY = 0
    // town / sail
    let townSel = 0
    let shop = false
    let sailSel = 0
    // dungeon
    let dFloor = 0
    let dFloors = 0
    // battle
    let bstate = B_TIME
    let bKind = 0                       // 0 field, 1.. dungeon of island bKind-1
    let bBoss = false
    let actor = -1
    let cmdSel = 0
    let subSel = 0
    let subList: number[] = []
    let pendType = 0                    // 0 attack, 1 spell, 2 item
    let pendId = 0
    let tSide = 0
    let tIdx = 0
    let animT = 0
    let animSide = 0
    let animWho = 0
    let animFx = 0                      // 0 slash 1 fire 2 ice 3 bolt 4 heal 5 dark 6 quake 7 flare
    let animTargets = 0
    let winLines: string[] = []
    let ready: number[] = []
    const popX: number[] = []
    const popY: number[] = []
    const popS: string[] = []
    const popC: number[] = []
    const popT: number[] = []
    let best = 0
    let isNew = false
    let animClock = 0
    let flags = 0                       // story progress bits (F_*)
    let faces: Image[] = []
    let foeImg: Image[] = []            // per battle: recoloured sprite + white flash copy
    let foeFl: Image[] = []
    let bgImg: Image = null             // per battle: pre-rendered backdrop
    let bMorg = false
    let gotCrys = false

    // ---------- art ----------
    function buildArt() {
        tileImg = TILE_ART
        heroMap = HERO_MAP
        heroImg = HERO_B
        faces = PORT
        bgImg = image.create(160, 78)
        // night palette: everything but the text colours slides towards deep blue
        nightPal = Buffer.create(48)
        for (let i = 0; i < 48; i++) {
            const c = Math.idiv(i, 3)
            const v = DAY[i]
            if (c == 1 || c == 5 || c == 15 || c == 9) { nightPal[i] = v; continue }
            const tgt = i % 3 == 2 ? 90 : 20
            nightPal[i] = Math.floor(v + (tgt - v) * 0.5)
        }
        for (let i = 0; i < 10; i++) { popX.push(0); popY.push(0); popS.push(""); popC.push(1); popT.push(9) }
    }

    let mapS = ""
    let mapI = -1
    function isleMap(): string {
        if (mapI != isle) {
            mapS = ""
            const b = MAPS[isle]
            for (let i = 0; i < b.length; i += 2) for (let k = 0; k < b[i]; k++) mapS += String.fromCharCode(b[i + 1])
            mapI = isle
        }
        return mapS
    }
    function tileAt(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 0
        return TILECH.indexOf(isleMap().charAt(y * MW + x))
    }
    function walkable(t: number): boolean { return t != 0 && t != 3 }
    function isNight(): boolean { return tod >= 70 && tod < 110 }
    function findTile(t: number): number {
        const ch = TILECH.charAt(t)
        return isleMap().indexOf(ch)
    }
    function placeAtDock() {
        const i = findTile(9)
        mx = i % MW
        my = Math.idiv(i, MW) - 1
        if (!walkable(tileAt(mx, my))) my++
    }
    function refreshPal() {
        palNight = isNight()
        OS.palette(palNight ? nightPal : DAY)
    }
    // story scene: dialogue in day colours over the frozen screen, then back to the time of day
    function story(lines: string[], done: () => void) {
        OS.story(lines, NAMES, faces, [8, 9, 1, 8], done, DAY)
    }
    function applyTime() {
        const n = isNight()
        if (n == palNight) return
        palNight = n
        OS.palette(n ? nightPal : DAY)
        say(n ? "NIGHT FALLS... MONSTERS GROW BOLD" : "THE SUN RISES", 2)
    }

    // ---------- party ----------
    function expNeed(lv: number): number { return lv * lv * 10 + 10 }
    function atkOf(h: Hero): number { return h.atk + W_ATK[wTier] }
    function defOf(h: Hero): number { return h.def + A_DEF[aTier] }
    function levelUp(h: Hero) {
        const i = h.idx
        h.lv++
        h.maxhp += G_HP[i] + randint(0, 3); h.maxmp += G_MP[i]
        h.atk += G_ATK[i]; h.def += G_DEF[i]; h.mag += G_MAG[i]; h.spd += h.lv % 2
        h.hp = h.maxhp
        h.mp = h.maxmp
    }
    // full state as numbers: used for inn snapshots and for SAVE GAME
    function stateArr(): number[] {
        const a: number[] = []
        for (const h of party) { a.push(h.lv); a.push(h.exp); a.push(h.maxhp); a.push(h.maxmp); a.push(h.atk); a.push(h.def); a.push(h.mag); a.push(h.spd) }
        a.push(gold); a.push(items[0]); a.push(items[1]); a.push(items[2]); a.push(items[3])
        a.push(isle); a.push(mx); a.push(my); a.push(crystals); a.push(wTier); a.push(aTier); a.push(tod)
        a.push(flags)
        return a
    }
    function loadArr(a: number[]) {
        let k = 0
        for (const h of party) {
            h.lv = a[k++]; h.exp = a[k++]; h.maxhp = a[k++]; h.maxmp = a[k++]
            h.atk = a[k++]; h.def = a[k++]; h.mag = a[k++]; h.spd = a[k++]
            h.hp = h.maxhp; h.mp = h.maxmp; h.status = 0
        }
        gold = a[k++]; items[0] = a[k++]; items[1] = a[k++]; items[2] = a[k++]; items[3] = a[k++]
        isle = a[k++]; mx = a[k++]; my = a[k++]; crystals = a[k++]; wTier = a[k++]; aTier = a[k++]; tod = a[k++]
        if (k < a.length) flags = a[k++]
        else {
            // a save from before the story: mark what the party has already seen
            flags = F_INTRO | F_CAPT | F_MET | F_SEEN
            for (let i = 1; i <= crystals; i++) flags |= (F_SEEN << i) | (F_MET << i)
        }
        mode = M_MAP; moveDir = -1
        palNight = !isNight()
        applyTime()
    }
    function totalExp(): number { let s = 0; for (const h of party) s += h.exp + h.lv * 20; return s }

    function newGame(st: number[]) {
        party = [new Hero(0), new Hero(1), new Hero(2)]
        items = [3, 1, 1, 1]
        gold = 60
        crystals = 0; wTier = 0; aTier = 0; tod = 10; isle = 0
        mx = 9; my = 14; moveDir = -1
        steps = 15
        mode = M_MAP
        isNew = false
        best = OS.hiScore(10)
        palNight = true
        flags = 0
        if (st && st.length >= 36) loadArr(st)
        else {
            applyTime()
            flags = F_INTRO | F_SEEN | F_MET
            story([
                "3:ARIN! LYRA! BRAM! THANK THE STARS YOU CAME.",
                "3:THE VOID KING HAS RETURNED. HE HUNTS THE THREE CRYSTALS.",
                "2:THEN WE FIND THEM FIRST. WHERE DO WE BEGIN?",
                "3:THE EARTH CRYSTAL LIES IN THE CAVE TO THE NORTH-EAST.",
                "0:COME ON, YOU TWO. LET'S GO BE HEROES."
            ], function () { say("FIND THE CAVE (NORTH-EAST)", 3) })
        }
        inn = stateArr()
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
        tod = (tod + 1) % 120
        applyTime()
        if (t == 6) { mode = M_TOWN; townSel = 0; shop = false; return }
        if (t == 7) { enterDungeon(); return }
        if (t == 8) { enterDungeon(); return }
        if (t == 9) {
            if (crystals == 0) { say("THE SHIP SAILS WHEN YOU HOLD A CRYSTAL", 2.5); my--; return }
            mode = M_SAIL
            sailSel = isle == 0 ? 1 : 0
            if (!(flags & F_CAPT)) {
                flags |= F_CAPT
                story([
                    "4:AHOY! CAPTAIN REY. THE ELDER PAID YOUR PASSAGE.",
                    "4:I'LL SAIL TO ANY ISLE YOU HOLD A CRYSTAL FOR."
                ], null)
            }
            return
        }
        if (t != 5) {
            steps -= (t == 2 || t == 12 || t == 13 ? 2 : 1) * (isNight() ? 1.5 : 1)
            if (steps <= 0) {
                steps = randint(12, 24)
                const base = isle * 10 + (isle < 3 && isNight() ? 3 : 0)
                const n = randint(1, isle == 0 ? 2 : 3)
                const g: number[] = []
                for (let i = 0; i < n; i++) g.push(base + randint(0, 2))
                startBattle(g, 0, false)
            }
        }
    }

    function enterDungeon() {
        dFloor = 0
        dFloors = DFLOORS[isle]
        mode = M_DUNGEON
    }
    // what the villain says before each guardian
    function bossLines(): string[] {
        if (isle == 0) return [
            "5:(A VOICE ECHOES) THE ELDER SENDS CHILDREN?",
            "5:MY WYRM WILL MAKE A MEAL OF YOU.",
            "1:THEN LET'S GIVE HIM A SHOW. ARIN, UP FRONT!"]
        if (isle == 1) return [
            "5:THE SUN CRYSTAL FEEDS MY TITAN. YOU WALK IN ITS SHADOW.",
            "2:SHADOWS FADE AT NOON, KING. AND WE BROUGHT THE SUN."
]
        if (isle == 2) return [
            "5:CLEVER HEROES. YOU BRING ME THE CRYSTALS.",
            "1:BRING THEM TO HIM? WHAT DOES HE MEAN?",
            "5:EVERY CRYSTAL YOU WAKE CALLS TO ME. DRAKE - FREEZE THEM.",
            "0:IT DOESN'T MATTER WHAT HE WANTS. WE FINISH THIS!"]
        return [
            "5:AT LAST. THREE CRYSTALS, BROUGHT BY THE ONLY HANDS THAT COULD WAKE THEM.",
            "1:YOU NEEDED US. YOU COULDN'T TOUCH THEM YOURSELF.",
            "5:WITH THEIR LIGHT I OPEN THE HOLLOW. YOUR WORLD WILL SLEEP IN DARKNESS.",
            "0:NOT WHILE WE STAND. LYRA, BRAM - TOGETHER!"]
    }
    function dungeonBattle() {
        dFloor++
        if (isle == 3 && dFloor == 4 && !(flags & F_MORG)) {
            story([
                "6:HALT! GENERAL MORG GUARDS THESE STAIRS. NONE PASS.",
                "0:WE'VE COME TOO FAR TO TURN BACK NOW.",
                "6:THE KING PROMISED US A NEW SUN!",
                "2:HE TRULY BELIEVES IT... HE'S BEEN LIED TO."
            ], function () { startBattle([34], isle + 1, false); bMorg = true })
            return
        }
        if (dFloor >= dFloors) {
            const k = isle == 3 ? 33 : isle * 10 + 9
            if (isle < 3 && crystals > isle) { startBattle([k], isle + 1, true); return }
            story(bossLines(), function () { startBattle([k], isle + 1, true) })
            return
        }
        const base = isle == 3 ? 30 : isle * 10 + 6
        const g: number[] = []
        const n = randint(2, 3)
        for (let i = 0; i < n; i++) g.push(base + randint(0, 2))
        startBattle(g, isle + 1, false)
    }

    // ---------- battle ----------
    // shade colour for each body colour (sprites are drawn with body 3 / shade 6 and recoloured)
    const SHADE = hex`000b0e0a0e04080608080c0c0f0b0c0c`
    function startBattle(group: number[], kind: number, boss: boolean) {
        foes = []
        foeImg = []
        foeFl = []
        bMorg = false
        const n = group.length
        for (let i = 0; i < n; i++) {
            const k = group[i]
            const fk = OS.rd(F_KIND, k)
            const huge = k >= 34                       // MORG and THE HOLLOW: sprite drawn at double size
            const big = fk == 7 || fk == 8
            foes.push(new Foe(k, huge ? 14 : (big ? 14 : 8 + (i % 2) * 24), huge ? 18 : (big ? 30 : 4 + i * 25)))
            // recolour the kind's sprite for this monster, and make its white hit-flash copy
            const c = OS.rd(F_COL, k)
            let im = FOE_ART[fk].clone()
            im.replace(6, SHADE[c])
            im.replace(3, c)
            if (huge) im = im.doubled()
            const fl = im.clone()
            for (let col = 2; col < 16; col++) fl.replace(col, 1)
            foeImg.push(im)
            foeFl.push(fl)
        }
        buildBattleBg(kind)
        for (const h of party) { h.atb = Math.random() * 40; h.defend = false; h.sleepT = 0; if (h.status == 2) h.status = 0 }
        bKind = kind
        bBoss = boss
        bstate = B_TIME
        ready = []
        actor = -1
        mode = M_BATTLE
        music.siren.play()
    }

    // ---------- battle backdrop, drawn once per battle ----------
    let bgSeed = 1
    function brnd(n: number): number {
        bgSeed = (bgSeed * 1103515245 + 12345) & 0x7fffffff
        return (bgSeed >> 8) % n
    }
    function buildBattleBg(kind: number) {
        const b = bgImg
        bgSeed = isle * 97 + kind * 13 + 5
        if (kind == 0) {
            const night = isNight()
            // sky: two colours dithered into each other
            const top = isle == 3 ? 12 : 8
            const low = isle == 3 ? 10 : 9
            b.fill(low)
            b.fillRect(0, 0, 160, 16, top)
            for (let y = 16; y < 32; y++) for (let x = (y % 2); x < 160; x += 2 + ((y - 16) >> 2)) b.setPixel(x, y, top)
            if (night || isle == 3) {
                for (let k = 0; k < 24; k++) b.setPixel(brnd(160), brnd(34), 1)
                b.fillCircle(132, 11, 6, 1); b.fillCircle(135, 9, 5, top)
            } else {
                b.fillCircle(132, 11, 6, 5); b.fillCircle(132, 11, 4, 1)
                for (let k = 0; k < 3; k++) { const cx = 20 + k * 50 + brnd(10); b.fillRect(cx, 8 + k * 4, 22, 4, 1); b.fillRect(cx + 4, 6 + k * 4, 12, 3, 1) }
            }
            // far mountains / dunes
            const far = isle == 1 ? 4 : (isle == 2 ? 11 : 12)
            for (let x = 0; x < 160; x++) {
                const h = Math.floor(10 + Math.sin(x * 0.07 + isle) * 5 + Math.sin(x * 0.19) * 3)
                b.fillRect(x, 46 - h, 1, h + 4, far)
                if (isle == 2 && h > 13) b.setPixel(x, 46 - h, 1)
            }
            // near features
            if (isle == 0) for (let k = 0; k < 12; k++) { const x = k * 14 + brnd(6); b.fillRect(x + 4, 42, 2, 8, 14); b.fillCircle(x + 5, 39, 5, 6); b.fillCircle(x + 4, 38, 3, 7) }
            else if (isle == 1) { for (let k = 0; k < 2; k++) { const x = 30 + k * 70; for (let r = 0; r < 14; r++) b.fillRect(x - r, 34 + r, r * 2 + 1, 1, r % 4 == 3 ? 4 : 5) } }
            else if (isle == 2) for (let k = 0; k < 14; k++) { const x = k * 12 + brnd(5); for (let r = 0; r < 9; r++) b.fillRect(x - (r >> 1), 37 + r, r + 1, 1, r % 3 == 2 ? 1 : 6); b.fillRect(x, 46, 1, 4, 14) }
            else for (let k = 0; k < 5; k++) { const x = 10 + k * 34; const y = 12 + brnd(20); b.fillRect(x, y, 14, 4, 10); b.fillRect(x + 3, y + 4, 8, 3, 12) }
            // ground with perspective lines and texture
            const g = isle == 0 ? 7 : (isle == 1 ? 13 : (isle == 2 ? 1 : 12))
            const gd = isle == 0 ? 6 : (isle == 1 ? 4 : (isle == 2 ? 9 : 10))
            b.fillRect(0, 50, 160, 28, g)
            for (let k = 0; k < 5; k++) b.fillRect(0, 51 + k * k + k * 2, 160, 1, gd)
            for (let k = 0; k < 9; k++) b.drawLine(80 + (k - 4) * 6, 50, 80 + (k - 4) * 40, 78, gd)
            for (let k = 0; k < 40; k++) { const x = brnd(160); const y = 52 + brnd(26); b.setPixel(x, y, gd); b.setPixel(x + 1, y - 1, gd) }
        } else {
            const d = kind - 1
            const wall = d == 0 ? 14 : (d == 1 ? 4 : (d == 2 ? 9 : 10))
            const dark = d == 0 ? 15 : (d == 1 ? 14 : (d == 2 ? 8 : 12))
            const lit = d == 2 ? 1 : (d == 1 ? 5 : 13)
            b.fill(dark)
            // brick wall
            for (let y = 2; y < 48; y += 6) for (let x = -((y >> 1) % 2) * 8; x < 160; x += 16) {
                b.fillRect(x + 1, y, 14, 5, wall)
                b.fillRect(x + 1, y, 14, 1, lit)
            }
            // pillars
            for (let k = 0; k < 4; k++) {
                const x = 10 + k * 44
                b.fillRect(x, 0, 12, 50, dark); b.fillRect(x + 1, 0, 10, 50, wall)
                b.fillRect(x + 2, 0, 2, 50, lit); b.fillRect(x + 9, 0, 2, 50, dark)
                b.fillRect(x - 1, 44, 14, 6, lit); b.fillRect(x - 1, 48, 14, 2, dark)
            }
            // floor tiles in perspective
            b.fillRect(0, 50, 160, 28, wall)
            for (let k = 0; k < 5; k++) b.fillRect(0, 51 + k * k + k * 2, 160, 1, dark)
            for (let k = 0; k < 11; k++) b.drawLine(80 + (k - 5) * 8, 50, 80 + (k - 5) * 34, 78, dark)
        }
    }

    function aliveFoes(): number { let n = 0; for (const f of foes) if (f.hp > 0) n++; return n }
    function aliveHeroes(): number { let n = 0; for (const h of party) if (h.hp > 0) n++; return n }

    function pop(x: number, y: number, s: string, c: number) {
        let k = 0
        for (let i = 0; i < popT.length; i++) if (popT[i] > popT[k]) k = i
        popX[k] = x; popY[k] = y; popS[k] = s; popC[k] = c; popT[k] = -0.25
    }
    function heroX(i: number): number { return 120 + i * 12 }
    function heroY(i: number): number { return 8 + i * 23 }

    function physDmg(atk: number, def: number, mult: number): number {
        return Math.max(1, Math.floor((atk * 2 - def) * mult * (0.85 + Math.random() * 0.3)))
    }

    function hitFoe(h: Hero, i: number, mult: number) {
        const f = foes[i]
        const d = physDmg(atkOf(h), OS.rd(F_DEF, f.k), mult)
        f.hp = Math.max(0, f.hp - d)
        f.flash = 0.5
        pop(fcx(i), f.y, "" + d, 1)
        animTargets |= 1 << (4 + i)
    }

    function heroAct(hi: number) {
        const h = party[hi]
        animSide = 0
        animWho = hi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        if (pendType == 0 || (pendType == 1 && pendId <= 1)) {
            animFx = 0
            if (pendType == 1) h.mp -= OS.rd(S_MP, pendId)
            if (pendType == 1 && pendId == 1) {
                for (let i = 0; i < foes.length; i++) if (foes[i].hp > 0) hitFoe(h, i, 1.2)
            } else {
                let i = tIdx
                if (foes[i].hp <= 0) { i = -1; for (let k = 0; k < foes.length; k++) if (foes[k].hp > 0) { i = k; break } }
                if (i < 0) return
                hitFoe(h, i, pendType == 1 ? 2 : 1)
            }
        } else if (pendType == 1) {
            const s = pendId
            const tg = OS.rd(S_TGT, s)
            h.mp -= OS.rd(S_MP, s)
            const el = OS.rd(S_EL, s)
            animFx = s == 6 ? 7 : (el == 1 ? 1 : (el == 2 ? 2 : (el == 3 ? 3 : (el == 4 ? 6 : 4))))
            if (tg == 0 || tg == 1) {
                for (let i = 0; i < foes.length; i++) {
                    const f = foes[i]
                    if (f.hp <= 0) continue
                    if (tg == 0 && i != tIdx) continue
                    const weak = el > 0 && OS.rd(F_WEAK, f.k) == el
                    const d = Math.max(1, Math.floor((OS.rd(S_POW, s) + h.mag * 2.2) * (weak ? 2 : 1) * (0.9 + Math.random() * 0.2) - OS.rd(F_DEF, f.k) / 2))
                    f.hp = Math.max(0, f.hp - d)
                    f.flash = 0.5
                    pop(fcx(i), f.y, "" + d, weak ? 5 : 1)
                    animTargets |= 1 << (4 + i)
                }
            } else {
                for (let i = 0; i < 3; i++) {
                    const a = party[i]
                    if (tg == 3 ? a.hp <= 0 : i != tIdx) continue
                    if (tg == 4) {
                        if (a.hp > 0) continue
                        a.hp = Math.floor(a.maxhp / 2)
                        a.status = 0
                        pop(heroX(i), heroY(i), "LIFE", 7)
                    } else if (a.hp <= 0) continue
                    else if (tg == 5) { a.status = 0; a.sleepT = 0; pop(heroX(i), heroY(i), "PURE", 7) }
                    else if (tg == 6) { a.atb = 100; if (ready.indexOf(i) < 0 && i != hi) ready.push(i); pop(heroX(i), heroY(i), "HASTE", 9) }
                    else {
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
            else if (it == 2 && a.hp <= 0) { a.hp = Math.floor(a.maxhp / 2); a.status = 0; pop(heroX(tIdx), heroY(tIdx), "LIFE", 7) }
            else if (it == 3 && a.hp > 0) { a.status = 0; a.sleepT = 0; pop(heroX(tIdx), heroY(tIdx), "CURED", 7) }
        }
        h.atb = 0
        OS.blip(animFx == 0 ? 200 : 700, 40)
    }

    function afflict(h: Hero, f: Foe) {
        const st = OS.rd(F_STAT, f.k)
        if (st > 0 && h.status == 0 && h.hp > 0 && Math.random() < 0.3) {
            h.status = st
            if (st == 2) h.sleepT = 4
            pop(heroX(party.indexOf(h)), heroY(party.indexOf(h)) + 8, st == 1 ? "POISON" : "SLEEP", st == 1 ? 10 : 9)
        }
    }

    function hurtHero(i: number, d: number, f: Foe) {
        const h = party[i]
        if (h.defend) d = Math.floor(d / 2)
        h.hp = Math.max(0, h.hp - d)
        h.flash = 0.5
        if (h.status == 2) { h.status = 0; h.sleepT = 0 }            // a hit wakes you up
        pop(heroX(i), heroY(i), "" + d, 2)
        animTargets |= 1 << i
        afflict(h, f)
    }

    function foeAct(fi: number) {
        const f = foes[fi]
        f.atb = 0
        f.turns++
        animSide = 1
        animWho = fi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        let ti = randint(0, 2)
        for (let k = 0; k < 3 && party[ti].hp <= 0; k++) ti = (ti + 1) % 3
        if (Math.random() < 0.3) for (let i = 0; i < 3; i++) if (party[i].hp > 0 && party[i].hp < party[ti].hp) ti = i
        const boss = OS.rd(F_KIND, f.k) >= 7 || f.k >= 33
        // VOID KING and THE HOLLOW unleash a party-wide blast every third turn (the HOLLOW every second)
        const nova = (f.k == 33 && f.turns % 3 == 0) || (f.k == 35 && f.turns % 2 == 0)
        const cast = OS.rd(F_MAG, f.k) > 0 && (nova || Math.random() < 0.4)
        if (cast) {
            animFx = 5
            const all = nova || (boss && Math.random() < 0.5)
            for (let i = 0; i < 3; i++) {
                const h = party[i]
                if (h.hp <= 0 || (!all && i != ti)) continue
                const d = Math.max(1, Math.floor((OS.rd(F_MAG, f.k) * (nova ? 2.2 : 1.6)) * (0.85 + Math.random() * 0.3) - h.mag / 2))
                hurtHero(i, d, f)
            }
        } else {
            animFx = 0
            hurtHero(ti, physDmg(OS.rd(F_ATK, f.k), defOf(party[ti]), 1), f)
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
        for (let i = 0; i < ready.length; i++) if (party[ready[i]].hp <= 0) { ready.removeAt(i); i-- }
        if (ready.length > 0) { openCmd(ready.shift()); return }
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            if (h.hp <= 0) { h.atb = 0; continue }
            if (h.status == 2) {                       // asleep: no gauge until you wake
                h.sleepT -= dt
                if (h.sleepT <= 0) { h.status = 0; pop(heroX(i), heroY(i), "AWAKE", 1) }
                continue
            }
            if (h.atb < 100) {
                h.atb += h.spd * dt * 7
                if (h.atb >= 100) {
                    h.atb = 100
                    h.defend = false
                    if (h.status == 1) {               // poison bites each turn
                        const d = Math.max(1, Math.idiv(h.maxhp, 12))
                        h.hp = Math.max(1, h.hp - d)
                        pop(heroX(i), heroY(i), "" + d, 10)
                    }
                    ready.push(i)
                    OS.blip(1200, 20)
                }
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
        if (isNight() && bKind == 0) { exp = Math.floor(exp * 1.25); g = Math.floor(g * 1.25) }
        gold += g
        winLines = ["VICTORY!", "EXP " + exp + "   GOLD " + g]
        for (const h of party) {
            if (h.hp <= 0) continue
            h.exp += exp
            while (h.exp >= expNeed(h.lv) && h.lv < 50) {
                levelUp(h)
                winLines.push(H_NAME[h.idx] + " IS NOW LEVEL " + h.lv)
                for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) == h.lv) winLines.push(" LEARNED " + S_NAME[s])
            }
        }
        gotCrys = false
        if (bBoss && isle < 3 && crystals <= isle) {
            gotCrys = true
            crystals = isle + 1
            winLines.push("GOT THE " + CRYS[isle] + " CRYSTAL!")
            winLines.push(crystals < 3 ? "SAIL TO " + ISLE[crystals] + "!" : "THE VOID ISLE RISES!")
        }
        bstate = B_WIN
        music.powerUp.play()
    }

    function endGame() {
        mode = M_END
        isNew = OS.submitScore(10, totalExp() + gold)
        best = OS.hiScore(10)
        OS.clearSave()
    }

    // townsfolk: what they say depends on how far the story has come
    function townLines(): string[] {
        const first = !(flags & (F_MET << isle))
        flags |= F_MET << isle
        if (isle == 0) {
            if (crystals == 0) return ["3:THE CAVE IS NORTH-EAST. REST AT THE INN FIRST."]
            if (crystals < 3) return ["3:EACH CRYSTAL YOU FREE BRIGHTENS THE SKY."]
            return ["3:I SEE THE TOWER FROM HERE. COME HOME SAFE."]
        }
        if (isle == 1) {
            if (crystals < 2) return first ? [
                "7:THE VOID KING'S TITAN HAS TAKEN MY PYRAMID.",
                "7:BRING IT DOWN AND THE SUN CRYSTAL IS YOURS."
            ] : ["7:THE PYRAMID IS NORTH. HIT THE TITAN WITH ICE MAGIC."]
            return ["7:THE SUN SHINES ON DUNE AGAIN. GO WELL, HEROES."]
        }
        if (isle == 2) {
            if (crystals < 3) return first ? [
                "8:HAH! SOUTHERNERS IN THE SNOW. YOU'LL FREEZE FIRST.",
                "8:THE FROST DRAKE SLEEPS IN THE ICE CAVE, NORTH-WEST. FIRE MELTS IT."
            ] : ["8:FIRE, FRIENDS. THE DRAKE FEARS FIRE."]
            return ["8:THE SAGAS WILL SING OF YOU. GO FINISH HIM."]
        }
        return []
    }

    function landLines(): string[] {
        if (isle == 1) return ["1:DUNE IS WEST OF THE DOCK. LET'S FIND THE QUEEN."]
        if (isle == 2) return ["2:THE TOWN OF RIME IS EAST. STAY CLOSE."]
        return [
            "5:WELCOME, HEROES. I WAIT ATOP MY TOWER.",
            "2:HE KNOWS WE'RE HERE. SEVEN FLOORS... STAY SHARP."]
    }

    function crystalLines(): string[] {
        if (crystals == 1) return [
            "1:THE EARTH CRYSTAL... IT'S WARM, LIKE A HEARTBEAT.",
            "2:A SHIP WAITS AT THE DOCK. SAND ISLE IS NEXT."]
        if (crystals == 2) return [
            "2:THE SUN CRYSTAL. IT BURNS WITHOUT ANY HEAT.",
            "1:FROST ISLE IS NEXT. PACK SOMETHING WARM."]
        return [
            "1:ALL THREE! LOOK - A TOWER IS RISING FROM THE SEA!",
            "0:THAT'S WHERE HE IS. NO MORE RUNNING. WE END IT THERE."]
    }

    function afterVictory() {
        if (bMorg) {
            flags |= F_MORG
            mode = M_DUNGEON
            story([
                "6:...THE KING... PROMISED US... A NEW SUN...",
                "2:HE LIED TO HIS OWN PEOPLE TOO. REST NOW, GENERAL."
            ], null)
            return
        }
        if (bBoss && isle == 3) {
            if (foes[0].k == 33) {
                // the Void King falls... and opens the door he was guarding
                story([
                    "5:FOOLS... I WAS NEVER THE MASTER. I WAS ONLY... THE DOOR...",
                    "2:THE SKY IS SPLITTING! SOMETHING IS COMING THROUGH!",
                    "1:ALL THREE CRYSTALS ARE SHINING - THEY'RE GIVING US THEIR LIGHT!",
                    "0:THEN THIS IS THE REAL FIGHT. EVERYTHING WE HAVE - NOW!"
                ], function () {
                    for (const h of party) { if (h.hp <= 0) h.hp = Math.idiv(h.maxhp, 2); h.mp = h.maxmp }
                    startBattle([35], 4, true)
                })
                return
            }
            story([
                "1:IT'S GONE. THE HOLLOW IS SEALED.",
                "3:(ON ELM ISLE) THE SKY IS CLEAR. THEY DID IT!",
                "2:LET'S GO HOME. I COULD SLEEP FOR A WEEK.",
                "0:HOME... AND AFTER THAT, MAYBE THE NEXT ADVENTURE."
            ], endGame)
            return
        }
        if (bKind > 0 && !bBoss) {
            mode = M_DUNGEON
            // treasure between floors
            if (Math.random() < 0.4) {
                if (Math.random() < 0.5) { const g = 20 + isle * 40 + randint(0, 30); gold += g; say("TREASURE! " + g + " GOLD", 2) }
                else { const it = randint(0, 3); items[it] = Math.min(9, items[it] + 1); say("TREASURE! A " + I_NAME[it], 2) }
            }
            return
        }
        if (bBoss) {
            mode = M_MAP
            my++
            OS.saveLabel = "CRYSTALS " + crystals
            OS.save(true)
            if (gotCrys) story(crystalLines(), function () {
                say(crystals < 3 ? "TAKE THE SHIP (DOCK) TO " + ISLE[crystals] : "SAIL TO THE VOID ISLE", 3)
            })
            return
        }
        mode = M_MAP
    }

    // two fixed command lists (built once, not every frame)
    const CMD_K = ["FIGHT", "SKILL", "ITEM", "DEFEND", "RUN"]
    const CMD_M = ["FIGHT", "MAGIC", "ITEM", "DEFEND", "RUN"]
    function cmdNames(): string[] {
        return party[actor].idx == 0 ? CMD_K : CMD_M
    }
    function buildSpellList() {
        subList = []
        const h = party[actor]
        for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) <= h.lv) subList.push(s)
        subSel = 0
    }

    // ---------- input ----------
    function shopCount(): number { return 7 }

    function onDir(dx: number, dy: number) {
        if (OS.storyPending()) return
        if (mode == M_BATTLE) {
            if (bstate == B_CMD) cmdSel = (cmdSel + dy + 5) % 5
            else if (bstate == B_SPELL) { if (subList.length > 0) subSel = (subSel + dy + subList.length) % subList.length }
            else if (bstate == B_ITEM) subSel = (subSel + dy + 4) % 4
            else if (bstate == B_TARGET) {
                const n = tSide == 0 ? foes.length : 3
                for (let k = 0; k < n; k++) {
                    tIdx = (tIdx + (dy != 0 ? dy : dx) + n) % n
                    if (tSide == 0 ? foes[tIdx].hp > 0 : true) break
                }
            }
            OS.blip(900, 10)
        } else if (mode == M_TOWN) {
            const n = shop ? shopCount() : 4
            townSel = (townSel + dy + n) % n
            OS.blip(900, 10)
        } else if (mode == M_SAIL) {
            const n = Math.min(4, crystals + 1)
            sailSel = (sailSel + dy + n) % n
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

    function buyGear(weapon: boolean) {
        const tier = isle + 1
        const cur = weapon ? wTier : aTier
        if (cur >= tier) { say("YOU ALREADY HAVE " + GEAR[cur], 1.5); return }
        const cost = weapon ? W_COST[tier] : A_COST[tier]
        if (gold < cost) { say("NOT ENOUGH GOLD", 1.5); return }
        gold -= cost
        if (weapon) wTier = tier; else aTier = tier
        say(GEAR[tier] + (weapon ? " WEAPONS!" : " ARMOR!"), 2)
        music.baDing.play()
    }

    function onA() {
        if (OS.storyPending()) return
        if (msgT > 0 && mode == M_MAP) { msgT = 0; return }
        if (mode == M_OVER) { loadArr(inn); return }
        if (mode == M_END) { OS.launch(10); return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_DUNGEON) { dungeonBattle(); return }
        if (mode == M_SAIL) {
            if (sailSel == isle) { mode = M_MAP; my--; return }
            isle = sailSel
            placeAtDock()
            mode = M_MAP
            say("WELCOME TO " + ISLE[isle], 2.5)
            music.powerUp.play()
            if (!(flags & (F_SEEN << isle))) {
                flags |= F_SEEN << isle
                story(landLines(), null)
            }
            return
        }
        if (mode == M_TOWN) {
            if (!shop) {
                if (townSel == 0) {
                    const cost = 10 + isle * 15
                    if (gold >= cost) {
                        gold -= cost
                        for (const h of party) { h.hp = h.maxhp; h.mp = h.maxmp; h.status = 0 }
                        tod = 0
                        applyTime()
                        inn = stateArr()
                        OS.saveLabel = "LV " + party[0].lv + " " + TOWN[isle]
                        OS.save(true)
                        say("YOU REST UNTIL MORNING", 2)
                        music.baDing.play()
                    } else say("NOT ENOUGH GOLD", 2)
                } else if (townSel == 1) { shop = true; townSel = 0 }
                else if (townSel == 2) story(townLines(), null)
                else { mode = M_MAP; my++ }
            } else {
                if (townSel == 6) { shop = false; townSel = 1; return }
                if (townSel == 4) { buyGear(true); return }
                if (townSel == 5) { buyGear(false); return }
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
            const tg = OS.rd(S_TGT, s)
            if (tg == 1 || tg == 3) heroAct(actor)
            else chooseTarget(tg == 0 ? 0 : 1)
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
        if (OS.storyPending()) return
        if (mode == M_MAP && moveDir < 0) { mode = M_STATUS; return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_OVER || mode == M_END) { OS.toMenu(); return }
        if (mode == M_SAIL) { mode = M_MAP; my--; return }
        if (mode == M_DUNGEON) { mode = M_MAP; my++; return }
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
        if (fl) t.fillRect(x - 5, y - 2, 11, 18, 1)
        else t.drawTransparentImage(heroImg[i], x - 7, y - 3)
        if (h.status == 1) t.setPixel(x + randint(-4, 4), y - 4, 10)
        if (h.status == 2) t.print("Z", x + 4, y - 8 - Math.floor(animClock * 4) % 3, 9, image.font5)
        if (h.defend) t.drawRect(x - 9, y - 3, 3, 8, 9)
        if (bstate == B_CMD || bstate == B_SPELL || bstate == B_ITEM || bstate == B_TARGET) if (actor == i) t.fillRect(x - 1, y - 7, 2, 3, 5)
    }

    function drawFoe(t: Image, i: number) {
        const f = foes[i]
        if (f.hp <= 0) return
        const fl = f.flash > 0 && Math.floor(f.flash * 20) % 2 == 0
        const bob = Math.floor(animClock * 3 + i) % 2
        const im = fl ? foeFl[i] : foeImg[i]
        t.drawTransparentImage(im, f.x, f.y + bob)
        // boss health bar
        if (bBoss || bMorg) {
            const w = Math.floor(im.width * f.hp / OS.rd(F_HP, f.k))
            t.fillRect(f.x, f.y - 4, im.width, 2, 15)
            t.fillRect(f.x, f.y - 4, w, 2, 2)
        }
    }
    function fcx(i: number): number { return foes[i].x + (foeImg[i].width >> 1) }
    function fcy(i: number): number { return foes[i].y + (foeImg[i].height >> 1) }

    function drawFx(t: Image) {
        if (bstate != B_ANIM || animT > 0.45) return
        const p = animT / 0.45
        if (animFx == 7) { t.fillCircle(30, 40, Math.floor(10 + p * 50), p < 0.5 ? 1 : 5); return }
        for (let i = 0; i < 3; i++) if (animTargets & (1 << i)) fxAt(t, heroX(i), heroY(i) + 6, p)
        for (let i = 0; i < foes.length; i++) if (animTargets & (1 << (4 + i))) fxAt(t, fcx(i), fcy(i), p)
    }
    function fxAt(t: Image, x: number, y: number, p: number) {
        if (animFx == 0) { const o = Math.floor(p * 12) - 6; t.drawLine(x - 6 + o, y - 8, x + 2 + o, y + 6, 1); t.drawLine(x - 3 + o, y - 8, x + 5 + o, y + 6, 9) }
        else if (animFx == 1) { t.fillCircle(x, y, Math.floor(3 + p * 8), 2); t.fillCircle(x, y, Math.floor(2 + p * 4), 4); t.fillCircle(x, y, 2, 5) }
        else if (animFx == 2) { for (let k = 0; k < 4; k++) { const a = k * 1.57 + p * 3; const r = 10 - p * 8; t.fillRect(x + Math.round(Math.cos(a) * r) - 1, y + Math.round(Math.sin(a) * r) - 1, 3, 3, 9) } t.fillRect(x - 1, y - 1, 3, 3, 1) }
        else if (animFx == 3) { let lx = x; let ly = y - 30; for (let k = 0; k < 5; k++) { const nx = x + randint(-4, 4); const ny = ly + 7; t.drawLine(lx, ly, nx, ny, 5); lx = nx; ly = ny } }
        else if (animFx == 4) { for (let k = 0; k < 5; k++) t.setPixel(x - 6 + k * 3, y + 6 - Math.floor(p * 14) - (k % 2) * 3, 7) }
        else if (animFx == 6) { for (let k = 0; k < 4; k++) t.fillRect(x - 8 + k * 5, y - 14 + Math.floor(p * 18) - (k % 2) * 4, 3, 3, 14) }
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
                if (k == 0 && (Math.floor(animClock * 2) + tx + ty) % 2 == 0) { t.drawImage(tileImg[k], tx * 8 - cx + 1, ty * 8 - cy); continue }
                t.drawImage(tileImg[k], tx * 8 - cx, ty * 8 - cy)
            }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0) - cx
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0) - cy
        t.drawTransparentImage(heroMap, Math.floor(fx), Math.floor(fy) - (moveDir >= 0 ? Math.floor(moveP / 4) % 2 : 0))
        win(t, 0, 0, 70, 11)
        t.print(ISLE[isle], 4, 3, 1, image.font5)
        win(t, 104, 0, 56, 11)
        t.print(gold + "G", 108, 3, 5, image.font5)
        // time of day + crystals
        if (isNight()) { t.fillCircle(150, 5, 3, 1); t.fillCircle(152, 4, 3, 8) } else t.fillCircle(150, 5, 3, 5)
        for (let i = 0; i < 3; i++) {
            const c = i < crystals ? (i == 0 ? 7 : (i == 1 ? 5 : 9)) : 12
            t.fillRect(74 + i * 8, 2, 5, 7, c); t.setPixel(75 + i * 8, 3, i < crystals ? 1 : 11)
        }
    }

    function renderBattle(t: Image) {
        t.drawImage(bgImg, 0, 0)
        if (bKind > 0) {
            // torch flames on the pillars flicker
            for (let k = 0; k < 4; k++) {
                const x = 15 + k * 44
                const fl = (Math.floor(animClock * 10) + k) % 3
                t.fillRect(x, 20, 2, 4, 14)
                t.fillRect(x - 1, 15 - fl, 4, 5 + fl, 4)
                t.fillRect(x, 17 - fl, 2, 3, 5)
            }
        }
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i]
            const step = bstate == B_ANIM && animSide == 1 && animWho == i && animT < 0.3 ? 6 : 0
            f.x += step
            drawFoe(t, i)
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
        if (bstate == B_TARGET) {
            const blink = Math.floor(animClock * 6) % 2
            if (tSide == 0) { const f = foes[tIdx]; t.fillRect(f.x - 5 + blink, fcy(tIdx) - 1, 4, 3, 5); OS.center(t, F_NAME[f.k], 2, 1, image.font5) }
            else { t.fillRect(heroX(tIdx) - 14 + blink, heroY(tIdx) + 4, 4, 3, 5); OS.center(t, H_NAME[tIdx], 2, 1, image.font5) }
        }
        win(t, 0, 78, 160, 42)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 82 + i * 12
            const nameC = actor == i && bstate >= B_CMD && bstate <= B_TARGET ? 5 : (h.hp <= 0 ? 2 : 1)
            t.print(H_NAME[i], 4, y, nameC, image.font5)
            if (h.status > 0) t.print(h.status == 1 ? "P" : "Z", 28, y, h.status == 1 ? 10 : 9, image.font5)
            t.print(h.hp + "/" + h.maxhp, 34, y, h.hp < h.maxhp / 4 ? 5 : 1, image.font5)
            t.print("M" + h.mp, 82, y, 9, image.font5)
            t.fillRect(110, y + 1, 46, 4, 15)
            t.fillRect(110, y + 1, Math.floor(46 * h.atb / 100), 4, h.atb >= 100 ? 5 : (h.status == 2 ? 11 : 9))
        }
        if (bstate == B_CMD) {
            const names = cmdNames()
            win(t, 62, 22, 46, 54)
            for (let i = 0; i < 5; i++) t.print((cmdSel == i ? ">" : " ") + names[i], 65, 26 + i * 10, cmdSel == i ? 5 : 1, image.font5)
        } else if (bstate == B_SPELL) {
            win(t, 36, 14, 72, 62)
            if (subList.length == 0) t.print("NONE", 42, 20, 1, image.font5)
            const first = Math.max(0, Math.min(subSel - 2, subList.length - 5))
            for (let j = 0; j < 5 && first + j < subList.length; j++) {
                const i = first + j
                const s = subList[i]
                const ok = party[actor].mp >= OS.rd(S_MP, s)
                t.print((subSel == i ? ">" : " ") + S_NAME[s], 39, 18 + j * 11, subSel == i ? 5 : (ok ? 1 : 11), image.font5)
                t.print("" + OS.rd(S_MP, s), 92, 18 + j * 11, 9, image.font5)
            }
        } else if (bstate == B_ITEM) {
            win(t, 30, 18, 78, 50)
            for (let i = 0; i < 4; i++) t.print((subSel == i ? ">" : " ") + I_NAME[i] + " " + items[i], 33, 22 + i * 10, subSel == i ? 5 : (items[i] > 0 ? 1 : 11), image.font5)
        } else if (bstate == B_WIN) {
            win(t, 6, 14, 148, 56)
            for (let i = 0; i < Math.min(4, winLines.length); i++) OS.center(t, winLines[i], 20 + i * 11, i == 0 ? 5 : 1, i == 0 ? image.font8 : image.font5)
        }
        if (bBoss && bstate == B_TIME) OS.center(t, F_NAME[foes[0].k], 2, 2, image.font5)
    }

    function renderTown(t: Image) {
        // street scene: sky, a row of houses with lit windows, cobbles
        const roof = isle == 0 ? 2 : (isle == 1 ? 4 : 8)
        const wallc = 13
        t.fill(9)
        for (let k = 0; k < 5; k++) {
            const x = 4 + k * 32
            const h = 18 + (k % 2) * 4
            t.fillRect(x, 40 - h, 26, h, wallc)
            t.fillRect(x, 40 - h, 1, h, 1)
            for (let r = 0; r < 7; r++) t.fillRect(x - 2 + r, 40 - h - 7 + r, 30 - r * 2, 1, r == 6 ? 15 : roof)
            t.fillRect(x + 10, 40 - 9, 6, 9, 14); t.setPixel(x + 14, 40 - 5, 5)
            const lit = isNight() ? 5 : 9
            t.fillRect(x + 3, 40 - h + 4, 4, 4, lit); t.fillRect(x + 19, 40 - h + 4, 4, 4, lit)
            t.drawRect(x + 3, 40 - h + 4, 4, 4, 14); t.drawRect(x + 19, 40 - h + 4, 4, 4, 14)
        }
        t.fillRect(0, 40, 160, 80, isle == 2 ? 1 : 11)
        for (let y = 42; y < 120; y += 4) for (let x = (y >> 2) % 2 * 4; x < 160; x += 8) t.fillRect(x, y, 6, 3, isle == 2 ? 9 : 13)
        // the town's speaker
        const who = isle == 0 ? 3 : (isle == 1 ? 7 : 8)
        if (!shop && isle < 3) { t.fillRect(124, 44, 30, 30, 15); t.drawImage(faces[who], 127, 47); t.drawRect(124, 44, 30, 30, 9) }
        win(t, shop ? 22 : 6, 44, shop ? 116 : 114, 72)
        if (shop) OS.center(t, "SHOP OF " + TOWN[isle], 48, 5, image.font5)
        else t.print("TOWN OF " + TOWN[isle], 12, 48, 5, image.font5)
        if (shop) {
            const tier = isle + 1
            for (let i = 0; i < 7; i++) {
                let s = ""
                if (i < 4) s = I_NAME[i] + " " + I_COST[i] + "G"
                else if (i == 4) s = GEAR[tier] + " WPN " + W_COST[tier]
                else if (i == 5) s = GEAR[tier] + " ARM " + A_COST[tier]
                else s = "BACK"
                t.print((townSel == i ? ">" : " ") + s, 26, 58 + i * 8, townSel == i ? 5 : 1, image.font5)
            }
            if (townSel < 4) t.print("x" + items[townSel], 120, 58 + townSel * 8, 9, image.font5)
        } else {
            const opts = ["INN " + (10 + isle * 15) + "G (SAVE)", "SHOP", "TALK", "LEAVE"]
            for (let i = 0; i < 4; i++) t.print((townSel == i ? ">" : " ") + opts[i], 12, 60 + i * 11, townSel == i ? 5 : 1, image.font5)
        }
        win(t, 104, 0, 56, 11)
        t.print(gold + "G", 108, 3, 5, image.font5)
    }

    function renderSail(t: Image) {
        renderMap(t)
        win(t, 30, 30, 100, 60)
        OS.center(t, "SAIL TO", 35, 5, image.font5)
        const n = Math.min(4, crystals + 1)
        for (let i = 0; i < n; i++) t.print((sailSel == i ? ">" : " ") + (i == isle ? "STAY HERE" : ISLE[i]), 40, 45 + i * 9, sailSel == i ? 5 : 1, image.font5)
    }

    function renderStatus(t: Image) {
        renderMap(t)
        win(t, 4, 12, 152, 104)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 16 + i * 22
            t.print(H_NAME[i] + "  LV " + h.lv + (h.status == 1 ? "  POISON" : ""), 10, y, 5, image.font5)
            t.print("HP " + h.hp + "/" + h.maxhp + "  MP " + h.mp + "/" + h.maxmp, 10, y + 7, 1, image.font5)
            t.print("ATK " + atkOf(h) + " DEF " + defOf(h) + " NEXT " + (expNeed(h.lv) - h.exp), 10, y + 14, 9, image.font5)
        }
        t.print("WPN " + GEAR[wTier] + "  ARM " + GEAR[aTier], 10, 84, 1, image.font5)
        t.print("POT" + items[0] + " ETH" + items[1] + " PHX" + items[2] + " ANT" + items[3], 10, 92, 1, image.font5)
        t.print("CRYSTALS " + crystals + "/3   " + (isNight() ? "NIGHT" : "DAY"), 10, 100, 5, image.font5)
    }

    function render(t: Image) {
        if (mode == M_MAP) renderMap(t)
        else if (mode == M_BATTLE) renderBattle(t)
        else if (mode == M_TOWN) renderTown(t)
        else if (mode == M_STATUS) renderStatus(t)
        else if (mode == M_SAIL) renderSail(t)
        else if (mode == M_DUNGEON) {
            const d = isle
            t.fill(d == 0 ? 15 : (d == 1 ? 14 : (d == 2 ? 8 : 12)))
            for (let k = 0; k < 8; k++) t.fillRect(k * 20 + 4, 30, 12, 60, d == 0 ? 14 : (d == 1 ? 4 : (d == 2 ? 9 : 10)))
            win(t, 12, 36, 136, 48)
            OS.center(t, DUNG[d] + " - FLOOR " + (dFloor + 1) + "/" + dFloors, 41, 5, image.font5)
            OS.center(t, dFloor + 1 >= dFloors ? "A GREAT EVIL WAITS..." : "MONSTERS LURK AHEAD", 53, 1, image.font5)
            OS.center(t, "A: GO ON   B: RETREAT", 70, 9, image.font5)
        } else if (mode == M_OVER) {
            t.fill(15)
            OS.center(t, "THE PARTY HAS FALLEN", 40, 2, image.font5)
            OS.center(t, "A: RETRY FROM THE INN", 60, 1, image.font5)
            OS.center(t, "B: MENU", 72, 1, image.font5)
        } else if (mode == M_END) {
            t.fill(12)
            for (let i = 0; i < 3; i++) { const c = i == 0 ? 7 : (i == 1 ? 5 : 9); t.fillRect(56 + i * 20, 26, 8, 14, c); t.fillRect(58 + i * 20, 24, 4, 2, c); t.setPixel(58 + i * 20, 28, 1) }
            OS.center(t, "THE CRYSTALS SHINE AGAIN", 54, 5, image.font5)
            OS.center(t, "THE HOLLOW IS SEALED", 64, 1, image.font5)
            OS.center(t, "SCORE " + (totalExp() + gold) + (isNew ? "  NEW RECORD!" : "  BEST " + best), 78, 1, image.font5)
            OS.center(t, "A: NEW GAME   B: MENU", 94, 9, image.font5)
        }
        if (msgT > 0 && (mode == M_MAP || mode == M_TOWN || mode == M_BATTLE || mode == M_DUNGEON)) {
            win(t, 4, 104, 152, 14)
            OS.center(t, msg, 108, 1, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildArt()
        newGame(OS.loadState())
        OS.onSave(function () {
            if (mode != M_MAP && mode != M_TOWN && mode != M_STATUS) return null
            OS.saveLabel = "LV " + party[0].lv + " " + ISLE[isle]
            return stateArr()
        })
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
        return img`
1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 1 b 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 1 b 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 1 b 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 1 b 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 1 b 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 1 b 8 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 1 b 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 1 b 8 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 1 b 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 e e 8 1 b 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 e e b 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 8 8 8 8 1 b e e 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 c c c c 1 b c c e c c c c c c c c c c c c c 1
1 c c c 1 b c c c c c c c c c c c c c 5 5 5 c 1
1 c c 5 5 5 c c c c c c c c c c c c c 5 5 5 c 1
1 c c 5 5 5 c c c c c c c c c c c c c 5 5 5 c 1
1 c c c c c c c c c c c c c c c c c c c c c c 1
1 c c c c c c c c c c c c c c c c c c c c c c 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
        `
    }

    OS.register(10, "CRYSTAL SAGA", "Island-hopping RPG", "RPG", start, icon,
        "D-PAD=WALK;B (MAP)=PARTY;DOCK=SAIL;TOWN=INN/SHOP/TALK;CRYSTALS=3 DUNGEONS;NIGHT=UNDEAD +25% XP;BATTLE=UP/DN + A;B FIGHT=BACK;POISON=HP DRAIN;ANTIDOTE=CURES ALL;WEAK=YELLOW DAMAGE")
}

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
        "D-PAD=STEER (EARLY);PELLETS=EAT THEM ALL;BIG CORE=SCARES BUGS;BLUE BUG=200-1600;GEM=BONUS POINTS;TUNNEL=WRAPS AROUND;BRUTE=HUNTS YOU;SNEAK=CUTS YOU OFF;FLANK=PINCERS;SHY=KEEPS AWAY;10K PTS=EXTRA LIFE")
}

// ============================================================
OS.volume("VOLUME 3: RPG")
OS.boot()
