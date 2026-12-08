
// ============================================================
//  GAME 11: CRYSTAL SAGA - turn-based fantasy RPG (Active Time Battle)
//   MAP     D-pad walk, B party status. Visit the town (inn, shop),
//           clear the CAVE in the east, then climb the sealed TOWER
//           in the north-west and defeat the Void King.
//   BATTLE  Gauges fill by speed; when a hero is ready pick a command
//           with Up/Down, A confirm, B back. Time waits while you choose.
//   Party: ARIN knight (POWER strike), LYRA mage (FIRE, ICE, BOLT),
//          BRAM cleric (CURE, LIFE, CURA). Enemies have weaknesses.
//
//  Tech: map and all game data are compact tables; battle sprites are
//  drawn from primitives; damage popups and effects use small fixed
//  pools; nothing is allocated per frame.
// ============================================================
namespace Saga {
    // 32 x 24 world map, row by row
    const MAP = "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^^^~~~~~~~~~~^^^^^^^~~~~~~~~^^^ff.^^~~~~~~~^^^fffC^^~~~~~~~^^fff...^^~~~~~^^ff....^^~~~~~~^^ff..X...^~~~~~^f....ff.^~~~~~~^ff......^^~~~~^^ff......^~~~~~~^^f.....^^~~~~~~^^f......^^~~~~~~^^^..^^^~~~~~~~~^^.......^~~~~~~~~^^.^^~~~~~~~~~~^^......^~~~~~~~~~~=~~~~~~~~~~~~~^f.....^~~~~~~~~~~=~~~~~~~~~~~~~^ff....^~~~~~~~~~f.f~~~~~~~~~~~~~^.....^~~~~~~~~ff..ff~~~~~~~~~~~^^...^^~~~~~~~ff.....f~~~~~~~~~~~~^.^~~~~~~~~ff..:....ff~~~~~~~~~~~=~~~~~~~~~f..:::.....ff~~~~~~~~~=~~~~~~~~f...:T:.......fff~~~~f.f.~~~~~~~f....::..........ffff....f~~~~~~ff.......:::::::::::::...f~~~~~~~ff.................ff..ff~~~~~~~~fff.....fff.....fff..f~~~~~~~~~~~~fff~~~~~fff~~~~~ffff~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~"
    const MW = 32
    const MH = 24
    const TILECH = "~.f^:=TCX"          // tile index = position in this string
    const DXS = [1, 0, -1, 0]
    const DYS = [0, 1, 0, -1]
    // ---- heroes ----
    const H_NAME = ["ARIN", "LYRA", "BRAM"]
    const H_HP = [60, 38, 46]
    const H_MP = [6, 24, 20]
    const H_ATK = [14, 6, 8]
    const H_DEF = [10, 5, 7]
    const H_MAG = [3, 15, 11]
    const H_SPD = [8, 10, 7]
    const G_HP = [12, 6, 8]
    const G_MP = [1, 4, 4]
    const G_ATK = [3, 1, 2]
    const G_DEF = [2, 1, 1]
    const G_MAG = [0, 3, 2]
    // ---- spells: owner, min level, mp, power, target (0 foe, 1 all foes, 2 ally, 3 all allies, 4 revive), element (1 fire 2 ice 3 bolt)
    const S_NAME = ["POWER", "FIRE", "ICE", "BOLT", "CURE", "LIFE", "CURA"]
    const S_OWN = hex`0000010001000100020002000200`
    const S_LV = hex`0100010003000500010004000600`
    const S_MP = hex`030004000400080003000a000800`
    const S_POW = hex`0000120012000e000c0000000a00`
    const S_TGT = hex`0000000000000100020004000300`
    const S_EL = hex`0000010002000300000000000000`
    // ---- items ----
    const I_NAME = ["POTION", "ETHER", "PHOENIX"]
    const I_COST = [15, 40, 60]
    // ---- foes: hp atk def mag spd exp gold weakness kind colour ----
    const F_NAME = ["SLIME", "BAT", "WOLF", "GOBLIN", "CRAB", "WISP", "GOLEM", "WRAITH", "DRAKE", "CAVE WYRM", "VOID KING"]
    const F_HP = hex`160012001e002d00370023006e00500078004001f802`
    const F_ATK = hex`08000a000c000f0010000800160012001a0016001e00`
    const F_DEF = hex`03000200040007000c000500100009000e000c001200`
    const F_MAG = hex`00000000000000000000100000001600120010001c00`
    const F_SPD = hex`05000c000a00080006000b0004000a00090009000b00`
    const F_EXP = hex`060007000a0010001200120028002a003700c8000000`
    const F_GOLD = hex`0500060008000e0010000f001e0022002d0096000000`
    const F_WEAK = hex`01000300010002000300020003000100020002000000`
    const F_KIND = hex`00000100020003000400050006000500070007000800`      // 0 blob 1 bat 2 beast 3 goblin 4 crab 5 ghost 6 golem 7 dragon 8 king
    const F_COL = hex`07000a000d000700020009000d000c00020006000a00`

    class Hero {
        idx: number; lv: number; exp: number; hp: number; maxhp: number; mp: number; maxmp: number
        atk: number; def: number; mag: number; spd: number; atb: number; defend: boolean; flash: number
        constructor(i: number) {
            this.idx = i; this.lv = 1; this.exp = 0
            this.maxhp = H_HP[i]; this.hp = this.maxhp; this.maxmp = H_MP[i]; this.mp = this.maxmp
            this.atk = H_ATK[i]; this.def = H_DEF[i]; this.mag = H_MAG[i]; this.spd = H_SPD[i]
            this.atb = Math.random() * 50; this.defend = false; this.flash = 0
        }
    }
    class Foe {
        k: number; hp: number; atb: number; x: number; y: number; flash: number; turns: number
        constructor(k: number, x: number, y: number) {
            this.k = k; this.hp = OS.rd(F_HP, k); this.atb = Math.random() * 60; this.x = x; this.y = y; this.flash = 0; this.turns = 0
        }
    }

