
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
