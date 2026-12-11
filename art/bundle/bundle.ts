    // creatures from the Roguelike Dungeon asset bundle (art/bundle/convert.py): goblin, skeleton, slime,
    // slime king, skeleton king, goblin raider, bone knight, bog ooze, goblin king, dungeon master
    const BUNDLE: Image[] = [
        img`
            . . . f . f f . . . . . .
            . . f 8 f 9 8 f . . . . .
            . . f 9 8 8 8 f . . . . .
            . . . f 8 8 8 f . . . . .
            . . f d f f f . . . . . .
            . f 3 3 d 3 f . . . f . .
            f 3 d 3 3 d f f f f 5 f .
            . f d d d f d 9 4 5 f f .
            . f d 8 5 f 4 4 f f 4 5 f
            f 3 f d f d f f . . f f .
            . f d 3 f 3 f . . . . . .
            . f f f f d f f . . . . .
            f d d d d 3 d d f . . . .
            . f f f f f f f . . . . .
        `,
        img`
            . . . . . . . f f . . . . . .
            . . . . . . f 1 1 f . . . f .
            . . . f f . f 1 1 f . . f 1 f
            . . f 3 3 f d f 1 f . . f c f
            . f b b c d c d d b f f c f .
            f b 3 3 c c b c c f . f c b f
            f b 3 c 3 c b c c d f b b f .
            f b b 3 3 c d b b f 3 3 f . .
            . f b b b d d d f . f b f . .
            . . f f d 3 3 c f . . f . . .
            . . . f d 3 3 d 3 f f . . . .
            . . . f d f f f f d c f . . .
            . . . f d f . . . f d f . . .
            . . f d f . . . . f 3 f . . .
            . . f c f . . . f 3 f . . . .
            . f d f . . . . . f . . . . .
            . f 3 f . . . . . . . . . . .
            f 3 f . . . . . . . . . . . .
            . f f f f f f f f f f . . . .
            . f d d d d d d d d d f . . .
            . . f f f f f f f f f . . . .
        `,
        img`
            . . . . . f f f f . . . . . . . . . . . . . . . .
            . . . f f 9 8 8 8 f f f . . . . . . . . . . . . .
            . . f 9 9 8 8 8 8 8 8 8 f f . . . . . . . . . . .
            . f 9 9 9 8 8 8 8 8 8 8 8 8 f f f f f . . . . . .
            f 9 9 9 9 8 8 8 9 d 8 d d 8 8 8 8 8 8 f f . f f .
            f 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f 8 8 f
            f d d 9 d 9 9 8 8 d d d d d 9 9 8 8 8 f f f d d f
            . f f d f d d d d f f f f f d d d d d f . . f f .
            . . . f . f f f f . . . . . f f f f f . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . f f . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . f f b c f f f f f 1 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . f b f 8 9 8 8 8 8 d 1 f f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f f b b 9 8 8 8 8 9 b c 8 c f . . . . . . . . . . . .
            . . . . . . . . . . . . . f 8 8 8 9 8 8 d 8 d 8 8 b 9 9 f . . . . . . . . . . . .
            . . . . . . . . . . . . . f 8 8 8 8 8 8 8 d 8 8 8 8 8 8 8 f f f . . . . . . . . .
            . . . . . . . . . . . . f 8 8 8 8 8 8 9 9 d d d 8 8 8 8 8 9 9 e f f . . . . . . .
            . . . . . . . . . . . f 9 8 8 8 8 8 9 d d d d d 9 8 8 8 8 8 8 e 3 e f . . . . . .
            . . . . . . . . . . f 9 9 8 8 8 8 8 9 d d d d d 9 9 8 8 8 8 8 e 8 3 f . . . . . .
            . . . . . . . . f f 9 9 9 8 8 8 8 9 9 d d d d d 9 9 8 8 8 8 8 8 9 8 f . . . . . .
            . . . . . . . f 3 d 9 9 9 8 8 8 8 9 9 d d d d d 9 9 8 8 8 8 8 8 8 8 f . . . . . .
            . . . . . . f b 3 d 9 9 9 8 8 8 8 9 8 d d 3 d d 9 9 8 8 8 8 8 8 8 8 8 f f . . . .
            . . . . . f 9 3 d 9 9 9 9 9 8 8 8 8 8 d d d d d 9 9 8 8 8 8 8 8 8 8 8 b c f . . .
            . . . . f 9 9 9 9 9 9 9 9 9 8 8 8 8 8 d d d d d 9 8 8 8 8 8 8 8 8 8 8 9 9 f . . .
            . . f f 9 9 9 b 9 9 9 9 9 9 9 8 8 8 8 d 8 d d d d 8 8 8 8 8 8 8 8 9 c 8 9 b f . .
            . f 9 9 9 9 d 3 d 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 3 8 8 8 f . .
            f 9 9 9 9 9 9 d 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 9 8 8 8 8 f .
            f 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f
            . f d 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 d f
            . . f f d 9 9 9 9 9 9 9 9 d d d d 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 9 9 9 9 9 9 d f .
            . . . . f f f f d d d d 9 d d d 9 d 9 d 9 9 9 9 9 9 9 9 9 9 9 9 d d f f f f f . .
            . . . . . . . . f f f f d d d d d d d d d d d d d 9 9 d d d d d d d f . . . . . .
            . . . . . . . . . . . . f d d d d d d d d d d d d d d d d d d d f f . . . . . . .
            . . . . . . . . . . . . . f d d d d d d d d d d d d d d d f f f . . . . . . . . .
            . . . . . . . . . . . . . f d d d d d d d d d d d d d d f . . . . . . . . . . . .
            . . . . . . . . . . . . . . f f d d d d d d d d d d d d f . . . . . . . . . . . .
            . . . . . . . . . . . . . . . f d f d d d d d d d d f f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . f f d d f f f f f d f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . f f . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . f . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . f f 6 f f . . . f d d f . . . . . . . . . . . . .
            . . . . . . f 6 d 6 6 6 f . f f d d f f . . . . . . . . . . . .
            . . . . . f 6 d d d d 6 f f d d d d d d f . . . . . . . . . . .
            . . . f f d d d d d d 6 6 f d d d d d d f . . . . . . . . . . .
            . . f 6 d d d d f d d d 6 d d d d d d d d f . . . . . . . . . .
            . f d d d f f f f d d d 6 d d 1 8 8 1 d d f . . . . . . . . . .
            f d f f f . . . . f d d d 8 1 1 d d 1 1 1 f f . f f f f . . . .
            f d f . . . . . . f d d 8 1 1 1 1 1 1 1 1 1 6 f 6 6 6 6 f . . .
            f d f . . . . . . . f d 8 1 1 d d d d 1 1 1 6 6 d 6 d d f . . .
            f d f . . . . . . . . f 8 1 d d 1 1 d d 1 1 d d d d d d d f . .
            f 8 f . . . . . . . f d 8 8 8 d 1 1 d 8 1 1 d d f f f d d 6 f .
            f d f . . . . . . f 6 d 8 8 1 1 d d 1 1 8 1 f f . f d f d d f .
            f d f . . . . . f d d d f d 1 1 1 1 1 8 d f . . . f d f f d d f
            f d f . . . . f d d f f . f d d d d d d f . . . . . f 6 f f d f
            f d f . . . f d f f . . f 8 d f f f f d 1 f . . . . f d f f d f
            f 6 f . . . f d f . . . f 8 1 d d d d 1 1 f . . . . . f . f d f
            f 6 6 f . . . f 8 f . . . f 1 1 1 1 1 1 f . . . . . . . . f d f
            . f f . . . . . f . . . . . f 1 1 1 1 f . . . . f . . . . f d f
            . . . . . . . f d f . . . . . f f f 1 f . . . f 6 f . . . f d f
            . . . . . . . f d f . . . . . f . . f . . . . . f . . . f 1 f .
            . . . . . . . f d f . . . . f 8 f . . . . . . . . f f f f 6 f .
            . . . . . . f d d f . . . . . f . . . . . . . . f d d d f f 6 f
            . . . . . . . f f . . . . . . . . . . . . . . . . f f f f d f .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . f 6 d 6 f
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . f f f .
        `,
        img`
            . . . . f . f . . . . . .
            . . . f e f 5 f . . . . .
            . . f 4 5 5 2 f . . . . .
            . . f 9 8 8 8 f . . . . .
            . . . f 8 8 8 f . . . . .
            . . f d f f f . . . . . .
            . f 5 5 d 4 f . . . f . .
            f 5 d 4 5 d f f f f 5 f .
            . f d d d f d 9 4 5 f f .
            . f d 8 5 f 4 4 f f 4 5 f
            f 4 f d f d f f . . f f .
            . f d 5 f 5 f . . . . . .
            . f f f f d f f . . . . .
            f d d d d 4 d d f . . . .
            . f f f f f f f . . . . .
        `,
        img`
            . . . . . . . f . . . . . . . .
            . . . . . . f 6 f . . . . . f .
            . . . . . . f 6 6 f . . . f 1 f
            . . . . . f 6 1 1 f . . . f c f
            . . . f f . f 1 1 f . . f 1 f .
            . . f 3 3 f d f 1 f . . f c f .
            . f b b c d 3 d d 3 f f c f . .
            f b 3 3 c c 3 3 3 f . f c b f .
            f b 3 c 3 c 3 3 3 d f b b f . .
            f b 3 c 3 c d 3 3 f 3 3 f . . .
            f b 3 3 3 c d d f . f b f . . .
            . f b 3 c 3 3 c f . . f . . . .
            . . f b d 3 3 d 3 f f . . . . .
            . . . f d f f f f d 3 f . . . .
            . . . f d f . . . f d f . . . .
            . . f d f . . . . f 3 f . . . .
            . . f 3 f . . . f 3 f . . . . .
            . f d f . . . . . f . . . . . .
            . f 3 f . . . . . . . . . . . .
            f 3 f . . . . . . . . . . . . .
            . f f f f f f f f f f . . . . .
            . f d d d d d d d d d f . . . .
            . . f f f f f f f f f . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 3 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 3 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . f 2 2 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 2 f . . . . . . . . . . . . .
            . . . . . . . . . . . . . f 2 f . . . . . . . . . . . . . .
            . f f . . . . . . . . . . f 3 f . . . . f . . . . . . . . .
            f 3 3 f f . . . . . f f f f 3 f . . . f 3 f . . . . . . . .
            . f f 3 3 f f . f f 9 8 8 8 3 f f . f f 3 f . . . . . . . .
            . f 3 f f 2 3 f 9 9 8 8 8 8 8 8 8 f b 3 f . . . . . . . . .
            . . f . . f f 3 3 b 8 8 8 8 8 8 8 8 8 b c f f f . . . . . .
            . . . . . f 9 9 b 9 8 8 8 9 d 8 d d 8 8 8 8 8 8 f f . f f .
            . . . . . f 9 9 9 9 9 8 8 8 8 8 8 8 8 8 8 8 8 8 8 8 f 8 8 f
            . . . . . f d d 9 d 9 9 8 8 d d d d d 9 9 8 8 8 f f f d d f
            . . . . . . f f d f d d d d f f f f f d d d d d f . . f f .
            . . . . . . . . f . f f f f . . . . . f f f f f . . . . . .
        `,
        img`
            . . . . . . . . . . . . . . . . . . . . . f f . . .
            . . . . . . . . . . . . . . . . . . . . f 3 2 f . .
            . . . . . . . . . . . . . . . . . . . f f 3 3 f f .
            . . . . . . . . . . . . . . . . . . f 4 f f f f 5 f
            . . . . . . . . . . . . . . . . . . . f 4 4 5 5 f .
            . . . . . . . . . . . . f . . . . . . . f 5 f f . .
            . . . . . . . . f . f f 5 f . . . . . . f 5 f . . .
            . . . . . . . f 8 f 3 f 5 9 f . . . . . f 5 f . . .
            . . . . . . . f 8 4 5 5 3 5 f . . . . . f 5 f . . .
            . . . . . . . f 9 8 8 2 8 2 f . . . . f 4 f . . . .
            . . . . . . . . f 9 8 8 8 8 f . . . . f 5 f . . . .
            . . . . . . . . f 9 8 8 8 8 f . . . . f 5 f . . . .
            . . . . f f f . f 9 9 8 8 8 f . . . . f 5 f . . . .
            . . . f 5 5 5 f d f f f f f 5 f . . f f 9 f . . . .
            . . f 5 4 5 5 d d d d d d d d 5 f f d d 5 f . . . .
            . . f 4 4 4 4 5 d d d 3 d 3 d 4 d d f f 5 f . . . .
            . . f 4 d d d d 5 d d 5 d 5 d f f f . f 5 f . . . .
            . . f d d d d d 4 5 5 5 5 5 5 f . . . f 5 f . . . .
            . f d d d d d d 4 5 5 5 5 5 5 f . . . f 5 f . . . .
            f 5 d f f 3 d d 4 5 5 5 5 5 5 f . . f 4 f . . . . .
            f d f . f d 3 3 4 4 5 5 5 5 5 f . . f 5 f . . . . .
            . f 8 f . f d d 4 4 5 5 5 5 5 f . . f 5 f . . . . .
            . . f . . f d d d 4 4 4 5 5 5 f . . f 5 f . . . . .
            . . . . . f d d d 4 4 4 4 4 4 f . . f 5 f . . . . .
            . . . . . f d d d d d d d d d f . . f 5 f . . . . .
            . . . . f d d d d 3 3 5 5 5 3 f . . f 5 f . . . . .
            . . . . f d d d d d d 5 5 5 d f . . f 5 f . . . . .
            . . . . f d d d d d d d d d d f . . f 5 f . . . . .
            . . . . f d d d d d f d d d d f . . f 5 f . . . . .
            . . . . . f f f d 5 d f f f f . . f 4 f . . . . . .
            . . . . . . f 4 f f f . . . . . . f 4 f . . . . . .
            . . . . . . . f . . . . . . . . . f 4 f . . . . . .
            . . . . . . . . . . . . . . . . . f 4 f . . . . . .
            . . . . . . . . . . . . . . . . . f 5 f . . . . . .
            . . . f f f f f f f f f f f f f f f f . . . . . . .
            . . f d d d d d d d d d d d d d d d d f . . . . . .
            . . . f f f f f f f f f f f f f f f f f f f f . . .
            . . . . . . . . . . . . . . . . . f d d d d d f . .
            . . . . . . . . . . . . . . . . . . f f f f f . . .
        `,
        img`
            . . . . . . . . . . . . . . . f . . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 f . . . . . . . . . . . . . .
            . . . . . . . . . . . . . . f 6 6 f . . . . . . . . f f . . .
            . . . . . . . . . . . . . . f 6 6 f . . . . . . . f 3 2 f . .
            . . . . . . . . . . . f . f 6 6 d 6 f . . . . . f f 3 3 f f .
            . . . . . . . . . . f d f f f f 6 f f . . . . f 4 f f f f 5 f
            . . . . . . . . . . f d d 2 3 f f f d f . . . . f 4 4 5 5 f .
            . . . . . . . . . . . f 2 2 2 3 3 3 2 f . . . . . f 5 f f . .
            . . . . . . . . . . . . f f 2 2 2 2 f . . . . . . f 5 f . . .
            . . . . . . . . . . . . f 2 2 5 5 2 5 f . . . . . f 5 f . . .
            . . . . . . f . . . . . f 3 2 5 2 2 f . . f . . . f 5 f . . .
            . . . . . f 2 f f f f f d d 2 d 5 5 f f f 2 f . f 4 f . . . .
            . . . . . f 2 3 2 2 2 d d d 2 2 d 5 f 2 3 2 f . f 5 f . . . .
            . . f . . f 2 2 2 2 2 d d d d 3 2 2 d 2 2 2 f . f 5 f . . . .
            . f 8 f . f 3 3 2 2 3 d d d d d 3 d d 2 2 3 f . f 5 f . . . .
            . f 8 8 f f d d 3 3 d 3 3 2 d d d d 2 3 3 d f . f 5 f . . . .
            f 8 9 9 f d d d d d d 3 3 3 d d d d 3 d d f . . f 2 f . . . .
            f 9 2 3 f d d d d d d 3 3 2 2 2 3 2 2 d d f f f 3 5 f . . . .
            . f f d d d d f d d d 3 3 3 2 2 3 2 2 d d d d d f 5 f . . . .
            . . f d d d 2 f d d d 3 3 3 3 3 3 3 3 f 3 d d d f 5 f . . . .
            . . . f f f f . f 3 3 3 3 3 2 2 3 2 3 f f f f f f 5 f . . . .
            . . . . . . . . f d d 3 3 3 3 3 3 3 3 f . . . f 4 f . . . . .
            . . . . . . . . f 3 d 3 3 3 2 2 3 2 3 f . . . f 5 f . . . . .
            . . . . . . . . f 3 d 3 3 3 3 3 3 3 3 f . . . f 5 f . . . . .
            . . . . . . . . f d d d d d 4 5 5 5 e f . . . f 5 f . . . . .
            . . . . . . . . f d d 3 3 3 d d d d d f . . . f 5 f . . . . .
            . . . . . . . f d d d d d d d d d d d d f . . f 5 f . . . . .
            . . . . . . . f d d d d d d 3 3 3 d d d d f . f 5 f . . . . .
            . . . . . . . f d d d d d f f f f d d 3 2 f . f 5 f . . . . .
            . . . . . . f d 3 2 d f f . . . f f d 3 3 f . f 5 f . . . . .
            . . . . . . f d 3 3 f . . . . f 2 3 d d f . . f 5 f . . . . .
            . . . . . . f d d f . . . . . f 2 2 f f . . f 4 f . . . . . .
            . . . . . f 2 3 f . . . . . f 3 f f . . . . f 4 f . . . . . .
            . . . . . f 2 2 f . . . . . f 2 f . . . . . f 4 f . . . . . .
            . . . . f 3 f f . . . . . . . f . . . . . . f 4 f . . . . . .
            . . . . f 2 f . . . . . . . . . . . . . . . f 5 f . . . . . .
            . . . . . f . . . . . . . . . . . . . . . . . f . . . . . . .
            . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .
            . . . f f f f f f f f f f f f f f f f f f f f f f f f . . . .
            . . f d d d d d d d d d d d d d d d d d d d d d d d d f . . .
            . . . f f f f f f f f f f f f f f f f f f f f f f f f . . . .
        `
    ]
