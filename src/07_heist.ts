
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
