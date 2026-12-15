// ============================================================
//  CYTRON-RETRO  (BIT-OS 6)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 1: ACTION
//   HELLBIT      Doom-style FPS
//   DEAD NIGHT   zombie survival horror
//   NITRO RUN    pseudo-3D racer
//   BLOCK DROP   falling blocks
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
//  GAME 1: HELLBIT - Doom-style FPS, 4 levels
//   Up/Down walk, Left/Right turn, A fire, tap B reload,
//   hold B = weapon wheel (the game freezes while it is open)
//   Kill every demon on a level to move on to the next one.
//   MENU: minimap on/off, save, move list.
// ============================================================
namespace Hellbit {
// ---------- tuning ----------
const MOVE_SPEED = 3.2       // tiles / s forward
const BACK_SPEED = 2.4       // tiles / s backward
const ACCEL = 14
const FRICTION = 12
const TURN_MIN = 1.4         // rad / s when you first press left/right
const TURN_MAX = 3.8         // rad / s after holding TURN_RAMP seconds
const TURN_RAMP = 0.3
const P_R = 0.22             // player radius
const SWITCH_TIME = 0.3
const HOLD_WHEEL = 0.3       // hold B this long for the weapon wheel
const NLEVELS = 4

// weapons: 0 pistol, 1 shotgun, 2 chaingun, 3 plasma rifle
const W_NAME = ["PISTOL", "SHOTGUN", "CHAINGUN", "PLASMA"]
const W_MAG = [15, 8, 40, 30]
const W_CD = [0.16, 0.55, 0.085, 0.12]
const W_RELOAD = [0.7, 1.0, 1.1, 0.9]
const W_AMMO = [0, 1, 0, 2]          // ammo type: 0 bullets, 1 shells, 2 cells
const AMMO_MAX = [200, 50, 150]
const AMMO_CH = "BSC"

// ---------- palette: gritty browns, greys, blood red, toxic green ----------
const PAL_NORMAL = hex`000000ffffffd01010ff8c1affe0404a2c167a4a26b484543c2a266e4e46a8887a2e5a1e60c83c2418107a0a0a000000`
// 1 white 2 red 3 orange 4 yellow 5 dk brown 6 brown 7 tan 8 dk grey 9 grey 10 lt grey
// 11 dk green 12 green 13 near-black brown 14 dark red 15 black

function tintPal(r: number, g: number, b: number, amt: number): Buffer {
    const out = Buffer.create(48)
    for (let i = 0; i < 48; i++) {
        const base = PAL_NORMAL.getUint8(i)
        const k = i % 3
        const tgt = k == 0 ? r : (k == 1 ? g : b)
        out.setUint8(i, Math.floor(base + (tgt - base) * amt))
    }
    return out
}
let PAL_HURT1: Buffer = null
let PAL_HURT2: Buffer = null
let PAL_BONUS: Buffer = null

// colour -> one step darker (lighting falloff)
const DARK = hex`000a0e02030d05060f08090d0b0f050f`
const SHADE: Buffer[] = []
function buildShade() {
    let cur = control.createBuffer(16)
    for (let i = 0; i < 16; i++) cur[i] = i
    for (let l = 0; l < 4; l++) {
        SHADE.push(cur)
        const nxt = control.createBuffer(16)
        for (let i = 0; i < 16; i++) nxt[i] = DARK[cur[i]]
        cur = nxt
    }
}

// ---------- screen layout ----------
const SCR_W = 160
const SCR_H = 120
const HUD_H = 20
const VIEW_H = SCR_H - HUD_H
const HORIZON = VIEW_H >> 1
const COL_W = 2              // 80 rays
const COLS = SCR_W / COL_W
const PLANE = 0.66

// ---------- fixed point (integers scaled by 1024) ----------
const FP = 10
const ONE = 1 << FP
const CAMX: number[] = []
function buildCamX() {
    for (let c = 0; c < COLS; c++) CAMX.push(Math.floor((2 * c / COLS - 1) * ONE))
}

// ---------- maps (24 x 24, run-length packed: edit tools/maps/hellbit.txt, then tools/pack_maps.py) ----------
// S stone  # brick  T tech  R hell rock  D door  X switch panel  P player
// g grunt  f fiend  b brute  K baron (boss)
// h medkit  a clip  s shells  c cells  r armor  G shotgun  C chaingun  Z plasma rifle
const MAPS = [
    hex`19520146042e0161012e01460152062e0167032e0168012e01730252012e0150062e01520d2e0252082e0144042e0554042e0252032e0167042e0152042e025401580254042e0252082e0152052e0166072e0552014405520d2e015201230146052e0123032e052301440523012e01520123022e0147032e0123032e01230146072e01460123012e01520123062e0144032e0123022e0167032e0166022e0123012e01520123022e0168032e0123032e0123092e0123012e0152042301440323032e0323032e0523012e01520123062e01230f2e01520123012e0167022e0161012e0123032e0354032e0354032e01520123062e0144032e0154052e0172012e0154012e0167012e01520123012e0166042e0123032e0154022e0166042e0154032e01520123062e0123032e0354032e0354032e01520523012e03230e2e015201230146012e0173042e01460123042e0167042e0161032e01520123072e016601230d2e01520123022e0167052e0144032e0166062e0168022e01520123052e0168022e01230b2e0173012e01520123022e0161052e0123042e0172022e0167052e01521823`,
    hex`1954062e0154072e0167072e0254012e0150042e01440f2e0254062e0154032e035401440354022e0166022e045401440454032e0154052e0154052e0254062e0154032e0154022e0173022e0154052e0254022e0167032e0154032e0154022e0143022e0154022e0167022e0254062e0144032e0754052e0254022e0161032e01540f2e0954032e045301440453032e02540a2e0153062e0153042e0254022e0166072e0153022e0167032e0153022e0168012e02540a2e0153062e0153042e0254052e0354022e0853042e0254012e0167032e0154016301540e2e0254052e015401440154042e0167052e0162032e02540e2e025401440254032e045401440754042e0154032e0154032e0254092e0154042e0154012e0163012e0154032e0254022e0162032e0167022e0144042e0154032e0154012e0167012e0254092e0154042e0554032e0254022e0168032e0173022e01540b2e01610254052e0172032e0154042e0166072e1954`,
    hex`19530a2e01530b2e0253012e0150082e0144052e0167052e02530a2e01530b2e0253032e0423032e0153022e0723022e0253032e0123012e01680123032e0153022e0123022e0166022e0123022e0253032e0123022e0144032e0153022e0123052e0123022e0253032e0423032e0153022e032301440323022e0253012e0167082e01530b2e065301440b5301440753092e01620c2e0253022e0423072e0423022e0167022e0253022e0123012e01730123022e0166042e0123012e01630123052e0253022e0123022e0144072e0144022e0123052e0253022e0423032e0162032e0423052e0253082e04520a2e0253022e0167052e015202730152052e0166042e055301440453025201440152075301440453072e0123052e0123082e0253012e0166052e0144022e015a022e0144042e0167032e0253072e0123052e0123082e0253022e0168042e0723042e0162032e0253022e0161062e0167092e0168022e1953`,
    hex`1952062e0152092e0152022e0163022e0252012e0150042e0152032e0166052e0152022e0166022e0252062e0144092e0144052e0252022e0168032e0152032e0552012e0152052e045201440452032e0152012e0173012e0152012e0352014404520a2e0152032e0152072e0252032e0166062e025201440252032e0162032e0252152e01670252022e0167042e0162082e0166052e0c5202440c52162e0252022e02520e2e0252022e0252022e0252062e0166072e0252022e0252162e0252022e0168072e014b082e0163022e0252162e0252022e02520e2e0252022e0252022e0252022e0162082e0162022e0252022e0252162e0252012e0173022e01610e2e0168022e0252032e01720a2e0163042e0161022e0252162e1952`
]
// count, character pairs back into the map string
function unpack(b: Buffer): string {
    let s = ""
    for (let i = 0; i < b.length; i += 2) for (let k = 0; k < b[i]; k++) s += String.fromCharCode(b[i + 1])
    return s
}
const LNAME = ["HELL'S GATE", "TECH BASE", "STONE KEEP", "INFERNO"]
// ceiling / floor colour bands per level (top to bottom)
const CEIL = hex`0f0d0e020f080e020f0d0e030d0e0203`
const FLOOR = hex`0f0d0e050f0d08050f0d05050f0d0e05`
const MW = 24
let SKY: Image = null
let FLR: Image = null
const BAY = hex`00020301`
// dithered 4-colour gradient; v = 0..15 in quarter steps
function band(L: number, v: number, x: number, y: number): number {
    let b = v >> 2
    if ((v & 3) > BAY[(x & 1) + (y & 1) * 2] && b < 3) b++
    return L + (b < 0 ? 0 : b > 3 ? 3 : b)
}
// a burning sky with jagged peaks (tiles every 128 px, turns with the view) and a dim floor
function buildSky() {
    const L = level * 4
    SKY = image.create(128, HORIZON)
    FLR = image.create(16, VIEW_H - HORIZON)
    for (let x = 0; x < 128; x++) {
        const a = x * 0.0491
        const m = HORIZON - 8 - Math.floor(4 * Math.sin(a * 2) + 3 * Math.sin(a * 5 + 1) + 2 * Math.sin(a * 13))
        for (let y = 0; y < HORIZON; y++) {
            SKY.setPixel(x, y, y > m ? (y > m + 1 ? 15 : 13) :
                CEIL[band(L, Math.floor((y + 3 * Math.sin(a * 3 + y * 0.3)) * 16 / HORIZON), x, y)])
            if (x < 16 && y < VIEW_H - HORIZON) FLR.setPixel(x, y, FLOOR[band(L, Math.floor(y * 16 / (VIEW_H - HORIZON)), x, y)])
        }
    }
}
const MH = 24

const T_BRICK = 1
const T_STONE = 2
const T_TECH = 3
const T_DOOR = 4
const T_EXIT = 5
const T_HELL = 6

// ---------- wall textures (16 x 16): brick, stone, tech, door, exit, hell rock ----------
const TEX_ART: Image[] = [
img`
5 7 7 7 7 7 7 7 5 7 7 7 7 7 7 7
5 7 6 6 6 6 6 7 5 7 6 6 6 6 6 6
5 7 6 6 6 6 6 5 5 7 6 6 6 6 6 5
d d d d d d d d d d d d d d d d
7 7 7 2 5 7 e 7 7 7 7 7 5 7 7 7
6 6 7 2 5 e 6 6 6 6 7 6 5 e 6 6
6 6 e e 5 7 6 e 6 6 6 5 5 7 6 6
d d d d d d d d d d d d d d d d
5 7 7 e 7 7 7 7 5 7 2 7 7 7 7 7
5 7 6 7 6 6 e 6 5 e 2 e e 6 6 e
5 7 6 6 6 6 6 5 5 7 2 6 6 6 6 5
d d d d d d d d d d d d d d d d
7 7 7 7 5 e 7 7 7 7 e 7 5 7 7 7
6 6 6 6 5 7 6 6 6 6 e 6 5 7 6 6
6 7 6 5 5 7 7 6 6 6 6 5 5 7 6 6
d d d d d 3 2 3 d d d d d d d d
`,
img`
8 a a a a a 8 a a a a 2 8 a a a
8 9 b 9 9 9 8 a 8 8 9 2 e 9 9 9
8 9 9 b 9 9 8 9 8 a 9 2 8 9 9 9
8 8 9 9 9 a 8 9 8 9 9 2 8 9 9 9
8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8
a b a 8 a 8 a a a 8 a 2 a 8 a 8
9 9 8 8 9 9 9 8 9 8 9 2 8 9 9 8
8 8 9 8 9 9 9 9 9 8 9 e 9 9 9 8
9 9 9 8 a 9 9 9 9 8 a e 9 9 9 8
8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8
8 a a a a a 8 a a a a a 8 a a a
8 9 9 e 9 9 8 8 9 9 8 9 8 8 9 9
8 9 9 2 e 8 8 9 9 9 9 a 8 9 9 9
8 9 9 2 9 9 8 9 9 9 9 9 8 9 9 9
8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8
a a a 8 8 a a a a 8 a a 8 a a 8
`,
img`
a a a a a a a a a a a a a a a f
a 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
a 9 8 a a a a a a a a a f 8 8 f
a 9 8 a 9 9 9 9 9 9 9 9 f 8 8 f
a 9 8 a 9 8 8 8 8 8 8 9 f 8 8 f
a 9 8 a 9 9 9 9 9 9 9 9 f 8 8 f
a 9 8 a 9 8 8 8 8 8 8 9 f 8 8 f
a 9 8 a 9 9 9 9 9 9 9 9 f 8 8 f
a 9 8 a 9 8 8 8 8 8 8 9 f 8 8 f
a 9 8 a 9 9 9 9 9 9 9 9 f 8 8 f
a 9 8 f e f f f f f f f f 8 8 f
a 9 8 8 2 2 8 8 8 8 8 8 8 8 8 f
a 9 8 8 e 2 2 8 8 8 8 8 8 8 8 f
a 9 8 8 c e 2 c 8 8 c 8 8 2 8 f
a 8 8 8 8 8 e 8 8 8 8 8 8 8 8 f
f f f f f f f f f f f f f f f f
`,
img`
5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
f 4 4 f f 4 4 f f 4 4 f f 4 4 f
4 4 f f 4 4 f f 4 4 f f 4 4 f f
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 a 9 9 8 a 9 9 8 a 9 9 8 a 9 5
5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5
`,
img`
a a a a a a a a a a a a a a a f
a 8 2 2 2 2 2 2 2 2 2 2 2 2 8 f
a 8 e e e e e e e e e e e e 8 f
a 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
a 8 8 8 a a a a a a a a 8 8 8 f
a 8 8 8 a a a c c a a a 8 8 8 f
a 8 8 8 a a 9 c c 9 a a 8 8 8 f
a 8 8 8 a a 9 c c 9 a a 8 8 8 f
a 8 8 8 a a 9 c c 9 a a 8 8 8 f
a 8 8 8 a a 9 c c 9 a a 8 8 8 f
a 8 8 8 a a 9 9 9 9 a a 8 8 8 f
a 8 8 8 a a 9 9 9 9 a a 8 8 8 f
a 8 8 8 a a a a a a a a 8 8 8 f
a 8 8 8 a a a a a a a a 8 8 8 f
a 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
f f f f f f f f f f f f f f f f
`,
img`
5 6 6 5 5 d 3 5 6 6 6 5 5 5 d 2
6 5 5 5 d 2 3 d 5 5 5 5 d d 2 3
5 5 5 d 2 3 d 5 6 5 5 d 2 3 3 d
5 5 d 2 3 d 5 6 5 5 d 2 3 d 5 5
d d 2 3 d 6 6 5 5 d 2 3 d 5 6 6
2 3 3 4 3 2 d 5 d 2 3 d 5 6 5 5
d d 2 3 2 3 2 d 2 3 d 5 6 5 5 d
6 5 d d d 2 3 3 3 d 5 5 5 5 d 2
6 5 5 5 5 d 2 4 2 d 5 5 5 d 2 3
5 5 5 5 d 2 3 d 2 3 d d d 2 3 d
5 5 d d 2 3 d 5 d 2 3 3 3 3 d 5
d d 2 3 3 d 6 6 5 d d 2 4 d 5 5
2 3 d d d 5 5 5 5 5 d 2 3 d 5 6
d d 6 6 5 5 5 d 5 5 d 3 d 6 5 5
6 5 5 5 5 5 d 2 d 5 d 2 d 5 5 5
5 5 5 5 5 d 2 3 d 5 d 3 2 d 5 5
`
]

function shadeImage(src: Image, map: Buffer): Image {
    const out = src.clone()
    out.mapRect(0, 0, src.width, src.height, map)
    return out
}

// TEX[tile][light level 0..3]
const TEX: Image[][] = [[]]
function buildTex() {
    for (let k = 1; k <= 6; k++) {
        const base = TEX_ART[k - 1]
        const lv: Image[] = []
        for (let l = 0; l < 4; l++) lv.push(shadeImage(base, SHADE[l]))
        TEX.push(lv)
    }
}

// ---------- sprites (rows are bottom-aligned in a 16x16 frame) ----------

// A monster frame plus its hitbox: one bit per texture column that holds
// a solid part of the body (at least 2 opaque pixels).
class Frame {
    img: Image
    mask: number
    constructor(img: Image) {
        this.img = img
        let m = 0
        for (let x = 0; x < img.width; x++) {
            let n = 0
            for (let y = 0; y < img.height; y++) if (img.getPixel(x, y) != 0) n++
            if (n >= 2) m |= 1 << x
        }
        this.mask = m
    }
}

// FR[kind] = [walk1, walk2, attack, dying, dead]
const FR: Frame[][] = []
let SPR_ITEM: Image[] = []
let SPR_FIREBALL: Image = null
let SPR_PLASMA: Image = null
let SPR_PUFF: Image = null
let SPR_BLOOD: Image = null

// ---- monster art, 24 x 24 (generated by art/hellbit_art.py): [kind][walk1, walk2, attack, dying, dead] ----
const MON_ART: Image[][] = [
    [
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f c c c c c c c c f . . . . . . .
        . . . . . . . f 7 7 7 7 7 7 7 7 f . . . . . . .
        . . . . . . . f 7 2 4 7 7 2 4 7 f . . . . . . .
        . . . . . . . . f 7 7 7 7 7 7 f . . . . . . . .
        . . . . . . . f f 7 e e e e 7 f f . . . . . . .
        . . . . . f f b b b d 7 7 b b b b f f . . . . .
        . . . . f b b d c c c c c c c c b b d f . . . .
        . . . . f b b d c e c c c c c c b b d f f f f .
        . . . . f b b b c c c c c c c 9 9 9 9 9 9 9 9 f
        . . . . f b b b b b d c c b d 8 8 8 8 8 8 8 8 f
        . . . . f b b b b b d c c b b e b d 6 6 f f f .
        . . . . f b b d e b d c c b b b b d 6 6 f . . .
        . . . . f 7 7 5 5 5 5 5 4 5 5 5 5 7 7 f . . . .
        . . . . . f f 5 5 5 5 5 5 5 5 5 5 f f . . . . .
        . . . . . . f d d d f f f f d d d f . . . . . .
        . . . . . . f d d d f . . f d d d f . . . . . .
        . . . . . . f d d d f . . f d d d f . . . . . .
        . . . . . . f d d d f . . f d d d f . . . . . .
        . . . . . f 5 5 5 5 f . . f d d d f . . . . . .
        . . . . . f 5 5 5 5 f . . f d d d f . . . . . .
        . . . . . . f f f f . . . f 5 5 5 5 f . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f c c c c c c c c f . . . . . . .
        . . . . . . . f 7 7 7 7 7 7 7 7 f . . . . . . .
        . . . . . . . f 7 2 4 7 7 2 4 7 f . . . . . . .
        . . . . . . . . f 7 7 7 7 7 7 f . . . . . . . .
        . . . . . . . f f 7 e e e e 7 f f . . . . . . .
        . . . . . f f b b b d 7 7 b b b b f f . . . . .
        . . . . f b b d c c c c c c c c b b d f . . . .
        . . . . f b b d c e c c c c c c b b d f f f f .
        . . . . f b b b c c c c c c c 9 9 9 9 9 9 9 9 f
        . . . . f b b b b b d c c b d 8 8 8 8 8 8 8 8 f
        . . . . f b b b b b d c c b b e b d 6 6 f f f .
        . . . . f b b d e b d c c b b b b d 6 6 f . . .
        . . . . f 7 7 5 5 5 5 5 4 5 5 5 5 7 7 f . . . .
        . . . . . f f 5 5 5 5 5 5 5 5 5 5 d f . . . . .
        . . . . . . . f d d d f f f f d d d f . . . . .
        . . . . . . . f d d d f . . f d d d f . . . . .
        . . . . . . . f d d d f . . f d d d f . . . . .
        . . . . . . . f d d d f . . f d d d f . . . . .
        . . . . . . . f d d d f . . f 5 5 5 5 f . . . .
        . . . . . . . f d d d f . . f 5 5 5 5 f . . . .
        . . . . . . f 5 5 5 5 f . . . f f f f . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f b b b b b b b d f . . . . . . .
        . . . . . . . f c c c c c c c c f . . . . . . .
        . . . . . . . f 7 7 7 7 7 7 7 7 f . . . . . . .
        . . . . . . . f 7 2 4 7 7 2 4 7 f . . . . . . .
        . . . . . . . . f 7 7 7 7 7 7 f . . . . . . . .
        . . . . . . . f f 7 e e e e 7 f f . . . . . . .
        . . . . . f f b b b d 7 7 b b b b f f . . f f f
        . . . . f b b d c c c c c c c c b b d f f 3 4 4
        . . . . f b b d c 9 9 9 9 9 9 9 9 9 9 9 9 4 4 1
        . . . . f d d b c 8 8 8 8 8 8 8 8 8 8 8 8 4 4 4
        . . . . . f f b b b d 6 6 b b b d f f f f 3 f f
        . . . . . . f b b b d 6 6 b b e d f . . . f . .
        . . . . . . f d e b d c c b b b d f . . . . . .
        . . . . . . f 5 5 5 5 5 4 5 5 5 5 f . . . . . .
        . . . . . . f 5 5 5 5 5 5 5 5 5 5 f . . . . . .
        . . . . . . . f d d d f f f d d d f . . . . . .
        . . . . . . . f d d d f . f d d d f . . . . . .
        . . . . . . . f d d d f . f d d d f . . . . . .
        . . . . . . . f d d d f . f d d d f . . . . . .
        . . . . . . . f d d d f . f d d d f . . . . . .
        . . . . . . f 5 5 5 5 f . f 5 5 5 5 f . . . . .
        . . . . . . f 5 5 5 5 f . f 5 5 5 5 f . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f . . . . . . . . . .
        . . . . . . . . . . . . f 2 f . . . . . . . . .
        . . . . . . . . . f f f f f . f . . . . . . . .
        . . . . . . f . f 7 7 7 7 f f 2 f . . . . . . .
        . . . . . f 2 f 7 7 7 7 7 7 f f . . . . . . . .
        . . . . . . f f 7 7 7 7 7 7 f . . . . . . . . .
        . . . . . . . f 7 7 2 7 2 7 f . . . f . . . . .
        . . . . f . . f 7 7 7 7 7 7 b f f f 2 f . . . .
        . . . f 2 f f b b 7 7 7 7 b b b b f f . . . . .
        . . . . f f b b b b b b b b b b b b f . . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . . f b d d d d d d d d b f . . . . . .
        . . . f f f e e e e e e e e e e e e f f f . . .
        . . f e e e e e e e e e e e e e e e e e e f . .
        . . . f f f e e e e e e e e e e e e f f f . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . f f . . . . . . . . . . . . . . . . . .
        . . . f 7 7 f f f f f f f f f f f f f f f f . .
        . . f 7 7 7 7 b b b b b b b d d d d d d d d f .
        . f 7 7 2 7 7 7 b b b b b b d d d d d d d d f .
        . f b 7 e e e e e 2 e e e e e e 9 9 9 9 9 9 f .
        f e e e e e e e e e e e e e e e e e e e e e e f
        . f f f e e e e e e e e e e e e e e e e f f f .
    `
    ],
    [
    img`
        . . . . . f 7 f . . . f f . . . f 7 f . . . . .
        . . . . . f 7 7 f f f 6 6 f f f 7 7 f . . . . .
        . . . . . . f 7 7 6 6 6 6 6 6 7 7 f . . . . . .
        . . . . . . . f 6 6 6 6 6 6 6 5 f . . . . . . .
        . . . . . . . f 5 3 4 6 5 3 4 5 f . . . . . . .
        . . . . . . . f 6 3 3 6 6 3 3 5 f f f . . . . .
        . . . . . . f 7 6 6 6 6 6 6 6 5 7 7 7 f . . . .
        . . . . . . f 7 7 5 f f f f 6 7 7 7 7 f . . . .
        . . . . . . f 6 6 6 1 6 6 1 6 6 6 f f . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . . f 6 6 6 5 5 5 5 5 5 5 6 6 6 5 f . . . .
        . . . . f 6 6 6 6 5 5 5 5 5 5 6 6 6 6 f . . . .
        . . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 5 f . . .
        . . . f 6 6 5 6 6 5 5 5 5 5 5 6 6 5 6 6 f . . .
        . . f 6 6 5 f 6 6 6 6 6 6 6 6 6 5 f 6 6 5 f . .
        . . f 6 6 5 f 6 6 6 6 6 6 6 6 6 5 f 5 6 5 f . .
        . . f 6 5 f f 6 6 6 5 5 5 5 6 6 5 f f 6 5 f . .
        . . f 7 f 7 f 6 6 5 f f f f 6 6 5 f f 7 f 7 f .
        . . . f . f f 6 6 5 f . . f 6 6 5 f . f . f . .
        . . . . . . f 6 6 5 f . . f 6 6 5 f . . . . . .
        . . . . . f 5 5 5 5 f . . f 6 6 5 f . . . . . .
        . . . . . f 5 5 5 5 f . . f 6 6 5 f . . . . . .
        . . . . . . f f 7 7 f . . f 5 7 7 5 f . . . . .
        . . . . . . . . f f . . . f 5 5 5 5 f . . . . .
    `,
    img`
        . . . . . f 7 f . . . f f . . . f 7 f . . . . .
        . . . . . f 7 7 f f f 6 6 f f f 7 7 f . . . . .
        . . . . . . f 7 7 6 6 6 6 6 6 7 7 f . . . . . .
        . . . . . . . f 6 6 6 6 6 6 6 5 f . . . . . . .
        . . . . . . . f 5 3 4 6 5 3 4 5 f . . . . . . .
        . . . . . . . f 6 3 3 6 6 3 3 5 f f f . . . . .
        . . . . . . f 7 6 6 6 6 6 6 6 5 7 7 7 f . . . .
        . . . . . . f 7 7 5 f f f f 6 7 7 7 7 f . . . .
        . . . . . . f 6 6 6 1 6 6 1 6 6 6 f f . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . . f 6 6 6 5 5 5 5 5 5 5 6 6 6 5 f . . . .
        . . . . f 6 6 6 6 5 5 5 5 5 5 6 6 6 6 f . . . .
        . . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 5 f . . .
        . . . f 6 6 5 6 6 5 5 5 5 5 5 6 6 5 6 6 f . . .
        . . f 6 6 5 f 6 6 6 6 6 6 6 6 6 6 f 6 6 5 f . .
        . . f 6 6 5 f 5 6 6 6 6 6 6 6 6 6 6 5 6 5 f . .
        . . f 6 5 f . f 6 6 6 5 5 5 5 6 6 5 f 6 5 f . .
        . . f 7 f 7 f f 6 6 5 f f f f 6 6 5 f 7 f 7 f .
        . . . f . f . f 6 6 5 f . . f 6 6 5 f f . f . .
        . . . . . . . f 6 6 5 f . . f 6 6 5 f . . . . .
        . . . . . . . f 6 6 5 f . . f 5 5 5 5 f . . . .
        . . . . . . . f 6 6 5 f . . f 5 5 5 5 f . . . .
        . . . . . . f 5 7 7 5 f . . f 7 7 f f . . . . .
        . . . . . . f 5 5 5 5 f . . . f f . . . . . . .
    `,
    img`
        . . f f . f 7 f . . . f f . . . f 7 f f 3 3 f .
        . f 3 3 f f 7 7 f f f 6 6 f f f 7 7 f 3 4 4 3 f
        f 3 3 3 3 f f 7 7 6 6 6 6 6 6 7 7 f 3 4 4 1 4 3
        f 3 3 4 3 f . f 6 6 6 6 6 6 6 5 f f 3 4 4 4 4 3
        . f 3 3 6 f . f 5 3 4 6 5 3 4 5 f . f 3 4 4 3 f
        . . f 6 6 5 f f 6 3 3 6 6 3 3 5 f f 6 6 3 3 f .
        . . f 5 6 6 f 7 6 6 6 6 6 6 6 5 7 7 6 6 5 f . .
        . . . f 6 6 6 7 7 5 f f f f 6 7 7 6 6 5 f . . .
        . . . f 5 6 6 6 6 6 1 6 6 1 6 6 6 6 6 5 f . . .
        . . . . f 5 6 6 6 6 6 6 6 6 6 6 6 6 5 f . . . .
        . . . . . f 6 6 5 5 5 5 5 5 5 6 6 5 f . . . . .
        . . . . . f 6 6 6 5 5 5 5 5 5 6 6 5 f . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 5 f . . . . .
        . . . . . f 5 6 6 5 5 5 5 5 5 6 6 5 f . . . . .
        . . . . . . f 6 6 6 6 6 6 6 6 6 5 f . . . . . .
        . . . . . . f 5 6 6 6 6 6 6 6 6 5 f . . . . . .
        . . . . . . . f 6 6 6 5 5 5 6 6 5 f . . . . . .
        . . . . . . . f 6 6 5 f f f 6 6 5 f . . . . . .
        . . . . . . . f 6 6 5 f . f 6 6 5 f . . . . . .
        . . . . . . . f 6 6 5 f . f 6 6 5 f . . . . . .
        . . . . . . . f 6 6 5 f . f 6 6 5 f . . . . . .
        . . . . . . f 5 5 5 5 f . f 5 5 5 5 f . . . . .
        . . . . . . f 5 7 7 5 f . f 5 7 7 5 f . . . . .
        . . . . . . . f f f f . . . f f f f . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . f . . . . . f . . . . f . . . . . .
        . . . . . f 7 f . . . f 2 f . . f 7 f . . . . .
        . . . . . . f 7 f f f f f f f f 7 f . . . . . .
        . . . . . . f 7 7 6 6 6 6 6 6 7 7 f . . . . . .
        . . . . . . . f 7 6 6 6 6 6 6 7 f . . . . . . .
        . . . . . . . f 6 6 6 6 6 6 6 6 f . . f . . . .
        . . . . . f . f 6 6 6 6 6 6 6 6 f . f 2 f . . .
        . . . . f 2 f f 6 6 6 6 6 6 6 6 f . . f . . . .
        . . . . . f f 6 6 6 6 6 6 6 6 6 6 f . . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . f f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f f . . .
        . . f 2 f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f 2 f . .
        . . . f f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f f . . .
        . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 f . . . . .
        . . . . . . f 6 6 6 6 6 6 6 6 6 6 f . . . . . .
        . . . f f f e e e e e e e e e e e e f f f . . .
        . . f e e e e e e e e e e e e e e e e e e f . .
        . . . f f f e e e e e e e e e e e e f f f . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . f . . . . . . . . . . . . . . . . . . . . . .
        f 7 f . . . . . . . . . . . . . . . . . . . . .
        . f 7 f f f . . . . . . . . . . . . . . . . . .
        . f 6 6 6 6 f f f f f f f f f f f f f f . . . .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f f . .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 7 6 6 6 f .
        . f 6 6 e e 2 e e e e e e e 2 e e e e e 6 6 f .
        f e e e e e e e e e e e e e e e e e e e e e e f
        . f f f e e e e e e e e e e e e e e e e f f f .
    `
    ],
    [
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . f e e e 2 2 2 e e e e f . . . . . .
        . . . . . . f 2 1 4 2 2 2 2 4 4 2 f . . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 e f . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . . . .
        . . . f 2 2 e 1 f 1 f 1 f 1 f 1 f 2 2 e f . . .
        . f f f 2 2 e f f f f f f f f f f 2 2 2 f f f .
        f 2 2 2 2 2 2 f 1 f 1 f 1 f 1 f 1 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 e e e e e e e e e e e e e 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 2 2 2 e f
        e e e e 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e e 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e f e 2 2 2 2 2 e e 2 2 2 2 2 e f e e e e
        f f f f . f 2 2 2 2 e e e e 2 2 2 e f . f f f f
        . . . . . f 2 2 2 e f f f f 2 2 2 e f . . . . .
        . . . . . f 2 2 2 e f . . f 2 2 2 e f . . . . .
        . . . . f e e e e e f . . f 2 2 2 e f . . . . .
        . . . . f e e e e e f . . f 2 2 2 e f . . . . .
        . . . . . f f f f f . . . f e e e e e f . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . f e e e 2 2 2 e e e e f . . . . . .
        . . . . . . f 2 1 4 2 2 2 2 4 4 2 f . . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 e f . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . . . .
        . . . f 2 2 e 1 f 1 f 1 f 1 f 1 f 2 2 e f . . .
        . f f f 2 2 e f f f f f f f f f f 2 2 2 f f f .
        f 2 2 2 2 2 2 f 1 f 1 f 1 f 1 f 1 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 e e e e e e e e e e e e e 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 2 2 2 e f
        e e e e 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e e 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e f e e 2 2 2 2 e e 2 2 2 2 2 e f e e e e
        f f f f . f f 2 2 2 2 e e e e 2 2 2 e f f f f f
        . . . . . . f 2 2 2 e f f f f 2 2 2 e f . . . .
        . . . . . . f 2 2 2 e f . . f 2 2 2 e f . . . .
        . . . . . . f 2 2 2 e f . . f e e e e e f . . .
        . . . . . . f 2 2 2 e f . . f e e e e e f . . .
        . . . . . f e e e e e f . . . f f f f f . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . f e e e 2 2 2 e e e e f . . . . . .
        . . . . . . f 2 1 4 2 2 2 2 4 4 2 f . . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 e f . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . f e 1 f 1 f 1 f 1 f 1 f 1 f 2 f . . . .
        . . . f 2 e 1 f f f f f f f f f f 1 2 e f . . .
        . f f f 2 e f f f f f f f f f f f f 2 2 f f f .
        f 2 2 2 2 e f f f f f f f f f f f f 2 2 2 2 e f
        f 2 2 2 2 e f f e e e e e e e e f f 2 2 2 2 e f
        f 2 2 2 2 e e e e e e e e e e e e e 2 2 2 2 e f
        f 2 2 2 2 2 e 1 e 1 e 1 e 1 e 1 e 1 e 2 2 2 e f
        f 2 2 2 2 2 2 2 e e e e e e e e 2 2 2 2 2 2 e f
        f 2 2 2 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 2 2 2 e f
        e e e e 2 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e e 2 2 2 2 2 2 e e 2 2 2 2 2 2 e e e e e
        e e e e f e e 2 2 2 2 e e 2 2 2 2 2 e f e e e e
        f f f f . f f 2 2 2 2 e e e 2 2 2 e f . f f f f
        . . . . . . f 2 2 2 e f f f 2 2 2 e f . . . . .
        . . . . . . f 2 2 2 e f . f 2 2 2 e f . . . . .
        . . . . . . f 2 2 2 e f . f 2 2 2 e f . . . . .
        . . . . . f e e e e e f . f e e e e e f . . . .
        . . . . . f e e e e e f . f e e e e e f . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . f . . . . . . . . . . .
        . . . . . . . . . . . f e f . . . . . . . . . .
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 2 2 2 2 2 2 f f . . . . . . .
        . . . . . . f 2 2 2 2 2 2 2 2 2 2 f . . f . . .
        . . . f . f 2 2 2 2 2 2 2 2 2 2 2 2 f f e f . .
        . . f e f f 2 2 2 2 2 2 2 2 2 2 2 2 f . f . . .
        . . . f . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . . . f 2 2 f 1 1 1 1 1 1 1 1 f 2 2 f . . . .
        . . f f 2 2 2 f f f f f f f f f f 2 2 2 f . . .
        . f e 2 2 2 2 f f f f f f f f f f 2 2 2 2 f . .
        . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 e f .
        . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . .
        . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . .
        . . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . . .
        . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f . . . .
        . . . . . f 2 2 2 2 2 2 2 2 2 2 2 2 f . . . . .
        . . f f f e e e e e e e e e e e e e e f f f . .
        . f e e e e e e e e e e e e e e e e e e e e f .
        . . f f f e e e e e e e e e e e e e e f f f . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . f f 2 2 1 2 2 2 2 2 2 2 2 2 2 2 2 2 f f . .
        . f 2 2 1 1 1 1 1 2 e 2 2 2 e 2 2 2 e 2 2 2 f .
        f 2 2 2 1 1 1 1 1 2 2 2 2 2 2 2 2 2 2 2 2 2 2 f
        f e e e e e e e e e e e e e e e e e e e e e e f
        f e e e e e e e e e e e e e e e e e e e e e e f
        . f f f f f f f f f f f f f f f f f f f f f f .
    `
    ]
]

function recolor(src: Frame[], map: Buffer): Frame[] {
    const out: Frame[] = []
    for (const f of src) out.push(new Frame(shadeImage(f.img, map)))
    return out
}

function buildSprites() {
    for (let k = 0; k < 3; k++) {
        const fr: Frame[] = []
        for (const im of MON_ART[k]) fr.push(new Frame(im))
        FR.push(fr)
    }
    // Baron (boss): the fiend body in hell-red with burning eyes
    const bm = control.createBuffer(16)
    for (let i = 0; i < 16; i++) bm[i] = i
    bm[6] = 14; bm[5] = 13; bm[7] = 2; bm[3] = 4; bm[14] = 3
    FR.push(recolor(FR[1], bm))

    // pickups: med, clip, shells, shotgun, armor, cells, chaingun, plasma rifle
    SPR_ITEM = [img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . 1 1 1 1 1 1 1 1 1 1 . . .
. . 1 1 1 1 1 2 2 1 1 1 1 1 . .
. . 1 1 1 2 2 2 2 2 2 1 1 1 . .
. . 1 1 1 1 1 2 2 1 1 1 1 1 . .
. . 1 1 1 1 1 2 2 1 1 1 1 1 . .
. . a a a a a a a a a a a a . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . 4 . 4 . 4 . . . . . .
. . . . . 3 . 3 . 3 . . . . . .
. . . . 8 8 8 8 8 8 8 8 . . . .
. . . . 8 6 6 6 6 6 6 8 . . . .
. . . . 8 6 6 6 6 6 6 8 . . . .
. . . . 8 8 8 8 8 8 8 8 . . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . 2 2 2 2 2 2 2 2 2 2 . . .
. . . 2 e 4 e 4 e 4 e 4 2 . . .
. . . 2 2 2 2 2 2 2 2 2 2 . . .
. . . 2 e e e e e e e e 2 . . .
. . . 2 2 2 2 2 2 2 2 2 2 . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. a 8 8 8 8 8 8 8 8 8 8 5 5 . .
. 9 9 9 9 9 9 9 9 9 6 6 5 5 . .
. . . . . . . . . . 5 5 5 . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . c c . . . . c c . . . .
. . . c c c c . . c c c c . . .
. . . c c c c c c c c c c . . .
. . . c c c 1 b b 1 c c c . . .
. . . c c c b b b b c c c . . .
. . . . c c c c c c c c . . . .
. . . . c c c c c c c c . . . .
. . . . . c c c c c c . . . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . 8 8 8 8 . . . . . .
. . . . . 8 c c c c 8 . . . . .
. . . . . 8 c 1 1 c 8 . . . . .
. . . . . 8 c c c c 8 . . . . .
. . . . . 8 b b b b 8 . . . . .
. . . . . 8 c c c c 8 . . . . .
. . . . . . 8 8 8 8 . . . . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. a 9 9 9 9 9 9 9 9 6 5 5 . . .
. 8 8 8 8 8 8 8 8 8 6 6 6 5 . .
. a 9 9 9 9 9 9 9 9 6 5 5 . . .
. . . . . . . . . . 5 5 5 . . .
`, img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . c c c 8 8 8 8 8 8 6 . . . .
. c 1 c 9 9 9 9 9 9 9 6 6 5 5 .
. . c c c 8 8 8 8 8 8 6 5 5 5 .
. . . . . . . . . . 5 5 . . . .
`]
    SPR_FIREBALL = img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . 4 4 . . . . . . .
. . . . . 3 3 4 4 3 3 . . . . .
. . . . 3 3 4 1 4 4 3 3 . . . .
. . . . 3 3 4 4 4 4 3 3 . . . .
. . . . . 3 3 4 4 3 3 . . . . .
. . . . . . . 3 3 . . . . . . .
`
    SPR_PLASMA = img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . b c c b . . . . . .
. . . . . b c 1 1 c b . . . . .
. . . . . c 1 1 1 1 c . . . . .
. . . . . b c 1 1 c b . . . . .
. . . . . . b c c b . . . . . .
`
    SPR_PUFF = img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . a . a . . . . . . .
. . . . . a 9 a 9 a . . . . . .
. . . . . . 9 a 9 . . . . . . .
. . . . . . . a . . . . . . . .
`
    SPR_BLOOD = img`
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . . . . . . . . . . . .
. . . . . 2 . . . 2 . . . . . .
. . . . 2 e 2 . 2 e 2 . . . . .
. . . . . 2 e 2 e 2 . . . . . .
. . . . e 2 2 e 2 2 e . . . . .
. . . . . 2 e 2 e . . . . . . .
. . . . . . 2 . 2 . . . . . . .
`
}

// ---------- game objects ----------
const K_GRUNT = 0
const K_FIEND = 1
const K_BRUTE = 2
const K_BARON = 3
const K_HP = [20, 60, 100, 600]
const K_SCALE = [0.8, 0.9, 0.85, 1.25]
const K_SPEED = [1.1, 1.4, 2.4, 1.0]
const K_SCORE = [100, 200, 300, 3000]
const S_IDLE = 0
const S_CHASE = 1
const S_ATTACK = 2
const S_PAIN = 3
const S_DYING = 4
const S_DEAD = 5

class Monster {
    kind: number
    x: number
    y: number
    hp: number
    state: number
    timer: number
    cd: number
    anim: number
    losT: number
    see: boolean
    constructor(kind: number, x: number, y: number) {
        this.kind = kind
        this.x = x
        this.y = y
        this.hp = K_HP[kind]
        this.state = S_IDLE
        this.timer = 0
        this.cd = 1
        this.anim = Math.random()
        this.losT = Math.random() * 0.3
        this.see = false
    }
}

const I_MED = 0
const I_CLIP = 1
const I_SHELLS = 2
const I_SHOTGUN = 3
const I_ARMOR = 4
const I_CELLS = 5
const I_CHAIN = 6
const I_PLASMA = 7

class Item {
    kind: number
    x: number
    y: number
    taken: boolean
    constructor(kind: number, x: number, y: number) {
        this.kind = kind
        this.x = x
        this.y = y
        this.taken = false
    }
}

class Shot {
    x: number
    y: number
    vx: number
    vy: number
    life: number
    constructor(x: number, y: number, vx: number, vy: number, life: number) {
        this.x = x
        this.y = y
        this.vx = vx
        this.vy = vy
        this.life = life
    }
}

// ---------- world state ----------
let grid: number[] = []
let doorAmt: number[] = []
let openingDoors: number[] = []
let monsters: Monster[] = []
let braziers: number[] = []      // x, y pairs: burning braziers (decoration)
let palBase: Buffer = null       // live palette (colour 14 glows and fades)
let items: Item[] = []
let fireballs: Shot[] = []
let bolts: Shot[] = []
let puffs: Shot[] = []
let bloods: Shot[] = []
let px = 1.5
let py = 1.5
let ang = 0
let level = 0
let totalMonsters = 0
let mmImg: Image = null
let mmOn = false

// ---------- player state ----------
let health = 100
let armor = 0
let ammo = [60, 0, 0]
let mags = [15, 0, 0, 0]
let owned = 1               // bit per weapon
let weapon = 0
let kills = 0
let score = 0
let fireCd = 0
let flashT = 0
let recoil = 0
let hurtT = 0
let bonusT = 0
let walkPhase = 0
let moveAmt = 0
let sway = 0
let fireAnim = 9
let flashSeed = 0
let pumpSnd = true
let spin = 0
let reloadT = 0
let reloadDur = 1
let switchT = 0
let switchTo = 0
let switched = false
let hitMarkT = 0
let aimOnEnemy = false
let aimT = 0
let bHeld = 0
let bLock = false
let wheelOn = false
let wheelSel = 0
let levelDone = false        // run over (death or final victory)
let clearT = -1              // >= 0 while the LEVEL CLEAR banner shows
let bannerT = 0
let faceLook = 0
let faceT = 0
let snap: number[] = []      // state at the start of this level (what SAVE stores)

// movement state
let vx = 0
let vy = 0
let turnVel = 0
let turnHeld = 0
let lastTurn = 0
let cosA = 1
let sinA = 0

let zbuf: number[] = []      // fixed-point perpendicular wall distance per column

// ---------- helpers ----------
function tileAt(x: number, y: number): number {
    const mx = Math.floor(x)
    const my = Math.floor(y)
    if (mx < 0 || my < 0 || mx >= MW || my >= MH) return T_STONE
    return grid[my * MW + mx]
}

function canStand(x: number, y: number, r: number): boolean {
    return tileAt(x - r, y - r) == 0 && tileAt(x + r, y - r) == 0 &&
        tileAt(x - r, y + r) == 0 && tileAt(x + r, y + r) == 0
}

// true if moving from (x0,y0) to (x1,y1) pushes into a living monster
// (or into the player, when a monster is moving). Moving apart is allowed.
function crowded(x0: number, y0: number, x1: number, y1: number, self: Monster): boolean {
    for (const o of monsters) {
        if (o == self || o.state >= S_DYING) continue
        const ox = o.x - x1
        const oy = o.y - y1
        const a = ox * ox + oy * oy
        if (a < 0.25) {
            const b = (o.x - x0) * (o.x - x0) + (o.y - y0) * (o.y - y0)
            if (a < b) return true
        }
    }
    if (self) {
        const a = (px - x1) * (px - x1) + (py - y1) * (py - y1)
        if (a < 0.25 && a < (px - x0) * (px - x0) + (py - y0) * (py - y0)) return true
    }
    return false
}

function playerCanMove(nx: number, ny: number): boolean {
    return canStand(nx, ny, P_R) && !crowded(px, py, nx, ny, null)
}

// ----- fixed-point DDA raycaster -----
let rSide = 0
let rTile = 0
let rMX = 0
let rMY = 0
let pxF = 0
let pyF = 0

function castRayFx(rdx: number, rdy: number): number {
    let mx = pxF >> FP
    let my = pyF >> FP
    const adx = rdx < 0 ? -rdx : rdx
    const ady = rdy < 0 ? -rdy : rdy
    const HUGE = 1 << 28
    const ddx = adx < 16 ? HUGE : Math.idiv(1 << 20, adx)
    const ddy = ady < 16 ? HUGE : Math.idiv(1 << 20, ady)
    const fx = pxF & (ONE - 1)
    const fy = pyF & (ONE - 1)
    let stepX = rdx < 0 ? -1 : 1
    let stepY = rdy < 0 ? -1 : 1
    let sdx = HUGE
    let sdy = HUGE
    if (adx >= 16) sdx = rdx < 0 ? (fx * ddx) >> FP : ((ONE - fx) * ddx) >> FP
    if (ady >= 16) sdy = rdy < 0 ? (fy * ddy) >> FP : ((ONE - fy) * ddy) >> FP
    const stepRow = stepY * MW
    let idx = my * MW + mx
    let side = 0
    rTile = T_STONE
    for (let i = 0; i < 48; i++) {
        if (sdx < sdy) { sdx += ddx; mx += stepX; idx += stepX; side = 0 }
        else { sdy += ddy; my += stepY; idx += stepRow; side = 1 }
        if (mx < 0 || my < 0 || mx >= MW || my >= MH) { rTile = T_STONE; break }
        const t = grid[idx]
        if (t) { rTile = t; break }
    }
    rSide = side
    rMX = mx
    rMY = my
    return side == 0 ? sdx - ddx : sdy - ddy
}

function castRay(rdx: number, rdy: number): number {
    pxF = Math.floor(px * ONE)
    pyF = Math.floor(py * ONE)
    return castRayFx(Math.floor(rdx * ONE), Math.floor(rdy * ONE)) / ONE
}

function lineOfSight(x0: number, y0: number, x1: number, y1: number): boolean {
    const dx = x1 - x0
    const dy = y1 - y0
    const steps = Math.ceil(Math.sqrt(dx * dx + dy * dy) * 3)
    for (let i = 1; i < steps; i++) {
        if (tileAt(x0 + dx * i / steps, y0 + dy * i / steps) != 0) return false
    }
    return true
}

function monsterFrame(m: Monster): Frame {
    const f = FR[m.kind]
    if (m.state == S_DEAD) return f[4]
    if (m.state == S_DYING) return f[3]
    if (m.state == S_ATTACK) return f[2]
    if (m.state == S_IDLE) return f[0]
    return Math.floor(m.anim * 4) % 2 == 0 ? f[0] : f[1]
}

// pixel-accurate hitscan against monsters (uses each frame's column mask)
function traceMonster(spread: number, maxPerp: number): Monster {
    const hx = (SCR_W / 2) * (1 + Math.tan(spread) / PLANE)
    let best: Monster = null
    let bestTy = maxPerp
    for (const m of monsters) {
        if (m.state >= S_DYING) continue
        const sx = m.x - px
        const sy = m.y - py
        const ty = cosA * sx + sinA * sy
        if (ty <= 0.15 || ty >= bestTy) continue
        const tx = (cosA * sy - sinA * sx) / PLANE
        const screenX = (SCR_W / 2) * (1 + tx / ty)
        const sprH = VIEW_H / ty * K_SCALE[m.kind]
        const fr = monsterFrame(m)
        const N = fr.img.width
        const texel = sprH / N
        const u = Math.floor((hx - (screenX - sprH / 2)) / texel)
        let tol = Math.ceil(2 / texel)
        if (tol < 1) tol = 1
        if (tol > 3) tol = 3
        if (u < -tol || u > N - 1 + tol) continue
        const mask = fr.mask
        for (let k = u - tol; k <= u + tol; k++) {
            if (k >= 0 && k < N && ((mask >> k) & 1) != 0) {
                best = m
                bestTy = ty
                break
            }
        }
    }
    return best
}

function hurtPlayer(dmg: number) {
    if (levelDone || clearT >= 0) return
    const saved = Math.min(armor, Math.idiv(dmg, 3))
    armor -= saved
    health -= dmg - saved
    hurtT = Math.min(0.6, 0.15 + dmg * 0.02)
    faceT = 0.6
    music.zapped.play()
    if (health <= 0) {
        health = 0
        finish(false)
    }
}

function damageMonster(m: Monster, dmg: number) {
    m.hp -= dmg
    if (m.hp <= 0) {
        m.state = S_DYING
        m.timer = m.kind == K_BARON ? 0.8 : 0.35
        kills++
        score += K_SCORE[m.kind]
        music.smallCrash.play()
        if (m.kind == K_GRUNT) items.push(new Item(I_CLIP, m.x, m.y))
        else if (m.kind == K_BRUTE) items.push(new Item(I_SHELLS, m.x, m.y))
    } else {
        if (m.state == S_IDLE) {
            m.state = S_CHASE
            m.cd = 0.6 + Math.random()
        }
        const painChance = m.kind == K_GRUNT ? 0.7 : (m.kind == K_BARON ? 0.08 : 0.35)
        if (Math.random() < painChance) {
            m.state = S_PAIN
            m.timer = 0.2
        }
    }
}

function fireHitscan(spread: number, dmgMin: number, dmgMax: number) {
    const a = ang + spread
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const wallD = castRay(dx, dy)
    const m = traceMonster(spread, wallD * Math.cos(spread))
    if (m) {
        damageMonster(m, randint(dmgMin, dmgMax))
        hitMarkT = 0.12
        if (bloods.length < 12) bloods.push(new Shot(m.x - dx * 0.3, m.y - dy * 0.3, 0, 0, 0.2))
    } else if (puffs.length < 10) {
        puffs.push(new Shot(px + dx * (wallD - 0.08), py + dy * (wallD - 0.08), 0, 0, 0.12))
    }
}

function wakeMonsters(radius: number) {
    const r2 = radius * radius
    for (const m of monsters) {
        if (m.state != S_IDLE) continue
        const dx = m.x - px
        const dy = m.y - py
        if (dx * dx + dy * dy < r2) {
            m.state = S_CHASE
            m.cd = 0.5 + Math.random()
        }
    }
}

// ---------- weapons: magazines, reload, switching, wheel ----------
function magNow(): number { return mags[weapon] }
function reserveNow(): number { return ammo[W_AMMO[weapon]] }
function busy(): boolean { return reloadT > 0 || switchT > 0 }
function hasW(w: number): boolean { return ((owned >> w) & 1) != 0 }

function startReload(): boolean {
    if (busy()) return false
    if (magNow() >= W_MAG[weapon] || reserveNow() <= 0) return false
    reloadDur = W_RELOAD[weapon]
    reloadT = reloadDur
    music.knock.play()
    return true
}

function finishReload() {
    const a = W_AMMO[weapon]
    const n = Math.min(W_MAG[weapon] - mags[weapon], ammo[a])
    mags[weapon] += n
    ammo[a] -= n
    music.thump.play()
}

function startSwitch(to: number) {
    if (switchT > 0 || to == weapon || !hasW(to)) return
    reloadT = 0
    switchTo = to
    switchT = SWITCH_TIME
    switched = false
}

function giveWeapon(w: number) {
    const first = !hasW(w)
    owned |= 1 << w
    if (first) {
        mags[w] = W_MAG[w]
        startSwitch(w)
        OS.toast("GOT THE " + W_NAME[w] + "!")
    }
}

function openWheel() {
    wheelOn = true
    wheelSel = weapon
    OS.blip(660, 30)
}

function closeWheel() {
    wheelOn = false
    bLock = true
    startSwitch(wheelSel)
}

function wheelMove(d: number) {
    if (!wheelOn) return
    for (let k = 0; k < 4; k++) {
        wheelSel = (wheelSel + d + 4) % 4
        if (hasW(wheelSel)) break
    }
    OS.blip(880, 20)
}

// ---------- levels ----------
function takeSnap() {
    snap = [level, health, armor, ammo[0], ammo[1], ammo[2], mags[0], mags[1], mags[2], mags[3], owned, score]
}

function applySnap(a: number[]) {
    level = a[0]; health = a[1]; armor = a[2]
    ammo = [a[3], a[4], a[5]]
    mags = [a[6], a[7], a[8], a[9]]
    owned = a[10]; score = a[11]
    weapon = 0
    for (let w = 3; w >= 0; w--) if (hasW(w) && (mags[w] > 0 || ammo[W_AMMO[w]] > 0)) { weapon = w; break }
}

function newRun() {
    level = 0; health = 100; armor = 0
    ammo = [60, 0, 0]
    mags = [15, 0, 0, 0]
    owned = 1; weapon = 0; score = 0
}

function loadLevel(n: number) {
    level = n
    const map = unpack(MAPS[n])
    grid = []
    doorAmt = []
    openingDoors = []
    monsters = []
    braziers = []
    items = []
    fireballs = []
    bolts = []
    puffs = []
    bloods = []
    for (let y = 0; y < MH; y++) {
        for (let x = 0; x < MW; x++) {
            const ch = map.charAt(y * MW + x)
            const cx = x + 0.5
            const cy = y + 0.5
            let t = 0
            if (ch == "#") t = T_BRICK
            else if (ch == "S") t = T_STONE
            else if (ch == "T") t = T_TECH
            else if (ch == "D") t = T_DOOR
            else if (ch == "X") t = T_EXIT
            else if (ch == "R") t = T_HELL
            else if (ch == "P") { px = cx; py = cy }
            else if (ch == "F") { braziers.push(cx); braziers.push(cy) }
            else {
                const mk = "gfbK".indexOf(ch)
                if (mk >= 0) monsters.push(new Monster(mk, cx, cy))
                const ik = "hasGrcCZ".indexOf(ch)
                if (ik >= 0) items.push(new Item(ik, cx, cy))
            }
            grid.push(t)
            doorAmt.push(0)
        }
    }
    buildSky()
    OS.palette(palBase)
    palState = 0
    totalMonsters = monsters.length
    kills = 0
    ang = 0; vx = 0; vy = 0; turnVel = 0
    reloadT = 0; switchT = 0; fireCd = 0.3
    wheelOn = false; bHeld = 0; bLock = true
    clearT = -1
    bannerT = 2.5
    hurtT = 0; bonusT = 0
    buildMinimap()
    takeSnap()
}

// ---------- minimap (pre-drawn walls, see-through floor) ----------
function mmTile(x: number, y: number) {
    const t = grid[y * MW + x]
    for (let k = 0; k < 4; k++) {
        const ix = x * 2 + (k & 1)
        const iy = y * 2 + (k >> 1)
        let c = 0
        if (t == T_DOOR) c = 4
        else if (t != 0) c = 10
        else if (((ix + iy) & 1) == 0) c = 15
        mmImg.setPixel(ix, iy, c)
    }
}

function buildMinimap() {
    mmImg = image.create(MW * 2, MH * 2)
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) mmTile(x, y)
}

function drawMinimap(t: Image) {
    t.drawTransparentImage(mmImg, 2, 2)
    t.drawRect(1, 1, MW * 2 + 2, MH * 2 + 2, 8)
    for (const m of monsters) {
        if (m.state >= S_DYING) continue
        t.fillRect(2 + Math.floor(m.x * 2), 2 + Math.floor(m.y * 2), 1, 1, 2)
    }
    const x = 2 + Math.floor(px * 2)
    const y = 2 + Math.floor(py * 2)
    t.drawLine(x, y, x + Math.floor(cosA * 4), y + Math.floor(sinA * 4), 1)
    t.fillRect(x - 1, y - 1, 2, 2, 4)
}

// ---------- end of the run ----------
let endWin = false
let endBest = 0
let endNew = false
let endT = 0
function finish(win: boolean) {
    if (levelDone) return
    levelDone = true
    endWin = win
    if (win) score += health * 10 + armor * 5
    endNew = OS.submitScore(0, score)
    endBest = OS.hiScore(0)
    endT = control.millis()
    hurtT = 0
    bonusT = 0
    image.setPalette(palBase)
    palState = 0
    if (win) music.powerUp.play(); else music.wawawawaa.play()
}

function onA() {
    if (wheelOn) { closeWheel(); return }
    if (levelDone && control.millis() - endT > 800) {
        // A: retry the level you died on (with the stats you entered it with), or a fresh run after the win
        levelDone = false
        if (endWin) { newRun(); loadLevel(0) }
        else { applySnap(snap); loadLevel(level) }
        lastTime = control.millis()
    }
}

// ---------- movement (4 arrows) ----------
function updateMovement(dt: number) {
    let turn = 0
    if (controller.left.isPressed()) turn -= 1
    if (controller.right.isPressed()) turn += 1
    let fwd = 0
    if (controller.up.isPressed()) fwd += 1
    if (controller.down.isPressed()) fwd -= 1

    if (turn != 0) {
        if (turn != lastTurn) turnHeld = 0
        turnHeld += dt
        const ramp = Math.min(1, turnHeld / TURN_RAMP)
        const target = turn * (TURN_MIN + (TURN_MAX - TURN_MIN) * ramp)
        turnVel += (target - turnVel) * Math.min(1, dt * 20)
    } else {
        turnHeld = 0
        turnVel += (0 - turnVel) * Math.min(1, dt * 30)
        if (Math.abs(turnVel) < 0.05) turnVel = 0
    }
    lastTurn = turn
    ang += turnVel * dt
    if (ang > 6.2832) ang -= 6.2832
    else if (ang < 0) ang += 6.2832
    cosA = Math.cos(ang)
    sinA = Math.sin(ang)

    const sp = fwd > 0 ? MOVE_SPEED : BACK_SPEED
    const tvx = cosA * fwd * sp
    const tvy = sinA * fwd * sp
    const k = Math.min(1, dt * (fwd != 0 ? ACCEL : FRICTION))
    vx += (tvx - vx) * k
    vy += (tvy - vy) * k
    if (fwd == 0 && vx * vx + vy * vy < 0.002) { vx = 0; vy = 0 }

    // per-axis collision = wall sliding; doorway assist nudges you around frames
    if (vx != 0) {
        const nx = px + vx * dt
        if (playerCanMove(nx, py)) px = nx
        else {
            const nudge = 2 * dt
            if (fwd != 0 && playerCanMove(nx, py - 0.2) && playerCanMove(px, py - nudge)) py -= nudge
            else if (fwd != 0 && playerCanMove(nx, py + 0.2) && playerCanMove(px, py + nudge)) py += nudge
            else vx = 0
        }
    }
    if (vy != 0) {
        const ny = py + vy * dt
        if (playerCanMove(px, ny)) py = ny
        else {
            const nudge = 2 * dt
            if (fwd != 0 && playerCanMove(px - 0.2, ny) && playerCanMove(px - nudge, py)) px -= nudge
            else if (fwd != 0 && playerCanMove(px + 0.2, ny) && playerCanMove(px + nudge, py)) px += nudge
            else vy = 0
        }
    }

    const speed = Math.sqrt(vx * vx + vy * vy)
    moveAmt = Math.min(1, speed / MOVE_SPEED)
    walkPhase += dt * 9 * moveAmt
    sway += (turnVel * 1.8 - sway) * Math.min(1, dt * 10)
}

// ---------- firing ----------
function fire() {
    const w = weapon
    mags[w]--
    if (w == 1) {
        for (let p = 0; p < 7; p++) fireHitscan((Math.random() - 0.5) * 0.2, 5, 15)
        flashT = 0.07
        recoil = 10
        pumpSnd = false
        music.bigCrash.play()
        wakeMonsters(12)
    } else if (w == 2) {
        fireHitscan((Math.random() - 0.5) * 0.07, 5, 12)
        flashT = 0.04
        recoil = 2
        OS.blip(150 + randint(0, 40), 35)
        wakeMonsters(12)
    } else if (w == 3) {
        if (bolts.length < 10) bolts.push(new Shot(px + cosA * 0.3, py + sinA * 0.3, cosA * 13, sinA * 13, 1.4))
        flashT = 0.05
        recoil = 3
        OS.blip(1200, 40)
        wakeMonsters(9)
    } else {
        fireHitscan((Math.random() - 0.5) * 0.04, 5, 15)
        flashT = 0.05
        recoil = 3
        music.pewPew.play()
        wakeMonsters(10)
    }
    fireCd = W_CD[w]
    fireAnim = 0
    flashSeed = Math.random() * 6.28
}

// ---------- main update ----------
let lastTime = 0

function mainUpdate() {
    const now = control.millis()
    let dt = (now - lastTime) / 1000
    lastTime = now
    if (dt > 0.1) dt = 0.1
    if (dt < 0) dt = 0
    if (levelDone) return

    // ----- B: tap = reload, hold = weapon wheel (world frozen while open) -----
    if (controller.B.isPressed()) {
        if (!bLock) {
            bHeld += dt
            if (!wheelOn && bHeld >= HOLD_WHEEL && clearT < 0) openWheel()
        }
    } else {
        if (wheelOn) closeWheel()
        else if (!bLock && bHeld > 0 && bHeld < HOLD_WHEEL) startReload()
        bHeld = 0
        bLock = false
    }
    if (wheelOn) return

    updateMovement(dt)
    if (bannerT > 0) bannerT -= dt

    // ----- doors: open when walked into -----
    const fx = Math.floor(px + cosA * 0.75)
    const fy = Math.floor(py + sinA * 0.75)
    if (fx >= 0 && fy >= 0 && fx < MW && fy < MH) {
        const di = fy * MW + fx
        if (grid[di] == T_DOOR && doorAmt[di] == 0) {
            doorAmt[di] = 0.01
            openingDoors.push(di)
            music.thump.play()
        }
    }
    for (let i = openingDoors.length - 1; i >= 0; i--) {
        const di = openingDoors[i]
        doorAmt[di] += dt * 3
        if (doorAmt[di] >= 1) {
            grid[di] = 0
            mmTile(di % MW, Math.idiv(di, MW))
            openingDoors.removeAt(i)
        }
    }

    // ----- reload / switch timers -----
    if (reloadT > 0) {
        reloadT -= dt
        if (reloadT <= 0) {
            reloadT = 0
            finishReload()
        }
    }
    if (switchT > 0) {
        switchT -= dt
        if (!switched && switchT <= SWITCH_TIME / 2) {
            weapon = switchTo
            switched = true
        }
        if (switchT <= 0) switchT = 0
    }

    // ----- firing -----
    fireCd -= dt
    fireAnim += dt
    const firing = controller.A.isPressed() && clearT < 0
    if (weapon == 2 && firing) spin += dt * 40
    if (firing && fireCd <= 0 && !busy()) {
        if (magNow() > 0) fire()
        else if (reserveNow() > 0) startReload()
        else {
            // empty: fall back to the best gun that still has ammo
            let alt = -1
            for (let w = 3; w >= 0; w--) if (w != weapon && hasW(w) && (mags[w] > 0 || ammo[W_AMMO[w]] > 0)) { alt = w; break }
            if (alt >= 0) startSwitch(alt)
            else { fireCd = 0.3; music.knock.play() }
        }
    }
    if (weapon == 1 && !pumpSnd && fireAnim > 0.15) {
        pumpSnd = true
        music.thump.play()
    }

    // ----- monsters -----
    for (const m of monsters) {
        if (m.state == S_DEAD) continue
        m.timer -= dt
        m.cd -= dt
        m.anim += dt
        if (m.state == S_DYING) { if (m.timer <= 0) m.state = S_DEAD; continue }
        if (m.state == S_PAIN) { if (m.timer <= 0) m.state = S_CHASE; continue }

        const dx = px - m.x
        const dy = py - m.y
        const d2 = dx * dx + dy * dy
        if (m.state == S_IDLE && d2 > 196) continue      // far & asleep: no work at all
        const d = Math.sqrt(d2)

        m.losT -= dt
        if (m.losT <= 0) {
            m.losT = 0.15 + Math.random() * 0.1
            m.see = d < 12 && lineOfSight(m.x, m.y, px, py)
        }

        if (m.state == S_IDLE) {
            if (m.see) {
                m.state = S_CHASE
                m.cd = 0.4 + Math.random()
                if (m.kind == K_BARON) OS.toast("THE BARON AWAKENS")
            }
            continue
        }

        if (m.state == S_ATTACK) {
            if (m.timer <= 0) {
                if (m.kind == K_GRUNT) {
                    music.pewPew.play()
                    if (m.see && Math.random() < Math.max(0.15, 0.85 - d * 0.07))
                        hurtPlayer(randint(3, 12))
                    m.cd = 1.2 + Math.random() * 1.5
                } else if (m.kind == K_BRUTE) {
                    if (d < 1.4) hurtPlayer(randint(10, 22))
                    m.cd = 0.9 + Math.random() * 0.6
                } else {
                    const big = m.kind == K_BARON
                    if (d < 1.5) hurtPlayer(big ? randint(18, 32) : randint(6, 18))
                    else {
                        const n = big ? 3 : 1
                        for (let k = 0; k < n && fireballs.length < 10; k++) {
                            const a = Math.atan2(dy, dx) + (k - (n >> 1)) * 0.22
                            fireballs.push(new Shot(m.x, m.y, Math.cos(a) * 4.5, Math.sin(a) * 4.5, 5))
                        }
                        music.jumpDown.play()
                    }
                    m.cd = big ? 1.5 + Math.random() : 1.4 + Math.random()
                }
                m.state = S_CHASE
            }
            continue
        }

        // chase
        if (m.see && m.cd <= 0) {
            if ((m.kind == K_FIEND || m.kind == K_BARON) && d < 1.4) { m.state = S_ATTACK; m.timer = 0.35; continue }
            if (m.kind == K_BRUTE) { if (d < 1.3) { m.state = S_ATTACK; m.timer = 0.3; continue } }
            else if (d < 10) { m.state = S_ATTACK; m.timer = m.kind == K_BARON ? 0.6 : 0.45; continue }
        }
        const keep = m.kind == K_GRUNT ? 1.8 : 0.9
        if (d > keep && d < 20) {
            const sp = K_SPEED[m.kind] * dt
            const ex = m.x + dx / d * sp
            const ey = m.y + dy / d * sp
            if (canStand(ex, m.y, 0.25) && !crowded(m.x, m.y, ex, m.y, m)) m.x = ex
            if (canStand(m.x, ey, 0.25) && !crowded(m.x, m.y, m.x, ey, m)) m.y = ey
        }
    }

    // ----- projectiles & effects -----
    for (let i = fireballs.length - 1; i >= 0; i--) {
        const f = fireballs[i]
        f.x += f.vx * dt
        f.y += f.vy * dt
        f.life -= dt
        const ddx = f.x - px
        const ddy = f.y - py
        if (ddx * ddx + ddy * ddy < 0.16) {
            hurtPlayer(randint(5, 15))
            fireballs.removeAt(i)
        } else if (f.life <= 0 || tileAt(f.x, f.y) != 0) {
            fireballs.removeAt(i)
        }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]
        let gone = false
        for (let s = 0; s < 2 && !gone; s++) {          // two sub-steps: fast bolts never skip a target
            b.x += b.vx * dt * 0.5
            b.y += b.vy * dt * 0.5
            if (tileAt(b.x, b.y) != 0) { gone = true; break }
            for (const m of monsters) {
                if (m.state >= S_DYING) continue
                const ex = m.x - b.x
                const ey = m.y - b.y
                if (ex * ex + ey * ey < 0.14) {
                    damageMonster(m, randint(12, 22))
                    hitMarkT = 0.12
                    gone = true
                    break
                }
            }
        }
        b.life -= dt
        if (gone || b.life <= 0) {
            if (puffs.length < 10) puffs.push(new Shot(b.x - b.vx * 0.01, b.y - b.vy * 0.01, 0, 0, 0.12))
            bolts.removeAt(i)
        }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
        puffs[i].life -= dt
        if (puffs[i].life <= 0) puffs.removeAt(i)
    }
    for (let i = bloods.length - 1; i >= 0; i--) {
        bloods[i].life -= dt
        if (bloods[i].life <= 0) bloods.removeAt(i)
    }

    // ----- pickups -----
    for (const it of items) {
        if (it.taken) continue
        const ddx = it.x - px
        const ddy = it.y - py
        if (ddx * ddx + ddy * ddy > 0.3) continue
        let got = true
        const k = it.kind
        if (k == I_MED) { if (health < 100) health = Math.min(100, health + 25); else got = false }
        else if (k == I_CLIP) { if (ammo[0] < AMMO_MAX[0]) ammo[0] = Math.min(AMMO_MAX[0], ammo[0] + 12); else got = false }
        else if (k == I_SHELLS) { if (ammo[1] < AMMO_MAX[1]) ammo[1] = Math.min(AMMO_MAX[1], ammo[1] + 6); else got = false }
        else if (k == I_CELLS) { if (ammo[2] < AMMO_MAX[2]) ammo[2] = Math.min(AMMO_MAX[2], ammo[2] + 30); else got = false }
        else if (k == I_ARMOR) { if (armor < 100) armor = 100; else got = false }
        else if (k == I_SHOTGUN) { ammo[1] = Math.min(AMMO_MAX[1], ammo[1] + 8); giveWeapon(1) }
        else if (k == I_CHAIN) { ammo[0] = Math.min(AMMO_MAX[0], ammo[0] + 40); giveWeapon(2) }
        else if (k == I_PLASMA) { ammo[2] = Math.min(AMMO_MAX[2], ammo[2] + 40); giveWeapon(3) }
        if (got) {
            it.taken = true
            bonusT = 0.2
            faceT = -0.6
            if (k == I_SHOTGUN || k == I_CHAIN || k == I_PLASMA) music.powerUp.play()
            else music.baDing.play()
        }
    }

    // ----- crosshair target check (12x per second is plenty) -----
    aimT -= dt
    if (aimT <= 0) {
        aimT = 0.08
        aimOnEnemy = traceMonster(0, castRay(cosA, sinA)) != null
    }

    // ----- level clear: every demon dead -> next level -----
    if (clearT < 0 && kills >= totalMonsters && totalMonsters > 0) {
        clearT = 3
        score += 500 * (level + 1)
        fireballs = []
        music.powerUp.play()
    }
    if (clearT >= 0) {
        clearT -= dt
        if (clearT < 0) {
            if (level + 1 >= NLEVELS) finish(true)
            else {
                loadLevel(level + 1)
                OS.saveLabel = "LEVEL " + (level + 1)
                OS.save(true)
            }
        }
    }

    // ----- timers, face, palette flashes -----
    if (flashT > 0) flashT -= dt
    if (hurtT > 0) hurtT -= dt
    if (bonusT > 0) bonusT -= dt
    if (hitMarkT > 0) hitMarkT -= dt
    if (faceT > 0) faceT = Math.max(0, faceT - dt)
    else if (faceT < 0) faceT = Math.min(0, faceT + dt)
    if (Math.floor(now / 1100) % 3 == 0) faceLook = Math.floor(now / 3300) % 3 - 1
    else faceLook = 0
    recoil = Math.max(0, recoil - 50 * dt)
    updatePalette()
}

let palState = 0
function updatePalette() {
    let want = 0
    if (hurtT > 0) want = hurtT > 0.3 ? 2 : 1
    else if (bonusT > 0) want = 3
    palBase[42] = 0x68 + Math.floor(0x28 * Math.sin(control.millis() / 280))
    palState = want
    image.setPalette(want == 0 ? palBase : want == 1 ? PAL_HURT1 : want == 2 ? PAL_HURT2 : PAL_BONUS)
}

// ---------- rendering ----------
class Billboard {
    img: Image
    x: number
    y: number
    scale: number
    lift: number
    flash: boolean
    bright: boolean
    d: number
    constructor() {
        this.img = null
        this.x = 0
        this.y = 0
        this.scale = 1
        this.lift = 0
        this.flash = false
        this.bright = false
        this.d = 0
    }
}
const bbPool: Billboard[] = []
let bbN = 0

function addBB(img: Image, x: number, y: number, scale: number, lift: number, flash: boolean, bright: boolean) {
    if (bbN >= bbPool.length) return
    const dx = x - px
    const dy = y - py
    if (dx * cosA + dy * sinA < 0.15) return
    const d = dx * dx + dy * dy
    if (d > 256) return
    const b = bbPool[bbN++]
    b.img = img
    b.x = x
    b.y = y
    b.scale = scale
    b.lift = lift
    b.flash = flash
    b.bright = bright
    b.d = d
}

function drawWorld(t: Image) {
    for (let x = -(Math.floor(ang * 139) & 127); x < SCR_W; x += 128) t.drawImage(SKY, x, 0)
    for (let x = 0; x < SCR_W; x += 16) t.drawImage(FLR, x, HORIZON)

    pxF = Math.floor(px * ONE)
    pyF = Math.floor(py * ONE)
    const dX = Math.floor(cosA * ONE)
    const dY = Math.floor(sinA * ONE)
    const plXF = Math.floor(-sinA * PLANE * ONE)
    const plYF = Math.floor(cosA * PLANE * ONE)
    const muzzleLight = flashT > 0
    const FAR1 = (9 * ONE) >> 1
    const FAR2 = 8 * ONE
    const VH = VIEW_H << FP

    for (let c = 0; c < COLS; c++) {
        const cam = CAMX[c]
        const rdx = dX + ((plXF * cam) >> FP)
        const rdy = dY + ((plYF * cam) >> FP)
        let dist = castRayFx(rdx, rdy)
        if (dist < 52) dist = 52
        zbuf[c] = dist

        const wx = rSide == 0 ? pyF + ((dist * rdy) >> FP) : pxF + ((dist * rdx) >> FP)
        let u = (wx & (ONE - 1)) >> 6
        if ((rSide == 0 && rdx > 0) || (rSide == 1 && rdy < 0)) u = 15 - u

        const h = Math.idiv(VH, dist)
        const top = HORIZON - (h >> 1)
        let lvl = rSide
        if (dist > FAR1) lvl++
        if (dist > FAR2) lvl++
        if (muzzleLight && lvl > 0) lvl--
        if (lvl > 3) lvl = 3
        let hh = h
        if (rTile == T_DOOR) {
            const a = doorAmt[rMY * MW + rMX]
            if (a > 0) hh = Math.floor(h * (1 - a))
        }
        if (hh > 0) {
            const tex = TEX[rTile][lvl]
            const x = c * COL_W
            for (let k = 0; k < COL_W; k++) t.blitRow(x + k, top, tex, u, hh)
        }
    }
}

const S24 = image.create(24, 24)
const S16 = image.create(16, 16)
const WHITE = hex`00010101010101010101010101010101`
function seen(x: number, tyF: number): boolean {
    const c = Math.floor(x / COL_W)
    return c >= 0 && c < COLS && tyF < zbuf[c]
}
function drawBillboards(t: Image) {
    bbN = 0
    for (const m of monsters) {
        addBB(monsterFrame(m).img, m.x, m.y, K_SCALE[m.kind], 0, m.state == S_PAIN, false)
    }
    for (const it of items) {
        if (it.taken) continue
        addBB(SPR_ITEM[it.kind], it.x, it.y, 0.5, 0, false, false)
    }
    for (let i = 0; i < braziers.length; i += 2) {
        const fl = (Math.floor(control.millis() / 90) + i) % 3
        addBB(SPR_FIREBALL, braziers[i], braziers[i + 1], 0.5 + fl * 0.05, 0, false, true)
    }
    for (const f of fireballs) addBB(SPR_FIREBALL, f.x, f.y, 0.4, 0.3, false, true)
    for (const b of bolts) addBB(SPR_PLASMA, b.x, b.y, 0.35, 0.35, false, true)
    for (const p of puffs) addBB(SPR_PUFF, p.x, p.y, 0.3, 0.35, false, true)
    for (const b of bloods) addBB(SPR_BLOOD, b.x, b.y, 0.35, 0.3, false, true)

    // painter's algorithm: far to near (insertion sort)
    for (let i = 1; i < bbN; i++) {
        const b = bbPool[i]
        let j = i - 1
        while (j >= 0 && bbPool[j].d < b.d) {
            bbPool[j + 1] = bbPool[j]
            j--
        }
        bbPool[j + 1] = b
    }

    for (let i = 0; i < bbN; i++) {
        const b = bbPool[i]
        const sx = b.x - px
        const sy = b.y - py
        const ty = cosA * sx + sinA * sy
        if (ty <= 0.15) continue
        const tx = (cosA * sy - sinA * sx) / PLANE

        const screenX = (SCR_W / 2) * (1 + tx / ty)
        const size = VIEW_H / ty
        const sprH = size * b.scale
        const bottom = HORIZON + size / 2 - b.lift * size
        const top = bottom - sprH
        const left = screenX - sprH / 2
        if (left + sprH < 0 || left >= SCR_W) continue

        let lvl = 0
        if (!b.bright) {
            if (ty > 4.5) lvl++
            if (ty > 8) lvl++
            if (flashT > 0 && lvl > 0) lvl--
        }
        let im = b.img
        const N = im.width                      // 16 for pickups/effects, 24 for monsters
        if (lvl > 0 || b.flash) {               // shaded / hit-flash copy in a reused scratch image
            const sc = N > 16 ? S24 : S16
            sc.fill(0)
            sc.drawImage(im, 0, 0)
            sc.mapRect(0, 0, N, N, b.flash ? WHITE : SHADE[lvl])
            im = sc
        }
        const th = sprH / N
        const tyF = ty * ONE
        // visible runs of texel columns, each one scaled blit
        let u = 0
        while (u < N) {
            let u2 = u
            while (u2 < N && seen(left + (u2 + 0.5) * th, tyF)) u2++
            if (u2 > u) {
                const xa = Math.floor(left + u * th)
                t.blit(xa, Math.floor(top), Math.floor(left + u2 * th) - xa, Math.ceil(sprH), im, u, 0, u2 - u, N, true, false)
                u = u2
            } else u++
        }
    }
}

// ---------- weapon rendering ----------
function taper(t: Image, cx: number, y0: number, y1: number, h0: number, h1: number,
    body: number, hi: number, lo: number, edge: number) {
    const n = y1 - y0
    if (n <= 0) return
    for (let i = 0; i < n; i++) {
        const half = h0 + Math.idiv((h1 - h0) * i, n)
        const x0 = cx - half
        const w = half * 2
        const y = y0 + i
        t.fillRect(x0, y, w, 1, body)
        t.setPixel(x0 + 1, y, hi)
        t.setPixel(x0 + w - 2, y, lo)
        t.setPixel(x0, y, edge)
        t.setPixel(x0 + w - 1, y, edge)
    }
}

function drawFlash(t: Image, x: number, y: number, r: number, c1: number, c2: number) {
    for (let i = 0; i < 6; i++) {
        const a = flashSeed + i * 1.047
        const len = r * (i % 2 == 0 ? 1.9 : 1.3)
        t.drawLine(x, y, x + Math.floor(Math.cos(a) * len), y + Math.floor(Math.sin(a) * len * 0.7), c1)
    }
    t.fillCircle(x, y, r, c1)
    t.fillCircle(x, y, Math.max(1, r - 2), c2)
    if (r > 4) t.fillCircle(x, y, r - 4, 1)
}

function drawHand(t: Image, cx: number, y: number) {
    t.fillRect(cx - 14, y + 10, 28, 14, 11)
    t.fillRect(cx - 14, y + 10, 28, 1, 12)
    t.fillRect(cx - 14, y + 13, 2, 11, 12)
    t.fillRect(cx - 10, y, 20, 12, 7)
    t.fillRect(cx - 10, y, 2, 12, 6)
    t.fillRect(cx + 8, y, 2, 12, 6)
    t.fillRect(cx - 10, y, 20, 1, 6)
    t.drawLine(cx - 7, y + 4, cx + 6, y + 4, 6)
    t.drawLine(cx - 7, y + 7, cx + 6, y + 7, 6)
    for (let k = -4; k <= 4; k += 4) t.fillRect(cx + k, y + 1, 1, 3, 6)
    t.fillRect(cx - 8, y - 5, 4, 6, 7)
    t.fillRect(cx - 8, y - 5, 1, 6, 6)
}

function drawPistol(t: Image, bx: number, by: number, slide: number) {
    const top = by - 46
    if (fireAnim < 0.035) drawFlash(t, bx, top - 5, 6, 3, 4)
    else if (fireAnim < 0.07) drawFlash(t, bx, top - 4, 3, 3, 4)
    const fT = by - 16
    t.fillRect(bx - 6, fT, 12, 10, 8)
    t.fillRect(bx - 6, fT, 1, 10, 15)
    t.fillRect(bx + 5, fT, 1, 10, 15)
    t.fillRect(bx - 2, top, 4, slide + 3, 8)
    t.fillRect(bx - 1, top, 2, 1, 15)
    const sT = top + slide
    const sB = by - 20 + slide
    t.fillRect(bx - 1, sT - 2, 2, 2, 10)
    taper(t, bx, sT, sB, 3, 6, 9, 10, 8, 15)
    t.drawLine(bx - 1, sT + 2, bx - 1, sB - 8, 10)
    t.fillRect(bx - 3, sT, 6, 2, 15)
    t.fillRect(bx - 1, sT, 2, 1, 13)
    t.fillRect(bx + 1, sT + 9, 3, 5, 15)
    t.fillRect(bx + 1, sT + 9, 3, 1, 8)
    for (let y = sB - 7; y < sB - 1; y += 2) t.fillRect(bx - 4, y, 9, 1, 8)
    t.fillRect(bx - 7, sB, 14, 4, 8)
    t.fillRect(bx - 7, sB, 14, 1, 10)
    t.fillRect(bx - 7, sB + 3, 14, 1, 15)
    t.fillRect(bx - 6, sB - 2, 3, 2, 15)
    t.fillRect(bx + 3, sB - 2, 3, 2, 15)
    drawHand(t, bx, by - 10)
}

function drawShotgun(t: Image, bx: number, by: number, pump: number) {
    const top = by - 52
    if (fireAnim < 0.05) drawFlash(t, bx, top - 6, 9, 3, 4)
    else if (fireAnim < 0.09) drawFlash(t, bx, top - 5, 5, 3, 4)
    const rT = by - 22
    t.fillRect(bx - 8, rT, 16, 14, 8)
    t.fillRect(bx - 8, rT, 2, 14, 9)
    t.fillRect(bx - 8, rT, 16, 1, 10)
    t.fillRect(bx + 7, rT, 1, 14, 15)
    t.fillRect(bx + 2, rT + 3, 4, 4, 15)
    if (pump > 4) t.fillRect(bx + 3, rT + 4, 2, 2, 2)
    taper(t, bx, top, rT, 2, 4, 9, 10, 8, 15)
    t.drawLine(bx, top + 2, bx, rT - 1, 8)
    t.fillRect(bx - 2, top, 4, 2, 15)
    t.fillRect(bx - 1, top, 2, 1, 13)
    t.setPixel(bx, top - 1, 4)
    const pT = by - 38 + pump
    taper(t, bx, pT, pT + 12, 5, 6, 6, 7, 5, 13)
    for (let y = pT + 2; y < pT + 11; y += 3) t.fillRect(bx - 4, y, 8, 1, 5)
    t.fillRect(bx - 8, pT + 3, 3, 8, 7)
    t.fillRect(bx - 8, pT + 3, 1, 8, 6)
    t.fillRect(bx + 5, pT + 4, 3, 6, 7)
    t.fillRect(bx + 7, pT + 4, 1, 6, 6)
    drawHand(t, bx, by - 8)
}

function drawChaingun(t: Image, bx: number, by: number) {
    const top = by - 50
    const kick = fireAnim < 0.04 ? 2 : 0
    if (fireAnim < 0.04) drawFlash(t, bx, top - 4 + kick, 6, 3, 4)
    // three spinning barrels: the bright stripe walks across as they turn
    const ph = Math.floor(spin) % 3
    for (let k = 0; k < 3; k++) {
        const x = bx - 5 + k * 4
        t.fillRect(x, top + kick, 3, 30, 8)
        t.fillRect(x + ((k + ph) % 3 == 0 ? 1 : 0), top + kick, 1, 30, 10)
        t.fillRect(x, top + kick, 3, 1, 15)
    }
    t.fillRect(bx - 7, top + 6 + kick, 14, 2, 9)
    t.fillRect(bx - 7, top + 20 + kick, 14, 2, 9)
    const bT = by - 22 + kick
    t.fillRect(bx - 10, bT, 20, 14, 8)
    t.fillRect(bx - 10, bT, 20, 1, 10)
    t.fillRect(bx - 10, bT, 2, 14, 9)
    t.fillRect(bx + 9, bT, 1, 14, 15)
    t.fillRect(bx - 4, bT + 4, 8, 3, 15)
    t.fillRect(bx - 3, bT + 5, 6, 1, 4)
    drawHand(t, bx, by - 8 + kick)
}

function drawPlasma(t: Image, bx: number, by: number) {
    const top = by - 48
    if (fireAnim < 0.05) drawFlash(t, bx, top - 5, 7, 12, 11)
    taper(t, bx, top, by - 22, 3, 7, 9, 10, 8, 15)
    // glowing coils pulse while the gun is ready
    const glow = Math.floor(control.millis() / 120) % 3
    for (let k = 0; k < 3; k++) {
        const y = top + 6 + k * 7
        t.fillRect(bx - 5, y, 10, 3, k == glow ? 12 : 11)
        t.fillRect(bx - 5, y, 10, 1, k == glow ? 1 : 12)
    }
    const bT = by - 22
    t.fillRect(bx - 11, bT, 22, 14, 8)
    t.fillRect(bx - 11, bT, 22, 1, 10)
    t.fillRect(bx - 11, bT, 2, 14, 9)
    t.fillRect(bx + 10, bT, 1, 14, 15)
    t.fillRect(bx - 6, bT + 4, 12, 4, 11)
    t.fillRect(bx - 5, bT + 5, Math.floor(10 * mags[3] / W_MAG[3]), 2, 12)
    drawHand(t, bx, by - 8)
}

function drawWeapon(t: Image) {
    let drop = 0
    let tiltX = 0
    if (reloadT > 0) {
        const p = 1 - reloadT / reloadDur
        const s = Math.sin(p * Math.PI)
        drop = s * 28
        tiltX = s * 10
    }
    if (switchT > 0) {
        const p = 1 - switchT / SWITCH_TIME
        drop = Math.max(drop, Math.sin(p * Math.PI) * 60)
    }
    const bobX = Math.sin(walkPhase) * 5 * moveAmt
    const bobY = Math.abs(Math.cos(walkPhase)) * 4 * moveAmt
    const bx = 80 + Math.floor(bobX - sway + tiltX)
    const by = VIEW_H + 2 + Math.floor(bobY + recoil + drop)

    if (weapon == 0) {
        const slide = fireAnim < 0.07 ? Math.floor(4 * (1 - fireAnim / 0.07)) : 0
        drawPistol(t, bx, by, slide)
    } else if (weapon == 1) {
        let pump = 0
        if (fireAnim > 0.12 && fireAnim < 0.42)
            pump = Math.floor(Math.sin((fireAnim - 0.12) / 0.3 * Math.PI) * 9)
        if (reloadT > 0) {
            const p = 1 - reloadT / reloadDur
            if (p > 0.7) pump = Math.floor(Math.sin((p - 0.7) / 0.3 * Math.PI) * 9)
        }
        drawShotgun(t, bx, by, pump)
    } else if (weapon == 2) drawChaingun(t, bx, by)
    else drawPlasma(t, bx, by)
}

// "+" crosshair: yellow normally, red over an enemy, white on hit; opens up when firing
function drawCrosshair(t: Image) {
    const cx = 80
    const cy = HORIZON
    const col = hitMarkT > 0 ? 1 : (aimOnEnemy ? 2 : 4)
    const gap = fireAnim < 0.1 ? 3 : 1
    const len = 3
    for (let s = 0; s < 2; s++) {
        const o = s == 0 ? 1 : 0
        const c = s == 0 ? 15 : col
        t.fillRect(cx - gap - len + o, cy + o, len, 1, c)
        t.fillRect(cx + gap + 1 + o, cy + o, len, 1, c)
        t.fillRect(cx + o, cy - gap - len + o, 1, len, c)
        t.fillRect(cx + o, cy + gap + 1 + o, 1, len, c)
    }
}

function drawPrompts(t: Image) {
    if (reloadT > 0) {
        const p = 1 - reloadT / reloadDur
        t.print("RELOADING", 53, 14, 4, image.font5)
        t.fillRect(56, 22, 48, 3, 15)
        t.fillRect(57, 23, Math.floor(46 * p), 1, 4)
    } else if (switchT == 0 && magNow() == 0) {
        if (Math.floor(control.millis() / 300) % 2 == 0) {
            if (reserveNow() > 0) t.print("TAP B: RELOAD", 41, 14, 4, image.font5)
            else t.print("NO AMMO", 59, 14, 2, image.font5)
        }
    }
}

// ----- weapon wheel: drawn over the frozen world -----
function gunIcon(t: Image, w: number, x: number, y: number, c: number) {
    if (w == 0) { t.fillRect(x + 4, y + 5, 10, 3, c); t.fillRect(x + 4, y + 8, 3, 5, c) }
    else if (w == 1) { t.fillRect(x, y + 6, 18, 2, c); t.fillRect(x + 12, y + 8, 6, 3, c); t.fillRect(x + 6, y + 8, 4, 2, c) }
    else if (w == 2) { t.fillRect(x, y + 4, 12, 1, c); t.fillRect(x, y + 6, 12, 1, c); t.fillRect(x, y + 8, 12, 1, c); t.fillRect(x + 11, y + 3, 7, 8, c) }
    else { t.fillRect(x + 2, y + 5, 14, 4, c); t.fillRect(x + 4, y + 6, 2, 2, 12); t.fillRect(x + 8, y + 6, 2, 2, 12); t.fillRect(x + 12, y + 9, 3, 3, c) }
}

function drawWheel(t: Image) {
    t.fillRect(14, 26, 132, 54, 15)
    t.drawRect(14, 26, 132, 54, 10)
    t.drawRect(15, 27, 130, 52, 8)
    OS.center(t, "CHOOSE WEAPON", 30, 4, image.font5)
    for (let w = 0; w < 4; w++) {
        const x = 19 + w * 31
        const on = w == wheelSel
        const have = hasW(w)
        t.fillRect(x, 39, 29, 26, on ? 8 : 13)
        t.drawRect(x, 39, 29, 26, on ? 4 : 5)
        t.print("" + (w + 1), x + 2, 41, on ? 4 : 9, image.font5)
        if (have) {
            gunIcon(t, w, x + 6, 42, on ? 1 : 9)
            const a = W_AMMO[w]
            const s = "" + (mags[w] + ammo[a])
            t.print(s, x + 15 - s.length * 3, 57, on ? 4 : 10, image.font5)
        } else t.print("--", x + 9, 49, 8, image.font5)
    }
    OS.center(t, W_NAME[wheelSel], 69, 1, image.font5)
}

// ----- HUD: rendered into its own image, only redrawn when something changes -----
let hudImg: Image = null
let hudKey = -1
let hudKey2 = -1

function drawFace(t: Image, x: number, y: number) {
    // marine face: hair, skin, eyes that glance around, grimace when hurt, grin on pickups
    const hurt = health < 40
    t.fillRect(x + 2, y + 1, 14, 16, 7)
    t.fillRect(x + 2, y + 1, 14, 3, 5)
    t.fillRect(x + 1, y + 3, 2, 8, 5)
    t.fillRect(x + 15, y + 3, 2, 8, 5)
    t.fillRect(x + 2, y + 14, 14, 3, 6)
    const look = faceT > 0 ? 0 : faceLook
    const ey = y + 7
    t.fillRect(x + 4, ey, 4, 3, 1)
    t.fillRect(x + 10, ey, 4, 3, 1)
    t.fillRect(x + 5 + look, ey + 1, 2, 2, 15)
    t.fillRect(x + 11 + look, ey + 1, 2, 2, 15)
    t.fillRect(x + 4, ey - 2, 4, 1, 5)
    t.fillRect(x + 10, ey - 2, 4, 1, 5)
    if (faceT > 0) {
        t.fillRect(x + 6, y + 12, 6, 3, 15)          // ouch
        t.fillRect(x + 7, y + 12, 4, 1, 1)
    } else if (faceT < 0) {
        t.fillRect(x + 5, y + 12, 8, 2, 1)           // grin
        t.fillRect(x + 5, y + 14, 8, 1, 15)
    } else t.fillRect(x + 6, y + 13, 6, 1, 13)
    if (hurt) { t.fillRect(x + 3, y + 4, 2, 4, 2); t.fillRect(x + 13, y + 10, 2, 3, 2) }
    if (health < 20) { t.fillRect(x + 8, y + 2, 2, 5, 14); t.fillRect(x + 4, y + 11, 2, 3, 2) }
}

function renderHud(t: Image, mag: number) {
    t.fill(9)
    t.drawLine(0, 0, SCR_W - 1, 0, 10)
    t.drawLine(0, HUD_H - 1, SCR_W - 1, HUD_H - 1, 8)
    const seps = [24, 62, 83, 115]
    for (const sx of seps) {
        t.drawLine(sx, 1, sx, HUD_H - 2, 8)
        t.drawLine(sx + 1, 1, sx + 1, HUD_H - 2, 10)
    }
    const ms = "" + mag
    t.print(ms, 13 - ms.length * 3, 2, mag > 0 ? 2 : 8, image.font8)
    t.print("AMMO", 1, 13, 15, image.font5)
    const hs = health + "%"
    t.print(hs, 44 - hs.length * 3, 2, health > 25 ? 2 : 3, image.font8)
    t.print("HEALTH", 27, 13, 15, image.font5)
    t.fillRect(64, 1, 19, 18, 13)
    drawFace(t, 64, 1)
    const as = armor + "%"
    t.print(as, 100 - as.length * 3, 2, 12, image.font8)
    t.print("ARMOR", 86, 13, 15, image.font5)
    for (let w = 0; w < 4; w++)
        t.print("" + (w + 1), 119 + w * 7, 2, !hasW(w) ? 8 : (w == weapon ? 4 : 1), image.font5)
    t.print("L" + (level + 1), 148, 2, 15, image.font5)
    const at = W_AMMO[weapon]
    t.print("B" + ammo[0], 118, 8, at == 0 ? 4 : 10, image.font5)
    t.print("S" + ammo[1], 142, 8, at == 1 ? 4 : 10, image.font5)
    t.print("C" + ammo[2], 118, 14, at == 2 ? 4 : 10, image.font5)
}

function drawHud(t: Image) {
    const mag = magNow()
    const face = faceT > 0 ? 1 : (faceT < 0 ? 2 : 0)
    // two packed numbers instead of a string: no garbage made every frame
    const key = ((mag * 256 + health) * 256 + armor) * 64 + weapon * 16 + owned
    const key2 = ((ammo[0] * 64 + ammo[1]) * 256 + ammo[2]) * 64 + face * 16 + (faceLook + 1) * 4 + level
    if (key != hudKey || key2 != hudKey2) {
        hudKey = key
        hudKey2 = key2
        renderHud(hudImg, mag)
    }
    t.drawImage(hudImg, 0, VIEW_H)
}

function render(target: Image) {
    if (levelDone) {
        target.fill(15)
        OS.endCard(target, endWin ? "HELL CONQUERED" : "YOU DIED", score, endBest, endNew, 15, 1, endWin ? 4 : 2)
        OS.center(target, endWin ? "ALL 4 LEVELS CLEARED" : "LEVEL " + (level + 1) + "  KILLS " + kills + "/" + totalMonsters, 96, 1, image.font5)
        if (!endWin) OS.center(target, "A RETRIES THIS LEVEL", 105, 9, image.font5)
        return
    }
    drawWorld(target)
    drawBillboards(target)
    const ms = control.millis()
    for (let i = 0; i < 14; i++) {
        const y = VIEW_H - 1 - Math.floor((ms * (9 + i * 3) / 1000 + i * 37) % VIEW_H)
        const x = ((Math.floor(i * 53 + 5 * Math.sin(ms / 400 + i) - ang * 139) % SCR_W) + SCR_W) % SCR_W
        target.setPixel(x, y, y < 30 ? 14 : y < 60 ? 2 : 3 + (i & 1))
        if (i % 3 == 0) target.setPixel(x, y + 1, 14)
    }
    drawWeapon(target)
    drawCrosshair(target)
    if (mmOn) drawMinimap(target)
    drawPrompts(target)
    drawHud(target)
    // enemies left
    const left = totalMonsters - kills
    if (clearT < 0) {
        const s = "DEMONS " + left
        target.print(s, 157 - s.length * 6, 3, left <= 3 ? 4 : 10, image.font5)
    }
    if (bannerT > 0 && (bannerT > 0.4 || Math.floor(bannerT * 10) % 2 == 0)) {
        target.fillRect(30, 24, 100, 24, 15)
        target.drawRect(30, 24, 100, 24, 14)
        OS.center(target, "LEVEL " + (level + 1), 28, 2, image.font8)
        OS.center(target, LNAME[level], 39, 4, image.font5)
    }
    if (clearT >= 0) {
        target.fillRect(24, 22, 112, 34, 15)
        target.drawRect(24, 22, 112, 34, 4)
        OS.center(target, "LEVEL CLEAR!", 26, 4, image.font8)
        OS.center(target, "ALL " + totalMonsters + " DEMONS DEAD", 38, 1, image.font5)
        OS.center(target, level + 1 >= NLEVELS ? "FINAL VICTORY..." : "NEXT: " + LNAME[level + 1], 47, 12, image.font5)
    }
    if (wheelOn) drawWheel(target)
}

export function start() {
    PAL_HURT1 = tintPal(255, 0, 0, 0.25)
    PAL_HURT2 = tintPal(255, 0, 0, 0.5)
    PAL_BONUS = tintPal(255, 230, 80, 0.25)
    palBase = tintPal(0, 0, 0, 0)
    OS.palette(PAL_NORMAL)
    OS.noCombo()                     // A + hold B is a normal move here
    buildShade()
    buildCamX()
    buildTex()
    buildSprites()
    for (let i = 0; i < COLS; i++) zbuf.push(99 * ONE)
    for (let i = 0; i < 64; i++) bbPool.push(new Billboard())
    hudImg = image.create(SCR_W, HUD_H)
    mmOn = settings.exists("hb_mm") && settings.readNumber("hb_mm") == 1
    OS.option(function () { return mmOn ? "MINIMAP: ON" : "MINIMAP: OFF" }, function () {
        mmOn = !mmOn
        settings.writeNumber("hb_mm", mmOn ? 1 : 0)
    })
    OS.onSave(function () {
        OS.saveLabel = "LEVEL " + (snap[0] + 1)
        return snap
    })
    const st = OS.loadState()
    if (st && st.length >= 12) applySnap(st)
    else newRun()
    loadLevel(level)
    controller.A.onEvent(ControllerButtonEvent.Pressed, onA)
    controller.left.onEvent(ControllerButtonEvent.Pressed, function () { wheelMove(-1) })
    controller.right.onEvent(ControllerButtonEvent.Pressed, function () { wheelMove(1) })
    controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (levelDone && control.millis() - endT > 800) OS.toMenu() })
    lastTime = control.millis()
    game.onUpdate(mainUpdate)
    scene.createRenderable(0, function (target: Image, camera: scene.Camera) { render(target) })
}

    // menu icon (default palette)
    export function icon(): Image {
        return img`
f f f f f f f f f f f f f f f f f f f f f f f f
f f d d f f f f f f f f f f f f f f f f d d f f
f f d d f f f f f f f f f f f f f f f f d d f f
f f d d f f f f f f f f f f f f f f f f d d f f
f f f d d f f f f f f f f f f f f f f d d f f f
f f f d d f f f f f f f f f f f f f f d d f f f
f f f d d f f f f f f f f f f f f f f d d f f f
f f f d d f f f f 2 2 2 2 2 2 2 f f f d d f f f
f f f f d d f 2 2 2 2 2 2 2 2 2 2 2 d d f f f f
f f f f d d 2 2 2 2 2 2 2 2 2 2 2 2 2 d f f f f
f f f f f f 2 2 2 2 2 2 2 2 2 2 2 2 2 f f f f f
f f f f f 2 2 5 1 5 2 2 2 2 5 1 5 2 2 2 f f f f
f f f f f 2 2 5 5 5 e e e e 5 5 5 2 2 2 f f f f
f f f f f 2 2 2 e e e e e e e e e 2 2 2 f f f f
f f f f f 2 2 2 e e e e e e e e e 2 2 2 f f f f
f f f f f 2 2 2 e e e e e e e e e 2 2 2 f f f f
f f f f f 2 2 2 e e e e e e e e e 2 2 2 f f f f
f f f f f 2 2 2 f 1 f 1 f 1 f f e 2 2 2 f f f f
f f f f f f 2 2 f f f f f f f f e 2 2 f f f f f
f f f f f f 2 2 f f 1 f f f 1 f e 2 2 f f f f f
f f f f f f f 2 2 e e e e e e e 2 2 f f f f f f
f f f f f f f f f 2 2 2 2 2 2 2 f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
        `
    }

    OS.register(0, "HELLBIT", "Demon-blasting FPS", "FPS", start, icon,
        "UP/DOWN=WALK;LEFT/RT=TURN;A=FIRE;TAP B=RELOAD;HOLD B=WEAPON WHEEL;WHEEL=L/R, LET GO B;DOORS=WALK INTO;GOAL=KILL DEMONS;CLEAR=NEXT LEVEL;MENU=MINIMAP,SAVE")
}

// ============================================================
//  GAME 3: DEAD NIGHT - top-down zombie survival horror
//   D-pad move, A shoot, tap B reload, hold B swap weapon
//   Survive 10 nights. Bites raise your INFECTION (find antidotes),
//   your flashlight BATTERY drains, supply crates drop after each
//   night, and after night 10 you must reach the helicopter.
//   STORY: Dr. HALE (whose PROJECT LAZARUS started it) and pilot JUNE talk
//   to you on the radio each night. On nights 3, 6 and 9 a survivor
//   (LILY, WALT, PRIYA) calls for help: reach them before their timer
//   runs out (zombies nearby make it run faster) or they turn. The
//   ending depends on who you saved, and whether Hale's cure notes
//   (Priya) got out. Past 50% the infection spreads on its own; night 7
//   brings fog that eats your flashlight; Hale himself rises on night 10.
//   From night 4 a HORDE of runners breaks in halfway through each night;
//   walkers, crawlers and the abomination GRAB you (you slow down);
//   nights 8-9 are a BLACKOUT (less light). Streets are kept clear, every
//   building has doors on each side, and you slide round corners.
//
//  Tech: per-tile lighting (flashlight cone + flares + ambient) using
//  pre-shaded tile images, so the darkness costs nothing per pixel.
//  Zombies path-find with a BFS flow field rebuilt 4x per second
//  (one search serves every zombie); hitscan uses ray/circle maths.
// ============================================================
namespace Zombie {
    const PAL = hex`000000e8e8e0c01818600808ffd040d8b0906a9a503a5a30707880484e582c30386a4a2a3a28142a4a6a162030000000`
    // 1 white | 2 blood | 3 dark red | 4 yellow | 5 skin | 6 zombie green | 7 dark green
    // 8 grey | 9 dark grey | 10 darker | 11 brown | 12 dark brown | 13 night blue | 14 deep blue | 15 black
    const DARK = hex`00080f030f0b0a0a090a0e0c0f0e0f0f`

    const MW = 40
    const MH = 30
    const TS = 8
    const VW = 160
    const VH = 110
    const T_GRASS = 0
    const T_ROAD = 1
    const T_FLOOR = 2
    const T_WALK = 3       // sidewalk
    const T_LINE = 4       // road with lane paint
    const T_WALL = 5       // first solid tile
    const T_CAR = 6
    const T_TREE = 7
    const T_CRATE = 8
    const T_ROOF = 9
    const NT = 10
    const NIGHTS = 10

    // zombie kinds: walker, runner, crawler, spitter, tank, boss
    const Z_WALK = 0
    const Z_RUN = 1
    const Z_CRAWL = 2
    const Z_SPIT = 3
    const Z_TANK = 4
    const Z_BOSS = 5
    const Z_NAME = ["WALKER", "RUNNER", "CRAWLER", "SPITTER", "TANK", "ABOMINATION"]
    const Z_R = [3, 3, 3, 3, 5, 7]          // collision radius
    const Z_DMG = [10, 7, 6, 8, 22, 30]
    const Z_PTS = [10, 15, 15, 25, 60, 400]

    // ---- story art (generated by art/zombie_art.py) ----
    const PORT: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . f c c c c c c c c c c f . . . . . .
        . . . . . f c c c c c c c c c c c c f . . . . .
        . . . . f c c c c c c c c c c c c c c f . . . .
        . . . . f c c c c c c c c c c c c c c f . . . .
        . . . . f c c c c c c c c c c c c c c f . . . .
        . . . . f c c c c c c c c c 2 c c c c f . . . .
        . . . . f c c 5 5 5 5 5 5 5 2 2 5 c c f . . . .
        . . . . f c c 5 c c c 5 5 5 c 2 c 5 f . . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 2 2 5 b f . . . .
        . . . . f 5 5 5 5 1 f 5 5 5 f 1 2 5 b f . . . .
        . . . . f 5 5 5 5 1 f 5 5 5 f 1 2 2 b f . . . .
        . . . . f b b 5 5 5 5 5 5 5 5 5 5 2 b f . . . .
        . . . . . f f 5 5 5 5 5 b 5 5 5 3 f f . . . . .
        . . . . . . f b 2 5 5 5 5 5 5 5 b f . . . . . .
        . . . . . . f b b b 5 f f f b b f . . . . . . .
        . . . . . . . f f f 5 5 5 b f f . . . . . . . .
        . . . . . . . . f f 9 9 9 9 f f . . . . . . . .
        . . . . . f f f b b 9 9 9 9 b b f f f . . . . .
        . . . f f b b b b b 9 9 9 9 b b b b b f f . . .
        . . f b b b b b b b 9 9 9 9 b b b b b b b f . .
        . f b b b b b b b b 9 9 9 9 b b b b b b b b f .
        f c c c c c c c c c 9 9 9 9 c c c c c c c c c f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . f f 8 8 8 8 8 8 8 8 f f . . . . . .
        . . . . . f 8 8 8 8 8 8 8 8 8 8 8 8 f . . . . .
        . . . . . f 8 8 8 8 8 8 8 8 8 8 8 8 f . . . . .
        . . . . f 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f . . . .
        . . . . f 8 8 5 8 8 8 8 8 8 8 8 b 8 8 f . . . .
        . . . . f 8 8 5 5 5 5 5 5 5 5 5 5 8 8 f . . . .
        . . . . f 8 8 5 5 5 5 5 5 5 5 5 5 8 8 f . . . .
        . . . . f 8 8 5 8 8 8 5 5 5 8 8 8 8 8 f . . . .
        . . . . f 5 5 a a a a 5 5 a a a a 5 b f . . . .
        . . . . f 5 5 a 1 f a a a a 1 f a 5 b f . . . .
        . . . . f 5 5 a a a a 5 5 a a a a 5 b f . . . .
        . . . . f b b 5 5 5 5 5 5 5 5 5 5 b b f . . . .
        . . . . . f f 5 5 5 5 5 b 5 5 5 b f f . . . . .
        . . . . . . f b 5 5 5 5 5 5 5 5 b f . . . . . .
        . . . . . . . f b b 5 f f f b b f . . . . . . .
        . . . . . . . . f f 5 5 5 b f f . . . . . . . .
        . . . . . . . . f d d d d d d f . . . . . . . .
        . . . . . f f f 1 1 d d d d 1 1 f f f . . . . .
        . . . f f 1 1 1 1 1 d d d d 1 1 1 1 1 f f . . .
        . . f 1 1 1 1 1 1 1 1 d d 1 1 1 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 1 1 d d 1 1 1 1 1 1 1 1 1 f .
        f 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . f f f f f f f f f f f f . . . . . .
        . . . . f f f f f f f f f f f f f f f f f . . .
        . . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . .
        . . . . f f f f f f f f f f f f f f f f f . . .
        . . . f f f f f f f f f f f f f f f f f f . . .
        . . f 9 9 9 b b b b b b b b b b b c 9 9 9 f . .
        . . f 9 9 9 b b f f f b b b f f f b 9 9 9 f . .
        . . f 9 9 9 b b b b b b b b b b b b 9 9 9 f . .
        . . f 9 9 9 b b b 1 f b b b f 1 b b 9 9 9 f . .
        . . f 9 9 9 b b b 1 f b b b f 1 b b 9 9 9 f . .
        . . f 9 9 9 b b b b b b b b b b b b 9 9 9 f . .
        . . . f f f f b b b b b c b b b c f 9 f f . . .
        . . . . f f f b b b b b b b b b c 9 f f . . . .
        . . . . f f f f b b b 3 3 3 b c 9 f f f . . . .
        . . . . f f f f f f c c c c f 8 f f f f . . . .
        . . . . f f f . f f f f f f f f . . . . . . . .
        . . . f 4 4 4 f 7 7 7 7 7 7 7 7 f f f . . . . .
        . . . f 4 4 4 7 7 7 7 7 7 7 7 7 7 7 7 f f . . .
        . . f 7 4 4 4 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f . .
        . f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f .
        . f f f f f f f f f f f f f f f f f f f f f f .
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 4 4 4 4 4 4 f f . . . . . . .
        . . . . . . f 4 4 4 4 4 4 4 4 4 4 f . . . . . .
        . . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 f . . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . . .
        . . . . . f 4 4 4 4 4 4 4 4 4 4 4 4 f . . . . .
        . . . . f f f 4 4 4 4 4 4 4 4 4 4 f f f . . . .
        . . . f 4 4 5 5 5 4 4 4 4 4 4 5 5 b 4 4 f . . .
        . . . f 4 4 5 5 5 5 5 5 5 5 5 5 5 5 4 4 f . . .
        . . . f 4 4 5 5 5 5 5 5 5 5 5 5 5 5 4 4 f . . .
        . . . f 4 4 5 5 5 1 d 5 5 5 d 1 5 5 4 4 f . . .
        . . . f 4 4 5 5 5 1 d 5 5 5 d 1 5 5 4 4 f . . .
        . . . f 4 4 5 5 5 5 5 5 5 5 5 5 5 5 4 4 f . . .
        . . . f 4 4 4 5 5 1 5 5 b 5 5 5 b 4 4 4 f . . .
        . . . f 4 4 4 5 5 1 5 5 5 5 5 5 b 4 4 4 f . . .
        . . . . f 4 4 4 b b 5 3 3 3 b b 4 4 4 f . . . .
        . . . . . f f f f f 5 5 5 b f f f f f . . . . .
        . . . . . . . . f f 4 4 4 4 f f . . . . . . . .
        . . . . . f f f d d 4 4 4 4 d d f f f . . . . .
        . . . f f d d d d d d d d d d d d d d f f . . .
        . . f d d d d d d d d d d d d d d d d d d f . .
        . f d d d d d d d d d d d d d d d d d d d d f .
        f e e e e e e e e e e e e e e e e e e e e e e f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . f f f f f f f f f f f f f f . . . . .
        . . . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . . . .
        . . . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . . . .
        . . . f f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f f . . .
        . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . .
        . . f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 f . .
        . . . f f f f 5 5 5 5 5 5 5 5 5 5 f f f f . . .
        . . . . . f 5 5 5 5 5 5 5 5 5 5 5 b f . . . . .
        . . . . . f 5 5 1 1 1 5 5 5 1 1 1 5 f . . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 b f . . . .
        . . . . f 5 5 5 5 1 f 5 5 5 f 1 5 5 b f . . . .
        . . . . f 5 5 5 5 1 f 5 5 5 f 1 5 5 b f . . . .
        . . . . f b b 5 5 5 5 5 5 5 5 5 5 b b f . . . .
        . . . . . f f 1 1 1 1 1 1 1 1 1 1 f f . . . . .
        . . . . . . f b 1 1 1 1 1 1 1 1 b f . . . . . .
        . . . . . . . f 1 1 1 b b b 1 1 f . . . . . . .
        . . . . f f . f 1 1 1 1 1 1 1 1 f . . . . . . .
        . . . f b b f f f 1 1 1 1 1 1 f . . . . . . . .
        . . . . f b b b b 3 3 3 3 3 3 3 f f f . . . . .
        . . . f f 3 3 3 b b b 3 3 3 3 3 3 3 3 f f . . .
        . . f 3 3 3 3 3 3 3 3 b b b 3 3 3 3 3 3 3 f . .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 b b b 3 3 3 3 3 f .
        f c c c c c c c c c c c c c c c b b b b c c c f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . a a a a a a a a a a a a a a . . . . .
        . . . . a 1 1 1 1 1 1 1 1 1 1 1 1 1 1 a . . . .
        . . . . a 1 1 1 1 1 1 1 1 1 1 1 1 1 1 a . . . .
        . . . . a f f f f f f f f f f f f f f a . . . .
        . . . . a f f f f f f f f f f f f f f a . . . .
        . . . a f f f f f f f f f f f f f f f f a . . .
        . . . a f f f f f f f f f f f f f f f f a . . .
        . . . a f f f b b b b b b b b b b f f f a . . .
        . . . a f f f b f f f b b b f f f f f f a . . .
        . . . a f f f b b b b b b b b b b f f f a . . .
        . . . a f f f b b 1 f b b b f 1 b f f f a . . .
        . . . a f f f b b 1 f b b b f 1 b f f f a . . .
        . . . a f f f b b b b b b b b b b f f f a . . .
        . . . a f f f b b b b b c b b b c f f f a . . .
        . . . a f f f b b b b b b b b b c f f f a . . .
        . . . a f f f f b b b 3 3 3 b c f f f f a . . .
        . . . a f f f f f f b b b c f f f f f f a . . .
        . . . a f f f f f f f f f f f f f f f f a . . .
        . . . . a f f f f f f f f f f f f f f a . . . .
        . . . a a d d d d 1 1 1 1 1 1 d d d d a a . . .
        . . a d d d d d d d d d d d d d d d d d d a . .
        . a d d d d d d d d d d d d d d d d d d d d a .
        a e e e e e e e e e e e e e e e e e e e e e e a
    `
    ]
    const SURV: Image[] = [
    img`
        . . . 4 4 4 4 . . .
        . . . 4 4 4 4 . . .
        . . . 5 f 5 f . . .
        . . . 5 5 5 5 . . .
        . . d d d d d d . .
        . 5 d d d d d d 5 .
        . . d d d d d d . .
        . . d d d d d d . .
        . . d d . . d d . .
        . . d d . . d d . .
    `,
    img`
        . . . 8 8 8 8 . . .
        . . . 8 8 8 8 . . .
        . . . 5 f 5 f . . .
        . . . 5 5 5 5 . . .
        . . 3 3 3 3 3 3 . .
        . 5 3 3 3 3 3 3 5 .
        . . 3 3 3 3 3 3 . .
        . . 3 3 3 3 3 3 . .
        . . d d . . d d . .
        . . d d . . d d . .
    `,
    img`
        . . . f f f f . . .
        . . . f f f f . . .
        . . . 5 f 5 f . . .
        . . . 5 5 5 5 . . .
        . . 1 1 1 1 1 1 . .
        . 5 1 1 1 1 1 1 5 .
        . . 1 1 1 1 1 1 . .
        . . 1 1 1 1 1 1 . .
        . . d d . . d d . .
        . . d d . . d d . .
    `
    ]

