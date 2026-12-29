// Runs a game: turns the player's taps and the bots' choices into rule actions, and rule events into motion.
{
const $ = id => document.getElementById(id), { CARDS, COLORS } = Rules, S = Stage, calm = S.calm;
const wait = ms => new Promise(r => setTimeout(r, ms)), rand = a => a[Math.floor(Math.random() * a.length)];
const KEY = 'last-card-v1', OPT = 'last-card-options';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} } };
let opt = Object.assign({ n: 4, lv: 1, goal: 200, stack: true, until: false, seven: false, sound: true, music: true, voice: true, lang: 1, place: 0, cast: [] }, store.get(OPT));
let G = null;          // rules state
let shown = null;      // what the table shows right now: it trails G while cards are in the air
let busy = false, run = 0, timers = [], sel = -1, asking = null;

/* ---------- sound ---------- */
let AC = null, noise = null;
const wake = () => { if (AC || !opt.sound) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); noise = AC.createBuffer(1, AC.sampleRate * .3, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; Cafe.start(AC); } catch {} };
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
function swish(at = 0, f = 2600, v = .16) { if (!AC || !opt.sound) return; const s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime + at; s.buffer = noise; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .4, t + .13); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); s.connect(b).connect(g).connect(AC.destination); s.start(t, Math.random() * .1, .16); }
function note(f, at = 0, d = .16, v = .13, type = 'triangle') { if (!AC || !opt.sound) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + .02); }
const snd = { play() { swish(0, 1900, .22); note(150, .03, .09, .2, 'sine'); }, draw: i => swish(i * .09, 3000, .12), turn() { note(660, 0, .12, .08); note(880, .08, .16, .08); }, bad() { note(190, 0, .13, .1, 'square'); }, hit() { [330, 262, 196].forEach((f, i) => note(f, i * .09, .2, .13)); }, rev() { [440, 554, 660, 554].forEach((f, i) => note(f, i * .05, .1, .09)); }, call() { [784, 1047].forEach((f, i) => note(f, i * .09, .25, .14)); }, win() { [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * .11, .4, .14)); }, lose() { [392, 349, 311, 262].forEach((f, i) => note(f, i * .16, .35, .11)); } };

/* ---------- words ---------- */
const bot = p => S.seats[p]?.a, name = p => p ? bot(p).c.name : 'You';
const label = id => { const k = CARDS[id], v = { skip: 'skip', rev: 'reverse', wild: 'wild', '+4': 'wild +4' }[k.v] || k.v; return k.c < 4 ? COLORS[k.c] + ' ' + v : v; };
let toastT; function toast(t, ms = 1100) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); }
let net = null; // set while playing online: { send, v, id, q, code, rank }
function speak(p, k, chance = 1, fill) {
  if (net) return; // real people do the talking online
  const a = bot(p); if (!a || Math.random() > chance || (Cafe.talking && !Cafe.FIRST.has(k))) return; const s = Cafe.line(a.c.key, k, fill); if (!s) return;
  if (a.sex === 'f' && !a.locked && Math.random() < .6) { a.look.copy(S.camHome); a.tease(Math.random() < .4); }
  const hide = ms => { clearTimeout(a.bt); a.bt = setTimeout(() => a.bub.classList.remove('on'), ms); }, len = .35 + s.length * .055; let spoken = 0;
  Cafe.say(a.c.key, s, { start(d) { spoken = d; }, end() { a.talk(0); hide(600); } }); a.bub.textContent = s; a.bub.lang = opt.lang ? 'hi' : 'en'; a.bub.classList.add('on'); a.talk(spoken || Math.min(3, len), spoken ? Cafe.level : null); hide(spoken ? spoken * 1000 + 900 : Math.max(1900, len * 1000 + 700)); // without a voice, the bubble and the lips still work
}
const someone = not => { const L = [...Array(G.n).keys()].filter(p => p && p !== not); return L.length ? rand(L) : 0; };

