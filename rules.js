// Rules of the game. No drawing, no timers: state in, events out.
// The page runs this now; a multiplayer server can run the same file later.
(function (root) {
  const COLORS = ['red', 'yellow', 'green', 'blue'];
  // 108 cards: per colour one 0, two each of 1-9, skip, reverse, +2; then 4 wild and 4 wild +4
  const CARDS = [];
  for (let c = 0; c < 4; c++) {
    CARDS.push({ c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2']) CARDS.push({ c, v }, { c, v });
  }
  for (let i = 0; i < 4; i++) CARDS.push({ c: 4, v: 'wild' });
  for (let i = 0; i < 4; i++) CARDS.push({ c: 4, v: '+4' });

  let api = {};
  const points = id => { const v = CARDS[id].v; return v === 'wild' || v === '+4' ? 50 : v.length > 1 ? 20 : +v; };

  function rnd(s) { // seeded, so a server and a replay agree
    if (api.random) return api.random(); // online the server supplies real randomness: a seed could be worked out from your own cards
    let t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // opts: { stack, until, sevenZero, goal }  goal 0 = a single round
  function create(n, opts, seed) {
    const s = { n, opts: Object.assign({ stack: true, until: false, sevenZero: false, goal: 200 }, opts), rng: seed | 0, scores: Array(n).fill(0), round: 0, starter: 0 };
    s.starter = Math.floor(rnd(s) * n);
    deal(s);
    return s;
  }
  function deal(s) {
    s.round++;
    s.deck = shuffle(s, CARDS.map((_, i) => i));
    s.hands = Array.from({ length: s.n }, () => s.deck.splice(-7));
    // the first card is always a number
    let k = s.deck.length - 1;
    while (CARDS[s.deck[k]].v.length > 1) k--;
    s.pile = s.deck.splice(k, 1);
    s.color = CARDS[s.pile[0]].c;
    s.dir = 1; s.turn = s.starter; s.pending = 0; s.drawn = -1;
    s.called = Array(s.n).fill(false); s.exposed = -1;
    s.lacks = Array.from({ length: s.n }, () => [0, 0, 0, 0]); // public knowledge: drew instead of playing this colour
    s.phase = 'play'; s.winner = -1; s.gain = 0;
  }

  const step = (s, from, k = 1) => (((from + s.dir * k) % s.n) + s.n) % s.n;
  const top = s => CARDS[s.pile[s.pile.length - 1]];

  function legal(s, id) {
    const a = CARDS[id], t = top(s);
    if (s.drawn >= 0 && id !== s.drawn) return false;
    if (s.pending) return a.v === '+4' || (a.v === '+2' && t.v === '+2');
    return a.c === 4 || a.c === s.color || a.v === t.v;
  }
  const playable = (s, p) => s.phase === 'play' && s.turn === p ? s.hands[p].filter(id => legal(s, id)) : [];

  function take(s, p, k, ev, why) {
    const ids = [];
    while (k-- > 0) {
      if (!s.deck.length) {
        if (s.pile.length < 2) break;
        const keep = s.pile.pop();
        s.deck = shuffle(s, s.pile); s.pile = [keep];
        if (ids.length) ev.push({ t: 'draw', p, ids: ids.splice(0), why });
        ev.push({ t: 'shuffle' });
      }
      const id = s.deck.pop(); s.hands[p].push(id); ids.push(id);
    }
    if (ids.length) { ev.push({ t: 'draw', p, ids, why }); s.lacks[p] = [0, 0, 0, 0]; }
    if (s.hands[p].length > 1) s.called[p] = false;
    return ids;
  }

  function pass(s, ev) {
    if (s.hands[s.turn].length > 1) s.called[s.turn] = false;
    s.drawn = -1; s.turn = step(s, s.turn); ev.push({ t: 'turn', p: s.turn });
  }

  function apply(s, a) { // returns a list of events, or null when the move is not allowed
    const ev = [], p = a.p;
    if (a.t === 'next') {
      if (s.phase !== 'round') return null;
      s.starter = s.winner; deal(s); return [{ t: 'deal' }];
    }
    if (s.phase !== 'play') return null;
    if (a.t === 'call') {
      const n = s.hands[p].length;
      if (s.called[p] || !((n === 2 && s.turn === p) || (n === 1 && s.exposed === p))) return null;
      s.called[p] = true; if (s.exposed === p) s.exposed = -1;
      return [{ t: 'call', p }];
    }
    if (a.t === 'catch') {
      if (s.exposed < 0 || s.exposed === p || a.who !== s.exposed) return null;
      const who = s.exposed; s.exposed = -1;
      ev.push({ t: 'caught', p: who, by: p }); take(s, who, 2, ev, 'caught');
      return ev;
    }
    if (s.turn !== p) return null;

    if (a.t === 'draw') {
      if (s.drawn >= 0) return null;
      s.exposed = -1;
      if (s.pending) { const k = s.pending; s.pending = 0; take(s, p, k, ev, 'penalty'); pass(s, ev); return ev; }
      const color = s.color;
      let got = take(s, p, 1, ev, 'turn');
      if (s.opts.until) while (got.length && !legal(s, got[0])) got = take(s, p, 1, ev, 'turn');
      s.lacks[p][color] = 1;
      if (got.length && legal(s, got[0])) { s.drawn = got[0]; ev.push({ t: 'mayplay', p, id: got[0] }); }
      else pass(s, ev);
      return ev;
    }
    if (a.t === 'pass') { if (s.drawn < 0) return null; pass(s, ev); return ev; }
    if (a.t !== 'play') return null;

    const h = s.hands[p], at = h.indexOf(a.id);
    if (at < 0 || !legal(s, a.id)) return null;
    const card = CARDS[a.id], last = h.length === 1;
    if (card.c === 4 && !last && !(a.color >= 0 && a.color < 4)) return null;
    const swap = s.opts.sevenZero && card.v === '7' && !last;
    if (swap && !(a.who >= 0 && a.who < s.n && a.who !== p)) return null;

    s.exposed = -1; s.drawn = -1;
    h.splice(at, 1); s.pile.push(a.id);
    s.color = card.c < 4 ? card.c : (a.color >= 0 ? a.color : s.color);
    ev.push({ t: 'play', p, id: a.id, color: s.color });
    if (card.v === '+2') s.pending += 2;
    if (card.v === '+4') s.pending += 4;
    if (card.v === 'rev') { s.dir = -s.dir; ev.push({ t: 'reverse', dir: s.dir }); }

    if (!h.length) {
      if (s.pending) { const k = s.pending; s.pending = 0; take(s, step(s, p), k, ev, 'penalty'); }
      s.gain = 0; s.hands.forEach(x => x.forEach(id => { s.gain += points(id); }));
      s.scores[p] += s.gain; s.winner = p;
      s.phase = s.scores[p] >= s.opts.goal ? 'match' : 'round';
      ev.push({ t: 'win', p, gain: s.gain });
      return ev;
    }
    if (h.length === 1) { if (!s.called[p]) { s.exposed = p; ev.push({ t: 'exposed', p }); } }
    else s.called[p] = false;

    const rotate = s.opts.sevenZero && card.v === '0';
    if (swap || rotate) {
      if (swap) [s.hands[p], s.hands[a.who]] = [s.hands[a.who], s.hands[p]];
      else { const old = s.hands.slice(); old.forEach((x, i) => { s.hands[step(s, i)] = x; }); }
      s.exposed = -1; s.called = s.hands.map(x => x.length === 1);
      s.lacks = s.hands.map(() => [0, 0, 0, 0]);
      ev.push({ t: 'swap', p, who: swap ? a.who : -1 });
    }

    let k = 1;
    if (card.v === 'skip' || (card.v === 'rev' && s.n === 2)) { ev.push({ t: 'skip', p: step(s, p) }); k = 2; }
    if (s.pending && !s.opts.stack) {
      const v = step(s, p), m = s.pending; s.pending = 0;
      take(s, v, m, ev, 'penalty'); ev.push({ t: 'skip', p: v }); k = 2;
    }
    s.turn = step(s, p, k);
    ev.push({ t: 'turn', p: s.turn });
    return ev;
  }

  // What one player is allowed to see. A server sends this, never the full state.
  function view(s, me) {
    const v = JSON.parse(JSON.stringify(s));
    v.deck = s.deck.length; delete v.rng;
    v.hands = s.hands.map((h, i) => i === me ? h.slice() : h.length);
    if (s.turn !== me) v.drawn = -1;
    return v;
  }

  // Bots look only at their own hand and at what everyone can see. level 0-2
  function bot(s, p, level, random = Math.random) {
    const can = playable(s, p), h = s.hands[p];
    if (!can.length) return { t: s.drawn >= 0 ? 'pass' : 'draw', p };
    const count = [0, 0, 0, 0]; h.forEach(id => { if (CARDS[id].c < 4) count[CARDS[id].c]++; });
    const next = step(s, p), nextLow = s.hands[next].length <= 2;
    const others = s.hands.map((x, i) => i === p ? 99 : x.length);
    const danger = Math.min(...others) <= 2;
    const pickColor = () => {
      if (!level) return Math.floor(random() * 4);
      let best = 0, bs = -1e9;
      for (let c = 0; c < 4; c++) { const v = count[c] * 2 + (level > 1 ? s.lacks[next][c] * (nextLow ? 6 : 1.5) : 0) + random() * .5; if (v > bs) { bs = v; best = c; } }
      return best;
    };
    let id = can[Math.floor(random() * can.length)];
    if (level) {
      let bs = -1e9;
      for (const c of can) {
        const k = CARDS[c]; let v = random() * (level > 1 ? .6 : 3);
        if (k.c < 4) v += (count[k.c] - 1) * 1.1 + points(c) * (danger ? .35 : .06);
        else v += danger ? 5 : -7 - (k.v === '+4' ? 1 : 0);
        if (k.v === '+2' || k.v === 'skip' || k.v === 'rev') v += nextLow ? 9 : -.8;
        if (k.v === '+4' && nextLow) v += 9;
        if (level > 1 && k.c < 4) v += s.lacks[next][k.c] * (nextLow ? 5 : 1);
        if (h.length === 2 && level > 1) { const rest = CARDS[h.find(x => x !== c)]; if (rest.c === 4 || rest.c === k.c || rest.v === k.v) v += 4; }
        if (s.opts.sevenZero && k.v === '7') v += h.length - 1 > Math.min(...others) ? 8 : -8;
        if (s.opts.sevenZero && k.v === '0') v += h.length - 1 > s.hands[step(s, p, -1)].length ? 6 : -6;
        if (v > bs) { bs = v; id = c; }
      }
    }
    const a = { t: 'play', p, id };
    if (CARDS[id].c === 4) a.color = pickColor();
    if (s.opts.sevenZero && CARDS[id].v === '7' && h.length > 1) a.who = others.indexOf(Math.min(...others));
    return a;
  }

  api = { COLORS, CARDS, points, create, apply, legal, playable, view, bot, step, top };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
