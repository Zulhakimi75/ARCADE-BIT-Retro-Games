// ============================================================
//  HALLOWED BOUND - dark-fantasy beast-binding RPG (a whole cartridge)
//   The Lantern Flame that kept the Vale of Hallow alive is guttering.
//   The Hollow King drinks what is left of it, and where its light fails
//   beasts go HOLLOW (violet aura, red eyes). Wren, the last warden's
//   child, carries her mother's soul lantern: it burns the dark out of
//   a beaten beast and binds it to her, hallowed.
//
//   OVERWORLD  D-pad walk; A talks, opens chests, reads stones and uses
//              shrines (from beside them too); B opens the field menu:
//              beasts, Wren, equipment, the bag. Faint wind blows toward
//              the next objective. Fifteen areas: Ashfall (the hub), the
//              woods, marsh, crag, chapel, crypt, deeps, the Blighted
//              Bastion, Frostfell, the Drowned Cathedral, the Ashen Forge,
//              the Gloamwood, the Catacombs, the Hollow and the Throne.
//   SHRINES    Rest (heal, save, where you wake), level Wren up with
//              embers (vigor, will, might, skill, arcana) and travel
//              between every shrine you have lit.
//   BATTLE     Wren fights beside the lead beast: FIGHT with her weapon
//              (+1 focus), SKILL (focus: guard, cleave, rally, whirl),
//              MAGIC (MP: up to eight spells), ITEM, SWAP, RUN; then the
//              beast's move, then the foe. Hollowed foes wear shadows that
//              halve your hits; they gather darkness you guard or seal.
//              A beaten wild beast may linger (30%, more with a bell or
//              binding ash): bind it, or let it rest. Beasts evolve.
//   GEAR       Twelve weapons (Grisk upgrades them with emberstones),
//              eight charms (two worn), nine kinds of item, four shops.
//   STORY      Beat Vesper at the chapel, then claim the four Lord
//              Embers (the Pale Lich, the Colossus, the Drowned Saint,
//              the Rime Wyrm) to open the Hollow. Optional bosses: the
//              Goblin King, Bog Mother, Bone Tyrant, Ashen Knight (who
//              guards Frostfell), Forge Titan, Moonlit Beast, Dungeon
//              Lord, and Sir Calder. Three endings.
//
//  Tech: maps up to 32x24 tiles, run-length coded, one palette per area;
//  a lantern light (per-row spans) in the dark places; the route to the
//  objective found by a breadth-first search over the area links.
// ============================================================
namespace Gloom {
    const PAL = hex`000000f0eadcc8283c6a1428f08c28f8d86058d0d02c54b86a9a3a2a4a2a9a5ad04a24688a8a9a3c3c507a5030120c18`
    // 1 bone | 2 blood | 3 dark red | 4 ember | 5 gold | 6 spirit | 7 deep teal | 8 moss
    // 9 dark green | 10 violet | 11 dark violet | 12 grey | 13 slate | 14 brown | 15 black