    // ---- story: Dr. Hale's radio, pilot June, and three survivors to save ----
    const NAMES = ["SAM", "DR. HALE", "JUNE", "LILY", "WALT", "PRIYA", "HALE?"]
    const SV_NIGHT = [3, 6, 9]          // survivors call for help on these nights
    const SV_TIME = 55
    let faces: Image[] = []
    let svK = -1                        // survivor waiting for you (0 Lily, 1 Walt, 2 Priya)
    let svX = 0
    let svY = 0
    let svT = 0
    let rescued = 0                     // bits
    let lost = 0
    let infWarn = false
    function story(lines: string[], done: () => void) { OS.story(lines, NAMES, faces, [15, 3, 1, 4], done, null) }

    function nightLines(): string[] {
        if (wave == 1) return [
            "1:(RADIO) ...IS ANYONE OUT THERE? THIS IS DR. HALE, ST. AGNES RESEARCH LAB.",
            "1:THE INFECTION SPREADS THROUGH BITES. IF YOU'RE BITTEN, YOU HAVE HOURS, NOT DAYS.",
            "0:I HEAR YOU, DOC. I'M IN THE OLD TOWN. THEY'RE EVERYWHERE.",
            "1:A RESCUE HELICOPTER IS COMING. TEN NIGHTS. YOU MUST SURVIVE TEN NIGHTS.",
            "0:TEN NIGHTS... GREAT."]
        if (wave == 2) return [
            "2:(RADIO) THIS IS JUNE, PILOT OF RESCUE ONE. I HEAR YOU'RE DOWN THERE.",
            "2:I CAN'T LAND UNTIL THE STORM CLEARS. KEEP YOUR LIGHT CHARGED - THEY HATE IT.",
            "0:COPY THAT. HURRY, JUNE."]
        if (wave == 3) return [
            "3:(RADIO, SOBBING) HELP! SOMEBODY! I'M HIDING IN A CAR... THEY'RE ALL AROUND ME!",
            "0:HOLD ON, KID. I'M COMING. STAY QUIET AND STAY DOWN.",
            "3:PLEASE HURRY... THEY'RE SCRATCHING AT THE WINDOWS..."]
        if (wave == 4) return [
            "1:THE CRAWLERS... I'M SORRY. THEY WERE MY PATIENTS. WE CALLED IT PROJECT LAZARUS.",
            "1:WE WANTED TO BRING THE DYING BACK. WE BROUGHT BACK SOMETHING ELSE.",
            "0:YOU DID THIS?!",
            "1:AND I'M TRYING TO UNDO IT. FIND ANTIDOTES. THEY SLOW THE CHANGE."]
        if (wave == 5) return [
            "1:LISTEN. MARCUS, MY ASSISTANT... HE WAS THE FIRST. HE'S... BIGGER NOW.",
            "1:HE FOLLOWS YOUR RADIO SIGNAL. DON'T LET HIM CORNER YOU.",
            "0:WHY DOES EVERYTHING IN THIS CITY WANT ME?"]
        if (wave == 6) return [
            "4:(RADIO) NAME'S WALT. GOT A SHOTGUN, A BAD HIP, AND I'M PINNED IN THE STORE.",
            "0:STAY PUT, WALT. I'M ON MY WAY.",
            "4:DON'T DAWDLE, SON. I'VE ONLY GOT TWO SHELLS LEFT."]
        if (wave == 7) return [
            "2:STORM'S CLEARING, BUT A FOG IS ROLLING IN. YOUR LIGHT WILL DIE FASTER TONIGHT.",
            "2:AND SOMETHING'S WRONG WITH HALE. HE STOPPED ANSWERING.",
            "0:KEEP TRYING HIM, JUNE."]
        if (wave == 8) return [
            "1:(STATIC) ...BITTEN... MY ARM... I DON'T HAVE MUCH TIME...",
            "1:THE CURE NOTES... I SENT THEM WITH A NURSE. PRIYA. FIND HER. SAVE HER.",
            "0:DOC? DOC! STAY WITH ME!",
            "6:(A LONG, WET BREATH... THEN NOTHING)"]
        if (wave == 9) return [
            "5:(RADIO) THIS IS PRIYA, FROM ST. AGNES. DR. HALE SENT ME. I HAVE HIS NOTES!",
            "0:WHERE ARE YOU?",
            "5:BY THE OLD CHURCH. HURRY - THE BIG ONES ARE CLOSE!"]
        if (wave == 10) return [
            "2:LAST NIGHT, SURVIVOR. AT DAWN I LAND ON THE PAD. BE THERE.",
            "6:(A BROKEN VOICE ON YOUR RADIO) ...COMING... TO THE... LIGHT...",
            "0:THAT WAS HALE. HE'S ONE OF THEM NOW. AND HE'S COMING FOR ME."]
        return []
    }
    function survivorSpot() {
        const i = freeSpotFar(70)
        if (i < 0) return
        svK = SV_NIGHT.indexOf(wave)
        svX = (i % MW) * TS + 4
        svY = Math.idiv(i, MW) * TS + 4
        svT = SV_TIME
        say(NAMES[svK + 3] + " NEEDS HELP - FOLLOW THE WHITE ARROW")
    }
    function endLines(): string[] {
        const n = (rescued & 1) + ((rescued >> 1) & 1) + ((rescued >> 2) & 1)
        const l = ["2:GOT YOU! HOLD ON TIGHT - WE'RE LIFTING OFF!"]
        if (n == 3) { l.push("3:YOU CAME BACK FOR ALL OF US..."); l.push("4:NOT BAD, SON. NOT BAD AT ALL.") }
        else if (n > 0) l.push("2:WE SAVED WHO WE COULD. IT'LL HAVE TO BE ENOUGH.")
        else l.push("0:I COULDN'T SAVE ANYONE. JUST ME.")
        if (rescued & 4) { l.push("5:HALE'S NOTES ARE SAFE. WITH THESE, WE CAN MAKE A CURE."); l.push("2:THEN THE CITY CAN COME BACK. ONE DAY.") }
        else { l.push("2:WITHOUT HALE'S NOTES THERE'S NO CURE. THE NIGHT ISN'T OVER..."); l.push("0:IT NEVER WILL BE.") }
        return l
    }

