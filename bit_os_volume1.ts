// ============================================================
//  BIT-OS  -  game console for MakeCode Arcade
//  micro:bit V2 + arcade shield (160 x 120)
//
//  Paste into arcade.makecode.com -> JavaScript tab -> Download
//
//  VOLUME 1 - six games, sized to fit a micro:bit V2 (checked with a real
//  micro:bit build: about 27-30 KB of flash left free)
//   HELLBIT      Doom-style FPS
//   NITRO RUN    pseudo-3D racer
//   DEAD NIGHT   zombie survival
//   MAZE MUNCH   maze chase
//   PIP'S QUEST  platformer
//   CITY HEIST   open-world crime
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
//  GAME 1: HELLBIT v3 - Doom-style FPS
//   Up/Down walk, Left/Right turn, A fire, tap B reload, hold B swap weapon
// ============================================================
namespace Hellbit {
// ---------- tuning ----------
const MOVE_SPEED = 3.2       // tiles / s forward
const BACK_SPEED = 2.4       // tiles / s backward
const ACCEL = 14             // how fast you reach full speed
const FRICTION = 12          // how fast you stop
const TURN_MIN = 1.4         // rad / s when you first press left/right
const TURN_MAX = 3.8         // rad / s after holding TURN_RAMP seconds
const TURN_RAMP = 0.3
const P_R = 0.22             // player radius

const PISTOL_CD = 0.16
const SHOTGUN_CD = 0.55
const PISTOL_MAG = 15
const SHOTGUN_MAG = 6
const PISTOL_RELOAD = 0.7
const SHOTGUN_RELOAD = 1.0
const SWITCH_TIME = 0.3

// ---------- palette: gritty browns, greys and blood red ----------
const PAL_NORMAL = hex`000000ffffffd01010ff8c1affe0404a2c167a4a26b48454383838686868a0a0a02e4a1e5a8a342418107a0a0a000000`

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

// colour -> one step darker (used for lighting falloff)
const DARK = [0, 10, 14, 2, 3, 13, 5, 6, 15, 8, 9, 13, 11, 15, 5, 15]
const SHADE: number[][] = []
function buildShade() {
    let cur: number[] = []
    for (let i = 0; i < 16; i++) cur.push(i)
    for (let l = 0; l < 4; l++) {
        SHADE.push(cur)
        const nxt: number[] = []
        for (let i = 0; i < 16; i++) nxt.push(DARK[cur[i]])
        cur = nxt
    }
}

// ---------- screen layout ----------
const SCR_W = 160
const SCR_H = screen.height
const HUD_H = 20
const VIEW_H = SCR_H - HUD_H
const HORIZON = VIEW_H >> 1
const COL_W = 2              // 2 = 80 rays. Set to 4 (40 rays) for even more speed.
const COLS = SCR_W / COL_W
const PLANE = 0.66

// ---------- fixed point (integers scaled by 1024) ----------
const FP = 10
const ONE = 1 << FP
const CAMX: number[] = []
function buildCamX() {
    for (let c = 0; c < COLS; c++) CAMX.push(Math.floor((2 * c / COLS - 1) * ONE))
}

// ---------- map ----------
// S stone  # brick  T tech  D door  X exit switch   P player
// g grunt  f fiend  h medkit  a ammo clip  s shells  G shotgun  r armor
const MAP = [
    "SSSSSSSSSSSSSSSSSSSSSSSS",
    "S.....a..S......g...h.sS",
    "S.P......S.............S",
    "S........D....TTTTT....S",
    "S...g....S....TTXTT....S",
    "S........S.....f.......S",
    "SSSSDSSSSS.............S",
    "#......#...#####D#####.S",
    "#..G...#...#.........#.S",
    "#......D...#..g...f..#.S",
    "#..h...#...#.........#.S",
    "####D###...###...#####.S",
    "#......#...............S",
    "#.g..a.#...TTT...TTT...S",
    "#......D...T.....r.T.g.S",
    "#.f....#...T..f....T...S",
    "#......#...TTT...TTT...S",
    "#####.###..............S",
    "#..s.....#....g....a...S",
    "#.......f#.............S",
    "#..g.....D...f......h..S",
    "#.....h..#...........s.S",
    "#..a.....#....r..g.....S",
    "########################"
]
const MW = 24
const MH = 24

const T_BRICK = 1
const T_STONE = 2
const T_TECH = 3
const T_DOOR = 4
const T_EXIT = 5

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
                const off = (Math.idiv(y, 4) % 2) * 4
                if (y % 4 == 3 || (x + off) % 8 == 0) c = 5
                else {
                    c = 6
                    if (y % 4 == 0) c = 7
                    if (n < 10) c = 7
                    else if (n > 90) c = 14
                }
            } else if (kind == T_STONE) {
                const off = (Math.idiv(y, 5) % 2) * 3
                if (y % 5 == 4 || (x + off) % 6 == 0) c = 8
                else {
                    c = 9
                    if (n < 14) c = 10
                    else if (n > 84) c = 8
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
                    }
                    if (y == 13 && (x == 4 || x == 7 || x == 10)) c = 12
                    if (y == 13 && x == 13) c = 2
                } else {
                    if (y == 1 && x >= 2 && x <= 13) c = 2
                    if (y == 2 && x >= 2 && x <= 13) c = 14
                    if (x >= 4 && x <= 11 && y >= 4 && y <= 13) c = 10
                    if (x >= 6 && x <= 9 && y >= 6 && y <= 11) c = 9
                    if (x >= 7 && x <= 8 && y >= 5 && y <= 9) c = 2
                }
            } else if (kind == T_DOOR) {
                c = 9
                if (x % 4 == 0) c = 8
                if (x == 1 || x == 5 || x == 9 || x == 13) c = 10
                if (y == 0 || y == 15 || x == 0 || x == 15) c = 5
                if (y >= 7 && y <= 8) c = ((x + y) % 4 < 2) ? 4 : 15
            }
            im.setPixel(x, y, c)
        }
    }
    return im
}

function shadeImage(src: Image, map: number[]): Image {
    const out = image.create(src.width, src.height)
    for (let y = 0; y < src.height; y++)
        for (let x = 0; x < src.width; x++)
            out.setPixel(x, y, map[src.getPixel(x, y)])
    return out
}

// TEX[tile][light level 0..3]
const TEX: Image[][] = [[]]
function buildTex() {
for (let k = 1; k <= 5; k++) {
    const base = makeTex(k)
    const lv: Image[] = []
    for (let l = 0; l < 4; l++) lv.push(shadeImage(base, SHADE[l]))
    TEX.push(lv)
}
}

// ---------- sprites (rows are bottom-aligned in a 16x16 frame) ----------
const HEX = "0123456789abcdef"
function spr(rows: string[]): Image {
    const im = image.create(16, 16)
    const top = 16 - rows.length
    for (let y = 0; y < rows.length; y++) {
        const r = rows[y]
        for (let x = 0; x < 16; x++) {
            const ch = r.charAt(x)
            if (ch != "." && ch != "") im.setPixel(x, top + y, HEX.indexOf(ch))
        }
    }
    return im
}

// A monster animation frame plus its hitbox: one bit per texture column
// that holds a solid part of the body (at least 2 opaque pixels).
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
function frame(rows: string[]): Frame {
    return new Frame(spr(rows))
}

let FIEND_W1: Frame = null
let FIEND_W2: Frame = null
let FIEND_ATK: Frame = null
let FIEND_DIE: Frame = null
let FIEND_DEAD: Frame = null
let GRUNT_W1: Frame = null
let GRUNT_W2: Frame = null
let GRUNT_ATK: Frame = null
let GRUNT_DIE: Frame = null
let GRUNT_DEAD: Frame = null
let SPR_MED: Image = null
let SPR_CLIP: Image = null
let SPR_SHELLS: Image = null
let SPR_SHOTGUN: Image = null
let SPR_ARMOR: Image = null
let SPR_FIREBALL: Image = null
let SPR_PUFF: Image = null
let SPR_BLOOD: Image = null

function buildSprites() {
    // Fiend: horned brown demon that throws fireballs and claws up close
    const FIEND_UPPER = [
        "...5........5...",
        "...65......56...",
        "....66666666....",
        "....63666636....",
        "....66777766....",
        "....6e7777e6....",
        "...5566666655...",
        "..556666666655.."
    ]
    FIEND_W1 = frame(FIEND_UPPER.concat([
        ".55.66666666.55.",
        ".5..66655666..5.",
        ".7..66666666..7.",
        "....66655666....",
        "....666..666....",
        "....55....55....",
        "....55....55....",
        "...555....555..."
    ]))
    FIEND_W2 = frame(FIEND_UPPER.concat([
        ".55.66666666.55.",
        ".5..66655666..5.",
        ".7..66666666..7.",
        "....66655666....",
        "....666..666....",
        "...55......55...",
        "..55........55..",
        ".555........555."
    ]))
    FIEND_ATK = frame(FIEND_UPPER.concat([
        "355.66666666.553",
        "34..66655666..43",
        "....66666666....",
        "....66655666....",
        "....666..666....",
        "....55....55....",
        "....55....55....",
        "...555....555..."
    ]))
    FIEND_DIE = frame([
        "......5..5......",
        ".....666666.....",
        "....63666636....",
        "...e66666666e...",
        "..e6666666666e..",
        "..e2666666662e..",
        "...ee666666ee...",
        "....e2e22e2e....",
        "...e22222222e..."
    ])
    FIEND_DEAD = frame([
        "....5..3...5....",
        "..e66666666666e.",
        ".e2e666e66e662e.",
        "ee222e2222e222ee"
    ])

    // Grunt: possessed soldier with a rifle
    const GRUNT_UPPER = [
        "......777.......",
        ".....77777......",
        ".....7f7f7......",
        ".....77e77......",
        "......777.......",
        "....bbbbbbb....."
    ]
    GRUNT_W1 = frame(GRUNT_UPPER.concat([
        "...bbcbbbcbb....",
        "...bbcbbbcbb888.",
        "...7bbbbbbb7....",
        "...7.bbbbb.7....",
        ".....55555......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....55.55......",
        "....555.555....."
    ]))
    GRUNT_W2 = frame(GRUNT_UPPER.concat([
        "...bbcbbbcbb....",
        "...bbcbbbcbb888.",
        "...7bbbbbbb7....",
        "...7.bbbbb.7....",
        ".....55555......",
        ".....bb..bb.....",
        "....bb...bb.....",
        "....bb....bb....",
        "....55....55....",
        "...555....555..."
    ]))
    GRUNT_ATK = frame(GRUNT_UPPER.concat([
        "...bbcbbbcbb....",
        "...bbbb888884...",
        "...7bbb7........",
        "....bbbbb.......",
        ".....55555......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....bb.bb......",
        ".....55.55......",
        "....555.555....."
    ]))
    GRUNT_DIE = frame([
        "......777.......",
        ".....7f7f7......",
        "....bbbbbbb.....",
        "...ebbcbbbcbe...",
        "..e2bbbbbbb2e...",
        "...ebbbbbbbe....",
        "....e55555e.....",
        "...e2e22e2e.....",
        "..e22222222e...."
    ])
    GRUNT_DEAD = frame([
        "......7f7.......",
        "..e.bbbbbbbbe...",
        ".e2ebbcbbcb2e5..",
        "ee22e222e2222ee."
    ])

    // pickups
    SPR_MED = spr([
        "...1111111111...",
        "..111112211111..",
        "..111222222111..",
        "..111112211111..",
        "..111112211111..",
        "..aaaaaaaaaaaa.."
    ])
    SPR_CLIP = spr([
        ".....4.4.4......",
        ".....3.3.3......",
        "....88888888....",
        "....86666668....",
        "....86666668....",
        "....88888888...."
    ])
    SPR_SHELLS = spr([
        "...2222222222...",
        "...2e4e4e4e42...",
        "...2222222222...",
        "...2eeeeeeee2...",
        "...2222222222..."
    ])
    SPR_SHOTGUN = spr([
        ".888888888855...",
        ".9999999996655..",
        "..........555..."
    ])
    SPR_ARMOR = spr([
        "....cc....cc....",
        "...cccc..cccc...",
        "...cccccccccc...",
        "...cccbbbbccc...",
        "...cccbbbbccc...",
        "....cccccccc....",
        "....cccccccc....",
        ".....cccccc....."
    ])
    SPR_FIREBALL = spr([
        ".......44.......",
        ".....334433.....",
        "....33444433....",
        "....33444433....",
        ".....334433.....",
        ".......33......."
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
        this.hp = kind == K_GRUNT ? 20 : 60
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

// ---------- build world ----------
let grid: number[] = []
let doorAmt: number[] = []
let openingDoors: number[] = []
let monsters: Monster[] = []
let items: Item[] = []
let fireballs: Shot[] = []
let puffs: Shot[] = []
let bloods: Shot[] = []
let px = 1.5
let py = 1.5
let ang = 0

function buildWorld() {
for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
        const ch = MAP[y].charAt(x)
        const cx = x + 0.5
        const cy = y + 0.5
        let t = 0
        if (ch == "#") t = T_BRICK
        else if (ch == "S") t = T_STONE
        else if (ch == "T") t = T_TECH
        else if (ch == "D") t = T_DOOR
        else if (ch == "X") t = T_EXIT
        else if (ch == "P") { px = cx; py = cy }
        else if (ch == "g") monsters.push(new Monster(K_GRUNT, cx, cy))
        else if (ch == "f") monsters.push(new Monster(K_FIEND, cx, cy))
        else if (ch == "h") items.push(new Item(I_MED, cx, cy))
        else if (ch == "a") items.push(new Item(I_CLIP, cx, cy))
        else if (ch == "s") items.push(new Item(I_SHELLS, cx, cy))
        else if (ch == "G") items.push(new Item(I_SHOTGUN, cx, cy))
        else if (ch == "r") items.push(new Item(I_ARMOR, cx, cy))
        grid.push(t)
        doorAmt.push(0)
    }
}
totalMonsters = monsters.length
}
let totalMonsters = 0

// ---------- player state ----------
let health = 100
let armor = 0
let bullets = 60        // pistol reserve
let shells = 0          // shotgun reserve
let pistolMag = PISTOL_MAG
let shotMag = 0
let hasShotgun = false
let weapon = 0          // 0 pistol, 1 shotgun
let kills = 0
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
let reloadT = 0
let reloadDur = 1
let switchT = 0
let switchTo = 0
let switched = false
let hitMarkT = 0
let aimOnEnemy = false
let aimT = 0
let bHeld = 0
let bSwitchDone = false
let levelDone = false

// movement state
let vx = 0
let vy = 0
let turnVel = 0
let turnHeld = 0
let lastTurn = 0

// cached view direction (updated once per frame)
let cosA = 1
let sinA = 0

let zbuf: number[] = []        // fixed-point perpendicular wall distance per column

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

// True if moving from (x0,y0) to (x1,y1) would push into a living monster
// (or into the player, when a monster is moving). Moving apart is always allowed.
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

// rdx, rdy: ray direction * ONE (ints). Uses pxF / pyF as origin.
// Returns perpendicular distance * ONE (int). All maths stays in small ints.
function castRayFx(rdx: number, rdy: number): number {
    let mx = pxF >> FP
    let my = pyF >> FP
    const adx = rdx < 0 ? -rdx : rdx
    const ady = rdy < 0 ? -rdy : rdy
    // a ray (almost) parallel to an axis never crosses that axis' grid lines:
    // give it a huge side distance so it is never chosen (and nothing overflows)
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

// float wrapper for gameplay code (shooting, exit switch, crosshair)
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
    const walk = Math.floor(m.anim * 4) % 2 == 0
    if (m.kind == K_GRUNT) {
        if (m.state == S_DEAD) return GRUNT_DEAD
        if (m.state == S_DYING) return GRUNT_DIE
        if (m.state == S_ATTACK) return GRUNT_ATK
        if (m.state == S_IDLE) return GRUNT_W1
        return walk ? GRUNT_W1 : GRUNT_W2
    }
    if (m.state == S_DEAD) return FIEND_DEAD
    if (m.state == S_DYING) return FIEND_DIE
    if (m.state == S_ATTACK) return FIEND_ATK
    if (m.state == S_IDLE) return FIEND_W1
    return walk ? FIEND_W1 : FIEND_W2
}

function monScale(m: Monster): number {
    return m.kind == K_GRUNT ? 0.8 : 0.9
}

// Pixel-accurate hitscan against monsters (see v2 notes).
// With cosA/sinA: camera-space depth ty = dot(dir, s), lateral tx = cross / PLANE.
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
        const sprH = VIEW_H / ty * monScale(m)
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
    if (levelDone) return
    const saved = Math.min(armor, Math.idiv(dmg, 3))
    armor -= saved
    health -= dmg - saved
    hurtT = Math.min(0.6, 0.15 + dmg * 0.02)
    music.zapped.play()
    if (health <= 0) {
        health = 0
        finish(false, kills * 100)
    }
}

