// ============================================================
//  CYTRON-RETRO  (BIT-OS 4)  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 1: ACTION
//   HELLBIT      Doom-style FPS
//   DEAD NIGHT   zombie survival horror
//   IRON STORM   run-and-gun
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
        image.setPalette(p)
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
        game.onUpdate(function () {
            const now = control.millis()
            const dt = Math.max(0, Math.min(0.1, (now - exitLast) / 1000))
            exitLast = now
            if (hintLeft > 0) hintLeft -= dt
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

    // ---------- battery (top-right of the home screen) ----------
    // The micro:bit V2 has no battery sensor, so the level is read from an edge pin.
    // Wire the battery to BATT_PIN through a voltage divider and set the two raw
    // readings (0-1023, 3.3 V = 1023) for a full and an empty battery.
    // Defaults: a 3.7 V LiPo through a 1:2 divider (4.2 V full -> 651, 3.3 V empty -> 512).
    const BATT_PIN = DAL.CFG_PIN_P1
    const BATT_FULL = 651
    const BATT_EMPTY = 512
    const BATT_MIN_VALID = 300      // below this nothing is connected: show "--%"
    let battPct = -1
    let battRaw = -1
    let battNext = 0
    let battStr = "--%"

    function readBattery() {
        const now = control.millis()
        if (now < battNext) return
        battNext = now + 1000                       // once a second is plenty
        let raw = -1
        const pin = pins.pinByCfg(BATT_PIN) as AnalogInPin
        if (pin) raw = pin.analogRead()
        if (raw < BATT_MIN_VALID) { battPct = -1; battStr = "--%"; return }
        battRaw = battRaw < 0 ? raw : battRaw + (raw - battRaw) * 0.3   // smooth out noise
        const p = clamp(Math.round((battRaw - BATT_EMPTY) * 100 / (BATT_FULL - BATT_EMPTY)), 0, 100)
        if (p != battPct) { battPct = p; battStr = p + "%" }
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
            readBattery()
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
const PAL_NORMAL = hex`000000ffffffd01010ff8c1affe0404a2c167a4a26b48454383838686868a0a0a02e5a1e60c83c2418107a0a0a000000`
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

// ---------- maps (24 x 24, one string per level) ----------
// S stone  # brick  T tech  R hell rock  D door  X switch panel  P player
// g grunt  f fiend  b brute  K baron (boss)
// h medkit  a clip  s shells  c cells  r armor  G shotgun  C chaingun  Z plasma rifle
const MAPS = [
    "SSSSSSSSSSSSSSSSSSSSSSSSS.....a..S......g...h.sSS.P......S.............SS........D....TTTTT....SS...g....S....TTXTT....SS........S.....f.......SSSSSDSSSSS.............S#......#...#####D#####.S#..G...#...#.........#.S#......D...#..g...f..#.S#..h...#...#.........#.S####D###...###...#####.S#......#...............S#.g..a.#...TTT...TTT...S#......D...T.....r.T.g.S#.f....#...T..f....T...S#......#...TTT...TTT...S#####.###..............S#..s.....#....g....a...S#.......f#.............S#..g.....D...f......h..S#.....h..#...........s.S#..a.....#....r..g.....S########################",
    "TTTTTTTTTTTTTTTTTTTTTTTTT......T.......g.......TT.P....D...............TT......T...TTTDTTT..f..TTTTDTTTT...T.....T.....TT......T...T..s..T.....TT..g...T...T..C..T..g..TT......D...TTTTTTT.....TT..a...T...............TTTTTTTTT...SSSSDSSSS...TT..........S......S....TT..f.......S..g...S..h.TT..........S......S....TT.....TTT..SSSSSSSS....TT.g...TcT..............TT.....TDT....g.....b...TT..............TTDTT...TTTTDTTTTTTT....T...T...TT.........T....T.c.T...TT..b...g..D....T...T.g.TT.........T....TTTTT...TT..h...s..T...........aTT.....r...T....f.......TTTTTTTTTTTTTTTTTTTTTTTTT",
    "SSSSSSSSSSSSSSSSSSSSSSSSS..........S...........SS.P........D.....g.....SS..........S...........SS...####...S..#######..SS...#.h#...S..#..f..#..SS...#..D...S..#.....#..SS...####...S..###D###..SS.g........S...........SSSSSSDSSSSSSSSSSSDSSSSSSS.........b............SS..####.......####..g..SS..#.s#..f....#.c#.....SS..#..D.......D..#.....SS..####...b...####.....SS........RRRR..........SS..g.....RssR.....f....SSSSSDSSSSRRDRSSSSSSSDSSSS.......#.....#........SS.f.....D..Z..D....g...SS.......#.....#........SS..h....#######....b...SS..a......g.........h..SSSSSSSSSSSSSSSSSSSSSSSSS",
    "RRRRRRRRRRRRRRRRRRRRRRRRR......R.........R..c..RR.P....R...f.....R..f..RR......D.........D.....RR..h...R...RRRRR.R.....RRRRDRRRR...R.s.R.RRRDRRRR..........R...R.......RR...f......RRDRR...b...RR.....................gRR..g....b........f.....RRRRRRRRRRRRDDRRRRRRRRRRRR......................RR..RR..............RR..RR..RR......f.......RR..RR......................RR..h.......K........c..RR......................RR..RR..............RR..RR..RR..b........b..RR..RR......................RR.s..a..............h..RR...r..........c....a..RR......................RRRRRRRRRRRRRRRRRRRRRRRRR"
]
const LNAME = ["THE HANGAR", "TECH BASE", "STONE KEEP", "INFERNO"]
// ceiling / floor colour bands per level (top to bottom)
const CEIL = hex`090815150a09080f08090f0f0e0d0f0f`
const FLOOR = hex`0f0d0505080f0908080d050f0d0d0e0e`
const MW = 24
const MH = 24

const T_BRICK = 1
const T_STONE = 2
const T_TECH = 3
const T_DOOR = 4
const T_EXIT = 5
const T_HELL = 6

// ---------- procedural wall textures ----------
function noise(x: number, y: number): number {
    return (x * 73 + y * 151 + x * y * 17) % 97
}

function makeTex(kind: number): Image {
    const im = image.create(16, 16)
    for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
            const n = noise(x, y)
            let c = 0
            if (kind == T_BRICK) {
                const row = Math.idiv(y, 4)
                const off = (row % 2) * 4
                const bx = (x + off) % 8
                if (y % 4 == 3) c = 13
                else if (bx == 0) c = 5
                else {
                    c = 6
                    if (y % 4 == 0 || bx == 1) c = 7          // lit top/left edge of each brick
                    if (n < 8) c = 7
                    else if (n > 88) c = 14
                    if (y % 4 == 2 && bx == 7) c = 5
                }
            } else if (kind == T_STONE) {
                const off = (Math.idiv(y, 5) % 2) * 3
                if (y % 5 == 4 || (x + off) % 6 == 0) c = 8
                else {
                    c = 9
                    if (y % 5 == 0) c = 10
                    if (n < 12) c = 10
                    else if (n > 84) c = 8
                    if (n == 40 || n == 41) c = 11            // moss
                }
            } else if (kind == T_TECH || kind == T_EXIT) {
                c = 8
                if (x == 0 || y == 0) c = 10
                if (x == 15 || y == 15) c = 15
                if (kind == T_TECH) {
                    if (x >= 3 && x <= 12 && y >= 2 && y <= 10) {
                        c = 9
                        if (x == 3 || y == 2) c = 10
                        if (x == 12 || y == 10) c = 15
                        if (y >= 4 && y <= 8 && x >= 5 && x <= 10 && (y & 1) == 0) c = 8   // vent slats
                    }
                    if (y == 13 && (x == 4 || x == 7 || x == 10)) c = 12
                    if (y == 13 && x == 13) c = 2
                    if (x == 1 && y > 1 && y < 14) c = 9
                } else {
                    if (y == 1 && x >= 2 && x <= 13) c = 2
                    if (y == 2 && x >= 2 && x <= 13) c = 14
                    if (x >= 4 && x <= 11 && y >= 4 && y <= 13) c = 10
                    if (x >= 6 && x <= 9 && y >= 6 && y <= 11) c = 9
                    if (x >= 7 && x <= 8 && y >= 5 && y <= 9) c = 12
                }
            } else if (kind == T_DOOR) {
                c = 9
                if (x % 4 == 0) c = 8
                if (x == 1 || x == 5 || x == 9 || x == 13) c = 10
                if (y == 0 || y == 15 || x == 0 || x == 15) c = 5
                if (y >= 7 && y <= 8) c = ((x + y) % 4 < 2) ? 4 : 15
            } else {
                // hell rock: dark red stone with glowing cracks
                c = 14
                if (n < 20) c = 2
                if (n > 80) c = 13
                const crack = (x * 5 + y * 3) % 23
                if (crack == 0 || (x == ((y * 7) % 16) && y % 3 == 0)) c = 3
                if (y % 8 == 7 && (x + Math.idiv(y, 8) * 5) % 9 > 1) c = 13
            }
            im.setPixel(x, y, c)
        }
    }
    return im
}

function shadeImage(src: Image, map: Buffer): Image {
    const out = src.clone()
    out.mapRect(0, 0, src.width, src.height, map)
    return out
}

// TEX[tile][light level 0..3]
const TEX: Image[][] = [[]]
function buildTex() {
    for (let k = 1; k <= 6; k++) {
        const base = makeTex(k)
        const lv: Image[] = []
        for (let l = 0; l < 4; l++) lv.push(shadeImage(base, SHADE[l]))
        TEX.push(lv)
    }
}

// ---------- sprites (rows are bottom-aligned in a 16x16 frame) ----------
function spr(rows: string[]): Image {
    const im = image.create(16, 16)
    const top = 16 - rows.length
    for (let y = 0; y < rows.length; y++) {
        const r = rows[y]
        for (let x = 0; x < 16; x++) {
            const ch = r.charAt(x)
            if (ch != "." && ch != "") im.setPixel(x, top + y, "0123456789abcdef".indexOf(ch))
        }
    }
    return im
}

// A monster frame plus its hitbox: one bit per texture column that holds
// a solid part of the body (at least 2 opaque pixels).
class Frame {
    img: Image
    mask: number
    constructor(img: Image) {
        this.img = img
        let m = 0
        for (let x = 0; x < 16; x++) {
            let n = 0
            for (let y = 0; y < 16; y++) if (img.getPixel(x, y) != 0) n++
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

function frames(upper: string[], l1: string[], l2: string[], atk: string[], die: string[], dead: string[]): Frame[] {
    return [new Frame(spr(upper.concat(l1))), new Frame(spr(upper.concat(l2))),
        new Frame(spr(atk)), new Frame(spr(die)), new Frame(spr(dead))]
}

function recolor(src: Frame[], map: Buffer): Frame[] {
    const out: Frame[] = []
    for (const f of src) out.push(new Frame(shadeImage(f.img, map)))
    return out
}

function buildSprites() {
    // Grunt: possessed soldier with a rifle
    const GU = [
        "......777.......",
        ".....7a7a7......",
        ".....7f7f7......",
        ".....77e77......",
        "......777.......",
        "....bbbbbbb.....",
        "...bbcbbbcbb....",
        "...bbcbbbcbb888.",
        "...7bbbbbbb7.9..",
        "...7.bbbbb.7....",
        ".....55555......"
    ]
    FR.push(frames(GU, [
        ".....bb.bb......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....55.55......",
        "....555.555....."
    ], [
        ".....bb..bb.....",
        "....bb...bb.....",
        "....bb....bb....",
        "....55....55....",
        "...555....555..."
    ], [
        "......777.......",
        ".....7a7a7......",
        ".....7f7f7......",
        ".....77e77......",
        "......777.......",
        "....bbbbbbb.....",
        "...bbcbbbcbb....",
        "...bbbb8888843..",
        "...7bbb7....4...",
        "....bbbbb.......",
        ".....55555......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....55.55......",
        "....555.555....."
    ], [
        "......777.......",
        ".....7f7f7......",
        "....bbbbbbb.....",
        "...ebbcbbbcbe...",
        "..e2bbbbbbb2e...",
        "...ebbbbbbbe....",
        "....e55555e.....",
        "...e2e22e2e.....",
        "..e22222222e...."
    ], [
        "......7f7.......",
        "..e.bbbbbbbbe...",
        ".e2ebbcbbcb2e5..",
        "ee22e222e2222ee."
    ]))

    // Fiend: horned brown demon that throws fireballs and claws up close
    const FU = [
        "...5........5...",
        "...65......56...",
        "....66666666....",
        "....63666636....",
        "....66777766....",
        "....6e1e1ee6....",
        "...5566666655...",
        "..556666666655..",
        ".55.66666666.55.",
        ".5..66655666..5.",
        ".7..66666666..7.",
        "....66655666....",
        "....666..666...."
    ]
    const fiend = frames(FU, [
        "....55....55....",
        "....55....55....",
        "...555....555..."
    ], [
        "...55......55...",
        "..55........55..",
        ".555........555."
    ], [
        "...5........5...",
        "...65......56...",
        "....66666666....",
        "....63666636....",
        "....66777766....",
        "....6e1e1ee6....",
        "...5566666655...",
        "..556666666655..",
        "355.66666666.553",
        "34..66655666..43",
        "....66666666....",
        "....66655666....",
        "....666..666....",
        "....55....55....",
        "....55....55....",
        "...555....555..."
    ], [
        "......5..5......",
        ".....666666.....",
        "....63666636....",
        "...e66666666e...",
        "..e6666666666e..",
        "..e2666666662e..",
        "...ee666666ee...",
        "....e2e22e2e....",
        "...e22222222e..."
    ], [
        "....5..3...5....",
        "..e66666666666e.",
        ".e2e666e66e662e.",
        "ee222e2222e222ee"
    ])
    FR.push(fiend)

    // Brute: hulking red beast that charges and bites
    const BU = [
        ".....eeeeee.....",
        "...ee222222ee...",
        "..e2224224222e..",
        "..e2222222222e..",
        ".e22e111111e22e.",
        ".e22ee1e1eee22e.",
        "e222eeeeeeee222e",
        "e22222222222222e",
        "e22e22222222e22e",
        ".ee.e222222e.ee.",
        "....e222222e...."
    ]
    FR.push(frames(BU, [
        "....e22..22e....",
        "....e22..22e....",
        "...ee2e..e2ee...",
        "..eee......eee.."
    ], [
        "...e22....22e...",
        "..e22......22e..",
        "..ee2e....e2ee..",
        ".eee........eee."
    ], [
        ".....eeeeee.....",
        "...ee222222ee...",
        "..e2224224222e..",
        "..e2222222222e..",
        ".e22e1ffff1e22e.",
        ".e22ef1ff1fe22e.",
        "e222effffffe222e",
        "e22222222222222e",
        "e22e22222222e22e",
        ".ee.e222222e.ee.",
        "....e222222e....",
        "....e22..22e....",
        "....e22..22e....",
        "...ee2e..e2ee...",
        "..eee......eee.."
    ], [
        "....eeeeeeee....",
        "...e22222222e...",
        "..e2e222222e2e..",
        "..e22eeeeee22e..",
        ".e222222222222e.",
        ".ee2e222222e2ee.",
        "..ee22e22e22ee..",
        "..e2222222222e.."
    ], [
        "..e22e222e22e...",
        ".e2222e22e2222e.",
        "ee222222222222ee",
        "eeeeeeeeeeeeeeee"
    ]))

    // Baron (boss): the fiend body in hell-red with burning eyes
    const bm = control.createBuffer(16)
    for (let i = 0; i < 16; i++) bm[i] = i
    bm[6] = 14; bm[5] = 13; bm[7] = 2; bm[3] = 4; bm[14] = 3
    FR.push(recolor(fiend, bm))

    // pickups: med, clip, shells, shotgun, armor, cells, chaingun, plasma rifle
    SPR_ITEM = [spr([
        "...1111111111...",
        "..111112211111..",
        "..111222222111..",
        "..111112211111..",
        "..111112211111..",
        "..aaaaaaaaaaaa.."
    ]), spr([
        ".....4.4.4......",
        ".....3.3.3......",
        "....88888888....",
        "....86666668....",
        "....86666668....",
        "....88888888...."
    ]), spr([
        "...2222222222...",
        "...2e4e4e4e42...",
        "...2222222222...",
        "...2eeeeeeee2...",
        "...2222222222..."
    ]), spr([
        ".a888888888855..",
        ".9999999996655..",
        "..........555..."
    ]), spr([
        "....cc....cc....",
        "...cccc..cccc...",
        "...cccccccccc...",
        "...ccc1bb1ccc...",
        "...cccbbbbccc...",
        "....cccccccc....",
        "....cccccccc....",
        ".....cccccc....."
    ]), spr([
        "......8888......",
        ".....8cccc8.....",
        ".....8c11c8.....",
        ".....8cccc8.....",
        ".....8bbbb8.....",
        ".....8cccc8.....",
        "......8888......"
    ]), spr([
        ".a99999999655...",
        ".8888888886665..",
        ".a99999999655...",
        "..........555..."
    ]), spr([
        "..ccc8888886....",
        ".c1c99999996655.",
        "..ccc8888886555.",
        "..........55...."
    ])]
    SPR_FIREBALL = spr([
        ".......44.......",
        ".....334433.....",
        "....33414433....",
        "....33444433....",
        ".....334433.....",
        ".......33......."
    ])
    SPR_PLASMA = spr([
        "......bccb......",
        ".....bc11cb.....",
        ".....c1111c.....",
        ".....bc11cb.....",
        "......bccb......"
    ])
    SPR_PUFF = spr([
        "......a.a.......",
        ".....a9a9a......",
        "......9a9.......",
        ".......a........"
    ])
    SPR_BLOOD = spr([
        ".....2...2......",
        "....2e2.2e2.....",
        ".....2e2e2......",
        "....e22e22e.....",
        ".....2e2e.......",
        "......2.2......."
    ])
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
        const texel = sprH / 16
        const u = Math.floor((hx - (screenX - sprH / 2)) / texel)
        let tol = Math.ceil(2 / texel)
        if (tol < 1) tol = 1
        if (tol > 3) tol = 3
        if (u < -tol || u > 15 + tol) continue
        const mask = monsterFrame(m).mask
        for (let k = u - tol; k <= u + tol; k++) {
            if (k >= 0 && k < 16 && ((mask >> k) & 1) != 0) {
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
    const map = MAPS[n]
    grid = []
    doorAmt = []
    openingDoors = []
    monsters = []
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
    image.setPalette(PAL_NORMAL)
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
    if (want == palState) return
    palState = want
    if (want == 0) image.setPalette(PAL_NORMAL)
    else if (want == 1) image.setPalette(PAL_HURT1)
    else if (want == 2) image.setPalette(PAL_HURT2)
    else image.setPalette(PAL_BONUS)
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
    // ceiling and floor: four colour bands each, darkest at the horizon
    const L4 = level * 4
    t.fillRect(0, 0, SCR_W, 10, CEIL[L4])
    t.fillRect(0, 10, SCR_W, 10, CEIL[L4 + 1])
    t.fillRect(0, 20, SCR_W, 14, CEIL[L4 + 2])
    t.fillRect(0, 34, SCR_W, HORIZON - 34, CEIL[L4 + 3])
    t.fillRect(0, HORIZON, SCR_W, 10, FLOOR[L4])
    t.fillRect(0, HORIZON + 10, SCR_W, 12, FLOOR[L4 + 1])
    t.fillRect(0, HORIZON + 22, SCR_W, 12, FLOOR[L4 + 2])
    t.fillRect(0, HORIZON + 34, SCR_W, VIEW_H - HORIZON - 34, FLOOR[L4 + 3])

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

function drawBillboards(t: Image) {
    bbN = 0
    for (const m of monsters) {
        addBB(monsterFrame(m).img, m.x, m.y, K_SCALE[m.kind], 0, m.state == S_PAIN, false)
    }
    for (const it of items) {
        if (it.taken) continue
        addBB(SPR_ITEM[it.kind], it.x, it.y, 0.5, 0, false, false)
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
        let c0 = Math.floor(left / COL_W)
        let c1 = Math.floor((left + sprH) / COL_W)
        if (c1 < 0 || c0 >= COLS) continue
        if (c0 < 0) c0 = 0
        if (c1 >= COLS) c1 = COLS - 1

        let lvl = 0
        if (!b.bright) {
            if (ty > 4.5) lvl++
            if (ty > 8) lvl++
            if (flashT > 0 && lvl > 0) lvl--
        }
        const shade = SHADE[lvl]
        const th = sprH / 16
        const uScale = 16 / sprH
        const tyF = ty * ONE
        const im = b.img

        // neighbouring visible columns sampling the same texture column merge into one span
        let c = c0
        while (c <= c1) {
            if (tyF >= zbuf[c]) { c++; continue }
            const u = Math.floor((c * COL_W + 1 - left) * uScale)
            let c2 = c + 1
            while (c2 <= c1 && tyF < zbuf[c2] && Math.floor((c2 * COL_W + 1 - left) * uScale) == u) c2++
            if (u >= 0 && u <= 15) {
                const x = c * COL_W
                const w = (c2 - c) * COL_W
                let v = 0
                while (v < 16) {
                    const col = im.getPixel(u, v)
                    if (col == 0) { v++; continue }
                    let v2 = v + 1
                    while (v2 < 16 && im.getPixel(u, v2) == col) v2++
                    let y0 = Math.floor(top + v * th)
                    let y1 = Math.floor(top + v2 * th)
                    if (y0 < 0) y0 = 0
                    if (y1 > VIEW_H) y1 = VIEW_H
                    if (y1 > y0) t.fillRect(x, y0, w, y1 - y0, b.flash ? 1 : shade[col])
                    v = v2
                }
            }
            c = c2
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
        t.print("RELOADING", 53, 4, 4, image.font5)
        t.fillRect(56, 12, 48, 3, 15)
        t.fillRect(57, 13, Math.floor(46 * p), 1, 4)
    } else if (switchT == 0 && magNow() == 0) {
        if (Math.floor(control.millis() / 300) % 2 == 0) {
            if (reserveNow() > 0) t.print("TAP B: RELOAD", 41, 4, 4, image.font5)
            else t.print("NO AMMO", 59, 4, 2, image.font5)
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
        const m = image.create(24, 24)
        m.fill(15)
        m.drawLine(4, 9, 2, 1, 13); m.drawLine(5, 9, 3, 1, 13)
        m.drawLine(19, 9, 21, 1, 13); m.drawLine(18, 9, 20, 1, 13)
        m.fillCircle(12, 14, 8, 2)
        m.fillCircle(12, 16, 5, 14)
        m.fillRect(7, 11, 3, 2, 5); m.fillRect(14, 11, 3, 2, 5)
        m.setPixel(8, 11, 1); m.setPixel(15, 11, 1)
        m.fillRect(8, 17, 8, 3, 15)
        m.setPixel(9, 17, 1); m.setPixel(11, 17, 1); m.setPixel(13, 17, 1); m.setPixel(14, 19, 1); m.setPixel(10, 19, 1)
        return m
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

    function noise(x: number, y: number): number {
        return (x * 73 + y * 151 + x * y * 17) % 97
    }

    function makeTile(kind: number): Image {
        const m = image.create(TS, TS)
        for (let y = 0; y < TS; y++)
            for (let x = 0; x < TS; x++) {
                const n = noise(x + kind * 3, y + kind * 5)
                let c = 0
                if (kind == T_GRASS) c = n < 12 ? 6 : (n > 86 ? 12 : 7)
                else if (kind == T_ROAD || kind == T_LINE) {
                    c = n < 10 ? 10 : (n > 92 ? 8 : 9)
                    if (kind == T_LINE && (y == 3 || y == 4) && x < 5) c = 4
                } else if (kind == T_WALK) c = (x == 0 || y == 0) ? 9 : (n < 15 ? 9 : 8)
                else if (kind == T_FLOOR) c = (y % 4 == 0) ? 12 : ((x + Math.idiv(y, 4) * 3) % 8 == 0 ? 12 : 11)
                else if (kind == T_WALL) {
                    const off = (Math.idiv(y, 4) % 2) * 4
                    c = (y % 4 == 3 || (x + off) % 8 == 0) ? 10 : (n < 15 ? 3 : 12)
                } else if (kind == T_ROOF) {
                    c = (y & 1) == 0 ? 9 : 10
                    if (n < 6) c = 8
                } else if (kind == T_CAR) {
                    c = 3
                    if (y == 0 || y == 7) c = 15
                    if (y >= 2 && y <= 5 && x >= 1 && x <= 6) c = 14
                    if ((y == 2 || y == 5) && x >= 1 && x <= 6) c = 13
                    if (x == 0 || x == 7) c = 10
                } else if (kind == T_TREE) {
                    const dx = x - 3.5
                    const dy = y - 3.5
                    const r = dx * dx + dy * dy
                    c = r < 13 ? (n < 30 ? 6 : 7) : (n < 50 ? 10 : 7)
                    if (r < 3) c = 12
                } else if (kind == T_CRATE) {
                    c = 11
                    if (x == 0 || y == 0 || x == 7 || y == 7 || x == y || x == 7 - y) c = 12
                }
                m.setPixel(x, y, c)
            }
        return m
    }

    function add3(list: Image[], src: Image) {
        for (let l = 0; l < 3; l++) list.push(shadeImg(src, l))
    }

    function buildAssets() {
        tileImg = []
        for (let k = 0; k < NT; k++) add3(tileImg, makeTile(k))
        // walker
        let a: Image[] = []
        add3(a, OS.pic([
            "...666....",
            "..66666...",
            "..63636...",
            "..66366...",
            ".6.777.6..",
            "6..7c7..6.",
            "...777....",
            "...7.7....",
            "..77.77...",
            "..9...9..."]))
        add3(a, OS.pic([
            "...666....",
            "..66666...",
            "..63636...",
            "..66366...",
            "6..777..6.",
            ".6.7c7.6..",
            "...777....",
            "...7.7....",
            "...7.7....",
            "...9.9...."]))
        zImg.push(a)
        // runner: pale, blood-soaked shirt
        a = []
        add3(a, OS.pic([
            "...555....",
            "..55555...",
            "..53535...",
            "..55255...",
            "5..222..5.",
            ".5.232.5..",
            "...222....",
            "..2...2...",
            ".22...22..",
            ".9.....9.."]))
        add3(a, OS.pic([
            "...555....",
            "..55555...",
            "..53535...",
            "..55255...",
            ".5.222.5..",
            "5..232..5.",
            "...222....",
            "...2.2....",
            "...2.2....",
            "...9.9...."]))
        zImg.push(a)
        // crawler: low, legless, only the eyes give it away
        a = []
        add3(a, OS.pic([
            "..........",
            "..........",
            "..........",
            "..........",
            "...666....",
            "6.63636.6.",
            ".6666666..",
            "..7c777...",
            "...777....",
            "....3....."]))
        add3(a, OS.pic([
            "..........",
            "..........",
            "..........",
            "..........",
            "...666....",
            ".663636.6.",
            "6.666666..",
            "..777c7...",
            "...777....",
            "...3......"]))
        zImg.push(a)
        // spitter: bloated, yellow boils
        a = []
        add3(a, OS.pic([
            "...666....",
            "..63636...",
            "..66466...",
            ".6777776..",
            "6774747.6.",
            ".7777777..",
            ".7747477..",
            "..77777...",
            "..7...7...",
            "..9...9..."]))
        add3(a, OS.pic([
            "...666....",
            "..63636...",
            "..66466...",
            ".6777776..",
            ".6747477..",
            "67777777..",
            ".7747477.6",
            "..77777...",
            "...7.7....",
            "...9.9...."]))
        zImg.push(a)
        // tank: huge grey brute
        a = []
        add3(a, OS.pic([
            "....8888....",
            "...888888...",
            "...838838...",
            "...888888...",
            ".8888338888.",
            "888899998888",
            "88.899998.88",
            "88.899998.88",
            "8..899998..8",
            "...88..88...",
            "...88..88...",
            "..999..999.."]))
        add3(a, OS.pic([
            "....8888....",
            "...888888...",
            "...838838...",
            "...888888...",
            ".8888338888.",
            "888899998888",
            "88.899998.88",
            "8..899998..8",
            "...899998...",
            "...88..88...",
            "..88....88..",
            "..99....99.."]))
        zImg.push(a)
        // boss: the Abomination
        a = []
        const bossA = OS.pic([
            ".....333333.....",
            "...3322222233...",
            "..322424424223..",
            "..322222222223..",
            ".33221111112233.",
            "3322213131222233",
            "3222222222222223",
            "32.3222222223.23",
            "32.3226666223.23",
            "3..3226666223..3",
            "3..3222222223..3",
            "...3322222233...",
            "...332....233...",
            "...33......33...",
            "..333......333..",
            "..99........99.."])
        add3(a, bossA)
        const bossB = bossA.clone()
        bossB.fillRect(2, 13, 12, 3, 0)
        bossB.fillRect(4, 13, 2, 2, 3); bossB.fillRect(10, 13, 2, 2, 3)
        bossB.fillRect(4, 15, 2, 1, 9); bossB.fillRect(10, 15, 2, 1, 9)
        add3(a, bossB)
        zImg.push(a)

        plImg = [
            OS.pic([
                "...cccc...",
                "..cccccc..",
                "..cccccc..",
                "...cccc...",
                "..bbbbbb..",
                ".5bbbbbb5.",
                ".5bbbbbb5.",
                "..bbbbbb..",
                "..dd..dd..",
                "..99..99.."]),
            OS.pic([
                "...cccc...",
                "..ccccc...",
                "..55ccc...",
                "..f5cc....",
                "...bbb....",
                "..5bbbb...",
                "..5bbbb...",
                "...bbb....",
                "...dd.d...",
                "...99.9..."]),
            OS.pic([
                "...cccc...",
                "..cccccc..",
                "..c5555c..",
                "...5ff5...",
                "..bb55bb..",
                ".5bbbbbb5.",
                ".5bbbbbb5.",
                "..bbbbbb..",
                "..dd..dd..",
                "..99..99.."])
        ]
        plImg.push(OS.flipped(plImg[1]))
        pickImg = [
            OS.pic([".444.", "41414", "44444", "88888"]),
            OS.pic(["11111", "11211", "12221", "11211", "11111"]),
            OS.pic(["22222", "2b4b2", "22222", "2bbb2"]),
            OS.pic(["..1..", ".161.", ".161.", ".161.", "..8.."]),
            OS.pic([".888.", "84448", "84448", "84448", "88888"]),
            OS.pic(["bbbbbbb", "b1bbb1b", "bb1b1bb", "bbb2bbb", "bb1b1bb", "b1bbb1b", "bbbbbbb"])
        ]
        splat = OS.pic([".3.3.", "33233", ".323.", "33.33"])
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
                    if (rnd() < 0.5) setT(x0 + w - 1, y0 + 1, T_FLOOR)
                }
            }
        // wrecked cars and street clutter
        for (let k = 0; k < 10; k++) {
            if (rnd() < 0.5) { const y = roadsY[rint(0, 2)] + rint(0, 1); const x = rint(1, MW - 3); setT(x, y, T_CAR); setT(x + 1, y, T_CAR) }
            else { const x = roadsX[rint(0, 2)] + rint(0, 1); const y = rint(1, MH - 3); setT(x, y, T_CAR); setT(x, y + 1, T_CAR) }
        }
        for (let k = 0; k < 44; k++) {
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
        return [wave, hp, infect, Math.floor(battery), mag, reserve, shells, sgMag, hasSG ? 1 : 0, kills, score, seed]
    }

    function reset(st: number[]) {
        seed = st ? st[11] : randint(1, 99999)
        buildMap()
        px = 20 * TS + 8
        py = 15 * TS + 8
        fxDir = 0; fyDir = 1
        hp = 100; infect = 0; battery = 100; mag = 12; reserve = 36; shells = 0; sgMag = 0; hasSG = false
        weapon = 0; kills = 0; score = 0; wave = 0
        if (st) {
            wave = st[0] - 1; hp = st[1]; infect = st[2]; battery = st[3]; mag = st[4]; reserve = st[5]
            shells = st[6]; sgMag = st[7]; hasSG = st[8] == 1; kills = st[9]; score = st[10]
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
        spawnT = 0.5
        bannerT = 2.4
        music.siren.play()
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
            z.kind = pickKind()
            const w2 = wave >> 1
            const k = z.kind
            z.hp = k == Z_WALK ? 2 + w2 : (k == Z_RUN ? 1 + (wave >> 2) : (k == Z_CRAWL ? 1 + (wave >> 2) :
                (k == Z_SPIT ? 3 + w2 : (k == Z_TANK ? 12 + wave : 50 + wave * 5))))
            const base = Math.min(32, 14 + wave * 1.4)
            z.speed = (k == Z_RUN ? base * 1.6 : (k == Z_CRAWL ? base * 1.2 : (k == Z_SPIT ? base * 0.7 :
                (k == Z_TANK ? base * 0.6 : (k == Z_BOSS ? base * 0.8 : base))))) + Math.random() * 4 - 2
            z.anim = Math.random()
            z.atkCd = 1
            if (k == Z_BOSS) { say("THE ABOMINATION!"); music.bigCrash.play() }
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
        if (controller.left.isPressed()) mx -= 1
        if (controller.right.isPressed()) mx += 1
        if (controller.up.isPressed()) my -= 1
        if (controller.down.isPressed()) my += 1
        if (mx != 0 || my != 0) {
            const inv = (mx != 0 && my != 0) ? 0.7071 : 1
            fxDir = mx * inv
            fyDir = my * inv
            const sp = (46 - infect * 0.12) * dt
            const nx = px + fxDir * sp
            const ny = py + fyDir * sp
            if (freeAt(nx, py, 3)) px = nx
            if (freeAt(px, ny, 3)) py = ny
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
        battery = Math.max(0, battery - dt * 1.1)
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
                score += 1500 + hp * 5
                isNew = OS.submitScore(2, score)
                best = OS.hiScore(2)
                music.powerUp.play()
                OS.clearSave()
                return
            }
            if (extractT < 0) { die("THE CHOPPER LEFT"); return }
        } else if (toSpawn > 0) {
            spawnT -= dt
            if (spawnT <= 0) {
                if (zeds.length < 28) spawnZed()
                spawnT = Math.max(0.35, 1.6 - wave * 0.1)
            }
        } else if (zeds.length == 0) {
            if (wave >= NIGHTS) {
                extractT = 45
                say("RUN TO THE HELICOPTER!")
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
        lBoost = flashT > 0 ? 1.8 : 1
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
                t.fillRect(sx, sy - 4, 16, 2, 3)
                t.fillRect(sx, sy - 4, Math.floor(16 * z.hp / (50 + wave * 5)), 2, 2)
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
            if (pi != 0) t.drawLine(sx + Math.floor(fxDir * 2), sy + 1, sx + Math.floor(fxDir * 6), sy + 1 + Math.floor(fyDir * 6), weapon == 1 ? 11 : 10)
        }

        // objective pointers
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
        const m = image.create(24, 24)
        m.fill(15)
        m.fillCircle(19, 4, 3, 1)
        m.fillCircle(20, 3, 2, 15)
        m.fillCircle(12, 12, 8, 7)
        m.fillRect(6, 7, 12, 2, 6)
        m.fillRect(7, 10, 3, 3, 15); m.fillRect(14, 10, 3, 3, 15)
        m.setPixel(8, 11, 2); m.setPixel(15, 11, 2)
        m.fillRect(8, 15, 8, 3, 15)
        m.setPixel(9, 15, 1); m.setPixel(12, 16, 1); m.setPixel(14, 15, 1)
        m.fillRect(9, 20, 6, 4, 6)
        m.setPixel(17, 14, 2); m.setPixel(18, 15, 2); m.setPixel(18, 17, 2)
        return m
    }

    OS.register(2, "DEAD NIGHT", "Zombie survival horror", "HORROR", start, icon,
        "D-PAD=MOVE / AIM;A=SHOOT;TAP B=RELOAD;HOLD B=SWAP GUN;NO AMMO=A BASHES;GOAL=SURVIVE 10;INFECTED=BITES ADD %;ANTIDOTE=INFECTION-50;BATTERY=LIGHT DRAINS;FLARE=SUPPLY CRATE;NIGHT 10=REACH CHOPPER")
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
            OS.pic(["88988898", "89898989", "a9aa8a9a", "aaaaaaaa", "abaaaaba", "aaaaaaaa", "aaabaaaa", "aaaaaaba"]),
            OS.pic(["aaaaaaaa", "abaaaaba", "aaaabaaa", "abaaaaaa", "aaaaaaaa", "baaaabab", "aaaaaaaa", "aabaaaaa"]),
            OS.pic(["cccccccc", "1c1c1c1c", "dcdddcdd", "d..d..d.", "d..d..d.", "........", "........", "........"]),
            OS.pic(["cccccccc", "c1dddddd", "cdcccccd", "cdc12ccd", "cdcddccd", "cdcccccd", "cddddddd", "dddddddd"])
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
        proneR = OS.pic([
            "...........fff..",
            "bbb777788866266.",
            "bbb777788866222."])
        proneL = OS.flipped(proneR)
        const b0 = OS.pic([
            "...bbb....",
            "..b777f...",
            ".b77f666..",
            ".778866...",
            "b78888866.",
            "b7888886..",
            ".7888866..",
            "..2286....",
            "...666....",
            ".........."])
        ball = [b0, OS.flipped(b0)]
        const b2 = b0.clone(); b2.flipX(); b2.flipY(); ball.push(b2)
        const b3 = b0.clone(); b3.flipY(); ball.push(b3)
        const rm = cmap(13, 12, 13)
        e1R = [soldier(legRun1, rm), soldier(legRun3, rm)]
        e1L = [OS.flipped(e1R[0]), OS.flipped(e1R[1])]
        e2R = soldier(legStand, cmap(10, 11, 3))
        e2L = OS.flipped(e2R)
        turretImg = OS.pic([
            "...dddddddd...",
            "..dccccccccd..",
            ".dcc1cccc1ccd.",
            "dcccccccccccd.",
            "dcdddddddddcd.",
            "dcd2d2d2d2dcd.",
            "dcddddddddddd.",
            "ddddddddddddd."])
        podImg = [OS.pic([
            "1..........1",
            "11.cccccc.11",
            ".1cc4cc4cc1.",
            "..cccccccc..",
            "...dddddd...",
            "....d22d...."]), OS.pic([
            "............",
            "...cccccc...",
            "11cc4cc4cc11",
            "11cccccccc11",
            "...dddddd...",
            "....d22d...."])]
        capImg = OS.pic([
            "4.........4",
            "44.22222.44",
            ".44244424..",
            "..4222224..",
            "...22222...",
            "....222...."])
        coreImg = image.create(16, 22)
        coreImg.fill(13)
        coreImg.drawRect(0, 0, 16, 22, 12)
        coreImg.fillRect(2, 2, 12, 1, 12)
        coreImg.fillRect(2, 19, 12, 1, 15)
        for (let k = 0; k < 4; k++) { coreImg.setPixel(2 + k * 4, 4, 1); coreImg.setPixel(2 + k * 4, 17, 1) }
        coreImg.fillCircle(8, 11, 6, 15)
        medal = OS.pic([".77.", "7447", ".44.", ".44.", ".1.."])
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

    OS.register(8, "IRON STORM", "Run-and-gun commando", "SHOOTER", start, icon,
        "LEFT/RT=RUN;B=JUMP;DOWN+B=DROP THROUGH;A=SHOOT (HOLD);UP=AIM UP;UP+SIDE=AIM DIAGONAL;DOWN=GO PRONE;AIR+DOWN=SHOOT DOWN;PODS=WEAPON DROPS;M=MACHINE GUN;S=SPREAD SHOT;L=PIERCING LASER;GOAL=BLAST THE CORE")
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

// ============================================================
OS.volume("VOLUME 1: ACTION")
OS.boot()
