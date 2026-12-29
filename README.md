# Last Card

A realistic 3D colour-and-number card game at a round table, played in the browser against one to five lifelike opponents, in one of six real places, picked from a cast of eleven, or online with friends (beta).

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
| `online.js` | Playing with friends (beta): accounts, tables, invite links, and coming back after losing connection |
| `voice.js` | Talking at an online table: voices go straight between the players' browsers and move their characters' lips |
| `server/` | The online table: the database setup (`.sql`) and the server that deals and checks every move. `node server/build.js` packs it with `rules.js` into `function.js`, a Supabase Edge Function named `table` |
| `check-online.js` | `node check-online.js` plays simulated online matches and checks that nobody is sent another player's cards |
| `assets/` | Converted models, motion and textures |
| `source/tools/place.mjs` | Turns a Poly Haven panorama into a new place for the table; list it in `PLACES` in `scene.js` |
| `source/` | Scripts that download and convert the originals (the originals are not in the repository) |

## Next

A free relay for voices on networks that block direct calls, and a way to reset a forgotten password.

## Credits

People and motion capture: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT). Room, chair and materials: [Poly Haven](https://polyhaven.com) (CC0). 3D engine: [three.js](https://threejs.org) (MIT). See `LICENSES.txt`.