function damageMonster(m: Monster, dmg: number) {
    m.hp -= dmg
    if (m.hp <= 0) {
        m.state = S_DYING
        m.timer = 0.35
        kills++
        music.smallCrash.play()
        if (m.kind == K_GRUNT) items.push(new Item(I_CLIP, m.x, m.y))
    } else {
        if (m.state == S_IDLE) {
            m.state = S_CHASE
            m.cd = 0.6 + Math.random()
        }
        const painChance = m.kind == K_GRUNT ? 0.7 : 0.35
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

// ---------- weapons: magazines, reload, switching ----------
function magNow(): number { return weapon == 1 ? shotMag : pistolMag }
function reserveNow(): number { return weapon == 1 ? shells : bullets }
function busy(): boolean { return reloadT > 0 || switchT > 0 }

function startReload(): boolean {
    if (busy()) return false
    const cap = weapon == 1 ? SHOTGUN_MAG : PISTOL_MAG
    if (magNow() >= cap || reserveNow() <= 0) return false
    reloadDur = weapon == 1 ? SHOTGUN_RELOAD : PISTOL_RELOAD
    reloadT = reloadDur
    music.knock.play()
    return true
}

function finishReload() {
    if (weapon == 1) {
        const n = Math.min(SHOTGUN_MAG - shotMag, shells)
        shotMag += n
        shells -= n
    } else {
        const n = Math.min(PISTOL_MAG - pistolMag, bullets)
        pistolMag += n
        bullets -= n
    }
    music.thump.play()
}

function startSwitch(to: number) {
    if (busy() || to == weapon) return
    if (to == 1 && !hasShotgun) return
    switchTo = to
    switchT = SWITCH_TIME
    switched = false
}

// ---------- exit switch ----------
// End of the run. Uses the light BIT-OS end card instead of the engine's
// built-in splash/game-over screens, which add a lot of code to the download.
let endWin = false
let endScore = 0
let endBest = 0
let endNew = false
let endT = 0
function finish(win: boolean, sc: number) {
    if (levelDone) return
    levelDone = true
    endWin = win
    endScore = sc
    endNew = OS.submitScore(0, sc)
    endBest = OS.hiScore(0)
    endT = control.millis()
    hurtT = 0                  // stop the damage/bonus tint re-applying this frame
    bonusT = 0
    image.setPalette(PAL_NORMAL)
    palState = 0
    if (win) music.powerUp.play(); else music.wawawawaa.play()
}

function onExitPress() {
    if (levelDone) {
        if (control.millis() - endT > 800) OS.launch(0)      // A: play again
        return
    }
    const d = castRay(cosA, sinA)
    if (rTile == T_EXIT && d < 1.5) finish(true, kills * 100 + health * 10 + 1000)
}

// ---------- movement (4 arrows) ----------
function updateMovement(dt: number) {
    let turn = 0
    if (controller.left.isPressed()) turn -= 1
    if (controller.right.isPressed()) turn += 1
    let fwd = 0
    if (controller.up.isPressed()) fwd += 1
    if (controller.down.isPressed()) fwd -= 1

    // turning: starts slow for precise aim, ramps up when held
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

    // walking: accelerate toward target velocity, friction when released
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

// ---------- main update ----------
let lastTime = 0

function mainUpdate() {
    if (levelDone) return
    const now = control.millis()
    let dt = (now - lastTime) / 1000
    lastTime = now
    if (dt > 0.1) dt = 0.1
    if (dt < 0) dt = 0

    updateMovement(dt)

    // ----- B: tap = reload, hold = switch weapon -----
    if (controller.B.isPressed()) {
        bHeld += dt
        if (!bSwitchDone && bHeld >= 0.4) {
            bSwitchDone = true
            startSwitch(1 - weapon)
        }
    } else if (bHeld > 0) {
        if (bHeld < 0.4) startReload()
        bHeld = 0
        bSwitchDone = false
    }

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
    if (controller.A.isPressed() && fireCd <= 0 && !busy()) {
        if (magNow() > 0) {
            if (weapon == 1) {
                shotMag--
                for (let p = 0; p < 7; p++) fireHitscan((Math.random() - 0.5) * 0.2, 5, 15)
                fireCd = SHOTGUN_CD
                flashT = 0.07
                recoil = 10
                pumpSnd = false
                music.bigCrash.play()
                wakeMonsters(12)
            } else {
                pistolMag--
                fireHitscan((Math.random() - 0.5) * 0.04, 5, 15)
                fireCd = PISTOL_CD
                flashT = 0.05
                recoil = 3
                music.pewPew.play()
                wakeMonsters(10)
            }
            fireAnim = 0
            flashSeed = Math.random() * 6.28
        } else if (reserveNow() > 0) {
            startReload()
        } else if (weapon == 1) {
            startSwitch(0)
        } else {
            fireCd = 0.3
            music.knock.play()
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

        // line of sight is expensive: refresh it ~5 times a second, staggered
        m.losT -= dt
        if (m.losT <= 0) {
            m.losT = 0.15 + Math.random() * 0.1
            m.see = d < 12 && lineOfSight(m.x, m.y, px, py)
        }

        if (m.state == S_IDLE) {
            if (m.see) {
                m.state = S_CHASE
                m.cd = 0.4 + Math.random()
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
                } else {
                    if (d < 1.5) hurtPlayer(randint(6, 18))
                    else if (fireballs.length < 8) {
                        fireballs.push(new Shot(m.x, m.y, dx / d * 4.5, dy / d * 4.5, 5))
                        music.jumpDown.play()
                    }
                    m.cd = 1.4 + Math.random()
                }
                m.state = S_CHASE
            }
            continue
        }

        // chase
        if (m.see && m.cd <= 0) {
            if (m.kind == K_FIEND && d < 1.3) { m.state = S_ATTACK; m.timer = 0.35; continue }
            if (d < 10) { m.state = S_ATTACK; m.timer = 0.45; continue }
        }
        const keep = m.kind == K_FIEND ? 0.9 : 1.8
        if (d > keep && d < 20) {
            const sp = (m.kind == K_FIEND ? 1.4 : 1.1) * dt
            const ex = m.x + dx / d * sp
            const ey = m.y + dy / d * sp
            if (canStand(ex, m.y, 0.25) && !crowded(m.x, m.y, ex, m.y, m)) m.x = ex
            if (canStand(m.x, ey, 0.25) && !crowded(m.x, m.y, m.x, ey, m)) m.y = ey
        }
    }

    // ----- fireballs & effects -----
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
        if (it.kind == I_MED) { if (health < 100) health = Math.min(100, health + 25); else got = false }
        else if (it.kind == I_CLIP) { if (bullets < 200) bullets = Math.min(200, bullets + 10); else got = false }
        else if (it.kind == I_SHELLS) { if (shells < 50) shells = Math.min(50, shells + 4); else got = false }
        else if (it.kind == I_SHOTGUN) {
            if (!hasShotgun) {
                hasShotgun = true
                shotMag = SHOTGUN_MAG
                shells = Math.min(50, shells + 4)
                startSwitch(1)
            } else shells = Math.min(50, shells + 8)
        }
        else if (it.kind == I_ARMOR) { if (armor < 100) armor = 100; else got = false }
        if (got) {
            it.taken = true
            bonusT = 0.2
            if (it.kind == I_SHOTGUN) music.powerUp.play()
            else music.baDing.play()
        }
    }

    // ----- crosshair target check (12x per second is plenty) -----
    aimT -= dt
    if (aimT <= 0) {
        aimT = 0.08
        aimOnEnemy = traceMonster(0, castRay(cosA, sinA)) != null
    }

    // ----- timers & palette flashes -----
    if (flashT > 0) flashT -= dt
    if (hurtT > 0) hurtT -= dt
    if (bonusT > 0) bonusT -= dt
    if (hitMarkT > 0) hitMarkT -= dt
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
    if (dx * cosA + dy * sinA < 0.15) return        // behind the camera: skip early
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
    // ceiling and floor, darker toward the horizon
    t.fillRect(0, 0, SCR_W, 12, 9)
    t.fillRect(0, 12, SCR_W, 16, 8)
    t.fillRect(0, 28, SCR_W, HORIZON - 28, 15)
    t.fillRect(0, HORIZON, SCR_W, 14, 15)
    t.fillRect(0, HORIZON + 14, SCR_W, 14, 13)
    t.fillRect(0, HORIZON + 28, SCR_W, VIEW_H - HORIZON - 28, 5)

    pxF = Math.floor(px * ONE)
    pyF = Math.floor(py * ONE)
    const dX = Math.floor(cosA * ONE)
    const dY = Math.floor(sinA * ONE)
    const plXF = Math.floor(-sinA * PLANE * ONE)
    const plYF = Math.floor(cosA * PLANE * ONE)
    const muzzleLight = flashT > 0
    const FAR1 = (9 * ONE) >> 1     // 4.5 tiles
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
        addBB(monsterFrame(m).img, m.x, m.y, monScale(m), 0, m.state == S_PAIN, false)
    }
    for (const it of items) {
        if (it.taken) continue
        let im = SPR_MED
        if (it.kind == I_CLIP) im = SPR_CLIP
        else if (it.kind == I_SHELLS) im = SPR_SHELLS
        else if (it.kind == I_SHOTGUN) im = SPR_SHOTGUN
        else if (it.kind == I_ARMOR) im = SPR_ARMOR
        addBB(im, it.x, it.y, 0.5, 0, false, false)
    }
    for (const f of fireballs) addBB(SPR_FIREBALL, f.x, f.y, 0.4, 0.3, false, true)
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

        // walk the columns; neighbouring visible columns that sample the same
        // texture column are merged into one wide span -> far fewer fillRects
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

function drawFlash(t: Image, x: number, y: number, r: number) {
    for (let i = 0; i < 6; i++) {
        const a = flashSeed + i * 1.047
        const len = r * (i % 2 == 0 ? 1.9 : 1.3)
        t.drawLine(x, y, x + Math.floor(Math.cos(a) * len), y + Math.floor(Math.sin(a) * len * 0.7), 3)
    }
    t.fillCircle(x, y, r, 3)
    t.fillCircle(x, y, Math.max(1, r - 2), 4)
    if (r > 4) t.fillCircle(x, y, r - 4, 1)
}

function drawHand(t: Image, cx: number, y: number) {
    t.fillRect(cx - 14, y + 10, 28, 14, 11)
    t.fillRect(cx - 14, y + 10, 28, 1, 12)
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
    if (fireAnim < 0.035) drawFlash(t, bx, top - 5, 6)
    else if (fireAnim < 0.07) drawFlash(t, bx, top - 4, 3)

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
    if (fireAnim < 0.05) drawFlash(t, bx, top - 6, 9)
    else if (fireAnim < 0.09) drawFlash(t, bx, top - 5, 5)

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
    } else {
        let pump = 0
        if (fireAnim > 0.12 && fireAnim < 0.42)
            pump = Math.floor(Math.sin((fireAnim - 0.12) / 0.3 * Math.PI) * 9)
        if (reloadT > 0) {
            const p = 1 - reloadT / reloadDur
            if (p > 0.7) pump = Math.floor(Math.sin((p - 0.7) / 0.3 * Math.PI) * 9)
        }
        drawShotgun(t, bx, by, pump)
    }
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

// ----- HUD is rendered into its own image and only redrawn when something changes -----
let hudImg: Image = null
let hMag = -1
let hHp = -1
let hAr = -1
let hW = -1
let hSG = -1
let hB = -1
let hS = -1

function renderHud(t: Image, mag: number) {
    t.fill(9)
    t.drawLine(0, 0, SCR_W - 1, 0, 10)
    t.drawLine(0, HUD_H - 1, SCR_W - 1, HUD_H - 1, 8)
    const seps = [30, 72, 100, 138]
    for (const sx of seps) {
        t.drawLine(sx, 1, sx, HUD_H - 2, 8)
        t.drawLine(sx + 1, 1, sx + 1, HUD_H - 2, 10)
    }
    t.print("" + mag, 4, 2, mag > 0 ? 2 : 8, image.font8)
    t.print("AMMO", 3, 13, 15, image.font5)
    t.print(health + "%", 35, 2, 2, image.font8)
    t.print("HEALTH", 34, 13, 15, image.font5)
    t.print("2", 77, 3, weapon == 0 ? 4 : 10, image.font5)
    t.print("3", 89, 3, !hasShotgun ? 8 : (weapon == 1 ? 4 : 10), image.font5)
    t.print("ARMS", 74, 13, 15, image.font5)
    t.print(armor + "%", 104, 2, 2, image.font8)
    t.print("ARMOR", 104, 13, 15, image.font5)
    t.print("B" + bullets, 141, 3, weapon == 0 ? 4 : 10, image.font5)
    t.print("S" + shells, 141, 11, weapon == 1 ? 4 : 10, image.font5)
}

function drawHud(t: Image) {
    const mag = magNow()
    const sg = hasShotgun ? 1 : 0
    if (mag != hMag || health != hHp || armor != hAr || weapon != hW || sg != hSG || bullets != hB || shells != hS) {
        hMag = mag
        hHp = health
        hAr = armor
        hW = weapon
        hSG = sg
        hB = bullets
        hS = shells
        renderHud(hudImg, mag)
    }
    t.drawImage(hudImg, 0, VIEW_H)
}

let titleT = 3
function render(target: Image) {
    if (levelDone) {
        target.fill(15)
        OS.endCard(target, endWin ? "LEVEL CLEAR" : "YOU DIED", endScore, endBest, endNew, 15, 1, endWin ? 4 : 2)
        OS.center(target, "KILLS " + kills + "/" + totalMonsters, 96, 1, image.font5)
        return
    }
    drawWorld(target)
    drawBillboards(target)
    drawWeapon(target)
    drawCrosshair(target)
    drawPrompts(target)
    drawHud(target)
    if (titleT > 0) {
        titleT -= 0.033
        target.fillRect(20, 30, 120, 30, 15)
        OS.center(target, "HELLBIT", 34, 2, image.font8)
        OS.center(target, "TAP B RELOAD  HOLD B SWAP", 48, 1, image.font5)
    }
}

export function start() {
    PAL_HURT1 = tintPal(255, 0, 0, 0.25)
    PAL_HURT2 = tintPal(255, 0, 0, 0.5)
    PAL_BONUS = tintPal(255, 230, 80, 0.25)
    image.setPalette(PAL_NORMAL)
    buildShade()
    buildCamX()
    buildTex()
    buildSprites()
    buildWorld()
    for (let i = 0; i < COLS; i++) zbuf.push(99 * ONE)
    for (let i = 0; i < 64; i++) bbPool.push(new Billboard())
    hudImg = image.create(SCR_W, HUD_H)
    controller.A.onEvent(ControllerButtonEvent.Pressed, onExitPress)
    controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (levelDone && control.millis() - endT > 800) OS.toMenu() })
    lastTime = control.millis()
    game.onUpdate(mainUpdate)
    scene.createRenderable(0, function (target: Image, camera: scene.Camera) { render(target) })
}

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(15)
        m.drawLine(4, 9, 2, 1, 13); m.drawLine(5, 9, 3, 1, 13)
        m.drawLine(19, 9, 21, 1, 13); m.drawLine(18, 9, 20, 1, 13)
        m.fillCircle(12, 14, 8, 2)
        m.fillRect(7, 11, 3, 2, 5); m.fillRect(14, 11, 3, 2, 5)
        m.fillRect(8, 17, 8, 3, 15)
        m.setPixel(9, 17, 1); m.setPixel(11, 17, 1); m.setPixel(13, 17, 1); m.setPixel(14, 19, 1); m.setPixel(10, 19, 1)
        return m
    }

    OS.register(0, "HELLBIT", "Demon-blasting FPS", "FPS", start, icon)
}

