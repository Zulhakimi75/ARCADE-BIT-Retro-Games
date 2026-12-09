
// ============================================================
//  GAME 11: CRYSTAL SAGA - turn-based fantasy RPG (Active Time Battle)
//   STORY   The Void King is draining the crystals. Elder Alm sends Arin,
//           Lyra and Bram after them: EARTH (Elm Isle cave), SUN (Sand
//           Isle pyramid), FROST (Frost Isle ice cave). All three raise the
//           Void Isle, whose seven-floor tower holds General Morg, the Void
//           King and, behind him, the thing he serves: THE HOLLOW.
//           Story scenes play with portraits; TALK in towns for hints.
//   MAP     D-pad walk, B party status. Step onto a DOCK to sail (Captain
//           Rey takes you to any isle you hold a crystal for). Day turns to
//           night as you walk: night brings undead and better rewards.
//   TOWN    INN (heal + save), SHOP (items, gear tiers), TALK.
//   BATTLE  Gauges fill by speed; pick a command with Up/Down, A, B back.
//           POISON drains HP each turn, SLEEP stops the gauge until hit.
//
//  Tech: island maps and 36 monsters are compact tables; monster, hero
//  and portrait art are 4-bit img literals, monsters recoloured per
//  species at battle start; battle backdrops are drawn once per fight;
//  day/night is one palette swap; dialogue is the shared OS.talk box.
// ============================================================
namespace Saga {
    // four 24 x 18 islands, row by row
    const MAPS = [
        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^^~~~~~~~^^^^~~~~~~~^^ff..^^~~~^^ffC^~~~~~~^ff....f^^~^^f...^^~~~~~^f..T.....^^f.....^~~~~~^f..:.....::::....^~~~~~^ff.:::::::...ff..^~~~~~~^f.:..ff.......^^~~~~~~~^..:..fff.....^~~~~~~~~~~^.:.........^~~~~~~~~~~~^.:.....ff..^~~~~~~~~~~~~^:.......^^~~~~~~~~~~~~~~^:.....^~~~~~~~~~~~~~~~~~^:..^^~~~~~~~~~~~~~~~~~~~^:.^~~~~~~~~~~~~~~~~~~~~~D~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^^^~~~~~~~~~~~~~~~~~^^sssPs^^~~~~~~~~~~~~~~^ssssssssC^~~~~~~~~~~~~^sssPss:::s^~~~~~~~~~~~^ssssss:sssss^~~~~~~~~~^ssPsss:ssPsss^~~~~~~~~~^sssss:sssssss^~~~~~~~~^ssT:::::sssPss^~~~~~~~~^ssssssss:sssss^~~~~~~~~^sPssssss:ssss^~~~~~~~~~~^ssssPss:sss^~~~~~~~~~~~~^ssssss:ss^~~~~~~~~~~~~~~^sssss:s^~~~~~~~~~~~~~~~~^^ssss^~~~~~~~~~~~~~~~~~~~^Ds^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
        "~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^^^~~~~~~~~~~~~~~~~~~^NNiiN^^~~~~~~~~~~~~~~~~^NiCiiii^^^~~~~~~~~~~~~~^Nii:iiNiii^^~~~~~~~~~~~~^ii:iiiiiNii^~~~~~~~~~~~^Ni:::::iiiii^~~~~~~~~~~~^iiiNi:iiNiii^~~~~~~~~~~^iiiii::::iTi^~~~~~~~~~~~^iNiiiiii:ii^~~~~~~~~~~~^iiiiNiii:iN^~~~~~~~~~~~~^iiiiiii:i^~~~~~~~~~~~~~~^^iiNii:^~~~~~~~~~~~~~~~~~^iiii:^~~~~~~~~~~~~~~~~~~^^ii:^~~~~~~~~~~~~~~~~~~~~^^D~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
        "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~^^^~~~~~~~~~~~~~~~~~~~^^fXf^^~~~~~~~~~~~~~~~~^ff.:.ff^~~~~~~~~~~~~~~^ff..:..ff^~~~~~~~~~~~~^ff...:...f^~~~~~~~~~~~~^f.ff.:.ff.^~~~~~~~~~~~~^f....:...f^~~~~~~~~~~~~^ff.f.:.f.f^~~~~~~~~~~~~~^f...:..f^~~~~~~~~~~~~~~^ff..:.ff^~~~~~~~~~~~~~~~^f..:.f^~~~~~~~~~~~~~~~~~^f.:f^~~~~~~~~~~~~~~~~~~~^.:^~~~~~~~~~~~~~~~~~~~~~^:^~~~~~~~~~~~~~~~~~~~~~~D~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~"
    ]
    const MW = 24
    const MH = 18
    const TILECH = "~.f^:=TCXDsiPN"    // tile index = position in this string
    // 0 sea 1 grass 2 forest 3 mountain 4 road 5 bridge 6 town 7 dungeon 8 tower 9 dock 10 sand 11 snow 12 palm 13 pine
    const ISLE = ["ELM ISLE", "SAND ISLE", "FROST ISLE", "VOID ISLE"]
    const TOWN = ["ELM", "DUNE", "RIME", ""]
    const DUNG = ["CAVE", "PYRAMID", "ICE CAVE", "VOID TOWER"]
    const CRYS = ["EARTH", "SUN", "FROST"]
    const DFLOORS = [3, 4, 4, 7]
    const DXS = [1, 0, -1, 0]
    const DYS = [0, 1, 0, -1]
    const DAY = hex`000000ffffffff2121ff93c4ff8135fff609249ca378dc52003fad87f2ff8e2ec4a4839f5c406ce5cdc491463d000000`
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
    // ---- spells: owner, level, mp, power, target (0 foe, 1 all foes, 2 ally, 3 all allies, 4 revive, 5 cure status, 6 haste), element (1 fire 2 ice 3 bolt 4 earth)
    const S_NAME = ["POWER", "BLITZ", "FIRE", "ICE", "BOLT", "QUAKE", "FLARE", "CURE", "PURE", "LIFE", "CURA", "HASTE"]
    const S_OWN = hex`000000000100010001000100010002000200020002000200`
    const S_LV = hex`0100060001000300050009000e0001000300040006000800`
    const S_MP = hex`030008000400040008000e001600030004000a0008000600`
    const S_POW = hex`00000000120012000e001a0046000c00000000000a000000`
    const S_TGT = hex`000001000000000001000100000002000500040003000600`
    const S_EL = hex`000000000100020003000400000000000000000000000000`
    // ---- items ----
    const I_NAME = ["POTION", "ETHER", "PHOENIX", "ANTIDOTE"]
    const I_COST = [15, 40, 60, 10]
    const GEAR = ["NONE", "BRONZE", "IRON", "MITHRIL"]
    const W_COST = [0, 60, 220, 600]
    const A_COST = [0, 50, 200, 550]
    const W_ATK = [0, 3, 7, 12]
    const A_DEF = [0, 2, 5, 9]
    // ---- foes (36): island sets of day x3, night x3, dungeon x3, boss (void: 4); then MORG, THE HOLLOW ----
    const F_NAME = ["SLIME", "BAT", "WOLF", "GHOUL", "WISP", "VAMP BAT", "GOBLIN", "CRAB", "GOLEM", "CAVE WYRM", "SCORPION", "SAND WORM", "VULTURE", "MUMMY", "SHADE", "COBRA", "SPHINX", "EVIL EYE", "GUARDIAN", "SAND TITAN", "YETI", "ICE BAT", "SNOW SLIME", "BANSHEE", "FROST WOLF", "WIGHT", "ICE GOLEM", "FROST EYE", "MAMMOTH", "FROST DRAKE", "VOID SPAWN", "DARK KNIGHT", "NIGHTMARE", "VOID KING", "GENERAL MORG", "THE HOLLOW"]
    const F_HP = hex`160012001e0028001c001a002d0037006e0040013c00500032005a004600410082005a00aa00580296005a006e0078008c00a00004019600f0008403040154011801d007dc05280a`
    const F_ATK = hex`08000a000c000d0006000c000f0010001600160012001400130015000a00140019000c001c001e001e001a0018000e0020001e0024001200280026002e0034001a00340036002800`
    const F_DEF = hex`03000200040005000400030007000c0010000c000a00080006000a00080008000e000a00140010000e000a0010000c000e0010001a000e00140016001800200016001c001e001a00`
    const F_MAG = hex`00000000000000000e000000000000000000100000000000000000001400000000001800000016000000000000001c00000000000000200000001e00220000002c002e0000003400`
    const F_SPD = hex`05000c000a0006000b000d000800060004000900090006000e0006000b000c0009000a000500090009000f0007000c000c00080005000b0007000a000a0009000c000b000a000c00`
    const F_EXP = hex`060007000a000e000e000c00100012002800c80018001c00180022002200200030002e003c0090013c0037003a0046004400480064005f006900bc02a000be00b400000084030000`
    const F_GOLD = hex`0500060008000a000c000a000e0010001e0096001400180014001a001c001a002800280032002c012d0028002a00370032003700460046004b0090016e00820078000000f4010000`
    const F_WEAK = hex`010003000100010002000100020003000300020002000200030001000100020002000300030002000100010001000100010001000100010001000100030003000200000003000300`
    const F_KIND = hex`0000010002000a000500010003000400060007000900000001000a000500090002000b0006000800020001000000050002000a0006000b0002000700000003000b00080003000b00`
    const F_COL = hex`07000a000d00070009000200070002000d00060004000d000e000d000c00070005000a0005000400010009000100030009000900090009000b0009000c000f000c000a000b000c00`
    const F_STAT = hex`000000000000010000000100000000000000000001000000000002000000010000000200000000000000000000000200000001000000020000000000010000000200000000000200`

