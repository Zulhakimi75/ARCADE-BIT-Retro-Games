
    // ================= tables =================
    const NAMES = ["WREN", "ELDER ODO", "VESPER", "MORWEN", "GRISK", "HOLLOW KING", "SIR CALDER", "THE CROW",
        "THE MOURNER", "TALLOW", "DROWNED SAINT", "COIN-EATER"]
    const COL = [15, 10, 1, 15]
    // tiles by id (order of art/hb_maps.py's KEY)
    const T_GRAVE = 13
    const T_SHRINE = 17
    const T_LAVA = 24
    const T_CHEST = 27
    const T_CANDLE = 28
    const T_STATUE = 29
    const T_GATE = 31
    const T_TORCH = 42
    // per area: weather (0 none, 1 ash, 2 rising embers, 3 snow, 4 rain, 5 spores, 6 dust) and darkness
    const PFX = hex`01050401060106060103040205060201`
    const DARK = hex`00000000000101010000000001010001`
    // battle backdrop per area: sky, skyline colour, ground, skyline kind (0 pines, 1 crags, 2 ruins, 3 crystals, 4 city)
    const B_SKY = hex`0b090703030b0d070d070707030d0b0b`
    const B_LINE = hex`0f0f090f0d0a0d0a0d0d070f0f0d0b0a`
    const B_GND = hex`0d09070d0d0b0d0b0d0c070e090d0e0b`
    const B_KIND = hex`04000201020202030201020100020402`
    // light dims: each colour's darker neighbour
    const DIM = hex`000c030f03040d0d090f0b0f0d0f0d0f`

    const F_START = 1
    const F_LICH = 2
    const F_MORWEN = 4
    const F_GRISK = 8
    const F_CHARM = 16
    const F_SIGIL = 32
    const F_VESPER = 64
    const F_SPARED = 128
    const F_KING = 256
    const F_ENDBIND = 512
    const F_COLOSSUS = 1024
    const F_TOOKLAMP = 2048
    const F_BOGM = 4096
    const F_TYRANT = 8192
    const F_GKING = 16384
    const F_DLORD = 32768
    const F_AKNIGHT = 1 << 16
    const F_WYRM = 1 << 17
    const F_SAINT = 1 << 18
    const F_TITAN = 1 << 19
    const F_MOON = 1 << 20
    const F_CALDER1 = 1 << 21
    const F_CALDER2 = 1 << 22
    const F_CALDER3 = 1 << 23
    const F_VESPER2 = 1 << 24
    const F_DRAIN = 1 << 25
    const F_SUN = 1 << 26
    const F_WARD = 1 << 27
    const F_MIMIC1 = 1 << 28
    const F_MIMIC2 = 1 << 29
    const F_DRAKE = 1 << 30
    const SAVE_VER = 101
    // each boss: its script, its flag
    const BOSS_SC = [6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 23, 26, 29, 30]
    const BOSS_F = [F_BOGM, F_TYRANT, F_GKING, F_DLORD, F_LICH, F_COLOSSUS, F_AKNIGHT, F_WYRM, F_SAINT, F_TITAN, F_MOON,
        F_CALDER3, F_VESPER2, F_MIMIC1, F_MIMIC2, F_DRAKE]
    // the objectives: whose script to reach, and what the banner says
    const GOAL_SC = [0, 4, 11, 12, 15, 14, 5]
    const GOAL_TXT = ["TALK TO ELDER ODO", "SEEK THE RUINED CHAPEL", "THE PALE LICH: CRYPT", "THE COLOSSUS: DEEPS",
        "THE SAINT: CATHEDRAL", "THE WYRM: FROSTFELL", "THE THRONE OF ASH", "THE VALE IS QUIET"]

    // ================= state =================
    let map = 0
    let MW = 24
    let MH = 17
    let px = 5
    let py = 5
    let face = 0                    // 0 down, 1 up, 2 left, 3 right
    let mvT = 1
    let fx = 5
    let fy = 5
    let steps = 0
    let flags = 0
    let embers = 0
    let bag: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0]
    let keys = 0
    let wHp = 0
    let wMp = 0
    let st: number[] = [3, 2, 3, 2, 2]     // vigor, will, might, skill, arcana
    let wpn = 0
    let wOwn = 1
    let wUp = Buffer.create(12)
    let cOwn = 0
    let eq1 = 255
    let eq2 = 255
    let spl = 1                     // spells known (bit per spell)
    let skl = 0                     // skills learned at shrines (bit per skill)
    let lit = 1                     // shrines lit (bit per area)
    let chA = 0                     // chests opened (bit per chest)
    let chB = 0
    let dex = Buffer.create(12)     // bit per species ever bound
    let homeMap = 0
    let mode = 0                    // 0 walk, 1 battle, 2 party, 3 choice, 4 menu
    let banner = 0
    let pSp: number[] = []
    let pLv: number[] = []
    let pHp: number[] = []
    let pXp: number[] = []
    let bSp: number[] = []          // the hearth: beasts kept at Odo's
    let bLv: number[] = []
    let bXp: number[] = []
    let heroL4: Image = null
    let heroL5: Image = null
    let vig: Image = null
    let last = 0
    let animT = 0
    let partySel = 0
    let T: Image[] = []
    let PEOPLE: Image[] = []
    let PORTS: Image[] = []
    let HALF = Buffer.create(80)
    let route = -1                  // index of the warp to head for (-1: the goal is here, -2: none)
    let routeG = -1
    let routeM = -1
    let popT = 0                    // a find: icon and text over the world
    let popIcon = 0
    let popText = ""
    let bindSp = -1                 // a beaten beast that lingers, waiting for an answer
    let bindLv = 0

    let chQ = ""
    let chO: string[] = []
    let chSel = 0
    let chId = 0

    let cur: Buffer = null
    let BASE: Image[] = []
    let SPRC: Image[] = []
    const SCL = [1, 1.25, 2, 1.5, 2.5]
    function boss(sp: number): boolean { return SRC[sp * 7 + 6] == 1 }
    function scl(sp: number): number { return SCL[SRC[sp * 7 + 5]] }
    // a species' picture: its base sprite with up to two colour swaps (kept until the next area)
    function spr(sp: number): Image {
        if (!SPRC[sp]) {
            const o = sp * 7
            let m = BASE[SRC[o]]
            if (SRC[o + 1]) { m = m.clone(); m.replace(SRC[o + 1], SRC[o + 2]); if (SRC[o + 3]) m.replace(SRC[o + 3], SRC[o + 4]) }
            SPRC[sp] = m
        }
        return SPRC[sp]
    }
    function drawBeast(t: Image, im: Image, cx: number, by: number, s: number) {
        const w = Math.round(im.width * s)
        const h = Math.round(im.height * s)
        t.blit(cx - (w >> 1), by - h, w, h, im, 0, 0, im.width, im.height, true, false)
    }
    function tile(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 26
        return cur[y * MW + x]
    }
    function has(f: number): boolean { return (flags & f) != 0 }
    function maxHp(sp: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1] * (lv + 8), 16) + lv }
    function stat(sp: number, k: number, lv: number): number { return Math.idiv(SP[sp * 8 + 1 + k] * (lv + 8), 16) }
    function need(lv: number): number { return lv * 10 }
    function say(lines: string[], done: () => void) { OS.story(lines, NAMES, PORTS, COL, done, null) }
    function wear(c: number): boolean { return eq1 == c || eq2 == c }
    function wLevel(): number { return st[0] + st[1] + st[2] + st[3] + st[4] - 7 }
    function wMax(): number { return Math.idiv((20 + st[0] * 10) * (wear(1) ? 5 : 4), 4) }
    function mMax(): number { return 6 + st[1] * 4 }
    function fMax(): number { return 3 + (st[3] >= 6 ? 1 : 0) + (st[3] >= 12 ? 1 : 0) }
    function nMoves(lv: number): number { return lv >= 7 ? 3 : 2 }
    function lvCost(): number { const l = wLevel(); return l * l + 20 }
    function nEmbers(): number { return (has(F_LICH) ? 1 : 0) + (has(F_COLOSSUS) ? 1 : 0) + (has(F_SAINT) ? 1 : 0) + (has(F_WYRM) ? 1 : 0) }
    function price(p: number): number { return wear(8) ? Math.idiv(p * 3, 4) : p }
    function wpnPow(): number { return WP[wpn * 2] * (1 + 0.15 * wUp[wpn]) * (1 + st[2] * 0.08) }
    function wpnName(w: number): string { return WP_NAME[w] + (wUp[w] ? " +" + wUp[w] : "") }

    function bound(sp: number): boolean { return (dex[sp >> 3] >> (sp & 7) & 1) != 0 }
    function markDex(sp: number) { if (!boss(sp)) dex[sp >> 3] |= 1 << (sp & 7) }
    function addBeast(sp: number, lv: number, hp: number) {
        if (pSp.length >= 6) { bSp.push(sp); bLv.push(lv); bXp.push(0); markDex(sp); return }
        pSp.push(sp); pLv.push(lv); pHp.push(hp); pXp.push(0)
        markDex(sp)
    }
    function healAll() { for (let i = 0; i < pSp.length; i++) pHp[i] = maxHp(pSp[i], pLv[i]); wHp = wMax(); wMp = mMax() }
    function countDex(): number { let n = 0; for (let i = 0; i < N_SP; i++) if (bound(i)) n++; return n }
    function evolve(i: number): string {
        const sp = pSp[i]
        const into = EVO[sp * 2]
        if (into == 255 || pLv[i] < EVO[sp * 2 + 1]) return ""
        const old = maxHp(sp, pLv[i])
        pSp[i] = into
        pHp[i] = Math.max(1, pHp[i] + maxHp(into, pLv[i]) - old)
        markDex(into)
        return SP_NAME[sp] + " BECOMES " + SP_NAME[into] + "!"
    }
    function evolveAll(): string[] {
        const out: string[] = []
        for (let i = 0; i < pSp.length; i++) { const e = evolve(i); if (e) out.push("0:" + e) }
        return out
    }
    function pop(icon: number, text: string) { popIcon = icon; popText = text; popT = 2.4; music.baDing.play() }

    // the current objective: an index into GOAL_SC / GOAL_TXT
    function goal(): number {
        if (!has(F_START)) return 0
        if (!has(F_VESPER)) return 1
        if (!has(F_LICH)) return 2
        if (!has(F_COLOSSUS)) return 3
        if (!has(F_SAINT)) return 4
        if (!has(F_WYRM)) return 5
        return has(F_KING) ? 7 : 6
    }
    function npcOf(sc: number): number { for (let i = 0; i < N_NPC; i++) if (NPC[i * 5 + 4] == sc) return i; return 0 }
    // which warp leads toward the objective: breadth-first over the areas (it runs once per area and objective)
    function findRoute() {
        const g = goal()
        routeG = g; routeM = map; route = -2
        if (g > 6) return
        const ga = NPC[npcOf(GOAL_SC[g]) * 5]
        if (ga == map) { route = -1; return }
        const nw = WARP.length / 6
        const first: number[] = []
        for (let i = 0; i < 16; i++) first.push(-3)
        first[map] = -1
        const q = [map]
        while (q.length) {
            const c = q.shift()
            for (let i = 0; i < nw; i++) {
                const to = WARP[i * 6 + 3]
                if (WARP[i * 6] == c && first[to] == -3) { first[to] = first[c] < 0 ? i : first[c]; q.push(to) }
            }
        }
        route = first[ga] >= 0 ? first[ga] : -2
    }

    // ================= choices =================
    function choose(q: string, opts: string[], id: number) {
        chQ = q; chO = opts; chSel = 0; chId = id; mode = 3
    }
    function chosen(id: number, k: number) {
        mode = 0
        if (id == 0) {                                   // first beast
            addBeast(STARTERS[k], 5, maxHp(STARTERS[k], 5))
            flags |= F_START
            bag = [3, 2, 1, 1, 1, 0, 1, 0, 0]
            embers = 40
            healAll()
            say(["1:" + SP_NAME[STARTERS[k]] + ". GOOD. IT WILL NOT LIVE LONG ALONE, AND NEITHER WILL YOU.",
                "1:BEAT A HOLLOWED BEAST AND ITS SOUL MAY LINGER. THEN BIND IT.",
                "1:BLUE SHRINES MEND AND REMEMBER YOU. SPEND EMBERS THERE TO GROW AND LEARN SKILLS.",
                "1:THE CHAPEL LIES EAST. FOLLOW THE WIND."], null)
        } else if (id == 1) {                            // Morwen
            flags |= F_MORWEN
            spl |= 2
            if (k == 0) { flags |= F_CHARM; say(["3:YOUR LANTERN BURNS BRIGHTER. LINGERING SOULS WILL COME TO IT.", "0:SHE TAUGHT ME MEND, TOO."], null) }
            else { pLv[0] += 2; healAll(); say(["3:" + SP_NAME[pSp[0]] + " DRANK THE MOONWATER. IT IS STRONGER NOW.", "0:SHE TAUGHT ME MEND, TOO."].concat(evolveAll()), null) }
        } else if (id == 2) {                            // Grisk's gift
            flags |= F_GRISK
            if (k == 0) { flags |= F_SIGIL; say(["4:THE EMBER SIGIL. YOUR BEASTS BITE HARDER. BRING STONES, I'LL MEND THAT BLADE."], null) }
            else { bag[0] += 4; bag[1] += 3; bag[7] += 1; say(["4:TONICS, ETHERS, A STONE. BRING EMBERSTONES AND I'LL TEMPER YOUR STEEL."], null) }
        } else if (id == 3) {                            // Vesper's fate
            if (k == 0) {
                flags |= F_SPARED; bag[5] += 3
                say(["2:YOU LET ME GO? TAKE THESE SOUL GEMS. WHEN YOU FACE HIM, I'LL COME.", LORDS], null)
            } else {
                flags |= F_TOOKLAMP; for (let i = 0; i < pLv.length; i++) pLv[i]++
                healAll()
                say(["0:THEIR STRENGTH IS MINE NOW. GO HOME, VESPER.", "2:...THERE IS NO HOME. NOT WITHOUT LIGHT.", LORDS].concat(evolveAll()), null)
            }
        } else if (id == 4) {                            // the end
            flags |= F_KING
            if (k == 0) ending("THE LAST WARDEN", ["0:I'LL TEND IT. AS MY MOTHER DID. AS HE DID, BEFORE IT ATE HIM.",
                "1:THE FLAME CATCHES. AND YOU WILL NOT AGE, CHILD. NOT WHILE IT BURNS."])
            else if (k == 1) ending("AN AGE OF DUSK", ["0:LET IT GO OUT. NO ONE ELSE FEEDS IT. NOT ME. NOT ANYONE.",
                "5:...THEN THE BEASTS ARE FREE. AND SO ARE YOU. IT IS SO QUIET."])
            else {
                flags |= F_ENDBIND
                addBeast(12, 25, maxHp(12, 25))
                ending("THE HALLOWED KING", ["0:YOU FED IT YOUR BEASTS. NOW YOU'LL WALK BESIDE MINE.",
                    "5:A KING ON A LEASH... I REMEMBER THIS. I WAS A WARDEN ONCE.",
                    has(F_SPARED) ? "2:THEN WE'LL ALL KEEP THE DARK TOGETHER, WREN. SMALL, AND KIND." : "0:THE DARK ANSWERS TO MY LANTERN NOW."])
            }
        } else if (id == 5) {                            // a lingering soul
            if (k == 0) {
                addBeast(bindSp, bindLv, maxHp(bindSp, bindLv))
                pop(5, SP_NAME[bindSp] + " IS BOUND" + (pSp.length >= 6 && bSp.length && bSp[bSp.length - 1] == bindSp ? ": TO THE HEARTH" : ""))
            }
            bindSp = -1
        } else if (id == 7) {                            // the warning
            if (k == 0) battle(fSp, fLv, fCtx)
        } else if (id == 6) {                            // Odo
            if (k == 0) odoTalk()
            else if (k == 1) hearth()
        }
        if (id == 7 && k == 1) say(["0:NOT YET. I'LL COME BACK STRONGER."], null)
    }

    const LORDS = "2:FOUR LORDS HOLD HIS EMBERS: LICH, COLOSSUS, SAINT, WYRM. ONLY THEY OPEN THE HOLLOW."

    function ending(title: string, lines: string[]) {
        say(lines.concat(["0:..."]), function () {
            OS.submitScore(12, countDex() * 100 + wLevel())
            music.powerUp.play()
            OS.toast("THE END: " + title)
            healAll()
            enterMap(0, 15, 7)
        })
    }

    // ================= people =================
    function npcVisible(i: number): boolean {
        const s = NPC[i * 5 + 4]
        for (let k = 0; k < BOSS_SC.length; k++) if (BOSS_SC[k] == s) {
            if (s == 20) return has(F_CALDER2) && !has(F_CALDER3)
            if (s == 23) return has(F_TOOKLAMP) && !has(F_VESPER2)
            return !has(BOSS_F[k])
        }
        if (s == 4) return !has(F_VESPER)
        if (s == 5) return !has(F_KING)
        if (s == 18) return !has(F_CALDER1)
        if (s == 19) return !has(F_CALDER2)
        if (s == 24) return has(F_SPARED) && !has(F_KING)
        return true
    }
    // a beast standing in the world (drawn at most 46 px) blocks every tile its picture
    // covers, so Wren never walks into it (NFP is worked out by tools/build_hb.py)
    function npcAt(x: number, y: number): number {
        for (let i = 0; i < N_NPC; i++)
            if (NPC[i * 5] == map && x >= NFP[i * 4] && x <= NFP[i * 4 + 1] && y >= NFP[i * 4 + 2] && y <= NPC[i * 5 + 2] && npcVisible(i)) return i
        return -1
    }
    function odoTalk() {
        const g = goal()
        const l: string[] = []
        if (nEmbers() >= 2 && !has(F_WARD)) {
            flags |= F_WARD; spl |= 64
            l.push("1:TWO LORDS FALLEN. TAKE WARD, YOUR MOTHER'S SPELL.")
        }
        l.push(g == 1 ? "1:THE CHAPEL LIES EAST. ITS BELL RANG THRICE." :
            (g < 6 ? "1:" + nEmbers() + " OF FOUR EMBERS. THE WIND KNOWS THE NEXT LORD." :
                (g == 6 ? "1:THE HOLLOW IS OPEN. CHOOSE YOUR END YOURSELF." :
                    "1:THE HEARTH IS WARM AGAIN. SIT A WHILE.")))
        say(l, null)
    }
    let lastSc = -1                 // the script that started the current fight
    let fSp: number[] = []
    let fLv: number[] = []
    let fCtx = 0
    // a boss fight: first a warning if the party is far below it
    function fight(sps: number[], lvs: number[], c: number) {
        let top = 0, mine = 0
        for (const l of lvs) top = Math.max(top, l)
        for (const l of pLv) mine = Math.max(mine, l)
        if (top > mine + 3) {
            fSp = sps; fLv = lvs; fCtx = c
            choose("IT FEELS FAR STRONGER (LV " + top + ")", ["FIGHT ANYWAY", "NOT YET"], 7)
            return
        }
        battle(sps, lvs, c)
    }
    function script(s: number) {
        lastSc = s
        if (s == 0) {
            if (!has(F_START)) {
                say(["1:THREE YOUNG ONES SLEEP IN MY CELLAR. TAKE ONE."],
                    function () { choose("CHOOSE YOUR BEAST", [SP_NAME[STARTERS[0]], SP_NAME[STARTERS[1]], SP_NAME[STARTERS[2]]], 0) })
                return
            }
            choose("ELDER ODO", ["TALK", "THE HEARTH", "LEAVE"], 6)
        } else if (s == 1) {
            if (has(F_MORWEN)) { say(["3:SPELLS ARE CHEAP. THE MOUTHS THAT SPEAK THEM COST."], function () { shop(4, "MORWEN'S SPELLS", 3) }); return }
            say(["3:A WARDEN'S CHILD. I CAN BLESS YOUR LANTERN, OR YOUR BEAST."],
                function () { choose("MORWEN'S BLESSING", ["BLESS MY LANTERN", "BLESS MY BEAST"], 1) })
        } else if (s == 2) {
            if (!has(F_GRISK)) {
                say(["4:ANOTHER FOOL WITH A LANTERN. PICK A GIFT."],
                    function () { choose("GRISK'S GIFT", ["THE EMBER SIGIL", "SUPPLIES"], 2) })
                return
            }
            smith()
        } else if (s == 3) shop(1, "PEDDLER'S CART", -1)
        else if (s == 8) { say(["9:I SELL WHAT THE DARK HASN'T EATEN."], function () { shop(0, "TALLOW'S STALL", 9) }) }
        else if (s == 21) say(["7:CAW. A WARDEN. EVERYONE ABOUT TO DIE WANTS TRINKETS."], function () { shop(3, "THE CROW'S HOARD", 7) })
        else if (s == 27) say([";:WELCOME TO THE MARKET THAT ISN'T THERE. FAIRNESS IS EXPENSIVE."], function () { shop(5, "THE COIN-EATER", 11) })
        else if (s == 28) say(["0:A BEGGAR WITH NO FACE MUMBLES:", "0:THE MARKET OPENS WHERE THE LIGHT ENDS. IT WILL BE GONE WHEN THE FLAME IS."], null)
        else if (s == 4) {
            say(["2:I'M VESPER. I BIND BEASTS TOO, THE KING'S WAY. HIS DARK MAKES THEM STRONG.",
                "0:IT'S EATING THEM ALIVE.",
                "2:THEN SHOW ME YOUR WAY IS BETTER."],
                function () { fight([4, 10], [7, 8], 1) })
        } else if (s == 5) {
            const l = ["5:I TENDED THAT FLAME A THOUSAND YEARS. I FED IT BEASTS, MEN, MYSELF.",
                "5:AND STILL IT GUTTERS. TELL ME AGAIN HOW YOUR LIGHT IS DIFFERENT."]
            if (has(F_SPARED)) l.push("2:NOT ALONE, WREN! I'LL HOLD HIS SHADOWS BACK. GO!")
            if (has(F_DLORD)) l.push("0:HIS JAILER IS DEAD. HIS DARK IS THINNER.")
            say(l, function () { fight([12, 78], [24 - (has(F_SPARED) ? 2 : 0) - (has(F_DLORD) ? 1 : 0), 25], 2) })
        } else if (s == 6) say(["0:THE BOG HEAVES. A HILL OF SLIME RISES: THE BOG MOTHER."], function () { fight([16], [9], 3) })
        else if (s == 7) say(["0:BONES RATTLE INTO A CROWNED SHAPE: THE BONE TYRANT."], function () { fight([17], [11], 3) })
        else if (s == 9) say(["0:THE GOBLINS CROWNED A KING IN THE DARK. HE BARS THE OLD TRAIL."], function () { fight([29], [8], 3) })
        else if (s == 10) say(["0:A LORD OF CHAINS GUARDS THE VAULT. THE KING'S JAILER, WITH NOTHING LEFT TO JAIL."], function () { fight([30], [23], 3) })
        else if (s == 11) say(["0:THE PALE LICH. ITS BOOK WHISPERS MY MOTHER'S NAME.",
            "5:SHE SEALED ME ONCE. MY SERVANT KEPT HER BONES. NOW IT KEEPS YOURS."], function () { fight([52], [14], 3) })
        else if (s == 12) say(["0:THE CRYSTALS RISE INTO A COLOSSUS. STOLEN LIGHT BURNS IN ITS CHEST."], function () { fight([53], [15], 3) })
        else if (s == 13) say(["0:THE ASHEN KNIGHT GUARDS THE BRIDGE.", "0:HE DOES NOT SPEAK. HE ONLY LIFTS HIS SWORD."], function () { fight([73], [16], 3) })
        else if (s == 14) say(["0:THE RIME WYRM UNCOILS FROM THE ICE.",
            "0:IT TOOK THE EMBER ORDER, ONE KNIGHT AT A TIME."], function () { fight([74], [19], 3) })
        else if (s == 15) say([":: ...RAIN, TO PUT OUT THE DARK. WHY WON'T IT STOP? PRAY WITH ME.",
            "0:YOU'RE DROWNING EVERYONE."], function () { fight([75], [18], 3) })
        else if (s == 16) say(["0:SOMETHING HORNED SITS IN THE FORGE, FEEDING ON THE FIRE OF THE FIRST LANTERN.", "0:THE PIT LORD. IT SMILES LIKE IT HAS BEEN WAITING."], function () { fight([76], [23], 3) })
        else if (s == 17) say(["0:A WITCH OF MOONLIGHT WAITS AMONG THE CAPS. SHE KNEW MY MOTHER.", "0:SHE DOESN'T ASK MY NAME. SHE ALREADY HAS IT."], function () { fight([77], [20], 3) })
        else if (s == 30) say(["0:A DRAKE OF BONE UNFOLDS. IT WAS LOCKED IN FOR A REASON."], function () { fight([79], [22], 3) })
        else if (s == 26) say(["0:THAT CHEST HAS TEETH."], function () { battle([69], [9], 0) })
        else if (s == 29) say(["0:THAT CRATE JUST BLINKED."], function () { battle([69], [16], 0) })
        else if (s == 18) {
            flags |= F_CALDER1; bag[7] += 2
            say(["6:WELL MET. SIR CALDER, OF THE EMBER ORDER. WHAT IS LEFT OF IT.",
                "6:THE RIME WYRM TOOK MY BROTHERS. TAKE THESE STONES.",
                "6:IF I FORGET YOUR NAME... DO WHAT MUST BE DONE."], null)
        } else if (s == 19) {
            if (!has(F_WYRM)) { say(["6:THE WYRM SLEEPS BEYOND. MY LEGS WON'T TAKE ME FURTHER.", "6:GO, WARDEN. I'LL... FOLLOW."], null); return }
            flags |= F_CALDER2 | F_CALDER1
            say(["6:IT'S DEAD? YOU DID WHAT TEN KNIGHTS COULD NOT.", "6:I'LL GO HOME NOW. IT'S WARM THERE, THEY SAY."], null)
        } else if (s == 20) say(["0:SIR CALDER. HIS EYES ARE VIOLET NOW.", "6:...WHO ARE YOU? GET AWAY FROM MY... MY..."], function () { fight([72], [22], 3) })
        else if (s == 22) {
            const l: string[] = []
            if (has(F_SAINT) && !has(F_DRAIN)) { flags |= F_DRAIN; spl |= 32; l.push("8:SHE IS QUIET AT LAST. TAKE HER LAST PRAYER: DRAIN.") }
            if (nEmbers() == 4 && !has(F_SUN)) { flags |= F_SUN; spl |= 128; l.push("8:FOUR EMBERS. TAKE SUNBURST, THE FIRST WARDENS' LIGHT.") }
            if (l.length == 0) l.push(has(F_SAINT) ? "8:I MOURN FOR HER STILL. SOMEONE SHOULD." : "8:SHE WAS KIND ONCE. NOW SHE DROWNS THE FAITHFUL.")
            say(l, null)
        } else if (s == 23) say(["2:WREN... THE DARK KEPT ITS PROMISE. IT MADE ME STRONG. IT MADE ME... HUNGRY."], function () { fight([55, 68], [19, 20], 1) })
        else if (s == 24) {
            say(["2:I CAME, LIKE I SAID. HE'S PAST THE NORTH DOOR. EAT. YOU LOOK LIKE A GHOST."], function () { if (bag[8] < 1) bag[8] = 1 })
        }
    }

    // ================= menus: one list screen for shops, shrines, the hearth, gear =================
    let muTitle = ""
    let muHead = ""
    let muRows: string[] = []
    let muRight: string[] = []
    let muInfo: string[] = []
    let muIcon: number[] = []
    let muCol: number[] = []
    let muSel = 0
    let muTop = 0
    let muPick: (k: number) => void = null
    let muBack: () => void = null
    function menu(title: string, head: string, rows: string[], right: string[], info: string[], icons: number[], cols: number[],
        pick: (k: number) => void, back: () => void) {
        if (title != muTitle) { muSel = 0; muTop = 0 }
        muTitle = title; muHead = head; muRows = rows; muRight = right; muInfo = info; muIcon = icons; muCol = cols
        muPick = pick; muBack = back
        if (muSel >= rows.length) muSel = Math.max(0, rows.length - 1)
        mode = 4
    }
    function closeMenu() { mode = 0; muTitle = "" }

    function fieldMenu() {
        menu("WREN'S PACK", embers + "E", ["BEASTS", "WREN", "EQUIPMENT", "BAG", "BESTIARY"],
            ["" + pSp.length, "LV " + wLevel(), "", "", countDex() + "/" + N_TAME],
            ["YOUR PARTY. A SWAPS THE LEAD.", "WREN'S STRENGTH, LEVEL AND EMBERS.", "WEAPON AND TWO CHARMS.",
                "USE AN ITEM HERE.", "BEASTS YOU HAVE BOUND."], [5, 16, 9, 0, 21], [1, 1, 1, 1, 12],
            function (k: number) {
                if (k == 0) { mode = 2; partySel = 0 }
                else if (k == 1) wrenSheet()
                else if (k == 2) equipMenu()
                else if (k == 3) bagMenu()
            }, closeMenu)
    }
    function wrenSheet() {
        menu("WREN, WARDEN", "LV " + wLevel(), ["VIGOR", "WILL", "MIGHT", "SKILL", "ARCANA", "WEAPON", "LORD EMBERS", "EMBERS"],
            ["" + st[0], "" + st[1], "" + st[2], "" + st[3], "" + st[4], wpnName(wpn), nEmbers() + "/4", "" + embers],
            ["HP " + wHp + "/" + wMax(), "MP " + wMp + "/" + mMax(), "BLADE " + Math.round(wpnPow()), "FOCUS UP TO " + fMax(),
                "SPELLS GROW WITH ARCANA", WP_INFO[wpn], "THE HOLLOW NEEDS FOUR", "SPEND THEM AT A SHRINE"],
            [16, 11, 9, 12, 11, 9, 15, 19], [1, 1, 1, 1, 1, 5, 5, 5], function (k: number) { }, fieldMenu)
    }
    function equipMenu() {
        menu("EQUIPMENT", "", ["WEAPON", "CHARM", "CHARM"],
            [wpnName(wpn), eq1 == 255 ? "-" : CH_NAME[eq1], eq2 == 255 ? "-" : CH_NAME[eq2]],
            [WP_INFO[wpn], eq1 == 255 ? "NOTHING WORN" : CH_INFO[eq1], eq2 == 255 ? "NOTHING WORN" : CH_INFO[eq2]],
            [9, eq1 == 255 ? 10 : CH_ICON[eq1], eq2 == 255 ? 10 : CH_ICON[eq2]], [1, 1, 1],
            function (k: number) { if (k == 0) weaponList(); else charmList(k) }, fieldMenu)
    }
    function weaponList() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let w = 0; w < 12; w++) if (wOwn >> w & 1) {
            ids.push(w); rows.push(WP_NAME[w]); right.push((wUp[w] ? "+" + wUp[w] + " " : "") + "P" + WP[w * 2])
            info.push(WP_INFO[w]); ic.push(9); cols.push(w == wpn ? 5 : 1)
        }
        menu("WEAPONS", "", rows, right, info, ic, cols, function (k: number) { wpn = ids[k]; OS.blip(900, 30); equipMenu() }, equipMenu)
    }
    function charmList(slot: number) {
        const ids: number[] = [255], rows = ["NONE"], right = [""], info = ["TAKE IT OFF"], ic = [10], cols = [1]
        for (let c = 0; c < 10; c++) if (cOwn >> c & 1) {
            ids.push(c); rows.push(CH_NAME[c]); right.push(wear(c) ? "WORN" : ""); info.push(CH_INFO[c]); ic.push(CH_ICON[c]); cols.push(wear(c) ? 5 : 1)
        }
        menu("CHARMS", "", rows, right, info, ic, cols, function (k: number) {
            const c = ids[k]
            const hpWas = wMax()
            if (slot == 1) { if (c != 255 && eq2 == c) eq2 = eq1; eq1 = c } else { if (c != 255 && eq1 == c) eq1 = eq2; eq2 = c }
            wHp = Math.max(1, Math.min(wMax(), wHp + wMax() - hpWas))
            OS.blip(900, 30); equipMenu()
        }, equipMenu)
    }
    function bagMenu() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < 9; i++) if (bag[i] > 0) { ids.push(i); rows.push(IT_NAME[i]); right.push("X" + bag[i]); info.push(IT_INFO[i]); ic.push(i); cols.push(1) }
        for (let k = 0; k < 2; k++) if (keys >> k & 1) { ids.push(100 + k); rows.push(KEY_NAME[k]); right.push("KEY"); info.push("IT OPENS A GATE SOMEWHERE"); ic.push(KEY_ICON[k]); cols.push(5) }
        if (rows.length == 0) { rows.push("EMPTY"); right.push(""); info.push(""); ic.push(3); cols.push(13); ids.push(-1) }
        menu("BAG", embers + "E", rows, right, info, ic, cols, function (k: number) { useField(ids[k]) }, fieldMenu)
    }
    function useField(i: number) {
        if (i < 0 || i >= 100) return
        let ok = true
        if (i == 0) { wHp = Math.min(wMax(), wHp + 30); if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + 30) }
        else if (i == 1) wMp = Math.min(mMax(), wMp + 12)
        else if (i == 2) {
            let f = -1
            for (let k = 0; k < pSp.length; k++) if (pHp[k] <= 0) { f = k; break }
            if (f < 0) ok = false; else pHp[f] = maxHp(pSp[f], pLv[f]) >> 1
        } else if (i == 6) { bag[6]--; closeMenu(); toShrine(homeMap); say(["0:THE BONE CRUMBLES. I'M BACK AT THE SHRINE."], null); return }
        else if (i == 8) healAll()
        else ok = false
        if (!ok) { OS.blip(150, 60); return }
        bag[i]--; OS.blip(1100, 40); bagMenu()
    }

    function shop(n: number, name: string, who: number) {
        const b = SHOPS[n]
        const rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < b.length; i += 3) {
            const k = b[i], id = b[i + 1], p = price(b[i + 2] * 5)
            const owned = k == 1 ? (wOwn >> id & 1) : (k == 2 ? (cOwn >> id & 1) : (k == 3 ? (spl >> id & 1) : (k == 6 ? (keys >> id & 1) : 0)))
            rows.push(k == 0 ? IT_NAME[id] : (k == 1 ? WP_NAME[id] : (k == 2 ? CH_NAME[id] : (k == 3 ? "SPELL: " + SPL_NAME[id] : KEY_NAME[id]))))
            right.push(owned ? "OWNED" : p + "E")
            info.push((k == 0 ? IT_INFO[id] + " (X" + bag[id] + ")" : (k == 1 ? WP_INFO[id] : (k == 2 ? CH_INFO[id] : (k == 3 ? SPL_INFO[id] : "OPENS A LOCKED GATE")))))
            ic.push(k == 0 ? id : (k == 1 ? 9 : (k == 2 ? CH_ICON[id] : (k == 3 ? 11 : KEY_ICON[id]))))
            cols.push(owned ? 13 : (embers >= p ? 1 : 2))
        }
        menu(name, embers + "E", rows, right, info, ic, cols, function (j: number) {
            const k = b[j * 3], id = b[j * 3 + 1], p = price(b[j * 3 + 2] * 5)
            const owned = k == 1 ? (wOwn >> id & 1) : (k == 2 ? (cOwn >> id & 1) : (k == 3 ? (spl >> id & 1) : (k == 6 ? (keys >> id & 1) : 0)))
            if (owned || embers < p || (k == 0 && bag[id] >= 99)) { OS.blip(150, 60); return }
            embers -= p
            if (k == 0) bag[id]++
            else if (k == 1) wOwn |= 1 << id
            else if (k == 2) cOwn |= 1 << id
            else if (k == 3) spl |= 1 << id
            else keys |= 1 << id
            OS.blip(1300, 40)
            shop(n, name, who)
        }, closeMenu)
    }
    function smith() {
        const u = wUp[wpn]
        menu("GRISK'S FORGE", "STONES " + bag[7], ["TEMPER " + WP_NAME[wpn], "BUY", "LEAVE"],
            [u >= 5 ? "+5 MAX" : "+" + u + ">+" + (u + 1), "", ""],
            [u >= 5 ? "IT CAN'T TAKE MORE" : "NEEDS " + (u + 1) + " EMBERSTONE, " + (40 * (u + 1)) + "E", "BLADES AND STONES", ""],
            [9, 22, 3], [u < 5 && bag[7] > u && embers >= 40 * (u + 1) ? 1 : 13, 1, 1],
            function (k: number) {
                if (k == 0) {
                    if (u >= 5 || bag[7] <= u || embers < 40 * (u + 1)) { OS.blip(150, 60); return }
                    bag[7] -= u + 1; embers -= 40 * (u + 1); wUp[wpn] = u + 1
                    music.baDing.play(); pop(9, WP_NAME[wpn] + " IS NOW +" + (u + 1)); smith()
                } else if (k == 1) shop(2, "GRISK'S RACK", 4)
                else closeMenu()
            }, closeMenu)
    }
    function hearth() {
        const rows = ["LEAVE ONE HERE"], right = [""], info = ["A BEAST FROM THE PARTY RESTS BY THE FIRE"], ic = [21], cols = [pSp.length > 1 ? 1 : 13]
        for (let i = 0; i < bSp.length; i++) { rows.push(SP_NAME[bSp[i]]); right.push("L" + bLv[i]); info.push("TAKE " + SP_NAME[bSp[i]] + " ALONG"); ic.push(5); cols.push(1) }
        menu("THE HEARTH", bSp.length + " RESTING", rows, right, info, ic, cols, function (k: number) {
            if (k == 0) { if (pSp.length > 1) partyPick("LEAVE WHICH?", -1); else OS.blip(150, 60); return }
            if (pSp.length < 6) { takeOut(k - 1); hearth() }
            else partyPick("SWAP WITH WHICH?", k - 1)
        }, closeMenu)
    }
    function takeOut(b: number) {
        pSp.push(bSp[b]); pLv.push(bLv[b]); pXp.push(bXp[b]); pHp.push(maxHp(bSp[b], bLv[b]))
        bSp.removeAt(b); bLv.removeAt(b); bXp.removeAt(b)
    }
    function partyPick(title: string, b: number) {
        const rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let i = 0; i < pSp.length; i++) { rows.push(SP_NAME[pSp[i]]); right.push("L" + pLv[i]); info.push(EL_NAME[SP[pSp[i] * 8]]); ic.push(5); cols.push(1) }
        menu(title, "", rows, right, info, ic, cols, function (k: number) {
            bSp.push(pSp[k]); bLv.push(pLv[k]); bXp.push(pXp[k])
            pSp.removeAt(k); pLv.removeAt(k); pHp.removeAt(k); pXp.removeAt(k)
            if (b >= 0) takeOut(b)
            OS.blip(900, 30); muTitle = ""; hearth()
        }, hearth)
    }

    // ================= shrines =================
    function shrineMenu() {
        lit |= 1 << map
        menu(MNAME[map], embers + "E", ["REST", "GROW STRONGER", "LEARN SKILLS", "TRAVEL", "LEAVE"],
            ["", "LV " + wLevel(), "", "", ""],
            ["MEND EVERYONE. SAVE. WAKE HERE.", "SPEND EMBERS: " + lvCost() + " FOR ONE LEVEL", "SKILL UNLOCKS NEW ONES",
                "TO ANY SHRINE YOU HAVE LIT", ""],
            [8, 19, 12, 17, 3], [1, embers >= lvCost() ? 1 : 13, 1, 1, 1],
            function (k: number) {
                if (k == 0) {
                    healAll(); homeMap = map; closeMenu(); music.baDing.play()
                    say(["0:THE SHRINE MENDS US. I'LL WAKE HERE IF I FALL."], function () { OS.save(true) })
                } else if (k == 1) levelMenu()
                else if (k == 2) learnMenu()
                else if (k == 3) travelMenu()
                else closeMenu()
            }, closeMenu)
    }
    const ST_NAME = ["VIGOR", "WILL", "MIGHT", "SKILL", "ARCANA"]
    const ST_INFO = ["+10 HEALTH", "+4 MP", "HARDER BLADE STRIKES", "SKILLS, FOCUS AT 6 AND 12", "STRONGER SPELLS"]
    function levelMenu() {
        const c = lvCost()
        const right: string[] = []
        for (let i = 0; i < 5; i++) right.push("" + st[i])
        const cc = embers >= c ? 1 : 13
        menu("GROW STRONGER", "COST " + c, ST_NAME, right, ST_INFO, [16, 1, 9, 12, 11], [cc, cc, cc, cc, cc],
            function (k: number) {
                if (embers < c || st[k] >= 40) { OS.blip(150, 60); return }
                embers -= c
                const hm = wMax(), mm = mMax()
                st[k]++
                wHp += wMax() - hm; wMp += mMax() - mm
                music.powerUp.play()
                levelMenu()
            }, shrineMenu)
    }
    function learnMenu() {
        const right: string[] = [], info: string[] = [], cols: number[] = []
        for (let k = 0; k < 4; k++) {
            const known = skl >> k & 1, open = st[3] >= SK[k * 2 + 1]
            right.push(known ? "KNOWN" : (open ? "LEARN" : "SKILL " + SK[k * 2 + 1]))
            info.push(SK_INFO[k] + ". COSTS " + SK[k * 2] + " FOCUS")
            cols.push(known ? 13 : (open ? 1 : 2))
        }
        menu("LEARN SKILLS", "SKILL " + st[3], SK_NAME, right, info, [12, 12, 12, 12], cols, function (k: number) {
            if ((skl >> k & 1) || st[3] < SK[k * 2 + 1]) { OS.blip(150, 60); return }
            skl |= 1 << k; music.powerUp.play(); pop(12, "LEARNED " + SK_NAME[k]); learnMenu()
        }, shrineMenu)
    }
    function travelMenu() {
        const ids: number[] = [], rows: string[] = [], right: string[] = [], info: string[] = [], ic: number[] = [], cols: number[] = []
        for (let m = 0; m < 16; m++) if (lit >> m & 1) { ids.push(m); rows.push(MNAME[m]); right.push(m == map ? "HERE" : ""); info.push("A LIT SHRINE"); ic.push(17); cols.push(m == map ? 13 : 1) }
        menu("TRAVEL", "", rows, right, info, ic, cols, function (k: number) {
            if (ids[k] == map) return
            closeMenu(); toShrine(ids[k]); music.magicWand.play()
        }, shrineMenu)
    }
    // arrive by an area's shrine (on a free tile next to it)
    function toShrine(m: number) {
        const sx = SHR[m * 2], sy = SHR[m * 2 + 1]
        enterMap(m, sx, sy + 1)
        const tries = [0, 1, 1, 0, -1, 0, 0, -1]
        for (let i = 0; i < 8; i += 2) if (walkable(sx + tries[i], sy + tries[i + 1])) { px = fx = sx + tries[i]; py = fy = sy + tries[i + 1]; return }
    }

    // ================= overworld =================
    function enterMap(m: number, x: number, y: number) {
        MW = MSIZE[m * 2]; MH = MSIZE[m * 2 + 1]
        cur = Buffer.create(MW * MH)
        const r = MAPS[m]
        let o = 0
        for (let i = 0; i < r.length; i += 2) { cur.fill(r[i + 1], o, r[i]); o += r[i] }
        if (GKEY[m] != 255 && (keys >> GKEY[m] & 1)) openGates()
        map = m; px = x; py = y; fx = x; fy = y; mvT = 1; banner = 2.2; steps = 0
        SPRC = []
        OS.palette(APAL[m])
        routeM = -1
    }
    // a key opens every gate in the area: each becomes the floor beside it
    function openGates() {
        for (let i = 0; i < cur.length; i++) if (cur[i] == T_GATE) {
            const x = i % MW, y = Math.idiv(i, MW)
            cur[i] = 12
            for (let d = 0; d < 4; d++) { const t = tile(x + ox(d), y + oy(d)); if (!TSOLID[t]) { cur[i] = t; break } }
        }
    }
    function walkable(x: number, y: number): boolean {
        if (TSOLID[tile(x, y)]) return false
        return npcAt(x, y) < 0
    }
    function locked(to: number): string {
        const r = ALOCK[to]
        if (r == 1 && !has(F_VESPER)) return "0:BARRED. I SHOULD GO TO THE CHAPEL FIRST."
        if (r == 2 && nEmbers() < 4) return "0:THE GATE HAS FOUR EMPTY SOCKETS. " + nEmbers() + " EMBERS BURN IN MY LANTERN."
        return null
    }
    function arrive() {
        for (let i = 0; i < WARP.length; i += 6)
            if (WARP[i] == map && WARP[i + 1] == px && WARP[i + 2] == py) {
                const no = locked(WARP[i + 3])
                if (no) { px = fx = px - ox(face); py = fy = py - oy(face); say([no], null); return }
                enterMap(WARP[i + 3], WARP[i + 4], WARP[i + 5]); return
            }
        steps++
        if (TWILD[tile(px, py)] && steps > 3 && Math.random() < 0.12) {
            steps = 0
            const w = map * 7
            battle([WILDS[w + randint(0, 5)]], [WILDS[w + 6] + randint(0, 3)], 0)
        }
    }
    function ox(d: number): number { return d == 2 ? -1 : (d == 3 ? 1 : 0) }
    function oy(d: number): number { return d == 0 ? 1 : (d == 1 ? -1 : 0) }
    function chestAt(x: number, y: number): number {
        for (let i = 0; i < N_CHEST; i++) if (CHEST[i * 6] == map && CHEST[i * 6 + 1] == x && CHEST[i * 6 + 2] == y) return i
        return -1
    }
    function opened(c: number): boolean { return c < 30 ? (chA >> c & 1) != 0 : (chB >> (c - 30) & 1) != 0 }
    // what Wren can use from where she stands: the side she faces first, then any side.
    // returns side + 4 * kind (0 someone, 1 shrine, 2 chest, 3 a stone to read, 4 a locked gate), or -1
    let rN = 0
    function reach(): number {
        for (let k = -1; k < 4; k++) {
            const d = k < 0 ? face : k
            const x = px + ox(d), y = py + oy(d)
            const n = npcAt(x, y)
            if (n >= 0) { rN = n; return d }
            const t = tile(x, y)
            if (t == T_SHRINE) return d + 4
            if (t == T_CHEST) { const c = chestAt(x, y); if (c >= 0 && !opened(c)) { rN = c; return d + 8 } }
            if (t == T_STATUE) return d + 12
            if (t == T_GATE) return d + 16
        }
        return -1
    }
    function interact() {
        const r = reach()
        if (r < 0) return
        face = r & 3
        const kind = r >> 2
        if (kind == 0) script(NPC[rN * 5 + 4])
        else if (kind == 1) shrineMenu()
        else if (kind == 2) openChest(rN)
        else if (kind == 3) say(["0:" + LORE[map]], null)
        else say(["0:LOCKED. " + (GKEY[map] != 255 ? "IT WANTS THE " + KEY_NAME[GKEY[map]] + "." : "IT WON'T MOVE.")], null)
    }
    function openChest(c: number) {
        lastSc = -1
        if (c < 30) chA |= 1 << c; else chB |= 1 << (c - 30)
        const o = c * 6, k = CHEST[o + 3], id = CHEST[o + 4], n = CHEST[o + 5]
        if (k == 0) { bag[id] += n; pop(id, IT_NAME[id] + (n > 1 ? " X" + n : "")) }
        else if (k == 1) { wOwn |= 1 << id; pop(9, WP_NAME[id]) }
        else if (k == 2) { cOwn |= 1 << id; pop(CH_ICON[id], CH_NAME[id]) }
        else if (k == 3) { spl |= 1 << id; pop(11, "SPELL: " + SPL_NAME[id]) }
        else if (k == 4) { embers += n * 10; pop(25, n * 10 + " EMBERS") }
        else if (k == 6) { keys |= 1 << id; pop(KEY_ICON[id], KEY_NAME[id]) }
        else say(["0:THE CHEST OPENS... AND KEEPS OPENING. IT HAS TEETH!"], function () { battle([69], [WILDS[map * 7 + 6] + 3], 0) })
    }
    function updateWalk(dt: number) {
        if (mvT < 1) {
            mvT = Math.min(1, mvT + dt * 6)
            if (mvT >= 1) { fx = px; fy = py; arrive() }
            return
        }
        let dx = 0
        let dy = 0
        if (controller.left.isPressed()) { dx = -1; face = 2 }
        else if (controller.right.isPressed()) { dx = 1; face = 3 }
        else if (controller.up.isPressed()) { dy = -1; face = 1 }
        else if (controller.down.isPressed()) { dy = 1; face = 0 }
        // (never stuck: if a beast ever appears over Wren, she can still step away)
        if ((dx || dy) && (walkable(px + dx, py + dy) || (npcAt(px, py) >= 0 && !TSOLID[tile(px + dx, py + dy)]))) { fx = px; fy = py; px += dx; py += dy; mvT = 0 }
    }

    // ================= battle =================
    let eTeam: number[] = []
    let eLvs: number[] = []
    let eI = 0
    let eSp = 0
    let eLv = 0
    let eHp = 0
    let eMax = 0
    let eAtkM = 1
    let eDefM = 1
    let pAtkM = 1
    let pDefM = 1
    let ctx = 0                     // 0 wild, 1 Vesper, 2 the King, 3 a boss
    let result = 0                  // 1 won, 2 lost, 3 fled
    let phase = 0                   // 0 messages, 1 Wren's menu, 2 the beast's moves, 3 swap, 4 skill/magic/item list
    let forced = false
    let sel = 0
    let top = 0
    let cat = 0                     // list in phase 4: 1 skill, 2 magic, 3 item
    let codes: number[] = []        // what the list in phase 4 holds
    let wCode = 0                   // Wren's action: cat * 16 + entry (0 = fight)
    let eSh = 0                     // shadow layers: halve your hits
    let eCharge = false
    let eAct = 0                    // the foe's plan: 0-2 a move, 3 gather darkness, 4 burst
    let eOnW = false
    let eSt = 0                     // 0 none, 1 burning, 2 bound
    let eStT = 0
    let pSt = 0
    let pStT = 0
    let guard = false
    let ward = 0
    let rally = 0
    let focus = 0
    let rounds = 0
    let pDown = false
    let eGone = false
    let ePure = false
    let ashOn = false
    let eImg: Image = null
    let eGlow: Image = null
    let pImg: Image = null
    let bg: Image = null
    let qT: string[] = []
    let qN: number[] = []
    let typeN = 0
    let curMsg = ""
    let dE = 0
    let dP = 0
    let dW = 0
    let dEH = 0
    let dPH = 0
    let lunA = -1
    let lunT = 0
    let fxK = -1
    let fxT = 0
    let fxX = 0                     // where an effect lands: -1 foe, -2 beast, -3 Wren, -4 the party
    let EX = 122
    let BX = 76
    let shakeE = 0
    let shakeP = 0
    let shakeW = 0
    let pose = 0
    let poseT = 0
    let evoT = 0
    let shown = 0
    let animK = -1                  // a sprite animation: 0 slash, 1 spark, 2 embers, 3 dust
    let animF = 0
    let animX = 0
    let animY = 0

    function push(s: string, a: number, el: number) {
        // the message box holds three rows: a longer message continues as a second message
        const r = wrap(s, 25)
        if (r.length > 3) { push(r.slice(0, 3).join(" "), a, el); push(r.slice(3).join(" "), 0, 0); return }
        qT.push(s); qN.push(eHp); qN.push(pHp.length ? pHp[0] : 0); qN.push(wHp); qN.push(a); qN.push(el)
    }
    function say1(s: string) { push(s, 0, 0) }
    function eName(): string { return (ctx == 1 ? "FOE " : (ePure ? "" : "HOLLOWED ")) + SP_NAME[eSp] }
    function lead(): string { return SP_NAME[pSp[0]] }

    function setEnemy() {
        eSp = eTeam[eI]; eLv = eLvs[eI]
        eMax = boss(eSp) ? Math.idiv(maxHp(eSp, eLv) * 3, 2) : maxHp(eSp, eLv); eHp = eMax; dEH = eMax
        eAtkM = wear(8) ? 1.1 : 1; eDefM = 1; eGone = false; ePure = false; eCharge = false; eSt = 0
        eSh = boss(eSp) ? (ctx == 2 && has(F_SPARED) ? 1 : 2) : 1
        eImg = spr(eSp).clone()
        eImg.flipX()
        eImg.replace(5, 2)                                // hollowed: the eyes burn red
        eGlow = eImg.clone()
        for (let c = 1; c < 16; c++) eGlow.replace(c, 10)
    }
    function setLead() { shown = pSp[0]; pImg = spr(shown); pAtkM = 1; pDefM = 1; dPH = pHp[0]; rally = 0; pSt = 0; pDown = pHp[0] <= 0 }

    function battle(sps: number[], lvs: number[], c: number) {
        eTeam = sps; eLvs = lvs; eI = 0; ctx = c; result = 0; rounds = 0; guard = false; ward = 0; ashOn = false
        focus = wear(6) ? 1 : 0
        for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) { swapTo(i); break }
        setEnemy(); setLead(); planFoe()
        buildBg()
        say1(c == 1 ? "VESPER SENDS " + SP_NAME[eSp] + "!" : eName() + " APPEARS!")
        mode = 1; phase = 0; nextMsg()
        music.zapped.play()
    }
    function swapTo(i: number) {
        if (i == 0) return
        const a = [pSp, pLv, pHp, pXp]
        for (const arr of a) { const v = arr[i]; arr[i] = arr[0]; arr[0] = v }
    }
    function eff(mel: number, target: number): number {
        const tel = SP[target * 8]
        if (mel == 3 && tel == 3) return 1.5
        if (mel > 2 || tel > 2) return 1
        if ((mel + 2) % 3 == tel) return 1.5            // ember>wild, wild>mire, mire>ember
        if ((tel + 2) % 3 == mel) return 0.67
        return 1
    }
    // damage from Wren: halved by the foe's shadow unless it pierces
    function hitFoe(base: number, pierce: boolean): number {
        const d = Math.max(1, Math.floor(base / (eSh > 0 && !pierce ? 2 : 1) * (0.85 + Math.random() * 0.3) / eDefM))
        eHp = Math.max(0, eHp - d)
        return d
    }
    function spellPow(b: number, k: number): number { return (b + st[4] * k) * (wear(7) ? 1.25 : 1) }
    // a beast's move. mine: our lead attacks the foe; otherwise the foe attacks our lead, or Wren (onW)
    function attack(mine: boolean, mv: number, onW: boolean) {
        const asp = mine ? pSp[0] : eSp
        const alv = mine ? pLv[0] : eLv
        const o = mv * 4
        const el = MV[o]
        const pw = MV[o + 1]
        const fk = MV[o + 2]
        let m = (mine ? lead() : eName()) + " USES " + MV_NAME[mv] + (onW ? " ON WREN!" : "!")
        let anim = mine ? 1 : (onW ? 10 : 2)
        if (Math.random() * 100 >= MV[o + 3]) { push(m + " IT MISSES!", anim, el); return }
        if (pw) {
            const e = onW ? 1 : eff(el, mine ? eSp : pSp[0])
            const def = onW ? 4 + wLevel() : stat(mine ? eSp : pSp[0], 2, mine ? eLv : pLv[0]) * (mine ? eDefM : pDefM)
            const crit = Math.random() < 0.06
            const boost = mine ? pAtkM * (has(F_SIGIL) ? 1.2 : 1) * (wear(5) ? 1.2 : 1) * (rally > 0 ? 1.5 : 1) / (eSh > 0 ? 2 : 1)
                : 0.85 * eAtkM * (guard ? 0.5 : 1) * (ward > 0 ? 0.6 : 1) * (onW && wear(4) ? 0.75 : 1)
            const d = Math.max(1, Math.floor(pw * stat(asp, 1, alv) * boost / def * (alv + 10) / 120 * e * (crit ? 1.5 : 1) * (0.85 + Math.random() * 0.15)))
            if (mine) eHp = Math.max(0, eHp - d)
            else if (onW) wHp = Math.max(0, wHp - d)
            else pHp[0] = Math.max(0, pHp[0] - d)
            if (crit) m += " A CRITICAL HIT!"
            if (e != 1) m += e > 1 ? " DEVASTATING!" : " IT BARELY HURTS."
            else if (mine && eSh > 0) m += " SHADOW DULLS IT."
            if (fk == 1) {
                const h = Math.max(1, d >> 1)
                if (mine) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + h); else eHp = Math.min(eMax, eHp + h)
                m += " IT DRINKS " + h + " LIFE."
            }
        }
        if (fk == 2) { if (mine) eAtkM = Math.max(0.5, eAtkM * 0.75); else pAtkM = Math.max(0.5, pAtkM * 0.75); m += " ITS FOE WEAKENS." }
        else if (fk == 3) { if (mine) pDefM = Math.min(2, pDefM * 1.3); else eDefM = Math.min(2, eDefM * 1.3); m += " ITS HIDE HARDENS." }
        else if (fk == 8) { if (mine) eDefM = Math.max(0.6, eDefM * 0.8); else pDefM = Math.max(0.6, pDefM * 0.8); m += " ITS FOE'S GUARD CRACKS." }
        else if (fk == 9) { if (mine) pAtkM = Math.min(2, pAtkM * 1.3); else eAtkM = Math.min(2, eAtkM * 1.3); m += " ITS FURY RISES." }
        else if (fk == 6) {
            if (mine) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + (maxHp(pSp[0], pLv[0]) * 3 >> 3))
            else eHp = Math.min(eMax, eHp + (eMax >> 2))
            m += " ITS WOUNDS CLOSE."
            anim = 14
        } else if ((fk == 4 || fk == 5) && Math.random() < 0.3 && !onW) {
            if (mine && eSt == 0) { eSt = fk - 3; eStT = 3; m += fk == 4 ? " IT CATCHES FIRE!" : " IT IS BOUND!" }
            else if (!mine && pSt == 0) { pSt = fk - 3; pStT = 3; m += fk == 4 ? " " + lead() + " CATCHES FIRE!" : " " + lead() + " IS BOUND!" }
        }
        push(m, anim, el)
    }
    function planFoe() {
        eAct = eCharge ? 4 : (eSh > 0 && Math.random() < (boss(eSp) ? 0.2 : 0.14) ? 3 : randint(0, nMoves(eLv) - 1))
        eOnW = Math.random() < 0.45
    }
    function enemyTurn() {
        rounds++
        if (eSt == 2 && Math.random() < 0.4) { push(SP_NAME[eSp] + " IS BOUND TIGHT.", 0, 0) }
        else if (eAct == 4 && eCharge) {
            eCharge = false
            const d = Math.max(2, Math.floor((8 + eLv * 2) * eAtkM * (boss(eSp) ? 1.2 : 1) * (guard ? 0.3 : 1) * (ward > 0 ? 0.6 : 1)))
            wHp = Math.max(0, wHp - d)
            if (pHp[0] > 0) pHp[0] = Math.max(0, pHp[0] - d)
            push("THE DARK BURSTS OUT OF " + SP_NAME[eSp] + "! " + (guard ? "THE GUARD HOLDS." : "IT HITS EVERYONE FOR " + d + "!"), 15, 3)
        } else if (eAct == 3) {
            eCharge = true
            push(SP_NAME[eSp] + " GATHERS DARK... GUARD OR SEAL!", 8, 3)
        } else attack(false, SP[eSp * 8 + 5 + Math.min(eAct, nMoves(eLv) - 1)], pHp[0] <= 0 || eOnW)
        if (eSt == 1 && eHp > 0) { const b = Math.max(1, Math.idiv(eMax, 12)); eHp = Math.max(0, eHp - b); push(SP_NAME[eSp] + " BURNS FOR " + b + ".", 18, 0) }
        if (pSt == 1 && pHp[0] > 0) { const b = Math.max(1, Math.idiv(maxHp(pSp[0], pLv[0]), 12)); pHp[0] = Math.max(0, pHp[0] - b); push(lead() + " BURNS FOR " + b + ".", 19, 0) }
        if (eSt && --eStT <= 0) eSt = 0
        if (pSt && --pStT <= 0) pSt = 0
        if (boss(eSp) && eSh == 0 && rounds % 5 == 0) { eSh = 1; push("THE SHADOW RETURNS TO " + SP_NAME[eSp] + ".", 13, 3) }
        if (wear(2)) wMp = Math.min(mMax(), wMp + 2)
        guard = false
        if (ward > 0) ward--
        if (rally > 0) rally--
        planFoe()
    }
    function grow(i: number, xp: number) {
        pXp[i] += xp
        while (pXp[i] >= need(pLv[i])) {
            pXp[i] -= need(pLv[i])
            const old = maxHp(pSp[i], pLv[i])
            pLv[i]++
            if (pHp[i] > 0) pHp[i] += maxHp(pSp[i], pLv[i]) - old
            if (i == 0) {
                say1(lead() + " IS NOW LV " + pLv[0] + "!")
                if (pLv[0] == 7) say1(lead() + " LEARNS " + MV_NAME[SP[pSp[0] * 8 + 7]] + "!")
            }
        }
    }
    function checkFaint(): boolean {
        if (eHp <= 0) {
            const gain = eLv * (ctx ? 14 : 10)
            const g = Math.floor((ctx == 0 ? 6 + eLv * 3 : (boss(eSp) ? 150 + eLv * 10 : 60)) * (wear(3) ? 1.3 : 1))
            embers += g
            push(SP_NAME[eSp] + " FALLS. +" + gain + " XP +" + g + " EMBERS", 4, 0)
            for (let i = 0; i < pSp.length; i++) if (pHp[i] > 0) grow(i, i == 0 ? gain : Math.idiv(gain, 3))
            if (pHp[0] > 0 && EVO[pSp[0] * 2] != 255 && pLv[0] >= EVO[pSp[0] * 2 + 1]) {
                push(lead() + " IS EVOLVING!", 16, 0)
                push(evolve(0), 17, 0)
            }
            for (let i = 1; i < pSp.length; i++) { const e = evolve(i); if (e) say1(e) }
            if (eI + 1 < eTeam.length) {
                eI++
                push(ctx == 2 ? "THE KING'S SHADOW TEARS FREE. IT STANDS ON ITS OWN." : "VESPER SENDS " + SP_NAME[eTeam[eI]] + "!", 7, 0)
            } else {
                result = 1
                // a wild beast's soul may linger for the lantern
                if (ctx == 0 && !boss(eSp) && bSp.length < 24) {
                    const ch = 0.3 + (wear(0) ? 0.15 : 0) + (ashOn ? 0.4 : 0) + (has(F_CHARM) ? 0.1 : 0) - (eLv > pLv[0] + 5 ? 0.1 : 0)
                    if (Math.random() < ch) { bindSp = eSp; bindLv = eLv; say1("ITS SOUL LINGERS IN THE LANTERN LIGHT...") }
                }
            }
            return true
        }
        if (wHp <= 0) {
            say1("WREN FALLS. THE LANTERN GUTTERS OUT...")
            result = 2
            return true
        }
        if (pHp[0] <= 0 && !pDown) {
            pDown = true
            push(lead() + " FALLS...", 5, 0)
            for (let i = 1; i < pSp.length; i++) if (pHp[i] > 0) forced = true
            if (!forced) say1("WREN FIGHTS ON ALONE!")
            return true
        }
        return false
    }

    const W_MENU = ["FIGHT", "SKILL", "MAGIC", "ITEM", "SWAP", "RUN"]
    const B_ITEMS = [0, 1, 2, 3, 4, 5, 8]
    function fainted(): number { for (let i = 0; i < pSp.length; i++) if (pHp[i] <= 0) return i; return -1 }
    function buildList() {
        codes = []
        if (cat == 1) { for (let k = 0; k < 4; k++) if (skl >> k & 1) codes.push(16 + k) }
        else if (cat == 2) { for (let k = 0; k < 8; k++) if (spl >> k & 1) codes.push(32 + k) }
        else for (const k of B_ITEMS) codes.push(48 + k)
    }
    // why an action can't be done (null if it can)
    function canDo(code: number): string {
        const c = code >> 4, k = code & 15
        if (c == 1) {
            if (focus < SK[k * 2]) return "NOT ENOUGH FOCUS. FIGHT TO BUILD IT."
            if (k == 2 && pHp[0] <= 0) return "NO BEAST TO RALLY."
        } else if (c == 2) {
            if (wMp < SPL_MP[k]) return "NOT ENOUGH MP. DRINK AN ETHER."
            if (k == 2 && !eCharge) return "NOTHING TO SEAL YET."
        } else if (c == 3) {
            if (bag[k] <= 0) return "NONE LEFT."
            if (k == 2 && fainted() < 0) return "NO BEAST HAS FALLEN."
            if (k == 3 && ctx) return "THERE IS NO RUNNING FROM THIS."
            if (k == 5 && (ctx || ashOn)) return ctx ? "IT WILL NOT BE BOUND." : "THE GEM ALREADY GLOWS."
        }
        return null
    }
    function wrenAct(code: number) {
        const c = code >> 4, k = code & 15
        const lv = wLevel()
        if (c == 0) {
            focus = Math.min(fMax(), focus + 1)
            const ef = WP[wpn * 2 + 1]
            const crit = Math.random() < (ef == 6 ? 0.2 : 0.05)
            const d = hitFoe(wpnPow() * (crit ? 1.6 : 1), ef == 4)
            let m = "WREN STRIKES FOR " + d + "!" + (crit ? " A CRITICAL HIT!" : "") + (eSh > 0 && ef != 4 ? " SHADOW DULLS IT." : "")
            if (ef == 1 && eSt == 0 && Math.random() < 0.25) { eSt = 1; eStT = 3; m += " IT CATCHES FIRE!" }
            else if (ef == 2 && eSt == 0 && Math.random() < 0.2) { eSt = 2; eStT = 2; m += " IT IS BOUND!" }
            else if (ef == 3 && Math.random() < 0.3) { eAtkM = Math.max(0.5, eAtkM * 0.85); m += " IT WEAKENS." }
            else if (ef == 5) { const h = Math.max(1, d >> 2); wHp = Math.min(wMax(), wHp + h); m += " +" + h + " HP." }
            else if (ef == 7 && eSh > 0 && Math.random() < 0.3) { eSh--; m += " A SHADOW SHATTERS!" }
            push(m, 11, 4)
        } else if (c == 1) {
            focus -= SK[k * 2]
            if (k == 0) { guard = true; push("WREN STANDS GUARD.", 20, 4) }
            else if (k == 1) push("CLEAVE CUTS THE SHADOW FOR " + hitFoe(wpnPow() * 1.6 + st[3] * 2, true) + "!", 11, 4)
            else if (k == 2) { rally = 3; push("WREN RALLIES " + lead() + ". IT GROWS FIERCE!", 14, 4) }
            else { const d = hitFoe(wpnPow() * 2.4 + st[3] * 3, true); eSh = Math.max(0, eSh - 1); push("WHIRL! A STORM OF BLOWS FOR " + d + "!", 11, 4) }
        } else if (c == 2) {
            wMp -= SPL_MP[k]
            if (k == 0) {
                const d = hitFoe(spellPow(4, 2), true)
                eSh = Math.max(0, eSh - 1)
                push("LIGHT SEARS " + SP_NAME[eSp] + " FOR " + d + "!" + (eSh ? " THE SHADOW THINS." : " ITS SHADOW SHATTERS!"), 12, 5)
            } else if (k == 1) {
                const h = Math.floor(spellPow(10, 4))
                wHp = Math.min(wMax(), wHp + h)
                if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + h)
                push("MEND CLOSES THE WOUNDS. +" + h + " HP.", 14, 5)
            } else if (k == 2) {
                eCharge = false; eAtkM = Math.max(0.5, eAtkM * 0.8); eAct = 0
                push("SEAL SNUFFS THE DARK OUT.", 12, 5)
            } else if (k == 3) {
                const d = hitFoe(spellPow(8, 4) * eff(0, eSp), false)
                let m = "FLAME ENGULFS IT FOR " + d + "!"
                if (eSt == 0 && Math.random() < 0.4) { eSt = 1; eStT = 3; m += " IT BURNS!" }
                push(m, 1, 0)
            } else if (k == 4) {
                const d = hitFoe(spellPow(8, 4) * eff(1, eSp), false)
                eAtkM = Math.max(0.5, eAtkM * 0.8)
                push("FROST BITES FOR " + d + ". IT SLOWS.", 1, 1)
            } else if (k == 5) {
                const d = hitFoe(spellPow(6, 3), false)
                wHp = Math.min(wMax(), wHp + d)
                push("DRAIN TAKES " + d + " LIFE BACK FOR WREN.", 12, 3)
            } else if (k == 6) { ward = 3; push("WARD: A PALE DOME COVERS THE PARTY.", 20, 5) }
            else {
                const d = hitFoe(spellPow(16, 6), true)
                eSh = 0; eCharge = false
                push("SUNBURST! THE OLD LIGHT BURNS " + d + " AND EVERY SHADOW AWAY!", 12, 5)
            }
        } else {
            bag[k]--
            if (k == 0) {
                wHp = Math.min(wMax(), wHp + 30)
                if (pHp[0] > 0) pHp[0] = Math.min(maxHp(pSp[0], pLv[0]), pHp[0] + 30)
                push("A TONIC FOR WREN AND " + lead() + ". +30 HP.", 14, 0)
            } else if (k == 1) {
                wMp = Math.min(mMax(), wMp + 12)
                push("THE ETHER BURNS COLD. +12 MP.", 14, 5)
            } else if (k == 2) {
                const f = fainted()
                pHp[f] = maxHp(pSp[f], pLv[f]) >> 1
                if (f == 0) { pDown = false; forced = false }
                push(SP_NAME[pSp[f]] + " WAKES!", f == 0 ? 9 : 14, 0)
            } else if (k == 3) { push("SMOKE BILLOWS. YOU SLIP AWAY.", 0, 0); result = 3 }
            else if (k == 4) {
                const d = hitFoe(25 + lv, true)
                if (eSt == 0) { eSt = 1; eStT = 3 }
                push("THE FIREBOMB BURSTS FOR " + d + "! IT BURNS.", 18, 0)
            } else if (k == 5) { ashOn = true; push("THE SOUL GEM GLOWS. IF IT FALLS, ITS SOUL WILL STAY.", 12, 5) }
            else { healAll(); push("HEARTH BREAD. EVERYONE IS WHOLE AGAIN.", 14, 0) }
        }
    }
    function round(mv: number) {
        const quick = mv >= 0 && MV[mv * 4 + 2] == 7
        const foeFirst = !quick && mv >= 0 && stat(eSp, 4, eLv) > stat(pSp[0], 4, pLv[0]) + 2
        if (quick && pHp[0] > 0) { attack(true, mv, false); if (checkFaint()) return; mv = -1 }
        wrenAct(wCode)
        if (result || checkFaint()) return
        if (foeFirst) { enemyTurn(); if (checkFaint() || result) return }
        if (mv >= 0 && pHp[0] > 0) {
            if (pSt == 2 && Math.random() < 0.4) say1(lead() + " IS BOUND AND CAN'T MOVE!")
            else attack(true, mv, false)
            if (checkFaint()) return
        }
        if (!foeFirst) { enemyTurn(); checkFaint() }
    }
    function turn(act: number, arg: number) {
        if (act == 3) {
            const out = lead()
            swapTo(arg)
            setLead()
            dPH = 0
            push((forced ? "" : out + ", COME BACK! ") + "GO, " + lead() + "!", 9, 0)
            if (forced) { forced = false; return }
        } else {
            if (ctx) { say1("THERE IS NO RUNNING FROM THIS."); return }
            if (Math.random() < 0.7) { say1("YOU SLIP INTO THE FOG."); result = 3; return }
            say1("THE DARK WON'T LET YOU GO!")
        }
        enemyTurn()
        checkFaint()
    }

    // what a boss leaves behind
    function bossDone(sp: number) {
        const lines: string[] = []
        let drop = -1
        if (sp == 52 || sp == 53 || sp == 75 || sp == 74) {
            lines.push("0:A LORD EMBER. IT BURNS IN MY LANTERN BESIDE MY OWN LIGHT. " + nEmbers() + " OF FOUR.")
            if (nEmbers() == 4) lines.push("0:ALL FOUR. THE HOLLOW'S GATE, EAST OF THE CHAPEL, WILL OPEN NOW.")
        }
        if (sp == 73) drop = 8
        else if (sp == 75) drop = 9
        else if (sp == 76) drop = 10
        else if (sp == 30) drop = 11
        if (drop >= 0) { wOwn |= 1 << drop; lines.push("0:IT LEAVES ITS WEAPON BEHIND: " + WP_NAME[drop] + ".") }
        if (sp == 72) { cOwn |= 16; lines.push("6:...THANK YOU. IT WAS SO DARK. TAKE MY PACT. KEEP IT BETTER.") }
        if (sp == 79) { bag[7] += 3; lines.push("0:THREE EMBERSTONES GLITTER IN ITS RIBS.") }
        if (sp == 77) { bag[7] += 2; lines.push("0:THE MOONLIGHT FADES. TWO EMBERSTONES REMAIN.") }
        if (sp == 16 || sp == 17 || sp == 29) { bag[0] += 2; bag[1] += 2; bag[7]++; lines.push("0:TONICS, ETHERS AND AN EMBERSTONE LIE IN WHAT REMAINS.") }
        if (sp == 73) lines.push("0:THE BRIDGE TO FROSTFELL IS CLEAR.")
        if (lines.length) say(lines, null)
    }
    function endBattle() {
        mode = 0
        if (result == 2) {
            const lost = embers >> 2
            embers -= lost
            healAll()
            toShrine(homeMap)
            say(["0:...I WAKE BY THE SHRINE. THE LIGHT CARRIED US BACK." + (lost ? " " + lost + " EMBERS ARE GONE." : "")], null)
            return
        }
        if (result != 1) return
        for (let k = 0; k < BOSS_SC.length; k++) if (BOSS_SC[k] == lastSc) flags |= BOSS_F[k]
        lastSc = -1
        if (ctx == 1) {
            if (has(F_VESPER2) && !has(F_KING) && eTeam[0] == 55) { flags |= F_VESPER2; say(["2:...IT'S QUIET. THANK YOU, WREN. LET ME SLEEP HERE."], null); return }
            flags |= F_VESPER
            say(["2:HOW? THE DARK MADE THEM STRONG... TAKE MY LANTERN, THEN. OR LET ME GO."],
                function () { choose("VESPER'S FATE", ["SPARE HER", "TAKE HER LANTERN"], 3) })
        } else if (ctx == 2) {
            say(["5:...THE LIGHT. IT BURNS. SO THIS IS WHAT I TOOK FROM THEM.",
                "5:THE FLAME IS YOURS. FEED IT, STARVE IT, OR LEASH WHAT IS LEFT OF ME."],
                function () { choose("THE LANTERN FLAME", ["REKINDLE IT", "LET IT FADE", "BIND THE KING"], 4) })
        } else if (ctx == 3) bossDone(eTeam[0])
        else {
            if (bindSp >= 0) choose("ITS SOUL LINGERS", ["BIND " + SP_NAME[bindSp], "LET IT REST"], 5)
        }
    }

    let bm: number[] = []               // the moves the beast may use this round
    function beastMoves(kind: number) {
        bm = []
        const n = nMoves(pLv[0])
        if (kind < 2) bm.push(50)
        for (let k = 0; k < n; k++) {
            const mv = SP[pSp[0] * 8 + 5 + k]
            const phys = MV[mv * 4] == 4 && MV[mv * 4 + 1] > 0
            if (kind == 3 || (kind < 2) == phys) bm.push(mv)
        }
        if (bm.length == 0) bm.push(50)
    }
    function pick(code: number) {
        const no = canDo(code)
        if (no) { say1(no); phase = 0; nextMsg(); return }
        wCode = code
        beastMoves(code >> 4)
        // the beast picks its move next, unless this action ends the fight or it can't fight
        if (pHp[0] > 0 && code != 51) { phase = 2; sel = 0; top = 0 }
        else { round(-1); phase = 0; nextMsg() }
    }
    function listLen(): number { return phase == 2 ? bm.length : (phase == 3 ? pSp.length : codes.length) }
    function battleKey(k: number) {
        // k: 0 A, 1 B, 2 up, 3 down, 4 left, 5 right
        if (phase == 0) {
            if (k != 0) return
            if (typeN < 99) { typeN = 99; return }
            nextMsg()
            return
        }
        if (phase == 1) {
            if (k == 2 || k == 3) sel = (sel & 1) + ((sel >> 1) + (k == 2 ? 2 : 1)) % 3 * 2
            else if (k == 4 || k == 5) sel ^= 1
            else if (k == 0) {
                if (sel == 0) pick(0)
                else if (sel < 4) { cat = sel; buildList(); phase = 4; sel = 0; top = 0 }
                else if (sel == 4) { phase = 3; sel = 0; top = 0 }
                else { turn(4, 0); phase = 0; nextMsg() }
            }
            OS.blip(700, 15)
            return
        }
        const n = listLen()
        if (n == 0) { if (k == 1) { sel = cat; phase = 1 } return }
        if (k == 2) sel = (sel + n - 1) % n
        else if (k == 3) sel = (sel + 1) % n
        else if (k == 1 && !forced) { sel = phase == 3 ? 4 : (phase == 4 ? cat : 0); phase = 1 }
        else if (k == 0) {
            if (phase == 4) { pick(codes[sel]); OS.blip(700, 15); return }
            if (phase == 3 && (sel == 0 || pHp[sel] <= 0)) { OS.blip(150, 40); return }
            if (phase == 2) round(bm[sel]); else turn(3, sel)
            phase = 0
            nextMsg()
        }
        if (sel < top) top = sel
        if (sel > top + 2) top = sel - 2
        OS.blip(700, 15)
    }
    function anim(k: number, x: number, y: number) { animK = k; animF = 0; animX = x; animY = y }
    function nextMsg() {
        if (qT.length == 0) {
            if (result) { endBattle(); return }
            if (forced) { phase = 3; sel = 1; top = 0; return }
            phase = 1; sel = 0
            return
        }
        const a = qN[3]
        const el = qN[4]
        typeN = 0
        if (a == 1 || a == 11) {
            lunA = a == 1 ? 1 : 0; lunT = 0.35; fxK = a == 11 ? -1 : el; fxT = 0.5; fxX = -1; shakeE = 0.4; pose = a == 11 ? 1 : 0; poseT = 0.4
            anim(a == 11 ? 0 : 1, EX, 36); OS.blip(180, 50)
        }
        else if (a == 2 || a == 10) {
            lunA = 2; lunT = 0.35; fxK = el; fxT = 0.5; fxX = a == 2 ? -2 : -3; if (a == 2) shakeP = 0.4; else shakeW = 0.4
            anim(1, a == 2 ? BX : 22, 72); OS.blip(140, 50)
        }
        else if (a == 12) { pose = 2; poseT = 0.6; fxK = 5; fxT = 0.6; fxX = -1; shakeE = 0.4; OS.blip(1200, 60) }
        else if (a == 14) { fxK = 6; fxT = 0.7; fxX = -4; OS.blip(900, 40) }
        else if (a == 15) { lunA = 2; lunT = 0.5; fxK = 3; fxT = 0.6; fxX = -4; shakeW = 0.6; shakeP = 0.6; anim(1, 44, 72); music.thump.play() }
        else if (a == 20) { fxK = 7; fxT = 0.8; fxX = -4 }
        else if (a == 18) { fxK = 0; fxT = 0.4; fxX = -1 }
        else if (a == 19) { fxK = 0; fxT = 0.4; fxX = -2 }
        else if (a == 3) { eImg = spr(eSp).clone(); eImg.flipX(); ePure = true; music.powerUp.play() }
        else if (a == 4) { eGone = true; anim(2, EX, 40) }
        else if (a == 7) { setEnemy(); planFoe(); dEH = eMax }
        else if (a == 8) { shakeE = 1.2; music.baDing.play() }
        else if (a == 9) { dPH = pHp[0]; anim(1, BX, 72) }
        else if (a == 16) { evoT = 2; music.magicWand.play() }
        else if (a == 17) { setLead(); evoT = 0; music.powerUp.play() }
        if (a == 12 && eSh == 0) ePure = true
        if (a == 13) ePure = false
        curMsg = qT[0]
        dE = a == 7 ? eMax : qN[0]
        dP = qN[1]
        dW = qN[2]
        qT.removeAt(0)
        for (let i = 0; i < 5; i++) qN.removeAt(0)
        phase = 0
    }

    // ---- battle backdrop, painted once per fight: sky, the place's skyline, open ground ----
    function buildBg() {
        bg = image.create(160, 90)
        const sky = B_SKY[map]
        bg.fill(15)
        for (let y = 14; y < 44; y++) for (let x = (y & 1); x < 160; x += 2) if (y > 16 + (x * 13 & 7)) bg.setPixel(x, y, sky)
        for (let i = 0; i < 22; i++) bg.setPixel(randint(0, 159), randint(22, 34), i % 5 ? 1 : 5)
        const kind = B_KIND[map]
        const lc = B_LINE[map]
        if (kind == 4) bg.blit(0, 0, 160, 44, CITY, 0, 0, 80, 22, true, false)
        else for (let x = -6; x < 166; x += 14) {
            const h = 8 + (x * 7 & 15)
            if (kind == 2) { bg.fillRect(x + 4, 44 - (h >> 1), 6, 2 + (h >> 1), lc); bg.fillRect(x + 3, 44 - (h >> 1), 8, 1, lc) }
            else if (kind == 3) bg.fillTriangle(x + 2, 44, x + 6, 44 - h * 2, x + 9, 44, lc)
            else bg.fillTriangle(x - (kind == 1 ? 6 : 0), 44, x + 6, 44 - h * 2, x + (kind == 1 ? 20 : 12), 44, lc)
        }
        bg.fillRect(0, 44, 160, 46, B_GND[map])
        for (let y = 46, g = 2; y < 90; y += g, g++) for (let x = (y & 1); x < 160; x += 2) bg.setPixel(x, y, 15)
    }

    // ================= drawing =================
    function wrap(s: string, n: number): string[] {
        const out: string[] = []
        while (s.length > n) {
            let c = n
            while (c > 0 && s.charAt(c) != " ") c--
            if (c == 0) c = n
            out.push(s.substr(0, c))
            s = s.substr(c + 1)
        }
        out.push(s)
        return out
    }
    function bar(t: Image, x: number, y: number, w: number, v: number, m: number) {
        OS.bar(t, x, y - 1, w, 5, v / m, v * 2 > m ? 8 : (v * 5 > m ? 5 : 2), 15, 13)
    }
    function panel(t: Image, x: number, y: number, w: number, h: number) { OS.panel(t, x, y, w, h, 15, 11, 13) }
    function drawFx(t: Image) {
        const r = Math.floor((1 - fxT / 0.6) * 14)
        if (fxK == 6) for (let i = 0; i < 8; i++) t.setPixel(14 + i * 9, 72 - r * 2 - (i & 3) * 4, i & 1 ? 6 : 1)
        else if (fxK == 7) t.drawRect(4, 52, 84, 38, 6)
        else if (fxK == 3) t.drawCircle(44, 72, 5 + r, 10)
    }
    // the sprite effects (slash, spark, embers, dust), one frame every 3 screen frames
    function drawAnim(t: Image) {
        if (animK < 0) return
        const set = animK == 0 ? FX_SLASH : (animK == 1 ? FX_SPARK : FX_COINS)
        const f = Math.idiv(animF, 3)
        if (f >= set.length) { animK = -1; return }
        const im = set[f]
        t.drawTransparentImage(im, animX - (im.width >> 1), animY - (im.height >> 1))
        animF++
    }

    function drawBattle(t: Image, dt: number) {
        t.drawImage(bg, 0, 0)
        dEH += (dE - dEH) * Math.min(1, dt * 6)
        dPH += (dP - dPH) * Math.min(1, dt * 6)
        if (shakeE > 0) shakeE -= dt
        if (shakeP > 0) shakeP -= dt
        if (shakeW > 0) shakeW -= dt
        if (lunT > 0) lunT -= dt
        if (fxT > 0) fxT -= dt
        if (evoT > 0) evoT -= dt
        if (poseT > 0) { poseT -= dt; if (poseT <= 0) pose = 0 }
        const lo = lunT > 0 ? Math.floor(Math.sin((0.35 - lunT) / 0.35 * 3.14) * 12) : 0
        // the foe, up on the right, scaled down if it would not fit
        const es = Math.min(scl(eSp), Math.min(50 / eImg.height, 64 / eImg.width))
        const ew = Math.round(eImg.width * es)
        EX = 156 - (ew >> 1)
        if (!eGone) {
            const ex = EX + (shakeE > 0 ? randint(-2, 2) : 0) - (lunA == 2 ? lo : 0)
            t.fillRect(EX - (ew >> 1), 57, ew, 2, 15)
            if (!ePure) {
                const o = Math.floor(animT * 4) % 2 + 1
                for (let k = -1; k < 2; k++) drawBeast(t, eGlow, ex + k * o, 58 - (k ? 0 : o), es)
            }
            if (!(shakeE > 0 && Math.floor(shakeE * 20) % 2 == 0 && shakeE < 0.5)) drawBeast(t, eImg, ex, 58, es)
            if (eCharge) for (let i = 0; i < 8; i++) t.setPixel(ex + randint(-14, 14), 58 - randint(0, 40), 10)
            // its plate, top left: name, level, shadows, health
            panel(t, 2, 3, 98, 19)
            t.print((ePure ? "" : "!") + SP_NAME[eSp], 5, 6, ePure ? 1 : 10, image.font5)
            for (let i = 0; i < eSh; i++) t.fillRect(5 + i * 5, 14, 3, 4, 10)
            bar(t, 5 + eSh * 5, 16, 72 - eSh * 5, dEH, eMax)
            t.print("" + eLv, 97 - ("" + eLv).length * 6, 13, eSt == 1 ? 4 : (eSt == 2 ? 8 : 5), image.font5)
        }
        // the party, down on the left: Wren and the lead beast
        const bs = Math.min(scl(shown), Math.min(38 / pImg.height, 32 / pImg.width))
        BX = 56
        t.fillRect(4, 88, 90, 2, 15)
        if (dP > 0 || dPH > 1) {
            const bx = BX + (shakeP > 0 ? randint(-2, 2) : 0) + (lunA == 1 ? lo : 0)
            if (evoT > 0 && Math.floor(evoT * 8) % 2 == 0) {
                const wh = pImg.clone()
                for (let c = 2; c < 16; c++) wh.replace(c, 1)
                drawBeast(t, wh, bx, 89, bs)
            } else drawBeast(t, pImg, bx, 89, bs)
        }
        drawBeast(t, WREN[pose], 22 + (shakeW > 0 ? randint(-2, 2) : 0) + (lunA == 0 ? lo : 0), 89, 1.5)
        if (ward > 0) t.drawCircle(42, 74, 26, 6)
        if (fxT > 0 && fxK >= 0) drawFx(t)
        drawAnim(t)
        // the party plate, lower right: the beast, then Wren's health and mana
        panel(t, 74, 61, 84, 27)
        if (pHp[0] > 0 || dPH > 1) {
            t.print(SP_NAME[shown].substr(0, 13), 77, 64, pSt == 1 ? 4 : (pSt == 2 ? 8 : 1), image.font5)
            bar(t, 77, 73, 62, dPH, maxHp(pSp[0], pLv[0]))
            t.print("" + pLv[0], 156 - ("" + pLv[0]).length * 6, 70, 5, image.font5)
        }
        t.print("W", 77, 78, 6, image.font5)
        bar(t, 84, 80, 71, dW, wMax())
        t.fillRect(84, 84, Math.ceil(71 * wMp / mMax()), 1, 6)
        // the box
        panel(t, 0, 90, 160, 30)
        if (phase == 0) {
            typeN += dt * 60
            const rows = wrap(curMsg, 25)
            let left = Math.floor(typeN)
            for (let i = 0; i < rows.length && i < 3; i++) {
                t.print(left >= rows[i].length ? rows[i] : rows[i].substr(0, Math.max(0, left)), 5, 93 + i * 8, 1, image.font5)
                left -= rows[i].length
            }
            return
        }
        if (phase == 1) {
            t.print("WHAT WILL", 5, 95, 1, image.font5)
            t.print("WREN DO?", 5, 103, 1, image.font5)
            for (let i = 0; i < focus; i++) t.fillRect(5 + i * 6, 112, 4, 3, 5)
            t.drawLine(66, 93, 66, 116, 13)
            for (let i = 0; i < 6; i++) {
                const x = 78 + (i & 1) * 40
                const y = 93 + (i >> 1) * 8
                t.print(W_MENU[i], x, y, i == sel ? 5 : (i == 5 && ctx ? 13 : 1), image.font5)
                if (i == sel) t.print(">", x - 7, y, 5, image.font5)
            }
            return
        }
        // lists: the beast's moves, the party, skills, spells or items; three rows, the icon on the right
        const n = listLen()
        let icon = -1
        for (let r = 0; r < 3 && top + r < n; r++) {
            const i = top + r
            const y = 93 + r * 8
            let s = "", right = "", c = 1
            if (phase == 2) {
                const mv = bm[i]
                s = MV_NAME[mv]
                right = MV[mv * 4 + 1] > 0 ? "" + MV[mv * 4 + 1] : "-"
                const e = eff(MV[mv * 4], eSp)
                if (e != 1) c = e > 1 ? 8 : 2
            } else if (phase == 3) {
                s = SP_NAME[pSp[i]]
                c = i == 0 ? 13 : (pHp[i] <= 0 ? 2 : 1)
                right = "" + pHp[i]
            } else {
                const code = codes[i], k = code & 15
                s = cat == 3 ? IT_NAME[k] : (cat == 1 ? SK_NAME[k] : SPL_NAME[k])
                right = cat == 3 ? "X" + bag[k] : (cat == 1 ? SK[k * 2] + "F" : SPL_MP[k] + "MP")
                c = canDo(code) ? 13 : 1
                if (i == sel) icon = cat == 3 ? k : (cat == 1 ? 12 : 11)
            }
            t.print((i == sel ? ">" : " ") + s, 4, y, i == sel ? 5 : c, image.font5)
            t.print(right, (phase == 4 ? 138 : 155) - right.length * 6, y, phase == 2 && c != 1 ? c : 12, image.font5)
        }
        if (n == 0) t.print(" NOTHING LEARNED YET", 4, 93, 13, image.font5)
        if (n > 3 && top + 3 < n) t.print("V", 150, 111, 12, image.font5)
        if (icon >= 0) t.drawTransparentImage(ICONS[icon], 144, 96)
    }

    // weather: ash, embers, snow, rain, spores, dust (drawn without keeping any state)
    function drawWeather(t: Image, n: number) {
        const k = PFX[map]
        if (k == 0) return
        for (let i = 0; i < 18; i++) {
            const q = n + i * 41
            if (k == 4) {                                   // rain: short streaks falling fast
                const x = (i * 53 + (q >> 1)) % 160, y = (i * 29 + q * 5) % 120
                t.drawLine(x, y, x - 1, y + 3, i & 1 ? 6 : 7)
            } else if (k == 3) {                            // snow
                const x = (i * 53 + ((q >> 3) & 7) + (q >> 2)) % 160, y = (i * 29 + q) % 120
                t.setPixel(x, y, 1); if (i & 1) t.setPixel(x + 1, y, 1)
            } else if (k == 2) {                            // embers rising
                const x = (i * 53 + ((q >> 4) & 3)) % 160, y = 119 - (i * 29 + q) % 120
                t.setPixel(x, y, i & 1 ? 4 : 5)
            } else if (k == 5) {                            // spores drifting
                const x = (i * 53 + (q >> 2)) % 160, y = 119 - (i * 29 + (q >> 1)) % 120
                t.setPixel(x, y, i % 3 ? 10 : 6)
            } else {                                        // ash or dust falling slowly
                const x = (i * 53 + (q >> 3)) % 160, y = (i * 29 + (q >> (k == 6 ? 2 : 1))) % 120
                t.setPixel(x, y, k == 6 ? 13 : 12)
            }
        }
    }
    // the lantern's light in the dark places: dim a ring, black beyond it (one span per row)
    function drawDark(t: Image, cx: number, cy: number) {
        const R = wear(9) ? 66 : 50
        for (let y = 0; y < 120; y++) {
            const dy = Math.abs(y - cy)
            if (dy >= R + 10) { t.fillRect(0, y, 160, 1, 15); continue }
            const outer = dy < R + 10 ? HALF[Math.idiv((dy * 64), R + 10)] * (R + 10) >> 6 : 0
            const inner = dy < R ? HALF[Math.idiv(dy * 64, R)] * R >> 6 : 0
            if (cx - outer > 0) t.fillRect(0, y, cx - outer, 1, 15)
            if (cx + outer < 160) t.fillRect(cx + outer, y, 160 - cx - outer, 1, 15)
            if (outer > inner) {
                t.mapRect(cx - outer, y, outer - inner, 1, DIM)
                t.mapRect(cx + inner, y, outer - inner, 1, DIM)
            }
        }
    }

    function drawWorld(t: Image) {
        const wx = (fx + (px - fx) * mvT) * 16
        const wy = (fy + (py - fy) * mvT) * 16
        const cx = Math.max(0, Math.min(MW * 16 - 160, Math.floor(wx) - 72))
        const cy = Math.max(0, Math.min(MH * 16 - 120, Math.floor(wy) - 52))
        const n = Math.floor(animT * 30)
        const tx0 = cx >> 4
        const ty0 = cy >> 4
        for (let ty = ty0; ty <= ty0 + 8 && ty < MH; ty++)
            for (let tx = tx0; tx <= tx0 + 10 && tx < MW; tx++) {
                const id = cur[ty * MW + tx]
                const sx = tx * 16 - cx, sy = ty * 16 - cy
                if (id == T_CHEST) { const c = chestAt(tx, ty); t.drawImage(c >= 0 && opened(c) ? CHEST_OPEN : T[id], sx, sy) }
                else t.drawImage(T[id], sx, sy)
                // flames flicker: lava, torches and candles
                if (id == T_LAVA && ((n >> 3) + tx * 3 + ty) % 4 == 0) t.setPixel(sx + (tx * 5 & 15), sy + (ty * 7 & 15), 5)
                else if ((id == T_TORCH || id == T_CANDLE) && (n >> 2) % 3 == 0) t.setPixel(sx + 8, sy + (id == T_TORCH ? 2 : 6), 5)
            }
        for (let i = 0; i < N_NPC; i++) {
            if (NPC[i * 5] != map || !npcVisible(i)) continue
            const sx = NPC[i * 5 + 1] * 16 - cx
            const sy = NPC[i * 5 + 2] * 16 - cy
            if (sx < -48 || sx > 200 || sy < -60 || sy > 140) continue
            const s = NPC[i * 5 + 3]
            if (s >= 100) {
                const b = spr(s - 100)
                drawBeast(t, b, sx + 8, sy + 13 + Math.floor(Math.sin(animT * 2) * 2), NFP[i * 4 + 3] / 64)
            }
            else t.drawTransparentImage(PEOPLE[s], sx, sy)
        }
        const step = mvT < 1 && mvT > 0.5 ? 1 : 0
        const im = face == 2 ? (step ? heroL5 : heroL4) : HERO[face == 0 ? 0 : (face == 1 ? 1 : 2 + step)]
        const sx = Math.floor(wx) - cx
        const sy = Math.floor(wy) - cy
        t.drawTransparentImage(im, sx, sy - 2 - (face < 2 ? step : 0))
        drawWeather(t, n)
        if (DARK[map]) drawDark(t, sx + 8, sy + 6)
        else t.drawTransparentImage(vig, 0, 0)
        // the wind: faint streaks drifting toward the exit that leads to the objective
        if (routeG != goal() || routeM != map) findRoute()
        if (route != -2) {
            let gx = 0, gy = 0
            if (route == -1) { const ni = npcOf(GOAL_SC[routeG]); gx = NPC[ni * 5 + 1]; gy = NPC[ni * 5 + 2] }
            else { gx = WARP[route * 6 + 1]; gy = WARP[route * 6 + 2] }
            const ix = Math.sign(gx - px)
            const iy = Math.sign(gy - py)
            if (ix || iy) for (let i = 0; i < 280; i += 40) {
                const q = n + i
                const f = q % 60
                const k = Math.idiv(q, 60) * 7 + i
                const x = k * 53 % 160 + ix * f * 2
                const y = k * 31 % 120 + iy * f * 2 + (f >> 4 & 1)
                const L = (f < 30 ? f : 60 - f) >> 2
                t.drawLine(x, y, x + ix * L, y + iy * L, f < 12 || f > 48 ? 12 : 1)
            }
        }
        // what A does here, over Wren's head
        const r = mvT < 1 || banner > 0 ? -1 : reach()
        if (r >= 0) {
            const kind = r >> 2
            const s = kind == 1 ? "A:SHRINE" : (kind == 2 ? "A:OPEN" : (kind == 3 ? "A:READ" : (kind == 4 ? "LOCKED" : "A")))
            const w = s.length * 6 + 3
            const by = npcAt(px, py - 1) >= 0 ? sy + 17 : sy - 13      // under her feet when someone stands above
            t.fillRect(sx + 8 - (w >> 1), by, w, 9, 15)
            t.print(s, sx + 10 - (w >> 1), by + 1, kind == 4 ? 2 : 5, image.font5)
        }
        if (banner > 0) {
            const nm = MNAME[map]
            const q = GOAL_TXT[goal()]
            const w = Math.max(nm.length, q.length) * 6 + 12
            panel(t, 80 - (w >> 1), 13, w, 21)
            t.print(nm, 80 - nm.length * 3, 17, 5, image.font5)
            t.print(q, 80 - q.length * 3, 25, 6, image.font5)
        }
        if (popT > 0) {
            const w = Math.max(60, popText.length * 6 + 28)
            panel(t, 80 - (w >> 1), 92, w, 22)
            t.drawTransparentImage(ICONS[popIcon], 84 - (w >> 1), 95)
            t.print(popText, 104 - (w >> 1), 99, 5, image.font5)
        }
    }

    function drawParty(t: Image) {
        t.fill(15)
        panel(t, 0, 0, 160, 120)
        t.print("BEASTS   A: MAKE LEAD", 5, 4, 6, image.font5)
        for (let i = 0; i < pSp.length; i++) {
            const y = 13 + i * 13
            if (i == partySel) t.fillRect(2, y - 2, 80, 13, 11)
            t.print(SP_NAME[pSp[i]], 4, y, pHp[i] > 0 ? 1 : 2, image.font5)
            t.print("L" + pLv[i], 4, y + 7, 5, image.font5)
            bar(t, 24, y + 9, 54, pHp[i], maxHp(pSp[i], pLv[i]))
        }
        const s = pSp[partySel]
        const lv = pLv[partySel]
        drawBeast(t, spr(s), 120, 42, Math.min(scl(s), Math.min(32 / spr(s).height, 64 / spr(s).width)))
        t.print(EL_NAME[SP[s * 8]], 84, 50, 6, image.font5)
        t.print("XP " + pXp[partySel] + "/" + need(lv), 84, 57, 12, image.font5)
        for (let k = 0; k < nMoves(lv); k++) t.print(MV_NAME[SP[s * 8 + 5 + k]].substr(0, 12), 84, 65 + k * 7, 1, image.font5)
        if (EVO[s * 2] != 255) t.print("EVOLVES L" + EVO[s * 2 + 1], 84, 85, 12, image.font5)
        t.drawLine(3, 92, 156, 92, 13)
        t.print("WREN " + wHp + "/" + wMax() + "  MP " + wMp + "/" + mMax(), 5, 96, 6, image.font5)
        t.print("EMBERS " + embers + "   HEARTH " + bSp.length, 5, 105, 5, image.font5)
    }

    const ST_LORE = ["A SOOT-BLACK CHICK", "GUARDING ONE LAST SPARK.", "IT BURNS, OR IS REBORN.",
        "A PALE WHELP THAT LEAKS", "COLD MIST, AND DREAMS", "OF DROWNED STARS.",
        "A GAUNT PUP OF THE TOMBS", "THAT HUNTS UNDER A DEAD", "MOON AND NEVER BARKS."]
    function drawChoice(t: Image) {
        banner = 0
        drawWorld(t)
        if (chId == 0) {
            panel(t, 2, 2, 156, 116)
            t.print(chQ, 80 - chQ.length * 3, 6, 5, image.font5)
            for (let i = 0; i < 3; i++) {
                const x = 30 + i * 50
                if (i == chSel) t.fillRect(x - 22, 16, 44, 48, 11)
                const im = spr(STARTERS[i])
                drawBeast(t, im, x, 60, Math.min(1, Math.min(40 / im.height, 40 / im.width)))
            }
            t.drawLine(6, 68, 153, 68, 13)
            const nm = SP_NAME[STARTERS[chSel]]
            t.print(nm, 80 - nm.length * 4, 74, 5, image.font8)
            for (let k = 0; k < 3; k++) { const l = ST_LORE[chSel * 3 + k]; t.print(l, 80 - l.length * 3, 88 + k * 9, 1, image.font5) }
            return
        }
        const w = 140
        panel(t, 10, 50, w, 20 + chO.length * 10)
        t.print(chQ, 80 - chQ.length * 3, 55, 5, image.font5)
        for (let i = 0; i < chO.length; i++) {
            const y = 66 + i * 10
            if (i == chSel) t.fillRect(14, y - 2, 132, 9, 11)
            t.print(chO[i], 22, y, i == chSel ? 5 : 1, image.font5)
        }
    }

    function drawMenu(t: Image) {
        t.fill(15)
        panel(t, 0, 0, 160, 120)
        t.print(muTitle, 5, 4, 5, image.font5)
        if (muHead) t.print(muHead, 155 - muHead.length * 6, 4, 12, image.font5)
        t.drawLine(3, 12, 156, 12, 13)
        const n = muRows.length
        if (muSel < muTop) muTop = muSel
        if (muSel > muTop + 8) muTop = muSel - 8
        for (let r = 0; r < 9 && muTop + r < n; r++) {
            const i = muTop + r
            const y = 16 + r * 9
            if (i == muSel) t.fillRect(2, y - 2, 156, 9, 11)
            t.print(muRows[i], 6, y, i == muSel ? 5 : muCol[i], image.font5)
            const rt = muRight[i]
            if (rt) t.print(rt, 154 - rt.length * 6, y, i == muSel ? 1 : 12, image.font5)
        }
        if (muTop > 0) t.print("^", 150, 14, 12, image.font5)
        if (muTop + 9 < n) t.print("V", 150, 90, 12, image.font5)
        t.drawLine(3, 98, 156, 98, 13)
        if (n > 0) {
            t.drawTransparentImage(ICONS[muIcon[muSel]], 4, 101)
            const rows = wrap(muInfo[muSel], 22)
            for (let i = 0; i < rows.length && i < 2; i++) t.print(rows[i], 24, 102 + i * 8, 6, image.font5)
        }
    }

    // ================= loop =================
    function update() {
        const now = control.millis()
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        animT += dt
        if (banner > 0) banner -= dt
        if (popT > 0) popT -= dt
        if (OS.talking() || OS.storyPending()) return
        if (mode == 0) updateWalk(dt)
    }

    function render(t: Image) {
        if (mode == 1) drawBattle(t, 1 / 30)
        else if (mode == 2) drawParty(t)
        else if (mode == 3) drawChoice(t)
        else if (mode == 4) drawMenu(t)
        else drawWorld(t)
    }

    function onKey(k: number) {
        if (OS.talking() || OS.storyPending()) return
        if (mode == 1) { battleKey(k); return }
        if (mode == 0) {
            if (mvT < 1) return
            if (k == 0) interact()
            else if (k == 1 && pSp.length > 0) fieldMenu()
            return
        }
        if (mode == 2) {
            if (k == 2) partySel = (partySel + pSp.length - 1) % pSp.length
            else if (k == 3) partySel = (partySel + 1) % pSp.length
            else if (k == 0 && partySel > 0) { swapTo(partySel); partySel = 0; OS.blip(900, 30) }
            else if (k == 1) fieldMenu()
            return
        }
        if (mode == 3) {
            if (k == 2 || k == 4) chSel = (chSel + chO.length - 1) % chO.length
            else if (k == 3 || k == 5) chSel = (chSel + 1) % chO.length
            else if (k == 0) { music.baDing.play(); chosen(chId, chSel) }
            else if (k == 1 && chId == 6) mode = 0
            return
        }
        if (mode == 4) {
            const n = muRows.length
            if (k == 2 && n) muSel = (muSel + n - 1) % n
            else if (k == 3 && n) muSel = (muSel + 1) % n
            else if (k == 0 && n && muPick) muPick(muSel)
            else if (k == 1 && muBack) { muTitle = ""; muBack() }
            if (k > 1) OS.blip(700, 10)
        }
    }

    function buildVignette() {
        vig = image.create(160, 120)
        for (let y = 0; y < 120; y++)
            for (let x = 0; x < 160; x++) {
                if ((x - 80) * (x - 80) * 3 + (y - 60) * (y - 60) * 5 > 10400 + ((x & 1) * 2 + (y & 1) * 3 + ((x >> 1) & 1)) * 1600) vig.setPixel(x, y, 15)
            }
        // half-widths of a circle of radius 64, for the lantern light
        for (let d = 0; d < 64; d++) HALF[d] = Math.floor(Math.sqrt(64 * 64 - d * d))
    }

    // ================= saves =================
    // [100, map, x, y, flags, embers, home, wHp, wMp, wpn, eq1, eq2, wOwn, cOwn, spl, lit, chA, chB, keys,
    //  stats x5, bag x9, upgrades x12, dex x12, party n, (sp, lv, hp, xp) x n, hearth n, (sp, lv, xp) x n]
    function saveState(): number[] {
        const a = [SAVE_VER, map, px, py, flags, embers, homeMap, wHp, wMp, wpn, eq1, eq2, wOwn, cOwn, spl, lit, chA, chB, keys, skl]
        for (let i = 0; i < 5; i++) a.push(st[i])
        for (let i = 0; i < 9; i++) a.push(bag[i])
        for (let i = 0; i < 12; i++) a.push(wUp[i])
        for (let i = 0; i < 12; i++) a.push(dex[i])
        a.push(pSp.length)
        for (let i = 0; i < pSp.length; i++) { a.push(pSp[i]); a.push(pLv[i]); a.push(pHp[i]); a.push(pXp[i]) }
        a.push(bSp.length)
        for (let i = 0; i < bSp.length; i++) { a.push(bSp[i]); a.push(bLv[i]); a.push(bXp[i]) }
        return a
    }
    function load(s: number[]) {
        if (s[0] == SAVE_VER) {
            map = s[1]; px = s[2]; py = s[3]; flags = s[4]; embers = s[5]; homeMap = s[6]; wHp = s[7]; wMp = s[8]
            wpn = s[9]; eq1 = s[10]; eq2 = s[11]; wOwn = s[12]; cOwn = s[13]; spl = s[14]; lit = s[15]; chA = s[16]; chB = s[17]; keys = s[18]; skl = s[19]
            let o = 20
            for (let i = 0; i < 5; i++) st[i] = s[o++]
            for (let i = 0; i < 9; i++) bag[i] = s[o++]
            for (let i = 0; i < 12; i++) wUp[i] = s[o++]
            for (let i = 0; i < 12; i++) dex[i] = s[o++]
            let n = s[o++]
            for (let i = 0; i < n; i++) { pSp.push(s[o]); pLv.push(s[o + 1]); pHp.push(s[o + 2]); pXp.push(s[o + 3]); o += 4 }
            n = s[o++]
            for (let i = 0; i < n; i++) { bSp.push(s[o]); bLv.push(s[o + 1]); bXp.push(s[o + 2]); o += 3 }
            enterMap(map, px, py)
        }
        // (saves from other versions can't reach this cartridge: flashing it clears them)
    }

    export function start() {
        OS.palette(PAL)
        scene.setBackgroundColor(15)
        T = TILE.concat(TILE2).concat(TILE3)
        PEOPLE = NPCS.concat(NPCS2)
        PORTS = PORT.concat(PORT2)
        BASE = [KING].concat(BUNDLE).concat(REFS).concat(UNDEAD).concat(MON3).concat(MON4).concat(MON5)
        heroL4 = HERO[2].clone(); heroL4.flipX()
        heroL5 = HERO[3].clone(); heroL5.flipX()
        buildVignette()
        const sv = OS.loadState()
        if (sv && sv[0] == SAVE_VER) load(sv)
        else {
            enterMap(0, 15, 7)
            say(["1:WAKE, CHILD. THE HEARTH STILL BURNS, IF BARELY.",
                "1:THE LANTERN FLAME IS GUTTERING. THE HOLLOW KING DRINKS WHAT IS LEFT.",
                "1:WHERE ITS LIGHT FAILS, BEASTS GO HOLLOW. MEN TOO, IN TIME.",
                "0:AND THE WARDENS?",
                "1:DUST. YOUR MOTHER WAS THE LAST. HER LANTERN IS YOURS NOW.",
                "1:IT BINDS FALLEN BEASTS TO YOU, HALLOWED. COME, TALK TO ME."], null)
        }
        OS.onSave(function () {
            if (mode != 0 || !has(F_START)) return null
            OS.saveLabel = MNAME[map]
            return saveState()
        })
        last = control.millis()
        controller.A.onEvent(ControllerButtonEvent.Pressed, function () { onKey(0) })
        controller.B.onEvent(ControllerButtonEvent.Pressed, function () { onKey(1) })
        controller.up.onEvent(ControllerButtonEvent.Pressed, function () { onKey(2) })
        controller.down.onEvent(ControllerButtonEvent.Pressed, function () { onKey(3) })
        controller.left.onEvent(ControllerButtonEvent.Pressed, function () { onKey(4) })
        controller.right.onEvent(ControllerButtonEvent.Pressed, function () { onKey(5) })
        game.onUpdate(update)
        scene.createRenderable(0, function (t: Image, c: scene.Camera) { render(t) })
    }

    export function icon(): Image { return ICON }

    OS.register(12, "HALLOWED BOUND", "Dark fantasy RPG", "RPG", start, icon,
        "A=TALK/OPEN;B=PACK + GEAR;FIGHT=+FOCUS;SKILL=USES FOCUS;MAGIC=USES MP;SHADOW=HALF DAMAGE;BIND=30% ON A WIN;SHRINE=REST/LV/GO;WIND=THE WAY ON;ART=NIGHTCAT WORKS")
}