// ============================================================
//  GAME 2: NITRO RUN - pseudo-3D arcade racer
//   Left/Right steer, A or Up accelerate, B or Down brake
//   Reach checkpoints before the timer runs out. Avoid traffic,
//   stay on the tarmac, carry speed through the corners.
//
//  Tech: scanline road renderer (one fillRect batch per row, curvature
//  integrated per row), lookup tables for depth and scale, sprites are
//  pre-scaled once at load so drawing is a single blit each.
// ============================================================
namespace Racer {
    const PAL = hex`000000ffffffe02020801010ffe040ff9020a0d8ff5090e050b030307a206a6a724a4a526a5088202850d8c080101018`
    // 0 - | 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 sky light | 7 sky
    // 8 grass light | 9 grass dark | 10 road | 11 road dark | 12 mountain | 13 night blue | 14 sand | 15 black

    const W = 160
    const H = 120
    const HOR = 52              // horizon row
    const NSEG = 640            // track length in segments (one lap)
    const DEPTH = 60            // depth (segments) represented by the row just under the horizon
    const DRAW = 55             // sprite draw distance (segments)
    const ROAD_PX = 76          // road half-width in pixels at the bottom row
    const MAX_SPEED = 32        // segments / second
    const CHECK_LEN = 220       // segments between checkpoints
    const NCARS = 9
    const SIZES = hex`03000500070009000c000f00130018001d002200`

    const ZT: number[] = []     // depth per screen row
    const PX: number[] = []     // pixels per world unit per row
    const CX: number[] = []     // road centre per row (filled while drawing)
    let CURV: number[] = []
    let MT: number[] = []       // mountain heights (256, wraps)

    class Car {
        z: number
        x: number
        speed: number
        col: number
        laneT: number
        tx: number
        constructor() {
            this.z = 0
            this.x = 0
            this.speed = 0
            this.col = 0
            this.laneT = 0
            this.tx = 0
        }
    }

    let carImgs: Image[][] = []     // [colour][size]
    let treeImgs: Image[] = []
    let signImgs: Image[] = []
    let playerImgs: Image[] = []    // left, centre, right
    let cars: Car[] = []

    // sprite draw list (preallocated)
    const LMAX = 40
    const lDz: number[] = []
    const lX: number[] = []
    const lKind: number[] = []      // 0 car, 1 tree, 2 sign
    const lRef: number[] = []
    let lN = 0

    // state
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
    let state = 0               // 0 countdown, 1 racing, 2 over
    let stateT = 0
    let bgOff = 0
    let msgT = 0
    let msg = ""
    let score = 0
    let best = 0
    let isNew = false
    let engineT = 0
    let last = 0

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

    function makeCar(body: number, dark: number, tilt: number): Image {
        const m = image.create(32, 18)
        m.fillRect(8 + tilt, 0, 16, 7, dark)                 // roof
        m.fillRect(10 + tilt, 1, 12, 4, 13)                  // rear window
        m.fillRect(11 + tilt, 1, 3, 1, 6)                    // glint
        m.fillRect(2, 6, 28, 8, body)                        // body
        m.fillRect(2, 6, 28, 1, 1)
        m.fillRect(2, 12, 28, 2, dark)
        m.fillRect(3, 8, 6, 2, 3); m.fillRect(4, 8, 4, 1, 5)        // tail lights
        m.fillRect(23, 8, 6, 2, 3); m.fillRect(24, 8, 4, 1, 5)
        m.fillRect(13, 9, 6, 3, 1); m.fillRect(14, 10, 4, 1, 15)    // plate
        m.fillRect(1, 13, 30, 2, 15)                                // bumper
        m.fillRect(1, 14, 7, 4, 15); m.fillRect(24, 14, 7, 4, 15)   // tyres
        m.fillRect(2, 15, 5, 1, 11); m.fillRect(25, 15, 5, 1, 11)
        return m
    }