/* ---------- table bookkeeping ---------- */
const order = ids => ids.slice().sort((a, b) => a - b); // ids already run by colour, then number, wild last
function fan(p) { const h = shown.hands[p]; if (!p) { S.setHand(h); return; } h.forEach((id, i) => Object.assign(S.card(id), { i, n: h.length, p })); tags(); }
function tags() { for (let p = 1; p < S.n; p++) { const a = bot(p), n = shown ? shown.hands[p].length : 0; a.cnt.textContent = n; a.cnt.hidden = !shown; a.tag.classList.toggle('low', n === 1); a.tag.classList.toggle('on', !!shown && shown.turn === p); } }
let sat = ''; const crew = (n, c) => S.team ? S.team(n, c).map(k => S.CAST[k].key) : [n]; // who is, and who should be, at the table
async function seats(n, cast = opt.cast) {
  const want = cast[0]?.look ? cast.map(x => x.look + x.name) : crew(n, cast); sat = ''; $('tags').innerHTML = ''; if (!await S.setPlayers(n, cast)) return false; sat = want.join();
  for (let p = 1; p < n; p++) { const a = bot(p); a.tag = document.createElement('div'); a.tag.className = 'tag'; a.tag.append(a.c.name); a.cnt = document.createElement('b'); a.tag.append(a.cnt); a.bub = document.createElement('div'); a.bub.className = 'bub';  $('tags').append(a.tag, a.bub); }
  Cafe.people(net ? [] : S.seats.slice(1).map(x => x.a.c.key)); S.focusT = 0; tags(); band(); return true;
}
const aside = on => { const m = $('menu').getBoundingClientRect(), x = on && S.w > S.h * .8 && S.w > 700 ? m.right / 2 : 0; if (x !== (S.shiftX || 0)) { S.shiftX = x; S.resize(); band(); } };
const band = () => document.documentElement.style.setProperty('--band', S.handBand + (S.h < 520 ? 0 : 12) + 'px');
function turnTo(p) {
  shown.turn = p; S.glowTo(p); tags(); S.seats.forEach((x, i) => { if (x.a) x.a.think = i === p; }); S.watch(p);
}
function restore() { // put everything in place at once, for a saved game
  S.clear(); shown = { hands: G.hands.map((h, p) => p ? h.slice() : order(h)), turn: G.turn }; S.setDeck(G.deck.length); S.color.set(S.HEX[G.color]); S.dir = G.dir;
  shown.hands.forEach((h, p) => { h.forEach(id => { Object.assign(S.card(id), { zone: p ? 'bot' : 'hand', p }); }); fan(p); if (p && h.length) S.pickUp(p); });
  shown.pile = G.pile.slice(-12); const base = G.pile.length - shown.pile.length; shown.pile.forEach((id, i) => Object.assign(S.card(id), { zone: 'pile', i: base + i })); shown.depth = G.pile.length; turnTo(G.turn);
}

