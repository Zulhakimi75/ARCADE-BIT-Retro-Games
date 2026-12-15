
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