    function makeTree(): Image {
        const m = image.create(16, 28)
        m.fillRect(7, 18, 3, 10, 3)
        m.fillCircle(8, 9, 7, 9)
        m.fillCircle(8, 14, 6, 9)
        m.fillCircle(6, 7, 3, 8)
        m.fillCircle(10, 12, 2, 8)
        m.fillCircle(5, 14, 2, 8)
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

    function buildAssets() {
        for (let y = 0; y < H; y++) {
            if (y <= HOR) { ZT.push(0); PX.push(0); CX.push(80); continue }
            const z = DEPTH / (y - HOR)
            ZT.push(z)
            PX.push(0)
            CX.push(80)
        }
        const zb = ZT[H - 1]
        for (let y = HOR + 1; y < H; y++) PX[y] = ROAD_PX * zb / ZT[y]

        MT = []
        for (let i = 0; i < 256; i++) {
            const a = i * 6.2832 / 256
            MT.push(Math.floor(12 + 6 * Math.sin(a * 3) + 4 * Math.sin(a * 7 + 1) + 2 * Math.sin(a * 17 + 2)))
        }

        const bodies = [7, 4, 1, 8]
        const darks = [13, 5, 10, 9]
        carImgs = []
        for (let c = 0; c < bodies.length; c++) {
            const base = makeCar(bodies[c], darks[c], 0)
            const row: Image[] = []
            for (let s = 0; s < 10; s++) row.push(scaleImg(base, OS.rd(SIZES, s)))
            carImgs.push(row)
        }
        const tree = makeTree()
        const sign = makeSign()
        treeImgs = []
        signImgs = []
        for (let s = 0; s < 10; s++) {
            treeImgs.push(scaleImg(tree, OS.rd(SIZES, s)))
            signImgs.push(scaleImg(sign, OS.rd(SIZES, s)))
        }
        playerImgs = [makeCar(2, 3, -1), makeCar(2, 3, 0), makeCar(2, 3, 1)]
        for (let i = 0; i < LMAX; i++) { lDz.push(0); lX.push(0); lKind.push(0); lRef.push(0) }
    }

    function buildTrack() {
        CURV = []
        let i = 0
        while (i < NSEG) {
            const len = randint(24, 64)
            const k = randint(0, 9)
            let c = 0
            const dir = Math.random() < 0.5 ? -1 : 1
            if (k < 3) c = 0
            else if (k < 7) c = dir * (0.015 + Math.random() * 0.02)
            else c = dir * (0.04 + Math.random() * 0.015)
            for (let j = 0; j < len && i < NSEG; j++) {
                const e = Math.min(1, Math.min(j, len - j) / 10)     // ease in / out
                CURV.push(c * e)
                i++
            }
        }
        for (let j = 0; j < 40; j++) CURV[j] = 0          // straight start/finish
    }

    function reset() {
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
        isNew = false
        cars = []
        for (let i = 0; i < NCARS; i++) {
            const c = new Car()
            c.z = 30 + i * (NSEG / NCARS)
            c.x = [-0.6, 0, 0.6][randint(0, 2)]
            c.tx = c.x
            c.speed = 11 + Math.random() * 10
            c.col = randint(0, 3)
            c.laneT = 2 + Math.random() * 4
            cars.push(c)
        }
        best = OS.hiScore(1)
    }

    function segAt(z: number): number {
        let s = Math.floor(z) % NSEG
        if (s < 0) s += NSEG
        return s
    }

    function sizeIndex(w: number): number {
        for (let s = 0; s < 10; s++) if (OS.rd(SIZES, s) >= w) return s
        return 10 - 1
    }

    // ---------- update ----------
    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now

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
        const gas = state == 1 && (controller.A.isPressed() || controller.up.isPressed())
        const brake = state == 1 && (controller.B.isPressed() || controller.down.isPressed())

        const offroad = Math.abs(playerX) > 1.05
        const top = offroad ? MAX_SPEED * 0.35 : MAX_SPEED
        if (crashT > 0) crashT -= dt
        if (gas && crashT <= 0) speed += (speed < top ? 16 : -20) * dt
        else if (brake) speed -= 36 * dt
        else speed -= 6 * dt
        if (speed > top) speed -= 30 * dt
        if (speed < 0) speed = 0

        // steering grips better at low speed; corners push you outwards
        const sNorm = speed / MAX_SPEED
        if (state != 0) playerX += steer * dt * 2.1 * (0.25 + 0.75 * sNorm) * (speed > 0.5 ? 1 : 0)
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

        // checkpoints & timer
        if (state == 1) {
            timeLeft -= dt
            if (dist >= nextCheck) {
                checks++
                const bonus = Math.max(14, 26 - checks)
                timeLeft += bonus
                nextCheck += CHECK_LEN
                msg = "CHECKPOINT +" + bonus
                msgT = 1.5
                music.baDing.play()
            }
            if (timeLeft <= 0) {
                timeLeft = 0
                state = 2
                score = Math.floor(dist * 10)
                isNew = OS.submitScore(1, score)
                best = OS.hiScore(1)
                music.powerDown.play()
            }
        }
        score = state == 2 ? score : Math.floor(dist * 10)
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
                speed = Math.min(speed, c.speed * 0.5)
                c.z = pos + 1.2
                OS.blip(110, 200)
            }
        }

        // engine note
        engineT -= dt
        if (engineT <= 0 && state == 1) {
            engineT = 0.22
            OS.blip(70 + Math.floor(speed * 7), 60)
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

    function render(t: Image) {
        const sk = shakeT > 0 ? randint(-1, 1) : 0
        // sky + parallax mountains
        t.fillRect(0, 0, W, 22, 7)
        t.fillRect(0, 22, W, HOR - 22, 6)
        const sunX = 120 - (Math.floor(bgOff * 0.3) % 200 + 200) % 200
        if (sunX > -10) t.fillCircle(sunX, 18, 7, 4)
        const off = Math.floor(bgOff)
        for (let x = 0; x < W; x += 4) {
            const h = MT[(x + off) & 255]
            t.fillRect(x, HOR - h, 4, h + 1, 12)
            const h2 = MT[(x * 2 + off * 2 + 97) & 255] >> 1
            t.fillRect(x, HOR - h2, 4, h2 + 1, 13)
        }

        // road, bottom to top, integrating curvature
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
            t.fillRect(Math.floor(l - rum), y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l + rw, y, Math.floor(rum), 1, stripe ? 2 : 1)
            t.fillRect(l, y, rw, 1, stripe ? 10 : 11)
            if (!stripe) {
                const lw = Math.max(1, Math.floor(p * 0.03))
                t.fillRect(Math.floor(cx - p / 3), y, lw, 1, 1)
                t.fillRect(Math.floor(cx + p / 3), y, lw, 1, 1)
            }
        }

        // collect roadside scenery + traffic
        lN = 0
        const step = 6
        for (let s = Math.ceil(pos / step) * step; s < pos + DRAW; s += step) {
            const dz = s - pos
            if (dz < 1) continue
            const si = segAt(s)
            const side = (Math.idiv(si, step) & 1) == 0 ? -1 : 1
            const isSign = Math.abs(CURV[si]) > 0.03 && (Math.idiv(si, step) % 3 == 0)
            addItem(dz, side * (isSign ? 1.45 : 1.8 + (si % 5) * 0.12), isSign ? 2 : 1, 0)
            if (si % 4 == 0) addItem(dz, -side * 2.4, 1, 0)
        }
        for (let i = 0; i < cars.length; i++) {
            let dz = cars[i].z - pos
            if (dz < 0) dz += NSEG
            if (dz > 0.6 && dz < DRAW) addItem(dz, cars[i].x, 0, i)
        }
        // far to near
        for (let i = 1; i < lN; i++) {
            const d = lDz[i], x = lX[i], k = lKind[i], r = lRef[i]
            let j = i - 1
            while (j >= 0 && lDz[j] < d) {
                lDz[j + 1] = lDz[j]; lX[j + 1] = lX[j]; lKind[j + 1] = lKind[j]; lRef[j + 1] = lRef[j]
                j--
            }
            lDz[j + 1] = d; lX[j + 1] = x; lKind[j + 1] = k; lRef[j + 1] = r
        }
        for (let i = 0; i < lN; i++) {
            let y = Math.floor(HOR + DEPTH / lDz[i])
            if (y >= H) y = H - 1
            if (y <= HOR) continue
            const p = PX[y]
            const sx = CX[y] + lX[i] * p
            let im: Image
            if (lKind[i] == 0) im = carImgs[cars[lRef[i]].col][sizeIndex(0.42 * p)]
            else if (lKind[i] == 1) im = treeImgs[sizeIndex(0.55 * p)]
            else im = signImgs[sizeIndex(0.4 * p)]
            if (sx + im.width < 0 || sx - im.width > W) continue
            t.drawTransparentImage(im, Math.floor(sx - (im.width >> 1)), y - im.height + 1)
        }

        // player car
        const vis = steerVis < -0.35 ? 0 : (steerVis > 0.35 ? 2 : 1)
        const bounce = (shakeT > 0 || (Math.abs(playerX) > 1.05 && speed > 3)) ? randint(0, 1) : 0
        t.drawTransparentImage(playerImgs[vis], 64 + sk, 99 - bounce)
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
        t.print("SCORE", 3, 2, 1, image.font5)
        t.print("" + score, 3, 9, 4, image.font5)
        t.print("BEST", 133, 2, 1, image.font5)
        t.print("" + Math.max(best, state == 2 ? best : 0), 133, 9, 4, image.font5)
        const kmh = Math.floor(speed * 9)
        t.fillRect(2, 110, 44, 8, 15)
        t.fillRect(3, 111, Math.floor(42 * speed / MAX_SPEED), 6, speed > MAX_SPEED * 0.9 ? 2 : 5)
        t.print(kmh + "KM/H", 108, 111, 1, image.font5)

        if (state == 0) {
            const n = "" + Math.ceil(stateT)
            t.fillRect(70, 34, 20, 16, 15)
            t.print(n, 77, 38, 4, image.font8)
        }
        if (msgT > 0 && state != 2) OS.center(t, msg, 22, Math.floor(msgT * 8) % 2 == 0 ? 4 : 1, image.font5)
        if (state == 2) OS.endCard(t, "TIME UP", score, best, isNew, 15, 1, 4)
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(15)
        buildAssets()
        reset()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == 2 && speed < 1) reset()
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (state == 2 && speed < 1) OS.toMenu()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fillRect(0, 0, 24, 9, 9)
        m.fillRect(0, 9, 24, 15, 7)
        for (let y = 9; y < 24; y++) {
            const hw = 2 + (y - 9)
            m.fillRect(12 - hw, y, hw * 2, 1, 15)
            if (y % 4 < 2) m.setPixel(12, y, 1)
        }
        m.fillRect(6, 16, 12, 5, 2); m.fillRect(8, 13, 8, 3, 2); m.fillRect(9, 14, 6, 1, 8)
        m.fillRect(6, 21, 3, 2, 15); m.fillRect(15, 21, 3, 2, 15)
        m.setPixel(7, 18, 5); m.setPixel(16, 18, 5)
        return m
    }

    OS.register(1, "NITRO RUN", "Pseudo-3D racer", "RACING", start, icon)
}

// ============================================================
//  GAME 3: DEAD NIGHT - top-down zombie survival horror
//   D-pad move (you face where you walk), A shoot, B reload
//   Out of ammo? A swings a melee bash. Survive the waves.
//
//  Tech: per-tile lighting (flashlight cone + ambient falloff) using
//  pre-shaded tile images, so the darkness costs nothing per pixel.
//  Zombies path-find with a BFS flow field rebuilt 4x per second
//  (one search serves every zombie), hitscan uses ray/circle maths.
// ============================================================
namespace Zombie {
    const PAL = hex`000000e8e8e0c01818600808ffd040d8b0906a9a503a5a30707880484e582c30386a4a2a3a28142a4a6a162030000000`
    // 1 white | 2 blood | 3 dark red | 4 yellow | 5 skin | 6 zombie green | 7 dark green
    // 8 grey | 9 dark grey | 10 darker | 11 brown | 12 dark brown | 13 night blue | 14 deep blue | 15 black
    const DARK = hex`0000080003000f000b000b0007000a0009000a000e000c000f000e000f000f00`

    const MW = 40
    const MH = 30
    const TS = 8
    const VW = 160
    const VH = 112
    const T_GRASS = 0
    const T_ROAD = 1
    const T_FLOOR = 2
    const T_WALL = 3
    const T_CAR = 4
    const T_TREE = 5
    const T_CRATE = 6
    const NT = 7