/* ---------- events to motion ---------- */
async function show(ev, my) {
  const live = () => my === run, t = calm ? .5 : 1;
  switch (ev.t) {
    case 'deal': {
      S.clear(); S.glowOn = 0; S.setDeck(108); shown = { hands: G.hands.map(() => []), turn: -1, pile: [], depth: 0 }; tags(); S.color.set(S.PAL.cream); S.dir = 1;
      await wait(250); const mine = [];
      S.watch(-1); for (let k = 0; k < 7; k++) for (let i = 0; i < G.n; i++) {
        if (!live()) return; const p = Rules.step(G, G.starter, i), id = G.hands[p][k]; S.card(id); S.setDeck(107 - k * G.n - i); if (!p) mine.push(id);
        S.send(id, 'stack', { to: { p, i: k }, dur: .34, arc: .012, spin: .9 }); snd.draw(0); await wait(calm ? 12 : Math.max(48, 92 - G.n * 6));
      }
      await wait(420 * t); if (!live()) return;
      G.hands.forEach((h, p) => { shown.hands[p] = p ? h.slice() : order(mine); fan(p); if (p) S.pickUp(p); shown.hands[p].forEach((id, i) => S.send(id, p ? 'bot' : 'hand', { to: { p }, dur: .75, arc: p ? .02 : .04, delay: p ? .12 * p : i * .03 })); }); snd.draw(0); snd.draw(2);
      await wait(700 * t);
      await wait(380 * t); if (!live()) return; const id = G.pile[0]; S.card(id); S.setDeck(G.deck.length); S.send(id, 'pile', { to: { i: 0 }, arc: .09, dur: .6 }); shown.pile = [id]; shown.depth = 1; snd.play(); S.color.set(S.HEX[G.color]); await wait(560 * t); if (!live()) return;
      turnTo(G.turn); if (G.round === 1 || G.turn) toast(G.turn ? name(G.turn) + ' starts' : 'You start', 900); speak(someone(), 'hello', .85); break;
    }
    case 'play': {
      const h = shown.hands[ev.p], out = () => { h.splice(h.indexOf(ev.id), 1); fan(ev.p); if (ev.p && !h.length) S.putDown(ev.p); }; shown.pile.push(ev.id);
      if (ev.p) { await S.botPlay(ev.p, ev.id, shown.depth++, () => { snd.draw(0); out(); }); if (!live()) return; snd.play(); } else { out(); S.send(ev.id, 'pile', { to: { i: shown.depth++ }, dur: .46, arc: .05 }); snd.play(); await wait(330 * t); }
      while (shown.pile.length > 14) S.drop(shown.pile.shift());
      await wait(110 * t); if (!live()) return; S.color.set(S.HEX[ev.color]);
      const c = CARDS[ev.id]; if (c.c === 4 && h.length) { toast(COLORS[ev.color][0].toUpperCase() + COLORS[ev.color].slice(1) + '!'); if (c.v === 'wild') speak(ev.p, 'wild', .8, { c: COLORS[ev.color] }); await wait(260 * t); }
      if ((c.v === '+2' || c.v === '+4') && h.length) { speak(ev.p, 'give', .55); S.mood(ev.p, 1, 1.4); }
      if (h.length === 1) speak(someone(ev.p), 'warn', .3);
      break;
    }
    case 'draw': {
      const mine = !ev.p, hit = ev.why !== 'turn'; if (hit) { toast((mine ? 'You draw ' : name(ev.p) + ' draws ') + ev.ids.length, 1200); snd.hit(); S.mood(ev.p, -1, 2.4); if (ev.why === 'penalty') speak(ev.p, 'hit', .75); $('due').hidden = true; }
      if (!mine) { await S.botDraw(ev.p, ev.ids, () => { S.setDeck(Math.max(0, S.deckN - 1)); snd.draw(0); }, () => { shown.hands[ev.p].push(...ev.ids); fan(ev.p); S.pickUp(ev.p); }); if (!hit) speak(ev.p, 'draw', .3); await wait(150 * t); break; }
      for (const id of ev.ids) { if (!live()) return; S.card(id); S.setDeck(Math.max(0, S.deckN - 1)); shown.hands[ev.p].push(id); if (mine) shown.hands[0] = order(shown.hands[0]); fan(ev.p); S.send(id, mine ? 'hand' : 'bot', { dur: .5, arc: .05 }); snd.draw(0); await wait((ev.ids.length > 3 ? 110 : 170) * t); }
      await wait(260 * t); break;
    }
    case 'shuffle': {
      const keep = shown.pile.pop(); shown.pile.forEach((id, i) => S.send(id, 'deck', { delay: i * .03, dur: .4, arc: .06, kill: true })); shown.pile = [keep]; shown.depth = 1; S.card(keep).i = 0; toast('Shuffling the pile', 900); for (let i = 0; i < 5; i++) snd.draw(i); await wait(650 * t); S.setDeck(107 - G.hands.reduce((a, h) => a + h.length, 0)); break;
    }
    case 'reverse': S.dir = ev.dir; snd.rev(); if (G.n > 2) { toast('Reverse!', 800); speak(someone(), 'rev', .3); } await wait(330 * t); break;
    case 'skip': if (ev.p) S.mood(ev.p, -1, 1.5); speak(ev.p, 'skip', .5); if (!$('toast').classList.contains('on')) toast(ev.p ? name(ev.p) + ' misses a turn' : 'You miss a turn', 950); await wait(520 * t); break;
    case 'swap': {
      toast(ev.who < 0 ? 'Every hand moves along!' : ev.p && ev.who ? name(ev.p) + ' swaps with ' + name(ev.who) : ev.p ? name(ev.p) + ' takes your hand!' : 'You swap with ' + name(ev.who), 1300); snd.rev();
      shown.hands = G.hands.map((h, p) => p ? h.slice() : order(h)); shown.hands.forEach((h, p) => { h.forEach((id, i) => S.send(id, p ? 'bot' : 'hand', { to: { p }, dur: .9, arc: .16, delay: i * .02 })); fan(p); if (p) S.pickUp(p); }); await wait(950 * t); break;
    }
    case 'auto': toast(ev.p ? name(ev.p) + ' ran out of time' : 'Time’s up. The computer plays for you', 1500); await wait(500 * t); break;
    case 'call': snd.call(); if (net && ev.p) toast(name(ev.p) + ': last card!', 1100); if (ev.p) { speak(ev.p, 'call'); S.mood(ev.p, 1); } else toast('Last card!', 900); await wait(260 * t); break;
    case 'caught': toast(ev.p ? 'Caught ' + name(ev.p) + '!' : name(ev.by) + ' caught you!', 1300); if (ev.p) speak(ev.p, 'caught'); if (ev.by) { speak(ev.by, 'gotcha'); S.mood(ev.by, 1); } await wait(500 * t); break;
    case 'turn': turnTo(ev.p); if (!ev.p) snd.turn(); await wait(80); break;
    case 'win': {
      S.glowOn = 0; S.watch(ev.p); S.seats.forEach((x, p) => { if (x.a) { x.a.think = false; S.mood(p, p === ev.p ? 1 : -1, p === ev.p ? 6 : 3); } });
      if (ev.p) { speak(ev.p, 'win'); snd.lose(); } else { speak(1 + Math.floor(Math.random() * (G.n - 1)), 'lose'); snd.win(); S.party(); }
      toast(ev.p ? name(ev.p) + ' wins the round' : 'You win the round!', 1900); await wait(900 * t); if (!live()) return;
      shown.hands.forEach((h, p) => { if (p) { h.forEach((id, i) => S.send(id, 'show', { to: { p }, delay: i * .04, dur: .6, arc: .03 })); S.putDown(p); } }); await wait(1500 * t); break;
    }
  }
}

