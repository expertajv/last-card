// Playing with friends: accounts, tables, room codes, and the line to the server that holds the cards (server/table.js). Nothing here loads until somebody asks for it.
{
const URL_ = 'https://kudppyoejgotrexxyngw.supabase.co', KEY = 'sb_publishable_dcPVBu5HvNgbNQAyxcvXSQ_M7A7jOkx'; // public by design: the database checks every request
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js', SRI = 'sha384-8iyj9fdzaHyaEbnrpV+/XO7DfQDpyCLUCXjvf8ZUSCdo2V6Tl2aFEkgp+PKsaN+p';
const LOOKS = window.Stage.CAST.map(c => [c.key, c.name]), Game = () => window.LastCard.online;
let db = null, me = null, room = null, line = null, mine = null, box = null, up = false, wanted = '', fill = true, met = false, clock = 0, lost = false, behind = 0, last = '';
const KEEP = 'last-card-table', keep = () => { try { if (room?.status === 'playing') localStorage.setItem(KEEP, JSON.stringify({ code: room.code, at: Date.now() })); else localStorage.removeItem(KEEP); } catch {} }; // so a reload in the middle of a game brings you straight back
const el = (tag, o = {}, ...kids) => { const { on, ...rest } = o, e = Object.assign(document.createElement(tag), rest); if (on) e.onclick = on; e.append(...kids.filter(k => k != null)); return e; };
const field = (label, o) => { const i = el('input', o); return [el('label', { className: 'fld' }, el('span', { textContent: label }), i), i]; };
const SAID = { invalid_credentials: 'That email and password don’t match.', user_already_exists: 'There is already an account with that email. Sign in instead.', email_exists: 'There is already an account with that email. Sign in instead.', weak_password: 'That password is too easy to guess. Try a longer one.', email_not_confirmed: 'Open the link in your email first, then sign in.', over_email_send_rate_limit: 'Too many emails were sent just now. Try again in an hour.', over_request_rate_limit: 'Too many tries. Wait a minute.', email_address_invalid: 'That email address doesn’t look right.' };
const why = e => SAID[e?.code] || (/fetch|network|load failed/i.test(e?.message) ? 'No connection. Check your internet and try again.' : e?.message || 'Something went wrong. Try again.');
async function connect() {
  if (db) return; if (!window.supabase) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: LIB, integrity: SRI, crossOrigin: 'anonymous', onload: ok, onerror: () => no(Error('network')) })));
  db = window.supabase.createClient(URL_, KEY, { auth: { storageKey: 'last-card-account' } });
}
const server = async (op, more = {}) => { // one request to the table; it answers with what this player may see
  const { data, error } = await db.functions.invoke('table', { body: { op, code: room?.code, ...more } }); if (error) { const said = await error.context?.json?.().catch(() => null); throw Error(said?.error || 'No connection to the table. Trying again helps.'); } if (data?.error) throw Error(data.error); return data;
};
function heard(m) { // news from the server, or its answer
  const g = m?.game; if (!g || g.code !== room?.code) return; const on = Game().on; if (on && on.id === g.id) { Game().push(g); return; }
  if (up) close(false); Game().start(g, server);
}
const sync = () => room?.status === 'playing' && server('sync').then(heard).catch(e => console.warn(e));
const ask = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw error; return data; };

/* ---------- the panel ---------- */
function show(title, ...kids) { const note = el('p', { className: 'note' }); note.setAttribute('role', 'alert'); box.replaceChildren(el('h2', { textContent: title }), ...kids.flat().filter(Boolean), note); box.note = note; (box.querySelector('input:not([type=checkbox])') || box.querySelector('.hot') || box.querySelector('button'))?.focus({ preventScroll: true }); }
const tell = (t, good) => { box.note.textContent = t; box.note.classList.toggle('good', !!good); };
const busy = async (b, f) => { if (b.disabled) return; b.disabled = true; tell(''); try { await f(); } catch (e) { console.warn(e); tell(why(e)); } finally { b.disabled = false; } };
const btn = (t, f, hot) => { const b = el('button', { type: 'button', textContent: t, className: hot ? 'hot' : '' }); b.onclick = () => busy(b, f); return b; };
const row = (...b) => el('div', { className: 'row' }, ...b);
const form = (f, submit, ...kids) => { const b = el('button', { textContent: submit, className: 'hot' }), o = el('form', { className: 'net', onsubmit: e => { e.preventDefault(); busy(b, f); } }, ...kids, b); return o; };