    // modes
    const M_MAP = 0
    const M_BATTLE = 1
    const M_TOWN = 2
    const M_DUNGEON = 3
    const M_STATUS = 4
    const M_OVER = 5
    const M_END = 6
    // battle sub-states
    const B_TIME = 0
    const B_CMD = 1
    const B_SPELL = 2
    const B_ITEM = 3
    const B_TARGET = 4
    const B_ANIM = 5
    const B_WIN = 6

    let tileImg: Image[] = []
    let heroMap: Image = null
    let party: Hero[] = []
    let save: number[] = []             // snapshot taken at the inn: restore on defeat
    let items: number[] = [3, 1, 1]
    let gold = 60
    let foes: Foe[] = []
    let clock: OS.Clock = null
    let mode = M_MAP
    // map
    let mx = 7
    let my = 16
    let moveDir = -1
    let moveP = 0
    let steps = 15
    let caveDone = false
    let msg = ""
    let msgT = 0
    let camX = 0
    let camY = 0
    // town
    let townSel = 0
    let shop = false
    // dungeon
    let dKind = 0                       // 1 cave, 2 tower
    let dFloor = 0
    let dFloors = 0
    // battle
    let bstate = B_TIME
    let bKind = 0                       // backdrop: 0 field, 1 cave, 2 tower
    let bBoss = false
    let actor = -1                      // hero choosing / acting
    let cmdSel = 0
    let subSel = 0
    let subList: number[] = []
    let pendType = 0                    // 0 attack, 1 spell, 2 item
    let pendId = 0
    let tSide = 0
    let tIdx = 0
    let animT = 0
    let animSide = 0                    // 0 hero acting, 1 foe acting
    let animWho = 0
    let animFx = 0                      // 0 slash 1 fire 2 ice 3 bolt 4 heal 5 dark
    let animTargets = 0                 // bitmask of targets (heroes bits 0-2, foes bits 4-8)
    let winLines: string[] = []
    let ready: number[] = []
    // popups
    const popX: number[] = []
    const popY: number[] = []
    const popS: string[] = []
    const popC: number[] = []
    const popT: number[] = []
    let best = 0
    let isNew = false
    let animClock = 0

    // ---------- art ----------
    function buildArt() {
        tileImg = [
            OS.pic(["88888888", "88988888", "89898888", "88888888", "88888988", "88889898", "88888888", "88888888"]),
            OS.pic(["77777777", "77767777", "77777777", "77777677", "76777777", "77777777", "77777767", "77777777"]),
            OS.pic(["77767777", "77666777", "76666677", "77ee7767", "7777766a", "77776666", "777777e7", "77777777"]),
            OS.pic(["77711777", "77111177", "7711dd77", "71dddde7", "7ddddee7", "dddeeeee", "ddeeeeee", "eeeeeeee"]),
            OS.pic(["dddddddd", "dddddedd", "dddddddd", "dedddddd", "dddddddd", "dddddded", "dddddddd", "ddeddddd"]),
            OS.pic(["e8e8e8e8", "eeeeeeee", "8e8e8e8e", "eeeeeeee", "e8e8e8e8", "eeeeeeee", "8e8e8e8e", "eeeeeeee"]),
            OS.pic(["77222277", "72222227", "22222222", "7dddddd7", "7dfddfd7", "7dddddd7", "7ddffdd7", "77777777"]),
            OS.pic(["77711777", "77111177", "7711dd77", "71dfffe7", "7dfffff7", "ddfffffe", "ddfffffe", "eeeeeeee"]),
            OS.pic(["777c7777", "77cccc77", "77cbcc77", "77cccc77", "77cbbc77", "77cccc77", "7cccccc7", "77777777"])
        ]
        heroMap = OS.pic(["..bbbb..", ".b1111b.", ".b1d1db.", ".bdddd..", "b99999b.", ".9b99b9.", "..9..9..", ".bb..bb."])
        for (let i = 0; i < 10; i++) { popX.push(0); popY.push(0); popS.push(""); popC.push(1); popT.push(9) }
    }

    function tileAt(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 0
        return TILECH.indexOf(MAP.charAt(y * MW + x))
    }
    function walkable(t: number): boolean { return t != 0 && t != 3 }
    function tierAt(x: number, y: number): number {
        if (y >= 14) return 0
        if (x >= 16) return 1
        return 2
    }

    // ---------- party ----------
    function expNeed(lv: number): number { return lv * lv * 10 + 10 }
    function levelUp(h: Hero) {
        const i = h.idx
        h.lv++
        h.maxhp += G_HP[i] + randint(0, 3); h.maxmp += G_MP[i]
        h.atk += G_ATK[i]; h.def += G_DEF[i]; h.mag += G_MAG[i]; h.spd += h.lv % 2
        h.hp = h.maxhp
        h.mp = h.maxmp
    }
    function snapshot() {
        save = []
        for (const h of party) { save.push(h.lv); save.push(h.exp); save.push(h.maxhp); save.push(h.maxmp); save.push(h.atk); save.push(h.def); save.push(h.mag); save.push(h.spd) }
        save.push(gold); save.push(items[0]); save.push(items[1]); save.push(items[2]); save.push(caveDone ? 1 : 0)
    }
    function restore() {
        let k = 0
        for (const h of party) {
            h.lv = save[k++]; h.exp = save[k++]; h.maxhp = save[k++]; h.maxmp = save[k++]
            h.atk = save[k++]; h.def = save[k++]; h.mag = save[k++]; h.spd = save[k++]
            h.hp = h.maxhp; h.mp = h.maxmp
        }
        gold = save[k++]; items[0] = save[k++]; items[1] = save[k++]; items[2] = save[k++]; caveDone = save[k++] == 1
        mx = 7; my = 17; mode = M_MAP; moveDir = -1
    }
    function totalExp(): number { let s = 0; for (const h of party) s += h.exp + h.lv * 20; return s }

    function newGame() {
        party = [new Hero(0), new Hero(1), new Hero(2)]
        items = [3, 1, 1]
        gold = 60
        caveDone = false
        mx = 7; my = 17; moveDir = -1
        steps = 15
        mode = M_MAP
        isNew = false
        best = OS.hiScore(10)
        snapshot()
        say("FIND THE CAVE IN THE EAST", 3)
    }
    function say(s: string, t: number) { msg = s; msgT = t }