    // ---- zombie art (generated by art/zombie_mobs.py): [kind][frame] ----
    const Z_ART: Image[][] = [
    [
    img`
        . . . . . f 6 6 1 f . . . f
        f . . . f 6 6 6 6 1 f . f 3
        3 f . f 6 f 2 6 2 f . . f 7
        7 f f f 7 f f 6 f f . f 7 f
        f 7 6 f f 6 6 6 7 f f 7 f .
        . f 7 7 e e 1 f 1 d 7 f . .
        . . f f 7 1 e 1 e 7 f . . .
        . . . f e 1 e 1 e d f . . .
        . . . f e 1 e 1 2 d f . . .
        . . . f e 1 e 1 e 3 f . . .
        . . . f 2 e d d e d f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `,
    img`
        f . . . . f 6 6 1 f . . . .
        3 f . . f 6 6 6 6 1 f . . f
        7 f . f 6 f 2 6 2 f . . f 3
        f 7 f f 7 f f 6 f f . f f 7
        . f 7 f f 6 6 6 7 f f 6 7 f
        . . f 7 e e 1 f 1 d 7 7 f .
        . . . f 7 1 e 1 e 7 f f . .
        . . . f e 1 e 1 e d f . . .
        . . . f e 1 e 1 2 d f . . .
        . . . f e 1 e 1 e 3 f . . .
        . . . f 2 e d d e d f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `
    ],
    [
    img`
        . . . . . . f f f . . . . .
        . . . . . f 5 5 1 f . . . f
        f . . . f 5 5 5 5 1 f . f 3
        3 f . f 5 f 2 5 2 f . . f b
        b f f f b f f 5 f f . f b f
        f b 5 f f 5 5 5 b f f b f .
        . f b b 3 3 1 f 1 c b f . .
        . . f f b 1 3 1 3 b f . . .
        . . . f 3 1 3 1 3 c f . . .
        . . . f 3 1 3 1 2 c f . . .
        . . . f 3 1 3 1 3 3 f . . .
        . . . f 2 3 c c 3 c f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `,
    img`
        . . . . . . f f f . . . . .
        f . . . . f 5 5 1 f . . . .
        3 f . . f 5 5 5 5 1 f . . f
        b f . f 5 f 2 5 2 f . . f 3
        f b f f b f f 5 f f . f f b
        . f b f f 5 5 5 b f f 5 b f
        . . f b 3 3 1 f 1 c b b f .
        . . . f b 1 3 1 3 b f f . .
        . . . f 3 1 3 1 3 c f . . .
        . . . f 3 1 3 1 2 c f . . .
        . . . f 3 1 3 1 3 3 f . . .
        . . . f 2 3 c c 3 c f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `
    ],
    [
    img`
        . . . . . . f f . . . . . .
        . . . . . f 6 6 f f . . . f
        f . . . f 6 6 6 1 1 f . f 1
        1 f . . . f 2 6 2 f . f f 7
        7 6 f f . f f 6 f f f 6 7 f
        f 7 7 6 f 6 6 6 6 f 7 7 f .
        . f f 7 7 c 1 f 1 7 f f . .
        . . . f c 1 1 1 1 c f . . .
        . . . f c c c c c c f . . .
        . . . f c c c c c c f . . .
        . . . . f f 3 f 2 f . . . .
        . . . . . f 3 f 2 f . . . .
        . . . . f 3 f 3 f 2 f . . .
        . . . . f 3 f f f 2 f . . .
    `,
    img`
        . . . . . . f f . . . . . .
        f . . . . f 6 6 f f . . . .
        1 f . . f 6 6 6 1 1 f . . f
        7 f f . . f 2 6 2 f . . f 1
        f 7 6 f . f f 6 f f f f 6 7
        . f 7 7 f 6 6 6 6 f 6 7 7 f
        . . f f 7 c 1 f 1 6 7 f f .
        . . . f c 1 1 1 1 c f . . .
        . . . f c c c c c c f . . .
        . . . f c c c c c c f . . .
        . . . . f f 3 f 2 f . . . .
        . . . . . f 3 f 2 f . . . .
        . . . . f 3 f 3 f 2 f . . .
        . . . . f 3 f f f 2 f . . .
    `
    ],
    [
    img`
        . . . . . f 6 6 1 f . . . .
        . . . . f 6 6 6 6 1 f . . .
        . . . f 6 f 2 6 2 f . . . .
        . . . f 6 f f 6 f f . . . f
        f . . f 6 6 6 6 6 6 f . f 7
        7 f f 6 6 6 4 4 4 6 7 f 7 f
        f 7 6 6 6 6 4 6 4 6 6 7 7 f
        . f 6 6 4 6 6 6 6 6 6 7 f .
        . f 6 6 6 6 6 6 6 6 7 7 f .
        . f 7 6 6 6 6 6 6 4 7 7 f .
        . . f 7 6 7 4 6 6 7 7 f . .
        . . . f 7 7 7 7 7 7 f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `,
    img`
        . . . . . f 6 6 1 f . . . .
        . . . . f 6 6 6 6 1 f . . .
        . . . f 6 f 2 6 2 f . . . .
        f . . f 6 f f 6 f f . . . .
        7 f . f 6 6 6 6 6 6 f . . f
        f 6 f 6 6 6 4 4 4 6 7 f f 7
        f 7 6 6 6 6 4 6 4 6 6 7 7 f
        . f 6 6 4 6 6 6 6 6 6 7 f .
        . f 6 6 6 6 6 6 6 6 7 7 f .
        . f 7 6 6 6 6 6 6 4 7 7 f .
        . . f 7 6 7 4 6 6 7 7 f . .
        . . . f 7 7 7 7 7 7 f . . .
        . . . f d d f f d d f . . .
        . . . f d d f f d d f . . .
    `
    ],
    [
    img`
        . . . . . f 8 8 8 1 f . . . . .
        . . . . . f 8 8 8 8 1 f . . . .
        . . . . f 8 f 2 8 2 f . . . . .
        . . . . f 9 f f 8 f f . . . . .
        f f f f f f 8 8 8 8 f f f f f f
        8 8 8 8 8 8 8 1 f 1 8 8 8 8 8 9
        8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 8 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 2 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 8 8 8 8 8 9
        8 8 8 8 1 8 1 8 8 8 8 3 8 8 8 9
        8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 9
        9 9 9 2 9 9 9 9 9 9 9 9 9 9 9 9
        9 9 9 f d d d f f d d d f f f f
        f f f f d d d f f d d d f . . .
        . . . f d d d f f d d d f . . .
    `,
    img`
        . . . . . f 8 8 8 1 f . . . . .
        . . . . . f 8 8 8 8 1 f . . . .
        . . . . f 8 f 2 8 2 f . . . . .
        . . . . f 9 f f 8 f f . . . . .
        f f f f f f 8 8 8 8 f f f f f f
        8 8 8 8 8 8 8 1 f 1 8 8 8 8 8 9
        8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 8 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 2 8 8 8 8 9
        8 8 8 9 1 9 1 8 8 8 8 8 8 8 8 9
        8 8 8 8 1 8 1 8 8 8 8 3 8 8 8 9
        9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 9
        9 9 9 2 9 9 9 9 9 9 9 9 9 9 9 9
        f f f f d d d f f d d d f 9 9 9
        . . . f d d d f f d d d f f f f
        . . . f d d d f f d d d f . . .
    `
    ],
    [
    img`
        . . . . . . . . f 6 6 6 1 f . . . . . . . .
        . . . . . . . . f 6 6 6 6 1 f . . . . . f f
        . . . . . . . f 6 f 2 6 2 f . . . . . f 6 7
        f . . . . . . f 6 f f 6 f f . . . . f 6 6 7
        6 f . . . . f f 6 6 6 6 6 6 f f . . f 6 6 7
        6 6 f . f f 6 6 6 6 1 f 1 6 6 6 f f 6 6 7 f
        6 6 7 f 6 6 6 6 6 6 6 6 6 6 6 6 6 7 6 6 7 f
        7 6 6 f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 7 f .
        f 7 6 6 6 6 6 6 7 3 3 3 3 6 6 6 6 6 6 7 f .
        . f 6 6 4 6 6 7 3 1 3 1 3 1 6 6 6 6 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 4 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        f 7 7 6 6 6 6 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        7 7 7 7 6 6 6 6 3 3 3 3 3 3 6 6 6 7 7 7 f .
        7 7 7 7 6 6 6 6 6 1 3 1 3 1 6 6 7 7 7 7 7 f
        7 7 f f 7 7 4 6 6 6 6 6 6 6 6 7 4 7 f 7 7 f
        7 7 f f 7 7 7 7 6 6 6 6 6 7 7 7 7 7 f 7 7 f
        7 f . . f f 7 7 7 7 7 7 7 7 7 7 f f f 7 7 7
        f . . . . f d d d 7 7 7 7 d d d f . . f 7 7
        . . . . . f d d d f f f f d d d f . . f 7 7
        . . . . . f d d d f . . f d d d f . . . f f
    `,
    img`
        . . . . . . . . f 6 6 6 1 f . . . . . . . .
        f . . . . . . . f 6 6 6 6 1 f . . . . . . .
        6 f . . . . . f 6 f 2 6 2 f . . . . . . . .
        6 7 f . . . . f 6 f f 6 f f . . . . . . f f
        6 6 f . . . f f 6 6 6 6 6 6 f f . . . f 6 7
        6 6 7 f f f 6 6 6 6 1 f 1 6 6 6 f f f 6 6 7
        7 6 6 f 6 6 6 6 6 6 6 6 6 6 6 6 6 7 6 6 7 f
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 7 f
        f 7 6 6 6 6 6 6 7 3 3 3 3 6 6 6 6 6 6 7 f .
        . f 6 6 4 6 6 7 3 1 3 1 3 1 6 6 6 6 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 4 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        . f 6 6 6 6 7 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        f 7 7 6 6 6 6 3 3 2 2 2 2 3 3 6 6 7 7 7 f .
        f 7 7 7 6 6 6 6 3 3 3 3 3 3 6 6 6 7 7 7 7 f
        7 7 7 7 6 6 6 6 6 1 3 1 3 1 6 6 7 7 7 7 7 f
        7 7 f f 7 7 4 6 6 6 6 6 6 6 6 7 4 7 f 7 7 7
        7 7 f f 7 7 7 7 6 6 6 6 6 7 7 7 7 7 f 7 7 7
        7 7 f . f f 7 7 7 7 7 7 7 7 7 7 f f . f 7 7
        7 f . . . f d d d 7 7 7 7 d d d f . . . f f
        7 f . . . f d d d f f f f d d d f . . . . .
        f . . . . f d d d f . . f d d d f . . . . .
    `
    ]
    ]
    // ---- map tiles 8 x 8 (generated by art/zombie_mobs.py), in T_* order ----
    const TILE_ART: Image[] = [
    img`
        7 7 7 7 7 7 7 7
        7 6 7 7 7 7 6 7
        7 c 7 7 7 7 7 7
        7 7 7 7 7 6 7 7
        7 7 6 7 7 7 7 7
        7 7 7 7 7 7 c 7
        6 7 7 7 7 7 7 7
        7 7 7 7 7 7 6 7
    `,
    img`
        9 9 9 9 9 9 9 9
        9 9 9 9 9 a 9 9
        9 a 9 9 9 9 9 9
        9 9 9 9 9 9 a 9
        9 9 a 9 9 9 9 9
        9 9 9 a 9 9 9 9
        9 9 9 9 9 9 8 9
        a 9 9 9 9 9 9 9
    `,
    img`
        c b b b b b b b
        b b b b b b b b
        b b b b b b c b
        c c c c c c c c
        b b b b c b b b
        b b 3 3 b b b b
        b b 3 b b b b b
        c c c c c c c c
    `,
    img`
        9 8 8 8 8 8 8 8
        9 8 8 8 8 8 8 8
        9 8 8 8 8 8 9 8
        9 8 8 8 8 8 8 8
        9 9 9 9 9 9 9 9
        9 8 8 8 8 8 8 8
        9 8 9 8 8 8 8 8
        9 8 8 8 8 8 8 8
    `,
    img`
        9 9 9 9 9 9 9 9
        9 9 9 a 9 9 9 9
        9 9 9 9 9 9 9 9
        4 4 4 4 4 9 9 9
        4 4 4 4 4 9 9 9
        9 9 9 9 9 9 9 9
        9 9 9 9 a 9 9 9
        9 9 9 9 9 9 9 9
    `,
    img`
        c 3 3 a c 3 3 a
        3 c 3 a 3 c 3 a
        a a a a a a a a
        3 a c 3 3 a c 3
        3 a 3 c 3 a 3 c
        a a a a a a a a
        c 3 3 a c 3 2 a
        3 c 3 a 3 c 3 a
    `,
    img`
        f f f f f f f f
        a 3 3 3 3 3 3 a
        a 3 e e e e 3 a
        a 3 e d e e 3 a
        a 3 e e e e 3 a
        a 3 d d d d 3 a
        a 3 3 3 2 3 3 a
        f f f f f f f f
    `,
    img`
        a 7 7 6 6 7 a a
        7 7 6 6 6 6 7 a
        7 6 c 6 6 6 6 7
        6 6 6 6 c 6 6 6
        7 6 6 6 6 6 c 7
        7 6 6 6 6 6 6 7
        a 7 6 6 6 6 7 a
        a a 7 7 7 7 a a
    `,
    img`
        c c c c c c c c
        c b b b b b b c
        c b c b b c b c
        c b b c c b b c
        c b b c c b b c
        c b c b b c b c
        c b b b b b b c
        c c c c c c c c
    `,
    img`
        9 9 9 9 9 9 9 9
        a a a a a a a a
        9 a 9 9 a 9 9 a
        9 9 9 9 9 9 9 9
        a a a a a a a a
        9 9 a 9 9 a 9 9
        9 9 9 9 9 9 8 9
        a a a a a a a a
    `
    ]

