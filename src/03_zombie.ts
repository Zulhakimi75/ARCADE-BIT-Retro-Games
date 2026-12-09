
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