    // ---- art (generated by art/gen_saga.py) ----
    const FOE_ART: Image[] = [
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . . f 3 3 3 3 3 3 f . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . .
        . . . . . f 3 1 1 3 3 3 3 3 3 3 6 6 f . . . . .
        . . . . f 3 1 1 1 1 3 3 3 3 3 3 3 6 6 f . . . .
        . . . . f 3 1 1 1 1 3 3 3 3 3 3 3 3 6 f . . . .
        . . . . f 3 3 1 1 3 3 3 3 3 3 3 3 3 3 f . . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . .
        . . f 3 3 3 3 3 3 1 f 3 3 3 3 1 f 3 3 6 6 f . .
        . f 3 3 3 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 f 3 3 3 3 3 f 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 f f f f f 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f .
        f 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 6 f . .
        . f f f f f f f f f f f f f f f f f f f f . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . f . . . . . . . f . . . . f . . . . . . . f .
        f 6 f f . . . . f 6 f . . f 6 f . . . . f f 6 f
        . f 3 3 f . . . f 3 f . . f 6 f . . . f 3 6 f .
        . f 3 3 3 f f . f 3 3 f f 3 6 f . f f 3 3 6 f .
        . f 6 3 3 3 3 f f 3 3 3 3 3 3 f f 3 3 3 3 6 f .
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . .
        . . f 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 . .
        . f 3 3 6 6 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6 3 f .
        f 3 3 6 6 3 6 6 6 3 5 3 3 3 5 3 6 6 6 6 6 3 3 f
        6 6 6 f f 6 6 6 6 6 2 3 3 3 2 6 6 6 6 6 f 6 6 6
        f f f . . f 3 6 6 6 3 3 3 3 3 6 6 6 f . . f f f
        . . . . . f 6 3 6 3 3 3 3 3 3 6 3 6 f . . . . .
        . . . . . . f 6 f 6 3 1 3 1 6 f 6 f . . . . . .
        . . . . . . . f . f 6 1 6 1 f . f . . . . . . .
        . . . . . . . . . . f f f f . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . f . . f . . . . .
        . . . . . . . . . . . . . . f 6 f f 6 f . . . .
        . . . . . . . . . . . . . . f 6 f f 6 f . . . .
        f . . . . . . . . . . . . f 3 3 f f 6 6 f . . .
        6 f . . . . . . . . . . . f 3 3 3 3 3 6 f . . .
        6 3 f . . . . . . . . . . f 3 3 3 3 3 6 f . . .
        f 6 3 f . . . . . . . . f 3 3 3 3 3 3 3 6 f . .
        f 6 6 3 f f f f f f f f f 3 3 3 3 3 2 5 3 f f .
        . f 6 3 3 3 3 6 6 6 6 6 6 3 3 3 3 3 3 3 3 6 6 f
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 1 1 1 1 1
        . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . 1 . 1 .
        . f 6 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6 f . . . . .
        . . f 6 3 3 6 3 3 6 6 6 6 3 3 6 6 f . . . . . .
        . . . f 3 3 6 3 3 6 6 6 6 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f f f f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f 6 6 f 6 6 f . . f 6 6 f 6 6 f . . . . .
        . . . f f f f f f f . . f f f f f f f . . . . .
        . . . . f f . f f . . . . f f . f f . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . f f f .
        . . . . . . . . . f f f f . . . . . . f e e e f
        . f . . . . . f f 3 3 3 3 f f . . . f e e 4 e e
        f 6 f f . . f 3 3 3 3 3 3 3 6 f . . f e e e e e
        . f 6 6 f . f 3 3 3 3 3 3 3 3 f . f 6 e e e e d
        . . f 6 6 f 3 3 3 3 3 3 3 3 3 3 f 6 6 f e e e f
        . . . f 6 6 3 3 3 5 5 3 3 5 5 3 6 6 f f e e f .
        . . . . f 6 6 3 3 5 f 3 3 5 f 6 6 f f e e e f .
        . . . . . f 6 3 3 3 3 3 3 3 6 6 f . f e e e f .
        . . . . . . f 3 3 3 3 3 3 3 6 f . . f e e f . .
        . . . . . . f 3 3 f f f f f 3 f . f e e e f . .
        . . . . . f f 3 3 3 1 3 1 3 3 3 f f e e e f . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 6 e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 6 e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 e e e f . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 e e f . . . .
        . . . . f 6 6 4 4 4 4 4 4 4 4 4 6 e e f . . . .
        . . . . f 6 6 e e e e e e e e e f f f . . . . .
        . . . . . f f e e e e e e e e e f . . . . . . .
        . . . . . . . f 3 6 6 f 3 6 6 f . . . . . . . .
        . . . . . . . f 3 6 6 f 3 6 6 f . . . . . . . .
        . . . . . . . f 6 6 6 f 6 6 6 f . . . . . . . .
        . . . . . . . f 6 6 6 f 6 6 6 f . . . . . . . .
        . . . . . . . . f f f . f f f . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . f f . . . . . . . . . . .
        . . . . . . . . . . f 3 6 f . . . . . . . . . .
        . . . . . . . . . . f 3 3 f . . . . . . . . . .
        . . . . . . . . . f 3 3 3 6 f . . . . . . . . .
        . . . . . f . . f 3 3 3 3 3 6 f . . f . . . . .
        . . . . f 3 f . f 3 3 3 3 3 3 f . f 6 f . . . .
        . . . . f 3 3 f 3 3 3 3 3 3 3 3 f 6 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . .
        . . . f f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f . . .
        . . f 3 f 3 3 3 3 3 5 5 5 5 3 3 3 3 3 f 6 f . .
        . . f 3 3 3 3 3 5 5 5 5 5 5 5 5 3 3 3 6 6 f . .
        . . f 6 3 3 3 3 5 5 5 5 5 5 5 5 3 3 3 6 6 f . .
        . . f 6 3 3 3 5 5 5 1 1 1 1 5 5 5 3 3 6 6 f . .
        . . . f 3 3 3 5 5 1 1 1 1 1 1 5 5 3 6 6 f . . .
        . . . f 3 3 3 5 5 1 f 1 1 f 1 5 5 3 6 6 f . . .
        . . . f 6 3 3 5 5 1 f 1 1 f 1 5 5 3 6 6 f . . .
        . . . f 6 6 3 3 5 1 1 1 1 1 1 5 3 3 6 6 f . . .
        . . . . f 6 6 6 5 5 1 1 1 1 5 5 6 6 6 f . . . .
        . . . . . f 6 6 6 6 5 5 5 5 6 6 6 6 f . . . . .
        . . . . . . f f 6 6 6 3 3 6 6 6 f f . . . . . .
        . . . . . . . . f f 6 6 6 6 f f . . . . . . . .
        . . . . . . . . . . f 6 6 f . . . . . . . . . .
        . . . . . . . . . . . f f . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 3 3 3 3 3 3 f f . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 3 f . . . . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 3 3 6 f . . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . . .
        . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . . .
        . . . f 3 3 3 3 f f 3 3 3 3 f f 3 3 6 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 6 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 6 6 f . . .
        . . . f 3 3 3 f f 2 f 3 3 f f 2 f 3 3 6 f . . .
        . . . f 3 3 3 f f f f 3 3 f f f f 3 3 3 f . . .
        . . f 3 3 3 3 3 f f 3 3 3 3 f f 3 3 3 3 3 f . .
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f .
        f 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 3 6 f
        6 3 6 6 3 3 3 3 3 3 f f f f 3 3 3 3 3 3 6 6 6 6
        6 6 6 f 3 3 3 3 3 3 f f f f 3 3 3 3 6 6 f 6 6 6
        f 6 f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f 6 f
        . f . f 6 3 3 6 6 3 3 6 6 3 3 6 6 3 6 6 f f f f
        . . . f 6 3 3 6 6 6 6 6 6 3 3 6 6 6 6 6 6 3 6 6
        . . . . f 6 6 f f 6 6 f f 6 6 f f 6 6 f f 6 6 f
        . . . . f 6 6 f . f f . f 6 6 f . f f . f 6 6 f
        . . . . f 6 6 f . . . . f 6 6 f . . . . f 6 6 f
        . . . . . f f . . . . . . f f . . . . . . f f .
        . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 6 6 f . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 6 6 f . . . . . . .
        . . . . . . . f 3 5 2 3 3 5 2 6 f . . . . . . .
        . . . . . f f f 3 2 2 3 3 2 2 3 f f f . . . . .
        f f f f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f f f f f
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 6 6 3 3 3 3 3 6 6
        3 3 6 3 3 3 3 3 6 3 3 5 5 3 3 3 6 3 3 3 6 3 6 6
        3 3 6 3 3 3 3 3 6 6 5 5 5 5 3 3 6 6 3 3 6 3 6 6
        3 3 6 6 3 3 3 3 3 6 5 5 1 5 3 3 3 6 3 3 3 6 6 6
        3 3 3 6 3 3 3 3 3 3 6 5 5 3 3 3 3 3 3 3 3 6 6 6
        3 3 3 6 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6
        3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        6 6 6 6 6 3 3 3 3 6 3 3 3 3 3 3 3 3 3 6 6 6 6 6
        6 6 6 6 6 6 3 3 3 3 3 6 6 3 3 3 3 3 6 6 6 6 6 6
        f f f f f 6 3 3 3 3 3 6 6 3 3 3 3 6 6 f f f f f
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 3 3 3 6 6 f f 3 3 3 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 f f 6 6 6 6 6 f . . . . .
        . . . . . f 6 6 6 6 6 f f 6 6 6 6 6 f . . . . .
        . . . . . . f f f f f . . f f f f f . . . . . .
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . f . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . f f . . f 6 f . d . . d . . . . .
        . . . . . . . . . . . . . . . . . . . . . . f 6 6 f . . f 3 f . . f 6 f . . . .
        . . . . . . . . . . . . . . . . . . . f f f 6 6 6 f . . f 6 3 f f 3 6 6 f . . .
        . . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 f . . f 6 3 3 f 3 6 6 f . . .
        . . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 6 f . . f 3 3 3 3 3 6 f . . .
        . . . . . . . . . . . . . . . . . f 3 6 6 6 6 6 6 6 f . f 3 3 3 3 3 3 3 f . . .
        . . . . . . . . . . . . . . . . f 3 3 6 3 6 6 6 6 6 f f 3 3 3 3 3 3 3 3 3 f . .
        . . . . . . . . . . . . . . . . f 3 3 6 3 6 6 6 6 6 6 3 3 3 3 3 3 3 3 3 3 3 f .
        . . . . . . . . . . . . . . . f 3 3 6 6 3 6 3 6 6 6 3 3 3 3 3 3 3 3 2 5 3 3 6 f
        . . . . . . . . . . . . . . . f 3 3 6 3 3 6 3 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6
        . . . . . . . . . . . . . . f 3 3 3 6 3 6 3 3 6 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6
        . . . . . . . . . . . . . . f 3 3 6 6 3 6 3 6 3 3 6 3 3 3 3 3 3 3 3 3 3 3 6 6 6
        . . . . . . . . . . . . . f 3 3 3 6 3 6 3 3 6 3 6 6 3 3 3 3 3 3 3 6 6 6 1 1 1 1
        . . . . . . . . . . . . f 3 3 3 3 6 3 6 3 6 3 6 6 3 3 3 3 3 3 3 6 6 6 6 6 1 . 1
        . . . . . . . . . . . . f 3 3 3 6 6 6 6 3 6 3 6 3 3 3 3 3 3 3 6 6 6 6 6 f . . .
        . . . . . . . . . . . f 6 6 3 3 6 3 6 3 6 3 6 3 3 3 3 3 3 3 6 6 6 6 6 f . . . .
        . . . . . . . . . . . . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 6 f . . . . .
        . f . . . . . . . . . f f f 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 6 6 6 6 f . . . . . .
        f 3 f . . . . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6 6 f . . . . . . .
        f 3 3 f f . . . f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f f . . . . . . . .
        f 3 3 3 3 f . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        f 3 3 3 3 3 f f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        3 3 3 3 3 3 3 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . .
        6 6 6 3 3 6 6 f 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . .
        6 6 6 6 6 6 6 f 6 6 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . .
        f f f 6 6 6 f . f f 6 3 5 3 3 5 3 3 5 3 3 5 3 3 5 6 f f . . . . . . . . . . . .
        . . . f f f . . . . f 3 3 3 3 6 3 3 3 3 6 6 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 3 3 6 3 3 3 3 6 6 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 3 3 6 6 f 3 3 6 6 f f 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 6 6 6 6 f 6 6 6 6 f f 6 6 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . f 1 1 1 1 f 1 1 1 1 f f 1 1 1 1 f . . . . . . . . . . . . .
        . . . . . . . . . . . f f f f . f f f f . . f f f f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
    `,
    img`
        . . . . . . . . . . . . . f 5 f f 5 5 f f 5 f f 5 5 f f 5 f . . . . . . . . . .
        . . . . . . . . . . . . . f 5 f f 5 5 f f 5 f f 5 5 f f 5 f . . . . . . . . . .
        . . . . . . . . . . . . f 5 5 5 5 5 5 5 2 5 5 5 5 5 5 5 5 5 f . . . . . . . . .
        . . . . . . . . . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f f . . . . . . . . . .
        . . . . . . . . . . . . . f f 3 3 3 3 3 3 3 3 3 6 f f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 3 3 5 2 2 3 3 3 5 2 2 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 6 3 2 2 2 3 3 3 2 2 2 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . f 6 3 3 3 3 3 3 3 3 3 6 6 f . . . . . . . . . . . . .
        . . . . . . . . . . . . . . f 3 3 3 3 3 3 3 3 3 6 f . . . . . . . . . . . . . .
        . . . . . . . . . . . f f f f 3 3 f f f f f f f 3 f f f f . . . . . . . . . . .
        . . . . f f f f f f f b b b b b b b b b b b b b b b b b b f f f f f f f . . . .
        . . . f b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 b b b b b b b f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 1 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 2 2 5 5 5 5 2 2 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 2 2 2 2 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f . . .
        . . f f 3 3 3 3 3 3 3 e e e e e e e 5 5 5 5 e e e e e e e 3 3 3 3 3 3 3 f f . .
        . f 3 3 3 3 3 3 3 3 3 e e e e e e e 5 5 5 5 e e e e e e e 3 3 3 3 3 3 3 6 6 f .
        . f 3 3 3 3 3 3 3 3 3 6 3 3 3 3 3 3 6 6 6 6 3 3 3 3 3 3 6 3 3 3 3 3 3 3 6 6 f .
        . f 3 3 3 3 3 3 3 6 6 f 3 3 3 3 6 6 f f f f 3 3 3 3 6 6 f 3 3 3 3 3 3 3 6 6 f .
        . f 6 6 6 6 6 6 6 6 6 f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f 6 6 6 6 6 6 6 6 6 f .
        . f 6 6 6 6 6 6 6 6 6 f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f 6 6 6 6 6 6 6 6 6 f .
        . . f f f f f f f f f f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f f f f f f f f f f . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 3 3 3 3 6 6 f . . f 3 3 3 3 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 6 6 6 6 6 6 f . . f 6 6 6 6 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . f 6 6 6 6 6 6 f . . f 6 6 6 6 6 6 f . . . . . . . . . . .
        . . . . . . . . . . . . f f f f f f . . . . f f f f f f . . . . . . . . . . . .
    `,
    img`
        . . . . . . f f f . . . . . . . . . . . . . . .
        . . . . f f 3 3 3 f . . . . . . . . . . . . . .
        . . f f 3 3 3 3 3 6 2 . . . . . . . . . . . . .
        . f 3 3 3 3 6 6 6 6 f . . . . . . . . . . . . .
        . f 3 3 3 6 f f f f . . . . . . . . . . . . . .
        f 3 3 3 3 6 f . . . . . . . . . . . . . . . . .
        f 3 3 3 6 f . . . . . . . . . . . . . . . . . .
        f 3 3 3 6 f . . . . . . . . . . . . . . . . . .
        f 3 3 6 f . . . . . . . . . . . . . . . . . . f
        f 3 3 6 f . . . . . . . . . . . . . . . . . f 6
        f 3 3 3 f . . . . . . . . . . . . . . . . f 3 6
        f 3 3 3 6 f . . . . . . . . . . f f f f f 3 6 f
        f 6 3 3 3 f f f f f f f f f f f 3 3 3 3 3 3 6 f
        . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 f
        . f 3 3 3 3 6 3 3 3 6 3 3 6 3 3 6 3 3 2 5 3 3 6
        . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 6
        . . f 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 f f f
        . . f 6 3 3 3 3 3 3 3 3 3 3 3 3 3 3 6 6 f . . .
        . . . f 6 6 3 3 6 3 3 6 3 3 6 3 3 6 f f . . . .
        . . . . f f 3 6 f 3 6 f 3 6 f 3 6 f . . . . . .
        . . . . . f 6 f f 6 f f 6 f f 6 f . . . . . . .
        . . . . f 3 6 f 3 6 f 3 6 f 3 6 f . . . . . . .
        . . . . f 6 f f 6 f f 6 f f 6 f . . . . . . . .
        . . . . . f . . f . . f . . f . . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f . . . . . . . . . .
        . . . . . . . f 3 3 3 3 3 3 f . . . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . . .
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . . b .
        . . . . . . f 3 2 f 3 3 2 f 3 f . . . . . . b 1
        . . . . . . f 3 f f 3 3 f f 3 f . . . . . b . 1
        . . . . . . f 3 3 3 3 3 3 3 3 f . . . . . b 1 .
        . . . . . . f 3 3 3 3 f 3 3 3 f . . . . . b 1 .
        . . . . . . . f 3 3 3 3 3 3 f . . . . . b b 1 .
        . . . . . . . f 3 f f f f f f . . . . . b 1 . .
        . . . . . . . f f f 3 3 f f f f . . . . b 1 . .
        . . . . . . f 3 3 3 3 3 3 3 3 3 f . . b b 1 . .
        . . . . . f 3 3 f f 3 3 f f f f 3 f . b 1 . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 f 3 f . b 1 . . .
        . . . . f 3 3 f f f 3 3 f f f . f 3 f b 1 . . .
        . . . . f 3 f 3 3 3 3 3 3 3 3 f e e e e e . . .
        . . . f 3 3 f f f f 3 3 f f f . . f b 1 . . . .
        . . . f 3 f . . f f 3 3 f f . . . . f . . . . .
        . . . . f . . f 3 3 3 3 3 3 f . . . . . . . . .
        . . . . . . . . f f 3 f 3 f . . . . . . . . . .
        . . . . . . . . f 3 3 f 3 3 f . . . . . . . . .
        . . . . . . . . f 3 f . f 3 f . . . . . . . . .
        . . . . . . . f 3 3 f . f 3 3 f . . . . . . . .
        . . . . . . . f 3 f . . . f 3 f . . . . . . . .
    `,
    img`
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . . f f 3 3 3 3 3 3 3 3 f f . . . . . .
        . . . . . f 3 3 3 3 3 3 3 3 3 3 3 3 f . . . . .
        . . . . f 3 3 3 3 1 1 1 1 1 1 3 3 3 6 f . . . .
        . . . f 3 3 3 3 1 1 1 1 1 1 1 1 3 3 3 6 f . . .
        . . . f 3 3 3 1 1 1 1 1 1 1 1 1 1 2 3 6 f . . .
        . . f 3 3 3 2 1 1 1 1 1 1 1 1 1 2 1 3 6 6 f . .
        . . f 3 3 1 1 2 2 1 1 3 3 3 3 1 2 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 2 3 3 f f 3 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 f 1 f f 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 f f f f 3 1 1 1 6 6 f . .
        . . f 3 3 1 1 1 1 1 3 3 f f 3 3 1 1 1 6 6 f . .
        . . f 6 3 1 1 1 1 2 1 3 3 3 3 2 1 1 1 6 6 f . .
        . . f 6 3 3 1 2 2 1 1 1 1 1 1 1 2 2 3 6 6 f . .
        . . . f 6 3 2 1 1 1 1 1 1 1 1 1 1 3 2 6 f . . .
        . . . f 6 6 3 3 1 1 1 1 1 1 1 1 3 3 6 6 f . . .
        . . . . f 6 6 6 3 1 1 1 1 1 1 3 3 6 6 f f . . .
        . . . f 6 f 6 6 3 6 6 6 3 6 6 6 6 6 f f 6 f . .
        . . . f 6 f f f 3 6 6 6 3 6 6 6 6 f . f 6 f . .
        . . . f 6 f . f 6 f f f 6 f f f 6 f . f 6 f . .
        . . f 6 6 f . f 6 6 f 6 6 f . f 6 6 f 6 6 f . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
        . . f 6 f . . . f 6 f 6 f . . . f 6 f 6 f . . .
    `
    ]
    const PORT: Image[] = [
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f e e e e e e f f . . . . . . .
        . . . . . . f e e e e e e e e e e f . . . . . .
        . . . . . f e e e 4 e e e 4 e e e e f . . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e e e e e e e e e e e e f . . . .
        . . . . f e e e d e e e e e e d e e e f . . . .
        . . . . f e e e e e e d d d e e e d f . . . . .
        . . . . f e e e d d d d d d d d d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f d d d d 1 f d d d 2 1 d d b f . . . .
        . . . . f b b d d d d d d d d 2 d b b f . . . .
        . . . . . f f d d d d d b d d 2 b f f . . . . .
        . . . . . . f b d d d d d d d d 2 f . . . . . .
        . . . . . . . f b b d f f f b b f . . . . . . .
        . . . . . . f f f f d d d b f f f f . . . . . .
        . . . . . f 9 9 9 9 9 9 9 9 9 9 9 9 f . . . . .
        . . . . . f 9 9 9 9 b b b b 9 9 9 9 f . . . . .
        . . . f f 8 8 8 8 8 b b b b 8 8 8 8 8 f f . . .
        . . f 8 8 8 8 8 8 8 b b b b 8 8 8 8 8 8 8 f . .
        . f 8 8 8 8 8 8 8 8 b b b b 8 8 8 8 8 8 8 8 f .
        f c c c c c c c c c b b b b c c c c c c c c c f
    `,
    img`
        . . . . . . . . f a a a a a a f . . . . . . . .
        . . . . . . . f a a a a a a a 5 f . . . . . . .
        . . . . . . f a a a a a a a a a 5 f . . . . . .
        . . . . . f a a a a a a a a a a a a f . . . . .
        . . . . f a a a a a a a a a a a a a a f . . . .
        . . . f a a a a a a a a a a a a a a a a f . . .
        . . f a a a a a a a a a a a a a a a a a a f . .
        . f c c c c c c c c c c c c c c c c c c c c f .
        . f c c c c c c c c c c c c c c c c c c c c f .
        . . f f 4 4 4 4 4 4 4 d d d d d d 4 4 4 f f . .
        . . . f 4 4 4 4 4 4 4 d d d d d d 4 4 4 f . . .
        . . . f 4 4 4 d d 1 7 d d d 7 1 d 4 4 4 f . . .
        . . . f 4 4 4 d d 1 7 d d d 7 1 d 4 4 4 f . . .
        . . . f 4 4 4 d d d d d d d d d d 4 4 4 f . . .
        . . . f 4 4 4 d d d d d b d d d b 4 4 4 f . . .
        . . . f 4 4 4 d d d d d d d d d b 4 4 4 f . . .
        . . . f 4 4 4 4 d d d 2 2 2 d b 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 d d d b 4 4 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . .
        . . . f 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 4 f . . .
        . . . f f a a a a a 5 5 5 5 a a a a a f f . . .
        . . f a a a a a a a a 5 5 a a a a a a a a f . .
        . f a a a a a a a a a a a a a a a a a a a a f .
        f c c c c c c c c c c c c c c c c c c c c c c f
    `,
    img`
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f 1 1 1 1 1 1 f f . . . . . . .
        . . . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . . . .
        . . . . . f 1 1 1 1 1 1 1 1 1 1 1 1 f . . . . .
        . . . . f 1 1 1 1 1 e e e e 1 1 1 1 b f . . . .
        . . . . f 1 1 1 e e e e e e e e 1 1 1 f . . . .
        . . . f 1 1 1 e e e e e e e e e c 1 1 b f . . .
        . . . f 1 1 1 e e e e e e e e e e 1 1 b f . . .
        . . . f 1 1 e e e e e e e e e e e c 1 b f . . .
        . . . f 1 1 e e f f f e e e f f f e 1 b f . . .
        . . . f 1 e e e e e e e e e e e e e c b f . . .
        . . . f b e e e e 1 f e e e f 1 e e c b f . . .
        . . . . f e e e e 1 f e e e f 1 e e c f . . . .
        . . . . f c e e e e e e e e e e e e c f . . . .
        . . . . . f b e f f f f f f f f c b f . . . . .
        . . . . . . f f f f e e e e e f f f . . . . . .
        . . . . . . . f f f f 3 3 3 f f f . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . . . . f f f f f f f f . . . . . . . .
        . . . . . f f f 1 b 5 5 5 5 1 1 f f f . . . . .
        . . . f f 1 1 b 5 5 5 5 5 5 5 5 1 1 1 f f . . .
        . . f 1 1 1 1 1 5 5 5 5 5 5 5 5 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 b 5 5 5 5 1 1 1 1 1 1 1 b f .
        f b b b b b b b b b 5 5 5 5 b b b b b b b b b f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . f f f f f f . . . . . . . . .
        . . . . . . . f f b b b b b b f f . . . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . . f 1 d b b b b b b d d 1 f . . . . .
        . . . . . f d d d d d d d d d d d b f . . . . .
        . . . . . f d d 1 1 1 d d d 1 1 1 d f . . . . .
        . . . . f d d d d d d d d d d d d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f d d d d 1 f d d d f 1 d d b f . . . .
        . . . . f b b d d d d d d d d d d b b f . . . .
        . . . . . f f 1 1 1 1 1 1 1 1 1 1 f f . . . . .
        . . . . . . f 1 1 1 1 1 1 1 1 1 1 f . . . . . .
        . . . . . . . f 1 1 1 f f f 1 1 f . . . . . . .
        . . . . . . . f 1 1 1 1 1 1 1 1 f . . . . . . .
        . . . . . . . f 1 1 1 1 1 1 1 1 f . . . . . . .
        . . . . . f f f 1 1 1 1 1 1 1 1 f f f . . . . .
        . . . f f 7 7 7 7 1 1 1 1 1 1 7 7 7 7 f f . . .
        . . f 7 7 7 7 7 7 1 1 1 1 1 1 7 7 7 7 7 7 f . .
        . f 7 7 7 7 7 7 7 7 1 1 1 1 7 7 7 7 7 7 7 7 f .
        f 6 6 6 6 6 6 6 6 6 6 1 1 6 6 6 6 6 6 6 6 6 6 f
    `,
    img`
        . . . . . . . . . . . . . . . . . . . . . . . .
        . . . . . . . . . . f f f f . . . . . . . . . .
        . . . . . . . f f f f f f f f f f . . . . . . .
        . . . . . f f f f f f f 1 f f f f f f . . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . f f f f f f f f f f f f f f f f f f . . .
        . . f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f . .
        . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . .
        . . . . f f 4 f f 4 4 4 4 4 4 4 4 e f f . . . .
        . . . . . f 4 4 f f f f 4 4 f f f 4 f . . . . .
        . . . . f 4 4 4 4 4 4 f f f f f f 4 e f . . . .
        . . . . f 4 4 4 4 1 f 4 4 f f f f f e f . . . .
        . . . . f 4 4 4 4 1 f 4 4 f f f f f f . . . . .
        . . . . f e e 4 4 4 4 4 4 4 4 4 4 e e f . . . .
        . . . . . f f 4 4 e e e e e e 4 e f f . . . . .
        . . . . . . f e e e e e e e e e e f . . . . . .
        . . . . . . . f e e e f f f e e f . . . . . . .
        . . . . . . . . f e e e e e e f . . . . . . . .
        . . . . . . . . f f 1 1 1 1 f f . . . . . . . .
        . . . . . f f f 2 2 1 1 1 1 2 2 f f f . . . . .
        . . . f f 2 2 2 2 2 1 1 1 1 2 2 2 2 2 f f . . .
        . . f 2 2 2 2 2 2 2 1 1 1 1 2 2 2 2 2 2 2 f . .
        . f 2 2 2 2 2 2 2 2 1 1 1 1 2 2 2 2 2 2 2 2 f .
        f e e e e e e e e e 1 1 1 1 e e e e e e e e e f
    `,
    img`
        . f a f . . . . . . . . . . . . . . . . f a f .
        . . f a f f . . . . . . . . . . . . f f a f . .
        . . f a a a f . . . f f f f . . . f a a a f . .
        . . . f a a a f f f c c a c f f f a a a f . . .
        . . . f a a a f c c c c a c c c f a a a f . . .
        . . . . f a f c c c c c a c c c c f a f . . . .
        . . . . . f c c c c c c a c c c c f f . . . . .
        . . . . . f c c c c c c a c c c c c f . . . . .
        . . . . f c c c c c c c a c c c c c f . . . . .
        . . . . f c c c c c c c c c c c c c f . . . . .
        . . . . f c c f f f f f f f f f f c f . . . . .
        . . . . f c c f 2 5 f f f f 2 5 f c f . . . . .
        . . . . f c c f f f f f f f f f f c f . . . . .
        . . . . f c c c c c c c c c c c c c f . . . . .
        . . . . f a c c c c c c c c c c c f a f . . . .
        . . . f a a c c c f f f f f f c c f a a f . . .
        . . f a a a a f c c f c f c f c f a a a a f . .
        . f a a a a a f f f c c c c f f f a a a a a f .
        f a a a a a a a f f c c c c f f a a a a a a a f
        . f f f a a a a c c c c c c c c a a a a f f f .
        . . . f f c c c c c c c c c c c c c c f f . . .
        . . f c c c c c c c c c c c c c c c c c c f . .
        . f c c c c c c c c c c c c c c c c c c c f . .
        . f f f f f f f f f f f f f f f f f f f f f f .
    `,
    img`
        . . . . . . . . . f f 2 2 f f . . . . . . . . .
        . . . . . . . f f b b 2 2 b b f f . . . . . . .
        . . . . . . f b b b b 2 2 b b b b f . . . . . .
        . . . . . f b b b b b 2 2 b b b b b f . . . . .
        . . . . f b b b b b b b b b b b b b b f . . . .
        . . . . . f b b b b b b b b b b b b f . . . . .
        . . . . . . f b b b b b b b b b b f . . . . . .
        . . . . . . f 6 6 b b b b b b 6 6 f . . . . . .
        . . . . . f 6 6 6 6 6 6 6 6 6 6 6 c f . . . . .
        . . . . . f 6 6 f f f 6 6 6 f f f 6 f . . . . .
        . . . . f 6 6 6 6 6 6 6 6 6 6 6 6 6 c f . . . .
        . . . . f 6 6 6 6 1 2 6 6 6 2 1 6 6 c f . . . .
        . . . . f 6 6 6 6 1 2 6 6 6 2 1 6 6 c f . . . .
        . . . . f c c 6 6 6 6 6 6 6 6 6 6 c c f . . . .
        . . . . . f f 6 6 6 6 6 c 6 6 6 c f f . . . . .
        . . . . . . f c 6 1 6 6 6 6 6 1 c f . . . . . .
        . . . . . . . f c 1 6 f f f c 1 f . . . . . . .
        . . f f f f f f f f c c c c f f f f f f f f . .
        . f e e e e e e f f f f f f f f e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f e e e e e e b b b b b b b b e e e e e e f .
        . f b b b b b b b b b b b b b b b b b b b b f .
        f c c c c c c c c c c c c c c c c c c c c c c f
    `,
    img`
        . . . . . . . . . . f 5 5 f . . . . . . . . . .
        . . . . . . . . . f 5 5 6 5 f . . . . . . . . .
        . . . . . f f f f 5 5 5 5 5 5 f f f f . . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f f 5 5 5 5 5 5 5 5 5 5 5 5 f f . . . .
        . . . . f f f 4 4 4 4 4 4 4 4 4 4 f f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 e f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 4 4 4 1 6 4 4 4 6 1 4 4 f f . . . .
        . . . . f f 4 4 4 1 6 4 4 4 6 1 4 4 f f . . . .
        . . . . f f 4 4 4 4 4 4 4 4 4 4 4 4 f f . . . .
        . . . . f f 5 4 4 4 4 4 e 4 4 4 e 5 f f . . . .
        . . . . f f f 4 4 4 4 4 4 4 4 4 e f f f . . . .
        . . . . f f f f 4 4 4 2 2 2 4 e f f f f . . . .
        . . . . f f f f f f 4 4 4 e f f f f f f . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . . f f f f f f f f f f f f f f f f . . . .
        . . . f f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f f . . .
        . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . .
        . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f .
        f e e e e e e e e e e e e e e e e e e e e e e f
    `,
    img`
        . f 1 f . . . . . f f f f f f . . . . . f 1 f .
        . . f 1 f . . f f 5 5 5 5 5 5 f f . . f 1 f . .
        . . . f 1 f f 5 5 5 5 5 5 5 5 5 5 f f 1 f . . .
        . . . f b b b b b b b b b b b b b b b b f . . .
        . . . f b b b b b b b b b b b b b b b b f . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . f 5 5 d d 5 5 5 5 5 5 d d 5 5 f . . . .
        . . . . f 5 5 d 5 5 5 d d d 5 5 5 5 5 f . . . .
        . . . . f 5 5 d d d d d d d d d d 5 5 f . . . .
        . . . . f 5 5 d d 1 8 d d d 8 1 d 5 5 f . . . .
        . . . . f 5 5 d d 1 8 d d d 8 1 d 5 5 f . . . .
        . . . . f 5 5 5 5 5 5 5 5 5 5 5 5 5 5 f . . . .
        . . . . . f f 5 5 5 5 5 5 5 5 5 5 f f . . . . .
        . . . . . . f 5 5 5 5 5 5 5 5 5 5 f . . . . . .
        . . . . . . . f 5 5 2 2 2 2 2 5 f . . . . . . .
        . . . f f f f f 5 5 5 5 5 5 5 5 f f f f f . . .
        . . f e e e e e 5 5 5 5 5 5 5 5 e e e e e f . .
        . . f e e e e e e e 5 5 5 5 e e e e e e e f . .
        . . f e e e e e e e e e e e e e e e e e e f . .
        . . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f . .
        . f 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 f .
        f b b b b b b b b b b b b b b b b b b b b b b f
    `
    ]
    const HERO_B: Image[] = [
    img`
        . . . . . f f f f 2 f . . .
        f . . . f 9 9 9 2 f . . . .
        1 f . f 9 9 9 9 9 9 f . . .
        b 1 f f b b b b b b b f . .
        b 1 f . f d d 9 9 9 f . . .
        f b f f d d d 9 9 9 f . . .
        f b 1 f f 9 9 9 9 f f . . .
        f b 1 f 8 8 8 8 8 8 c f f .
        . f b 1 8 8 8 8 8 8 c 2 2 f
        f 5 5 5 5 8 8 8 8 8 c 2 2 f
        . f b b b 8 8 8 8 8 c 2 2 f
        . f b b b 8 8 8 8 8 c 2 2 f
        . . f f e e e e e e e 2 2 f
        . . . f 8 8 8 8 8 8 c 2 2 f
        . . . f 8 8 8 c 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c 2 2 f
        . . . f 8 8 c f 8 8 c f f .
        . . . f c c c f c c c f . .
        . . . . f f f . f f f . . .
    `,
    img`
        . . . . . f a a a f . . . .
        . . . . f a a a a a f . . .
        . f f f a a a a a a c f . .
        f 5 5 c c c c c c c c c f .
        5 5 1 5 d d d d d d f f . .
        f 5 5 f d 7 d d d 4 4 f . .
        . f e f d d d d d 4 4 f . .
        . f e f 4 d d d d 4 4 f . .
        . f e f a a a a c 4 4 f . .
        . f e f a a a a a 4 4 f . .
        . f e d d a a a a a c f . .
        . f e d d a a a a a c f . .
        . f e f a a a a a a c f . .
        . f e a 5 5 5 5 5 5 5 5 f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e a a a a a a a a c f .
        . f e c c c c c c c c c f .
        . f e f f f f f f f f f . .
    `,
    img`
        . . . . . . . . . . . . . .
        . . . . . f f f f . . . . .
        . . . . f 1 1 1 1 f . . . .
        . . . f 1 1 1 1 1 b f . . .
        f f f f e e e e 1 b f . . .
        5 5 5 f e f e e 1 b f . . .
        5 b 5 f e e e e 1 b f . . .
        5 5 5 f f f f 1 1 f f . . .
        f 5 f f 1 1 1 1 1 1 b f . .
        f 5 f f 1 1 b 5 5 1 b f . .
        f 5 f f 1 1 b 5 5 1 b f . .
        f 5 e e b 5 5 5 5 5 5 f . .
        f 5 e e 1 5 5 5 5 5 5 f . .
        f 5 f 1 1 1 b 5 5 1 1 b f .
        f 5 f 1 1 1 b 5 5 1 1 b f .
        f 5 f 1 1 1 1 5 5 1 1 b f .
        f 5 f 1 1 1 1 1 1 1 1 b f .
        f 5 f 1 1 1 1 1 1 1 1 b f .
        f 5 f b b b b b b b b b f .
        . f . f f f f f f f f f . .
    `
    ]
    const TILE_ART: Image[] = [
    img`
        8 8 8 8 8 8 8 8
        8 8 8 8 8 8 8 8
        8 9 9 8 8 8 8 8
        8 8 8 9 9 8 8 8
        8 8 8 8 8 8 8 8
        8 8 8 8 8 9 9 8
        8 8 8 8 8 8 8 9
        8 8 8 8 8 8 8 8
    `,
    img`
        7 7 7 7 7 7 7 7
        7 7 7 6 7 7 7 7
        7 7 6 6 6 7 7 7
        7 7 7 7 7 7 7 7
        7 7 7 7 7 7 6 7
        7 6 7 7 7 7 7 7
        6 6 7 7 7 7 7 7
        7 7 7 7 7 7 7 7
    `,
    img`
        7 7 6 6 6 6 7 7
        7 6 6 1 1 6 6 7
        6 6 6 6 6 6 6 6
        6 6 6 6 6 6 6 6
        7 6 6 6 6 6 6 7
        7 7 6 6 6 6 7 7
        7 7 7 e e 7 7 7
        7 7 7 e e 7 7 7
    `,
    img`
        7 7 7 b b 7 7 7
        7 7 b 1 1 b 7 7
        7 b b 1 b b d 7
        7 b b b b b d 7
        b b b b b b d d
        b b b b b d d e
        b b b b d d e e
        e e e e e e e e
    `,
    img`
        d d d d d d d d
        d d d d e d d d
        d e d d d d d d
        d d d d d d d d
        d d d d d d d e
        d d d e d d d d
        d d d d d d d d
        e d d d d d d d
    `,
    img`
        8 8 8 8 8 8 8 8
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
        e d e e d e e d
        e e e e e e e e
    `,
    img`
        7 7 7 2 2 7 7 7
        7 7 2 2 2 2 7 7
        7 2 2 2 2 2 2 7
        2 2 2 2 2 2 2 f
        7 d d 5 d d d 7
        7 d 5 5 e d d 7
        7 d d e e d d 7
        7 7 7 7 7 7 7 7
    `,
    img`
        7 7 7 b b 7 7 7
        7 7 b b b b 7 7
        7 b b f f b b 7
        7 b f f f c b 7
        b b f f f b c b
        b b f f f c b c
        b c f f f c c c
        c c c c c c c c
    `,
    img`
        7 7 7 c c 7 7 7
        7 7 c c c c 7 7
        7 7 c 5 c c 7 7
        7 7 c c c c 7 7
        7 7 c c a c 7 7
        7 c c c c c c 7
        7 c c 5 5 c c 7
        c c c c c c c c
    `,
    img`
        8 8 8 8 8 8 8 8
        e e e e e e e e
        e d e e e e d e
        e e e e e e e e
        8 e 8 8 8 8 e 8
        8 e 8 8 8 8 e 8
        8 8 8 8 8 8 8 8
        8 8 8 8 8 8 8 8
    `,
    img`
        d d d d d d d d
        d d d 4 d d d d
        d d d d d d d d
        d 4 d d d d d d
        d d d d d d d 4
        d d d d d d d d
        d d d d 4 d d d
        d d d d d d d d
    `,
    img`
        1 1 1 1 1 1 1 1
        1 1 1 9 1 1 1 1
        1 1 1 1 1 1 1 1
        1 1 1 1 1 9 1 1
        1 9 1 1 1 1 1 1
        1 1 1 1 1 1 1 1
        1 1 1 1 1 1 9 1
        1 1 1 1 1 1 1 1
    `,
    img`
        d 7 7 d 7 7 d d
        7 7 7 7 7 7 7 d
        d 7 e 7 7 e 7 d
        d d d 7 d d d d
        d d d e e d d d
        d d d e e d d d
        d d e e e e d d
        d d d d d d d d
    `,
    img`
        1 1 1 6 6 1 1 1
        1 1 6 6 6 6 1 1
        1 6 6 6 6 6 6 1
        1 1 6 6 6 6 1 1
        1 6 6 6 6 6 6 1
        6 6 6 6 6 6 6 6
        1 1 1 e e 1 1 1
        1 1 1 e e 1 1 1
    `
    ]
    const HERO_MAP = img`
        . . e e e e . .
        . e e d d e e .
        . e d f d f e .
        . . d d d d . .
        . 2 8 9 9 8 9 2
        . 2 8 9 9 8 8 2
        . . 8 . . 8 . .
        . f f . . f f .
    `