    class Zed {
        x: number
        y: number
        hp: number
        speed: number
        atkCd: number
        anim: number
        hitT: number
        runner: boolean
        alive: boolean
        constructor() {
            this.x = 0; this.y = 0; this.hp = 1; this.speed = 10; this.atkCd = 0
            this.anim = 0; this.hitT = 0; this.runner = false; this.alive = true
        }
    }
    class Pick {
        x: number
        y: number
        kind: number      // 0 ammo, 1 medkit
        life: number
        constructor(x: number, y: number, k: number) { this.x = x; this.y = y; this.kind = k; this.life = 15 }
    }
    class Spark {
        x: number
        y: number
        vx: number
        vy: number
        life: number
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.life = 0 }
    }

    let map: Buffer = null
    let solid: Buffer = null
    let flow: Buffer = null
    let queue: number[] = []
    let tileImg: Image[] = []      // [type*3 + light]
    let zedImg: Image[] = []       // [frame*3 + light], runner at +6
    let plImg: Image[] = []        // up, left, down, right
    let ammoImg: Image = null
    let medImg: Image = null
    let zeds: Zed[] = []
    let picks: Pick[] = []
    let fx: Spark[] = []

    // player
    let px = 0
    let py = 0
    let fxDir = 0
    let fyDir = 1
    let hp = 100
    let mag = 12
    let reserve = 36
    let fireCd = 0
    let reloadT = 0
    let hurtT = 0
    let flashT = 0
    let tracerT = 0
    let tx2 = 0
    let ty2 = 0
    let walkT = 0
    // game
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
    let deadT = 0
    let score = 0
    let best = 0
    let isNew = false
    let camX = 0
    let camY = 0
    let last = 0

    // ---------- assets ----------
    function shadeImg(src: Image, lv: number): Image {
        const out = src.clone()
        for (let k = 0; k < lv; k++)
            for (let y = 0; y < out.height; y++)
                for (let x = 0; x < out.width; x++) {
                    const c = out.getPixel(x, y)
                    if (c) out.setPixel(x, y, OS.rd(DARK, c))
                }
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
                if (kind == T_GRASS) c = n < 12 ? 6 : (n > 88 ? 10 : 7)
                else if (kind == T_ROAD) c = n < 10 ? 10 : (n > 92 ? 8 : 9)
                else if (kind == T_FLOOR) c = ((x + y) % 4 == 0) ? 12 : 11
                else if (kind == T_WALL) {
                    const off = (Math.idiv(y, 4) % 2) * 4
                    c = (y % 4 == 3 || (x + off) % 8 == 0) ? 10 : (n < 15 ? 3 : 12)
                } else if (kind == T_CAR) {
                    c = 13
                    if (y == 0 || y == 7 || x == 0 || x == 7) c = 10
                    if (y >= 2 && y <= 5 && x >= 2 && x <= 5) c = 14
                    if (n < 14) c = 11
                } else if (kind == T_TREE) {
                    const dx = x - 3.5
                    const dy = y - 3.5
                    c = dx * dx + dy * dy < 13 ? (n < 25 ? 6 : 7) : 7
                    if (dx * dx + dy * dy > 13) c = n < 50 ? 10 : 7
                } else if (kind == T_CRATE) {
                    c = 11
                    if (x == 0 || y == 0 || x == 7 || y == 7 || x == y || x == 7 - y) c = 12
                }
                m.setPixel(x, y, c)
            }
        return m
    }

    function buildAssets() {
        tileImg = []
        for (let k = 0; k < NT; k++) {
            const base = makeTile(k)
            for (let l = 0; l < 3; l++) tileImg.push(shadeImg(base, l))
        }
        const z1 = OS.pic([
            "..666...",
            ".63636..",
            ".66666..",
            "776667..",
            "6.777.6.",
            "..777...",
            "..7.7...",
            ".77..7.."])
        const z2 = OS.pic([
            "..666...",
            ".63636..",
            ".66666..",
            ".766677.",
            ".6777.6.",
            "..777...",
            "..7.7...",
            "..7..77."])
        const r1 = OS.pic([
            "..555...",
            ".53535..",
            ".55555..",
            "225552..",
            "5.222.5.",
            "..222...",
            "..2.2...",
            ".22..2.."])
        zedImg = []
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(z1, l))
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(z2, l))
        for (let l = 0; l < 3; l++) zedImg.push(shadeImg(r1, l))
        plImg = [
            OS.pic(["...88...", "..8558..", "..5555..", ".d9dd9d.", ".d9dd9d.", "..dddd..", "..9..9..", "..9..9.."]),
            OS.pic(["..888...", ".85558..", "885555..", ".dddd9..", "9ddd9d..", ".dddd...", ".9..9...", ".9..9..."]),
            OS.pic(["..8888..", "..5555..", "..1551..", ".dddddd.", "9dddddd9", "..dddd..", "..9..9..", "..9..9.."]),
            OS.pic(["...888..", "..85558.", "..555588", "..9dddd.", "..d9ddd9", "...dddd.", "...9..9.", "...9..9."])
        ]
        ammoImg = OS.pic([".444.", "41414", "44444", "88888"])
        medImg = OS.pic(["11111", "11211", "12221", "11211", "11111"])
        for (let i = 0; i < MW * MH; i++) queue.push(0)
        for (let i = 0; i < 40; i++) fx.push(new Spark())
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
        map = Buffer.create(MW * MH)
        solid = Buffer.create(MW * MH)
        flow = Buffer.create(MW * MH)
        map.fill(T_GRASS)
        const roadsX = [10, 20, 30]
        const roadsY = [8, 15, 22]
        for (const rx of roadsX) for (let y = 0; y < MH; y++) { setT(rx, y, T_ROAD); setT(rx + 1, y, T_ROAD) }
        for (const ry of roadsY) for (let x = 0; x < MW; x++) { setT(x, ry, T_ROAD); setT(x, ry + 1, T_ROAD) }
        // buildings in the blocks between roads
        const bx = [1, 12, 22, 32]
        const bxe = [9, 19, 29, 38]
        const by = [1, 10, 17, 24]
        const bye = [7, 14, 21, 28]
        for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++) {
                if (Math.random() < 0.3) continue
                const w = randint(4, bxe[i] - bx[i])
                const h = randint(3, bye[j] - by[j])
                const x0 = bx[i] + randint(0, bxe[i] - bx[i] - w + 1)
                const y0 = by[j] + randint(0, bye[j] - by[j] - h + 1)
                const hollow = w >= 5 && h >= 4 && Math.random() < 0.6
                for (let y = y0; y < y0 + h; y++)
                    for (let x = x0; x < x0 + w; x++) {
                        const edge = x == x0 || y == y0 || x == x0 + w - 1 || y == y0 + h - 1
                        setT(x, y, hollow && !edge ? T_FLOOR : T_WALL)
                    }
                if (hollow) {           // doors
                    setT(x0 + (w >> 1), y0 + h - 1, T_FLOOR)
                    setT(x0, y0 + (h >> 1), T_FLOOR)
                    if (Math.random() < 0.5) setT(x0 + w - 1, y0 + 1, T_FLOOR)
                }
            }
        // props
        for (let k = 0; k < 9; k++) {
            const horiz = Math.random() < 0.5
            if (horiz) { const y = roadsY[randint(0, 2)] + randint(0, 1); const x = randint(1, MW - 3); setT(x, y, T_CAR); setT(x + 1, y, T_CAR) }
            else { const x = roadsX[randint(0, 2)] + randint(0, 1); const y = randint(1, MH - 3); setT(x, y, T_CAR); setT(x, y + 1, T_CAR) }
        }
        for (let k = 0; k < 40; k++) {
            const x = randint(1, MW - 2)
            const y = randint(1, MH - 2)
            if (tileT(x, y) == T_GRASS) setT(x, y, Math.random() < 0.7 ? T_TREE : T_CRATE)
        }
        for (let x = 0; x < MW; x++) { setT(x, 0, T_WALL); setT(x, MH - 1, T_WALL) }
        for (let y = 0; y < MH; y++) { setT(0, y, T_WALL); setT(MW - 1, y, T_WALL) }
        // clear the start crossroads
        for (let y = 13; y <= 18; y++) for (let x = 18; x <= 23; x++) if (isSolidT(tileT(x, y))) setT(x, y, T_ROAD)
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
    function reset() {
        buildMap()
        px = 20 * TS + 8
        py = 15 * TS + 8
        fxDir = 0; fyDir = 1
        hp = 100; mag = 12; reserve = 36
        fireCd = 0; reloadT = 0; hurtT = 0; flashT = 0; tracerT = 0
        wave = 0; toSpawn = 0; spawnT = 0; breakT = 2.5; kills = 0
        zeds = []; picks = []
        for (const f of fx) f.life = 0
        dead = false; deadT = 0; isNew = false
        best = OS.hiScore(2)
        buildFlow()
    }

    function startWave() {
        wave++
        toSpawn = 4 + wave * 3
        spawnT = 0.5
        bannerT = 2.2
        music.siren.play()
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
            z.runner = wave >= 3 && Math.random() < 0.25
            z.hp = 2 + (wave >> 1) - (z.runner ? 1 : 0)
            z.speed = Math.min(34, 15 + wave * 1.5) * (z.runner ? 1.5 : 1) + Math.random() * 4 - 2
            z.anim = Math.random()
            zeds.push(z)
            toSpawn--
            return
        }
    }

    function burst(x: number, y: number, n: number, sp: number) {
        for (const f of fx) {
            if (n <= 0) break
            if (f.life > 0) continue
            const a = Math.random() * 6.28
            const v = sp * (0.4 + Math.random() * 0.6)
            f.x = x; f.y = y; f.vx = Math.cos(a) * v; f.vy = Math.sin(a) * v; f.life = 0.35 + Math.random() * 0.3
            n--
        }
    }

    function hitZed(z: Zed, dmg: number, kx: number, ky: number) {
        z.hp -= dmg
        z.hitT = 0.1
        const nx = z.x + kx * 3
        const ny = z.y + ky * 3
        if (freeAt(nx, ny, 3)) { z.x = nx; z.y = ny }
        burst(z.x, z.y, 4, 30)
        if (z.hp <= 0) {
            z.alive = false
            kills++
            burst(z.x, z.y, 8, 45)
            const r = Math.random()
            if (r < 0.25) picks.push(new Pick(z.x, z.y, 0))
            else if (r < 0.35) picks.push(new Pick(z.x, z.y, 1))
            OS.blip(120, 80)
        }
    }

    // wall distance along a unit ray (2px steps, max 150)
    function wallDist(ox: number, oy: number, dx: number, dy: number): number {
        for (let d = 0; d < 150; d += 2) if (solidPx(ox + dx * d, oy + dy * d)) return d
        return 150
    }

    function shoot() {
        const wd = wallDist(px, py, fxDir, fyDir)
        let best: Zed = null
        let bestD = wd
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            const along = rx * fxDir + ry * fyDir
            if (along <= 0 || along >= bestD) continue
            const perp = rx * fyDir - ry * fxDir
            if (perp * perp < 20) { best = z; bestD = along }
        }
        tx2 = px + fxDir * bestD
        ty2 = py + fyDir * bestD
        tracerT = 0.06
        flashT = 0.06
        if (best) hitZed(best, 1, fxDir, fyDir)
        else burst(tx2, ty2, 2, 20)
        music.pewPew.play()
    }

    function melee() {
        let any = false
        for (const z of zeds) {
            if (!z.alive) continue
            const rx = z.x - px
            const ry = z.y - py
            if (rx * rx + ry * ry < 13 * 13 && rx * fxDir + ry * fyDir > -2) { hitZed(z, 1, fxDir * 2, fyDir * 2); any = true }
        }
        OS.blip(any ? 200 : 90, 50)
    }

    function update() {
        const now = control.millis()
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
        last = now
        if (dead) { deadT += dt; return }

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
            const sp = 44 * dt
            const nx = px + fxDir * sp
            const ny = py + fyDir * sp
            if (freeAt(nx, py, 3)) px = nx
            if (freeAt(px, ny, 3)) py = ny
            walkT += dt
        }

        fireCd -= dt
        if (reloadT > 0) {
            reloadT -= dt
            if (reloadT <= 0) {
                const n = Math.min(12 - mag, reserve)
                mag += n
                reserve -= n
                OS.blip(500, 40)
            }
        }
        if (controller.A.isPressed() && fireCd <= 0 && reloadT <= 0) {
            if (mag > 0) { mag--; shoot(); fireCd = 0.2 }
            else if (reserve > 0) reloadT = 1.1
            else { melee(); fireCd = 0.4 }
        }

        // ----- waves -----
        if (toSpawn > 0) {
            spawnT -= dt
            if (spawnT <= 0) {
                if (zeds.length < 32) spawnZed()
                spawnT = Math.max(0.35, 1.6 - wave * 0.1)
            }
        } else if (zeds.length == 0) {
            breakT -= dt
            if (breakT <= 0) { startWave(); breakT = 4 }
        }
        if (bannerT > 0) bannerT -= dt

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
            const sp = z.speed * dt * (z.hitT > 0 ? 0.3 : 1)
            const nx = z.x + vx * sp
            const ny = z.y + vy * sp
            if (freeAt(nx, z.y, 3)) z.x = nx
            if (freeAt(z.x, ny, 3)) z.y = ny
            if (d2 < 8 * 8 && z.atkCd <= 0) {
                z.atkCd = 1
                hp -= z.runner ? 8 : 12
                hurtT = 0.3
                music.zapped.play()
                if (hp <= 0) {
                    hp = 0
                    dead = true
                    score = kills * 10 + Math.max(0, wave - 1) * 50
                    isNew = OS.submitScore(2, score)
                    best = OS.hiScore(2)
                    music.wawawawaa.play()
                }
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
                if (d2 < 36 && d2 > 0.01) {
                    const d = Math.sqrt(d2)
                    const push = (6 - d) * 0.25
                    const ux = dx / d * push
                    const uy = dy / d * push
                    if (freeAt(a.x - ux, a.y - uy, 3)) { a.x -= ux; a.y -= uy }
                    if (freeAt(b.x + ux, b.y + uy, 3)) { b.x += ux; b.y += uy }
                }
            }
        }

        // ----- pickups -----
        for (let i = picks.length - 1; i >= 0; i--) {
            const p = picks[i]
            p.life -= dt
            if (p.life <= 0) { picks.removeAt(i); continue }
            if ((p.x - px) * (p.x - px) + (p.y - py) * (p.y - py) < 49) {
                if (p.kind == 0) reserve = Math.min(99, reserve + 12)
                else hp = Math.min(100, hp + 30)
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
        flicker = Math.random() < 0.02 ? 0.75 : Math.min(1, flicker + dt * 2)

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
    function lightAt(wx: number, wy: number): number {
        const dx = wx - px
        const dy = wy - py
        const d2 = (dx * dx + dy * dy) / (flicker * flicker)
        const boost = flashT > 0 ? 1.8 : 1
        if (d2 < 14 * 14 * boost) return 0
        const dot = dx * fxDir + dy * fyDir
        if (dot > 0 && dot * dot > d2 * 0.7 * flicker) {
            if (d2 < 44 * 44 * boost) return 0
            if (d2 < 66 * 66 * boost) return 1
            if (d2 < 86 * 86 * boost) return 2
            return 3
        }
        if (d2 < 24 * 24 * boost) return 1
        if (d2 < 34 * 34 * boost) return 2
        return 3
    }

    function render(t: Image) {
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
        // pickups
        for (const p of picks) {
            if (p.life < 3 && Math.floor(p.life * 8) % 2 == 0) continue
            if (lightAt(p.x, p.y) == 3) continue
            t.drawTransparentImage(p.kind == 0 ? ammoImg : medImg, Math.floor(p.x - camX) - 2, Math.floor(p.y - camY) - 2)
        }
        // zombies (red eyes glow in the dark)
        for (const z of zeds) {
            const sx = Math.floor(z.x - camX) - 4
            const sy = Math.floor(z.y - camY) - 4
            if (sx < -8 || sy < -8 || sx > VW || sy > VH) continue
            const l = lightAt(z.x, z.y)
            if (l == 3) {
                if (Math.floor(z.anim * 3) % 4 != 0) { t.setPixel(sx + 2, sy + 1, 2); t.setPixel(sx + 4, sy + 1, 2) }
                continue
            }
            const frame = z.runner ? 2 : (Math.floor(z.anim * 4) % 2)
            if (z.hitT > 0) t.drawTransparentImage(zedImg[frame * 3], sx, sy)
            else t.drawTransparentImage(zedImg[frame * 3 + l], sx, sy)
            if (z.hitT > 0) t.setPixel(sx + 3, sy + 3, 2)
        }
        // blood / sparks
        for (const f of fx) if (f.life > 0) t.setPixel(Math.floor(f.x - camX), Math.floor(f.y - camY), f.life > 0.3 ? 2 : 3)
        // tracer + muzzle flash
        if (tracerT > 0) {
            t.drawLine(Math.floor(px - camX + fxDir * 5), Math.floor(py - camY + fyDir * 5), Math.floor(tx2 - camX), Math.floor(ty2 - camY), 4)
            t.fillCircle(Math.floor(px - camX + fxDir * 6), Math.floor(py - camY + fyDir * 6), 2, 4)
        }
        // player
        let pi = 2
        if (Math.abs(fxDir) > Math.abs(fyDir)) pi = fxDir < 0 ? 1 : 3
        else pi = fyDir < 0 ? 0 : 2
        const bob = Math.floor(walkT * 8) % 2
        if (!(hurtT > 0 && Math.floor(hurtT * 30) % 2 == 0)) t.drawTransparentImage(plImg[pi], Math.floor(px - camX) - 4, Math.floor(py - camY) - 4 - bob)

        // HUD
        t.fillRect(0, VH, VW, 8, 14)
        t.fillRect(2, VH + 2, 40, 4, 3)
        t.fillRect(2, VH + 2, Math.floor(40 * hp / 100), 4, hp > 30 ? 2 : (Math.floor(control.millis() / 150) % 2 == 0 ? 2 : 1))
        const ammoS = reloadT > 0 ? "RELOAD" : (mag + "/" + reserve)
        t.print(ammoS, 46, VH + 2, mag == 0 ? 2 : 4, image.font5)
        t.print("W" + wave, 96, VH + 2, 1, image.font5)
        t.print("K" + kills, 124, VH + 2, 8, image.font5)

        if (hurtT > 0) { t.drawRect(0, 0, VW, VH, 2); t.drawRect(1, 1, VW - 2, VH - 2, 3) }
        if (bannerT > 0) {
            OS.center(t, "WAVE " + wave, 40, Math.floor(bannerT * 6) % 2 == 0 ? 2 : 1, image.font8)
            OS.center(t, "SURVIVE", 52, 8, image.font5)
        }
        if (wave == 0 && breakT > 0) OS.center(t, "THEY ARE COMING...", 40, 8, image.font5)
        if (mag == 0 && reserve == 0 && !dead) OS.center(t, "NO AMMO - A TO BASH", 4, 2, image.font5)
        else if (mag == 0 && reloadT <= 0 && !dead) OS.center(t, "B: RELOAD", 4, 4, image.font5)
        if (dead && deadT > 0.8) OS.endCard(t, "YOU DIED", score, best, isNew, 15, 1, 2)
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(15)
        buildAssets()
        reset()
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (dead) { if (deadT > 1) OS.toMenu(); return }
            if (reloadT <= 0 && mag < 12 && reserve > 0) { reloadT = 1.1; OS.blip(300, 40) }
        })
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (dead && deadT > 1) reset()
        })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(15)
        m.fillCircle(12, 11, 8, 7)
        m.fillRect(6, 7, 12, 2, 6)
        m.fillRect(7, 10, 3, 3, 15); m.fillRect(14, 10, 3, 3, 15)
        m.setPixel(8, 11, 2); m.setPixel(15, 11, 2)
        m.fillRect(8, 15, 8, 3, 15)
        m.setPixel(9, 15, 1); m.setPixel(12, 16, 1); m.setPixel(14, 15, 1)
        m.fillRect(9, 19, 6, 5, 6)
        m.setPixel(17, 13, 2); m.setPixel(18, 14, 2)
        return m
    }

    OS.register(2, "DEAD NIGHT", "Zombie survival", "HORROR", start, icon)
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
//  Tech: walls and pellets pre-rendered once; eating a pellet clears
//  4 pixels instead of redrawing the maze. Tile-step movement with
//  exact sub-tile progress so speed is frame-rate independent.
// ============================================================
namespace Maze {
    const MAP = [
        "#####################",
        "#.........#.........#",
        "#o##.###..#..###.##o#",
        "#...................#",
        "#.##.#.#######.#.##.#",
        "#....#....#....#....#",
        "#####.###.#.###.#####",
        "#####.#.......#.#####",
        "#####.#.##-##.#.#####",
        "     ...#GGG#...     ",
        "#####.#.#####.#.#####",
        "#####.#.......#.#####",
        "#####.#.#####.#.#####",
        "#.........#.........#",
        "#o.#.....###.....#.o#",
        "#....#.#.....#.#....#",
        "#.###...#.#.#...###.#",
        "#...................#",
        "#####################"
    ]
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
        gemImg = OS.pic(["..5..", ".545.", "54145", ".545.", "..5.."])

