// Talking at an online table. Each voice goes straight from one player's browser to the others (WebRTC), and comes out of that player's character.
// The database only passes on the notes two browsers need to find each other (server/3-voice.sql). Nothing is recorded or stored.
{
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]; // tells a browser its own address on the internet, so others can reach it
const TRIES = 3, peers = new Map(); let me = '', post = null, tell = () => {}, on = false, asking = false, stream = null, own = null, clock = 0, stuck = false, changed = () => {};
const Game = () => window.LastCard?.online, note = (to, say) => post?.(to, say).catch(e => console.warn('voice note', e));
const peer = id => { let p = peers.get(id); if (!p) peers.set(id, p = { id, name: '', pc: null, k: '', mic: false, quiet: false, bad: false, lvl: 0, tries: 0, hold: [], turn: Promise.resolve() }); return p; };
const first = p => me < p.id; // of any two players, the same one always makes the call, so they never ring each other at once

function drop(p) { clearTimeout(p.dog); clearTimeout(p.again); const pc = p.pc; p.pc = p.rx = p.tx = null; p.k = ''; p.sent = p.up = false; p.hold = []; p.lvl = 0; if (pc) { pc.onicecandidate = pc.onconnectionstatechange = pc.ontrack = null; pc.close(); } if (p.audio) { p.audio.srcObject = null; p.audio.remove(); p.audio = null; } }
function make(p, k) {
  drop(p); const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); p.k = k;
  pc.onicecandidate = e => { if (e.candidate && p.sent && p.pc === pc) note(p.id, { k, ice: e.candidate.toJSON() }); };
  pc.ontrack = e => { p.rx = e.receiver; const a = p.audio = Object.assign(document.createElement('audio'), { autoplay: true, playsInline: true, srcObject: new MediaStream([e.track]) }); a.hidden = true; hush(p); document.body.append(a); play(a); };
  pc.onconnectionstatechange = () => { if (p.pc !== pc) return; const s = pc.connectionState; if (s === 'connected') { p.up = true; p.bad = false; p.tries = 0; clearTimeout(p.dog); const q = p.tx?.getParameters(); if (q?.encodings?.[0]) { q.encodings[0].maxBitrate = 32000; p.tx.setParameters(q).catch(() => {}); } } if (s === 'failed') lost(p); paint(); };
  p.dog = setTimeout(() => { if (p.pc === pc && !p.up) lost(p); }, 15000); return pc;
}
function lost(p) { // the line broke or never opened: try again a few times, then say so
  drop(p); if (!on && !p.mic) return; if (++p.tries >= TRIES) { p.tries = 0; p.bad = true; tell(`Can’t connect your voice with ${p.name || 'a player'}. One of you may be on a network that blocks calls.`); paint(); return; }
  if (first(p)) p.again = setTimeout(() => peers.get(p.id) === p && !p.pc && call(p), 1200 * p.tries);
}
const play = a => a.play().catch(() => { stuck = true; }); // some browsers wait for a tap before they play anything
addEventListener('pointerdown', () => { if (stuck) { stuck = false; for (const p of peers.values()) if (p.audio) play(p.audio); } }, true);
const hush = p => { if (p.audio) p.audio.muted = p.quiet || window.LastCard?.opt?.sound === false; };
const ready = pc => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 1200); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
const track = () => on ? stream?.getAudioTracks()[0] || null : null;

const inTurn = (p, f) => p.turn = p.turn.then(f).catch(e => console.warn('voice', e)); // one thing at a time with each player
const call = p => inTurn(p, async () => {
  if (peers.get(p.id) !== p || p.pc) return; const k = Math.random().toString(36).slice(2, 10), pc = make(p, k); p.tx = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender; await p.tx.replaceTrack(track()); if (p.pc !== pc) return;
  await pc.setLocalDescription(await pc.createOffer()); await ready(pc); if (p.pc !== pc) return; p.sent = true; note(p.id, { k, offer: pc.localDescription.sdp, mic: on });
});
const answer = (p, m) => inTurn(p, async () => {
  if (peers.get(p.id) !== p) return; const early = p.early?.k === m.k ? p.early.L : [], pc = make(p, m.k); p.early = null; await pc.setRemoteDescription({ type: 'offer', sdp: m.offer }); const t = pc.getTransceivers()[0]; t.direction = 'sendrecv'; p.tx = t.sender; await p.tx.replaceTrack(track());
  for (const c of early) await pc.addIceCandidate(c).catch(() => {}); await pc.setLocalDescription(await pc.createAnswer()); await ready(pc); if (p.pc !== pc) return; p.sent = true; note(p.id, { k: m.k, answer: pc.localDescription.sdp, mic: on });
});
function heard(m) { // a note from somebody at this table
  if (!me || !m?.from || m.from === me || !m.say) return; const p = peer(m.from), s = m.say; if (typeof s.mic === 'boolean') p.mic = s.mic;
  if (s.hi) { drop(p); p.tries = 0; p.bad = false; if (on || p.mic) { if (first(p)) call(p); else note(p.id, { mic: on, call: true }); } }
  else if (s.offer) { if (!first(p)) answer(p, s); }
  else if (s.answer) inTurn(p, async () => { if (p.k !== s.k || p.pc?.signalingState !== 'have-local-offer') return; await p.pc.setRemoteDescription({ type: 'answer', sdp: s.answer }); for (const c of p.hold.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); });
  else if (s.ice) inTurn(p, async () => { if (p.k !== s.k) { if (p.early?.k !== s.k) p.early = { k: s.k, L: [] }; if (p.early.L.length < 20) p.early.L.push(s.ice); } else if (!p.pc?.remoteDescription) p.hold.push(s.ice); else await p.pc.addIceCandidate(s.ice).catch(() => {}); });
  else if ((s.mic || s.call) && !p.pc) { p.bad = false; if (first(p)) call(p); }
  paint();
}