    // ---- story ----
    // speakers: 0 ARIN 1 LYRA 2 BRAM 3 ELDER 4 CAPTAIN 5 VOID KING 6 MORG 7 NEFRA 8 SKALD
    const NAMES = ["ARIN", "LYRA", "BRAM", "ELDER ALM", "CAPT. REY", "VOID KING", "GEN. MORG", "QUEEN NEFRA", "SKALD"]
    const F_INTRO = 1
    const F_CAPT = 2
    const F_SEEN = 4            // << isle: first landing on each island
    const F_MORG = 128
    const F_MET = 256           // << isle: first talk in each town

    class Hero {
        idx: number; lv: number; exp: number; hp: number; maxhp: number; mp: number; maxmp: number
        atk: number; def: number; mag: number; spd: number; atb: number; defend: boolean; flash: number
        status: number; sleepT: number
        constructor(i: number) {
            this.idx = i; this.lv = 1; this.exp = 0
            this.maxhp = H_HP[i]; this.hp = this.maxhp; this.maxmp = H_MP[i]; this.mp = this.maxmp
            this.atk = H_ATK[i]; this.def = H_DEF[i]; this.mag = H_MAG[i]; this.spd = H_SPD[i]
            this.atb = Math.random() * 50; this.defend = false; this.flash = 0; this.status = 0; this.sleepT = 0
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
    const M_SAIL = 7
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
    let heroImg: Image[] = []
    let nightPal: Buffer = null
    let party: Hero[] = []
    let inn: number[] = []              // snapshot taken at the inn: restore on defeat
    let items: number[] = [3, 1, 1, 1]
    let gold = 60
    let foes: Foe[] = []
    let clock: OS.Clock = null
    let mode = M_MAP
    // world
    let isle = 0
    let crystals = 0
    let wTier = 0
    let aTier = 0
    let tod = 10                        // time of day in steps (0..119): night is 70..109
    let palNight = false
    let mx = 9
    let my = 14
    let moveDir = -1
    let moveP = 0
    let steps = 15
    let msg = ""
    let msgT = 0
    let camX = 0
    let camY = 0
    // town / sail
    let townSel = 0
    let shop = false
    let sailSel = 0
    // dungeon
    let dFloor = 0
    let dFloors = 0
    // battle
    let bstate = B_TIME
    let bKind = 0                       // 0 field, 1.. dungeon of island bKind-1
    let bBoss = false
    let actor = -1
    let cmdSel = 0
    let subSel = 0
    let subList: number[] = []
    let pendType = 0                    // 0 attack, 1 spell, 2 item
    let pendId = 0
    let tSide = 0
    let tIdx = 0
    let animT = 0
    let animSide = 0
    let animWho = 0
    let animFx = 0                      // 0 slash 1 fire 2 ice 3 bolt 4 heal 5 dark 6 quake 7 flare
    let animTargets = 0
    let winLines: string[] = []
    let ready: number[] = []
    const popX: number[] = []
    const popY: number[] = []
    const popS: string[] = []
    const popC: number[] = []
    const popT: number[] = []
    let best = 0
    let isNew = false
    let animClock = 0
    let flags = 0                       // story progress bits (F_*)
    let faces: Image[] = []
    let foeImg: Image[] = []            // per battle: recoloured sprite + white flash copy
    let foeFl: Image[] = []
    let bgImg: Image = null             // per battle: pre-rendered backdrop
    let bMorg = false
    let gotCrys = false

    // ---------- art ----------
    function buildArt() {
        tileImg = TILE_ART
        heroMap = HERO_MAP
        heroImg = HERO_B
        faces = PORT
        bgImg = image.create(160, 78)
        // night palette: everything but the text colours slides towards deep blue
        nightPal = Buffer.create(48)
        for (let i = 0; i < 48; i++) {
            const c = Math.idiv(i, 3)
            const v = DAY[i]
            if (c == 1 || c == 5 || c == 15 || c == 9) { nightPal[i] = v; continue }
            const tgt = i % 3 == 2 ? 90 : 20
            nightPal[i] = Math.floor(v + (tgt - v) * 0.5)
        }
        for (let i = 0; i < 10; i++) { popX.push(0); popY.push(0); popS.push(""); popC.push(1); popT.push(9) }
    }

    function tileAt(x: number, y: number): number {
        if (x < 0 || y < 0 || x >= MW || y >= MH) return 0
        return TILECH.indexOf(MAPS[isle].charAt(y * MW + x))
    }
    function walkable(t: number): boolean { return t != 0 && t != 3 }
    function isNight(): boolean { return tod >= 70 && tod < 110 }
    function findTile(t: number): number {
        const ch = TILECH.charAt(t)
        return MAPS[isle].indexOf(ch)
    }
    function placeAtDock() {
        const i = findTile(9)
        mx = i % MW
        my = Math.idiv(i, MW) - 1
        if (!walkable(tileAt(mx, my))) my++
    }
    function refreshPal() {
        palNight = isNight()
        OS.palette(palNight ? nightPal : DAY)
    }
    // story scene: dialogue in day colours over the frozen screen, then back to the time of day
    function story(lines: string[], done: () => void) {
        OS.story(lines, NAMES, faces, [8, 9, 1, 8], done, DAY)
    }
    function applyTime() {
        const n = isNight()
        if (n == palNight) return
        palNight = n
        OS.palette(n ? nightPal : DAY)
        say(n ? "NIGHT FALLS... MONSTERS GROW BOLD" : "THE SUN RISES", 2)
    }

    // ---------- party ----------
    function expNeed(lv: number): number { return lv * lv * 10 + 10 }
    function atkOf(h: Hero): number { return h.atk + W_ATK[wTier] }
    function defOf(h: Hero): number { return h.def + A_DEF[aTier] }
    function levelUp(h: Hero) {
        const i = h.idx
        h.lv++
        h.maxhp += G_HP[i] + randint(0, 3); h.maxmp += G_MP[i]
        h.atk += G_ATK[i]; h.def += G_DEF[i]; h.mag += G_MAG[i]; h.spd += h.lv % 2
        h.hp = h.maxhp
        h.mp = h.maxmp
    }
    // full state as numbers: used for inn snapshots and for SAVE GAME
    function stateArr(): number[] {
        const a: number[] = []
        for (const h of party) { a.push(h.lv); a.push(h.exp); a.push(h.maxhp); a.push(h.maxmp); a.push(h.atk); a.push(h.def); a.push(h.mag); a.push(h.spd) }
        a.push(gold); a.push(items[0]); a.push(items[1]); a.push(items[2]); a.push(items[3])
        a.push(isle); a.push(mx); a.push(my); a.push(crystals); a.push(wTier); a.push(aTier); a.push(tod)
        a.push(flags)
        return a
    }
    function loadArr(a: number[]) {
        let k = 0
        for (const h of party) {
            h.lv = a[k++]; h.exp = a[k++]; h.maxhp = a[k++]; h.maxmp = a[k++]
            h.atk = a[k++]; h.def = a[k++]; h.mag = a[k++]; h.spd = a[k++]
            h.hp = h.maxhp; h.mp = h.maxmp; h.status = 0
        }
        gold = a[k++]; items[0] = a[k++]; items[1] = a[k++]; items[2] = a[k++]; items[3] = a[k++]
        isle = a[k++]; mx = a[k++]; my = a[k++]; crystals = a[k++]; wTier = a[k++]; aTier = a[k++]; tod = a[k++]
        if (k < a.length) flags = a[k++]
        else {
            // a save from before the story: mark what the party has already seen
            flags = F_INTRO | F_CAPT | F_MET | F_SEEN
            for (let i = 1; i <= crystals; i++) flags |= (F_SEEN << i) | (F_MET << i)
        }
        mode = M_MAP; moveDir = -1
        palNight = !isNight()
        applyTime()
    }
    function totalExp(): number { let s = 0; for (const h of party) s += h.exp + h.lv * 20; return s }

    function newGame(st: number[]) {
        party = [new Hero(0), new Hero(1), new Hero(2)]
        items = [3, 1, 1, 1]
        gold = 60
        crystals = 0; wTier = 0; aTier = 0; tod = 10; isle = 0
        mx = 9; my = 14; moveDir = -1
        steps = 15
        mode = M_MAP
        isNew = false
        best = OS.hiScore(10)
        palNight = true
        flags = 0
        if (st && st.length >= 36) loadArr(st)
        else {
            applyTime()
            flags = F_INTRO | F_SEEN | F_MET
            story([
                "3:ARIN! LYRA! BRAM! THANK THE STARS YOU CAME.",
                "3:LAST NIGHT THE SKY TORE OPEN ABOVE THE SEA. THE VOID KING HAS RETURNED.",
                "0:THE VOID KING? THAT'S A STORY FOR SCARING CHILDREN, ELDER.",
                "3:A STORY WITH TEETH. HIS SHADOW IS EATING THE LIGHT OF THE CRYSTALS.",
                "2:THEN WE FIND THEM BEFORE HE DOES. WHERE DO WE BEGIN?",
                "3:THE EARTH CRYSTAL LIES IN THE CAVE TO THE NORTH-EAST, PAST THE FOREST.",
                "0:COME ON, YOU TWO. LET'S GO BE HEROES."
            ], function () { say("FIND THE CAVE (NORTH-EAST)", 3) })
        }
        inn = stateArr()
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
        tod = (tod + 1) % 120
        applyTime()
        if (t == 6) { mode = M_TOWN; townSel = 0; shop = false; return }
        if (t == 7) { enterDungeon(); return }
        if (t == 8) { enterDungeon(); return }
        if (t == 9) {
            if (crystals == 0) { say("THE SHIP SAILS WHEN YOU HOLD A CRYSTAL", 2.5); my--; return }
            mode = M_SAIL
            sailSel = isle == 0 ? 1 : 0
            if (!(flags & F_CAPT)) {
                flags |= F_CAPT
                story([
                    "4:AHOY! CAPTAIN REY OF THE SEA-LARK. THE ELDER PAID YOUR PASSAGE.",
                    "4:I'LL SAIL TO ANY ISLE YOU HOLD A CRYSTAL FOR. THE SEA KNOWS WHO'S WORTHY."
                ], null)
            }
            return
        }
        if (t != 5) {
            steps -= (t == 2 || t == 12 || t == 13 ? 2 : 1) * (isNight() ? 1.5 : 1)
            if (steps <= 0) {
                steps = randint(12, 24)
                const base = isle * 10 + (isle < 3 && isNight() ? 3 : 0)
                const n = randint(1, isle == 0 ? 2 : 3)
                const g: number[] = []
                for (let i = 0; i < n; i++) g.push(base + randint(0, 2))
                startBattle(g, 0, false)
            }
        }
    }

    function enterDungeon() {
        dFloor = 0
        dFloors = DFLOORS[isle]
        mode = M_DUNGEON
    }
    // what the villain says before each guardian
    function bossLines(): string[] {
        if (isle == 0) return [
            "5:(A VOICE ECHOES) SO THE ELDER SENDS CHILDREN TO DO A KING'S WORK.",
            "5:MY WYRM WILL MAKE A MEAL OF YOU. LEAVE THE CRYSTAL TO ME.",
            "1:THEN LET'S GIVE HIM A SHOW. ARIN, UP FRONT!"]
        if (isle == 1) return [
            "5:THE SUN CRYSTAL FEEDS MY TITAN. EVERY STEP YOU TAKE IS IN ITS SHADOW.",
            "2:SHADOWS FADE AT NOON, KING. AND WE BROUGHT THE SUN."
]
        if (isle == 2) return [
            "5:CLEVER LITTLE HEROES. YOU BRING ME THE CRYSTALS ONE BY ONE.",
            "1:BRING THEM TO HIM? WHAT DOES HE MEAN?",
            "5:EVERY CRYSTAL YOU WAKE CALLS OUT TO ME. NOW, DRAKE - FREEZE THEM.",
            "0:IT DOESN'T MATTER WHAT HE WANTS. WE FINISH THIS!"]
        return [
            "5:AT LAST. THREE CRYSTALS, CARRIED TO ME BY THE ONLY HANDS THAT COULD WAKE THEM.",
            "1:YOU NEEDED US. YOU COULDN'T TOUCH THEM YOURSELF.",
            "5:WITH THEIR LIGHT I WILL OPEN THE HOLLOW, AND THIS WORLD WILL SLEEP IN DARKNESS.",
            "0:NOT WHILE WE STAND. LYRA, BRAM - TOGETHER!"]
    }
    function dungeonBattle() {
        dFloor++
        if (isle == 3 && dFloor == 4 && !(flags & F_MORG)) {
            story([
                "6:HALT! GENERAL MORG GUARDS THESE STAIRS. NONE PASS.",
                "0:WE'VE COME TOO FAR TO TURN BACK NOW.",
                "6:THE KING PROMISED MY PEOPLE A NEW SUN. YOU WILL NOT TAKE IT FROM US!",
                "2:HE TRULY BELIEVES IT... HE'S BEEN LIED TO."
            ], function () { startBattle([34], isle + 1, false); bMorg = true })
            return
        }
        if (dFloor >= dFloors) {
            const k = isle == 3 ? 33 : isle * 10 + 9
            if (isle < 3 && crystals > isle) { startBattle([k], isle + 1, true); return }
            story(bossLines(), function () { startBattle([k], isle + 1, true) })
            return
        }
        const base = isle == 3 ? 30 : isle * 10 + 6
        const g: number[] = []
        const n = randint(2, 3)
        for (let i = 0; i < n; i++) g.push(base + randint(0, 2))
        startBattle(g, isle + 1, false)
    }

    // ---------- battle ----------
    // shade colour for each body colour (sprites are drawn with body 3 / shade 6 and recoloured)
    const SHADE = hex`000b0e0a0e04080608080c0c0f0b0c0c`
    function startBattle(group: number[], kind: number, boss: boolean) {
        foes = []
        foeImg = []
        foeFl = []
        bMorg = false
        const n = group.length
        for (let i = 0; i < n; i++) {
            const k = group[i]
            const fk = OS.rd(F_KIND, k)
            const huge = k >= 34                       // MORG and THE HOLLOW: sprite drawn at double size
            const big = fk == 7 || fk == 8
            foes.push(new Foe(k, huge ? 14 : (big ? 14 : 8 + (i % 2) * 24), huge ? 18 : (big ? 30 : 4 + i * 25)))
            // recolour the kind's sprite for this monster, and make its white hit-flash copy
            const c = OS.rd(F_COL, k)
            let im = FOE_ART[fk].clone()
            im.replace(6, SHADE[c])
            im.replace(3, c)
            if (huge) im = im.doubled()
            const fl = im.clone()
            for (let col = 2; col < 16; col++) fl.replace(col, 1)
            foeImg.push(im)
            foeFl.push(fl)
        }
        buildBattleBg(kind)
        for (const h of party) { h.atb = Math.random() * 40; h.defend = false; h.sleepT = 0; if (h.status == 2) h.status = 0 }
        bKind = kind
        bBoss = boss
        bstate = B_TIME
        ready = []
        actor = -1
        mode = M_BATTLE
        music.siren.play()
    }

    // ---------- battle backdrop, drawn once per battle ----------
    let bgSeed = 1
    function brnd(n: number): number {
        bgSeed = (bgSeed * 1103515245 + 12345) & 0x7fffffff
        return (bgSeed >> 8) % n
    }
    function buildBattleBg(kind: number) {
        const b = bgImg
        bgSeed = isle * 97 + kind * 13 + 5
        if (kind == 0) {
            const night = isNight()
            // sky: two colours dithered into each other
            const top = isle == 3 ? 12 : 8
            const low = isle == 3 ? 10 : 9
            b.fill(low)
            b.fillRect(0, 0, 160, 16, top)
            for (let y = 16; y < 32; y++) for (let x = (y % 2); x < 160; x += 2 + ((y - 16) >> 2)) b.setPixel(x, y, top)
            if (night || isle == 3) {
                for (let k = 0; k < 24; k++) b.setPixel(brnd(160), brnd(34), 1)
                b.fillCircle(132, 11, 6, 1); b.fillCircle(135, 9, 5, top)
            } else {
                b.fillCircle(132, 11, 6, 5); b.fillCircle(132, 11, 4, 1)
                for (let k = 0; k < 3; k++) { const cx = 20 + k * 50 + brnd(10); b.fillRect(cx, 8 + k * 4, 22, 4, 1); b.fillRect(cx + 4, 6 + k * 4, 12, 3, 1) }
            }
            // far mountains / dunes
            const far = isle == 1 ? 4 : (isle == 2 ? 11 : 12)
            for (let x = 0; x < 160; x++) {
                const h = Math.floor(10 + Math.sin(x * 0.07 + isle) * 5 + Math.sin(x * 0.19) * 3)
                b.fillRect(x, 46 - h, 1, h + 4, far)
                if (isle == 2 && h > 13) b.setPixel(x, 46 - h, 1)
            }
            // near features
            if (isle == 0) for (let k = 0; k < 12; k++) { const x = k * 14 + brnd(6); b.fillRect(x + 4, 42, 2, 8, 14); b.fillCircle(x + 5, 39, 5, 6); b.fillCircle(x + 4, 38, 3, 7) }
            else if (isle == 1) { for (let k = 0; k < 2; k++) { const x = 30 + k * 70; for (let r = 0; r < 14; r++) b.fillRect(x - r, 34 + r, r * 2 + 1, 1, r % 4 == 3 ? 4 : 5) } }
            else if (isle == 2) for (let k = 0; k < 14; k++) { const x = k * 12 + brnd(5); for (let r = 0; r < 9; r++) b.fillRect(x - (r >> 1), 37 + r, r + 1, 1, r % 3 == 2 ? 1 : 6); b.fillRect(x, 46, 1, 4, 14) }
            else for (let k = 0; k < 5; k++) { const x = 10 + k * 34; const y = 12 + brnd(20); b.fillRect(x, y, 14, 4, 10); b.fillRect(x + 3, y + 4, 8, 3, 12) }
            // ground with perspective lines and texture
            const g = isle == 0 ? 7 : (isle == 1 ? 13 : (isle == 2 ? 1 : 12))
            const gd = isle == 0 ? 6 : (isle == 1 ? 4 : (isle == 2 ? 9 : 10))
            b.fillRect(0, 50, 160, 28, g)
            for (let k = 0; k < 5; k++) b.fillRect(0, 51 + k * k + k * 2, 160, 1, gd)
            for (let k = 0; k < 9; k++) b.drawLine(80 + (k - 4) * 6, 50, 80 + (k - 4) * 40, 78, gd)
            for (let k = 0; k < 40; k++) { const x = brnd(160); const y = 52 + brnd(26); b.setPixel(x, y, gd); b.setPixel(x + 1, y - 1, gd) }
        } else {
            const d = kind - 1
            const wall = d == 0 ? 14 : (d == 1 ? 4 : (d == 2 ? 9 : 10))
            const dark = d == 0 ? 15 : (d == 1 ? 14 : (d == 2 ? 8 : 12))
            const lit = d == 2 ? 1 : (d == 1 ? 5 : 13)
            b.fill(dark)
            // brick wall
            for (let y = 2; y < 48; y += 6) for (let x = -((y >> 1) % 2) * 8; x < 160; x += 16) {
                b.fillRect(x + 1, y, 14, 5, wall)
                b.fillRect(x + 1, y, 14, 1, lit)
            }
            // pillars
            for (let k = 0; k < 4; k++) {
                const x = 10 + k * 44
                b.fillRect(x, 0, 12, 50, dark); b.fillRect(x + 1, 0, 10, 50, wall)
                b.fillRect(x + 2, 0, 2, 50, lit); b.fillRect(x + 9, 0, 2, 50, dark)
                b.fillRect(x - 1, 44, 14, 6, lit); b.fillRect(x - 1, 48, 14, 2, dark)
            }
            // floor tiles in perspective
            b.fillRect(0, 50, 160, 28, wall)
            for (let k = 0; k < 5; k++) b.fillRect(0, 51 + k * k + k * 2, 160, 1, dark)
            for (let k = 0; k < 11; k++) b.drawLine(80 + (k - 5) * 8, 50, 80 + (k - 5) * 34, 78, dark)
        }
    }

    function aliveFoes(): number { let n = 0; for (const f of foes) if (f.hp > 0) n++; return n }
    function aliveHeroes(): number { let n = 0; for (const h of party) if (h.hp > 0) n++; return n }

    function pop(x: number, y: number, s: string, c: number) {
        let k = 0
        for (let i = 0; i < popT.length; i++) if (popT[i] > popT[k]) k = i
        popX[k] = x; popY[k] = y; popS[k] = s; popC[k] = c; popT[k] = -0.25
    }
    function heroX(i: number): number { return 120 + i * 12 }
    function heroY(i: number): number { return 8 + i * 23 }

    function physDmg(atk: number, def: number, mult: number): number {
        return Math.max(1, Math.floor((atk * 2 - def) * mult * (0.85 + Math.random() * 0.3)))
    }

    function hitFoe(h: Hero, i: number, mult: number) {
        const f = foes[i]
        const d = physDmg(atkOf(h), OS.rd(F_DEF, f.k), mult)
        f.hp = Math.max(0, f.hp - d)
        f.flash = 0.5
        pop(fcx(i), f.y, "" + d, 1)
        animTargets |= 1 << (4 + i)
    }

    function heroAct(hi: number) {
        const h = party[hi]
        animSide = 0
        animWho = hi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        if (pendType == 0 || (pendType == 1 && pendId <= 1)) {
            animFx = 0
            if (pendType == 1) h.mp -= OS.rd(S_MP, pendId)
            if (pendType == 1 && pendId == 1) {
                for (let i = 0; i < foes.length; i++) if (foes[i].hp > 0) hitFoe(h, i, 1.2)
            } else {
                let i = tIdx
                if (foes[i].hp <= 0) { i = -1; for (let k = 0; k < foes.length; k++) if (foes[k].hp > 0) { i = k; break } }
                if (i < 0) return
                hitFoe(h, i, pendType == 1 ? 2 : 1)
            }
        } else if (pendType == 1) {
            const s = pendId
            const tg = OS.rd(S_TGT, s)
            h.mp -= OS.rd(S_MP, s)
            const el = OS.rd(S_EL, s)
            animFx = s == 6 ? 7 : (el == 1 ? 1 : (el == 2 ? 2 : (el == 3 ? 3 : (el == 4 ? 6 : 4))))
            if (tg == 0 || tg == 1) {
                for (let i = 0; i < foes.length; i++) {
                    const f = foes[i]
                    if (f.hp <= 0) continue
                    if (tg == 0 && i != tIdx) continue
                    const weak = el > 0 && OS.rd(F_WEAK, f.k) == el
                    const d = Math.max(1, Math.floor((OS.rd(S_POW, s) + h.mag * 2.2) * (weak ? 2 : 1) * (0.9 + Math.random() * 0.2) - OS.rd(F_DEF, f.k) / 2))
                    f.hp = Math.max(0, f.hp - d)
                    f.flash = 0.5
                    pop(fcx(i), f.y, "" + d, weak ? 5 : 1)
                    animTargets |= 1 << (4 + i)
                }
            } else {
                for (let i = 0; i < 3; i++) {
                    const a = party[i]
                    if (tg == 3 ? a.hp <= 0 : i != tIdx) continue
                    if (tg == 4) {
                        if (a.hp > 0) continue
                        a.hp = Math.floor(a.maxhp / 2)
                        a.status = 0
                        pop(heroX(i), heroY(i), "LIFE", 7)
                    } else if (a.hp <= 0) continue
                    else if (tg == 5) { a.status = 0; a.sleepT = 0; pop(heroX(i), heroY(i), "PURE", 7) }
                    else if (tg == 6) { a.atb = 100; if (ready.indexOf(i) < 0 && i != hi) ready.push(i); pop(heroX(i), heroY(i), "HASTE", 9) }
                    else {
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
            else if (it == 2 && a.hp <= 0) { a.hp = Math.floor(a.maxhp / 2); a.status = 0; pop(heroX(tIdx), heroY(tIdx), "LIFE", 7) }
            else if (it == 3 && a.hp > 0) { a.status = 0; a.sleepT = 0; pop(heroX(tIdx), heroY(tIdx), "CURED", 7) }
        }
        h.atb = 0
        OS.blip(animFx == 0 ? 200 : 700, 40)
    }

    function afflict(h: Hero, f: Foe) {
        const st = OS.rd(F_STAT, f.k)
        if (st > 0 && h.status == 0 && h.hp > 0 && Math.random() < 0.3) {
            h.status = st
            if (st == 2) h.sleepT = 4
            pop(heroX(party.indexOf(h)), heroY(party.indexOf(h)) + 8, st == 1 ? "POISON" : "SLEEP", st == 1 ? 10 : 9)
        }
    }

    function hurtHero(i: number, d: number, f: Foe) {
        const h = party[i]
        if (h.defend) d = Math.floor(d / 2)
        h.hp = Math.max(0, h.hp - d)
        h.flash = 0.5
        if (h.status == 2) { h.status = 0; h.sleepT = 0 }            // a hit wakes you up
        pop(heroX(i), heroY(i), "" + d, 2)
        animTargets |= 1 << i
        afflict(h, f)
    }

    function foeAct(fi: number) {
        const f = foes[fi]
        f.atb = 0
        f.turns++
        animSide = 1
        animWho = fi
        animT = 0
        bstate = B_ANIM
        animTargets = 0
        let ti = randint(0, 2)
        for (let k = 0; k < 3 && party[ti].hp <= 0; k++) ti = (ti + 1) % 3
        if (Math.random() < 0.3) for (let i = 0; i < 3; i++) if (party[i].hp > 0 && party[i].hp < party[ti].hp) ti = i
        const boss = OS.rd(F_KIND, f.k) >= 7 || f.k >= 33
        // VOID KING and THE HOLLOW unleash a party-wide blast every third turn (the HOLLOW every second)
        const nova = (f.k == 33 && f.turns % 3 == 0) || (f.k == 35 && f.turns % 2 == 0)
        const cast = OS.rd(F_MAG, f.k) > 0 && (nova || Math.random() < 0.4)
        if (cast) {
            animFx = 5
            const all = nova || (boss && Math.random() < 0.5)
            for (let i = 0; i < 3; i++) {
                const h = party[i]
                if (h.hp <= 0 || (!all && i != ti)) continue
                const d = Math.max(1, Math.floor((OS.rd(F_MAG, f.k) * (nova ? 2.2 : 1.6)) * (0.85 + Math.random() * 0.3) - h.mag / 2))
                hurtHero(i, d, f)
            }
        } else {
            animFx = 0
            hurtHero(ti, physDmg(OS.rd(F_ATK, f.k), defOf(party[ti]), 1), f)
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
        for (let i = 0; i < ready.length; i++) if (party[ready[i]].hp <= 0) { ready.removeAt(i); i-- }
        if (ready.length > 0) { openCmd(ready.shift()); return }
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            if (h.hp <= 0) { h.atb = 0; continue }
            if (h.status == 2) {                       // asleep: no gauge until you wake
                h.sleepT -= dt
                if (h.sleepT <= 0) { h.status = 0; pop(heroX(i), heroY(i), "AWAKE", 1) }
                continue
            }
            if (h.atb < 100) {
                h.atb += h.spd * dt * 7
                if (h.atb >= 100) {
                    h.atb = 100
                    h.defend = false
                    if (h.status == 1) {               // poison bites each turn
                        const d = Math.max(1, Math.idiv(h.maxhp, 12))
                        h.hp = Math.max(1, h.hp - d)
                        pop(heroX(i), heroY(i), "" + d, 10)
                    }
                    ready.push(i)
                    OS.blip(1200, 20)
                }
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
        if (isNight() && bKind == 0) { exp = Math.floor(exp * 1.25); g = Math.floor(g * 1.25) }
        gold += g
        winLines = ["VICTORY!", "EXP " + exp + "   GOLD " + g]
        for (const h of party) {
            if (h.hp <= 0) continue
            h.exp += exp
            while (h.exp >= expNeed(h.lv) && h.lv < 50) {
                levelUp(h)
                winLines.push(H_NAME[h.idx] + " IS NOW LEVEL " + h.lv)
                for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) == h.lv) winLines.push(" LEARNED " + S_NAME[s])
            }
        }
        gotCrys = false
        if (bBoss && isle < 3 && crystals <= isle) {
            gotCrys = true
            crystals = isle + 1
            winLines.push("GOT THE " + CRYS[isle] + " CRYSTAL!")
            winLines.push(crystals < 3 ? "SAIL TO " + ISLE[crystals] + "!" : "THE VOID ISLE RISES!")
        }
        bstate = B_WIN
        music.powerUp.play()
    }

    function endGame() {
        mode = M_END
        isNew = OS.submitScore(10, totalExp() + gold)
        best = OS.hiScore(10)
        OS.clearSave()
    }

    // townsfolk: what they say depends on how far the story has come
    function townLines(): string[] {
        const first = !(flags & (F_MET << isle))
        flags |= F_MET << isle
        if (isle == 0) {
            if (crystals == 0) return ["3:THE CAVE IS NORTH-EAST, PAST THE FOREST. REST AT THE INN BEFORE YOU GO."]
            if (crystals < 3) return ["3:EACH CRYSTAL YOU FREE MAKES THE SKY A LITTLE BRIGHTER."]
            return ["3:THE TOWER... I SEE IT FROM HERE. GO, AND COME HOME SAFE."]
        }
        if (isle == 1) {
            if (crystals < 2) return first ? [
                "7:STRANGERS FROM ELM? THE VOID KING'S TITAN HAS TAKEN MY PYRAMID.",
                "7:BRING IT DOWN AND THE SUN CRYSTAL IS YOURS. MY PEOPLE OWE YOU THAT."
            ] : ["7:THE PYRAMID LIES NORTH. STRIKE THE TITAN WITH ICE MAGIC - IT HATES THE COLD."]
            return ["7:THE SUN SHINES ON DUNE AGAIN. MAY IT LIGHT YOUR WAY, HEROES."]
        }
        if (isle == 2) {
            if (crystals < 3) return first ? [
                "8:HAH! SOUTHERNERS IN THE SNOW. YOU'LL FREEZE BEFORE THE DRAKE FINDS YOU.",
                "8:THE FROST DRAKE SLEEPS IN THE ICE CAVE, NORTH-WEST. FIRE MELTS ITS SCALES."
            ] : ["8:FIRE, FRIENDS. THE DRAKE FEARS FIRE. AND STOCK UP ON POTIONS."]
            return ["8:THE SAGAS WILL SING OF YOU THREE. NOW GO AND FINISH HIM."]
        }
        return []
    }

    function landLines(): string[] {
        if (isle == 1) return ["1:THE TOWN OF DUNE IS WEST OF THE DOCK. LET'S FIND THE QUEEN."]
        if (isle == 2) return ["2:THE TOWN OF RIME IS TO THE EAST. STAY CLOSE, AND STAY WARM."]
        return [
            "5:WELCOME TO MY ISLE, HEROES. CLIMB MY TOWER. I WILL BE WAITING AT THE TOP.",
            "2:HE KNOWS WE'RE HERE. SEVEN FLOORS... STAY SHARP."]
    }

    function crystalLines(): string[] {
        if (crystals == 1) return [
            "1:THE EARTH CRYSTAL... IT'S WARM, LIKE A HEARTBEAT.",
            "2:THE ELDER SAID A SHIP WAITS AT THE DOCK. SAND ISLE IS NEXT."]
        if (crystals == 2) return [
            "2:THE SUN CRYSTAL. IT BURNS WITHOUT ANY HEAT.",
            "1:FROST ISLE IS NEXT. I HOPE YOU PACKED SOMETHING WARM, ARIN."]
        return [
            "1:ALL THREE! LOOK - THE SEA IS BOILING. A TOWER IS RISING!",
            "3:(FROM FAR AWAY) THE VOID ISLE... THE CRYSTALS HAVE CALLED IT UP.",
            "0:THAT'S WHERE HE IS. NO MORE RUNNING. WE END IT THERE."]
    }

    function afterVictory() {
        if (bMorg) {
            flags |= F_MORG
            mode = M_DUNGEON
            story([
                "6:...THE KING... PROMISED US... A NEW SUN...",
                "2:HE LIED TO HIS OWN PEOPLE TOO. REST NOW, GENERAL."
            ], null)
            return
        }
        if (bBoss && isle == 3) {
            if (foes[0].k == 33) {
                // the Void King falls... and opens the door he was guarding
                story([
                    "5:FOOLS... I WAS NEVER THE MASTER. I WAS ONLY... THE DOOR...",
                    "2:THE SKY IS SPLITTING! SOMETHING IS COMING THROUGH!",
                    "1:THE CRYSTALS ARE SHINING - ALL THREE! THEY'RE GIVING US THEIR LIGHT!",
                    "0:THEN THIS IS THE REAL FIGHT. EVERYTHING WE HAVE - NOW!"
                ], function () {
                    for (const h of party) { if (h.hp <= 0) h.hp = Math.idiv(h.maxhp, 2); h.mp = h.maxmp }
                    startBattle([35], 4, true)
                })
                return
            }
            story([
                "1:IT'S... GONE. THE HOLLOW IS SEALED. THE CRYSTALS SING TOGETHER.",
                "3:(FAR AWAY, ON ELM ISLE) THE SKY IS CLEAR AGAIN. THEY DID IT!",
                "2:LET'S GO HOME. I COULD SLEEP FOR A WEEK.",
                "0:HOME... AND AFTER THAT, MAYBE THE NEXT ADVENTURE."
            ], endGame)
            return
        }
        if (bKind > 0 && !bBoss) {
            mode = M_DUNGEON
            // treasure between floors
            if (Math.random() < 0.4) {
                if (Math.random() < 0.5) { const g = 20 + isle * 40 + randint(0, 30); gold += g; say("TREASURE! " + g + " GOLD", 2) }
                else { const it = randint(0, 3); items[it] = Math.min(9, items[it] + 1); say("TREASURE! A " + I_NAME[it], 2) }
            }
            return
        }
        if (bBoss) {
            mode = M_MAP
            my++
            OS.saveLabel = "CRYSTALS " + crystals
            OS.save(true)
            if (gotCrys) story(crystalLines(), function () {
                say(crystals < 3 ? "TAKE THE SHIP (DOCK) TO " + ISLE[crystals] : "SAIL TO THE VOID ISLE", 3)
            })
            return
        }
        mode = M_MAP
    }

    // two fixed command lists (built once, not every frame)
    const CMD_K = ["FIGHT", "SKILL", "ITEM", "DEFEND", "RUN"]
    const CMD_M = ["FIGHT", "MAGIC", "ITEM", "DEFEND", "RUN"]
    function cmdNames(): string[] {
        return party[actor].idx == 0 ? CMD_K : CMD_M
    }
    function buildSpellList() {
        subList = []
        const h = party[actor]
        for (let s = 0; s < S_NAME.length; s++) if (OS.rd(S_OWN, s) == h.idx && OS.rd(S_LV, s) <= h.lv) subList.push(s)
        subSel = 0
    }

    // ---------- input ----------
    function shopCount(): number { return 7 }

    function onDir(dx: number, dy: number) {
        if (OS.storyPending()) return
        if (mode == M_BATTLE) {
            if (bstate == B_CMD) cmdSel = (cmdSel + dy + 5) % 5
            else if (bstate == B_SPELL) { if (subList.length > 0) subSel = (subSel + dy + subList.length) % subList.length }
            else if (bstate == B_ITEM) subSel = (subSel + dy + 4) % 4
            else if (bstate == B_TARGET) {
                const n = tSide == 0 ? foes.length : 3
                for (let k = 0; k < n; k++) {
                    tIdx = (tIdx + (dy != 0 ? dy : dx) + n) % n
                    if (tSide == 0 ? foes[tIdx].hp > 0 : true) break
                }
            }
            OS.blip(900, 10)
        } else if (mode == M_TOWN) {
            const n = shop ? shopCount() : 4
            townSel = (townSel + dy + n) % n
            OS.blip(900, 10)
        } else if (mode == M_SAIL) {
            const n = Math.min(4, crystals + 1)
            sailSel = (sailSel + dy + n) % n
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

    function buyGear(weapon: boolean) {
        const tier = isle + 1
        const cur = weapon ? wTier : aTier
        if (cur >= tier) { say("YOU ALREADY HAVE " + GEAR[cur], 1.5); return }
        const cost = weapon ? W_COST[tier] : A_COST[tier]
        if (gold < cost) { say("NOT ENOUGH GOLD", 1.5); return }
        gold -= cost
        if (weapon) wTier = tier; else aTier = tier
        say(GEAR[tier] + (weapon ? " WEAPONS!" : " ARMOR!"), 2)
        music.baDing.play()
    }

    function onA() {
        if (OS.storyPending()) return
        if (msgT > 0 && mode == M_MAP) { msgT = 0; return }
        if (mode == M_OVER) { loadArr(inn); return }
        if (mode == M_END) { OS.launch(10); return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_DUNGEON) { dungeonBattle(); return }
        if (mode == M_SAIL) {
            if (sailSel == isle) { mode = M_MAP; my--; return }
            isle = sailSel
            placeAtDock()
            mode = M_MAP
            say("WELCOME TO " + ISLE[isle], 2.5)
            music.powerUp.play()
            if (!(flags & (F_SEEN << isle))) {
                flags |= F_SEEN << isle
                story(landLines(), null)
            }
            return
        }
        if (mode == M_TOWN) {
            if (!shop) {
                if (townSel == 0) {
                    const cost = 10 + isle * 15
                    if (gold >= cost) {
                        gold -= cost
                        for (const h of party) { h.hp = h.maxhp; h.mp = h.maxmp; h.status = 0 }
                        tod = 0
                        applyTime()
                        inn = stateArr()
                        OS.saveLabel = "LV " + party[0].lv + " " + TOWN[isle]
                        OS.save(true)
                        say("YOU REST UNTIL MORNING", 2)
                        music.baDing.play()
                    } else say("NOT ENOUGH GOLD", 2)
                } else if (townSel == 1) { shop = true; townSel = 0 }
                else if (townSel == 2) story(townLines(), null)
                else { mode = M_MAP; my++ }
            } else {
                if (townSel == 6) { shop = false; townSel = 1; return }
                if (townSel == 4) { buyGear(true); return }
                if (townSel == 5) { buyGear(false); return }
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
            const tg = OS.rd(S_TGT, s)
            if (tg == 1 || tg == 3) heroAct(actor)
            else chooseTarget(tg == 0 ? 0 : 1)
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
        if (OS.storyPending()) return
        if (mode == M_MAP && moveDir < 0) { mode = M_STATUS; return }
        if (mode == M_STATUS) { mode = M_MAP; return }
        if (mode == M_OVER || mode == M_END) { OS.toMenu(); return }
        if (mode == M_SAIL) { mode = M_MAP; my--; return }
        if (mode == M_DUNGEON) { mode = M_MAP; my++; return }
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
        if (fl) t.fillRect(x - 5, y - 2, 11, 18, 1)
        else t.drawTransparentImage(heroImg[i], x - 7, y - 3)
        if (h.status == 1) t.setPixel(x + randint(-4, 4), y - 4, 10)
        if (h.status == 2) t.print("Z", x + 4, y - 8 - Math.floor(animClock * 4) % 3, 9, image.font5)
        if (h.defend) t.drawRect(x - 9, y - 3, 3, 8, 9)
        if (bstate == B_CMD || bstate == B_SPELL || bstate == B_ITEM || bstate == B_TARGET) if (actor == i) t.fillRect(x - 1, y - 7, 2, 3, 5)
    }

    function drawFoe(t: Image, i: number) {
        const f = foes[i]
        if (f.hp <= 0) return
        const fl = f.flash > 0 && Math.floor(f.flash * 20) % 2 == 0
        const bob = Math.floor(animClock * 3 + i) % 2
        const im = fl ? foeFl[i] : foeImg[i]
        t.drawTransparentImage(im, f.x, f.y + bob)
        // boss health bar
        if (bBoss || bMorg) {
            const w = Math.floor(im.width * f.hp / OS.rd(F_HP, f.k))
            t.fillRect(f.x, f.y - 4, im.width, 2, 15)
            t.fillRect(f.x, f.y - 4, w, 2, 2)
        }
    }
    function fcx(i: number): number { return foes[i].x + (foeImg[i].width >> 1) }
    function fcy(i: number): number { return foes[i].y + (foeImg[i].height >> 1) }

    function drawFx(t: Image) {
        if (bstate != B_ANIM || animT > 0.45) return
        const p = animT / 0.45
        if (animFx == 7) { t.fillCircle(30, 40, Math.floor(10 + p * 50), p < 0.5 ? 1 : 5); return }
        for (let i = 0; i < 3; i++) if (animTargets & (1 << i)) fxAt(t, heroX(i), heroY(i) + 6, p)
        for (let i = 0; i < foes.length; i++) if (animTargets & (1 << (4 + i))) fxAt(t, fcx(i), fcy(i), p)
    }
    function fxAt(t: Image, x: number, y: number, p: number) {
        if (animFx == 0) { const o = Math.floor(p * 12) - 6; t.drawLine(x - 6 + o, y - 8, x + 2 + o, y + 6, 1); t.drawLine(x - 3 + o, y - 8, x + 5 + o, y + 6, 9) }
        else if (animFx == 1) { t.fillCircle(x, y, Math.floor(3 + p * 8), 2); t.fillCircle(x, y, Math.floor(2 + p * 4), 4); t.fillCircle(x, y, 2, 5) }
        else if (animFx == 2) { for (let k = 0; k < 4; k++) { const a = k * 1.57 + p * 3; const r = 10 - p * 8; t.fillRect(x + Math.round(Math.cos(a) * r) - 1, y + Math.round(Math.sin(a) * r) - 1, 3, 3, 9) } t.fillRect(x - 1, y - 1, 3, 3, 1) }
        else if (animFx == 3) { let lx = x; let ly = y - 30; for (let k = 0; k < 5; k++) { const nx = x + randint(-4, 4); const ny = ly + 7; t.drawLine(lx, ly, nx, ny, 5); lx = nx; ly = ny } }
        else if (animFx == 4) { for (let k = 0; k < 5; k++) t.setPixel(x - 6 + k * 3, y + 6 - Math.floor(p * 14) - (k % 2) * 3, 7) }
        else if (animFx == 6) { for (let k = 0; k < 4; k++) t.fillRect(x - 8 + k * 5, y - 14 + Math.floor(p * 18) - (k % 2) * 4, 3, 3, 14) }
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
                if (k == 0 && (Math.floor(animClock * 2) + tx + ty) % 2 == 0) { t.drawImage(tileImg[k], tx * 8 - cx + 1, ty * 8 - cy); continue }
                t.drawImage(tileImg[k], tx * 8 - cx, ty * 8 - cy)
            }
        const fx = mx * 8 + (moveDir >= 0 ? DXS[moveDir] * moveP : 0) - cx
        const fy = my * 8 + (moveDir >= 0 ? DYS[moveDir] * moveP : 0) - cy
        t.drawTransparentImage(heroMap, Math.floor(fx), Math.floor(fy) - (moveDir >= 0 ? Math.floor(moveP / 4) % 2 : 0))
        win(t, 0, 0, 70, 11)
        t.print(ISLE[isle], 4, 3, 1, image.font5)
        win(t, 104, 0, 56, 11)
        t.print(gold + "G", 108, 3, 5, image.font5)
        // time of day + crystals
        if (isNight()) { t.fillCircle(150, 5, 3, 1); t.fillCircle(152, 4, 3, 8) } else t.fillCircle(150, 5, 3, 5)
        for (let i = 0; i < 3; i++) {
            const c = i < crystals ? (i == 0 ? 7 : (i == 1 ? 5 : 9)) : 12
            t.fillRect(74 + i * 8, 2, 5, 7, c); t.setPixel(75 + i * 8, 3, i < crystals ? 1 : 11)
        }
    }

    function renderBattle(t: Image) {
        t.drawImage(bgImg, 0, 0)
        if (bKind > 0) {
            // torch flames on the pillars flicker
            for (let k = 0; k < 4; k++) {
                const x = 15 + k * 44
                const fl = (Math.floor(animClock * 10) + k) % 3
                t.fillRect(x, 20, 2, 4, 14)
                t.fillRect(x - 1, 15 - fl, 4, 5 + fl, 4)
                t.fillRect(x, 17 - fl, 2, 3, 5)
            }
        }
        for (let i = 0; i < foes.length; i++) {
            const f = foes[i]
            const step = bstate == B_ANIM && animSide == 1 && animWho == i && animT < 0.3 ? 6 : 0
            f.x += step
            drawFoe(t, i)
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
        if (bstate == B_TARGET) {
            const blink = Math.floor(animClock * 6) % 2
            if (tSide == 0) { const f = foes[tIdx]; t.fillRect(f.x - 5 + blink, fcy(tIdx) - 1, 4, 3, 5); OS.center(t, F_NAME[f.k], 2, 1, image.font5) }
            else { t.fillRect(heroX(tIdx) - 14 + blink, heroY(tIdx) + 4, 4, 3, 5); OS.center(t, H_NAME[tIdx], 2, 1, image.font5) }
        }
        win(t, 0, 78, 160, 42)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 82 + i * 12
            const nameC = actor == i && bstate >= B_CMD && bstate <= B_TARGET ? 5 : (h.hp <= 0 ? 2 : 1)
            t.print(H_NAME[i], 4, y, nameC, image.font5)
            if (h.status > 0) t.print(h.status == 1 ? "P" : "Z", 28, y, h.status == 1 ? 10 : 9, image.font5)
            t.print(h.hp + "/" + h.maxhp, 34, y, h.hp < h.maxhp / 4 ? 5 : 1, image.font5)
            t.print("M" + h.mp, 82, y, 9, image.font5)
            t.fillRect(110, y + 1, 46, 4, 15)
            t.fillRect(110, y + 1, Math.floor(46 * h.atb / 100), 4, h.atb >= 100 ? 5 : (h.status == 2 ? 11 : 9))
        }
        if (bstate == B_CMD) {
            const names = cmdNames()
            win(t, 62, 22, 46, 54)
            for (let i = 0; i < 5; i++) t.print((cmdSel == i ? ">" : " ") + names[i], 65, 26 + i * 10, cmdSel == i ? 5 : 1, image.font5)
        } else if (bstate == B_SPELL) {
            win(t, 36, 14, 72, 62)
            if (subList.length == 0) t.print("NONE", 42, 20, 1, image.font5)
            const first = Math.max(0, Math.min(subSel - 2, subList.length - 5))
            for (let j = 0; j < 5 && first + j < subList.length; j++) {
                const i = first + j
                const s = subList[i]
                const ok = party[actor].mp >= OS.rd(S_MP, s)
                t.print((subSel == i ? ">" : " ") + S_NAME[s], 39, 18 + j * 11, subSel == i ? 5 : (ok ? 1 : 11), image.font5)
                t.print("" + OS.rd(S_MP, s), 92, 18 + j * 11, 9, image.font5)
            }
        } else if (bstate == B_ITEM) {
            win(t, 30, 18, 78, 50)
            for (let i = 0; i < 4; i++) t.print((subSel == i ? ">" : " ") + I_NAME[i] + " " + items[i], 33, 22 + i * 10, subSel == i ? 5 : (items[i] > 0 ? 1 : 11), image.font5)
        } else if (bstate == B_WIN) {
            win(t, 6, 14, 148, 56)
            for (let i = 0; i < Math.min(4, winLines.length); i++) OS.center(t, winLines[i], 20 + i * 11, i == 0 ? 5 : 1, i == 0 ? image.font8 : image.font5)
        }
        if (bBoss && bstate == B_TIME) OS.center(t, F_NAME[foes[0].k], 2, 2, image.font5)
    }

    function renderTown(t: Image) {
        // street scene: sky, a row of houses with lit windows, cobbles
        const roof = isle == 0 ? 2 : (isle == 1 ? 4 : 8)
        const wallc = 13
        t.fill(9)
        for (let k = 0; k < 5; k++) {
            const x = 4 + k * 32
            const h = 18 + (k % 2) * 4
            t.fillRect(x, 40 - h, 26, h, wallc)
            t.fillRect(x, 40 - h, 1, h, 1)
            for (let r = 0; r < 7; r++) t.fillRect(x - 2 + r, 40 - h - 7 + r, 30 - r * 2, 1, r == 6 ? 15 : roof)
            t.fillRect(x + 10, 40 - 9, 6, 9, 14); t.setPixel(x + 14, 40 - 5, 5)
            const lit = isNight() ? 5 : 9
            t.fillRect(x + 3, 40 - h + 4, 4, 4, lit); t.fillRect(x + 19, 40 - h + 4, 4, 4, lit)
            t.drawRect(x + 3, 40 - h + 4, 4, 4, 14); t.drawRect(x + 19, 40 - h + 4, 4, 4, 14)
        }
        t.fillRect(0, 40, 160, 80, isle == 2 ? 1 : 11)
        for (let y = 42; y < 120; y += 4) for (let x = (y >> 2) % 2 * 4; x < 160; x += 8) t.fillRect(x, y, 6, 3, isle == 2 ? 9 : 13)
        // the town's speaker
        const who = isle == 0 ? 3 : (isle == 1 ? 7 : 8)
        if (!shop && isle < 3) { t.fillRect(124, 44, 30, 30, 15); t.drawImage(faces[who], 127, 47); t.drawRect(124, 44, 30, 30, 9) }
        win(t, shop ? 22 : 6, 44, shop ? 116 : 114, 72)
        if (shop) OS.center(t, "SHOP OF " + TOWN[isle], 48, 5, image.font5)
        else t.print("TOWN OF " + TOWN[isle], 12, 48, 5, image.font5)
        if (shop) {
            const tier = isle + 1
            for (let i = 0; i < 7; i++) {
                let s = ""
                if (i < 4) s = I_NAME[i] + " " + I_COST[i] + "G"
                else if (i == 4) s = GEAR[tier] + " WPN " + W_COST[tier]
                else if (i == 5) s = GEAR[tier] + " ARM " + A_COST[tier]
                else s = "BACK"
                t.print((townSel == i ? ">" : " ") + s, 26, 58 + i * 8, townSel == i ? 5 : 1, image.font5)
            }
            if (townSel < 4) t.print("x" + items[townSel], 120, 58 + townSel * 8, 9, image.font5)
        } else {
            const opts = ["INN " + (10 + isle * 15) + "G (SAVE)", "SHOP", "TALK", "LEAVE"]
            for (let i = 0; i < 4; i++) t.print((townSel == i ? ">" : " ") + opts[i], 12, 60 + i * 11, townSel == i ? 5 : 1, image.font5)
        }
        win(t, 104, 0, 56, 11)
        t.print(gold + "G", 108, 3, 5, image.font5)
    }

    function renderSail(t: Image) {
        renderMap(t)
        win(t, 30, 30, 100, 60)
        OS.center(t, "SAIL TO", 35, 5, image.font5)
        const n = Math.min(4, crystals + 1)
        for (let i = 0; i < n; i++) t.print((sailSel == i ? ">" : " ") + (i == isle ? "STAY HERE" : ISLE[i]), 40, 45 + i * 9, sailSel == i ? 5 : 1, image.font5)
    }

    function renderStatus(t: Image) {
        renderMap(t)
        win(t, 4, 12, 152, 104)
        for (let i = 0; i < 3; i++) {
            const h = party[i]
            const y = 16 + i * 22
            t.print(H_NAME[i] + "  LV " + h.lv + (h.status == 1 ? "  POISON" : ""), 10, y, 5, image.font5)
            t.print("HP " + h.hp + "/" + h.maxhp + "  MP " + h.mp + "/" + h.maxmp, 10, y + 7, 1, image.font5)
            t.print("ATK " + atkOf(h) + " DEF " + defOf(h) + " NEXT " + (expNeed(h.lv) - h.exp), 10, y + 14, 9, image.font5)
        }
        t.print("WPN " + GEAR[wTier] + "  ARM " + GEAR[aTier], 10, 84, 1, image.font5)
        t.print("POT" + items[0] + " ETH" + items[1] + " PHX" + items[2] + " ANT" + items[3], 10, 92, 1, image.font5)
        t.print("CRYSTALS " + crystals + "/3   " + (isNight() ? "NIGHT" : "DAY"), 10, 100, 5, image.font5)
    }

    function render(t: Image) {
        if (mode == M_MAP) renderMap(t)
        else if (mode == M_BATTLE) renderBattle(t)
        else if (mode == M_TOWN) renderTown(t)
        else if (mode == M_STATUS) renderStatus(t)
        else if (mode == M_SAIL) renderSail(t)
        else if (mode == M_DUNGEON) {
            const d = isle
            t.fill(d == 0 ? 15 : (d == 1 ? 14 : (d == 2 ? 8 : 12)))
            for (let k = 0; k < 8; k++) t.fillRect(k * 20 + 4, 30, 12, 60, d == 0 ? 14 : (d == 1 ? 4 : (d == 2 ? 9 : 10)))
            win(t, 12, 36, 136, 48)
            OS.center(t, DUNG[d] + " - FLOOR " + (dFloor + 1) + "/" + dFloors, 41, 5, image.font5)
            OS.center(t, dFloor + 1 >= dFloors ? "A GREAT EVIL WAITS..." : "MONSTERS LURK AHEAD", 53, 1, image.font5)
            OS.center(t, "A: GO ON   B: RETREAT", 70, 9, image.font5)
        } else if (mode == M_OVER) {
            t.fill(15)
            OS.center(t, "THE PARTY HAS FALLEN", 40, 2, image.font5)
            OS.center(t, "A: RETRY FROM THE INN", 60, 1, image.font5)
            OS.center(t, "B: MENU", 72, 1, image.font5)
        } else if (mode == M_END) {
            t.fill(12)
            for (let i = 0; i < 3; i++) { const c = i == 0 ? 7 : (i == 1 ? 5 : 9); t.fillRect(56 + i * 20, 26, 8, 14, c); t.fillRect(58 + i * 20, 24, 4, 2, c); t.setPixel(58 + i * 20, 28, 1) }
            OS.center(t, "THE CRYSTALS SHINE AGAIN", 54, 5, image.font5)
            OS.center(t, "THE HOLLOW IS SEALED", 64, 1, image.font5)
            OS.center(t, "SCORE " + (totalExp() + gold) + (isNew ? "  NEW RECORD!" : "  BEST " + best), 78, 1, image.font5)
            OS.center(t, "A: NEW GAME   B: MENU", 94, 9, image.font5)
        }
        if (msgT > 0 && (mode == M_MAP || mode == M_TOWN || mode == M_BATTLE || mode == M_DUNGEON)) {
            win(t, 4, 104, 152, 14)
            OS.center(t, msg, 108, 1, image.font5)
        }
    }

    export function start() {
        scene.setBackgroundColor(15)
        buildArt()
        newGame(OS.loadState())
        OS.onSave(function () {
            if (mode != M_MAP && mode != M_TOWN && mode != M_STATUS) return null
            OS.saveLabel = "LV " + party[0].lv + " " + ISLE[isle]
            return stateArr()
        })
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
        return img`
1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 8 1 b 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 1 b 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 8 1 b 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 1 b 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 8 1 b 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 1 b 8 8 8 8 9 1 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 8 1 b 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 1 b 8 8 8 8 8 9 9 9 9 9 8 8 8 8 1
1 8 8 8 8 8 8 1 b 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 e e 8 1 b 8 8 8 8 8 8 8 9 9 9 8 8 8 8 8 1
1 8 8 8 8 e e b 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 8 8 8 8 1 b e e 8 8 8 8 8 8 8 8 8 8 8 8 8 8 1
1 c c c c 1 b c c e c c c c c c c c c c c c c 1
1 c c c 1 b c c c c c c c c c c c c c 5 5 5 c 1
1 c c 5 5 5 c c c c c c c c c c c c c 5 5 5 c 1
1 c c 5 5 5 c c c c c c c c c c c c c 5 5 5 c 1
1 c c c c c c c c c c c c c c c c c c c c c c 1
1 c c c c c c c c c c c c c c c c c c c c c c 1
1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1
        `
    }

    OS.register(10, "CRYSTAL SAGA", "Island-hopping RPG", "RPG", start, icon,
        "D-PAD=WALK;B (MAP)=PARTY STATUS;DOCK=SAIL ISLANDS;TOWN=INN/SHOP/TALK;CRYSTALS=3 DUNGEONS;DIALOGUE=A NEXT, B SKIP;NIGHT=UNDEAD +25% XP;BATTLE=UP/DN + A;B FIGHT=BACK;POISON=HP DRAIN/TURN;SLEEP=WAKES WHEN HIT;ANTIDOTE=CURES BOTH;WEAKNESS=YELLOW DAMAGE;HASTE=ALLY ACTS NOW")
}
