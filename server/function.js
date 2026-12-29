// Made by server/build.js from rules.js and server/table.js. Change those, not this.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
const Rules = (() => { const module = { exports: {} };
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

return module.exports; })();
const makeTable = (() => { const module = { exports: {} };
// One online table. Holds the real cards, checks every move with rules.js, and tells each player only what they may know.
// No network code here: `db` loads and saves, so check-online.js can run the same file without Supabase.
function makeTable(Rules, random) {
  Rules.random = random;
  const HUMAN = 45000; // how long a person may think before the computer plays for them
  const LOOKS = { maya: 'Maya', dev: 'Dev', elena: 'Elena', arthur: 'Arthur', valentina: 'Valentina', marcus: 'Marcus', zara: 'Zara', theo: 'Theo', sofia: 'Sofia', nina: 'Nina', clara: 'Clara' };
  const fail = m => { throw Object.assign(new Error(m), { said: true }); };
  const COST = { deal: 5000, play: 1000, draw: 900, swap: 1200, shuffle: 600, skip: 500, win: 2000 }; // roughly how long each takes to watch
  const here = (room, G, p) => !!G.people[p].id && room.seats.some(s => s.player === G.people[p].id && !s.away); // sitting here, and their game is still answering

  // how long until the computer may step in
  function patience(room, G, ev) {
    if (G.phase !== 'play') return 0; const watch = ev.reduce((a, e) => a + (COST[e.t] || 200), 0);
    if (G.exposed >= 0 && !G.looked && G.people.some((x, p) => p !== G.exposed && !here(room, G, p))) return watch + 2400;
    if (!here(room, G, G.turn)) return watch + 500 + (G.exposed >= 0 ? 1800 : 0);
    return watch + HUMAN;
  }
  // everything one player may see, turned so that they sit at 0
  function view(G, me) {
    const n = G.n, r = p => p < 0 ? p : (p - me + n) % n, turn = a => a.map((_, i) => a[(i + me) % n]), over = G.phase !== 'play';
    return { n, opts: G.opts, scores: turn(G.scores), round: G.round, starter: r(G.starter), deck: G.deck.length, hands: turn(G.hands).map((h, i) => i ? h.length : h.slice()), open: over ? turn(G.hands) : undefined, pile: G.pile.slice(-14), depth: G.pile.length, color: G.color, dir: G.dir, turn: r(G.turn), pending: G.pending, drawn: G.turn === me ? G.drawn : -1, called: turn(G.called), exposed: r(G.exposed), phase: G.phase, winner: r(G.winner), gain: G.gain };
  }
  function events(G, ev, me) {
    const n = G.n, r = p => p < 0 ? p : (p - me + n) % n;
    return ev.filter(e => e.t !== 'mayplay' || e.p === me).map(e => {
      const o = { ...e }; for (const k of ['p', 'by', 'who']) if (k in o) o[k] = r(o[k]);
      if (e.t === 'draw' && e.p !== me) { o.n = e.ids.length; delete o.ids; } return o;
    });
  }
  function message(room, G, v, ev, me, wait) {
    const n = G.n; return { game: { code: room.code, v, id: G.id, rank: G.people.slice(0, me).filter(x => x.id).length, wait, ev: events(G, ev, me), view: view(G, me), people: G.people.map((_, i) => { const p = (i + me) % n, x = G.people[p]; return { id: x.id, name: x.name, look: x.look, bot: !x.id, gone: !!x.id && !here(room, G, p) }; }) } };
  }

  function start(room, uid, fill) {
    if (room.host !== uid && !room.seats.find(s => s.player === room.host)?.away) fail('Only the host can deal'); const P = [...room.seats].sort((a, b) => a.seat - b.seat).map(s => ({ id: s.player, name: s.name, look: s.look }));
    const free = Object.keys(LOOKS).filter(k => !P.some(x => x.look === k)); if (fill) while (P.length < room.size) { const k = free.shift(); P.push({ id: null, look: k, name: LOOKS[k] }); }
    if (P.length < 2) fail('You need at least one more player'); const G = Rules.create(P.length, room.opts, 0);
    G.people = P; G.id = Math.floor(random() * 2 ** 48).toString(36); return [G, [{ t: 'deal' }]];
  }
  function auto(G, p, late) { // the computer plays one turn
    const ev = late ? [{ t: 'auto', p }] : []; const m = Rules.bot(G, p, 1, random);
    if (m.t === 'play' && G.hands[p].length === 2 && !G.called[p] && (late || random() > .2)) ev.push(...(Rules.apply(G, { t: 'call', p }) || []));
    return ev.concat(Rules.apply(G, m) || []);
  }
  function tick(room, G, since) {
    if (G.phase !== 'play') return null; const x = G.exposed;
    if (x >= 0 && !G.looked) { // give the computer players one chance to notice a missed call
      const eyes = G.people.map((_, p) => p).filter(p => p !== x && !here(room, G, p));
      if (eyes.length) { if (since < 1800) return null; G.looked = true; if (random() < (here(room, G, x) ? .7 : .4)) return Rules.apply(G, { t: 'catch', p: eyes[Math.floor(random() * eyes.length)], who: x }); if (here(room, G, G.turn)) return []; }
    }
    return auto(G, G.turn, here(room, G, G.turn));
  }

  const num = (x, max) => Number.isInteger(x) && x >= 0 && x < max ? x : undefined;
  return async function handle(db, uid, q) {
    const code = String(q?.code || '').toUpperCase(); if (!/^[A-Z2-9]{5}$/.test(code)) fail('No table has that code');
    for (let go = 0; go < 5; go++) { // if somebody else moved at the same moment, look again and retry
      const { room, game } = await db.load(code); if (!room) fail('That table has closed'); if (!room.seats.some(s => s.player === uid)) fail('You are not at this table'); room.seats.find(s => s.player === uid).away = false; // whoever is asking is clearly here
      let G = game?.state, v = game?.v || 0, ev = null; const live = !!G && room.status === 'playing', me = live ? G.people.findIndex(x => x.id === uid) : -1;
      const calm = () => G.phase === 'play' && room.seats.find(s => s.player === G.people[G.turn].id && !s.away)?.fresh || 0; // somebody who just came back gets time to look before the computer steps in
      const now = () => { const m = message(room, G, v, [], me, Math.max(0, game.wait - game.since, calm())); m.game.snap = true; return m; }; // the whole table as it stands, with nothing to animate
      if (q.op === 'start') { if (live) fail('The game has already started'); [G, ev] = start(room, uid, q.fill !== false); }
      else {
        if (!live) { if (q.op === 'sync') return { game: null }; fail('No game is running here'); } if (me < 0) fail('You are not in this game');
        if (q.op === 'sync') return now();
        if (q.op === 'tick') {
          const early = game.wait - game.since, gone = G.phase === 'play' && !here(room, G, G.turn) && game.since > 2500; if (q.v !== v || calm() > 0 || (early > 0 && !gone)) return now();
          ev = tick(room, G, game.since); if (!ev) return now();
        } else if (q.op === 'act') {
          const a = q.a || {}, t = ['play', 'draw', 'pass', 'call', 'catch', 'next'].includes(a.t) ? a.t : fail('Unknown move'), m = { t, p: me };
          if (t === 'play') { m.id = num(a.id, 108); m.color = num(a.color, 4); } if (num(a.who, G.n) !== undefined) m.who = (a.who + me) % G.n;
          ev = Rules.apply(G, m); if (!ev) return { ...now(), refused: true };
        } else fail('Unknown request');
      }
      if (ev.some(e => e.t === 'exposed')) G.looked = false; const wait = patience(room, G, ev), over = G.phase === 'match', to = [...new Set(G.people.filter(x => x.id && room.seats.some(s => s.player === x.id)).map(x => x.id))];
      const say = id => message(room, G, v + 1, ev, G.people.findIndex(x => x.id === id), wait);
      if (await db.save(code, v, G, wait, over ? 'waiting' : 'playing', to.filter(id => id !== uid).map(id => ({ to: id, body: say(id) })))) return say(uid);
    }
    fail('The table is busy. Try again.');
  };
}
if (typeof module !== 'undefined') module.exports = makeTable;

return module.exports; })();
const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const key = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; } catch { return null; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const sb = createClient(Deno.env.get('SUPABASE_URL'), key, { auth: { persistSession: false, autoRefreshToken: false } });
const rpc = async (f, a) => { const { data, error } = await sb.rpc(f, a); if (error) throw error; return data; };
const db = { load: c => rpc('game_load', { c }), save: (c, old_v, new_state, new_wait, new_status, msgs) => rpc('game_save', { c, old_v, new_state, new_wait, new_status, msgs }) };
const handle = makeTable(Rules, secure);
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer /i, ''); if (!jwt) return reply({ error: 'Sign in first' }, 401);
    const { data, error } = await sb.auth.getUser(jwt); if (error || !data?.user) return reply({ error: 'Sign in first' }, 401); // the person is whoever Supabase says they are, never what the request claims
    const text = await req.text(); if (text.length > 2000) return reply({ error: 'Too long' }, 413);
    return reply(await handle(db, data.user.id, JSON.parse(text)));
  } catch (e) { if (e?.said) return reply({ error: e.message }); console.error(e); return reply({ error: 'The table had a problem. Try again.' }, 500); }
});