async function toggle() {
  if (!me || asking) return; if (on) { off(); return; } asking = true; paint(); const table = me;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), { name: 'NotSupportedError' });
    const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (me !== table) { got.getTracks().forEach(t => t.stop()); return; } // left while deciding
    stream = got; on = true; const t = track(); t.onended = () => { if (track() === t) { off(); tell('Your microphone was disconnected.'); } };
    try { const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(got).connect(an); own = { ac, an, d: new Float32Array(512) }; } catch {}
    for (const p of peers.values()) { p.tries = 0; p.bad = false; if (p.pc) p.tx?.replaceTrack(t).catch(() => {}); else if (first(p)) call(p); } note(null, { mic: true });
  } catch (e) { console.warn(e); tell({ NotAllowedError: 'The browser is blocking your microphone. Allow it for this page, then try again.', NotFoundError: 'No microphone found. Plug one in, then try again.', NotReadableError: 'Another app is using your microphone. Close it, then try again.' }[e.name] || 'The microphone could not start in this browser.'); }
  finally { asking = false; paint(); }
}
function off(quietly) { // really lets go of the microphone, so the browser's recording light goes out
  if (!on) return; on = false; for (const p of peers.values()) p.tx?.replaceTrack(null).catch(() => {}); stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; own?.ac.close().catch(() => {}); own = null; if (!quietly) note(null, { mic: false }); paint();
}

function start(id, send, say) { if (me === id) { post = send; return; } stop(); me = id; post = send; tell = say; clock = setInterval(beat, 90); paint(); }
function stop() { off(true); for (const p of peers.values()) { drop(p); lips(p, false); } peers.clear(); clearInterval(clock); if (me) window.Cafe?.duck(false); ducked = false; me = ''; post = null; paint(); }
function people(seats) { // who sits here now: anyone who left stops hearing at once
  if (!me) return; for (const s of seats) if (s.player !== me) peer(s.player).name = s.name; for (const p of [...peers.values()]) if (!seats.some(s => s.player === p.id)) { peers.delete(p.id); drop(p); lips(p, false); } paint();
}

/* ---------- what you see ---------- */
let ducked = false;
function lips(p, talking) { const a = Game()?.actor(p.id); if (!a) return; a.tag.classList.toggle('mic', !!peers.get(p.id) && p.mic); a.tag.classList.toggle('talk', talking); if (talking) a.talk(.3, () => Math.min(1, (p.lvl * 5) ** .6)); }
function beat() {
  let any = false; for (const p of peers.values()) {
    hush(p); const s = p.rx?.getSynchronizationSources?.()[0]; if (s && s.timestamp !== p.ts) { p.ts = s.timestamp; p.at = performance.now(); } const now = p.mic && !p.audio?.muted && s && performance.now() - p.at < 400 ? s.audioLevel || 0 : 0; p.lvl = p.mic && !p.audio?.muted ? Math.max(now, p.lvl * .72) : 0; const talking = p.lvl > .012; if (talking) any = true;
    lips(p, talking); if (p.talking !== talking) { p.talking = talking; changed(); }
  }
  if (any !== ducked) { ducked = any; window.Cafe?.duck(any); } // the music steps back while somebody talks
  if (own) { own.an.getFloatTimeDomainData(own.d); let e = 0; for (const v of own.d) e += v * v; document.getElementById('mic')?.style.setProperty('--lv', Math.min(1, Math.sqrt(e / 512) * 9).toFixed(2)); }
}
function paint() { const b = document.getElementById('mic'); if (b) { b.hidden = !me; b.textContent = asking ? 'Allow the mic' : on ? 'Mic on' : 'Mic off'; b.setAttribute('aria-pressed', on); b.classList.toggle('live', on); } changed(); }
window.Voice = {
  start, stop, people, heard, toggle, hello: () => note(null, { hi: true, mic: on }), again() { for (const p of peers.values()) if (p.pc?.connectionState === 'connected') note(p.id, { mic: on }); else { drop(p); p.tries = 0; p.bad = false; note(p.id, { hi: true, mic: on }); } }, // after a dropped connection: keep calls that survived, redo the rest
   get on() { return on; }, get asking() { return asking; }, set changed(f) { changed = f; },
  quiet(id) { const p = peers.get(id); if (p) { p.quiet = !p.quiet; hush(p); paint(); } }, look(id) { const p = peers.get(id); return p && { mic: p.mic, talking: !!p.talking, quiet: p.quiet, bad: p.bad, up: !!p.up, lvl: p.lvl }; },
};
}
