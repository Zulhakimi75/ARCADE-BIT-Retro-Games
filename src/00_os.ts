// ============================================================
//  BIT-OS  -  game console for MakeCode Arcade (cartridge build)
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  PAGE 1                               PAGE 2
//   HELLBIT      Doom-style FPS          CITY HEIST    open-world crime
//   NITRO RUN    pseudo-3D racer         FIST CLASH    1-on-1 fighter
//   DEAD NIGHT   zombie survival         IRON STORM    run-and-gun
//   MAZE MUNCH   maze chase              NIGHT HUNTER  gothic action
//   BLOCK DROP   falling blocks          CRYSTAL SAGA  turn-based RPG
//   PIP'S QUEST  platformer              DASH RUSH     high-speed runner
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