/* ---------- playing ---------- */
async function act(a) {
  if (net) return netAct(a);
  if (busy || !G) return false; const ev = Rules.apply(G, a); if (!ev) return false;
  timers.forEach(clearTimeout); timers = []; busy = true; const my = run; save(); S.dim = false; sel = -1; S.hover = -1; ui();
  for (const e of ev) { try { await show(e, my); } catch (err) { console.error(err); if (my === run) { restore(); break; } } if (my !== run) return true; } // if a movement fails, set the table straight and play on
  busy = false; next(); return true;
}
const later = (ms, fn) => { const my = run; timers.push(setTimeout(() => { if (my === run && !busy) fn(); }, ms)); };
function next() {
  ui(); if (G.phase !== 'play') { result(); return; }
  if (net) { netWait(); return; }
  const lv = opt.lv, x = G.exposed;
  if (x >= 0) { // somebody may notice a missed call
    const eyes = [...Array(G.n).keys()].filter(p => p && p !== x);
    if (eyes.length && Math.random() < (x ? .4 : 1) * [.4, .7, .92][lv]) later(x ? 1900 : [2300, 1800, 1450][lv] + Math.random() * 700, () => act({ t: 'catch', p: rand(eyes), who: x }));
  }
  if (!G.turn) { later(9000, () => { speak(someone(), 'chat', .5); }); later(20000, () => speak(someone(), 'slow')); }
  if (G.turn) {
    const p = G.turn, slow = x >= 0 ? 2700 : 0;
    const my = run; later(Math.max(slow, (calm ? 500 : 720) + Math.random() * 750), async () => {
      const m = Rules.bot(G, p, lv), h = G.hands[p];
      if (m.t === 'play' && h.length === 2 && !G.called[p] && Math.random() > Math.max(.02, [.38, .2, .09][lv] + bot(p).c.forget)) { if (await act({ t: 'call', p })) return; }
      if (!await act(m) && !busy && my === run) later(400, next); // never leave the table waiting
    });
  }
}
function ui() {
  const on = !!G && $('menu').hidden, my = on && !busy && !net?.asked && G.phase === 'play' && G.turn === 0, can = my ? Rules.playable(G, 0) : [];
  $('bar').hidden = !on || G.phase !== 'play'; $('open').hidden = !on;
  S.dim = my; S.play = new Set(can); S.deckHot = my && G.drawn < 0 && !can.length;
  const x = on && !busy && !net?.asked ? G.exposed : -1;
  $('draw').hidden = !my || G.drawn >= 0; $('draw').textContent = my && G.pending ? 'Take ' + G.pending : 'Draw a card'; $('draw').classList.toggle('hot', my && !can.length);
  $('keep').hidden = !my || G.drawn < 0;
  $('call').hidden = !(x === 0 || (my && G.hands[0].length === 2 && !G.called[0] && can.length));
  $('catch').hidden = !(x > 0); if (x > 0) $('catch').textContent = 'Catch ' + name(x) + '!';
  if (on && shown) { const d = G.pending; $('due').hidden = !d || busy; $('due').textContent = '+' + d; }
  if (!on) return;
  const t = CARDS[G.pile[G.pile.length - 1]]; let say = '';
  if (x > 0) say = name(x) + ' didn’t call it'; else if (x === 0) say = 'One card left. Call it!';
  else if (my) say = G.drawn >= 0 ? 'You drew ' + label(G.drawn) + '. Play it or keep it?' : G.pending ? (can.length ? 'Stack another, or take ' + G.pending : 'Nothing to stack') : can.length ? 'Your turn: ' + COLORS[G.color] + (t.c < 4 ? ' or ' + ({ skip: 'skip', rev: 'reverse' }[t.v] || t.v) : '') : 'Nothing fits. Draw a card';
  else if (!busy && G.turn > 0) say = name(G.turn) + ' is thinking'; else say = $('say').textContent;
  if (say && $('say').textContent !== say) $('say').textContent = say; $('say').hidden = !say;
}
function tryPlay(i) {
  if (!G || busy || net?.asked || asking || G.turn !== 0 || G.phase !== 'play') return; const id = shown.hands[0][i]; if (id === undefined) return;
  if (!Rules.legal(G, id)) { snd.bad(); $('say').textContent = G.drawn >= 0 ? 'Only the card you just drew' : 'That one doesn’t fit'; clearTimeout(tryPlay.t); tryPlay.t = setTimeout(ui, 1300); return; }
  const c = CARDS[id], last = G.hands[0].length === 1, a = { t: 'play', p: 0, id };
  if (c.c === 4 && !last) { asking = a; $('v-color').hidden = false; $('wheel').firstChild.focus({ preventScroll: true }); return; }
  if (c.v === '7' && G.opts.sevenZero && !last) { asking = a; $('who').innerHTML = ''; for (let p = 1; p < G.n; p++) { const b = document.createElement('button'); b.textContent = `${name(p)} (${G.hands[p].length} card${G.hands[p].length > 1 ? 's' : ''})`; b.onclick = () => { $('v-who').hidden = true; asking = null; act({ ...a, who: p }); }; $('who').append(b); } $('v-who').hidden = false; return; }
  act(a);
}
const unask = () => { asking = null; $('v-color').hidden = $('v-who').hidden = true; };

