
// ============================================================
//  GAME 8: FIST CLASH - 1-on-1 fighting
//   Left/Right walk (hold AWAY from the opponent to block)
//   Up jump, Down crouch, A punch, B kick
//   Crouch + A low punch, Crouch + B sweep (knockdown), air A/B
//   KI BLAST      Down, Down-Forward, Forward + A
//   RISING STRIKE Forward, Down, Down-Forward + A  (anti-air, invincible start)
//   SUPER (meter full) Down, Down-Forward, Forward + B
//   Pick 1 of 6 fighters and a stage (or AUTO = each rival's home),
//   best of 3 rounds, beat 5 rivals to become champion.
//
//  Tech: fighters are drawn from ~14 rectangles per pose in two passes
//  (black outline, then colour), so any palette works and memory stays
//  tiny; each stage is pre-rendered once into one image; frame data
//  (startup/active/recovery, hit/hurt boxes) lives in flat tables;
//  motion inputs are read from a short timestamped direction buffer.
// ============================================================
namespace Fist {
    const FLOOR = 104
    const GRAV = 820
    const ST_IDLE = 0
    const ST_JUMP = 1
    const ST_ATTACK = 2
    const ST_HIT = 3
    const ST_BLOCK = 4
    const ST_DOWN = 5
    const ST_KO = 6
    const ST_WIN = 7
    // moves: 0 jab, 1 kick, 2 low punch, 3 sweep, 4 air kick, 5 air punch, 6 ki blast, 7 rising strike
    const MV_START = hex`320064003200780032003c00c8001400fa00`
    const MV_ACTIVE = hex`500064005000780090019001320018019001`
    const MV_REC = hex`7800dc0078002c01000000005e01c201c201`
    const MV_DMG = hex`06000a0005000900090007000c000e001600`
    const MV_X0 = hex`080008000800060004000400000002000000`
    const MV_X1 = hex`16001b0015001a001400130000000e000000`
    const MV_Y0 = hex`e1ffe8fff2fffaffeeffe8ff0000d2ff0000`
    const MV_Y1 = hex`e7fff1fff9fffffffafff4ff0000f6ff0000`
    const MV_LOW = hex`000000000100010000000000000000000000`
    const MV_AIR = hex`000000000000000001000100000000000000`
    const MV_KD = hex`000000000000010000000000000001000100`
    const MV_STUN = hex`dc004001dc00f40140011801900158025802`
    const MV_PUSH = hex`3200500028003c003c0032005a0028005a00`
    // roster: name, gi, belt, skin, hair, hair style, hp, power %, speed %, ki colour, home stage
    const NAMES = ["KAI", "RAZA", "TORA", "LIN", "BRUNO", "KAGE"]
    const GI = hex`010002000400060008000f00`
    const BELT = hex`0f000f000500050005000200`
    const SKIN = hex`0d000e000d000d000e000d00`
    const HAIR = hex`0f000f00050003000e000f00`
    const STYLE = hex`000001000100020003000400`       // 0 short, 1 spiky, 2 ponytail, 3 bald, 4 ninja mask
    const MAXHP = hex`6400640069005a007d007800`
    const POW = hex`64006e0069005a007d007300`
    const SPD = hex`64005f006900780050006e00`
    const KI = hex`090004000500060002000a00`
    const HOME = hex`000001000200030001000200`
    const SNAMES = ["ROOFTOP", "DOJO", "TEMPLE", "HARBOR", "AUTO"]

