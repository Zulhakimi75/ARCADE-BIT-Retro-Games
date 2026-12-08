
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
