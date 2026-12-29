// node check-online.js : several people play whole online matches through the real game.js, against the real server/table.js,
// with network delays, people walking out and people falling asleep. Fails if a game gets stuck or anybody is sent a card they should not know.
const fs = require('fs'), vm = require('vm'), Rules = require('./rules.js'), makeTable = require('./server/table.js'), code = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
async function match(seed) {
  let now = 0, q = [], id = 0, r = seed * 7919 + 1; const random = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const later = (f, ms) => { q.push({ at: now + (ms || 0), f, id: ++id }); return id; }, stop = i => { q = q.filter(x => x.id !== i); }, nap = ms => new Promise(k => later(k, ms));
  const people = 1 + seed % 4, size = Math.max(2, people + seed % 3), H = Array.from({ length: people }, (_, i) => 'u' + i), copy = o => JSON.parse(JSON.stringify(o));
  const room = { code: 'ABCDE', host: 'u0', size, status: 'waiting', opts: { stack: !!(seed & 1), until: !!(seed & 2), sevenZero: !!(seed & 4), goal: seed % 5 ? 0 : 200 }, seats: H.map((player, seat) => ({ seat, player, name: '<b>' + player, look: ['maya', 'maya', 'dev', 'zara'][seat] })) };
  let game = null, leaks = 0, sent = 0, clash = 0; const C = [];
  const audit = (to, m) => { // everything sent to one person must be their own cards or cards on the table
    if (!m?.game || !game) return m; sent++; const g = m.game, st = game.state, me = st.people.findIndex(x => x.id === to), v = g.view, seen = new Set([...v.pile, ...v.hands[0]]);
    if (v.hands.slice(1).some(h => typeof h !== 'number') || typeof v.deck !== 'number' || v.rng !== undefined || (v.phase === 'play' && v.open)) leaks++;
    if (v.hands[0].some(c => typeof c !== 'number')) leaks++; for (const e of g.ev) { if (e.t === 'draw' && e.p && e.ids) leaks++; if (e.t === 'mayplay' && e.p) leaks++; }
    if (g.v === game.v && JSON.stringify(v.hands[0]) !== JSON.stringify(st.hands[me])) leaks++; if (/"u\d"/.test(JSON.stringify({ ...g, people: 0 })) || g.people.some(x => x.bot !== !x.id)) leaks++; /* ids belong only in the list of people, which the seat list shows anyway */ return m;
  };
  const db = { load: async () => { await nap(10 + random() * 40); return copy({ room, game: game && { v: game.v, state: game.state, wait: game.wait, since: now - game.at } }); },
    save: async (c, old, state, wait, status, msgs) => { await nap(10 + random() * 40); if ((game?.v || 0) !== old) { clash++; return false; } game = { v: old + 1, state: copy(state), wait, at: now }; room.status = status; msgs.forEach(m => { audit(m.to, m.body); const b = copy(m.body); later(() => C[+m.to[1]]?.hear(b), 30 + random() * 400); }); return true; } };
  const handle = makeTable(Rules, random);
  const client = i => {
    const el = () => { const o = { style: { setProperty() {} }, dataset: {}, classList: { s: new Set(), add(x) { this.s.add(x); }, remove(x) { this.s.delete(x); }, contains(x) { return this.s.has(x); }, toggle(x, y) { y ? this.s.add(x) : this.s.delete(x); } }, hidden: false, textContent: '', innerHTML: '', children: [1], append() {}, remove() {}, focus() {}, setAttribute() {}, addEventListener() {}, getBoundingClientRect: () => ({ right: 0 }), click() { this.onclick && this.onclick({}); }, offsetWidth: 50 }; o.firstChild = { focus() {} }; return o; };
    const els = {}, cards = new Map(), P = n => Array.from({ length: n }, (_, k) => k ? { a: { c: { name: 'P' + k, forget: .05 }, talk() {}, top: () => ({}) }, o: { x: 0, z: 1 } } : { o: { x: 0, z: 1 } });
    const St = { calm: false, HEX: [1, 2, 3, 4], PAL: {}, color: { set() {} }, seats: [], deckN: 0, w: 1400, h: 800, handBand: 100, handBase: [], camHome: {}, R: { setAnimationLoop() {} }, init: async () => {}, setPlayers: async n => { await nap(300); St.n = n; St.seats = P(n); return true; }, resize() {}, card(k) { if (!cards.has(k)) cards.set(k, {}); return cards.get(k); }, rename(a, b) { if (cards.has(a)) { cards.set(b, cards.get(a)); cards.delete(a); } }, drop(k) { cards.delete(k); }, clear() { cards.clear(); }, send() {}, setHand() {}, setDeck(n) { St.deckN = n; }, glowTo() {}, watch() {}, pickUp() {}, putDown() {}, mood() {}, party() {}, project: () => ({ x: 0, y: 0 }), botPlay: async (p, k, d, grab) => { await nap(500); grab(); await nap(700); }, botDraw: async (p, ids, take, keep) => { await nap(600); ids.forEach((_, k) => take(k)); await nap(600); keep(); } };
    const M = Object.create(Math); Object.getOwnPropertyNames(Math).forEach(k => { M[k] = Math[k]; }); M.random = random; let bad = 0;
    const w = { Stage: St, THREE: {}, Math: M, performance: { now: () => now }, console: { log() {}, warn() {}, error(e) { bad++; w.err = e; } }, document: { hidden: false, getElementById: k => els[k] || (els[k] = el()), createElement: el, documentElement: el(), activeElement: null, addEventListener() {} }, localStorage: { getItem: () => JSON.stringify({ sound: false }), setItem() {}, removeItem() {} }, addEventListener() {}, setTimeout: later, clearTimeout: stop }; w.window = w; w.globalThis = w; w.Online = { open_() {} };
    vm.createContext(w); for (const f of ['rules.js', 'cafe.js', 'game.js']) vm.runInContext(code(f), w);
    const me = { w, els, i, awake: true, next: 0, restores: 0, get bad() { return bad; }, send: async (op, more) => { await nap(40 + random() * 200); if (!me.awake) throw Error('offline'); const m = audit('u' + i, copy(await handle(db, 'u' + i, { op, code: 'ABCDE', ...more }))); await nap(40 + random() * 200); return m; }, hear(m) { if (!me.awake) return; const o = w.LastCard.online, g = m.game; if (o.on && o.on.id === g.id) o.push(g); else o.start(g, me.send); } }; return me;
  };
  const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(k => setImmediate(k)); };
  for (let i = 0; i < people; i++) C.push(client(i)); await settle(); const walk = seed % 7 === 3 && people > 1 ? people - 1 : -1, doze = seed % 7 === 5 && people > 1 ? people - 1 : -1; let last = -1, since = 0, begun = false;
  for (let k = 0; k < 300000; k++) {
    await settle(); if (!begun) { begun = true; C[0].send('start', { fill: size > people }).then(m => C[0].hear(m)); }
    if (game && game.v !== last) { last = game.v; since = now; } if (now - since > 240000) return { ok: false, seed, at: 'stuck at v' + last + ' turn ' + game?.state.turn + ' phase ' + game?.state.phase };
    if (game && game.v > 14 && walk >= 0 && C[walk].awake) { C[walk].awake = false; room.seats = room.seats.filter(s => s.player !== 'u' + walk); C.forEach(c => c.awake && c.w.LastCard.online.nudge()); } if (game && game.v > 14 && doze >= 0) C[doze].awake = false;
    if (game?.state.phase === 'match' && C.every(c => !c.awake || (!c.w.LastCard.busy && c.w.LastCard.online.on?.v === game.v))) {
      for (const c of C) if (c.awake) { const G = c.w.LastCard.G, st = game.state, me = st.people.findIndex(x => x.id === 'u' + c.i); if (JSON.stringify([...G.hands[0]].sort()) !== JSON.stringify([...st.hands[me]].sort()) || G.scores[0] !== st.scores[me]) return { ok: false, seed, at: 'a screen disagrees with the server' }; if (c.bad) return { ok: false, seed, at: 'error on screen: ' + (c.w.err?.stack || c.w.err) }; if (/<b>/.test(c.els['r-tb'].innerHTML)) return { ok: false, seed, at: 'a name was used as HTML' }; }
      return { ok: !leaks, seed, at: leaks + ' leaks', moves: game.v, sent, clash };
    }
    for (const c of C) if (c.awake && now > c.next) { const L = c.w.LastCard, G = L.G; if (!L.online.on || !G || L.busy) continue; c.next = now + 300 + random() * 1500;
      if (G.phase === 'round') c.els['r-go'].onclick(); else if (G.phase === 'play') { if (G.exposed === 0) L.act({ t: 'call', p: 0 }); else if (G.exposed > 0 && random() < .5) L.act({ t: 'catch', p: 0, who: G.exposed }); else if (G.turn === 0) { const m = c.w.Rules.bot({ ...G, lacks: G.hands.map(() => [0, 0, 0, 0]) }, 0, 1, random); if (m.t === 'play' && G.hands[0].length === 2 && !G.called[0] && random() < .6) L.act({ t: 'call', p: 0 }); else L.act(m); } } }
    q.sort((a, b) => a.at - b.at); if (q.length && q[0].at <= now + 200) { const t = q.shift(); now = Math.max(now, t.at); t.f(); } else now += 200;
  }
  return { ok: false, seed, at: 'never ended' };
}
const { Worker, isMainThread, workerData, parentPort } = require('worker_threads'), N = +process.argv[2] || 84;
if (!isMainThread) (async () => { const out = []; for (let s = workerData[0]; s < workerData[1]; s += 4) out.push(await match(s)); parentPort.postMessage(out); })();
else Promise.all([0, 1, 2, 3].map(i => new Promise((ok, no) => new Worker(__filename, { workerData: [i, N] }).on('message', ok).on('error', no)))).then(a => { a = a.flat(); const bad = a.filter(x => !x.ok), sum = k => a.reduce((s, x) => s + (x[k] || 0), 0); console.log(a.length, 'online matches,', sum('moves'), 'moves,', sum('sent'), 'messages checked for leaks,', sum('clash'), 'clashes handled,', bad.length, 'failed'); bad.slice(0, 5).forEach(b => console.log(' seed', b.seed, b.at)); process.exit(bad.length ? 1 : 0); }).catch(e => { console.error(e); process.exit(1); });