        kind = Buffer.create(MW * MH)
        dots = Buffer.create(MW * MH)
        for (let y = 0; y < MH; y++)
            for (let x = 0; x < MW; x++) {
                const ch = MAP[y].charAt(x)
                kind[y * MW + x] = ch == "#" ? K_WALL : (ch == "-" ? K_GATE : (ch == "G" ? K_HOUSE : K_OPEN))
            }
        wallsImg = renderWalls(9, 8)
        wallsWhite = renderWalls(1, 1)
        dotsImg = image.create(MW * CS, MH * CS)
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
                const ch = MAP[y].charAt(x)
                const i = y * MW + x
                dots[i] = ch == "." ? 1 : (ch == "o" ? 2 : 0)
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
            if (stateT <= 0) { level++; refillDots(); placeActors(); state = 0; stateT = 1.5 }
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

    function render(t: Image) {
        const flash = state == 3 && Math.floor(stateT * 6) % 2 == 0
        t.drawImage(flash ? wallsWhite : wallsImg, OX, OY)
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

        if (state == 0) OS.center(t, level > 1 ? "LEVEL " + level : "READY!", OY + 11 * CS, 5, image.font5)

        // side panel
        const x = 130
        t.fillRect(x - 2, 0, 32, 120, 15)
        t.drawLine(x - 2, 0, x - 2, 119, 12)
        t.print("SCORE", x, 4, 1, image.font5)
        t.print("" + score, x, 12, 5, image.font5)
        t.print("HIGH", x, 24, 1, image.font5)
        t.print("" + Math.max(best, score), x, 32, 5, image.font5)
        t.print("LEVEL", x, 44, 1, image.font5)
        t.print("" + level, x, 52, 9, image.font5)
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
        const m = image.create(24, 24)
        m.fill(15)
        m.drawRect(0, 0, 24, 24, 8)
        m.drawLine(5, 5, 18, 5, 8); m.drawLine(5, 5, 5, 12, 8)
        m.drawLine(18, 11, 18, 18, 8); m.drawLine(10, 18, 18, 18, 8)
        for (let k = 0; k < 5; k++) m.setPixel(8 + k * 2, 9, 13)
        m.fillRect(3, 14, 5, 5, 6); m.setPixel(6, 15, 1); m.fillRect(7, 16, 1, 2, 15)
        m.fillRect(12, 12, 5, 4, 2); m.setPixel(13, 13, 1); m.setPixel(15, 13, 1)
        m.fillRect(19, 2, 3, 3, 13)
        return m
    }

    OS.register(3, "MAZE MUNCH", "Maze chase", "ARCADE", start, icon)
}

// ============================================================
//  GAME 6: PIP'S QUEST - side-scrolling platformer
//   Left/Right run, A or Up jump (hold for higher), B hold to sprint
//   Stomp beetles, collect coins (100 = extra life), bump gem blocks,
//   avoid spikes and pits, reach the flag. Every level is generated
//   from its number, longer and harder each time.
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
        constructor(x: number, y: number) { this.x = x; this.y = y; this.vx = -22; this.vy = 0; this.dead = 0; this.flat = false }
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
    let bugImg: Image[] = []
    let bugFlat: Image = null
    let heartImg: Image = null
    let hillsFar: Image = null
    let hillsNear: Image = null
    let cloudImg: Image = null
    let bugs: Bug[] = []
    let parts: Part[] = []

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
    let midX = 0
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
    function buildAssets() {
        tileImg = [null,
            OS.pic(["77777777", "76777677", "e7e77e7e", "eeeeeeee", "eedeeeee", "eeeeeede", "eeeeeeee", "edeeeeee"]),
            OS.pic(["eeeeeeee", "eedeeeee", "eeeeeede", "eeeeeeee", "edeeeeee", "eeeeedee", "eeeeeeee", "eeedeeee"]),
            OS.pic(["dddddddd", "d1111ddb", "d1ddddeb", "d1ddddeb", "d1ddddeb", "ddddddeb", "deeeeeeb", "bbbbbbbb"]),
            OS.pic(["44444444", "45555554", "45511554", "45111154", "45511554", "45555554", "45555554", "44444444"]),
            OS.pic(["eeeeeeee", "edddddde", "edeeeede", "edeeeede", "edeeeede", "edeeeede", "edddddde", "eeeeeeee"]),
            OS.pic(["........", "........", "..1...1.", "..1...1.", ".111.111", ".111.111", "11111111", "bbbbbbbb"]),
            OS.pic(["..5555..", ".554455.", ".545555.", ".545555.", ".545555.", ".545555.", ".554455.", "..5555.."]),
            OS.pic(["...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b...", "...1b..."]),
            OS.pic(["...55...", "..5445..", "...1222.", "...12222", "...12222", "...1222.", "...122..", "...1b..."]),
            OS.pic(["........", "........", "........", "..777...", ".77677..", "7777677.", "77777777", "77777777"])
        ]
        coin2 = OS.pic(["...55...", "..5445..", "..5455..", "..5455..", "..5455..", "..5455..", "..5445..", "...55..."])
        const body = ["...44...", "..4444..", ".44441f4", ".4444444", ".7777744", ".441114.", "..4114.."]
        heroR = [
            OS.pic(body.concat(["..f..f.."])),
            OS.pic(body.concat(["..f...f."])),
            OS.pic(body.concat(["...ff..."])),
            OS.pic(["...44...", "..4444..", ".44441f4", ".4444444", "77777744", ".441114.", ".f4114f.", "........"])
        ]
        heroL = []
        for (const im of heroR) { const c = im.clone(); c.flipX(); heroL.push(c) }
        bugImg = [
            OS.pic(["..aaaa..", ".aaaaaa.", "aa1aa1aa", "aafaafaa", "aaaaaaaa", ".f.ff.f."]),
            OS.pic(["..aaaa..", ".aaaaaa.", "aa1aa1aa", "aafaafaa", "aaaaaaaa", "f..ff..f"])
        ]
        bugFlat = OS.pic(["aaaaaaaa", "a1aaaa1a", "ffffffff"])
        heartImg = OS.pic([".22.22.", "2222222", "2222222", ".22222.", "..222..", "...2..."])
        cloudImg = OS.pic(["....1111......", "..11111111.11.", ".1111111111111", "11111111111111", ".111111111111."])
        hillsFar = image.create(VW, 40)
        hillsNear = image.create(VW, 30)
        for (let i = 0; i < VW; i++) {
            const a = i * 6.2832 / VW
            const h1 = Math.floor(22 + 8 * Math.sin(a * 2) + 4 * Math.sin(a * 5 + 1))
            hillsFar.fillRect(i, 40 - h1, 1, h1, 6)
            const h2 = Math.floor(14 + 6 * Math.sin(a * 3 + 2) + 3 * Math.sin(a * 7))
            hillsNear.fillRect(i, 30 - h2, 1, h2, 7)
            if ((i * 7) % 11 == 0) hillsNear.setPixel(i, 30 - h2 + 3, 6)
        }
        for (let i = 0; i < 24; i++) parts.push(new Part())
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

    function generate() {
        seed = level * 7919 + 17
        LW = Math.min(150 + level * 25, 300)
        tiles = Buffer.create(LW * LH)
        bugs = []
        const gapChance = Math.min(0.12 + level * 0.025, 0.28)
        const maxGap = level < 3 ? 2 : 3
        let tx = 0
        let h = 3
        while (tx < LW) {
            let len = rint(4, 9)
            let gap = false
            if (tx < 14) { len = 14; h = 3 }
            else if (tx > LW - 18) len = LW - tx
            else if (rnd() < gapChance) gap = true
            else h = Math.max(2, Math.min(6, h + rint(-2, 2)))
            if (gap) {
                const g = rint(2, maxGap)
                // coin arc over the gap
                for (let k = 0; k < g; k++) setT(tx + k, LH - h - 3 - (k > 0 && k < g - 1 ? 1 : 0), T_COIN)
                tx += g
                continue
            }
            for (let k = 0; k < len && tx + k < LW; k++) {
                const col = tx + k
                for (let yy = LH - h; yy < LH; yy++) setT(col, yy, yy == LH - h ? T_GRASS : T_DIRT)
                if (rnd() < 0.12) setT(col, LH - h - 1, T_BUSH)
            }
            const inPlay = tx > 16 && tx < LW - 20
            if (inPlay && len >= 5) {
                // floating platform with coins and maybe a gem block
                if (rnd() < 0.55) {
                    const pl = rint(3, Math.min(5, len - 1))
                    const px = tx + rint(0, len - pl)
                    const py = LH - h - 4
                    if (py > 2) {
                        for (let k = 0; k < pl; k++) {
                            setT(px + k, py, rnd() < 0.3 ? T_GEM : T_STONE)
                            if (rnd() < 0.6) setT(px + k, py - 1, T_COIN)
                        }
                    }
                }
                if (rnd() < 0.35 + level * 0.06) bugs.push(new Bug((tx + rint(1, len - 2)) * TS, (LH - h - 1) * TS))
                if (level > 1 && rnd() < 0.18 + level * 0.03) {
                    const sx = tx + rint(2, len - 2)
                    if (getT(sx, LH - h - 4) == 0) setT(sx, LH - h - 1, T_SPIKE)
                }
            }
            tx += len
        }
        // goal flag and checkpoint
        flagX = LW - 9
        for (let yy = 0; yy < LH; yy++) if (solidT(getT(flagX, yy))) { for (let k = 1; k <= 7; k++) setT(flagX, yy - k, k == 7 ? T_FLAG : T_POLE); break }
        midX = Math.floor(LW / 2) * TS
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

    function bump(tx: number, ty: number) {
        bumpT = 0.15
        bumpI = ty * LW + tx
        if (getT(tx, ty) == T_GEM) {
            setT(tx, ty, T_USED)
            coins++
            score += 200
            sparkle(tx * TS + 4, ty * TS - 4, 5)
            OS.blip(1300, 60)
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
        if (inv > 0 || state != 0) return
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
        camX = Math.max(0, x - 60)
    }

    function startLevel() {
        generate()
        checkX = 3 * TS
        respawn()
        state = 4
        stateT = 1.6
    }

    function newGame() {
        lives = 3
        coins = 0
        score = 0
        level = 1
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
                } else { respawn(); state = 0 }
            }
            return
        }
        if (state == 2) {
            stateT -= dt
            if (stateT <= 0) { level++; startLevel() }
            return
        }

        // ----- input -----
        let dir = 0
        if (controller.left.isPressed()) dir -= 1
        if (controller.right.isPressed()) dir += 1
        const jumpDown = controller.A.isPressed() || controller.up.isPressed()
        const top = controller.B.isPressed() ? SPRINT : RUN
        if (jumpDown && !jumpHeld) jumpBuf = BUFFER
        jumpHeld = jumpDown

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
        if (onGround) coyote = COYOTE
        else coyote -= dt
        if (jumpBuf > 0) jumpBuf -= dt
        if (jumpBuf > 0 && coyote > 0) {
            vy = -JUMP_V - Math.abs(vx) * 0.25
            onGround = false
            coyote = 0
            jumpBuf = 0
            OS.blip(520, 40)
        }
        if (!jumpDown && vy < -JUMP_CUT) vy = -JUMP_CUT
        vy = Math.min(MAX_FALL, vy + GRAV * dt)

        // ----- move with sub-steps (never more than 3px at once) -----
        onGround = false
        let mx = vx * dt
        let my = vy * dt
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(my)) / 3))
        for (let s = 0; s < steps; s++) {
            moveX(mx / steps)
            moveY(my / steps)
        }
        if (x < 0) { x = 0; vx = 0 }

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
                } else if (t == T_POLE || t == T_FLAG) {
                    if (state == 0) {
                        state = 2
                        stateT = 2.2
                        score += 1000 + Math.max(0, (LH - ty) * 100)
                        music.powerUp.play()
                    }
                }
            }
        if (x > midX && checkX < midX) { checkX = midX; OS.blip(900, 80) }
        if (y > LH * TS + 8) die()

        // ----- beetles -----
        for (let i = bugs.length - 1; i >= 0; i--) {
            const b = bugs[i]
            if (Math.abs(b.x - x) > 200) continue        // asleep off-screen
            if (b.dead) {
                b.dead += dt
                if (!b.flat) {          // knocked off: tumble out of the level
                    b.vy += GRAV * dt
                    b.y += b.vy * dt
                }
                if (b.dead > 2) bugs.removeAt(i)
                continue
            }
            b.vy = Math.min(MAX_FALL, b.vy + GRAV * dt)
            let ny = b.y + b.vy * dt
            if (solidAt(b.x + 1, ny + 6) || solidAt(b.x + 6, ny + 6)) {
                ny = Math.floor((ny + 6) / TS) * TS - 6
                b.vy = 0
                // turn at walls and ledges
                const ahead = b.vx > 0 ? b.x + 8 : b.x - 1
                if (solidAt(ahead, ny + 2) || !solidAt(ahead, ny + 8) || getT(Math.floor(ahead / TS), Math.floor((ny + 2) / TS)) == T_SPIKE) b.vx = -b.vx
            }
            b.y = ny
            b.x += b.vx * dt
            if (b.y > LH * TS + 8) { bugs.removeAt(i); continue }
            // player contact
            if (x + PW > b.x + 1 && x < b.x + 7 && y + PH > b.y + 1 && y < b.y + 6) {
                if (vy > 0 && y + PH - b.y < 7) {
                    b.dead = 1
                    b.flat = true
                    vy = jumpDown ? -JUMP_V : -190
                    score += 100
                    dust(b.x + 4, b.y + 4, 4)
                    OS.blip(300, 60)
                } else hurt()
            }
        }
        if (inv > 0) inv -= dt

        // ----- camera: look ahead in the facing direction, eased -----
        const target = x + facing * 22 - VW / 2
        camX += (target - camX) * Math.min(1, dt * 5)
        camX = Math.max(0, Math.min(LW * TS - VW, camX))
    }

    // ---------- render ----------
    function render(t: Image) {
        const cx = Math.floor(camX)
        t.fill(9)
        // parallax
        const cOff = Math.floor(cx * 0.15) % 200
        for (let k = 0; k < 3; k++) t.drawTransparentImage(cloudImg, ((k * 70 - cOff) % 210 + 210) % 210 - 30, 12 + k * 7)
        const f = Math.floor(cx * 0.3) % VW
        t.drawTransparentImage(hillsFar, -f, 60)
        t.drawTransparentImage(hillsFar, VW - f, 60)
        const n = Math.floor(cx * 0.55) % VW
        t.drawTransparentImage(hillsNear, -n, 80)
        t.drawTransparentImage(hillsNear, VW - n, 80)
        t.fillRect(0, 110, VW, 10, 7)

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
        // beetles
        for (const b of bugs) {
            const sx = Math.floor(b.x) - cx
            if (sx < -8 || sx > VW) continue
            if (b.dead) {
                if (b.flat) t.drawTransparentImage(bugFlat, sx, Math.floor(b.y) + 3)
                else t.drawTransparentImage(bugImg[0], sx, Math.floor(b.y))
            } else t.drawTransparentImage(bugImg[Math.floor(animT * 6) % 2], sx, Math.floor(b.y))
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y), p.c)

        // hero
        if (!(inv > 0 && Math.floor(inv * 16) % 2 == 0)) {
            let fr = 0
            if (state == 1 || !onGround) fr = 3
            else if (Math.abs(vx) > 5) fr = 1 + Math.floor(animT * 2) % 2
            const im = facing > 0 ? heroR[fr] : heroL[fr]
            t.drawTransparentImage(im, Math.floor(x) - cx - 1, Math.floor(y))
        }

        // HUD
        for (let i = 0; i < 3; i++) {
            if (i < hp) t.drawTransparentImage(heartImg, 3 + i * 9, 3)
            else t.drawRect(3 + i * 9, 3, 7, 6, 2)
        }
        t.drawTransparentImage(tileImg[T_COIN], 34, 2)
        t.print("x" + coins, 43, 3, 1, image.font5)
        t.print("" + score, 74, 3, 1, image.font5)
        t.print("L" + level + " x" + Math.max(0, lives), 124, 3, 1, image.font5)

        if (state == 4) {
            t.fillRect(40, 44, 80, 22, 15)
            OS.center(t, "LEVEL " + level, 48, 5, image.font8)
            OS.center(t, "LIVES " + lives, 58, 1, image.font5)
        }
        if (state == 2) OS.center(t, "LEVEL CLEAR!", 40, Math.floor(stateT * 6) % 2 == 0 ? 5 : 1, image.font8)
        if (state == 3) OS.endCard(t, "GAME OVER", score, best, isNew, 15, 1, 5)
    }

    export function start() {
        scene.setBackgroundColor(9)
        buildAssets()
        newGame()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) newGame() })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (state == 3) OS.toMenu() })
        last = control.millis()
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    // menu icon (drawn in the default palette; only the menu uses it)
    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(9)
        m.fillCircle(19, 4, 2, 1); m.fillCircle(17, 5, 2, 1)
        m.fillRect(0, 18, 24, 6, 14); m.fillRect(0, 18, 24, 2, 7)
        m.fillRect(14, 11, 8, 3, 13); m.drawRect(14, 11, 8, 3, 14)
        m.fillCircle(17, 7, 2, 5); m.setPixel(17, 7, 4)
        m.fillRect(4, 10, 6, 6, 4); m.fillRect(5, 9, 4, 1, 4)
        m.setPixel(8, 11, 1); m.setPixel(9, 11, 15)
        m.fillRect(4, 13, 6, 1, 7)
        m.fillRect(5, 16, 1, 2, 15); m.fillRect(8, 16, 1, 2, 15)
        return m
    }

    OS.register(5, "PIP'S QUEST", "Platform adventure", "ACTION", start, icon)
}