function signView(fresh = true) {
  const [a, mail] = field('Email', { type: 'email', required: true, autocomplete: 'email' }), [b, pass] = field('Password', { type: 'password', required: true, minLength: 8, autocomplete: fresh ? 'new-password' : 'current-password' });
  show(fresh ? 'Create your account' : 'Sign in', el('p', { className: 'small', textContent: 'Online play is in beta: it’s new, so expect a few rough edges.' }), wanted && el('p', { textContent: `You’re invited to table ${wanted}.` }), form(async () => {
    const who = { email: mail.value.trim(), password: pass.value }, { data, error } = fresh ? await db.auth.signUp({ ...who, options: { emailRedirectTo: location.origin + location.pathname } }) : await db.auth.signInWithPassword(who);
    if (error) throw error; if (!data.session) { tell('Almost there. Open the link we sent to your email, then come back and sign in.', true); return; } await home();
  }, fresh ? 'Create account' : 'Sign in', a, b), row(btn(fresh ? 'I have an account' : 'I’m new here', () => signView(!fresh)), btn('Back', () => close())));
}
function meView() {
  const [a, nm] = field('Your name at the table', { type: 'text', required: true, maxLength: 16, value: me?.name || '', autocomplete: 'nickname' }); let look = me?.look || 'maya';
  const seg = el('div', { className: 'seg who' }, ...LOOKS.map(([k, t]) => el('label', {}, el('input', { type: 'radio', name: 'look', value: k, checked: k === look, onchange: () => { look = k; } }), t)));
  show('Who are you?', form(async () => { if (!nm.value.trim()) throw Error('Pick a name first.'); await ask('save_player', { new_name: nm.value, new_look: look }); await home(); }, 'Save', a, el('fieldset', {}, el('legend', { textContent: 'Your character' }), seg)), row(me ? btn('Back', () => home()) : btn('Sign out', signOut)));
}
function startView() {
  const [a, code] = field('Room code', { type: 'text', required: true, maxLength: 5, autocomplete: 'off', value: last, placeholder: 'ABCDE', className: 'code' }), o = window.LastCard.opt; let size = Math.max(2, o.n);
  const seg = el('div', { className: 'seg' }, ...[2, 3, 4, 5, 6].map(n => el('label', {}, el('input', { type: 'radio', name: 'size', value: n, checked: n === size, onchange: () => { size = n; } }), String(n))));
  show(`Hello, ${me.name}`, form(() => join(code.value), 'Join a table', a), el('hr'), el('fieldset', {}, el('legend', { textContent: 'Seats at a new table' }), seg), row(btn('Create a table', async () => enter(await ask('make_room', { room_size: size, room_opts: { stack: o.stack, until: o.until, sevenZero: o.seven, goal: o.goal } })), true)),
    el('p', { className: 'small', textContent: 'It uses the house rules and points from the main menu.' }), row(btn('Character', meView), btn('Sign out', signOut), btn('Back', () => close())));
}
const voiceBits = s => { // is this person's mic on, and a button to stop hearing them
  const t = el('span', { className: 'v' }), b = el('button', { type: 'button', on: () => window.Voice.quiet(s.player) }), draw = () => { const v = window.Voice.look(s.player); b.hidden = !v; if (!v) return; t.textContent = v.bad ? 'voice can’t connect' : v.mic ? (v.talking ? 'talking' : 'mic on') : ''; b.textContent = v.quiet ? 'Unmute' : 'Mute'; b.setAttribute('aria-label', b.textContent + ' ' + s.name); t.closest('li')?.classList.toggle('talk', v.talking); };
  const f = document.createDocumentFragment(); f.append(t, b); draws.push(draw); draw(); return f;
};
const micBtn = () => { const b = el('button', { type: 'button', on: () => window.Voice.toggle() }), draw = () => { b.textContent = window.Voice.asking ? 'Allow the microphone in your browser' : window.Voice.on ? 'Turn my microphone off' : 'Turn my microphone on'; }; draws.push(draw); draw(); return b; };
let draws = []; window.Voice.changed = () => { if (up) draws.forEach(f => f()); };
function roomView() { draws = [];
  const uid = room.uid, link = location.origin + location.pathname + '?table=' + room.code, list = el('ul', { className: 'seats' });
  for (let i = 0; i < room.size; i++) { const s = room.seats.find(x => x.seat === i); list.append(el('li', { className: s ? 'on' : '' }, el('b', { textContent: s ? s.name : 'Empty chair' }), el('span', { textContent: s ? [LOOKS.find(l => l[0] === s.look)?.[1], s.player === room.host && 'host', s.player === uid && 'you', s.away && s.player !== uid && 'away'].filter(Boolean).join(', ') : '' }), s && s.player !== uid ? voiceBits(s) : null)); }
  show('Your table', el('p', { className: 'big codebig', textContent: room.code }), list, el('div', { className: 'row' }, micBtn()), el('p', { className: 'small', textContent: 'Everyone at this table can hear you while your mic is on. Voices go straight between your devices, which can see each other’s internet address. Nothing is recorded.' }), row(btn('Copy invite link', async () => { try { await navigator.clipboard.writeText(link); tell('Link copied. Send it to your friends.', true); } catch { tell(link, true); } }, true)),
    room.status === 'playing' ? row(btn('Back to the game', async () => { if (Game().on) close(false); else heard(await server('sync')); }, true)) : room.host === uid || room.seats.find(s => s.player === room.host)?.away ? el('div', {}, room.seats.length < room.size && el('label', { className: 'sw' }, el('input', { type: 'checkbox', checked: fill, onchange: e => { fill = e.target.checked; } }), el('span', { textContent: 'Fill empty chairs' }), el('i'), el('small', { textContent: 'Computer players take the seats nobody is in' })), row(btn('Deal the cards', async () => heard(await server('start', { fill })), true))) : el('p', { textContent: `Waiting for ${room.seats.find(s => s.player === room.host)?.name || 'the host'} to deal.` }),
    row(btn('Leave table', async () => { last = room.status === 'playing' ? room.code : ''; await drop(); await ask('leave_room'); Game().end(); await home(); }), btn('Close', () => { if (Game().on && room.status !== 'playing') Game().end(); close(); })));
}

