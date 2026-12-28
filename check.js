// node check.js : plays thousands of games between bots and checks the rules hold
const R = require('./rules.js'), assert = require('assert'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const PARTS = 4, part = isMainThread ? -1 : workerData; // the same games, shared between four cores
const id = (c, v, k = 0) => R.CARDS.map((x, i) => [x, i]).filter(([x]) => x.c === c && x.v === v)[k][1];
assert.equal(R.CARDS.length, 108);
// hand-made situations
function set(n, opts, hands, top) { const s = R.create(n, opts, 1); s.turn = 0; const used = new Set([...hands.flat(), top]); s.hands = hands; s.pile = [top]; s.color = R.CARDS[top].c; s.deck = [...Array(108).keys()].filter(i => !used.has(i)); return s; }
let s = set(3, { stack: true }, [[id(0, '+2'), id(0, '5'), id(0, '6')], [id(1, '+2'), id(1, '5')], [id(2, '5'), id(2, '6')]], id(0, '1'));
R.apply(s, { t: 'play', p: 0, id: id(0, '+2') }); assert(s.turn === 1 && s.pending === 2);
assert.equal(R.apply(s, { t: 'play', p: 1, id: id(1, '5') }), null, 'must stack or take');
R.apply(s, { t: 'play', p: 1, id: id(1, '+2') }); assert(s.pending === 4 && s.turn === 2 && s.exposed === 1);
R.apply(s, { t: 'draw', p: 2 }); assert(s.hands[2].length === 6 && s.turn === 0 && s.exposed === -1);
s = set(3, { stack: false }, [[id(0, '+2'), id(0, '5'), id(0, '6')], [id(1, '5'), id(1, '6')], [id(2, '5'), id(2, '6')]], id(0, '1'));
R.apply(s, { t: 'play', p: 0, id: id(0, '+2') }); assert(s.hands[1].length === 4 && s.turn === 2 && !s.pending);
s = set(2, {}, [[id(0, 'rev'), id(0, '5'), id(0, '6')], [id(1, '5'), id(1, '6')]], id(0, '1'));
R.apply(s, { t: 'play', p: 0, id: id(0, 'rev') }); assert.equal(s.turn, 0, 'reverse with two players = play again');
s = set(3, {}, [[id(0, '5'), id(0, '6')], [id(1, '5'), id(1, '7')], [id(2, '5'), id(2, '6')]], id(0, '1'));
R.apply(s, { t: 'play', p: 0, id: id(0, '5') }); assert.equal(s.exposed, 0);
R.apply(s, { t: 'catch', p: 2, who: 0 }); assert.equal(s.hands[0].length, 3);
s = set(3, {}, [[id(0, '5'), id(0, '6')], [id(1, '5'), id(1, '7')], [id(2, '5'), id(2, '6')]], id(0, '1'));
assert(R.apply(s, { t: 'call', p: 0 })); R.apply(s, { t: 'play', p: 0, id: id(0, '5') }); assert.equal(s.exposed, -1);
s = set(3, {}, [[id(4, '+4')], [id(1, '5')], [id(2, 'skip')]], id(0, '1'));
R.apply(s, { t: 'play', p: 0, id: id(4, '+4') }); assert(s.hands[1].length === 5 && s.winner === 0 && s.gain >= 25);

let moves = 0, longest = 0;
if (!isMainThread) {
for (let g = part; g < 6000; g += PARTS) {
  const n = 2 + g % 5, s = R.create(n, { stack: !!(g & 1), until: !!(g & 2), sevenZero: !!(g & 4), goal: g % 3 ? 0 : 200 }, g * 7919);
  let m = 0;
  while (s.phase !== 'match') {
    if (s.phase === 'round') assert(R.apply(s, { t: 'next' }));
    const p = s.turn, a = R.bot(s, p, g % 3);
    if (a.t === 'play' && s.hands[p].length === 2 && Math.random() < .7) R.apply(s, { t: 'call', p });
    assert(R.apply(s, a), 'bot made an illegal move ' + JSON.stringify(a));
    if (s.exposed >= 0 && Math.random() < .5) assert(R.apply(s, { t: 'catch', p: (s.exposed + 1) % n, who: s.exposed }));
    const all = [...s.deck, ...s.pile, ...s.hands.flat()];
    assert(all.length === 108 && new Set(all).size === 108, 'cards lost');
    assert(R.view(s, 0).hands.slice(1).every(x => typeof x === 'number'));
    if (++m > 20000) throw Error('endless game, players ' + n + ' ' + JSON.stringify(s.opts));
  }
  moves += m; longest = Math.max(longest, m);
}
// does the harder bot actually win more? 1 sharp vs 3 easy, fair share is 25%
const wins = [1, 2].map(lv => { let w = 0; for (let g = part; g < 4000; g += PARTS) { const s = R.create(4, { goal: 0 }, g * 31 + lv); while (s.phase === 'play') { const p = s.turn; if (s.hands[p].length === 2) R.apply(s, { t: 'call', p }); R.apply(s, R.bot(s, p, p ? 0 : lv)); } if (s.winner === 0) w++; } return w; });
parentPort.postMessage({ moves, longest, wins });
} else Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((ok, no) => new Worker(__filename, { workerData: i }).on('message', ok).on('error', no)))).then(a => {
  const sum = f => a.reduce((x, y) => x + f(y), 0);
  console.log('against three easy bots (fair share 25%): normal wins', (sum(x => x.wins[0]) / 40).toFixed(1) + '%, sharp wins', (sum(x => x.wins[1]) / 40).toFixed(1) + '%');
  console.log('all good,', sum(x => x.moves), 'moves checked, longest game', Math.max(...a.map(x => x.longest)));
}).catch(e => { console.error(e); process.exit(1); });