// ============================================================
//  GAME 7: CITY HEIST - top-down open-world crime
//   ON FOOT  D-pad walk, A shoot, B steal / enter the nearest car
//   IN A CAR Up gas, Down brake/reverse, Left/Right steer,
//            A shoot ahead, B get out (when slow)
//   Deliver stolen cars to the green garage for cash. Crimes raise
//   your WANTED stars (1-5): more police cars, cops on foot who shoot
//   and can bust you. Stay out of police sight to lose the stars.
//
//  Tech: one 42x42 tile city in a Buffer; tile art picked once at
//  generation; cars pre-rotated to 16 angles at load (no rotation at
//  draw time); traffic follows right-hand lanes with a tiny grid
//  rule (no pathfinding); police share one BFS flow field rebuilt
//  3x per second; far entities are recycled around the player.
// ============================================================
namespace Heist {
    const PAL = hex`000000ffffffe03030801818ffe040ff903080c0ff3060e04aa0402a6a2a505058303038a0a0a88a5a3ad8b888101010`
    // 1 white | 2 red | 3 dark red | 4 yellow | 5 orange | 6 light blue | 7 blue | 8 grass
    // 9 dark green | 10 asphalt | 11 dark grey | 12 light grey | 13 brown roof | 14 tan | 15 black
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
    const CAR_MAX = 95
    const COP_MAX = 90
    const MAX_CIV_CARS = 9
    const MAX_PEDS = 10

    class Car {
        x: number; y: number; ang: number; spd: number; col: number; hp: number
        driver: number              // 0 empty, 1 civilian, 2 player, 3 police
        dir: number; nextDir: number; inInter: boolean; stuckT: number; revT: number; deployT: number; dead: boolean
        constructor(x: number, y: number, dir: number, col: number, driver: number) {
            this.x = x; this.y = y; this.dir = dir; this.ang = DIRANG[dir]; this.spd = 0; this.col = col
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

    let map: Buffer = null
    let vis: Buffer = null
    let flow: Buffer = null
    let queue: number[] = []
    let tileImgs: Image[] = []
    let carImgs: Image[] = []       // [col*16 + angle]
    let wreckImg: Image = null
    let pedImgs: Image[] = []       // [col*2 + frame], col 5 = cop, col 6 = player
    let deadImg: Image = null
    let starOn: Image = null
    let starOff: Image = null
    let cashImg: Image = null
    let cars: Car[] = []
    let peds: Ped[] = []
    let parts: Part[] = []
    let clock: OS.Clock = null

    // player
    let px = 0
    let py = 0
    let fx = 0
    let fy = 1
    let hp = 100
    let car: Car = null
    let money = 0
    let heat = 0
    let seenT = 0
    let bustT = 0
    let fireCd = 0
    let tracerT = 0
    let trX = 0
    let trY = 0
    let hurtT = 0
    let starFlash = 0
    let walkT = 0
    let shake = 0
    // world
    let camX = 0
    let camY = 0
    let flowT = 0
    let spawnT = 0
    let goalX = 0
    let goalY = 0
    let msg = ""
    let msgT = 0
    let state = 0                   // 0 play, 1 wasted, 2 busted
    let stateT = 0
    let best = 0
    let spawnX = 0
    let spawnY = 0

    // ---------- art ----------
    function tile(base: number, spk: number, seed: number): Image {
        const m = image.create(TS, TS)
        m.fill(base)
        for (let i = 0; i < 6; i++) m.setPixel((seed * 7 + i * 13) % 8, (seed * 3 + i * 5) % 8, spk)
        return m
    }

    function buildArt() {
        // tile art indices: 0 road, 1-4 lane dashes, 5 sidewalk, 6 grass, 7 tree, 8.. buildings (3 roofs x top/mid/bottom)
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
        side.drawLine(0, 0, 7, 0, 11); side.drawLine(0, 0, 0, 7, 11)
        tileImgs.push(side)
        tileImgs.push(tile(8, 9, 2))
        const tree = tile(8, 9, 3)
        tree.fillCircle(4, 4, 3, 9); tree.setPixel(3, 3, 8); tree.setPixel(5, 2, 8)
        tileImgs.push(tree)
        const roofs = [13, 11, 3]
        for (let r = 0; r < 3; r++)
            for (let part = 0; part < 3; part++) {
                const m = image.create(TS, TS)
                m.fill(roofs[r])
                if (part == 0) m.fillRect(0, 0, 8, 2, 12)              // lit edge
                if (part == 2) m.fillRect(0, 6, 8, 2, 15)              // shadow
                if (part == 1 && r != 1) { m.fillRect(2, 2, 3, 3, 11); m.setPixel(3, 3, 12) }   // AC unit
                tileImgs.push(m)
            }

        // cars: draw one facing east, rotate into 16 images per colour
        const bodies = [2, 7, 4, 12, 9, 1]          // last = police
        carImgs = []
        for (let c = 0; c < bodies.length; c++) {
            const b = image.create(12, 12)
            b.fillRect(1, 3, 10, 6, bodies[c])
            b.fillRect(4, 4, 4, 4, c == 5 ? 15 : 11)            // roof (police: black)
            b.fillRect(7, 4, 1, 4, 6)                           // windscreen
            b.setPixel(10, 3, 4); b.setPixel(10, 8, 4)          // headlights
            b.setPixel(1, 3, 3); b.setPixel(1, 8, 3)            // tail lights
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
                carImgs.push(m)
            }
        }
        wreckImg = image.create(12, 12)
        wreckImg.fillRect(1, 3, 10, 6, 11); wreckImg.fillRect(3, 4, 5, 4, 15); wreckImg.setPixel(5, 5, 5)

        const shirts = ["2", "7", "5", "9", "d", "7", "1"]
        const hair = ["f", "d", "f", "e", "f", "f", "f"]
        pedImgs = []
        for (let i = 0; i < shirts.length; i++) {
            const s = shirts[i]
            const h = i == 5 ? "b" : hair[i]
            for (let f = 0; f < 2; f++) {
                const rows = [
                    ".." + h + h + "..",
                    "." + h + h + h + h + ".",
                    s + s + h + h + s + s,
                    s + s + s + s + s + s,
                    "." + s + s + s + s + ".",
                    f == 0 ? "e....e" : ".e..e."]
                pedImgs.push(OS.pic(rows))
            }
        }
        deadImg = OS.pic(["..22..", ".2332.", "223322", ".2.32."])
        starOn = OS.pic(["...4...", "..444..", "4444444", ".44444.", ".44.44.", "4.....4"])
        starOff = OS.pic(["...b...", "..b.b..", "bb...bb", ".b...b.", ".b.b.b.", "b.....b"])
        cashImg = OS.pic(["88888", "81418", "88888"])
        for (let i = 0; i < 24; i++) parts.push(new Part())
        for (let i = 0; i < MW * MH; i++) queue.push(0)
    }

    // ---------- city ----------
    function buildCity() {
        map = Buffer.create(MW * MH)
        vis = Buffer.create(MW * MH)
        flow = Buffer.create(MW * MH)
        const blockKind: number[] = []
        for (let i = 0; i < 36; i++) blockKind.push(Math.random() < 0.22 ? -1 : randint(0, 2))
        blockKind[2 * 6 + 2] = -1                    // central park = hospital / spawn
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
                    const tree = (bx == 3 || bx == 6) && (by == 3 || by == 6) && Math.random() < 0.7
                    map[i] = tree ? T_TREE : T_GRASS
                    vis[i] = tree ? 7 : 6
                } else {
                    map[i] = T_BLD
                    vis[i] = 8 + k * 3 + (by == 3 ? 0 : (by == 6 ? 2 : 1))
                }
            }
        spawnX = 2 * 64 + 36
        spawnY = 2 * 64 + 36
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