/* ---------- account and table ---------- */
async function drop() { const l = [line, mine]; line = mine = room = null; met = lost = false; behind = 0; clearInterval(clock); offline(false); keep(); window.Voice.stop(); for (const c of l) if (c) await db.removeChannel(c); }
async function signOut() { await drop(); Game().end(); if (me?.room) await ask('leave_room').catch(() => {}); await db.auth.signOut({ scope: 'local' }); me = null; signView(false); }
async function join(code) { const r = await ask('join_room', { room_code: code }); wanted = ''; await enter(r); }
async function enter(r) {
  const { data: { session } } = await db.auth.getSession(), uid = session.user.id; if (room?.code !== r.code) await drop(); room = { ...r, uid };
  window.Voice.start(uid, (recipient, say) => ask('voice_note', { recipient, say }), t => up ? tell(t) : Game().toast(t, 3200)); window.Voice.people(room.seats); keep(); roomView(); if (line) return;
  clearInterval(clock); clock = setInterval(pulse, 10000); await db.realtime.setAuth(); await pulse(); if (room?.code === r.code && !line) link(); // the sign-in keeps itself fresh
}
function link() { // the two live lines: what the table hears, and what only you hear
  const { code, uid } = room;
  mine = db.channel('me:' + uid, { config: { private: true } }).on('broadcast', { event: 'game' }, ({ payload }) => heard(payload)).on('broadcast', { event: 'voice' }, ({ payload }) => { if (room?.code === payload?.code) window.Voice.heard(payload); });
  mine.subscribe(st => { if (st !== 'SUBSCRIBED' || !room) return; sync(); if (met) window.Voice.again(); else { met = true; window.Voice.hello(); } });
  line = db.channel('room:' + code, { config: { private: true } }).on('broadcast', { event: 'room' }, ({ payload }) => { if (payload.room?.code === code) seated(payload.room); });
  line.subscribe(st => { if (st === 'SUBSCRIBED') pulse(); }); // catch anything missed while connecting
}
async function relink() { const l = [line, mine]; line = mine = null; for (const c of l) if (c) await db.removeChannel(c); if (room && !line) link(); }
function seated(r) { // the latest about who sits here, who dropped out and who is back
  if (!room || room.code !== r.code) return; const plain = x => JSON.stringify([x.status, x.host, x.seats.map(s => [s.player, s.name, s.look, s.away])]), same = plain(r) === plain(room), old = room.seats, on = !!Game().on; room = { ...r, uid: room.uid }; let fewer = false;
  for (const s of old) { if (s.player === room.uid) continue; const t = r.seats.find(x => x.player === s.player), gone = !t || t.away; if (gone && !s.away) { fewer = true; if (on) Game().toast(s.name + (t ? ' lost connection' : ' left') + '. The computer is playing', 2600); } else if (!gone && s.away && on) Game().toast(s.name + ' is back', 1800); }
  if (on) for (const s of r.seats) if (s.player !== room.uid && !s.away && !old.some(x => x.player === s.player)) Game().toast(s.name + ' is back', 1800);
  window.Voice.people(room.seats); Game().present(room.seats); if (fewer && on) Game().nudge(); keep(); if (!same && up && box.querySelector('.codebig')) roomView();
}
function offline(yes) { document.getElementById('off').hidden = !yes; }
let beating = null; const pulse = () => beating = beating || beat().finally(() => { beating = null; });
async function beat() { // tells the server we are here, and finds out whether anything was missed
  const code = room?.code; if (!code) return; let r;
  try { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 8000), { data, error } = await db.rpc('here').abortSignal(stop.signal); clearTimeout(t); if (error) throw error; r = data; }
  catch (e) { console.warn(e); if (room?.code === code) { lost = true; offline(true); } return; }
  if (room?.code !== code) return; offline(false); const was = lost; lost = false;
  if (!r || r.room.code !== code) { await drop(); Game().end(); if (up) await home(); else Game().toast('You left that table', 2200); return; } // left or moved in another window
  seated(r.room); const missed = room.status === 'playing' && (!Game().on || r.v > Game().newest); if (missed || was) sync();
  behind = missed ? behind + 1 : 0; if (line && (behind > 1 || was && (line.state !== 'joined' || mine?.state !== 'joined'))) { behind = 0; await relink(); } // the live lines died quietly: open new ones
}
async function home() {
  const { data: { session } } = await db.auth.getSession(); if (!session) { signView(!localStorage.getItem('last-card-seen')); return; } try { localStorage.setItem('last-card-seen', 1); } catch {}
  me = await ask('my_player'); if (!me) { meView(); return; } const code = wanted || me.room; if (code) { try { await join(code); return; } catch (e) { wanted = ''; startView(); tell(why(e)); return; } } startView();
}
async function open() {
  if (!box) { box = el('div', { className: 'panel' }); const v = el('div', { className: 'veil', id: 'v-net' }, box); document.body.append(v); }
  box.parentNode.hidden = false; up = true; show('Play with friends (beta)', el('p', { textContent: 'Connecting…' })); try { await connect(); await home(); } catch (e) { console.warn(e); show('Play with friends', row(btn('Try again', open, true), btn('Back', () => close()))); tell(why(e)); }
}
function close(back = true) { up = false; box.parentNode.hidden = true; if (back) document.getElementById('net').focus({ preventScroll: true }); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) pulse().then(sync); }); addEventListener('online', () => { if (room) pulse(); }); addEventListener('offline', () => { if (room) { lost = true; offline(true); } });
document.getElementById('mic').onclick = () => window.Voice.toggle(); document.getElementById('net').onclick = open; window.Online = { get open() { return up; }, open_() { if (Game().on && room?.status !== 'playing') Game().end(); if (box && room) { box.parentNode.hidden = false; up = true; roomView(); } else open(); } };
addEventListener('keydown', e => { if (up) { e.stopImmediatePropagation(); if (e.key === 'Escape') close(); } }, true);
{ const c = new URLSearchParams(location.search).get('table'); if (/^[a-z2-9]{5}$/i.test(c || '')) { wanted = c.toUpperCase(); history.replaceState(null, '', location.pathname); Game().loaded.then(open); } else try { const k = JSON.parse(localStorage.getItem(KEEP)); if (k && Date.now() - k.at < 600000) Game().loaded.then(open); } catch {} }
}
