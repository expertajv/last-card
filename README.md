# Last Card

A realistic 3D colour-and-number card game at a round table, played in the browser against one to five lifelike opponents, picked from a cast of eleven.

**Play:** double-click `Start.command` on a Mac, or run `python3 serve.py` and open http://localhost:8123. It needs internet for three.js and the fonts.

## Files

| File | What it does |
|---|---|
| `rules.js` | The rules and the bots. No graphics, so a multiplayer server can run the same file. `view()` hides other players' hands. |
| `people.js` | The people: motion capture, arm reach, fingers, eyes, faces |
| `scene.js` | The room, table, cards and seats |
| `game.js` | Turns, menus, sound and saved games |
| `cafe.js` | the café music (made in the page), everyone's lines, and their English and Hindi voices (recorded with Kokoro; `source/voice/record.mjs` makes them again) |
| `check.js` | `node check.js` plays thousands of bot games and checks the rules |
| `check-flow.js` | `node check-flow.js` plays whole matches through `game.js` and fails if one gets stuck |
| `assets/` | Converted models, motion and textures |
| `source/` | Scripts that download and convert the originals (the originals are not in the repository) |

## Next

Multiplayer.

## Credits

People and motion capture: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT). Room, chair and materials: [Poly Haven](https://polyhaven.com) (CC0). 3D engine: [three.js](https://threejs.org) (MIT). See `LICENSES.txt`.