    // next waypoint towards the player along the flow field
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
        if (car) { car.hp -= d; if (car.hp <= 0) explode(car) }
        else { hp -= d; hurtT = 0.25 }
        if (hp <= 0) { hp = 0; endRun(1) }
    }
    function killPed(p: Ped, byPlayer: boolean) {
        if (!p.alive) return
        p.alive = false
        p.deadT = 0
        burst(p.x, p.y, 6, 2, 30)
        if (byPlayer) addHeat(p.cop ? 2 : 1)
        if (Math.random() < 0.6) {
            const c = new Ped(p.x + 3, p.y, false, 0)
            c.alive = false; c.deadT = -1; c.shootT = randint(5, 40)     // reused as a cash drop
            peds.push(c)
        }
        OS.blip(140, 60)
    }
    function explode(c: Car) {
        if (c.dead) return
        c.dead = true
        c.spd = 0
        burst(c.x, c.y, 16, 5, 60)
        burst(c.x, c.y, 8, 4, 40)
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
        stateT = 2.8
        music.wawawawaa.play()
    }

    function respawn() {
        money = Math.floor(money * (state == 2 ? 0.7 : 0.8))
        state = 0
        hp = 100
        heat = 0
        car = null
        px = spawnX
        py = spawnY
        cars = cars.filter(c => c.driver != 3)
        peds = peds.filter(p => !p.cop)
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
        const vx = Math.cos(c.ang) * c.spd * dt
        const vy = Math.sin(c.ang) * c.spd * dt
        let hit = false
        if (!blocked(c.x + vx, c.y, 4)) c.x += vx; else hit = true
        if (!blocked(c.x, c.y + vy, 4)) c.y += vy; else hit = true
        if (hit) {
            if (Math.abs(c.spd) > 35) {
                c.hp -= Math.abs(c.spd) / 8
                burst(c.x + Math.cos(c.ang) * 5, c.y + Math.sin(c.ang) * 5, 3, 4, 30)
                if (c == car) { shake = 0.15; OS.blip(90, 60) }
                if (c.hp <= 0) explode(c)
            }
            c.spd *= -0.3
        }
        // run people over
        if (Math.abs(c.spd) > 25) {
            for (const p of peds)
                if (p.alive && dist2(p.x, p.y, c.x, c.y) < 30) killPed(p, c.driver == 2)
        }
    }

    function drive(c: Car, throttle: number, steer: number, dt: number) {
        const max = c.driver == 3 ? COP_MAX : CAR_MAX
        if (throttle > 0) c.spd += (c.spd < 0 ? 170 : 75) * dt
        else if (throttle < 0) c.spd -= (c.spd > 0 ? 170 : 60) * dt
        else c.spd -= OS.sgn(c.spd) * Math.min(Math.abs(c.spd), 45 * dt)
        if (c.spd > max) c.spd = max
        if (c.spd < -38) c.spd = -38
        const grip = Math.min(1, Math.abs(c.spd) / 35)
        c.ang += steer * 3.0 * grip * (c.spd < 0 ? -1 : 1) * dt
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
        // stuck behind a wreck or a parked car: give up and turn around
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
        if (DIRX[c.dir] != 0) c.y += (m * 64 + (c.dir == 0 ? 12 : 4) - c.y) * Math.min(1, dt * 4)
        else c.x += (k * 64 + (c.dir == 1 ? 4 : 12) - c.x) * Math.min(1, dt * 4)
        const inter = (c.x % 64) < 16 && (c.y % 64) < 16
        if (inter && !c.inInter) {
            const opts: number[] = []
            for (let d = 0; d < 4; d++) {
                if (d == (c.dir + 2) % 4) continue
                if ((d == 0 && k >= NK) || (d == 2 && k <= 0) || (d == 1 && m >= NK) || (d == 3 && m <= 0)) continue
                opts.push(d)
                if (d == c.dir) opts.push(d)            // going straight is twice as likely
            }
            c.nextDir = opts.length > 0 ? opts[randint(0, opts.length - 1)] : (c.dir + 2) % 4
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
        if (!car && d2 < 30 * 30) throttle = -1          // brake next to a suspect on foot
        if (Math.abs(c.spd) < 6 && throttle > 0) c.stuckT += dt; else c.stuckT = 0
        if (c.stuckT > 0.8) { c.revT = 0.6; c.stuckT = 0 }
        if (c.revT > 0) { c.revT -= dt; throttle = -1; steer = -steer }
        drive(c, throttle, steer, dt)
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
                a.spd *= 0.5
                b.spd *= 0.5
            }
        }
    }

    // ---------- guns ----------
    function shoot(ox: number, oy: number, dx: number, dy: number) {
        let wall = 0
        while (wall < 110 && !solidAt(ox + dx * wall, oy + dy * wall)) wall += 3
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
        trX = ox + dx * bestD
        trY = oy + dy * bestD
        tracerT = 0.05
        music.pewPew.play()
        if (hitPed) killPed(hitPed, true)
        else if (hitCar) {
            hitCar.hp -= 15
            burst(trX, trY, 3, 4, 25)
            if (hitCar.driver == 3) addHeat(0.5)
            if (hitCar.hp <= 0) explode(hitCar)
        } else burst(trX, trY, 2, 12, 20)
        for (const p of peds) if (p.alive && !p.cop && dist2(p.x, p.y, ox, oy) < 90 * 90) p.flee = 3
        for (const c of cars) if (c.driver == 3 && dist2(c.x, c.y, ox, oy) < 110 * 110) addHeat(0.25)
    }

    // ---------- people ----------
    function updatePeds(dt: number) {
        const ppx = playerX()
        const ppy = playerY()
        let near = false
        for (let i = peds.length - 1; i >= 0; i--) {
            const p = peds[i]
            if (!p.alive) {
                if (p.deadT < 0) {           // cash drop
                    if (!car && dist2(p.x, p.y, px, py) < 40) {
                        money += p.shootT
                        msg = "+$" + p.shootT
                        msgT = 1
                        OS.blip(1200, 40)
                        peds.removeAt(i)
                    }
                    continue
                }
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
                    trX = ppx; trY = ppy; tracerT = 0.05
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

    // ---------- main update ----------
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

        let ix = 0
        let iy = 0
        if (controller.left.isPressed()) ix -= 1
        if (controller.right.isPressed()) ix += 1
        if (controller.up.isPressed()) iy -= 1
        if (controller.down.isPressed()) iy += 1
        fireCd -= dt

        if (car) {
            drive(car, -iy, ix, dt)
            if (controller.A.isPressed() && fireCd <= 0) {
                fireCd = 0.22
                shoot(car.x + Math.cos(car.ang) * 7, car.y + Math.sin(car.ang) * 7, Math.cos(car.ang), Math.sin(car.ang))
            }
        } else {
            if (ix != 0 || iy != 0) {
                const inv = ix != 0 && iy != 0 ? 0.7071 : 1
                fx = ix * inv
                fy = iy * inv
                const nx = px + fx * 42 * dt
                const ny = py + fy * 42 * dt
                if (!blocked(nx, py, 2)) px = nx
                if (!blocked(px, ny, 2)) py = ny
                walkT += dt
            }
            if (controller.A.isPressed() && fireCd <= 0) {
                fireCd = 0.28
                shoot(px + fx * 4, py + fy * 4, fx, fy)
            }
        }

        for (const c of cars) {
            if (c.dead || c == car) continue
            if (c.driver == 1) civDrive(c, dt)
            else if (c.driver == 3) { if (heat >= 1) copDrive(c, dt); else drive(c, 0, 0, dt) }
            else drive(c, 0, 0, dt)
        }
        collideCars()
        updatePeds(dt)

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
            if (heat >= 1) { if (msgT <= 0) { msg = "LOSE THE COPS FIRST!"; msgT = 1.5 } }
            else {
                const pay = 150 + Math.floor(car.hp) * 3
                money += pay
                msg = "DELIVERED +$" + pay
                msgT = 2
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
        if (starFlash > 0) starFlash -= dt
        if (tracerT > 0) tracerT -= dt
        if (hurtT > 0) hurtT -= dt

        // camera leads the car a little
        let cx = playerX() - 80
        let cy = playerY() - 64
        if (car) { cx += Math.cos(car.ang) * car.spd * 0.35; cy += Math.sin(car.ang) * car.spd * 0.35 }
        camX += (cx - camX) * Math.min(1, dt * 6)
        camY += (cy - camY) * Math.min(1, dt * 6)
        camX = Math.max(0, Math.min(WPX - 160, camX))
        camY = Math.max(0, Math.min(WPX - 120, camY))
    }

    function onB() {
        if (state != 0) return
        if (car) {
            if (Math.abs(car.spd) > 25) return
            const offs = [-10, 10]
            for (const o of offs) {
                const ex = car.x + Math.cos(car.ang + Math.PI / 2) * o
                const ey = car.y + Math.sin(car.ang + Math.PI / 2) * o
                if (!blocked(ex, ey, 2)) { px = ex; py = ey; car.driver = 0; car.spd = 0; car = null; OS.blip(300, 40); return }
            }
            return
        }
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
            msg = "CAR STOLEN"
            msgT = 1
        }
        bestC.driver = 2
        bestC.nextDir = -1
        car = bestC
        OS.blip(600, 50)
    }

    // ---------- render ----------
    function render(t: Image) {
        const sx = shake > 0 ? randint(-2, 2) : 0
        const cx = Math.floor(camX) + sx
        const cy = Math.floor(camY)
        const tx0 = Math.max(0, cx >> 3)
        const ty0 = Math.max(0, cy >> 3)
        for (let ty = ty0; ty <= ty0 + 15 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 20 && tx < MW; tx++)
                t.drawImage(tileImgs[vis[ty * MW + tx]], tx * TS - cx, ty * TS - cy)

        // garage marker
        const gx = goalX - cx
        const gy = goalY - cy
        const pulse = Math.floor(control.millis() / 200) % 2
        t.drawRect(gx - 7 - pulse, gy - 7 - pulse, 14 + pulse * 2, 14 + pulse * 2, 8)
        t.drawRect(gx - 5, gy - 5, 10, 10, 9)

        for (const p of peds) {
            const x = Math.floor(p.x) - cx - 3
            const y = Math.floor(p.y) - cy - 3
            if (x < -8 || y < -8 || x > 160 || y > 120) continue
            if (!p.alive) {
                if (p.deadT < 0) t.drawTransparentImage(cashImg, x, y + 2)
                else t.drawTransparentImage(deadImg, x, y + 1)
            } else t.drawTransparentImage(pedImgs[p.col * 2 + (Math.floor(p.anim * 5) % 2)], x, y)
        }
        for (const c of cars) {
            const x = Math.floor(c.x) - cx - 6
            const y = Math.floor(c.y) - cy - 6
            if (x < -12 || y < -12 || x > 160 || y > 120) continue
            if (c.dead) { t.drawTransparentImage(wreckImg, x, y); continue }
            let k = Math.round(c.ang / (Math.PI / 8)) % 16
            if (k < 0) k += 16
            t.drawTransparentImage(carImgs[c.col * 16 + k], x, y)
            if (c.driver == 3 && heat >= 1) {
                const f = Math.floor(control.millis() / 120) % 2
                t.setPixel(x + 5, y + 6, f == 0 ? 2 : 7)
                t.setPixel(x + 6, y + 5, f == 0 ? 7 : 2)
            }
        }
        for (const p of parts) if (p.life > 0) t.setPixel(Math.floor(p.x) - cx, Math.floor(p.y) - cy, p.c)
        if (!car && state == 0) {
            const x = Math.floor(px) - cx
            const y = Math.floor(py) - cy
            if (!(hurtT > 0 && Math.floor(hurtT * 30) % 2 == 0)) t.drawTransparentImage(pedImgs[12 + (Math.floor(walkT * 6) % 2)], x - 3, y - 3)
            t.drawLine(x, y, x + Math.round(fx * 4), y + Math.round(fy * 4), 11)
        }
        if (tracerT > 0) {
            const ox = car ? car.x : px
            const oy = car ? car.y : py
            t.drawLine(Math.floor(ox) - cx, Math.floor(oy) - cy, Math.floor(trX) - cx, Math.floor(trY) - cy, 4)
        }

        // HUD
        t.print("$" + money, 3, 3, 15, image.font5)
        t.print("$" + money, 2, 2, 4, image.font5)
        const stars = Math.floor(heat)
        const blink = starFlash > 0 && Math.floor(starFlash * 8) % 2 == 0
        for (let i = 0; i < 5; i++) t.drawTransparentImage(i < stars && !blink ? starOn : starOff, 120 + i * 8, 2)
        t.fillRect(2, 112, 42, 6, 15)
        t.fillRect(3, 113, Math.floor(40 * hp / 100), 4, hp > 30 ? 2 : (pulse ? 2 : 1))
        if (car) {
            t.fillRect(48, 112, 32, 6, 15)
            t.fillRect(49, 113, Math.floor(30 * Math.max(0, car.hp) / (car.col == 5 ? 140 : 100)), 4, 12)
            t.print(Math.floor(Math.abs(car.spd) * 1.5) + "KM/H", 116, 112, 1, image.font5)
        }
        // arrow to the garage when it is off screen
        if (gx < 0 || gy < 0 || gx > 160 || gy > 120) {
            const a = Math.atan2(gy - 60, gx - 80)
            const ax = 80 + Math.cos(a) * 66
            const ay = 60 + Math.sin(a) * 46
            const ux = Math.cos(a)
            const uy = Math.sin(a)
            t.drawLine(ax, ay, ax - ux * 7 - uy * 4, ay - uy * 7 + ux * 4, 8)
            t.drawLine(ax, ay, ax - ux * 7 + uy * 4, ay - uy * 7 - ux * 4, 8)
            t.drawLine(ax - ux * 7 - uy * 4, ay - uy * 7 + ux * 4, ax - ux * 7 + uy * 4, ay - uy * 7 - ux * 4, 8)
        }
        if (msgT > 0) OS.center(t, msg, 12, 1, image.font5)
        else if (!car && state == 0) {
            for (const c of cars) if (!c.dead && dist2(c.x, c.y, px, py) < 196) { OS.center(t, "B: TAKE CAR", 12, 4, image.font5); break }
        }
        if (state != 0) {
            t.fillRect(0, 48, 160, 24, 15)
            OS.center(t, state == 1 ? "WASTED" : "BUSTED", 52, state == 1 ? 2 : 7, image.font8)
            OS.center(t, "BEST $" + best, 63, 1, image.font5)
        }
    }

    export function start() {
        image.setPalette(PAL)
        scene.setBackgroundColor(15)
        buildArt()
        buildCity()
        px = spawnX
        py = spawnY
        camX = px - 80
        camY = py - 64
        best = OS.hiScore(6)
        newGoal()
        msg = "STEAL A CAR, DRIVE IT TO THE GARAGE"
        msgT = 4
        for (let i = 0; i < 6; i++) {
            const c = laneSpot(30, 200)
            if (c) { c.col = randint(0, 4); cars.push(c) }
        }
        // a parked car right by the start so the first theft is easy
        cars.push(new Car(spawnX, 23 * TS + 4, 2, 1, 0))     // on the sidewalk below the park
        clock = new OS.Clock()
        controller.B.onEvent(ControllerButtonEvent.Pressed, onB)
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(15)
        m.fillRect(0, 9, 24, 7, 15)
        m.fillRect(0, 8, 24, 1, 13); m.fillRect(0, 16, 24, 1, 13)
        for (let x = 1; x < 24; x += 5) m.fillRect(x, 12, 3, 1, 5)
        m.fillRect(3, 1, 7, 6, 14); m.fillRect(14, 18, 8, 5, 14)
        m.fillRect(9, 10, 10, 5, 8); m.fillRect(12, 11, 4, 3, 15)
        m.setPixel(18, 10, 5); m.setPixel(18, 14, 5)
        m.fillRect(2, 18, 2, 2, 5); m.fillRect(5, 18, 2, 2, 5); m.fillRect(8, 18, 2, 2, 11)
        m.fillRect(14, 2, 3, 3, 5); m.fillRect(19, 2, 3, 3, 5)
        return m
    }

    OS.register(6, "CITY HEIST", "Open-world crime", "CRIME", start, icon)
}

// ============================================================
OS.boot()