    class Zed {
        x: number
        y: number
        hp: number
        kind: number
        speed: number
        atkCd: number
        anim: number
        hitT: number
        alive: boolean
        constructor() {
            this.x = 0; this.y = 0; this.hp = 1; this.kind = 0; this.speed = 10; this.atkCd = 0
            this.anim = 0; this.hitT = 0; this.alive = true
        }
    }
    class Pick {
        x: number
        y: number
        kind: number      // 0 ammo, 1 medkit, 2 shells, 3 antidote, 4 battery, 5 supply crate
        life: number
        constructor(x: number, y: number, k: number) { this.x = x; this.y = y; this.kind = k; this.life = k == 5 ? 9999 : 18 }
    }
    class Spark {
        x: number
        y: number
        vx: number
        vy: number
        life: number
        c: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0; this.c = 2 }
    }

    let map: Buffer = null
    let solid: Buffer = null
    let flow: Buffer = null
    let queue: number[] = []
    let tileImg: Image[] = []      // [type*3 + light]
    let zImg: Image[][] = []       // [kind][frame*3 + light]
    let plImg: Image[] = []        // up, left, down, right
    let pickImg: Image[] = []
    let splat: Image = null
    let zeds: Zed[] = []
    let picks: Pick[] = []
    let fx: Spark[] = []
    let acid: Spark[] = []
    let decX: number[] = []
    let decY: number[] = []
    let decN = 0

    // player
    let px = 0
    let py = 0
    let fxDir = 0
    let fyDir = 1
    let hp = 100
    let infect = 0
    let battery = 100
    let mag = 12
    let reserve = 36
    let shells = 0
    let sgMag = 0
    let hasSG = false
    let weapon = 0            // 0 pistol, 1 shotgun
    let fireCd = 0
    let reloadT = 0
    let hurtT = 0
    let flashT = 0
    let tracerT = 0
    let trX: number[] = [0, 0, 0, 0, 0]
    let trY: number[] = [0, 0, 0, 0, 0]
    let trN = 1
    let walkT = 0
    let bHeld = 0
    let bDone = false
    // game
    let seed = 1
    let rng = 1
    let wave = 0
    let toSpawn = 0
    let grabT = 0           // a zombie has hold of you
    let hordeAt = 0         // from night 4: when this many are left to spawn, a horde of runners breaks in
    let hordeN = 0
    let spawnT = 0
    let breakT = 0
    let kills = 0
    let bannerT = 0
    let flowT = 0
    let beatT = 0
    let beat2 = 0
    let flicker = 1
    let dead = false
    let won = false
    let deadT = 0
    let deathMsg = ""
    let score = 0
    let best = 0
    let isNew = false
    let camX = 0
    let camY = 0
    let crateX = -1
    let crateY = -1
    let lzX = 0
    let lzY = 0
    let extractT = -1         // >= 0 during the helicopter escape
    let msg = ""
    let msgT = 0
    let last = 0
    let waveSnap: number[] = []

    // ---------- seeded random (so a saved town is rebuilt identically) ----------
    function rnd(): number {
        rng = (rng * 1103515245 + 12345) & 0x7fffffff
        return (rng >> 8) / 8388608
    }
    function rint(a: number, b: number): number {
        return a + Math.floor(rnd() * (b - a + 1))
    }

    // ---------- assets ----------
    function shadeImg(src: Image, lv: number): Image {
        const out = src.clone()
        if (lv == 0) return out
        const m = control.createBuffer(16)
        for (let i = 0; i < 16; i++) {
            let c = i
            for (let k = 0; k < lv; k++) c = DARK[c]
            m[i] = c
        }
        out.mapRect(0, 0, out.width, out.height, m)
        return out
    }


    function add3(list: Image[], src: Image) {
        for (let l = 0; l < 3; l++) list.push(shadeImg(src, l))
    }

    function buildAssets() {
        tileImg = []
        for (let k = 0; k < NT; k++) add3(tileImg, TILE_ART[k])
        // zombies: two frames each, three light levels per frame
        for (let k = 0; k < 6; k++) {
            const a: Image[] = []
            add3(a, Z_ART[k][0])
            add3(a, Z_ART[k][1])
            zImg.push(a)
        }
        plImg = [
            img`
. . . c c c c . . .
. . c c c c c c . .
. . c c c c c c . .
. . . c c c c . . .
. . b b b b b b . .
. 5 b b b b b b 5 .
. 5 b b b b b b 5 .
. . b b b b b b . .
. . d d . . d d . .
. . 9 9 . . 9 9 . .
`,
            img`
. . . c c c c . . .
. . c c c c c . . .
. . 5 5 c c c . . .
. . f 5 c c . . . .
. . . b b b . . . .
. . 5 b b b b . . .
. . 5 b b b b . . .
. . . b b b . . . .
. . . d d . d . . .
. . . 9 9 . 9 . . .
`,
            img`
. . . c c c c . . .
. . c c c c c c . .
. . c 5 5 5 5 c . .
. . . 5 f f 5 . . .
. . b b 5 5 b b . .
. 5 b b b b b b 5 .
. 5 b b b b b b 5 .
. . b b b b b b . .
. . d d . . d d . .
. . 9 9 . . 9 9 . .
`
        ]
        plImg.push(OS.flipped(plImg[1]))
        pickImg = [
            img`
. 4 4 4 .
4 1 4 1 4
4 4 4 4 4
8 8 8 8 8
`,
            img`
1 1 1 1 1
1 1 2 1 1
1 2 2 2 1
1 1 2 1 1
1 1 1 1 1
`,
            img`
2 2 2 2 2
2 b 4 b 2
2 2 2 2 2
2 b b b 2
`,
            img`
. . 1 . .
. 1 6 1 .
. 1 6 1 .
. 1 6 1 .
. . 8 . .
`,
            img`
. 8 8 8 .
8 4 4 4 8
8 4 4 4 8
8 4 4 4 8
8 8 8 8 8
`,
            img`
b b b b b b b
b 1 b b b 1 b
b b 1 b 1 b b
b b b 2 b b b
b b 1 b 1 b b
b 1 b b b 1 b
b b b b b b b
`
        ]
        splat = img`
. 3 . 3 .
3 3 2 3 3
. 3 2 3 .
3 3 . 3 3
`
        for (let i = 0; i < MW * MH; i++) queue.push(0)
        for (let i = 0; i < 48; i++) fx.push(new Spark())
        for (let i = 0; i < 8; i++) acid.push(new Spark())
        for (let i = 0; i < 24; i++) { decX.push(0); decY.push(0) }
    }

    // ---------- world ----------
    function setT(x: number, y: number, t: number) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return
        map[y * MW + x] = t
    }
    function tileT(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return T_WALL
        return map[y * MW + x]
    }
    function isSolidT(t: number): boolean {
        return t >= T_WALL
    }
    function solidPx(x: number, y: number): boolean {
        const tx = Math.floor(x / TS)
        const ty = Math.floor(y / TS)
        if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true
        return solid[ty * MW + tx] != 0
    }
    function freeAt(x: number, y: number, r: number): boolean {
        return !solidPx(x - r, y - r) && !solidPx(x + r, y - r) && !solidPx(x - r, y + r) && !solidPx(x + r, y + r)
    }

    function buildMap() {
        rng = seed
        map = Buffer.create(MW * MH)
        solid = Buffer.create(MW * MH)
        flow = Buffer.create(MW * MH)
        map.fill(T_GRASS)
        const roadsX = [10, 20, 30]
        const roadsY = [8, 15, 22]
        for (const rx of roadsX) for (let y = 0; y < MH; y++) {
            setT(rx - 1, y, T_WALK); setT(rx + 2, y, T_WALK)
        }
        for (const ry of roadsY) for (let x = 0; x < MW; x++) {
            setT(x, ry - 1, T_WALK); setT(x, ry + 2, T_WALK)
        }
        for (const rx of roadsX) for (let y = 0; y < MH; y++) { setT(rx, y, T_ROAD); setT(rx + 1, y, T_ROAD) }
        for (const ry of roadsY) for (let x = 0; x < MW; x++) {
            setT(x, ry, (x % 4) < 2 ? T_LINE : T_ROAD); setT(x, ry + 1, T_ROAD)
        }
        // buildings: brick walls with a dark roof, some hollow with doors
        const bx = [1, 13, 23, 33]
        const bxe = [8, 18, 28, 38]
        const by = [1, 11, 18, 25]
        const bye = [6, 13, 20, 28]
        for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
                if (rnd() < 0.25) continue
                const w = rint(4, bxe[i] - bx[i])
                const h = rint(3, bye[j] - by[j])
                const x0 = bx[i] + rint(0, bxe[i] - bx[i] - w + 1)
                const y0 = by[j] + rint(0, bye[j] - by[j] - h + 1)
                const hollow = w >= 5 && h >= 4 && rnd() < 0.6
                for (let y = y0; y < y0 + h; y++)
                    for (let x = x0; x < x0 + w; x++) {
                        const edge = x == x0 || y == y0 || x == x0 + w - 1 || y == y0 + h - 1
                        setT(x, y, hollow ? (edge ? T_WALL : T_FLOOR) : (y == y0 + h - 1 ? T_WALL : T_ROOF))
                    }
                if (hollow) {
                    setT(x0 + (w >> 1), y0 + h - 1, T_FLOOR)
                    setT(x0, y0 + (h >> 1), T_FLOOR)
                    setT(x0 + w - 1, y0 + (h >> 1), T_FLOOR)            // doors on every side: no dead ends
                    setT(x0 + (w >> 1), y0, T_FLOOR)
                }
            }
        // wrecked cars and street clutter
        for (let k = 0; k < 5; k++) {
            if (rnd() < 0.5) { const y = roadsY[rint(0, 2)] + rint(0, 1); const x = rint(1, MW - 3); setT(x, y, T_CAR); setT(x + 1, y, T_CAR) }
            else { const x = roadsX[rint(0, 2)] + rint(0, 1); const y = rint(1, MH - 3); setT(x, y, T_CAR); setT(x, y + 1, T_CAR) }
        }
        for (let k = 0; k < 22; k++) {
            const x = rint(1, MW - 2)
            const y = rint(1, MH - 2)
            if (tileT(x, y) == T_GRASS) setT(x, y, rnd() < 0.7 ? T_TREE : T_CRATE)
        }
        for (let x = 0; x < MW; x++) { setT(x, 0, T_WALL); setT(x, MH - 1, T_WALL) }
        for (let y = 0; y < MH; y++) { setT(0, y, T_WALL); setT(MW - 1, y, T_WALL) }
        // clear the start crossroads and the helicopter pad
        for (let y = 13; y <= 18; y++) for (let x = 18; x <= 23; x++) if (isSolidT(tileT(x, y))) setT(x, y, T_ROAD)
        const corner = rint(0, 3)
        const lx = corner & 1 ? 30 : 10
        const ly = corner & 2 ? 22 : 8
        for (let y = ly - 1; y <= ly + 2; y++) for (let x = lx - 1; x <= lx + 2; x++) if (isSolidT(tileT(x, y))) setT(x, y, T_ROAD)
        lzX = lx * TS + 8
        lzY = ly * TS + 8
        for (let i = 0; i < MW * MH; i++) solid[i] = isSolidT(map[i]) ? 1 : 0
    }

    // BFS from the player's tile; every zombie reads it
    function buildFlow() {
        flow.fill(255)
        const s = Math.floor(py / TS) * MW + Math.floor(px / TS)
        flow[s] = 0
        let head = 0
        let tail = 0
        queue[tail++] = s
        while (head < tail) {
            const i = queue[head++]
            const d = flow[i] + 1
            if (d >= 250) continue
            const x = i % MW
            if (x > 0 && !solid[i - 1] && flow[i - 1] == 255) { flow[i - 1] = d; queue[tail++] = i - 1 }
            if (x < MW - 1 && !solid[i + 1] && flow[i + 1] == 255) { flow[i + 1] = d; queue[tail++] = i + 1 }
            if (i >= MW && !solid[i - MW] && flow[i - MW] == 255) { flow[i - MW] = d; queue[tail++] = i - MW }
            if (i < MW * (MH - 1) && !solid[i + MW] && flow[i + MW] == 255) { flow[i + MW] = d; queue[tail++] = i + MW }
        }
    }

    // ---------- game flow ----------
    function snapNow(): number[] {
        return [wave, hp, infect, Math.floor(battery), mag, reserve, shells, sgMag, hasSG ? 1 : 0, kills, score, seed, rescued, lost]
    }

    function reset(st: number[]) {
        seed = st ? st[11] : randint(1, 99999)
        buildMap()
        px = 20 * TS + 8
        py = 15 * TS + 8
        fxDir = 0; fyDir = 1
        hp = 100; infect = 0; battery = 100; mag = 12; reserve = 36; shells = 0; sgMag = 0; hasSG = false
        weapon = 0; kills = 0; score = 0; wave = 0
        rescued = 0; lost = 0; svK = -1; infWarn = false
        if (st) {
            wave = st[0] - 1; hp = st[1]; infect = st[2]; battery = st[3]; mag = st[4]; reserve = st[5]
            shells = st[6]; sgMag = st[7]; hasSG = st[8] == 1; kills = st[9]; score = st[10]
            if (st.length > 13) { rescued = st[12]; lost = st[13] }
        }
        fireCd = 0; reloadT = 0; hurtT = 0; flashT = 0; tracerT = 0
        toSpawn = 0; spawnT = 0; breakT = 2.5
        zeds = []; picks = []
        for (const f of fx) f.life = 0
        for (const f of acid) f.life = 0
        decN = 0
        crateX = -1
        extractT = -1
        dead = false; won = false; deadT = 0; isNew = false
        best = OS.hiScore(2)
        buildFlow()
    }

    function say(s: string) { msg = s; msgT = 2.5 }

    function startWave() {
        wave++
        waveSnap = snapNow()
        waveSnap[0] = wave
        OS.saveLabel = "NIGHT " + wave
        if (wave > 1) OS.save(true)
        toSpawn = 5 + wave * 3 + (wave == 5 || wave == 10 ? 1 : 0)
        hordeAt = wave >= 4 ? toSpawn >> 1 : 0
        hordeN = 0
        if (wave == 8 || wave == 9) say("BLACKOUT - THE STREETLIGHTS ARE DEAD")
        spawnT = 0.5
        bannerT = 2.4
        music.siren.play()
        svK = -1
        story(nightLines(), SV_NIGHT.indexOf(wave) >= 0 ? survivorSpot : null)
        if (wave == 3) say("RUNNERS ARE OUT")
        else if (wave == 4) say("WATCH FOR CRAWLERS")
        else if (wave == 5) say("SOMETHING BIG IS COMING")
        else if (wave == 6) say("SPITTERS! DODGE THE ACID")
        else if (wave == 8) say("TANKS IN THE STREETS")
    }

    function pickKind(): number {
        if (toSpawn == 1 && (wave == 5 || wave == 10)) return Z_BOSS
        const r = rnd()
        if (wave >= 8 && r < 0.08) return Z_TANK
        if (wave >= 6 && r < 0.2) return Z_SPIT
        if (wave >= 4 && r < 0.32) return Z_CRAWL
        if (wave >= 3 && r < 0.5) return Z_RUN
        return Z_WALK
    }

    function spawnZed() {
        for (let tries = 0; tries < 30; tries++) {
            const x = randint(1, MW - 2)
            const y = randint(1, MH - 2)
            const i = y * MW + x
            if (solid[i] || flow[i] == 255) continue
            const wx = x * TS + 4
            const wy = y * TS + 4
            if ((wx - px) * (wx - px) + (wy - py) * (wy - py) < 100 * 100) continue
            const z = new Zed()
            z.x = wx; z.y = wy
            z.kind = hordeN > 0 ? Z_RUN : pickKind()
            if (hordeN > 0) hordeN--
            const w2 = wave >> 1
            const k = z.kind
            z.hp = k == Z_WALK ? 2 + w2 : (k == Z_RUN ? 1 + (wave >> 2) : (k == Z_CRAWL ? 1 + (wave >> 2) :
                (k == Z_SPIT ? 3 + w2 : (k == Z_TANK ? 12 + wave : 50 + wave * 5))))
            const base = Math.min(32, 14 + wave * 1.4)
            z.speed = (k == Z_RUN ? base * 1.6 : (k == Z_CRAWL ? base * 1.2 : (k == Z_SPIT ? base * 0.7 :
                (k == Z_TANK ? base * 0.6 : (k == Z_BOSS ? base * 0.8 : base))))) + Math.random() * 4 - 2
            z.anim = Math.random()
            z.atkCd = 1
            if (k == Z_BOSS) { say(wave >= 10 ? "DR. HALE?!" : "MARCUS - THE ABOMINATION!"); music.bigCrash.play() }
            zeds.push(z)
            toSpawn--
            return
        }
    }

    function burst(x: number, y: number, n: number, sp: number, c: number) {
        for (const f of fx) {
            if (n <= 0) break
            if (f.life > 0) continue
            const a = Math.random() * 6.28
            const v = sp * (0.4 + Math.random() * 0.6)
            f.x = x; f.y = y; f.vx = Math.cos(a) * v; f.vy = Math.sin(a) * v; f.life = 0.35 + Math.random() * 0.3; f.c = c
            n--
        }
    }

    function decal(x: number, y: number) {
        const i = decN % 24
        decX[i] = Math.floor(x) - 2
        decY[i] = Math.floor(y) - 2
        decN++
    }

    function hitZed(z: Zed, dmg: number, kx: number, ky: number) {
        z.hp -= dmg
        z.hitT = 0.1
        const kb = z.kind >= Z_TANK ? 0.5 : 3
        const nx = z.x + kx * kb
        const ny = z.y + ky * kb
        if (freeAt(nx, ny, Z_R[z.kind])) { z.x = nx; z.y = ny }
        burst(z.x, z.y, 4, 30, 2)
        if (z.hp <= 0) {
            z.alive = false
            kills++
            score += Z_PTS[z.kind]
            burst(z.x, z.y, z.kind == Z_BOSS ? 20 : 8, 45, z.kind == Z_SPIT ? 4 : 2)
            decal(z.x, z.y)
            if (z.kind == Z_BOSS) {
                picks.push(new Pick(z.x, z.y, 3))
                picks.push(new Pick(z.x + 6, z.y, 1))
                picks.push(new Pick(z.x - 6, z.y, 2))
                music.powerUp.play()
            } else {
                const r = Math.random()
                if (r < 0.22) picks.push(new Pick(z.x, z.y, 0))
                else if (r < 0.3) picks.push(new Pick(z.x, z.y, 1))
                else if (r < 0.36 && hasSG) picks.push(new Pick(z.x, z.y, 2))
                else if (r < 0.41) picks.push(new Pick(z.x, z.y, 4))
                else if (r < 0.44) picks.push(new Pick(z.x, z.y, 3))
            }
            OS.blip(120, 80)
        }
    }

    // wall distance along a unit ray (2px steps)
    function wallDist(ox: number, oy: number, dx: number, dy: number, max: number): number {
        for (let d = 0; d < max; d += 2) if (solidPx(ox + dx * d, oy + dy * d)) return d
        return max
    }

    function ray(dx: number, dy: number, range: number, dmg: number, slot: number) {
        const wd = wallDist(px, py, dx, dy, range)
        let bz: Zed = null
        let bestD = wd
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            const along = rx * dx + ry * dy
            if (along <= 0 || along >= bestD) continue
            const perp = rx * dy - ry * dx
            const r = Z_R[z.kind] + 2
            if (perp * perp < r * r) { bz = z; bestD = along }
        }
        trX[slot] = px + dx * bestD
        trY[slot] = py + dy * bestD
        if (bz) hitZed(bz, dmg, dx, dy)
        else burst(trX[slot], trY[slot], 2, 20, 8)
    }

    function shoot() {
        if (weapon == 1) {
            const a0 = Math.atan2(fyDir, fxDir)
            for (let k = 0; k < 5; k++) {
                const a = a0 + (k - 2) * 0.12 + (Math.random() - 0.5) * 0.06
                ray(Math.cos(a), Math.sin(a), 80, 1, k)
            }
            trN = 5
            music.bigCrash.play()
        } else {
            ray(fxDir, fyDir, 150, 1, 0)
            trN = 1
            music.pewPew.play()
        }
        tracerT = 0.06
        flashT = 0.08
    }

    function melee() {
        let any = false
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            if (rx * rx + ry * ry < 14 * 14 && rx * fxDir + ry * fyDir > -2) { hitZed(z, 1, fxDir * 2, fyDir * 2); any = true }
        }
        OS.blip(any ? 200 : 90, 50)
    }

    function magCap(): number { return weapon == 1 ? 6 : 12 }
    function curMag(): number { return weapon == 1 ? sgMag : mag }
    function curRes(): number { return weapon == 1 ? shells : reserve }

    function startReload() {
        if (reloadT > 0 || curMag() >= magCap() || curRes() <= 0) return
        reloadT = weapon == 1 ? 1.4 : 1.1
        OS.blip(300, 40)
    }

    function finishReload() {
        if (weapon == 1) {
            const n = Math.min(6 - sgMag, shells); sgMag += n; shells -= n
        } else {
            const n = Math.min(12 - mag, reserve); mag += n; reserve -= n
        }
        OS.blip(500, 40)
    }

    function die(why: string) {
        if (dead) return
        dead = true
        deathMsg = why
        isNew = OS.submitScore(2, score)
        best = OS.hiScore(2)
        music.wawawawaa.play()
    }

    function hurt(dmg: number, inf: number) {
        hp -= dmg
        infect = Math.min(100, infect + inf)
        hurtT = 0.3
        music.zapped.play()
        if (infect >= 100) { infect = 100; die("YOU TURNED") }
        else if (hp <= 0) { hp = 0; die("YOU DIED") }
    }

    function freeSpotFar(minD: number): number {
        for (let tries = 0; tries < 60; tries++) {
            const x = randint(2, MW - 3)
            const y = randint(2, MH - 3)
            const i = y * MW + x
            if (solid[i] || flow[i] == 255) continue
            const wx = x * TS + 4
            const wy = y * TS + 4
            if ((wx - px) * (wx - px) + (wy - py) * (wy - py) > minD * minD) return i
        }
        return -1
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (dead || won) { deadT += dt; return }

        // ----- player -----
        let mx = 0
        let my = 0
        if (grabT > 0) grabT -= dt
        if (controller.left.isPressed()) mx -= 1
        if (controller.right.isPressed()) mx += 1
        if (controller.up.isPressed()) my -= 1
        if (controller.down.isPressed()) my += 1
        if (mx != 0 || my != 0) {
            const inv = (mx != 0 && my != 0) ? 0.7071 : 1
            fxDir = mx * inv
            fyDir = my * inv
            const sp = (46 - infect * 0.12) * dt * (grabT > 0 ? 0.4 : 1)
            const nx = px + fxDir * sp
            const ny = py + fyDir * sp
            // blocked on one axis: slide round the corner if a step aside is free
            if (freeAt(nx, py, 3)) px = nx
            else if (my == 0) { if (freeAt(nx, py - 3, 3)) py -= sp; else if (freeAt(nx, py + 3, 3)) py += sp }
            if (freeAt(px, ny, 3)) py = ny
            else if (mx == 0) { if (freeAt(px - 3, ny, 3)) px -= sp; else if (freeAt(px + 3, ny, 3)) px += sp }
            walkT += dt
        }

        // B: tap reload, hold swap weapon
        if (controller.B.isPressed()) {
            bHeld += dt
            if (!bDone && bHeld > 0.35) {
                bDone = true
                if (hasSG) { weapon = 1 - weapon; reloadT = 0; OS.blip(700, 40); say(weapon == 1 ? "SHOTGUN" : "PISTOL") }
            }
        } else {
            if (bHeld > 0 && !bDone) startReload()
            bHeld = 0
            bDone = false
        }

        fireCd -= dt
        if (reloadT > 0) {
            reloadT -= dt
            if (reloadT <= 0) finishReload()
        }
        if (controller.A.isPressed() && fireCd <= 0 && reloadT <= 0) {
            if (curMag() > 0) {
                if (weapon == 1) { sgMag--; fireCd = 0.6 } else { mag--; fireCd = 0.2 }
                shoot()
            } else if (curRes() > 0) startReload()
            else if (weapon == 1 && mag + reserve > 0) { weapon = 0; say("PISTOL") }
            else { melee(); fireCd = 0.4 }
        }

        // flashlight battery
        battery = Math.max(0, battery - dt * (wave == 7 ? 2.2 : 1.1))     // night 7: fog
        // past 50% the infection keeps spreading on its own
        if (infect >= 50 && !dead) {
            infect = Math.min(100, infect + dt * 0.4)
            if (!infWarn) { infWarn = true; say("THE INFECTION IS SPREADING! FIND ANTIDOTES") }
            if (infect >= 100) { die("YOU TURNED"); return }
        } else infWarn = false
        // a survivor is waiting: zombies nearby make their time run out faster
        if (svK >= 0) {
            let rate = 1
            for (const z of zeds) if (Math.abs(z.x - svX) < 16 && Math.abs(z.y - svY) < 16) rate += 1
            svT -= dt * Math.min(4, rate)
            const ddx = px - svX
            const ddy = py - svY
            if (ddx * ddx + ddy * ddy < 10 * 10) {
                const k = svK
                svK = -1
                rescued |= 1 << k
                score += 500
                if (k == 0) { battery = 100; story(["3:YOU CAME! THANK YOU! I FOUND THIS BATTERY IN THE CAR - TAKE IT!", "0:RUN FOR THE HELICOPTER PAD AND HIDE. I'LL SEE YOU THERE."], null) }
                else if (k == 1) { hasSG = true; shells = Math.min(40, shells + 14); story(["4:ABOUT TIME! HERE - TAKE MY SHOTGUN SHELLS. MY HIP CAN'T HOLD THE KICK ANYMORE.", "0:GET TO THE PAD, WALT. KEEP YOUR HEAD DOWN."], null) }
                else { infect = Math.max(0, infect - 50); hp = Math.min(100, hp + 35); story(["5:YOU'RE BITTEN - HOLD STILL. THIS ANTIDOTE WILL SLOW IT. HALE'S NOTES ARE IN MY BAG.", "0:THEN YOU'RE THE MOST IMPORTANT PERSON IN THIS CITY. GO!"], null) }
                music.powerUp.play()
            } else if (svT <= 0) {
                lost |= 1 << svK
                say(NAMES[svK + 3] + " DIDN'T MAKE IT...")
                // ...and comes back as one of them
                const z = new Zed()
                z.x = svX; z.y = svY; z.kind = Z_RUN; z.hp = 3 + (wave >> 1); z.speed = 30; z.anim = 0; z.atkCd = 1
                zeds.push(z)
                svK = -1
                music.wawawawaa.play()
            }
        }
        if (battery < 20 && msgT <= 0 && battery > 0 && Math.floor(battery) % 10 == 0) say("BATTERY LOW")

        // ----- waves -----
        if (extractT >= 0) {
            extractT -= dt
            spawnT -= dt
            if (spawnT <= 0) { if (zeds.length < 30) { toSpawn = 2; spawnZed() } spawnT = 0.7; toSpawn = 0 }
            const dx = px - lzX
            const dy = py - lzY
            if (dx * dx + dy * dy < 14 * 14) {
                won = true
                story(endLines(), null)
                score += 1500 + hp * 5
                isNew = OS.submitScore(2, score)
                best = OS.hiScore(2)
                music.powerUp.play()
                OS.clearSave()
                return
            }
            if (extractT < 0) { die("THE CHOPPER LEFT"); return }
        } else if (toSpawn > 0) {
            if (hordeAt > 0 && toSpawn <= hordeAt) {
                hordeAt = 0
                hordeN = 5 + (wave >> 1)
                toSpawn += hordeN
                say("THE HORDE IS COMING!")
                music.siren.play()
            }
            spawnT -= dt
            if (spawnT <= 0) {
                if (zeds.length < 28) spawnZed()
                spawnT = hordeN > 0 ? 0.15 : Math.max(0.35, 1.6 - wave * 0.1)
            }
        } else if (zeds.length == 0) {
            if (wave >= NIGHTS) {
                extractT = 45
                say("RUN TO THE HELICOPTER!")
                story(["2:I'M ON THE PAD! RUN! I CAN'T WAIT LONG - THEY'RE SWARMING THE ROOFTOPS!"], null)
                music.siren.play()
            } else {
                if (breakT == 4 && wave > 0 && crateX < 0) {
                    const i = freeSpotFar(50)
                    if (i >= 0) {
                        crateX = (i % MW) * TS + 4
                        crateY = Math.idiv(i, MW) * TS + 4
                        picks.push(new Pick(crateX, crateY, 5))
                        say("SUPPLY DROP - FIND THE FLARE")
                    }
                }
                breakT -= dt
                if (breakT <= 0) { startWave(); breakT = 4 }
            }
        }
        if (bannerT > 0) bannerT -= dt
        if (msgT > 0) msgT -= dt

        flowT -= dt
        if (flowT <= 0) { flowT = 0.25; buildFlow() }

        // ----- zombies -----
        let nearest = 9999
        for (let i = zeds.length - 1; i >= 0; i--) {
            const z = zeds[i]
            if (!z.alive) { zeds.removeAt(i); continue }
            z.anim += dt
            if (z.hitT > 0) z.hitT -= dt
            z.atkCd -= dt
            const dx = px - z.x
            const dy = py - z.y
            const d2 = dx * dx + dy * dy
            if (d2 < nearest) nearest = d2
            let vx = 0
            let vy = 0
            if (d2 < 22 * 22) {
                const d = Math.sqrt(d2) + 0.01
                vx = dx / d; vy = dy / d
            } else {
                const tx = Math.floor(z.x / TS)
                const ty = Math.floor(z.y / TS)
                const i0 = ty * MW + tx
                let bi = i0
                let bd = flow[i0]
                if (tx > 0 && flow[i0 - 1] < bd) { bd = flow[i0 - 1]; bi = i0 - 1 }
                if (tx < MW - 1 && flow[i0 + 1] < bd) { bd = flow[i0 + 1]; bi = i0 + 1 }
                if (ty > 0 && flow[i0 - MW] < bd) { bd = flow[i0 - MW]; bi = i0 - MW }
                if (ty < MH - 1 && flow[i0 + MW] < bd) { bd = flow[i0 + MW]; bi = i0 + MW }
                const gx = (bi % MW) * TS + 4 - z.x
                const gy = Math.idiv(bi, MW) * TS + 4 - z.y
                const gl = Math.sqrt(gx * gx + gy * gy) + 0.01
                vx = gx / gl; vy = gy / gl
            }
            // spitters keep their distance and lob acid
            if (z.kind == Z_SPIT && d2 < 60 * 60) {
                if (d2 < 40 * 40) { vx = -vx; vy = -vy } else { vx = 0; vy = 0 }
                if (z.atkCd <= 0) {
                    z.atkCd = 2.2
                    for (const a of acid) {
                        if (a.life > 0) continue
                        const d = Math.sqrt(d2) + 0.01
                        a.x = z.x; a.y = z.y; a.vx = dx / d * 55; a.vy = dy / d * 55; a.life = 1.4
                        OS.blip(300, 60)
                        break
                    }
                }
            }
            // the boss charges when lined up
            let boost = 1
            if (z.kind == Z_BOSS && d2 < 70 * 70 && Math.floor(z.anim) % 4 == 0) boost = 2.4
            const sp = z.speed * dt * (z.hitT > 0 ? 0.3 : 1) * boost
            const r = Z_R[z.kind]
            const nx = z.x + vx * sp
            const ny = z.y + vy * sp
            if (freeAt(nx, z.y, r)) z.x = nx
            if (freeAt(z.x, ny, r)) z.y = ny
            const reach = 5 + r
            if (z.kind != Z_SPIT && d2 < reach * reach && z.atkCd <= 0) {
                z.atkCd = z.kind == Z_RUN ? 0.7 : 1
                hurt(Z_DMG[z.kind], z.kind >= Z_TANK ? 3 : 5)
                if (z.kind == Z_WALK || z.kind == Z_CRAWL || z.kind == Z_BOSS) grabT = 0.8     // it grabs you: you slow down
                if (z.kind >= Z_TANK) {              // heavy hits shove you back
                    const d = Math.sqrt(d2) + 0.01
                    const nx2 = px + dx / d * 10
                    const ny2 = py + dy / d * 10
                    if (freeAt(nx2, ny2, 3)) { px = nx2; py = ny2 }
                }
                if (dead) return
            }
        }
        // separation so the horde spreads out
        for (let i = 0; i < zeds.length; i++) {
            const a = zeds[i]
            for (let j = i + 1; j < zeds.length; j++) {
                const b = zeds[j]
                const dx = b.x - a.x
                const dy = b.y - a.y
                const d2 = dx * dx + dy * dy
                const rr = Z_R[a.kind] + Z_R[b.kind]
                if (d2 < rr * rr && d2 > 0.01) {
                    const d = Math.sqrt(d2)
                    const push = (rr - d) * 0.25
                    const ux = dx / d * push
                    const uy = dy / d * push
                    if (freeAt(a.x - ux, a.y - uy, Z_R[a.kind])) { a.x -= ux; a.y -= uy }
                    if (freeAt(b.x + ux, b.y + uy, Z_R[b.kind])) { b.x += ux; b.y += uy }
                }
            }
        }

        // acid
        for (const a of acid) {
            if (a.life <= 0) continue
            a.life -= dt
            a.x += a.vx * dt
            a.y += a.vy * dt
            if (solidPx(a.x, a.y)) { a.life = 0; burst(a.x, a.y, 3, 20, 4); continue }
            if ((a.x - px) * (a.x - px) + (a.y - py) * (a.y - py) < 25) {
                a.life = 0
                burst(a.x, a.y, 4, 25, 4)
                hurt(9, 4)
                if (dead) return
            }
        }

        // ----- pickups -----
        for (let i = picks.length - 1; i >= 0; i--) {
            const p = picks[i]
            p.life -= dt
            if (p.life <= 0) { picks.removeAt(i); continue }
            if ((p.x - px) * (p.x - px) + (p.y - py) * (p.y - py) < 49) {
                const k = p.kind
                if (k == 0) { reserve = Math.min(120, reserve + 12); say("+12 AMMO") }
                else if (k == 1) { hp = Math.min(100, hp + 35); say("MEDKIT") }
                else if (k == 2) { shells = Math.min(40, shells + 6); say("+6 SHELLS") }
                else if (k == 3) { infect = Math.max(0, infect - 50); say("ANTIDOTE: INFECTION -50") }
                else if (k == 4) { battery = Math.min(100, battery + 60); say("FRESH BATTERY") }
                else {
                    crateX = -1
                    if (!hasSG) { hasSG = true; sgMag = 6; shells += 12; weapon = 1; say("SHOTGUN! HOLD B TO SWAP") }
                    else {
                        reserve = Math.min(120, reserve + 24); shells = Math.min(40, shells + 8)
                        hp = Math.min(100, hp + 20); battery = 100; infect = Math.max(0, infect - 20)
                        say("SUPPLIES: AMMO, MEDS, BATTERY")
                    }
                    score += 50
                }
                picks.removeAt(i)
                music.baDing.play()
            }
        }

        // ----- effects -----
        for (const f of fx) {
            if (f.life <= 0) continue
            f.life -= dt
            f.x += f.vx * dt
            f.y += f.vy * dt
            f.vx *= 0.9
            f.vy *= 0.9
        }
        if (tracerT > 0) tracerT -= dt
        if (flashT > 0) flashT -= dt
        if (hurtT > 0) hurtT -= dt
        flicker = Math.random() < (battery < 20 ? 0.08 : 0.02) ? 0.75 : Math.min(1, flicker + dt * 2)

        // heartbeat when something is close
        beatT -= dt
        if (nearest < 90 * 90 && beatT <= 0) {
            beatT = nearest < 45 * 45 ? 0.55 : 0.95
            OS.blip(55, 60)
            beat2 = 0.16
        }
        if (beat2 > 0) { beat2 -= dt; if (beat2 <= 0) OS.blip(48, 60) }

        camX = Math.max(0, Math.min(MW * TS - VW, Math.floor(px - VW / 2)))
        camY = Math.max(0, Math.min(MH * TS - VH, Math.floor(py - VH / 2)))
    }

    // light level 0 bright .. 3 black at a world point
    let invFl = 1
    let lBoost = 1
    function lightAt(wx: number, wy: number): number {
        // flares (supply crate, helicopter pad) light their surroundings
        if (crateX >= 0) {
            const cx = wx - crateX
            const cy = wy - crateY
            const c2 = cx * cx + cy * cy
            if (c2 < 18 * 18) return c2 < 10 * 10 ? 0 : 1
        }
        if (extractT >= 0) {
            const cx = wx - lzX
            const cy = wy - lzY
            if (cx * cx + cy * cy < 22 * 22) return 0
        }
        const dx = wx - px
        const dy = wy - py
        const d2 = (dx * dx + dy * dy) * invFl
        const boost = lBoost
        if (d2 < 18 * 18 * boost) return 0
        const dot = dx * fxDir + dy * fyDir
        const beam = battery > 0 ? 0.45 + battery / 180 : 0
        if (beam > 0 && dot > 0 && dot * dot > d2 * 0.7 * flicker) {
            const b2 = beam * beam * boost
            if (d2 < 48 * 48 * b2) return 0
            if (d2 < 70 * 70 * b2) return 1
            if (d2 < 92 * 92 * b2) return 2
            return 3
        }
        if (d2 < 28 * 28 * boost) return 1
        if (d2 < 40 * 40 * boost) return 2
        return 3
    }

    // arrow at the screen edge pointing at an off-screen objective
    function pointer(t: Image, wx: number, wy: number, c: number) {
        const sx = wx - camX
        const sy = wy - camY
        if (sx >= 0 && sy >= 0 && sx < VW && sy < VH) return
        const dx = sx - 80
        const dy = sy - 55
        const k = Math.min(70 / Math.max(1, Math.abs(dx)), 46 / Math.max(1, Math.abs(dy)))
        const ax = Math.floor(80 + dx * k)
        const ay = Math.floor(55 + dy * k)
        if (Math.floor(control.millis() / 200) % 2 == 0) t.fillCircle(ax, ay, 3, c)
        t.fillCircle(ax, ay, 1, 1)
    }

    function render(t: Image) {
        invFl = 1 / (flicker * flicker)
        lBoost = (flashT > 0 ? 1.8 : 1) * (wave == 8 || wave == 9 ? 0.72 : 1)    // nights 8-9: blackout
        const tx0 = camX >> 3
        const ty0 = camY >> 3
        const ox = camX & 7
        const oy = camY & 7
        for (let ty = 0; ty <= 14; ty++) {
            const wy = ty0 + ty
            if (wy >= MH) break
            for (let tx = 0; tx <= 20; tx++) {
                const wx = tx0 + tx
                if (wx >= MW) break
                const l = lightAt(wx * TS + 4, wy * TS + 4)
                if (l == 3) continue
                t.drawImage(tileImg[map[wy * MW + wx] * 3 + l], tx * TS - ox, ty * TS - oy)
            }
        }
        // blood on the ground
        const nd = Math.min(decN, 24)
        for (let i = 0; i < nd; i++) {
            if (lightAt(decX[i] + 2, decY[i] + 2) >= 2) continue
            t.drawTransparentImage(splat, decX[i] - camX, decY[i] - camY)
        }
        // helicopter pad
        if (extractT >= 0) {
            const hx = lzX - camX
            const hy = lzY - camY
            t.drawCircle(hx, hy, 10, 4)
            t.fillRect(hx - 4, hy - 5, 2, 10, 1); t.fillRect(hx + 2, hy - 5, 2, 10, 1); t.fillRect(hx - 2, hy - 1, 4, 2, 1)
            const r = Math.floor(control.millis() / 60) % 4
            t.drawLine(hx - 12 + r * 2, hy - 12, hx + 12 - r * 2, hy - 12, 8)
        }
        // pickups
        for (const p of picks) {
            if (p.life < 3 && Math.floor(p.life * 8) % 2 == 0) continue
            if (p.kind != 5 && lightAt(p.x, p.y) == 3) continue
            const im = pickImg[p.kind]
            t.drawTransparentImage(im, Math.floor(p.x - camX) - (im.width >> 1), Math.floor(p.y - camY) - (im.height >> 1))
            if (p.kind == 5 && Math.random() < 0.6) t.setPixel(Math.floor(p.x - camX) + randint(-4, 4), Math.floor(p.y - camY) - randint(4, 8), 2)
        }
        // zombies (eyes glow in the dark)
        for (const z of zeds) {
            const im0 = zImg[z.kind][0]
            const hw = im0.width >> 1
            const sx = Math.floor(z.x - camX) - hw
            const sy = Math.floor(z.y - camY) - hw
            if (sx < -16 || sy < -16 || sx > VW || sy > VH) continue
            const l = lightAt(z.x, z.y)
            if (l == 3) {
                if (z.kind != Z_CRAWL || Math.floor(z.anim * 2) % 3 == 0)
                    if (Math.floor(z.anim * 3) % 4 != 0) { t.setPixel(sx + hw - 2, sy + 2, 2); t.setPixel(sx + hw, sy + 2, 2) }
                continue
            }
            const frame = Math.floor(z.anim * (z.kind == Z_RUN ? 7 : 4)) % 2
            const im = zImg[z.kind][frame * 3 + (z.hitT > 0 ? 0 : l)]
            t.drawTransparentImage(im, sx, sy)
            if (z.hitT > 0) t.fillRect(sx + hw - 1, sy + hw - 1, 2, 2, 1)
            if (z.kind == Z_BOSS) {
                t.fillRect(sx, sy - 4, 22, 2, 3)
                t.fillRect(sx, sy - 4, Math.floor(22 * z.hp / (50 + wave * 5)), 2, 2)
            }
        }
        // acid
        for (const a of acid) if (a.life > 0) t.fillCircle(Math.floor(a.x - camX), Math.floor(a.y - camY), 2, 4)
        // blood / sparks
        for (const f of fx) if (f.life > 0) t.setPixel(Math.floor(f.x - camX), Math.floor(f.y - camY), f.life > 0.3 ? f.c : 3)
        // tracers + muzzle flash
        const gx = Math.floor(px - camX + fxDir * 5)
        const gy = Math.floor(py - camY + fyDir * 5)
        if (tracerT > 0) {
            for (let k = 0; k < trN; k++) t.drawLine(gx, gy, Math.floor(trX[k] - camX), Math.floor(trY[k] - camY), 4)
            t.fillCircle(gx, gy, 2, 4)
            t.setPixel(gx, gy, 1)
        }
        // player + gun barrel pointing where you face
        let pi = 2
        if (Math.abs(fxDir) > Math.abs(fyDir)) pi = fxDir < 0 ? 1 : 3
        else pi = fyDir < 0 ? 0 : 2
        const bob = Math.floor(walkT * 8) % 2
        const sx = Math.floor(px - camX)
        const sy = Math.floor(py - camY)
        if (!(hurtT > 0 && Math.floor(hurtT * 30) % 2 == 0)) {
            if (pi == 0) t.drawLine(sx + 2, sy, sx + 2 + Math.floor(fxDir * 5), sy + Math.floor(fyDir * 5), weapon == 1 ? 11 : 10)
            t.drawTransparentImage(plImg[pi], sx - 5, sy - 5 - bob)
            if (grabT > 0 && Math.floor(grabT * 10) % 2 == 0) t.print("GRABBED!", sx - 23, sy - 15, 2, image.font5)
            if (pi != 0) t.drawLine(sx + Math.floor(fxDir * 2), sy + 1, sx + Math.floor(fxDir * 6), sy + 1 + Math.floor(fyDir * 6), weapon == 1 ? 11 : 10)
        }

        // objective pointers
        if (svK >= 0) {
            const vx = svX - camX
            const vy = svY - camY
            if (vx > -10 && vy > -10 && vx < VW && vy < VH) {
                t.drawTransparentImage(SURV[svK], vx - 5, vy - 5 - Math.floor(control.millis() / 250) % 2)
                if (Math.floor(control.millis() / 300) % 2 == 0) t.print("HELP!", vx - 14, vy - 13, 1, image.font5)
            }
            pointer(t, svX, svY, 1)
        }
        if (crateX >= 0) pointer(t, crateX, crateY, 2)
        if (extractT >= 0) pointer(t, lzX, lzY, 4)

        // HUD (10 px bar)
        t.fillRect(0, VH, VW, 10, 15)
        t.fillRect(0, VH, VW, 1, 9)
        t.print("HP", 1, VH + 3, 2, image.font5)
        OS.bar(t, 13, VH + 2, 30, 6, hp / 100, hp > 30 ? 2 : (Math.floor(control.millis() / 150) % 2 == 0 ? 2 : 1), 3, 9)
        t.print("INF", 46, VH + 3, 6, image.font5)
        OS.bar(t, 64, VH + 2, 22, 6, infect / 100, infect > 70 ? 4 : 6, 14, 9)
        // battery icon
        t.drawRect(89, VH + 2, 10, 6, 8)
        t.fillRect(99, VH + 4, 1, 2, 8)
        const bw = Math.ceil(8 * battery / 100)
        if (bw > 0) t.fillRect(90, VH + 3, bw, 4, battery < 20 ? 2 : 4)
        const ammoS = reloadT > 0 ? "RELOAD" : ((weapon == 1 ? "S" : "P") + curMag() + "/" + curRes())
        t.print(ammoS, 103, VH + 3, curMag() == 0 ? 2 : 4, image.font5)
        t.print("N" + wave, 146, VH + 3, 1, image.font5)

        if (hurtT > 0) { t.drawRect(0, 0, VW, VH, 2); t.drawRect(1, 1, VW - 2, VH - 2, 3) }
        if (bannerT > 0) {
            t.fillRect(40, 34, 80, 26, 15)
            t.drawRect(40, 34, 80, 26, 3)
            OS.center(t, "NIGHT " + wave + "/" + NIGHTS, 38, Math.floor(bannerT * 6) % 2 == 0 ? 2 : 1, image.font8)
            OS.center(t, "SURVIVE", 50, 8, image.font5)
        }
        if (extractT >= 0) {
            const s = "CHOPPER " + Math.ceil(extractT) + "S"
            t.fillRect(50, 2, 60, 9, 15)
            OS.center(t, s, 4, extractT < 10 ? 2 : 4, image.font5)
        }
        if (wave == 0 && breakT > 0) OS.center(t, "THEY ARE COMING...", 40, 8, image.font5)
        if (svK >= 0 && !dead) {
            const s = NAMES[svK + 3] + " " + Math.ceil(svT) + "S"
            t.fillRect(2, 2, s.length * 6 + 4, 9, 15)
            t.print(s, 4, 4, svT < 15 ? 2 : 1, image.font5)
        }
        if (msgT > 0 && !dead) OS.center(t, msg, 14, Math.floor(msgT * 4) % 2 == 0 ? 4 : 1, image.font5)
        if (curMag() == 0 && curRes() == 0 && !dead && mag + reserve == 0) OS.center(t, "NO AMMO - A TO BASH", 4, 2, image.font5)
        else if (curMag() == 0 && reloadT <= 0 && !dead) OS.center(t, "TAP B: RELOAD", 4, 4, image.font5)
        if ((dead || won) && deadT > 0.8) {
            OS.endCard(t, won ? "RESCUED!" : deathMsg, score, best, isNew, 15, 1, won ? 4 : 2)
            OS.center(t, "NIGHT " + wave + "  KILLS " + kills, 96, 1, image.font5)
        }
    }

    export function start() {
        OS.palette(PAL)
        OS.noCombo()
        faces = PORT.slice(0)
        const turned = PORT[1].clone()          // Hale, after the bite
        turned.replace(5, 6); turned.replace(11, 7)
        faces.push(turned)
        scene.setBackgroundColor(15)
        buildAssets()
        reset(OS.loadState())
        OS.onSave(function () {
            if (!waveSnap || waveSnap.length == 0) { OS.saveLabel = "NIGHT 1"; return snapNow() }
            OS.saveLabel = "NIGHT " + waveSnap[0]
            return waveSnap
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if ((dead || won) && deadT > 1) OS.toMenu()
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if ((dead || won) && deadT > 1) { reset(won ? null : waveSnap.length > 0 ? waveSnap : null) }
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (default palette)
    export function icon(): Image {
        return img`
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f f f f f f f f
f f f f f f f f f f f f f f f f f 1 1 f f f f f
f f f f f f f f f f f f f f f f f 1 1 f f f f f
f f f f f f f f f f f f f f f f f 1 1 f f f f f
f f f f f f f f f 7 7 7 7 7 7 7 f 1 1 1 1 1 f f
f f f f f f f 7 7 7 7 7 7 7 7 7 7 7 1 1 1 1 f f
f f f f f f 6 6 6 6 6 6 6 6 6 6 6 6 7 f f f f f
f f f f f f 6 6 6 6 6 6 6 6 6 6 6 6 7 f f f f f
f f f f f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f f f f
f f f f f 7 7 f f f 7 7 7 7 f f f 7 7 7 f f f f
f f f f f 7 7 f 2 f 7 7 7 7 f 2 f 7 7 7 f f f f
f f f f f 7 7 f f f 7 7 7 7 f f f 7 7 7 f f f f
f f f f f 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 f f f f
f f f f f 7 7 7 7 7 7 7 7 7 7 7 7 2 7 7 f f f f
f f f f f 7 7 7 f 1 f f f f 1 f 7 7 2 7 f f f f
f f f f f f 7 7 f f f f 1 f f f 7 7 7 f f f f f
f f f f f f 7 7 f f f f f f f f 7 7 2 f f f f f
f f f f f f f 7 7 7 7 7 7 7 7 7 7 7 f f f f f f
f f f f f f f f f 7 7 7 7 7 7 7 f f f f f f f f
f f f f f f f f f 6 6 6 6 6 6 f f f f f f f f f
f f f f f f f f f 6 6 6 6 6 6 f f f f f f f f f
f f f f f f f f f 6 6 6 6 6 6 f f f f f f f f f
f f f f f f f f f 6 6 6 6 6 6 f f f f f f f f f
        `
    }

    OS.register(2, "DEAD NIGHT", "Zombie survival horror", "HORROR", start, icon,
        "D-PAD=MOVE / AIM;A=SHOOT;TAP B=RELOAD;HOLD B=SWAP GUN;NO AMMO=A BASHES;GOAL=SURVIVE 10 NIGHTS;SURVIVORS=SAVE IN TIME;GRABBED=KEEP MOVING;BITES=INFECTION %;ANTIDOTE=INFECTION-50;BATTERY=LIGHT DRAINS;FLARE=SUPPLY CRATE")
}

// ============================================================
//  GAME 2: NITRO RUN - pseudo-3D arcade racer, 4 tracks, 4 cars
//   SELECT  Up/Down pick TRACK or CAR row, Left/Right change, A race
//   RACE    Left/Right steer, A gas, B brake, Up NITRO (meter)
//   Reach checkpoints before the timer runs out. Close passes and
//   checkpoints refill nitro. Every track is open from the start.
//   Cars ahead show tail lights, a warning chevron when close, and a
//   dot on the lane radar (right edge).
//   TRACKS: Sunset Coast, Desert Dunes, Neon City, Alpine Pass, each with
//   its own sky, skyline and two kinds of roadside scenery plus billboards.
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
    const NT = 4
    // roadside scenery kinds per track (two each): 0 palm 1 cactus 2 lamp 3 pine 4 hut 5 rock 6 tower
    const SCN = hex`0004010502060305`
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
    let sceneImgs: Image[] = []     // roadside sprites for this track: kind A sizes 0-9, kind B sizes 10-19
    let boardImgs: Image[] = []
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

    // rear view of a car, 32 x 18: rounded cabin, glass with glint, three-tone body,
    // light clusters, chrome bumper with exhausts, tyres with rims. tilt shows a side when steering.
    function makeCar(body: number, dark: number, tilt: number, style: number): Image {
        const m = image.create(32, 18)
        // cabin: rows get wider towards the waist
        for (let r = 0; r < 7; r++) {
            const w = 12 + r * 2
            const x = 16 - (w >> 1) + tilt
            m.fillRect(x, r, w, 1, dark)
            if (r > 0 && r < 6) m.fillRect(x + 2, r, w - 4, 1, 11)            // rear glass
        }
        m.fillRect(9 + tilt, 0, 14, 1, body)
        m.drawLine(12 + tilt, 4, 15 + tilt, 1, 1)                             // glass glint
        m.drawLine(13 + tilt, 4, 16 + tilt, 1, 6)
        // body
        m.fillRect(1, 7, 30, 7, body)
        m.fillRect(1, 7, 30, 1, 1)                                             // shoulder highlight
        m.fillRect(1, 8, 30, 1, body)
        m.fillRect(1, 12, 30, 2, dark)
        if (tilt < 0) m.fillRect(0, 8, 2, 6, dark)                             // a side shows when turning
        if (tilt > 0) m.fillRect(30, 8, 2, 6, dark)
        if (style == 1) { m.fillRect(0, 4, 32, 2, 15); m.fillRect(0, 4, 32, 1, dark); m.fillRect(4, 6, 2, 2, 15); m.fillRect(26, 6, 2, 2, 15) }   // wing
        if (style == 2) { m.fillRect(12, 7, 2, 7, 1); m.fillRect(18, 7, 2, 7, 1); m.fillRect(12, 0, 2, 1, 1); m.fillRect(18, 0, 2, 1, 1) }    // stripes
        if (style == 3) { m.fillRect(1, 10, 30, 1, 14); m.fillRect(1, 10, 30, 1, 2) }                                                         // pin stripe
        // light clusters
        m.fillRect(2, 9, 7, 3, 3); m.fillRect(3, 9, 5, 2, 2); m.fillRect(4, 9, 2, 1, 5); m.setPixel(7, 10, 4)
        m.fillRect(23, 9, 7, 3, 3); m.fillRect(24, 9, 5, 2, 2); m.fillRect(26, 9, 2, 1, 5); m.setPixel(24, 10, 4)
        // plate
        m.fillRect(12, 10, 8, 3, 1); m.fillRect(13, 11, 6, 1, 11)
        // bumper, exhausts
        m.fillRect(1, 14, 30, 1, 1); m.fillRect(1, 15, 30, 1, 10)
        m.fillRect(9, 15, 3, 1, 15); m.fillRect(20, 15, 3, 1, 15)
        // tyres with rims
        m.fillRect(1, 14, 7, 4, 15); m.fillRect(24, 14, 7, 4, 15)
        m.fillRect(2, 16, 5, 1, 10); m.fillRect(25, 16, 5, 1, 10)
        m.setPixel(4, 15, 11); m.setPixel(27, 15, 11)
        return m
    }

    function makeScenery(t: number): Image {
        const m = image.create(16, 28)
        if (t == 0) {               // palm
            m.drawLine(8, 27, 9, 8, 5); m.drawLine(9, 27, 10, 8, 3)
            for (let y = 10; y < 27; y += 3) m.setPixel(9, y, 3)
            for (let k = 0; k < 6; k++) {
                const a = -3 + k * 0.62
                m.drawLine(9, 8, 9 + Math.round(Math.cos(a) * 8), 8 + Math.round(Math.sin(a) * 4) + 3, 9)
                m.drawLine(9, 7, 9 + Math.round(Math.cos(a) * 7), 7 + Math.round(Math.sin(a) * 4) + 3, 8)
            }
            m.fillRect(8, 8, 3, 2, 5)
        } else if (t == 1) {        // saguaro cactus with ribs
            m.fillRect(6, 4, 4, 24, 14); m.fillRect(7, 4, 1, 24, 1); m.fillRect(9, 4, 1, 24, 15)
            m.fillRect(1, 13, 5, 3, 14); m.fillRect(1, 7, 3, 7, 14); m.fillRect(1, 7, 1, 7, 1)
            m.fillRect(10, 16, 5, 3, 14); m.fillRect(12, 10, 3, 7, 14); m.fillRect(12, 10, 1, 7, 1)
            m.fillRect(7, 3, 2, 1, 14)
        } else if (t == 2) {        // street lamp with a pool of light
            m.fillRect(7, 4, 2, 24, 12); m.fillRect(7, 4, 1, 24, 1)
            m.fillRect(2, 3, 8, 2, 12)
            m.fillRect(1, 5, 4, 2, 4); m.fillRect(0, 7, 6, 1, 14); m.setPixel(2, 6, 1)
            m.fillRect(5, 26, 6, 2, 12)
        } else if (t == 3) {        // snowy pine
            for (let k = 0; k < 4; k++) {
                const y = 2 + k * 6
                const w = 3 + k * 2
                m.fillRect(8 - w, y + 4, w * 2, 3, 14)
                m.fillRect(8 - w + 2, y + 2, w * 2 - 4, 2, 14)
                m.fillRect(8 - w + 2, y + 2, w * 2 - 4, 1, 1)
                m.setPixel(8 - w, y + 4, 1)
            }
            m.fillRect(7, 24, 2, 4, 3)
        } else if (t == 4) {        // beach hut
            m.fillRect(2, 14, 12, 14, 5); m.fillRect(2, 14, 12, 1, 4)
            for (let r = 0; r < 6; r++) m.fillRect(1 + r, 8 + r, 14 - r * 2, 1, r % 2 ? 2 : 1)
            m.fillRect(6, 19, 4, 9, 3); m.fillRect(3, 17, 2, 3, 6)
        } else if (t == 5) {        // boulder
            m.fillCircle(8, 21, 7, 12); m.fillCircle(6, 19, 4, 13); m.fillRect(3, 19, 2, 2, 1); m.fillRect(1, 26, 14, 2, 15)
        } else {                    // neon tower block
            m.fillRect(1, 0, 14, 28, 12); m.fillRect(1, 0, 14, 1, 14)
            for (let y = 3; y < 26; y += 4) for (let x = 3; x < 14; x += 4) m.fillRect(x, y, 2, 2, (x + y) % 3 == 0 ? 4 : 14)
            m.fillRect(3, 1, 10, 1, 2)
        }
        return m
    }

    // roadside billboard with the race logo
    function makeBoard(): Image {
        const m = image.create(24, 20)
        m.fillRect(3, 12, 2, 8, 12); m.fillRect(19, 12, 2, 8, 12)
        m.fillRect(0, 0, 24, 13, 15)
        m.fillRect(1, 1, 22, 11, track == 2 ? 14 : 2)
        m.fillRect(1, 1, 22, 1, 1)
        m.print("NITRO", 2, 4, 4, image.font5)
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
        sceneImgs = []
        for (let k = 0; k < 2; k++) {
            const sc = makeScenery(SCN[track * 2 + k])
            for (let s = 0; s < 10; s++) sceneImgs.push(scaleImg(sc, OS.rd(SIZES, s)))
        }
        const bd = makeBoard()
        boardImgs = []
        for (let s = 0; s < 10; s++) boardImgs.push(scaleImg(bd, OS.rd(SIZES, s)))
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
        // two-tone sky dithered together in a band, so it reads as a gradient
        t.fillRect(0, 0, W, 18, 7)
        t.fillRect(0, 18, W, HOR - 18, 6)
        for (let y = 14; y < 26; y++) {
            const gap = y < 18 ? 2 + ((18 - y) >> 1) : 2 + ((y - 18) >> 1)
            for (let x = (y & 1); x < W; x += gap) t.setPixel(x, y, y < 18 ? 6 : 7)
        }
        if (track == 2) for (let k = 0; k < 18; k++) t.setPixel((k * 53 + Math.floor(bgOff * 0.1)) % W, (k * 7) % 20, 1)
        const sunX = 120 - (Math.floor(bgOff * 0.3) % 200 + 200) % 200
        if (track == 2) { if (sunX > -10) { t.fillCircle(sunX, 14, 6, 1); t.fillCircle(sunX + 3, 12, 5, 7) } }
        else if (sunX > -10) {
            t.fillCircle(sunX, 18, 10, 5)                                    // glow
            t.fillCircle(sunX, 18, 7, track == 3 ? 1 : 4)
            t.fillRect(sunX - 6, 18, 13, 1, 5); t.fillRect(sunX - 5, 21, 11, 1, 5)
        }
        // parallax clouds
        const co = Math.floor(bgOff * 0.6)
        for (let k = 0; k < 4; k++) {
            const cx = ((k * 61 - co) % 220 + 220) % 220 - 30
            const cy = 4 + (k * 5) % 14
            const cc = track == 2 ? 13 : 1
            t.fillRect(cx, cy, 26 + k * 3, 3, cc)
            t.fillRect(cx + 5, cy - 2, 12, 2, cc)
            t.fillRect(cx + 3, cy + 3, 20, 1, 6)
        }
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
        t.fillRect(0, HOR, W, 1, 13)                                           // horizon haze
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
            const sh = Math.floor(p * 0.1) + 1                                 // gravel shoulder
            t.fillRect(Math.floor(l - rum - sh), y, sh, 1, 11)
            t.fillRect(l + rw + Math.floor(rum), y, sh, 1, 11)
            t.fillRect(Math.floor(l - rum), y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l + rw, y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l, y, rw, 1, stripe ? 10 : 11)
            // asphalt grain: a few specks per row that scroll with the road
            if (p > 12) {
                const g = (Math.floor(zz * 3) * 37) & 63
                t.setPixel(l + ((g * 5) % rw), y, stripe ? 11 : 10)
                t.setPixel(l + ((g * 11 + 17) % rw), y, stripe ? 11 : 10)
            }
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
            const board = !isSign && si % 60 == 0
            addItem(dz, side * (isSign ? 1.45 : (board ? 1.7 : 1.8 + (si % 5) * 0.12)), isSign ? 2 : (board ? 3 : 1), (si >> 3) & 1)
            if (si % 4 == 0) addItem(dz, -side * 2.4, 1, ((si >> 2) + 1) & 1)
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
            else if (lKind[i] == 1) im = sceneImgs[lRef[i] * 10 + sizeIndex(0.55 * p)]
            else if (lKind[i] == 3) im = boardImgs[sizeIndex(0.7 * p)]
            else im = signImgs[sizeIndex(0.4 * p)]
            if (sx + im.width < 0 || sx - im.width > W) continue
            const x0 = Math.floor(sx - (im.width >> 1))
            const y0 = y - im.height + 1
            if (lKind[i] == 0 && im.width > 6) t.fillRect(x0 + 1, y, im.width - 2, 1, 15)   // shadow under the car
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
        t.fillRect(65 + sk, 117, 30, 2, 15)
        t.drawTransparentImage(playerImgs[vis], 64 + sk, 99 - bounce)
        if (boosting && speed > C_TOP[carSel]) {   // speed lines at full boost
            for (let k = 0; k < 6; k++) { const ly = HOR + 10 + ((k * 13 + Math.floor(control.millis() / 20)) % 50); t.drawLine(k < 3 ? 2 : 140, ly, k < 3 ? 18 : 157, ly + (k < 3 ? 6 : -6), 1) }
        }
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
        t.fillRect(8, 17, 144, 14, selRow == 0 ? 15 : 11)
        t.drawRect(8, 17, 144, 14, selRow == 0 ? 4 : 12)
        t.print("<", 11, 21, 1, image.font5); t.print(">", 145, 21, 1, image.font5)
        OS.center(t, (track + 1) + ". " + TNAME[track], 21, 1, image.font5)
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
        OS.center(t, "TRACK BEST " + trackBest(track), 100, 4, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) OS.center(t, "A: RACE!", 110, 1, image.font5)
    }

    function selMove(dx: number, dy: number) {
        if (state != -1) return
        if (dy != 0) { selRow = 1 - selRow; OS.blip(660, 20); return }
        if (selRow == 0) track = (track + dx + NT) % NT
        else carSel = (carSel + dx + 4) % 4
        OS.blip(880, 20)
        OS.palette(PALS[track])
        buildTrackArt()
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildStatic()
        const st = OS.loadState()
        if (st && st.length >= 3) { track = Math.min(NT - 1, st[1]); carSel = st[2] }
        OS.onSave(function () {
            OS.saveLabel = TNAME[track]
            return [NT, track, carSel]
        })
        toSelect()
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { selMove(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { selMove(1, 0) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { selMove(0, -1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { selMove(0, 1) })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == -1) { music.powerUp.play(); race() }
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
        return img`
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9
7 7 7 7 7 7 7 7 7 7 f f 1 f 7 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 7 f f f f f f 7 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 7 f f f f f f f f 7 7 7 7 7 7 7 7
7 7 7 7 7 7 7 f f f f f 1 f f f f 7 7 7 7 7 7 7
7 7 7 7 7 7 f f 2 2 2 2 2 2 2 2 f f 7 7 7 7 7 7
7 7 7 7 7 f f f 2 8 8 8 8 8 8 2 f f f 7 7 7 7 7
7 7 7 7 f f f f 2 2 2 2 2 2 2 2 f f f f 7 7 7 7
7 7 7 f f f 2 2 2 2 2 2 2 2 2 2 2 2 f f f 7 7 7
7 7 f f f f 2 2 2 2 2 2 2 2 2 2 2 2 f f f f 7 7
7 f f f f f 2 5 2 2 2 2 2 2 2 2 5 2 f f f f f 7
f f f f f f 2 2 2 2 2 2 2 2 2 2 2 2 f f f f f f
f f f f f f 2 2 2 2 2 2 2 2 2 2 2 2 f f f f f f
f f f f f f f f f f f f 1 f f f f f f f f f f f
f f f f f f f f f 4 4 f f 4 4 f f f f f f f f f
f f f f f f f f f 4 4 f f 4 4 f f f f f f f f f
        `
    }

    OS.register(1, "NITRO RUN", "4 tracks, 4 cars racer", "RACING", start, icon,
        "LEFT/RT=STEER;A=GAS;B / DOWN=BRAKE;UP=NITRO BOOST;PASS BY=NITRO REFILL;CHECKS=+TIME, +NITRO;CHEVRON=CAR AHEAD!;RADAR=CARS IN LANES;SELECT=UP/DN + L/R")
}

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

// ============================================================
OS.volume("VOLUME 1: ACTION")
OS.boot()
