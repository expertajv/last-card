// node check-flow.js : runs the real game.js (menus, turns, timers) through whole matches without graphics,
// and fails if a game ever stops moving. Time is simulated, so it is quick.
const fs = require('fs'), vm = require('vm'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const code = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
async function play(seed, opt) {
  let now = 0, q = [], id = 0, r = seed * 7919 + 1; const random = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
  const el = () => { const o = { style: { setProperty() {} }, dataset: {}, classList: { s: new Set(), add(x) { this.s.add(x); }, remove(x) { this.s.delete(x); }, contains(x) { return this.s.has(x); }, toggle(x, y) { y ? this.s.add(x) : this.s.delete(x); } }, hidden: false, textContent: '', innerHTML: '', children: [1], append() {}, remove() {}, focus() {}, setAttribute() {}, addEventListener() {}, getBoundingClientRect: () => ({ right: 0 }), click() { this.onclick && this.onclick({}); }, offsetWidth: 50 }; o.firstChild = { focus() {} }; return o; };
  const els = {}, store = { 'last-card-options': JSON.stringify(opt) }, later = (f, ms) => { q.push({ at: now + (ms || 0), f, id: ++id }); return id; }, nap = ms => new Promise(k => later(k, ms));
  const people = n => Array.from({ length: n }, (_, i) => i ? { a: { c: { name: 'P' + i, forget: .05 }, talk() {}, top: () => ({}) }, o: { x: 0, z: 1 } } : { o: { x: 0, z: 1 } });
  const cards = new Map(), Stage = { calm: false, HEX: [1, 2, 3, 4], PAL: {}, color: { set() {} }, seats: [], deckN: 0, w: 1400, h: 800, handBand: 100, handBase: [], camHome: {}, R: { setAnimationLoop() {} }, init: async () => {}, setPlayers: async n => { Stage.n = n; Stage.seats = people(n); return true; }, resize() {}, card(i) { if (!cards.has(i)) cards.set(i, {}); return cards.get(i); }, drop() {}, clear() {}, send() {}, setHand() {}, setDeck(n) { Stage.deckN = n; }, glowTo() {}, watch() {}, pickUp() {}, putDown() {}, mood() {}, party() {}, project: () => ({ x: 0, y: 0 }),
    botPlay: async (p, i, d, grab) => { await nap(500); grab(); await nap(700); }, botDraw: async (p, ids, take, keep) => { await nap(600); ids.forEach((_, i) => take(i)); await nap(600); keep(); } };
  const M = Object.create(Math); Object.getOwnPropertyNames(Math).forEach(k => { M[k] = Math[k]; }); M.random = random;
  const w = { Stage, THREE: {}, Math: M, console, document: { getElementById: k => els[k] || (els[k] = el()), createElement: el, documentElement: el(), activeElement: null }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } }, addEventListener() {}, setTimeout: later, clearTimeout: i => { q = q.filter(x => x.id !== i); } }; w.window = w; w.globalThis = w;
  vm.createContext(w); vm.runInContext(code('rules.js'), w); vm.runInContext(code('cafe.js'), w); vm.runInContext(code('game.js'), w);
  const settle = () => new Promise(k => setImmediate(k)); await settle(); await settle(); const L = w.LastCard; L.begin(); let last = '', since = 0, moves = 0, mine = 0;
  for (let i = 0; i < 400000; i++) {
    await settle(); const G = L.G; if (G) {
      if (G.phase === 'match' && !L.busy) return { ok: true, moves };
      const k = [G.round, G.turn, G.pile.length, G.deck.length, G.hands.map(h => h.length), G.called, G.exposed, G.phase, G.drawn, L.busy].join(); if (k !== last) { last = k; since = now; moves++; }
      if (now - since > 30000) return { ok: false, seed, opt, at: `player ${G.turn}, hands ${G.hands.map(h => h.length)}, called ${G.called}, busy ${L.busy}` };
      if (!L.busy && G.phase === 'round' && now > mine) { mine = now + 500; els['r-go'].click(); continue; }
      if (!L.busy && G.phase === 'play' && G.turn === 0 && now > mine) { mine = now + 400; const m = w.Rules.bot(G, 0, 1, random); if (m.t === 'play' && G.hands[0].length === 2 && !G.called[0] && random() < .6) L.act({ t: 'call', p: 0 }); else L.act(m); continue; }
    }
    q.sort((a, b) => a.at - b.at); if (q.length) { const t = q.shift(); now = Math.max(now, t.at); t.f(); } else now += 500;
  }
  return { ok: false, seed, at: 'never ended' };
}
if (!isMainThread) (async () => { const out = { bad: [], games: 0, moves: 0 }; for (let s = workerData; s < 240; s += 4) { const r = await play(s, { n: 2 + s % 5, lv: s % 3, goal: s % 4 ? 0 : 200, stack: !!(s & 1), until: !!(s & 2), seven: !!(s & 4), sound: false }); out.games++; if (r.ok) out.moves += r.moves; else out.bad.push(r); } parentPort.postMessage(out); })();
else Promise.all([0, 1, 2, 3].map(i => new Promise((ok, no) => new Worker(__filename, { workerData: i }).on('message', ok).on('error', no)))).then(a => { const bad = a.flatMap(x => x.bad); console.log(a.reduce((s, x) => s + x.games, 0), 'matches,', a.reduce((s, x) => s + x.moves, 0), 'steps,', bad.length, 'stuck'); bad.slice(0, 4).forEach(b => console.log(' ', b.at)); process.exit(bad.length ? 1 : 0); }).catch(e => { console.error(e); process.exit(1); });