/* ---------- playing online: the server holds the cards, this page only shows what it is told ---------- */
let blank = 1000; const blanks = n => Array.from({ length: n }, () => blank++); // stand-ins for cards you may not see
const known = (v, hands) => ({ ...v, hands, deck: { length: v.deck }, open: undefined });
function netPrep(m) { // work out where every card ends up, and which blanks turn into real cards on the way
  const v = m.view, H = G.hands.map(h => h.slice()); let dir = G.dir;
  for (const e of m.ev) {
    if (e.t === 'deal') v.hands.forEach((h, p) => { H[p] = p ? blanks(7) : v.hands[0].slice(); });
    if (e.t === 'reverse') dir = e.dir;
    if (e.t === 'play') { const h = H[e.p]; if (e.p) { const x = h.splice(Math.floor(Math.random() * h.length), 1)[0]; e.ren = [[x, e.id]]; } else h.splice(h.indexOf(e.id), 1); }
    if (e.t === 'draw') { if (e.p) e.ids = blanks(e.n); H[e.p].push(...e.ids); }
    if (e.t === 'swap') { const old = H.map(h => h.slice()), to = i => e.who < 0 ? (i + dir + v.n) % v.n : i === e.p ? e.who : i === e.who ? e.p : i; e.ren = []; old.forEach((h, i) => { const j = to(i); if (i === j) return; H[j] = j ? blanks(h.length) : v.hands[0].slice(); h.forEach((id, k) => e.ren.push([id, H[j][k]])); }); }
    if (e.t === 'win' && v.open) { e.ren = []; H.forEach((h, p) => { if (p) { h.forEach((id, k) => e.ren.push([id, v.open[p][k]])); H[p] = v.open[p].slice(); } }); }
  }
  return H.every((h, p) => h.length === (p ? v.hands[p] : v.hands[0].length)) && H[0].every(id => v.hands[0].includes(id)) ? H : null;
}
const netFresh = v => known(v, v.hands.map((h, p) => p ? (v.open ? v.open[p].slice() : blanks(h)) : h.slice()));
async function netPump() {
  if (!net || net.pumping) return; const me = net, my = run; me.pumping = true; clearTimeout(net.tick);
  while (net === me && my === run && me.q.length) {
    if (me.q.length > 3 || (document.hidden && me.q.length > 1)) me.q.splice(0, me.q.length - 1); // too far behind to watch it all: jump to now
    if (me.v && me.q[0].v > me.v + 1 && !me.q[0].held) { me.q[0].held = true; await wait(400); continue; } // the one before it may still be on its way
    const m = me.q.shift(), whole = !m.snap && m.v === me.v + 1 && shown && G; if (m.v <= me.v) continue; me.v = m.v; me.last = m; busy = true; S.dim = false; sel = S.hover = -1; if (asking) unask();
    if (m.ev.some(e => e.t === 'deal')) { $('v-res').hidden = true; $('say').textContent = 'Dealing'; } const H = whole || (!m.snap && m.ev[0]?.t === 'deal') ? (G = G || netFresh(m.view), netPrep(m)) : null;
    if (H) { G = known(m.view, H); ui(); try { for (const e of m.ev) { if (e.ren) { e.ren.forEach(([a, b]) => S.rename(a, b)); if (e.t !== 'swap') shown.hands = shown.hands.map(h => h.map(id => (e.ren.find(r => r[0] === id) || [0, id])[1])); } await show(e, my); if (my !== run || net !== me) return; } } catch (err) { console.error(err); G = netFresh(m.view); restore(); } }
    else { G = netFresh(m.view); restore(); if (G.phase !== 'play') S.glowOn = 0; }
    netGone(m);
  }
  if (net !== me || my !== run) return; me.pumping = false; me.shownAt = performance.now(); busy = false; if ($('menu').hidden) next();
}
function netGone(m) { m.people.forEach((x, p) => { const a = p && bot(p); if (a) { a.tag.classList.toggle('away', x.gone); a.tag.title = x.gone ? 'Away. The computer is playing' : x.bot ? 'Computer player' : ''; } }); }
function netPush(m) { if (!net || !m || m.id !== net.id || m.code !== net.code || m.v <= net.v || net.q.some(x => x.v === m.v)) return; net.q.push({ ...m, at: performance.now() }); net.q.sort((a, b) => a.v - b.v); netPump(); }
async function netAsk(op, more) { const me = net; const m = await me.send(op, more); if (net === me && m?.game) netPush(m.game); return m; }
async function netAct(a) {
  if (!net || net.asked || busy || !G) return false; const me = net; me.asked = true; ui();
  try { const m = await netAsk('act', { a }); if (m?.refused && net === me && !me.q.length) toast('Too late for that', 900); return !m?.refused; } catch (e) { if (net === me) toast(e.message || 'No connection', 1600); return false; } finally { me.asked = false; if (net === me && !busy) ui(); }
}
function netWait() { // somebody has to nudge the server when it is the computer's turn; players take it in order, so usually only one does
  clearTimeout(net.tick); const me = net, m = me.last, left = m.wait - (performance.now() - m.at); me.tick = setTimeout(async () => { if (net !== me) return; if (busy || me.asked) { netWait(); return; } try { const was = me.v, r = await netAsk('tick', { v: me.v }); if (net === me && r?.game && me.v === was && !me.q.length) { m.wait = r.game.wait; m.at = performance.now(); if (!busy) netWait(); } } catch { if (net === me) me.tick = setTimeout(() => { if (net === me && !busy) netWait(); }, 3000); } }, Math.max(350 + Math.random() * 500, left + 60) + m.rank * 2200);
}
async function netStart(m, send) { // sit down at an online table
  run++; timers.forEach(clearTimeout); timers = []; unask(); if (net) clearTimeout(net.tick); Cafe.hush(); const my = run; net = { send, v: 0, id: m.id, code: m.code, q: [], pumping: true }; const me = net;
  $('v-res').hidden = $('menu').hidden = true; busy = true; G = shown = null; ui(); aside(false); $('bar').hidden = false; $('say').hidden = false; $('say').textContent = 'Sitting down';
  if (!await seats(m.people.length, m.people.slice(1)) || my !== run) return; S.clear(); S.setDeck(108); me.pumping = false; me.q.push({ ...m, at: performance.now() }); me.q.sort((a, b) => a.v - b.v); netPump();
}
function netEnd() { if (!net) return; clearTimeout(net.tick); net = null; run++; G = null; busy = false; sat = ''; $('v-res').hidden = true; S.clear(); }