    class Fighter {
        def: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hit: boolean; stun: number
        crouch: boolean; back: boolean; cpu: boolean; wins: number; flash: number; projCd: number; walkT: number
        inDir: number; aiT: number; aiHold: number; meter: number
        constructor(def: number, cpu: boolean) {
            this.def = def; this.cpu = cpu; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = OS.rd(MAXHP, def); this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hit = false; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.projCd = 0; this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0; this.meter = 0
        }
    }
    class Ball {
        x: number; y: number; vx: number; owner: Fighter; alive: boolean; big: boolean
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.owner = null; this.alive = false; this.big = false }
    }

    let bg: Image = null
    let p1: Fighter = null
    let p2: Fighter = null
    let balls: Ball[] = []
    let clock: OS.Clock = null
    let ladder = 1
    let round = 1
    let rstate = 0          // 0 intro, 1 fight, 2 ko, 3 match result, 4 game over / champion, 5 select fighter, 6 select stage
    let pick = 0
    let stagePick = 4
    let stage = 0
    let order: number[] = []
    let flashT = 0
    let petals = 0
    let rT = 0
    let timer = 60
    let score = 0
    let best = 0
    let isNew = false
    let champion = false
    let shake = 0
    let sparkX = 0
    let sparkY = 0
    let sparkT = 0
    let banner = ""
    let aEdge = false
    let bEdge = false
    let upEdge = false
    // direction history for motion inputs (numpad notation relative to facing)
    const hDir: number[] = [5, 5, 5, 5, 5, 5, 5, 5]
    const hTime: number[] = [0, 0, 0, 0, 0, 0, 0, 0]
    let lastDir = 5

    // ---------- stages (pre-rendered once per match) ----------
    function skyline(c: number, win: number) {
        let x = 0
        let sd = 7
        while (x < 160) {
            sd = (sd * 37 + 11) % 101
            const w = 10 + sd % 14
            const h = 18 + (sd * 3) % 30
            bg.fillRect(x, 96 - h, w, h, c)
            for (let wy = 96 - h + 3; wy < 92; wy += 5)
                for (let wx = x + 2; wx < x + w - 2; wx += 4)
                    if ((wx * 7 + wy * 3 + sd) % 5 == 0) bg.fillRect(wx, wy, 2, 2, win)
            x += w + 1
        }
    }

    function buildStage(n: number) {
        stage = n
        bg = image.create(160, 120)
        if (n == 0) {                          // city rooftop at sunset
            const bands = [12, 12, 10, 10, 3, 3, 4]
            for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 11, 160, 11, bands[i])
            bg.fillCircle(118, 70, 12, 5)
            bg.fillRect(0, 74, 160, 26, 4)
            skyline(15, 5)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 98; y < 120; y += 4) bg.drawLine(0, y, 159, y, 13)
            for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 12, 96, 80 + (k - 4) * 40, 119, 13)
            bg.fillRect(0, 92, 160, 4, 11); bg.fillRect(0, 92, 160, 1, 1)
        } else if (n == 1) {                   // dojo: paper walls, beams, lanterns, wooden floor
            bg.fill(14)
            for (let x = 0; x < 160; x += 40) {
                bg.fillRect(x + 4, 14, 32, 70, 13)
                for (let gx = x + 4; gx < x + 36; gx += 8) bg.drawLine(gx, 14, gx, 83, 11)
                for (let gy = 14; gy < 84; gy += 10) bg.drawLine(x + 4, gy, x + 35, gy, 11)
                bg.fillRect(x, 0, 4, 96, 15)
            }
            bg.fillRect(0, 0, 160, 14, 15); bg.fillRect(0, 10, 160, 2, 14)
            for (let k = 0; k < 3; k++) { const lx = 30 + k * 50; bg.drawLine(lx, 12, lx, 20, 15); bg.fillCircle(lx, 26, 6, 2); bg.fillRect(lx - 6, 25, 13, 1, 4); bg.fillRect(lx - 2, 32, 5, 2, 15) }
            // hanging scroll with brush strokes
            bg.fillRect(70, 30, 20, 46, 1); bg.fillRect(68, 28, 24, 3, 14); bg.fillRect(68, 75, 24, 3, 14)
            bg.fillRect(78, 36, 3, 10, 15); bg.fillRect(74, 40, 11, 2, 15); bg.fillRect(76, 52, 8, 2, 15)
            bg.fillRect(79, 54, 2, 12, 15); bg.fillRect(75, 62, 3, 6, 15); bg.fillRect(84, 66, 2, 2, 2)
            bg.fillRect(0, 84, 160, 12, 4)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 99; y < 120; y += 5) bg.drawLine(0, y, 159, y, 4)
            for (let k = 0; k < 11; k++) bg.drawLine(80 + (k - 5) * 16, 96, 80 + (k - 5) * 34, 119, 15)
        } else if (n == 2) {                   // temple courtyard at night, cherry trees
            const bands = [15, 15, 12, 12, 12, 10, 10]
            for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 13, 160, 13, bands[i])
            for (let k = 0; k < 24; k++) bg.setPixel((k * 53 + 9) % 160, (k * 29) % 50, 1)
            bg.fillCircle(30, 22, 10, 13); bg.fillCircle(33, 20, 9, 1)
            // pagoda
            for (let k = 0; k < 4; k++) {
                const w = 60 - k * 12
                const y = 80 - k * 16
                bg.fillRect(110 - w / 2, y, w, 4, 15)
                bg.fillRect(110 - w / 2 + 6, y + 4, w - 12, 12, 12)
                bg.fillRect(110 - 3, y + 7, 6, 9, 2)
            }
            bg.fillRect(108, 6, 4, 12, 15)
            for (let k = 0; k < 2; k++) {
                const tx = k == 0 ? 10 : 150
                bg.fillRect(tx - 2, 50, 4, 46, 14)
                for (let j = 0; j < 9; j++) bg.fillCircle(tx + ((j * 7) % 22) - 11, 40 + ((j * 5) % 18), 6, j % 2 ? 3 : 11)
            }
            bg.fillRect(0, 96, 160, 24, 11)
            for (let y = 100; y < 120; y += 6) bg.drawLine(0, y, 159, y, 12)
            for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 14, 96, 80 + (k - 4) * 36, 119, 12)
        } else {                               // harbour by day
            bg.fillRect(0, 0, 160, 50, 9)
            bg.fillRect(0, 30, 160, 20, 1)
            bg.fillCircle(130, 14, 8, 5)
            bg.fillRect(0, 50, 160, 46, 8)
            for (let y = 54; y < 96; y += 5) for (let x = (y * 7) % 12; x < 160; x += 12) bg.fillRect(x, y, 5, 1, 9)
            // ship
            bg.fillRect(20, 58, 60, 10, 2); bg.fillRect(24, 68, 52, 4, 3); bg.fillRect(34, 48, 26, 10, 1)
            bg.fillRect(40, 38, 6, 10, 15); bg.fillRect(52, 40, 4, 8, 15)
            for (let k = 0; k < 5; k++) bg.fillRect(36 + k * 5, 51, 2, 2, 8)
            // crates + crane
            bg.fillRect(120, 70, 18, 16, 14); bg.drawRect(120, 70, 18, 16, 15); bg.drawLine(120, 70, 137, 85, 15)
            bg.fillRect(146, 30, 3, 66, 4); bg.fillRect(110, 30, 40, 3, 4); bg.drawLine(114, 33, 114, 60, 15)
            bg.fillRect(0, 86, 160, 10, 14)
            bg.fillRect(0, 96, 160, 24, 14)
            for (let y = 96; y < 120; y += 4) bg.drawLine(0, y, 159, y, 15)
            for (let x = 0; x < 160; x += 20) bg.fillRect(x, 86, 3, 34, 15)
        }
    }

    // ---------- round flow ----------
    function resetRound() {
        p1.x = 50; p2.x = 110; p1.y = FLOOR; p2.y = FLOOR
        p1.vx = 0; p1.vy = 0; p2.vx = 0; p2.vy = 0
        p1.hp = OS.rd(MAXHP, p1.def); p1.disp = p1.hp; p2.hp = OS.rd(MAXHP, p2.def); p2.disp = p2.hp
        p1.state = ST_IDLE; p2.state = ST_IDLE; p1.move = -1; p2.move = -1
        p1.face = 1; p2.face = -1
        for (const b of balls) b.alive = false
        timer = 60
        rstate = 0
        rT = 2.2
    }
    function newMatch() {
        p2 = new Fighter(order[ladder - 1], true)
        p1.wins = 0
        p1.meter = 0
        round = 1
        buildStage(stagePick == 4 ? OS.rd(HOME, p2.def) : stagePick)
        resetRound()
    }
    function buildOrder() {
        // everyone but you, KAGE (or BRUNO if you are KAGE) saved for last
        order = []
        const boss = pick == 5 ? 4 : 5
        for (let i = 0; i < 6; i++) if (i != pick && i != boss) order.push(i)
        order.push(boss)
    }
    function beginRun() {
        p1 = new Fighter(pick, false)
        buildOrder()
        newMatch()
    }
    function newGame() {
        ladder = 1
        score = 0
        isNew = false
        champion = false
        best = OS.hiScore(7)
        rstate = 5
        buildStage(0)
    }
    function endRound(winner: Fighter) {
        rstate = 2
        rT = 2.6
        if (winner) {
            winner.wins++
            if (winner == p1) {
                score += 1000 + Math.ceil(timer) * 20 + (p1.hp == OS.rd(MAXHP, p1.def) ? 2000 : 0)
                banner = p1.hp == OS.rd(MAXHP, p1.def) ? "PERFECT!" : "YOU WIN"
            } else banner = "YOU LOSE"
            const loser = winner == p1 ? p2 : p1
            if (loser.hp <= 0) { loser.state = ST_KO; loser.vy = -160; loser.vx = -loser.face * 70; banner = "K.O.  " + banner }
            winner.state = ST_WIN
            winner.move = -1
        } else banner = "TIME - DRAW"
        music.bigCrash.play()
    }
    function afterRound() {
        if (p1.wins >= 2) {
            ladder++
            if (ladder > order.length) { champion = true; finish(); OS.clearSave() }
            else {
                newMatch()
                OS.saveLabel = NAMES[pick] + " " + ladder + "/5"
                OS.save(true)
            }
        } else if (p2.wins >= 2 || round >= 5) finish()
        else { round++; resetRound() }
    }
    function finish() {
        rstate = 4
        isNew = OS.submitScore(7, score)
        best = OS.hiScore(7)
        if (champion) music.powerUp.play()
    }

    // ---------- moves ----------
    function startMove(f: Fighter, m: number) {
        if (m == 6 && f.projCd > 0) m = 0
        if (m == 8) { f.meter = 0; flashT = 0.5; music.powerUp.play() }
        f.state = ST_ATTACK
        f.move = m
        f.t = 0
        f.hit = false
        if (m == 7) { f.vy = -250; f.vx = f.face * 35 }
        if (m < 4 || m >= 6) { if (m != 7) f.vx = 0 }
        OS.blip(m == 1 || m == 3 ? 180 : 260, 20)
    }

    function canAct(f: Fighter): boolean {
        return f.state == ST_IDLE || f.state == ST_JUMP
    }

    function invincible(f: Fighter): boolean {
        return f.state == ST_KO || f.state == ST_DOWN || (f.state == ST_ATTACK && f.move == 7 && f.t < 0.15)
    }

    function applyHit(att: Fighter, tgt: Fighter, m: number, hx: number, hy: number) {
        const blocking = tgt.back && (tgt.state == ST_IDLE || tgt.state == ST_BLOCK) && tgt.y >= FLOOR - 0.5 &&
            !(OS.rd(MV_LOW, m) && !tgt.crouch) && !(OS.rd(MV_AIR, m) && tgt.crouch)
        sparkX = hx; sparkY = hy; sparkT = 0.12
        const push = OS.rd(MV_PUSH, m)
        if (blocking) {
            tgt.state = ST_BLOCK
            tgt.stun = 0.18
            tgt.vx = -tgt.face * push * 0.6
            if (m == 6 || m == 8) tgt.hp = Math.max(1, tgt.hp - (m == 8 ? 5 : 2))
            tgt.meter = Math.min(100, tgt.meter + 3)
            OS.blip(400, 20)
        } else {
            const base = Math.ceil(OS.rd(MV_DMG, m) * OS.rd(POW, att.def) / 100)
            const scaled = tgt.state == ST_HIT ? Math.ceil(base * 0.8) : base
            att.meter = Math.min(100, att.meter + 9)
            tgt.meter = Math.min(100, tgt.meter + 6)
            tgt.hp = Math.max(0, tgt.hp - scaled)
            tgt.flash = 0.1
            tgt.stun = OS.rdf(MV_STUN, m)
            tgt.move = -1
            if (att == p1) score += scaled * 10
            if (OS.rd(MV_KD, m) || tgt.y < FLOOR - 1) { tgt.state = ST_DOWN; tgt.vy = -150; tgt.vx = -tgt.face * push; tgt.stun = 0.9 }
            else { tgt.state = ST_HIT; tgt.vx = -tgt.face * push }
            if (OS.rd(MV_DMG, m) >= 10) shake = 0.15
            music.smallCrash.play()
        }
        // pushback against the wall moves the attacker instead
        if ((tgt.x < 14 || tgt.x > 146) && att.y >= FLOOR - 1) att.vx = att.face * -push * 0.7
        if (tgt.hp <= 0 && rstate == 1) endRound(att)
    }

    function checkHit(f: Fighter, o: Fighter) {
        if (f.state != ST_ATTACK || f.hit || f.move == 6 || f.move == 8) return
        const m = f.move
        const st = OS.rdf(MV_START, m)
        if (f.t < st || (OS.rdf(MV_ACTIVE, m) > 0 && f.t > st + OS.rdf(MV_ACTIVE, m) && !OS.rd(MV_AIR, m))) return
        const ax0 = f.face > 0 ? f.x + OS.rd(MV_X0, m) : f.x - OS.rd(MV_X1, m)
        const ax1 = f.face > 0 ? f.x + OS.rd(MV_X1, m) : f.x - OS.rd(MV_X0, m)
        const ay0 = f.y + OS.rd(MV_Y0, m)
        const ay1 = f.y + OS.rd(MV_Y1, m)
        const top = o.crouch && o.state != ST_JUMP ? -20 : -36
        if (invincible(o)) return
        if (ax1 < o.x - 7 || ax0 > o.x + 7 || ay1 < o.y + top || ay0 > o.y) return
        f.hit = true
        applyHit(f, o, m, (Math.max(ax0, o.x - 7) + Math.min(ax1, o.x + 7)) / 2, (ay0 + ay1) / 2)
    }

    // ---------- physics / state ----------
    function stepFighter(f: Fighter, o: Fighter, dt: number) {
        if (f.flash > 0) f.flash -= dt
        if (f.projCd > 0) f.projCd -= dt
        f.disp += (f.hp - f.disp) * Math.min(1, dt * 2)
        const onGround = f.y >= FLOOR - 0.5
        if (f.state == ST_IDLE && onGround) {
            f.face = o.x > f.x ? 1 : -1
            const sp = (f.inDir > 0 ? 52 : 42) * OS.rd(SPD, f.def) / 100
            f.vx = f.crouch ? 0 : f.inDir * f.face * sp
            if (f.inDir != 0 && !f.crouch) f.walkT += dt
        } else if (f.state == ST_HIT || f.state == ST_BLOCK) {
            f.stun -= dt
            f.vx *= 0.85
            if (f.stun <= 0) f.state = ST_IDLE
        } else if (f.state == ST_DOWN) {
            f.stun -= dt
            if (onGround) f.vx *= 0.8
            if (f.stun <= 0 && onGround) f.state = ST_IDLE
        } else if (f.state == ST_ATTACK) {
            f.t += dt
            const m = f.move
            if ((m == 6 || m == 8) && f.t >= OS.rdf(MV_START, m) && f.projCd <= 0) {
                for (const b of balls) if (!b.alive) {
                    b.alive = true; b.owner = f; b.x = f.x + f.face * 14; b.y = f.y - 26; b.vx = f.face * (m == 8 ? 120 : 95); b.big = m == 8
                    f.projCd = 1.2
                    break
                }
            }
            if (OS.rd(MV_AIR, m)) { if (onGround && f.t > 0.05) { f.state = ST_IDLE; f.move = -1 } }
            else if (f.t >= OS.rdf(MV_START, m) + OS.rdf(MV_ACTIVE, m) + OS.rdf(MV_REC, m) && (onGround || m != 7)) { f.state = onGround ? ST_IDLE : ST_JUMP; f.move = -1 }
            if (onGround && m < 4) f.vx *= 0.8
        } else if (f.state == ST_KO || f.state == ST_WIN) {
            if (onGround) f.vx *= 0.8
        } else if (f.state == ST_JUMP && onGround && f.vy >= 0) {
            f.state = ST_IDLE
        }
        // gravity & motion
        if (!onGround || f.vy < 0) {
            f.vy += GRAV * dt
            f.y += f.vy * dt
            if (f.y >= FLOOR) { f.y = FLOOR; f.vy = 0; if (f.state == ST_JUMP) f.state = ST_IDLE }
        }
        f.x += f.vx * dt
        if (f.x < 10) f.x = 10
        if (f.x > 150) f.x = 150
    }

    function separate() {
        const d = p2.x - p1.x
        if (Math.abs(d) < 16 && Math.abs(p1.y - p2.y) < 30) {
            const push = (16 - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1)
            p1.x = Math.max(10, Math.min(150, p1.x - push))
            p2.x = Math.max(10, Math.min(150, p2.x + push))
        }
    }

    // ---------- input ----------
    function recordDir(d: number) {
        if (d == lastDir) return
        lastDir = d
        for (let i = 7; i > 0; i--) { hDir[i] = hDir[i - 1]; hTime[i] = hTime[i - 1] }
        hDir[0] = d
        hTime[0] = control.millis()
    }
    function hasSeq(a: number, b: number, c: number): boolean {
        const now = control.millis()
        let want = 2
        const seq = [a, b, c]
        for (let i = 0; i < 8 && want >= 0; i++) {
            if (now - hTime[i] > 500) break
            if (hDir[i] == seq[want]) want--
        }
        return want < 0
    }

    function playerInput() {
        const l = controller.left.isPressed()
        const r = controller.right.isPressed()
        const u = controller.up.isPressed()
        const dn = controller.down.isPressed()
        let h = (r ? 1 : 0) - (l ? 1 : 0)
        const fwd = h * p1.face
        recordDir((dn ? 1 : (u ? 7 : 4)) + (fwd > 0 ? 2 : (fwd < 0 ? 0 : 1)))
        p1.inDir = fwd
        p1.back = fwd < 0
        p1.crouch = dn && p1.state != ST_JUMP && p1.y >= FLOOR - 0.5
        if (rstate != 1) { aEdge = false; bEdge = false; upEdge = false; return }
        if (canAct(p1)) {
            const air = p1.y < FLOOR - 0.5
            if (aEdge) {
                if (!air && hasSeq(6, 2, 3)) startMove(p1, 7)
                else if (!air && hasSeq(2, 3, 6)) startMove(p1, 6)
                else startMove(p1, air ? 5 : (p1.crouch ? 2 : 0))
            } else if (bEdge) {
                if (!air && p1.meter >= 100 && hasSeq(2, 3, 6)) startMove(p1, 8)
                else startMove(p1, air ? 4 : (p1.crouch ? 3 : 1))
            }
            else if (upEdge && !air && p1.state == ST_IDLE) {
                p1.state = ST_JUMP
                p1.vy = -270
                p1.vx = fwd * p1.face * 65
            }
        }
        aEdge = false; bEdge = false; upEdge = false
    }

    // ---------- CPU ----------
    function cpuThink(dt: number) {
        const f = p2
        const o = p1
        const lv = Math.min(4, ladder)
        f.aiT -= dt
        if (f.aiHold > 0) f.aiHold -= dt
        else { f.back = false; f.crouch = false }
        if (rstate != 1 || !canAct(f) || f.y < FLOOR - 0.5) { if (f.state != ST_IDLE) f.inDir = 0; return }
        // react to an attack in progress
        const dx = Math.abs(o.x - f.x)
        const threat = o.state == ST_ATTACK && o.t < OS.rdf(MV_START, o.move) + OS.rdf(MV_ACTIVE, o.move) && (dx < 36 || o.move == 6)
        if (threat && Math.random() < (0.25 + lv * 0.12) * dt * 12) {
            f.back = true
            f.crouch = OS.rd(MV_LOW, o.move) == 1
            f.inDir = 0
            f.aiHold = 0.35
            return
        }
        if (f.aiT > 0) return
        f.aiT = 0.32 - lv * 0.045 + Math.random() * 0.12
        const r = Math.random()
        f.inDir = 0
        if (o.state == ST_JUMP && dx < 42 && r < 0.2 + lv * 0.1) { startMove(f, 7); return }
        if (f.meter >= 100 && dx > 40 && r < 0.4) { startMove(f, 8); return }
        if (dx > 70) {
            if (r < 0.2 + lv * 0.06 && f.projCd <= 0) startMove(f, 6)
            else f.inDir = 1
        } else if (dx > 30) {
            if (r < 0.12) { f.state = ST_JUMP; f.vy = -270; f.vx = f.face * 65 }
            else if (r < 0.65) f.inDir = 1
            else if (r < 0.75 && f.projCd <= 0) startMove(f, 6)
        } else {
            if (r < 0.3) startMove(f, 0)
            else if (r < 0.5) startMove(f, 1)
            else if (r < 0.62) { f.crouch = true; f.aiHold = 0.2; startMove(f, 2) }
            else if (r < 0.72) { f.crouch = true; f.aiHold = 0.3; startMove(f, 3) }
            else if (r < 0.86) f.inDir = -1
            else { f.back = true; f.aiHold = 0.4 }
        }
    }

    // ---------- update ----------
    function update() {
        let dt = clock.tick(0.05)
        if (rstate >= 5) return
        if (flashT > 0) { flashT -= dt; dt *= 0.25 }               // super flash: the world slows
        if (rstate == 2) dt *= rT > 1.6 ? 0.3 : 1         // slow-motion on the deciding hit
        if (shake > 0) shake -= dt
        if (sparkT > 0) sparkT -= dt
        playerInput()
        cpuThink(dt)
        if (rstate == 0) {
            rT -= dt
            banner = rT > 0.8 ? "ROUND " + round : "FIGHT!"
            if (rT <= 0) { rstate = 1; banner = "" }
        } else if (rstate == 1) {
            timer -= dt
            if (timer <= 0) {
                timer = 0
                endRound(p1.hp > p2.hp ? p1 : (p2.hp > p1.hp ? p2 : null))
            }
        } else if (rstate == 2) {
            rT -= dt
            if (rT <= 0) afterRound()
        }
        if (rstate == 4) return
        stepFighter(p1, p2, dt)
        stepFighter(p2, p1, dt)
        separate()
        if (rstate == 1) { checkHit(p1, p2); checkHit(p2, p1) }
        // projectiles
        for (const b of balls) {
            if (!b.alive) continue
            b.x += b.vx * dt
            if (b.x < -8 || b.x > 168) { b.alive = false; continue }
            for (const o of balls) {
                if (o != b && o.alive && o.owner != b.owner && Math.abs(o.x - b.x) < 8) {
                    o.alive = o.big && !b.big
                    b.alive = b.big && !o.big
                    sparkX = b.x; sparkY = b.y; sparkT = 0.15
                }
            }
            if (!b.alive) continue
            const t = b.owner == p1 ? p2 : p1
            if (rstate == 1 && !invincible(t) && Math.abs(t.x - b.x) < (b.big ? 14 : 10) && (b.big || b.y > t.y - (t.crouch ? 20 : 36))) {
                b.alive = false
                applyHit(b.owner, t, b.big ? 8 : 6, b.x, b.y)
            }
        }
    }

    // ---------- drawing ----------
    let sx = 0
    let pass = 0
    function R(t: Image, f: Fighter, dx: number, dy: number, w: number, h: number, c: number) {
        const x = Math.floor(f.face > 0 ? f.x + dx : f.x - dx - w) + sx
        const y = Math.floor(f.y + dy)
        if (pass == 0) t.fillRect(x - 1, y - 1, w + 2, h + 2, 15)      // outline pass
        else t.fillRect(x, y, w, h, c)
    }

    function drawFighter(t: Image, f: Fighter) {
        const gi = f.flash > 0 ? 1 : OS.rd(GI, f.def)
        const belt = OS.rd(BELT, f.def)
        const skin = f.flash > 0 ? 1 : OS.rd(SKIN, f.def)
        const hair = OS.rd(HAIR, f.def)
        const style = OS.rd(STYLE, f.def)
        const pants = gi == 15 ? 12 : (f.def == 4 ? 8 : gi)
        const wide = f.def == 4 ? 2 : 0
        // shadow
        if (pass == 0) t.fillRect(Math.floor(f.x) - 9 + sx, FLOOR, 18, 2, 15)
        if (f.state == ST_KO || (f.state == ST_DOWN && f.y >= FLOOR - 2 && f.vy == 0)) {
            R(t, f, -16, -6, 24, 5, gi); R(t, f, 6, -5, 14, 4, pants); R(t, f, -23, -7, 7, 7, skin); R(t, f, -24, -7, 3, 7, hair)
            return
        }
        const m = f.state == ST_ATTACK ? f.move : -1
        const active = m >= 0 && f.t >= OS.rdf(MV_START, m)
        const crouch = (f.crouch && f.state != ST_JUMP && f.y >= FLOOR - 1) || m == 2 || m == 3
        const air = f.y < FLOOR - 1
        const bob = f.state == ST_IDLE && !crouch ? (Math.floor(control.millis() / 250) % 2) : 0
        const lean = f.state == ST_HIT || f.state == ST_DOWN ? -2 : 0
        const top = crouch ? 8 : 0              // everything above the legs drops when crouching
        // legs
        if (air) {
            R(t, f, -5, -13, 5, 7, pants); R(t, f, 1, -15, 5, 7, pants)
            if (m == 4 && active) { R(t, f, 2, -13, 13, 4, pants); R(t, f, 15, -14, 5, 4, skin) }
        } else if (crouch) {
            R(t, f, -7, -9, 6, 9, pants); R(t, f, 1, -9, 6, 9, pants)
            if (m == 3 && active) { R(t, f, 2, -4, 18, 4, pants); R(t, f, 20, -5, 4, 4, skin) }
        } else if (m == 1) {
            R(t, f, -5, -14, 4, 14, pants)
            if (active) { R(t, f, 0, -22, 18, 5, pants); R(t, f, 18, -23, 6, 5, skin) }
            else R(t, f, 1, -16, 8, 5, pants)
        } else {
            const st = f.inDir != 0 && f.state == ST_IDLE ? Math.floor(f.walkT * 8) % 2 * 3 - 1 : 0
            R(t, f, -6 - st, -14, 4, 14, pants); R(t, f, 2 + st, -14, 4, 14, pants)
            R(t, f, -7 - st, -2, 5, 2, skin); R(t, f, 2 + st, -2, 5, 2, skin)
        }
        // torso, belt, head
        const ty = -28 + top + bob
        R(t, f, -6 + lean - wide, ty, 12 + wide * 2, 14, f.def == 4 ? skin : gi)
        if (f.def == 4) R(t, f, -6 + lean - wide, ty + 8, 12 + wide * 2, 6, gi)        // wrestler: bare chest
        else if (f.def != 5) R(t, f, -1 + lean, ty, 4, 6, skin)                       // open gi collar
        if (f.def == 2 && pass == 1) { R(t, f, -5 + lean, ty + 3, 2, 1, 15); R(t, f, 2 + lean, ty + 6, 2, 1, 15); R(t, f, -3 + lean, ty + 9, 2, 1, 15) }   // tiger stripes
        R(t, f, -6 + lean - wide, ty + 12, 12 + wide * 2, 2, belt)
        R(t, f, -3 + lean * 2, ty - 8, 7, 8, skin)
        const hx = lean * 2
        if (style == 0) { R(t, f, -4 + hx, ty - 9, 8, 3, hair); R(t, f, -4 + hx, ty - 9, 2, 6, hair) }
        else if (style == 1) { R(t, f, -5 + hx, ty - 10, 9, 3, hair); R(t, f, -4 + hx, ty - 12, 2, 2, hair); R(t, f, 0 + hx, ty - 12, 2, 2, hair); R(t, f, -5 + hx, ty - 8, 2, 5, hair) }
        else if (style == 2) { R(t, f, -4 + hx, ty - 9, 8, 3, hair); R(t, f, -7 + hx, ty - 8, 4, 3, hair); R(t, f, -9 + hx, ty - 6, 3, 8, hair) }
        else if (style == 4) { R(t, f, -4 + hx, ty - 9, 8, 4, 15); R(t, f, -4 + hx, ty - 4, 8, 4, 12) }
        if (style != 4 && f.def != 4 && pass == 1) { R(t, f, -4 + hx, ty - 7, 8, 1, belt == 15 ? 2 : belt); R(t, f, -6 + hx - (Math.floor(control.millis() / 200) % 2), ty - 7, 2, 1, belt == 15 ? 2 : belt) }   // headband
        if (pass == 1) R(t, f, 2 + hx, ty - 5, 1, 1, style == 4 ? 1 : 15)
        // arms
        if (f.state == ST_BLOCK || (f.back && f.state == ST_IDLE && f.stun > 0)) {
            R(t, f, 4, ty + 1, 4, 3, gi); R(t, f, 6, ty - 3, 3, 12, skin)
        } else if (m == 0 || m == 2 || m == 5) {
            if (active) {
                const ay = m == 5 ? ty + 6 : ty + 1
                R(t, f, 4, ay, 12, 3, gi); R(t, f, 16, ay - 1, 5, 5, skin)
            } else { R(t, f, 2, ty + 1, 4, 3, gi); R(t, f, 5, ty, 3, 4, skin) }
            R(t, f, -4, ty + 3, 4, 3, gi)
        } else if (m == 6) {
            R(t, f, 4, ty + 2, 10, 4, gi); R(t, f, 14, ty + 1, 4, 6, skin)
        } else if (m == 7) {
            R(t, f, 2, ty - 16, 3, 16, gi); R(t, f, 1, ty - 21, 5, 5, skin)
        } else if (f.state == ST_WIN) {
            R(t, f, 1, ty - 12, 3, 13, gi); R(t, f, 0, ty - 16, 5, 4, skin)
        } else if (f.state == ST_HIT || f.state == ST_DOWN) {
            R(t, f, -9, ty, 5, 3, gi); R(t, f, 4, ty - 2, 5, 3, gi)
        } else {
            R(t, f, -2, ty + 3, 4, 3, gi); R(t, f, 1, ty, 3, 4, skin)
            R(t, f, 4, ty + 1, 4, 3, gi); R(t, f, 7, ty - 2, 3, 5, skin)
        }
    }

    function bar(t: Image, x: number, f: Fighter, right: boolean) {
        const w = 66
        const max = OS.rd(MAXHP, f.def)
        const hpW = Math.floor(w * f.hp / max)
        const dW = Math.floor(w * f.disp / max)
        t.fillRect(x - 1, 3, w + 2, 8, 1)
        t.fillRect(x, 4, w, 6, 15)
        const hc = f.hp < max * 0.25 && Math.floor(control.millis() / 150) % 2 == 0 ? 4 : 5
        if (right) { t.fillRect(x + w - dW, 4, dW, 6, 2); t.fillRect(x + w - hpW, 4, hpW, 6, hc); t.fillRect(x + w - hpW, 4, hpW, 1, 1) }
        else { t.fillRect(x, 4, dW, 6, 2); t.fillRect(x, 4, hpW, 6, hc); t.fillRect(x, 4, hpW, 1, 1) }
        const nm = NAMES[f.def]
        OS.shadow(t, nm, right ? x + w - nm.length * 6 : x, 13, 1, 15, image.font5)
        for (let i = 0; i < f.wins; i++) t.fillRect(right ? x + w - 6 - i * 6 - nm.length * 6 - 2 : x + nm.length * 6 + 3 + i * 6, 13, 4, 4, 5)
        // super meter
        const mw = Math.floor(40 * f.meter / 100)
        const my = 113
        const mx = right ? 116 : 4
        t.fillRect(mx - 1, my - 1, 42, 5, 15)
        const full = f.meter >= 100
        const mc = full ? (Math.floor(control.millis() / 120) % 2 == 0 ? 9 : 1) : 8
        if (right) t.fillRect(mx + 40 - mw, my, mw, 3, mc); else t.fillRect(mx, my, mw, 3, mc)
        if (full) t.print("SUPER", right ? mx - 32 : mx + 44, my - 1, 9, image.font5)
    }

    function render(t: Image) {
        if (rstate == 5) { renderPick(t); return }
        if (rstate == 6) { renderStagePick(t); return }
        sx = shake > 0 ? randint(-2, 2) : 0
        t.drawImage(bg, sx, 0)
        if (sx != 0) t.fillRect(sx > 0 ? 0 : 158, 0, 2, 120, 15)
        if (stage == 2) {                     // falling cherry blossoms
            const ms = control.millis()
            for (let k = 0; k < 10; k++) t.setPixel((k * 37 + Math.idiv(ms, 40 + k * 3)) % 160, (k * 23 + Math.idiv(ms, 25 + k)) % 100, 3)
        }
        if (flashT > 0) t.fillRect(0, 20, 160, 76, Math.floor(flashT * 20) % 2 == 0 ? 12 : 15)
        for (pass = 0; pass < 2; pass++) { drawFighter(t, p2); drawFighter(t, p1) }
        for (const b of balls) if (b.alive) {
            const x = Math.floor(b.x) + sx
            const y = Math.floor(b.y)
            const kc = OS.rd(KI, b.owner.def)
            const r = b.big ? 8 : 4
            t.fillCircle(x - OS.sgn(b.vx) * (r + 1), y, r >> 1, kc)
            t.fillCircle(x - OS.sgn(b.vx) * (r + 4), y, r >> 2, kc)
            t.fillCircle(x, y, r, kc)
            t.fillCircle(x, y, r >> 1, 1)
        }
        if (sparkT > 0) {
            const x = Math.floor(sparkX) + sx
            const y = Math.floor(sparkY)
            t.drawLine(x - 5, y, x + 5, y, 5); t.drawLine(x, y - 5, x, y + 5, 5)
            t.drawLine(x - 3, y - 3, x + 3, y + 3, 1); t.drawLine(x - 3, y + 3, x + 3, y - 3, 1)
        }
        bar(t, 4, p1, false)
        bar(t, 90, p2, true)
        const ts = "" + Math.ceil(timer)
        t.fillRect(72, 2, 16, 11, 15)
        t.print(ts, 80 - ts.length * 3, 4, timer < 10 ? 2 : 1, image.font5)
        t.print("" + score, 80 - ("" + score).length * 3, 20, 5, image.font5)
        if (banner != "") {
            t.fillRect(0, 44, 160, 14, 15)
            OS.center(t, banner, 47, banner == "FIGHT!" ? 2 : 5, image.font8)
        }
        if (rstate == 0 && round == 1) {
            OS.center(t, NAMES[p1.def] + " VS " + NAMES[p2.def] + "  (" + ladder + "/" + order.length + ")", 62, 1, image.font5)
            OS.center(t, SNAMES[stage], 71, 5, image.font5)
            if (ladder == 1) OS.center(t, "MENU: MOVE LIST", 80, 9, image.font5)
        }
        if (rstate == 4) OS.endCard(t, champion ? "CHAMPION!" : "DEFEATED", score, best, isNew, 15, 1, 5)
    }

    // ---------- fighter / stage select ----------
    function portrait(t: Image, d: number, x: number, y: number) {
        const skin = OS.rd(SKIN, d)
        const hair = OS.rd(HAIR, d)
        const st = OS.rd(STYLE, d)
        t.fillRect(x + 4, y + 4, 14, 14, skin)
        t.fillRect(x + 2, y + 18, 18, 6, OS.rd(GI, d) == 15 ? 12 : OS.rd(GI, d))
        if (st == 4) { t.fillRect(x + 4, y + 2, 14, 7, 15); t.fillRect(x + 4, y + 11, 14, 7, 12) }
        else if (st != 3) {
            t.fillRect(x + 3, y + 2, 16, 5, hair)
            if (st == 1) { t.fillRect(x + 4, y, 3, 3, hair); t.fillRect(x + 10, y - 1, 3, 3, hair); t.fillRect(x + 15, y, 3, 3, hair) }
            if (st == 2) t.fillRect(x + 1, y + 4, 3, 14, hair)
        }
        t.fillRect(x + 7, y + 10, 2, 2, st == 4 ? 1 : 15); t.fillRect(x + 13, y + 10, 2, 2, st == 4 ? 1 : 15)
        if (st != 4) t.fillRect(x + 8, y + 15, 6, 1, 14)
        if (st != 4 && d != 4) t.fillRect(x + 3, y + 6, 16, 2, OS.rd(BELT, d) == 15 ? 2 : OS.rd(BELT, d))
    }

    function renderPick(t: Image) {
        t.drawImage(bg, 0, 0)
        t.fillRect(0, 0, 160, 12, 15)
        OS.center(t, "CHOOSE YOUR FIGHTER", 3, 5, image.font5)
        for (let i = 0; i < 6; i++) {
            const x = 8 + (i % 3) * 30
            const y = 16 + Math.idiv(i, 3) * 32
            const on = i == pick
            t.fillRect(x - 2, y - 2, 28, 30, on ? 5 : 12)
            t.fillRect(x, y, 24, 26, on ? 8 : 15)
            portrait(t, i, x + 1, y + 2)
        }
        const px = 104
        t.fillRect(px - 4, 14, 58, 60, 15)
        OS.shadow(t, NAMES[pick], px, 18, 5, 12, image.font8)
        t.print("POWER", px, 32, 1, image.font5); OS.bar(t, px, 39, 52, 4, (OS.rd(POW, pick) - 80) / 50, 2, 12, 11)
        t.print("SPEED", px, 46, 1, image.font5); OS.bar(t, px, 53, 52, 4, (OS.rd(SPD, pick) - 70) / 60, 7, 12, 11)
        t.print("HEALTH", px, 60, 1, image.font5); OS.bar(t, px, 67, 52, 4, (OS.rd(MAXHP, pick) - 80) / 50, 5, 12, 11)
        t.fillCircle(px + 46, 22, 4, OS.rd(KI, pick)); t.fillCircle(px + 46, 22, 2, 1)
        // the chosen fighter strikes a pose on the stage
        const f = p1
        if (f) {
            f.def = pick; f.x = 130; f.y = 119; f.face = -1; f.state = ST_WIN; f.flash = 0
            for (pass = 0; pass < 2; pass++) drawFighter(t, f)
        }
        t.fillRect(0, 84, 96, 36, 15)
        t.print("D-PAD: CHOOSE", 4, 90, 1, image.font5)
        t.print("A: NEXT", 4, 100, 5, image.font5)
        t.print("B: BIT-OS", 4, 110, 11, image.font5)
    }

    function renderStagePick(t: Image) {
        t.drawImage(bg, 0, 0)
        t.fillRect(0, 0, 160, 12, 15)
        OS.center(t, "CHOOSE A STAGE", 3, 5, image.font5)
        t.fillRect(20, 40, 120, 40, 15)
        t.drawRect(20, 40, 120, 40, 5)
        OS.center(t, "< " + SNAMES[stagePick] + " >", 48, 1, image.font8)
        OS.center(t, stagePick == 4 ? "RIVAL'S HOME STAGES" : "EVERY FIGHT HERE", 62, 9, image.font5)
        if (Math.floor(control.millis() / 400) % 2 == 0) OS.center(t, "A: FIGHT!   B: BACK", 70, 5, image.font5)
    }

    function selKey(dx: number, dy: number) {
        if (rstate == 5) {
            const c = pick % 3
            const r = Math.idiv(pick, 3)
            pick = ((r + dy + 2) % 2) * 3 + (c + dx + 3) % 3
            OS.blip(880, 20)
        } else if (rstate == 6 && dx != 0) {
            stagePick = (stagePick + dx + 5) % 5
            buildStage(stagePick == 4 ? 0 : stagePick)
            OS.blip(880, 20)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        for (let i = 0; i < 4; i++) balls.push(new Ball())
        p1 = new Fighter(0, false)
        newGame()
        const st = OS.loadState()
        if (st && st.length >= 4) {
            pick = st[0]; stagePick = st[1]; ladder = st[2]; score = st[3]
            beginRun()
        }
        OS.onSave(function () {
            if (rstate >= 5) return null
            OS.saveLabel = NAMES[pick] + " " + ladder + "/5"
            return [pick, stagePick, ladder, score]
        })
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate == 4) newGame()
            else if (rstate == 5) { rstate = 6; OS.blip(990, 40); buildStage(stagePick == 4 ? 0 : stagePick) }
            else if (rstate == 6) { music.powerUp.play(); beginRun() }
            else aEdge = true
        })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () {
            if (rstate == 4) OS.toMenu()
            else if (rstate == 5) OS.toMenu()
            else if (rstate == 6) { rstate = 5; buildStage(0) }
            else bEdge = true
        })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { selKey(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { selKey(1, 0) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { selKey(0, 1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate >= 5) selKey(0, -1); else upEdge = true })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        return img`
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a a a a a a a a a a a a a a a a a a a a a
a a a a f f f f a a a a a a a a f f f f a a a a
a a a a f f f f a a a a a a a a f f f f a a a a
a a a a d d d d a a a a a 5 a 5 e e e e a a a a
a a a a d d d d a a a a a a 5 a e e e e a a a a
a a a a d d d d a a a a a 5 a 5 e e e e a a a a
a a a 1 1 1 1 1 a a a a d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 1 1 1 1 d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 1 1 1 1 d d d a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 1 1 1 a a a a a a a a 2 2 2 2 2 a a a
a a a 1 1 a a 1 1 a a a a a a 2 2 a a 2 2 a a a
a a a 1 1 a a 1 1 a a a a a a 2 2 a a 2 2 a a a
e e e 1 1 e e 1 1 e e e e e e 2 2 e e 2 2 e e e
e e e 1 1 e e 1 1 e e e e e e 2 2 e e 2 2 e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
e e e e e e e e e e e e e e e e e e e e e e e e
        `
    }

    OS.register(7, "FIST CLASH", "6 fighters, 4 stages", "FIGHT", start, icon,
        "LEFT/RT=WALK;AWAY=BLOCK;UP=JUMP;DOWN=CROUCH;A=PUNCH;B=KICK;DOWN+A=LOW PUNCH;DOWN+B=SWEEP;AIR A/B=JUMP ATTACKS;D,DF,F+A=KI BLAST;F,D,DF+A=RISING STRIKE;D,DF,F+B=SUPER (FULL);HITS=FILL SUPER")
}