    // ---------- map ----------
    function updateMap(dt: number) {
        if (moveDir >= 0) {
            moveP += dt * 48
            if (moveP >= 8) {
                mx += DXS[moveDir]
                my += DYS[moveDir]
                moveDir = -1
                moveP = 0
                arrive()
            }
        }
        if (moveDir < 0 && mode == M_MAP) {
            let d = -1
            if (controller.right.isPressed()) d = 0
            else if (controller.down.isPressed()) d = 1
            else if (controller.left.isPressed()) d = 2
            else if (controller.up.isPressed()) d = 3
            if (d >= 0 && walkable(tileAt(mx + DXS[d], my + DYS[d]))) { moveDir = d; moveP = 0 }
        }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0)
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0)
        camX = Math.max(0, Math.min(MW * 8 - 160, fx - 76))
        camY = Math.max(0, Math.min(MH * 8 - 120, fy - 56))
    }

    function arrive() {
        const t = tileAt(mx, my)
        if (t == 6) { mode = M_TOWN; townSel = 0; shop = false; snapshot(); return }
        if (t == 7) { enterDungeon(1); return }
        if (t == 8) {
            if (!caveDone) { say("A DARK SEAL BLOCKS THE TOWER", 2.5); my++; return }
            enterDungeon(2)
            return
        }
        if (t == 1 || t == 2 || t == 4) {
            steps -= t == 2 ? 2 : 1
            if (steps <= 0) {
                steps = randint(12, 24)
                const tier = tierAt(mx, my)
                const n = randint(1, tier == 0 ? 2 : 3)
                const g: number[] = []
                for (let i = 0; i < n; i++) g.push(tier * 3 + randint(0, 2))
                startBattle(g, 0, false)
            }
        }
    }

    function enterDungeon(kind: number) {
        dKind = kind
        dFloor = 0
        dFloors = kind == 1 ? 3 : 4
        mode = M_DUNGEON
    }
    function dungeonBattle() {
        dFloor++
        const kind = dKind
        if (dFloor >= dFloors) { startBattle([kind == 1 ? 9 : 10], kind, true); return }
        const tier = kind == 1 ? 1 : 2
        const g: number[] = []
        const n = randint(2, 3)
        for (let i = 0; i < n; i++) g.push(tier * 3 + randint(0, 2))
        startBattle(g, kind, false)
    }

    // ---------- battle ----------
    function startBattle(group: number[], kind: number, boss: boolean) {
        foes = []
        const n = group.length
        for (let i = 0; i < n; i++) {
            const big = OS.rd(F_KIND, group[i]) >= 7
            foes.push(new Foe(group[i], big ? 18 : 12 + (i % 2) * 22, big ? (OS.rd(F_KIND, group[i]) == 8 ? 28 : 38) : 16 + i * 19))
        }
        for (const h of party) { h.atb = Math.random() * 40; h.defend = false }
        bKind = kind
        bBoss = boss
        bstate = B_TIME
        ready = []
        actor = -1
        mode = M_BATTLE
        music.siren.play()
    }

    function aliveFoes(): number { let n = 0; for (const f of foes) if (f.hp > 0) n++; return n }
    function aliveHeroes(): number { let n = 0; for (const h of party) if (h.hp > 0) n++; return n }

    function pop(x: number, y: number, s: string, c: number) {
        let k = 0
        for (let i = 0; i < popT.length; i++) if (popT[i] > popT[k]) k = i
        popX[k] = x; popY[k] = y; popS[k] = s; popC[k] = c; popT[k] = -0.25    // appears at the impact
    }
    // heroes stand on a diagonal so each one reads clearly
    function heroX(i: number): number { return 120 + i * 12 }
    function heroY(i: number): number { return 8 + i * 23 }

    function physDmg(atk: number, def: number, mult: number): number {
        return Math.max(1, Math.floor((atk * 2 - def) * mult * (0.85 + Math.random() * 0.3)))
    }

    function heroAct(hi: number) {
        const h = party[hi]
        animSide = 0
        animWho = hi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        if (pendType == 0 || (pendType == 1 && pendId == 0)) {
            const f = foes[tIdx].hp > 0 ? foes[tIdx] : firstFoe()
            if (!f) return
            const mult = pendType == 1 ? 2 : 1
            if (pendType == 1) h.mp -= OS.rd(S_MP, 0)
            const d = physDmg(h.atk, OS.rd(F_DEF, f.k), mult)
            f.hp = Math.max(0, f.hp - d)
            f.flash = 0.5
            pop(f.x + 8, f.y, "" + d, 1)
            animFx = 0
            animTargets = 1 << (4 + foes.indexOf(f))
        } else if (pendType == 1) {
            const s = pendId
            h.mp -= OS.rd(S_MP, s)
            animFx = s == 1 ? 1 : (s == 2 ? 2 : (s == 3 ? 3 : 4))
            if (OS.rd(S_TGT, s) == 0 || OS.rd(S_TGT, s) == 1) {
                for (let i = 0; i < foes.length; i++) {
                    const f = foes[i]
                    if (f.hp <= 0) continue
                    if (OS.rd(S_TGT, s) == 0 && i != tIdx) continue
                    const weak = OS.rd(F_WEAK, f.k) == OS.rd(S_EL, s)
                    const d = Math.max(1, Math.floor((OS.rd(S_POW, s) + h.mag * 2.2) * (weak ? 2 : 1) * (0.9 + Math.random() * 0.2) - OS.rd(F_DEF, f.k) / 2))
                    f.hp = Math.max(0, f.hp - d)
                    f.flash = 0.5
                    pop(f.x + 8, f.y, "" + d, weak ? 5 : 1)
                    animTargets |= 1 << (4 + i)
                }
            } else {
                for (let i = 0; i < 3; i++) {
                    const a = party[i]
                    if (OS.rd(S_TGT, s) == 3 ? a.hp <= 0 : i != tIdx) continue
                    if (OS.rd(S_TGT, s) == 4) {
                        if (a.hp > 0) continue
                        a.hp = Math.floor(a.maxhp / 2)
                        pop(heroX(i), heroY(i), "LIFE", 7)
                    } else {
                        if (a.hp <= 0) continue
                        const v = Math.floor(OS.rd(S_POW, s) + h.mag * 2.5)
                        a.hp = Math.min(a.maxhp, a.hp + v)
                        pop(heroX(i), heroY(i), "" + v, 7)
                    }
                    animTargets |= 1 << i
                }
            }
        } else {
            const it = pendId
            items[it]--
            const a = party[tIdx]
            animFx = 4
            animTargets = 1 << tIdx
            if (it == 0 && a.hp > 0) { a.hp = Math.min(a.maxhp, a.hp + 60); pop(heroX(tIdx), heroY(tIdx), "60", 7) }
            else if (it == 1 && a.hp > 0) { a.mp = Math.min(a.maxmp, a.mp + 25); pop(heroX(tIdx), heroY(tIdx), "MP", 9) }
            else if (it == 2 && a.hp <= 0) { a.hp = Math.floor(a.maxhp / 2); pop(heroX(tIdx), heroY(tIdx), "LIFE", 7) }
        }
        h.atb = 0
        OS.blip(animFx == 0 ? 200 : 700, 40)
    }

    function firstFoe(): Foe { for (const f of foes) if (f.hp > 0) return f; return null }

    function foeAct(fi: number) {
        const f = foes[fi]
        f.atb = 0
        f.turns++
        animSide = 1
        animWho = fi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        // pick a target, preferring someone already hurt
        let ti = randint(0, 2)
        for (let k = 0; k < 3 && party[ti].hp <= 0; k++) ti = (ti + 1) % 3
        if (Math.random() < 0.3) for (let i = 0; i < 3; i++) if (party[i].hp > 0 && party[i].hp < party[ti].hp) ti = i
        const nova = f.k == 10 && f.turns % 3 == 0
        const cast = OS.rd(F_MAG, f.k) > 0 && (nova || Math.random() < 0.4)
        if (cast) {
            animFx = 5
            const all = nova || (f.k >= 9 && Math.random() < 0.5)
            for (let i = 0; i < 3; i++) {
                const h = party[i]
                if (h.hp <= 0 || (!all && i != ti)) continue
                let d = Math.max(1, Math.floor((OS.rd(F_MAG, f.k) * (nova ? 2.2 : 1.6)) * (0.85 + Math.random() * 0.3) - h.mag / 2))
                if (h.defend) d = Math.floor(d / 2)
                h.hp = Math.max(0, h.hp - d)
                h.flash = 0.5
                pop(heroX(i), heroY(i), "" + d, 2)
                animTargets |= 1 << i
            }
        } else {
            animFx = 0
            const h = party[ti]
            let d = physDmg(OS.rd(F_ATK, f.k), h.def, 1)
            if (h.defend) d = Math.floor(d / 2)
            h.hp = Math.max(0, h.hp - d)
            h.flash = 0.5
            pop(heroX(ti), heroY(ti), "" + d, 2)
            animTargets = 1 << ti
        }
        music.zapped.play()
    }

    function battleTick(dt: number) {
        for (const f of foes) if (f.flash > 0) f.flash -= dt
        for (const h of party) if (h.flash > 0) h.flash -= dt
        if (bstate == B_ANIM) {
            animT += dt
            if (animT > 0.8) {
                if (aliveFoes() == 0) { victory(); return }
                if (aliveHeroes() == 0) {
                    mode = M_OVER
                    isNew = OS.submitScore(10, totalExp())
                    best = OS.hiScore(10)
                    music.wawawawaa.play()
                    return
                }
                bstate = B_TIME
            }
            return
        }
        if (bstate != B_TIME) return
        // ready heroes get the menu (time waits while choosing)
        for (let i = 0; i < ready.length; i++) if (party[ready[i]].hp <= 0) { ready.removeAt(i); i-- }
        if (ready.length > 0) { openCmd(ready.shift()); return }
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            if (h.hp <= 0) { h.atb = 0; continue }
            if (h.atb < 100) {
                h.atb += h.spd * dt * 7
                if (h.atb >= 100) { h.atb = 100; h.defend = false; ready.push(i); OS.blip(1200, 20) }
            }
        }
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i]
            if (f.hp <= 0) continue
            f.atb += OS.rd(F_SPD, f.k) * dt * 7
            if (f.atb >= 100) { foeAct(i); return }
        }
    }

    function openCmd(i: number) {
        actor = i
        cmdSel = 0
        bstate = B_CMD
    }

    function victory() {
        let exp = 0
        let g = 0
        for (const f of foes) { exp += OS.rd(F_EXP, f.k); g += OS.rd(F_GOLD, f.k) }
        gold += g
        winLines = ["VICTORY!", "EXP " + exp + "   GOLD " + g]
        for (const h of party) {
            if (h.hp <= 0) continue
            h.exp += exp
            while (h.exp >= expNeed(h.lv) && h.lv < 30) {
                levelUp(h)
                winLines.push(H_NAME[h.idx] + " IS NOW LEVEL " + h.lv)
                for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) == h.lv) winLines.push(" LEARNED " + S_NAME[s])
            }
        }
        if (bBoss && dKind == 1) { caveDone = true; winLines.push("THE TOWER SEAL IS BROKEN!") }
        bstate = B_WIN
        music.powerUp.play()
    }

    function afterVictory() {
        if (bBoss && dKind == 2) {
            mode = M_END
            isNew = OS.submitScore(10, totalExp() + gold)
            best = OS.hiScore(10)
            return
        }
        if (bKind > 0 && !bBoss) { mode = M_DUNGEON; return }
        if (bBoss) { mode = M_MAP; my++; say(dKind == 1 ? "NOW CLIMB THE TOWER (NORTH-WEST)" : "", 3); return }
        mode = M_MAP
    }

    // command list for the acting hero
    function cmdNames(): string[] {
        return ["FIGHT", party[actor].idx == 0 ? "SKILL" : "MAGIC", "ITEM", "DEFEND", "RUN"]
    }
    function buildSpellList() {
        subList = []
        const h = party[actor]
        for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) <= h.lv) subList.push(s)
        subSel = 0
    }

    // ---------- input ----------
    function onDir(dx: number, dy: number) {
        if (mode == M_BATTLE) {
            if (bstate == B_CMD) cmdSel = (cmdSel + dy + 5) % 5
            else if (bstate == B_SPELL) { if (subList.length > 0) subSel = (subSel + dy + subList.length) % subList.length }
            else if (bstate == B_ITEM) subSel = (subSel + dy + 3) % 3
            else if (bstate == B_TARGET) {
                const n = tSide == 0 ? foes.length : 3
                for (let k = 0; k < n; k++) {
                    tIdx = (tIdx + (dy != 0 ? dy : dx) + n) % n
                    if (tSide == 0 ? foes[tIdx].hp > 0 : true) break
                }
            }
            OS.blip(900, 10)
        } else if (mode == M_TOWN) {
            const n = shop ? 4 : 3
            townSel = (townSel + dy + n) % n
            OS.blip(900, 10)
        }
    }

    function chooseTarget(side: number) {
        tSide = side
        tIdx = 0
        if (side == 0) { while (tIdx < foes.length && foes[tIdx].hp <= 0) tIdx++ }
        else tIdx = actor
        bstate = B_TARGET
    }

    function onA() {
        if (msgT > 0 && mode == M_MAP) { msgT = 0; return }
        if (mode == M_OVER) { restore(); return }
        if (mode == M_END) { newGame(); return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_DUNGEON) { dungeonBattle(); return }
        if (mode == M_TOWN) {
            if (!shop) {
                if (townSel == 0) {
                    if (gold >= 10) { gold -= 10; for (const h of party) { h.hp = h.maxhp; h.mp = h.maxmp } snapshot(); say("YOU REST AT THE INN", 2); music.baDing.play() }
                    else say("NOT ENOUGH GOLD", 2)
                } else if (townSel == 1) { shop = true; townSel = 0 }
                else { mode = M_MAP; my++ }
            } else {
                if (townSel == 3) { shop = false; townSel = 1; return }
                if (gold >= I_COST[townSel] && items[townSel] < 9) { gold -= I_COST[townSel]; items[townSel]++; OS.blip(1300, 30) }
                else say(items[townSel] >= 9 ? "YOU CAN'T CARRY MORE" : "NOT ENOUGH GOLD", 1.5)
            }
            return
        }
        if (mode != M_BATTLE) return
        if (bstate == B_WIN) {
            if (winLines.length > 4) { winLines.removeAt(2); return }
            afterVictory()
            return
        }
        if (bstate == B_CMD) {
            if (cmdSel == 0) { pendType = 0; chooseTarget(0) }
            else if (cmdSel == 1) { buildSpellList(); bstate = B_SPELL }
            else if (cmdSel == 2) { subSel = 0; bstate = B_ITEM }
            else if (cmdSel == 3) { party[actor].defend = true; party[actor].atb = 0; bstate = B_TIME }
            else {
                if (!bBoss && Math.random() < 0.6) { mode = bKind > 0 ? M_DUNGEON : M_MAP; if (bKind > 0) dFloor-- }
                else { say("CAN'T ESCAPE!", 1); party[actor].atb = 0; bstate = B_TIME }
            }
        } else if (bstate == B_SPELL) {
            if (subList.length == 0) return
            const s = subList[subSel]
            if (party[actor].mp < OS.rd(S_MP, s)) { OS.blip(120, 60); return }
            pendType = 1
            pendId = s
            if (OS.rd(S_TGT, s) == 1 || OS.rd(S_TGT, s) == 3) heroAct(actor)
            else chooseTarget(OS.rd(S_TGT, s) == 0 ? 0 : 1)
        } else if (bstate == B_ITEM) {
            if (items[subSel] <= 0) { OS.blip(120, 60); return }
            pendType = 2
            pendId = subSel
            chooseTarget(1)
        } else if (bstate == B_TARGET) {
            heroAct(actor)
        }
    }

    function onB() {
        if (mode == M_MAP && moveDir < 0) { mode = M_STATUS; return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_OVER || mode == M_END) { OS.toMenu(); return }
        if (mode == M_DUNGEON) { mode = M_MAP; my++; return }      // retreat
        if (mode == M_TOWN) { if (shop) { shop = false; townSel = 1 } else { mode = M_MAP; my++ } return }
        if (mode != M_BATTLE) return
        if (bstate == B_SPELL || bstate == B_ITEM) bstate = B_CMD
        else if (bstate == B_TARGET) bstate = pendType == 0 ? B_CMD : (pendType == 1 ? B_SPELL : B_ITEM)
    }

    function update() {
        const dt = clock.tick(0.05)
        animClock += dt
        for (let i = 0; i < popT.length; i++) if (popT[i] < 2) popT[i] += dt
        if (msgT > 0) msgT -= dt
        if (mode == M_MAP) updateMap(dt)
        else if (mode == M_BATTLE) battleTick(dt)
    }

    // ---------- drawing ----------
    function win(t: Image, x: number, y: number, w: number, h: number) {
        t.fillRect(x, y, w, h, 8)
        t.fillRect(x, y + h - (h >> 2), w, h >> 2, 12)
        t.drawRect(x, y, w, h, 1)
        t.drawRect(x + 1, y + 1, w - 2, h - 2, 9)
    }

    function drawHeroB(t: Image, i: number, x: number, y: number) {
        const h = party[i]
        if (h.hp <= 0) { t.fillRect(x - 6, y + 10, 14, 4, i == 0 ? 11 : (i == 1 ? 10 : 1)); t.fillRect(x + 8, y + 10, 4, 4, 13); return }
        const fl = h.flash > 0 && Math.floor(h.flash * 20) % 2 == 0
        const body = fl ? 1 : (i == 0 ? 11 : (i == 1 ? 10 : 1))
        t.fillRect(x - 3, y + 4, 8, 8, body)
        t.fillRect(x - 3, y + 12, 3, 4, i == 0 ? 12 : body)
        t.fillRect(x + 2, y + 12, 3, 4, i == 0 ? 12 : body)
        t.fillRect(x - 2, y - 1, 6, 5, 13)
        t.setPixel(x - 1, y + 1, 15)
        if (i == 0) { t.fillRect(x - 3, y - 2, 8, 2, 11); t.drawLine(x - 6, y + 2, x - 6, y + 12, 1); t.fillRect(x - 8, y + 9, 5, 2, 14) }
        else if (i == 1) { t.fillRect(x - 3, y - 2, 8, 2, 10); t.fillRect(x - 1, y - 5, 4, 3, 10); t.fillRect(x, y - 7, 2, 2, 10); t.drawLine(x - 6, y - 2, x - 6, y + 14, 14); t.setPixel(x - 6, y - 3, 5) }
        else { t.fillRect(x - 3, y - 2, 8, 2, 1); t.fillRect(x, y + 6, 2, 5, 2); t.fillRect(x - 1, y + 7, 4, 1, 2) }
        if (h.defend) t.drawRect(x - 9, y - 3, 3, 8, 9)
        if (bstate == B_CMD || bstate == B_SPELL || bstate == B_ITEM || bstate == B_TARGET) if (actor == i) t.fillRect(x + 1, y - 10, 2, 3, 5)
    }

    function drawFoe(t: Image, f: Foe) {
        if (f.hp <= 0) return
        const fl = f.flash > 0 && Math.floor(f.flash * 20) % 2 == 0
        const c = fl ? 1 : OS.rd(F_COL, f.k)
        const x = f.x
        const y = f.y
        const k = OS.rd(F_KIND, f.k)
        const bob = Math.floor(animClock * 3 + f.x) % 2
        if (k == 0) { t.fillCircle(x + 8, y + 10 + bob, 7, c); t.fillRect(x + 1, y + 10, 15, 6, c); t.fillRect(x + 4, y + 7, 2, 2, 15); t.fillRect(x + 10, y + 7, 2, 2, 15) }
        else if (k == 1) { t.fillCircle(x + 8, y + 8, 3, c); for (let s = -1; s <= 1; s += 2) { t.drawLine(x + 8, y + 8, x + 8 + s * 9, y + 3 + bob * 6, c); t.drawLine(x + 8 + s * 9, y + 3 + bob * 6, x + 8 + s * 5, y + 11, c) } t.setPixel(x + 7, y + 7, 2); t.setPixel(x + 9, y + 7, 2) }
        else if (k == 2) { t.fillRect(x + 2, y + 6, 14, 7, c); t.fillRect(x, y + 3, 6, 6, c); t.setPixel(x + 1, y + 5, 2); for (let l = 0; l < 4; l++) t.fillRect(x + 3 + l * 4, y + 13, 2, 4 - (l + bob) % 2, c); t.drawLine(x + 16, y + 7, x + 19, y + 4, c) }
        else if (k == 3) { t.fillRect(x + 4, y + 5, 8, 8, c); t.fillCircle(x + 8, y + 2, 4, c); t.setPixel(x + 6, y + 1, 2); t.setPixel(x + 10, y + 1, 2); t.fillRect(x + 4, y + 13, 3, 4, 14); t.fillRect(x + 9, y + 13, 3, 4, 14); t.drawLine(x + 13, y + 6, x + 17, y + bob, 13) }
        else if (k == 4) { t.fillCircle(x + 8, y + 11, 6, c); t.fillCircle(x + 1, y + 6 - bob, 3, c); t.fillCircle(x + 15, y + 6 - bob, 3, c); t.setPixel(x + 6, y + 8, 15); t.setPixel(x + 10, y + 8, 15) }
        else if (k == 5) { t.fillCircle(x + 8, y + 7, 6, c); t.fillRect(x + 2, y + 7, 13, 6, c); for (let w = 0; w < 4; w++) t.fillRect(x + 2 + w * 4, y + 13, 2, 2 + (w + bob) % 2 * 2, c); t.fillRect(x + 5, y + 5, 2, 3, 15); t.fillRect(x + 10, y + 5, 2, 3, 15) }
        else if (k == 6) { t.fillRect(x, y, 18, 20, c); t.fillRect(x - 4, y + 4, 4, 12, c); t.fillRect(x + 18, y + 4, 4, 12, c); t.fillRect(x + 4, y + 4, 3, 2, 2); t.fillRect(x + 11, y + 4, 3, 2, 2); t.drawLine(x + 2, y + 12, x + 15, y + 12, 14) }
        else if (k == 7) {
            t.fillRect(x + 6, y + 10, 22, 12, c); t.fillRect(x, y + 2, 9, 8, c); t.fillRect(x + 4, y + 8, 5, 6, c)
            t.setPixel(x + 2, y + 4, 5); t.setPixel(x + 3, y + 4, 5)
            t.drawLine(x + 14, y + 10, x + 22, y - 6 + bob * 3, c); t.drawLine(x + 22, y - 6 + bob * 3, x + 30, y + 8, c); t.drawLine(x + 14, y + 10, x + 30, y + 8, c)
            for (let l = 0; l < 3; l++) t.fillRect(x + 9 + l * 7, y + 22, 3, 4, c)
            t.drawLine(x + 28, y + 16, x + 36, y + 12, c)
        } else {
            t.fillRect(x + 4, y + 8, 22, 28, c); t.fillRect(x, y + 12, 6, 18, c); t.fillRect(x + 24, y + 12, 6, 18, c)
            t.fillCircle(x + 15, y + 4, 6, 12); t.fillRect(x + 12, y + 2, 2, 2, 2); t.fillRect(x + 17, y + 2, 2, 2, 2)
            for (let p = 0; p < 4; p++) t.fillRect(x + 9 + p * 4, y - 4, 2, 3, 5)
            t.fillCircle(x + 15, y + 20, 3 + bob, 2)
        }
    }

    function drawFx(t: Image) {
        if (bstate != B_ANIM || animT > 0.45) return
        const p = animT / 0.45
        for (let i = 0; i < 3; i++) if (animTargets & (1 << i)) fxAt(t, heroX(i), heroY(i) + 6, p)
        for (let i = 0; i < foes.length; i++) if (animTargets & (1 << (4 + i))) fxAt(t, foes[i].x + 9, foes[i].y + 9, p)
    }
    function fxAt(t: Image, x: number, y: number, p: number) {
        if (animFx == 0) { const o = Math.floor(p * 12) - 6; t.drawLine(x - 6 + o, y - 8, x + 2 + o, y + 6, 1); t.drawLine(x - 3 + o, y - 8, x + 5 + o, y + 6, 9) }
        else if (animFx == 1) { t.fillCircle(x, y, Math.floor(3 + p * 8), 2); t.fillCircle(x, y, Math.floor(2 + p * 4), 4); t.fillCircle(x, y, 2, 5) }
        else if (animFx == 2) { for (let k = 0; k < 4; k++) { const a = k * 1.57 + p * 3; const r = 10 - p * 8; t.fillRect(x + Math.round(Math.cos(a) * r) - 1, y + Math.round(Math.sin(a) * r) - 1, 3, 3, 9) } t.fillRect(x - 1, y - 1, 3, 3, 1) }
        else if (animFx == 3) { let lx = x; let ly = y - 30; for (let k = 0; k < 5; k++) { const nx = x + randint(-4, 4); const ny = ly + 7; t.drawLine(lx, ly, nx, ny, 5); lx = nx; ly = ny } }
        else if (animFx == 4) { for (let k = 0; k < 5; k++) t.setPixel(x - 6 + k * 3, y + 6 - Math.floor(p * 14) - (k % 2) * 3, 7) }
        else { t.fillCircle(x, y, Math.floor(10 - p * 8), 12); t.fillCircle(x, y, Math.floor(6 - p * 5), 10) }
    }

    function renderMap(t: Image) {
        const cx = Math.floor(camX)
        const cy = Math.floor(camY)
        const tx0 = cx >> 3
        const ty0 = cy >> 3
        for (let ty = ty0; ty <= ty0 + 15 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 20 && tx < MW; tx++) {
                let k = tileAt(tx, ty)
                if (k == 0 && (Math.floor(animClock * 2) + tx + ty) % 2 == 0) { t.drawImage(tileImg[0], tx * 8 - cx + 1, ty * 8 - cy); continue }
                t.drawImage(tileImg[k], tx * 8 - cx, ty * 8 - cy)
            }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0) - cx
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0) - cy
        t.drawTransparentImage(heroMap, Math.floor(fx), Math.floor(fy) - (moveDir >= 0 ? Math.floor(moveP / 4) % 2 : 0))
        const region = my >= 14 ? "MEADOWS" : (mx >= 16 ? "EAST HILLS" : "DARK WOODS")
        win(t, 0, 0, 74, 11)
        t.print(region, 4, 3, 1, image.font5)
        win(t, 112, 0, 48, 11)
        t.print(gold + "G", 116, 3, 5, image.font5)
    }

    function renderBattle(t: Image) {
        const top = bKind == 0 ? 9 : (bKind == 1 ? 12 : 10)
        const ground = bKind == 0 ? 7 : (bKind == 1 ? 14 : 12)
        t.fillRect(0, 0, 160, 50, top)
        t.fillRect(0, 50, 160, 28, ground)
        for (let k = 0; k < 6; k++) t.drawLine(0, 52 + k * 5, 159, 52 + k * 5, bKind == 0 ? 6 : 15)
        for (const f of foes) {
            const step = bstate == B_ANIM && animSide == 1 && foes[animWho] == f && animT < 0.3 ? 6 : 0
            f.x += step
            drawFoe(t, f)
            f.x -= step
        }
        for (let i = 0; i < 3; i++) {
            const step = bstate == B_ANIM && animSide == 0 && animWho == i && animT < 0.35 ? -10 : 0
            drawHeroB(t, i, heroX(i) + step, heroY(i))
        }
        drawFx(t)
        for (let i = 0; i < popT.length; i++) {
            if (popT[i] < 0 || popT[i] > 0.9) continue
            const y = Math.floor(popY[i] - popT[i] * 14)
            t.print(popS[i], popX[i] - popS[i].length * 3 + 1, y + 1, 15, image.font5)
            t.print(popS[i], popX[i] - popS[i].length * 3, y, popC[i], image.font5)
        }
        // target cursor
        if (bstate == B_TARGET) {
            const blink = Math.floor(animClock * 6) % 2
            if (tSide == 0) { const f = foes[tIdx]; t.fillRect(f.x - 6 + blink, f.y + 6, 4, 3, 5); OS.center(t, F_NAME[f.k], 2, 1, image.font5) }
            else { t.fillRect(heroX(tIdx) - 14 + blink, heroY(tIdx) + 4, 4, 3, 5); OS.center(t, H_NAME[tIdx], 2, 1, image.font5) }
        }
        // status window
        win(t, 0, 78, 160, 42)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 82 + i * 12
            const nameC = actor == i && bstate >= B_CMD && bstate <= B_TARGET ? 5 : (h.hp <= 0 ? 2 : 1)
            t.print(H_NAME[i], 4, y, nameC, image.font5)
            t.print(h.hp + "/" + h.maxhp, 32, y, h.hp < h.maxhp / 4 ? 5 : 1, image.font5)
            t.print("M" + h.mp, 82, y, 9, image.font5)
            t.fillRect(110, y + 1, 46, 4, 15)
            t.fillRect(110, y + 1, Math.floor(46 * h.atb / 100), 4, h.atb >= 100 ? 5 : 9)
        }
        // command / sub menus
        if (bstate == B_CMD) {
            const names = cmdNames()
            win(t, 62, 22, 46, 54)
            for (let i = 0; i < 5; i++) t.print((cmdSel == i ? ">" : " ") + names[i], 65, 26 + i * 10, cmdSel == i ? 5 : 1, image.font5)
        } else if (bstate == B_SPELL) {
            win(t, 42, 22, 64, 54)
            if (subList.length == 0) t.print("NONE", 48, 28, 1, image.font5)
            for (let i = 0; i < subList.length; i++) {
                const s = subList[i]
                const ok = party[actor].mp >= OS.rd(S_MP, s)
                t.print((subSel == i ? ">" : " ") + S_NAME[s] + " " + OS.rd(S_MP, s), 45, 26 + i * 10, subSel == i ? 5 : (ok ? 1 : 11), image.font5)
            }
        } else if (bstate == B_ITEM) {
            win(t, 36, 22, 70, 40)
            for (let i = 0; i < 3; i++) t.print((subSel == i ? ">" : " ") + I_NAME[i] + " " + items[i], 39, 26 + i * 10, subSel == i ? 5 : (items[i] > 0 ? 1 : 11), image.font5)
        } else if (bstate == B_WIN) {
            win(t, 6, 14, 148, 56)
            for (let i = 0; i < Math.min(4, winLines.length); i++) OS.center(t, winLines[i], 20 + i * 11, i == 0 ? 5 : 1, i == 0 ? image.font8 : image.font5)
        }
        if (bBoss && bstate == B_TIME) OS.center(t, F_NAME[foes[0].k], 2, 2, image.font5)
    }

    function renderTown(t: Image) {
        t.fill(14)
        for (let k = 0; k < 5; k++) { t.fillRect(8 + k * 32, 20, 24, 20, 13); t.fillRect(6 + k * 32, 14, 28, 7, 2); t.fillRect(17 + k * 32, 30, 6, 10, 15) }
        t.fillRect(0, 40, 160, 80, 13)
        win(t, 30, 50, 100, 56)
        OS.center(t, shop ? "ITEM SHOP" : "TOWN OF ELM", 54, 5, image.font5)
        const opts = shop ? [I_NAME[0] + " " + I_COST[0] + "G", I_NAME[1] + " " + I_COST[1] + "G", I_NAME[2] + " " + I_COST[2] + "G", "BACK"] : ["INN 10G", "SHOP", "LEAVE"]
        for (let i = 0; i < opts.length; i++) t.print((townSel == i ? ">" : " ") + opts[i], 40, 66 + i * 9, townSel == i ? 5 : 1, image.font5)
        if (shop && townSel < 3) t.print("HAVE " + items[townSel], 96, 66 + townSel * 9, 9, image.font5)
        win(t, 112, 0, 48, 11)
        t.print(gold + "G", 116, 3, 5, image.font5)
    }

    function renderStatus(t: Image) {
        renderMap(t)
        win(t, 6, 14, 148, 98)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 19 + i * 24
            t.print(H_NAME[i] + "  LV " + h.lv, 12, y, 5, image.font5)
            t.print("HP " + h.hp + "/" + h.maxhp + "  MP " + h.mp + "/" + h.maxmp, 12, y + 8, 1, image.font5)
            t.print("NEXT " + (expNeed(h.lv) - h.exp) + " EXP", 12, y + 15, 9, image.font5)
        }
        t.print("POT " + items[0] + "  ETH " + items[1] + "  PHX " + items[2], 12, 92, 1, image.font5)
        t.print("GOLD " + gold, 12, 101, 5, image.font5)
    }

    function render(t: Image) {
        if (mode == M_MAP) renderMap(t)
        else if (mode == M_BATTLE) renderBattle(t)
        else if (mode == M_TOWN) renderTown(t)
        else if (mode == M_STATUS) renderStatus(t)
        else if (mode == M_DUNGEON) {
            t.fill(dKind == 1 ? 15 : 12)
            for (let k = 0; k < 8; k++) t.fillRect(k * 20 + 4, 30, 12, 60, dKind == 1 ? 14 : 10)
            win(t, 16, 36, 128, 48)
            OS.center(t, (dKind == 1 ? "CAVE" : "TOWER") + " - FLOOR " + (dFloor + 1) + "/" + dFloors, 41, 5, image.font5)
            OS.center(t, dFloor + 1 >= dFloors ? "A GREAT EVIL WAITS..." : "MONSTERS LURK AHEAD", 53, 1, image.font5)
            OS.center(t, "A: GO ON   B: RETREAT", 70, 9, image.font5)
        } else if (mode == M_OVER) {
            t.fill(15)
            OS.center(t, "THE PARTY HAS FALLEN", 40, 2, image.font5)
            OS.center(t, "A: RETRY FROM THE INN", 60, 1, image.font5)
            OS.center(t, "B: MENU", 72, 1, image.font5)
        } else if (mode == M_END) {
            t.fill(12)
            t.fillCircle(80, 38, 12, 9); t.fillCircle(80, 38, 6, 1)
            OS.center(t, "THE CRYSTAL SHINES AGAIN", 60, 5, image.font5)
            OS.center(t, "SCORE " + (totalExp() + gold) + (isNew ? "  NEW RECORD!" : "  BEST " + best), 74, 1, image.font5)
            OS.center(t, "A: NEW GAME   B: MENU", 90, 9, image.font5)
        }
        if (msgT > 0 && (mode == M_MAP || mode == M_TOWN || mode == M_BATTLE)) {
            win(t, 4, 100, 152, 16)
            OS.center(t, msg, 105, 1, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildArt()
        newGame()
        clock = new OS.Clock()
        controller.A.onEvent(ControllerButtonEvent.Pressed, onA)
        controller.B.onEvent(ControllerButtonEvent.Pressed, onB)
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { onDir(0, -1) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { onDir(0, 1) })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { onDir(-1, 0) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { onDir(1, 0) })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image {
        const m = image.create(24, 24)
        m.fill(8)
        m.fillRect(0, 17, 24, 7, 12)
        m.drawRect(0, 0, 24, 24, 1)
        // a crystal and a sword
        m.fillRect(14, 4, 5, 9, 9); m.fillRect(15, 2, 3, 2, 9); m.fillRect(15, 13, 3, 2, 9); m.fillRect(15, 5, 1, 6, 1)
        m.drawLine(4, 18, 11, 5, 1); m.drawLine(5, 18, 12, 5, 11); m.drawLine(3, 14, 9, 17, 14)
        m.fillRect(3, 19, 3, 2, 5)
        return m
    }

    OS.register(10, "CRYSTAL SAGA", "Turn-based fantasy RPG", "RPG", start, icon)
}