/* ---------- rounds and menus ---------- */
const save = () => net || store.set(KEY, G && G.phase !== 'match' ? { G, lv: opt.lv, cast: sat.split(',') } : null);
async function begin(state, cast) {
  if (net) netEnd();
  run++; timers.forEach(clearTimeout); timers = []; unask(); $('v-res').hidden = $('menu').hidden = true; busy = false; aside(false); const my = run;
  if (state) { G = state; if (sat !== crew(G.n, cast).join()) { ui(); if (!await seats(G.n, cast) || my !== run) return; } if (G.phase !== 'play') { restore(); S.glowOn = 0; ui(); result(); return; } restore(); next(); return; }
  if (sat !== crew(opt.n, opt.cast).join() && (!await seats(opt.n) || my !== run)) return; G = Rules.create(opt.n, { stack: opt.stack, until: opt.until, sevenZero: opt.seven, goal: opt.goal }, (Math.random() * 2 ** 31) | 0);
  save(); busy = true; $('say').textContent = 'Dealing'; ui(); show({ t: 'deal' }, my).then(() => { if (my === run) { busy = false; next(); } });
}
function result() {
  const w = G.winner, over = G.phase === 'match', left = G.hands.map(h => h.length); ui();
  $('r-t').textContent = over && G.opts.goal ? (w ? name(w) + ' wins the match' : 'You win the match!') : w ? name(w) + ' wins' : 'You win!';
  $('r-p').textContent = `${w ? name(w) + ' scores' : 'You score'} ${G.gain} from the cards left in other hands.` + (over || !G.opts.goal ? '' : ` First to ${G.opts.goal} takes the match.`);
  const rows = [...Array(G.n).keys()].sort((a, b) => G.scores[b] - G.scores[a]);
  $('r-tb').innerHTML = `<tr><th>Player</th><th>Cards left</th><th>Score</th></tr>` + rows.map(p => `<tr class="${p === w ? 'w' : ''}"><td></td><td>${left[p]}</td><td>${G.scores[p]}</td></tr>`).join('');
  rows.forEach((p, i) => { const c = $('r-tb').querySelectorAll?.('td:first-child')[i]; if (c) c.textContent = name(p); }); // names online are typed by people, so never as HTML
  $('r-go').textContent = over ? (net ? 'Back to your table' : 'Play again') : 'Next round'; $('v-res').hidden = false; $('r-go').focus({ preventScroll: true });
}
function menu() {
  if (net) { window.Online.open_(); return; }
  run++; Cafe.hush(); timers.forEach(clearTimeout); timers = []; busy = false; unask(); $('v-res').hidden = true; $('menu').hidden = false; const sv = store.get(KEY); $('cont').hidden = !(sv && sv.G); ui(); $('due').hidden = true; S.deckHot = false; if (!shown) S.glowOn = 0; aside(true);
}
const seg = (id, k, items) => { $(id).innerHTML = items.map(([v, t]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}" ${opt[k] === v ? 'checked' : ''}>${t}</label>`).join(''); $(id).onchange = e => { opt[k] = +e.target.value; store.set(OPT, opt); if (k === 'n' && !($('cont').hidden === false && shown)) { G = null; idle(); } else if (k === 'n') { G = null; idle(); } }; };
async function idle() { // people waiting at the table behind the menu
  shown = null; if (sat !== crew(opt.n, opt.cast).join() && !await seats(opt.n)) return; S.clear(); S.setHand([]); S.setDeck(96); S.color.set(S.HEX[3]); S.dir = 1; S.glowOn = 0; S.watch(-1); [CARDS.findIndex(c => c.v === 'wild'), 7, 63, 41].forEach((id, i) => Object.assign(S.card(id), { zone: 'pile', i }));
  S.seats.forEach(x => { if (x.a) x.a.think = false; }); ui();
}

/* ---------- input ---------- */
const cv = $('cv'); let down = null;
cv.addEventListener('pointermove', e => { if (!G || !$('menu').hidden || asking) return; const i = S.pick(e.clientX, e.clientY); if (e.pointerType === 'mouse') { S.hover = sel = i; cv.style.cursor = i >= 0 || (S.onDeck(e.clientX, e.clientY) && !$('draw').hidden) ? 'pointer' : ''; } else if (down) { if (i >= 0) { S.hover = sel = i; } else if (e.clientY < S.h - S.handBand * 1.25) S.hover = sel = -1; } });
cv.addEventListener('pointerdown', e => { if (!G || !$('menu').hidden || asking) return; const i = S.pick(e.clientX, e.clientY); down = { i, was: sel, touch: e.pointerType !== 'mouse' }; if (i >= 0) { S.hover = sel = i; try { cv.setPointerCapture(e.pointerId); } catch {} } });
cv.addEventListener('pointerup', e => {
  if (!down) return; const d = down; down = null; if (!G || asking) return; const i = S.pick(e.clientX, e.clientY);
  if (i >= 0) { const wide = (S.handBase[i]?.sp || 99) >= 40 || shown.hands[0].length === 1; if (!d.touch ? i === d.i : (wide && i === d.i) || (i === d.i && d.was === i)) tryPlay(i); return; }
  if (S.onDeck(e.clientX, e.clientY)) { if (!$('draw').hidden) $('draw').click(); } else S.hover = sel = -1;
});
cv.addEventListener('pointercancel', () => { down = null; }); cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') S.hover = sel = -1; });
$('draw').onclick = () => act({ t: 'draw', p: 0 }); $('keep').onclick = () => act({ t: 'pass', p: 0 }); $('call').onclick = () => act({ t: 'call', p: 0 }); $('catch').onclick = () => act({ t: 'catch', p: 0, who: G.exposed });
const PIP = ['M12 1l9 11-9 11-9-11z', 'M12 1l3.2 7.2 7.8.8-5.9 5.2 1.7 7.7L12 18l-6.8 3.9 1.7-7.7L1 9l7.8-.8z', 'M3 3h18v18H3z', 'M12 2a10 10 0 100 20 10 10 0 000-20z'];
[0, 1, 3, 2].forEach(c => { const b = document.createElement('button'); b.style.background = S.HEX[c]; if (c === 1) b.style.color = S.PAL.ink; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PIP[c]}"/></svg>${COLORS[c][0].toUpperCase() + COLORS[c].slice(1)}`; b.onclick = () => { const a = asking; unask(); act({ ...a, color: c }); }; $('wheel').append(b); });
$('c-no').onclick = $('w-no').onclick = unask;
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (asking) unask(); else if (!$('v-how').hidden) $('v-how').hidden = true; else if (G && $('menu').hidden && $('v-res').hidden) menu(); return; }
  if (!G || !$('menu').hidden || asking || !$('v-res').hidden || e.metaKey || e.ctrlKey) return; const n = shown.hands[0].length, k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'arrowleft') { sel = sel < 0 ? (k === 'arrowright' ? 0 : n - 1) : (sel + (k === 'arrowright' ? 1 : -1) + n) % n; S.hover = sel; if (n) $('say').textContent = label(shown.hands[0][sel]); e.preventDefault(); }
  else if (k === 'enter' && document.activeElement?.tagName !== 'BUTTON' && sel >= 0) tryPlay(sel);
  else if (k === 'd' && !$('draw').hidden) $('draw').click(); else if (k === 'k' && !$('keep').hidden) $('keep').click();
  else if (k === 'l') { if (!$('catch').hidden) $('catch').click(); else if (!$('call').hidden) $('call').click(); }
});
$('menu').onsubmit = e => { e.preventDefault(); begin(); };
$('cont').onclick = () => { const s = store.get(KEY); if (s) { begin(s.G, s.cast || []); } };
$('open').onclick = menu; $('how').onclick = () => { $('v-how').hidden = false; }; $('h-no').onclick = () => { $('v-how').hidden = true; };
$('r-menu').onclick = menu;
$('r-go').onclick = () => { if (net) { if (G.phase === 'match') window.Online.open_(); else netAct({ t: 'next' }); return; } if (G.phase === 'match') { begin(); return; } $('v-res').hidden = true; busy = false; act({ t: 'next' }); };
const sndUI = () => { $('snd').textContent = opt.sound ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', opt.sound); };
const heard = () => Cafe.set({ sound: opt.sound, music: opt.music, voice: opt.voice, lang: opt.lang ? 'hi' : 'en' }); heard();
$('snd').onclick = () => { opt.sound = !opt.sound; store.set(OPT, opt); sndUI(); wake(); heard(); };
for (const [id, k] of [['o-music', 'music'], ['o-voice', 'voice']]) { $(id).checked = opt[k]; $(id).onchange = e => { opt[k] = e.target.checked; store.set(OPT, opt); heard(); }; }
for (const [id, k] of [['o-stack', 'stack'], ['o-until', 'until'], ['o-seven', 'seven']]) { $(id).checked = opt[k]; $(id).onchange = e => { opt[k] = e.target.checked; store.set(OPT, opt); }; }
if (S.PLACES) { seg('s-place', 'place', S.PLACES.map((p, i) => [i, p.name])); $('s-place').addEventListener('change', async () => { const was = S.where; toast('Moving the table', 1500); try { await S.go(opt.place); } catch (e) { console.warn(e); opt.place = was; store.set(OPT, opt); $('place-' + was).checked = true; toast('That place didn’t load. Check your connection', 2400); } }); }
seg('s-lang', 'lang', [[0, 'English'], [1, 'हिन्दी']]); $('s-lang').addEventListener('change', heard);
seg('s-n', 'n', [[2, '1'], [3, '2'], [4, '3'], [5, '4'], [6, '5']]); seg('s-lv', 'lv', [[0, 'Relaxed'], [1, 'Normal'], [2, 'Sharp']]); seg('s-goal', 'goal', [[0, 'One round'], [200, '200 points'], [500, '500 points']]);

function guests() { // tap somebody to invite them; whoever was picked longest ago makes room
  if (!S.CAST?.length) return; const at = crew(opt.n, opt.cast); $('s-who').innerHTML = S.CAST.map(c => `<label><input type="checkbox" value="${c.key}" ${at.includes(c.key) ? 'checked' : ''}>${c.name}</label>`).join('');
}
const invite = L => { opt.cast = L; store.set(OPT, opt); guests(); G = null; idle(); };
$('s-who').onchange = e => { const k = e.target.value, at = crew(opt.n, opt.cast); if (at.includes(k)) { e.target.checked = true; return; } invite([...at.slice(1), k]); $('s-who').querySelector(`[value=${k}]`).focus({ preventScroll: true }); };
$('mixup').onclick = () => { const L = S.CAST.map(c => c.key); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } const c = L.indexOf('clara'), e = L.indexOf('elena'); if (Math.max(c, e) < opt.n - 1) L.push(...L.splice(c, 1)); invite(L.slice(0, opt.n - 1)); }; // Clara and Elena own the same top, so chance never seats them together
$('s-n').addEventListener('change', () => guests()); guests();

