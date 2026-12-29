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
