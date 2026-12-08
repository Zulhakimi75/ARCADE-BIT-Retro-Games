
// ============================================================
//  GAME 8: FIST CLASH - 1-on-1 fighting
//   Left/Right walk (hold AWAY from the opponent to block)
//   Up jump, Down crouch, A punch, B kick
//   Crouch + A low punch, Crouch + B sweep (knockdown), air A/B
//   KI BLAST      Down, Down-Forward, Forward + A
//   RISING STRIKE Forward, Down, Down-Forward + A  (anti-air, invincible start)
//   Best of 3 rounds, beat 4 rivals to become champion.
//
//  Tech: fighters are drawn from ~12 rectangles per pose (no sprite
//  sheets), so palettes are free and memory stays tiny; frame data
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
    const MV_START = hex`320064003200780032003c00c8001400`
    const MV_ACTIVE = hex`50006400500078009001900132001801`
    const MV_REC = hex`7800dc0078002c01000000005e01c201`
    const MV_DMG = hex`06000a0005000900090007000c000e00`
    const MV_X0 = hex`08000800080006000400040000000200`
    const MV_X1 = hex`16001b0015001a001400130000000e00`
    const MV_Y0 = hex`e1ffe8fff2fffaffeeffe8ff0000d2ff`
    const MV_Y1 = hex`e7fff1fff9fffffffafff4ff0000f6ff`
    const MV_LOW = hex`00000000010001000000000000000000`
    const MV_AIR = hex`00000000000000000100010000000000`
    const MV_KD = hex`00000000000001000000000000000100`
    const MV_STUN = hex`dc004001dc00f4014001180190015802`
    const MV_PUSH = hex`3200500028003c003c0032005a002800`
    // roster: name, gi, belt, skin, hair, hp, skill
    const NAMES = ["KAI", "RAZA", "TORA", "VEX", "KAGE"]
    const GI = hex`0100020006000a000f00`
    const BELT = hex`0f000f0005000f000200`
    const SKIN = hex`0d000e000d000d000d00`
    const HAIR = hex`0f000f00040001000c00`
    const MAXHP = hex`6400640069006e008200`

    class Fighter {
        def: number; x: number; y: number; vx: number; vy: number; face: number
        hp: number; disp: number; state: number; t: number; move: number; hit: boolean; stun: number
        crouch: boolean; back: boolean; cpu: boolean; wins: number; flash: number; projCd: number; walkT: number
        inDir: number; aiT: number; aiHold: number
        constructor(def: number, cpu: boolean) {
            this.def = def; this.cpu = cpu; this.wins = 0
            this.x = 0; this.y = FLOOR; this.vx = 0; this.vy = 0; this.face = 1
            this.hp = OS.rd(MAXHP, def); this.disp = this.hp; this.state = ST_IDLE; this.t = 0; this.move = -1
            this.hit = false; this.stun = 0; this.crouch = false; this.back = false; this.flash = 0
            this.projCd = 0; this.walkT = 0; this.inDir = 0; this.aiT = 0; this.aiHold = 0
        }
    }
    class Ball {
        x: number; y: number; vx: number; owner: Fighter; alive: boolean
        constructor() { this.x = 0; this.y = 0; this.vx = 0; this.owner = null; this.alive = false }
    }

    let bg: Image = null
    let p1: Fighter = null
    let p2: Fighter = null
    let balls: Ball[] = []
    let clock: OS.Clock = null
    let ladder = 1
    let round = 1
    let rstate = 0          // 0 intro, 1 fight, 2 ko, 3 match result, 4 game over / champion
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

    // ---------- stage ----------
    function buildStage() {
        bg = image.create(160, 120)
        const bands = [12, 12, 10, 10, 3, 3, 4]
        for (let i = 0; i < bands.length; i++) bg.fillRect(0, i * 11, 160, 11, bands[i])
        bg.fillCircle(118, 70, 12, 5)
        bg.fillRect(0, 74, 160, 26, 4)
        // skyline
        let x = 0
        let s = 7
        while (x < 160) {
            s = (s * 37 + 11) % 101
            const w = 10 + s % 14
            const h = 18 + (s * 3) % 30
            bg.fillRect(x, 96 - h, w, h, 15)
            for (let wy = 96 - h + 3; wy < 92; wy += 5)
                for (let wx = x + 2; wx < x + w - 2; wx += 4)
                    if ((wx * 7 + wy * 3 + s) % 5 == 0) bg.fillRect(wx, wy, 2, 2, 5)
            x += w + 1
        }
        bg.fillRect(0, 96, 160, 24, 14)
        for (let y = 98; y < 120; y += 4) bg.drawLine(0, y, 159, y, 13)
        for (let k = 0; k < 9; k++) bg.drawLine(80 + (k - 4) * 12, 96, 80 + (k - 4) * 40, 119, 13)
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
        p2 = new Fighter(ladder, true)
        p1.wins = 0
        round = 1
        resetRound()
    }
    function newGame() {
        p1 = new Fighter(0, false)
        ladder = 1
        score = 0
        isNew = false
        champion = false
        best = OS.hiScore(7)
        newMatch()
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
            if (ladder >= NAMES.length) { champion = true; finish() }
            else newMatch()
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
            if (m == 6) tgt.hp = Math.max(1, tgt.hp - 2)
            OS.blip(400, 20)
        } else {
            const scaled = tgt.state == ST_HIT ? Math.ceil(OS.rd(MV_DMG, m) * 0.8) : OS.rd(MV_DMG, m)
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
        if (f.state != ST_ATTACK || f.hit || f.move == 6) return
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
            const sp = f.inDir > 0 ? 52 : 42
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
            if (m == 6 && f.t >= OS.rdf(MV_START, 6) && f.projCd <= 0) {
                for (const b of balls) if (!b.alive) {
                    b.alive = true; b.owner = f; b.x = f.x + f.face * 14; b.y = f.y - 26; b.vx = f.face * 95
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
            } else if (bEdge) startMove(p1, air ? 4 : (p1.crouch ? 3 : 1))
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
        const lv = ladder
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
                if (o != b && o.alive && o.owner != b.owner && Math.abs(o.x - b.x) < 8) { o.alive = false; b.alive = false; sparkX = b.x; sparkY = b.y; sparkT = 0.15 }
            }
            if (!b.alive) continue
            const t = b.owner == p1 ? p2 : p1
            if (rstate == 1 && !invincible(t) && Math.abs(t.x - b.x) < 10 && b.y > t.y - (t.crouch ? 20 : 36)) {
                b.alive = false
                applyHit(b.owner, t, 6, b.x, b.y)
            }
        }
    }

    // ---------- drawing ----------
    let sx = 0
    function R(t: Image, f: Fighter, dx: number, dy: number, w: number, h: number, c: number) {
        const x = f.face > 0 ? f.x + dx : f.x - dx - w
        t.fillRect(Math.floor(x) + sx, Math.floor(f.y + dy), w, h, c)
    }

    function drawFighter(t: Image, f: Fighter) {
        const gi = f.flash > 0 ? 1 : OS.rd(GI, f.def)
        const belt = OS.rd(BELT, f.def)
        const skin = f.flash > 0 ? 1 : OS.rd(SKIN, f.def)
        const hair = OS.rd(HAIR, f.def)
        const pants = gi == 15 ? 12 : gi
        // shadow
        t.fillRect(Math.floor(f.x) - 9 + sx, FLOOR, 18, 2, 15)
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
        R(t, f, -6 + lean, ty, 12, 14, gi)
        R(t, f, -6 + lean, ty + 12, 12, 2, belt)
        R(t, f, -3 + lean * 2, ty - 8, 7, 8, skin)
        R(t, f, -4 + lean * 2, ty - 9, 8, 3, hair)
        R(t, f, -4 + lean * 2, ty - 9, 2, 6, hair)
        R(t, f, 2 + lean * 2, ty - 5, 1, 1, 15)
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
        t.fillRect(x - 1, 3, w + 2, 7, 1)
        t.fillRect(x, 4, w, 5, 15)
        if (right) { t.fillRect(x + w - dW, 4, dW, 5, 2); t.fillRect(x + w - hpW, 4, hpW, 5, 5) }
        else { t.fillRect(x, 4, dW, 5, 2); t.fillRect(x, 4, hpW, 5, 5) }
        const nm = NAMES[f.def]
        t.print(nm, right ? x + w - nm.length * 6 : x, 12, 1, image.font5)
        for (let i = 0; i < f.wins; i++) t.fillRect(right ? x + w - 6 - i * 6 - nm.length * 6 - 2 : x + nm.length * 6 + 3 + i * 6, 12, 4, 4, 5)
    }

    function render(t: Image) {
        sx = shake > 0 ? randint(-2, 2) : 0
        t.drawImage(bg, sx, 0)
        if (sx != 0) t.fillRect(sx > 0 ? 0 : 158, 0, 2, 120, 15)
        drawFighter(t, p2)
        drawFighter(t, p1)
        for (const b of balls) if (b.alive) {
            const x = Math.floor(b.x) + sx
            const y = Math.floor(b.y)
            t.fillCircle(x - OS.sgn(b.vx) * 5, y, 2, 8)
            t.fillCircle(x, y, 4, 9)
            t.fillCircle(x, y, 2, 1)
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
            OS.center(t, "VS " + NAMES[p2.def] + "  (" + ladder + "/" + (NAMES.length - 1) + ")", 62, 1, image.font5)
            if (ladder == 1) {
                OS.center(t, "D,DF,F+A KI BLAST", 72, 1, image.font5)
                OS.center(t, "F,D,DF+A RISING STRIKE", 80, 1, image.font5)
            }
        }
        if (rstate == 4) OS.endCard(t, champion ? "CHAMPION!" : "DEFEATED", score, best, isNew, 15, 1, 5)
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildStage()
        for (let i = 0; i < 4; i++) balls.push(new Ball())
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate == 4) newGame(); else aEdge = true })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { if (rstate == 4) OS.toMenu(); else bEdge = true })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { upEdge = true })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(10)
        m.fillRect(0, 17, 24, 7, 14)
        // two fighters mid-clash
        m.fillRect(3, 9, 5, 6, 1); m.fillRect(4, 5, 4, 4, 13); m.fillRect(4, 4, 4, 2, 15)
        m.fillRect(3, 15, 2, 4, 1); m.fillRect(7, 15, 2, 4, 1)
        m.fillRect(8, 10, 5, 2, 1); m.fillRect(12, 9, 3, 3, 13)
        m.fillRect(16, 9, 5, 6, 2); m.fillRect(16, 5, 4, 4, 14); m.fillRect(16, 4, 4, 2, 15)
        m.fillRect(15, 15, 2, 4, 2); m.fillRect(19, 15, 2, 4, 2)
        m.drawLine(13, 6, 15, 8, 5); m.drawLine(15, 6, 13, 8, 5)
        return m
    }

    OS.register(7, "FIST CLASH", "1-on-1 fighter", "FIGHT", start, icon)
}