/* ---------- start ---------- */
function labels() {
  const put = (el, x, y) => { el.style.transform = `translate(${x}px,${y}px)`; };
  for (let p = 1; p < S.n; p++) { const a = bot(p); if (!a?.tag) continue; const q = S.project(a.top()), w = a.tag.offsetWidth, x = Math.min(S.w - w - 6, Math.max(6, q.x - w / 2)), y = Math.max(4, q.y - 34); put(a.tag, x, y); put(a.bub, Math.min(S.w - a.bub.offsetWidth - 6, x + w * .55), y + 40); }
  if (!$('due').hidden) { const q = S.project(new THREE.Vector3(S.pile * .053, .78, -S.pile * .085)); put($('due'), q.x - $('due').offsetWidth / 2, q.y - 34); }
}
let isUp; const loaded = new Promise(ok => { isUp = ok; }); // an invite link waits for this, or a quick host could deal before the room exists
async function start(d) {
  try { if (!window.THREE) throw 0; await S.init(cv, k => { $('l-b').style.width = k * 100 + '%'; }, d && d.G ? d.G.n : opt.n, d && d.cast || opt.cast, opt.place); } catch (e) { console.error(e); $('l-t').textContent = window.THREE && !e?.file ? 'This browser can’t draw 3D here. Try another browser, or turn on hardware acceleration.' : 'Part of the game didn’t load. Check your connection and reload.'; return; }
  S.setDeck(80); await idle(); sndUI(); S.resize(); band(); let drawn = 0; S.R.setAnimationLoop(now => { if (!$('tags').children.length) return; S.resting = !document.hasFocus() || !!window.Online?.open; if (S.resting && now - drawn < 95) return; drawn = now; S.frame(); labels(); }); // about ten pictures a second when nobody is looking
  addEventListener('resize', () => { S.shiftX = 0; S.resize(); band(); aside(!$('menu').hidden); if (shown) turnTo(shown.turn < 0 ? 0 : shown.turn); });
  $('load').remove(); if (d && d.G) begin(d.G, d.cast || opt.cast); else menu(); isUp();
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ G: G && $('menu').hidden ? G : null, cast: sat.split(',') })); hot?.ready ? hot.ready(start) : start(hot?.data);
window.LastCard = { online: { loaded, toast, present(seats) { const m = net?.last; if (!m) return; m.people.forEach(x => { if (x.id) x.gone = !seats.some(s => s.player === x.id && !s.away); }); netGone(m); }, get newest() { return net ? Math.max(net.v, ...net.q.map(m => m.v)) : 0; }, actor(id) { const p = net?.last ? net.last.people.findIndex(x => x.id === id) : -1; return p > 0 ? bot(p) : null; }, start: netStart, push: netPush, end() { if (net) { netEnd(); idle().then(menu); } }, get on() { return net; }, nudge() { if (net?.last && !busy) { net.last.wait = 2600; net.last.at = performance.now(); netWait(); } } }, get G() { return G; }, act, begin, get busy() { return busy; }, opt };
}
