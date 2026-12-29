// Realistic people: loading, motion capture playback, reaching with real arm joints, eyes and faces.
// Everything is in metres. A person faces +z, and their right side is -x.
{
const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), D = Math.PI / 180;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), smooth = t => t * t * t * (t * (t * 6 - 15) + 10);
const TYPES = { Float32Array, Int8Array, Uint8Array, Uint16Array, Int16Array };

// a dropped connection should not lose the game: try each file a few times
const again = async (f, n = 4) => { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= n) { e.file = true; throw e; } await new Promise(r => setTimeout(r, 350 * i * i)); } };
// binary data travels as base64 inside .json, because public links do not serve .bin files
const bytes = url => again(async () => { const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); if (!/json$/.test(url)) return r.arrayBuffer(); const t = atob((await r.json())[0]), u = new Uint8Array(t.length); for (let i = 0; i < u.length; i++) u[i] = t.charCodeAt(i); return u.buffer; });
async function unpack(url) {
  const b = await bytes(url), n = new DataView(b).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  m.get = k => { const [t, o, l] = m.data[k]; return new TYPES[t](b, 4 + n + o, l); }; return m;
}
// pictures are unpacked off the main thread, so the page never freezes; three pictures at a time on the graphics card
const fresh = [];
const pic = async (url, srgb, an = 8, flip = true) => {
  const type = /webp$/.test(url) ? 'image/webp' : 'image/jpeg', b = await bytes(url), img = await createImageBitmap(new Blob([b], { type }), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new T.Texture(img); t.flipY = false; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = an; t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; fresh.push(t); return t;
};
async function upload(R) { let t = performance.now(); while (fresh.length) { const x = fresh.pop(); R.initTexture(x); x.image.close?.(); /* the graphics card has it now: do not keep a second copy */ if (performance.now() - t > 30) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); } } }

const CALM = { m: [['neutral_01', 0, 22], ['neutral_01', 22, 45], ['waiting_01', 15.6, 22.4]], f: [['neutral_01', 0, 26], ['waiting_01', 0, 25], ['relaxed_01', 17.6, 27.4]] };
let clips = null; // motion capture, shared by everyone
async function loadMoves(url) {
  const m = await unpack(url); clips = {};
  for (const [name, c] of Object.entries(m.clips)) {
    const q = m.get(name + '_q'), p = m.get(name + '_p'), t = Float32Array.from({ length: c.n }, (_, i) => i / c.fps);
    const tr = c.bones.map((b, k) => { const a = new Float32Array(c.n * 4); for (let i = 0; i < a.length; i++) a[i] = q[k * c.n * 4 + i] / 32767; return new T.QuaternionKeyframeTrack(b + '.quaternion', t, a); });
    tr.push(new T.VectorKeyframeTrack('Bip01.position', t, p)); clips[name] = new T.AnimationClip(name, -1, tr);
  }
  // only the steady stretches: elsewhere the actors slump on the table, which looks broken with cards in hand (source/tools/lean.mjs measures it)
  for (const [s, L] of Object.entries(CALM)) L.forEach(([n, a, b], i) => { clips[`${s}_calm_${i}`] = T.AnimationUtils.subclip(clips[`${s}_idle_${n}`], `${s}_calm_${i}`, Math.round(a * 30), Math.round(b * 30), 30); });
}

function skin(o, kind) { // the photo textures come with a shine map; turn it into roughness, and make the eyes wet
  const m = new T.MeshStandardMaterial({ map: o.map, normalMap: o.n, roughnessMap: o.s, roughness: kind === 'head' ? .62 : .86, envMapIntensity: 1 });
  m.normalScale.setScalar(kind === 'head' ? .9 : 1.1);
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float shine = texture2D(roughnessMap, vRoughnessMapUv).g; float roughnessFactor = clamp(roughness - shine * ${kind === 'head' ? '.95' : '.5'}, .3, 1.);
      ${kind === 'head' ? 'if (vMapUv.x > .2 && vMapUv.x < .36 && vMapUv.y < .17) roughnessFactor = .12;' : ''}`);
    if (kind === 'head') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      // light that enters skin comes back out redder near the edge of a shadow
      { float l = dot(reflectedLight.directDiffuse, vec3(.33)); float a = dot(diffuseColor.rgb, vec3(.33)) + .001; float e = clamp(l / a, 0., 1.); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.16, .045, .02) * e * (1. - e) * 2.; reflectedLight.indirectDiffuse *= vec3(1.05, 1., .97); }`);
  };
  m.customProgramCacheKey = () => 'skin-' + kind; return m;
}

// a fuller hourglass figure: narrower waist, rounder hips and chest, in the same clothes. Works on the standing body, in metres
function curves(m, amount) {
  const P = m.get('pos'), N = m.get('nor'), I = m.get('idx'), si = m.get('si'), sw = m.get('sw'), nv = P.length / 3, torso = m.bones.map(b => /^(Bip01|Pelvis|Spine\d?|[LR]_Thigh)$/.test(b.n)), bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
  const id = new Uint32Array(nv), at = new Map(); for (let i = 0; i < nv; i++) { const k = [0, 1, 2].map(j => Math.round(P[i * 3 + j] * 1e4)).join(); if (!at.has(k)) at.set(k, i); id[i] = at.get(k); } // seams share a point
  const facing = () => { const o = new Float32Array(nv * 3), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3).sub(a); c.fromArray(P, I[i + 2] * 3).sub(a); b.cross(c); for (let j = 0; j < 3; j++) { const k = id[I[i + j]] * 3; o[k] += b.x; o[k + 1] += b.y; o[k + 2] += b.z; } } for (let i = 0; i < nv; i++) { a.fromArray(o, i * 3).normalize().toArray(o, i * 3); } return o; };
  const was = facing(), moved = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) {
    let w = 0, all = 0; for (let j = 0; j < 4; j++) { const q = sw[i * 4 + j]; all += q; if (torso[si[i * 4 + j]]) w += q; } w *= amount / (all || 1); if (w < .01) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], waist = bell(y, 1.11, .075), hip = bell(y, .92, .1), bust = bell(y, 1.27, .06); moved[i] = 1;
    P[i * 3] = x * (1 + w * (-.19 * waist + .2 * hip + .06 * bust)); P[i * 3 + 2] = z * (1 + w * (-.13 * waist + .16 * hip)) + (z > 0 ? w * .042 * bust * bell(Math.abs(x), .075, .06) * Math.min(1, z / .05) : 0);
  }
  const now = facing(), n = V(0, 0, 0); for (let i = 0; i < nv; i++) if (moved[i]) { const k = id[i] * 3; n.set(N[i * 4] / 127 + now[k] - was[k], N[i * 4 + 1] / 127 + now[k + 1] - was[k + 1], N[i * 4 + 2] / 127 + now[k + 2] - was[k + 2]).normalize(); N[i * 4] = Math.round(n.x * 127); N[i * 4 + 1] = Math.round(n.y * 127); N[i * 4 + 2] = Math.round(n.z * 127); }
}

async function loadPerson(key, dir, tick, sex) {
  const f = n => pic(`${dir}${key}-${n}`, !/-[ns]\./.test(n)).then(t => (tick(), t));
  const [m, head, headN, headS, body, bodyN, bodyS, hair] = await Promise.all([unpack(`${dir}${key}.json`).then(m => (tick(), m)), f('head.jpg'), f('head-n.jpg'), f('head-s.jpg'), f('body.jpg'), f('body-n.jpg'), f('body-s.jpg'), f('hair.webp')]);
  if (sex === 'f') curves(m, key === 'valentina' ? 1.45 : 1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.get('pos'), 3)); g.setAttribute('normal', new T.BufferAttribute(m.get('nor'), 4, true)); g.setAttribute('uv', new T.BufferAttribute(m.get('uv'), 2));
  { const n = m.get('nor'), a = new Float32Array(n.length / 4 * 3); for (let i = 0; i < n.length / 4; i++) for (let j = 0; j < 3; j++) a[i * 3 + j] = n[i * 4 + j] / 127; g.setAttribute('normal', new T.BufferAttribute(a, 3)); }
  g.setAttribute('skinIndex', new T.BufferAttribute(m.get('si'), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(m.get('sw'), 4, true)); g.setIndex(new T.BufferAttribute(m.get('idx'), 1));
  let s = 0; m.groups.forEach((n, i) => { g.addGroup(s, n, i); s += n; }); g.addGroup(s - m.groups[2], m.groups[2], 3); // hair again, for its soft edges (not Arthur's: on his cropped sides it shows as a see-through panel)
  const nv = g.attributes.position.count; g.morphTargetsRelative = true;
  g.morphAttributes.position = m.morphs.map(k => { const a = new Float32Array(nv * 3), i = m.get('mi_' + k), d = m.get('md_' + k); for (let j = 0; j < i.length; j++) for (let c = 0; c < 3; c++) a[i[j] * 3 + c] = d[j * 3 + c] * 1e-5; const b = new T.BufferAttribute(a, 3); b.name = k; return b; });
  { // hair is made of flat strips: light it as one rounded shape, not strip by strip
    const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, hb = m.bones.findIndex(b => b.n === 'Head'), c = V(0, 0, 0), M = new T.Matrix4(), O = V(1, 1, 1), chain = []; for (let i = hb; i >= 0; i = m.bones[i].p) chain.unshift(i); chain.forEach(i => M.multiply(new T.Matrix4().compose(V(...m.bones[i].t), Q().fromArray(m.bones[i].q), O))); c.setFromMatrixPosition(M).add(V(0, .07, .03));
    const v = V(0, 0, 0), n = V(0, 0, 0), seen = new Set(); for (let i = s - m.groups[2]; i < s; i++) { const j = I[i]; if (seen.has(j)) continue; seen.add(j); v.fromBufferAttribute(P, j).sub(c).normalize(); n.fromBufferAttribute(N, j); if (n.dot(v) < 0) n.negate(); n.lerp(v, .8).normalize(); N.setXYZ(j, n.x, n.y, n.z); }
  }
  const strands = o => { const h = new T.MeshStandardMaterial({ map: hair, side: T.DoubleSide, roughness: .6, envMapIntensity: .8, ...o }); h.onBeforeCompile = x => { x.fragmentShader = x.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; h.customProgramCacheKey = () => 'hair'; return h; };
  const mats = [skin({ map: body, n: bodyN, s: bodyS }, 'body'), skin({ map: head, n: headN, s: headS }, 'head'), strands({ alphaTest: .7 }), strands({ transparent: true, alphaTest: .02, depthWrite: false, visible: key !== 'arthur' })];
  return { m, g, mats };
}

/* ---------- finger shapes, degrees of curl per joint ---------- */
const GRIP = { // [first, second, third] for thumb, index, middle, ring, little; the thumb also has a swing
  hold: { t: [[-6, 12, -16], 14, 18], f: [[12, 26, 14], [20, 34, 20], [28, 40, 24], [34, 44, 26]] },
  pinch: { t: [[14, 10, 2], 14, 22], f: [[34, 30, 14], [38, 36, 20], [46, 44, 26], [52, 48, 28]] },
  open: { t: [[4, 4, 0], 6, 8], f: [[14, 16, 8], [18, 20, 12], [24, 24, 14], [28, 26, 16]] },
};

class Person {
  constructor(d, info) {
    this.c = info; const { m, g, mats } = d, G = this.g = new T.Group(); this.b = {}; const bones = m.bones.map(b => { const o = new T.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); this.b[b.n] = o; return o; });
    m.bones.forEach((b, i) => (b.p < 0 ? G : bones[b.p]).add(bones[i])); G.updateMatrixWorld(true);
    this.rest = {}; this.restW = {}; bones.forEach(b => { this.rest[b.name] = b.quaternion.clone(); this.restW[b.name] = b.getWorldQuaternion(Q()); });
    const mesh = this.mesh = new T.SkinnedMesh(g, mats); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; G.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton(bones, bones.map(b => b.matrixWorld.clone().invert())), new T.Matrix4());
    this.mi = {}; m.morphs.forEach((k, i) => { this.mi[k] = i; }); this.face = {}; this.want = {};
    this.len = {}; for (const s of 'LR') this.len[s] = [this.b[s + '_Forearm'].position.length(), this.b[s + '_Hand'].position.length()];
    // where a card sits between thumb and finger, in the hand's own frame
    this.gripAt = V(.135, .042, .03);
    this.mix = new T.AnimationMixer(G); this.sex = info.sex; this.act = null; this.idle(true); this.mix.update(Math.random() * 20);
    this.look = V(0, 1, 1); this.gaze = this.look.clone(); this.sac = V(0, 0, 0); this.sacT = 0; this.blinkT = 1 + Math.random() * 3; this.blink = 0; this.mood = 0; this.moodT = 0; this.shock = 0; this.flirt = 0; this.tilt = 0; this.wink = false; this.side = 1; this.think = false; this.talkT = 0; this.leanNow = 0; this.leanTo = 0;
    this.holdW = 0; this.hold = false; this.wR = 0; this.path = null; this.hand = { p: V(-.2, .85, .3), q: Q() }; this.shape = { ...{ k: 'open' } }; this.shapeMix = 0; this.ph = Math.random() * 9; this.nextGest = 5 + Math.random() * 10; this.fan = new T.Matrix4(); this.held = { p: V(0, 0, 0), q: Q() };
  }
  clip(n) { return clips[this.sex + '_' + n]; }
  idle(now) { const n = 'calm_' + Math.floor(Math.random() * 3); this.swap(n, T.LoopPingPong, now ? 0 : 1.1); this.idleT = 18 + Math.random() * 16; this.busyT = 0; }
  gesture(n) { const c = this.clip(n); this.swap(n, T.LoopOnce, .55); this.busyT = c.duration - .6; }
  swap(n, loop, fade) { const a = this.mix.clipAction(this.clip(n)); if (a === this.act) return; a.reset(); a.loop = loop; a.clampWhenFinished = true; a.enabled = true; a.setEffectiveWeight(1); if (loop === T.LoopPingPong) a.time = Math.random() * a.getClip().duration; a.play(); if (this.act && fade) a.crossFadeFrom(this.act, fade, false); else if (this.act) this.act.stop(); this.act = a; }
  tease(wink) { if (this.flirt > 0 || this.think || this.moodT > 0 && this.mood < 0) return; this.flirt = 2.6; this.wink = wink; this.side = Math.random() < .5 ? 1 : -1; } // a playful look: head tilt, half smile, maybe a wink
  talk(s, loud) { this.talkT = s; this.loud = loud; } // loud(): how loud the voice is at this moment

  /* ---------- the right hand: a list of moves, each ends with a callback ---------- */
  move(steps) { this.path?.ok(); return new Promise(ok => { this.path = { steps, i: 0, t: 0, from: this.wR < .05 ? null : { p: this.hand.p.clone(), q: this.hand.q.clone() }, ok }; }); }
  // a hand frame from finger direction and palm direction, both in the person's space
  frame(f, palm) { const x = f.clone().normalize(), z = V(0, 0, 0).crossVectors(x, palm).normalize(), y = V(0, 0, 0).crossVectors(z, x); return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); }
  at(grip, q) { return { p: grip.clone().sub(this.gripAt.clone().applyQuaternion(q)), q }; }
  local(p) { return this.g.worldToLocal(p.clone()); }

  modelQ(b) { return b.getWorldQuaternion(Q()).premultiply(this.gInv); }
  spin(b, R) { const p = this.modelQ(b.parent); b.quaternion.premultiply(p.clone().invert().multiply(R).multiply(p)); b.updateMatrixWorld(true); }
  setModel(b, q) { b.quaternion.copy(this.modelQ(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); }
  arm(s, P, q, w, pole) { // two-joint reach
    const U = this.b[s + '_UpperArm'], F = this.b[s + '_Forearm'], H = this.b[s + '_Hand'], old = [U.quaternion.clone(), F.quaternion.clone(), H.quaternion.clone()], A = this.local(U.getWorldPosition(V(0, 0, 0))), [a, b] = this.len[s];
    const d = P.clone().sub(A); let L = d.length(); const mx = (a + b) * .995; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } const n = d.clone().normalize(), ca = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
    const side = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(), E = A.clone().addScaledVector(n, a * ca).addScaledVector(side, a * Math.sqrt(1 - ca * ca)), W = A.clone().add(d);
    const ux = E.clone().sub(A).normalize(), fx = W.clone().sub(E).normalize(), hz = V(0, 0, 0).crossVectors(fx, ux); if (hz.lengthSq() < 1e-6) hz.crossVectors(n, side); hz.normalize();
    const mk = x => Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, V(0, 0, 0).crossVectors(hz, x), hz));
    this.setModel(U, mk(ux)); const fq = mk(fx);
    // share the wrist's twist with the forearm, as the two bones in it do
    const rel = fq.clone().invert().multiply(q), tw = 2 * Math.atan2(rel.x, rel.w), t = Math.atan2(Math.sin(tw), Math.cos(tw)); fq.multiply(Q().setFromAxisAngle(X, clamp(t, -2.2, 2.2) * .5));
    this.setModel(F, fq); this.setModel(H, q);
    if (w < 1) { U.quaternion.slerpQuaternions(old[0], U.quaternion.clone(), w); F.quaternion.slerpQuaternions(old[1], F.quaternion.clone(), w); H.quaternion.slerpQuaternions(old[2], H.quaternion.clone(), w); U.updateMatrixWorld(true); }
  }
  fingers(s, kind, w) {
    if (w <= 0) return; const G = GRIP[kind], m = s === 'L' ? 1 : -1, e = new T.Euler(), q = Q(), put = (n, x, y, z) => { const b = this.b[`${s}_Finger${n}`]; q.setFromEuler(e.set(x * D * m, y * D * m, z * D)).premultiply(this.rest[b.name]); b.quaternion.slerp(q, w); };
    put('0', ...G.t[0]); put('01', 0, 0, G.t[1]); put('02', 0, 0, G.t[2]); G.f.forEach((f, i) => { put(`${i + 1}`, 0, 0, f[0] - 8); put(`${i + 1}1`, 0, 0, f[1] - 8); put(`${i + 1}2`, 0, 0, f[2]); });
  }
  top() { const h = this.b.Head.getWorldPosition(V(0, 0, 0)), w = this.g.position; return V(w.x + (h.x - w.x) * .25, 1.49, w.z + (h.z - w.z) * .25); } // name tags stay nearly still

  update(dt, t, table) {
    const k = r => 1 - Math.exp(-r * dt), g = this.g; this.gInv = g.quaternion.clone().invert();
    // pick what the body does
    // (no head scratch for the men: that clip tips the whole head over)
    this.idleT -= dt; if (this.busyT > 0) { this.busyT -= dt; if (this.busyT <= 0) this.idle(); }
    else if (!this.path) { this.nextGest -= dt; if (this.nextGest < 0) { this.nextGest = 9 + Math.random() * 16; this.gesture(['idle_look_around', 'idle_touch_face', 'idle_scratch_head'][Math.floor(Math.random() * (this.sex === 'm' ? 2 : 3))]); } else if (this.idleT < 0) this.idle(); }
    this.mix.update(dt); g.updateMatrixWorld(true);
    // right hand along its path
    let lean = 0;
    if (this.path) {
      const P = this.path, s = P.steps[P.i]; P.t += dt; const u = clamp(P.t / s.d, 0, 1), e = smooth(u);
      if (s.rest) { this.wR = 1 - e; } else {
        if (!P.from) { const h = this.b.R_Hand; P.from = { p: this.local(h.getWorldPosition(V(0, 0, 0))), q: this.modelQ(h) }; }
        this.wR += (1 - this.wR) * k(14); const to = s.to(); this.hand.p.lerpVectors(P.from.p, to.p, e); this.hand.p.y += Math.sin(u * Math.PI) * (s.arc || 0); this.hand.q.slerpQuaternions(P.from.q, to.q, e); this.shape.k = s.shape || 'pinch';
        lean = clamp((Math.hypot(to.p.x + .15, to.p.z) - .47) * 2, 0, .5);
      }
      if (u >= 1) { s.done && s.done(); P.from = { p: this.hand.p.clone(), q: this.hand.q.clone() }; P.t = 0; if (++P.i >= P.steps.length) { this.path = null; P.ok(); } }
    } else this.wR *= Math.exp(-6 * dt);
    this.leanNow += (lean - this.leanNow) * k(5.5); const B = this.b, br = Math.sin(t * 1.5 + this.ph) * .006;
    const LQ = Q().setFromAxisAngle(X, this.leanNow / 3 + br + (this.moodNow < 0 ? .02 : 0)); for (const n of ['Spine', 'Spine1', 'Spine2']) this.spin(B[n], LQ);

    // head and eyes follow what matters, with small quick jumps as real eyes do
    this.sacT -= dt; if (this.sacT < 0) { this.sacT = .35 + Math.random() * 1.7; this.sac.set((Math.random() - .5) * .12, (Math.random() - .5) * .07, (Math.random() - .5) * .08); if (Math.random() < .25) this.blinkT = Math.min(this.blinkT, .05); }
    this.gaze.lerp(this.look, k(4.2)); const hp = this.local(B.Head.getWorldPosition(V(0, 0, 0))).add(V(0, .08, .08)), dir = this.local(this.gaze).sub(hp).normalize(), yaw = clamp(Math.atan2(dir.x, dir.z), -1.15, 1.15), pit = clamp(Math.asin(dir.y), -.75, .35), want = V(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
    const fw = Z.clone().applyQuaternion(this.modelQ(B.Head).multiply(this.restW.Head.clone().invert())), mid = fw.clone().lerp(want, .74).normalize(), turn = Q().setFromUnitVectors(fw, mid), half = Q().slerp(turn, .45); this.spin(B.Neck, half); this.spin(B.Head, half.clone().invert().premultiply(turn));
    if (this.moodNow) this.spin(B.Head, Q().setFromAxisAngle(X, this.moodNow < 0 ? .07 : -.03));
    this.flirt = Math.max(0, this.flirt - dt); this.tilt += ((this.flirt > .4 ? this.side * .15 : 0) - this.tilt) * k(3.5); if (Math.abs(this.tilt) > .002) this.spin(B.Head, Q().setFromAxisAngle(Z, this.tilt));
    const Hq = this.modelQ(B.Head).multiply(this.restW.Head.clone().invert()).invert(), rw = this.restW.Head;
    const ed = this.local(this.look.clone().add(this.sac)).sub(hp).normalize().applyQuaternion(Hq), ey = clamp(Math.atan2(ed.x, ed.z), -.5, .5), ep = clamp(Math.asin(ed.y), -.36, .3), ER = Q().setFromEuler(new T.Euler(-ep, ey, 0, 'YXZ')), loc = rw.clone().invert().multiply(ER).multiply(rw);
    for (const n of ['LEye', 'REye']) B[n].quaternion.copy(loc).multiply(this.rest[n]);

    // left hand holds the fan
    this.holdW += ((this.hold ? 1 : 0) - this.holdW) * k(4.5);
    const tilt = -34 * D, sw = Math.sin(t * .7 + this.ph) * .004, O = V(.045 + sw, table + .148 + br * .6 + Math.sin(t * .43 + this.ph) * .004, .3 - this.leanNow * .05);
    const FQ = Q().setFromEuler(new T.Euler(0, Math.PI + .1 + (this.fanYaw || 0) + sw * 3, 0)).multiply(Q().setFromAxisAngle(X, tilt)); this.fanP = O; this.fanQ = FQ;
    if (this.holdW > .01) {
      const fx = X.clone().applyQuaternion(FQ), fy = Y.clone().applyQuaternion(FQ), fz = Z.clone().applyQuaternion(FQ), hq = this.frame(fx.clone().multiplyScalar(.8).addScaledVector(fy, .6), fz), hp2 = O.clone().addScaledVector(fx, -.078).addScaledVector(fy, -.052).addScaledVector(fz, -.026);
      this.arm('L', hp2, hq, this.holdW, V(.75, -.9, -.35)); this.fingers('L', 'hold', this.holdW);
    }
    if (this.wR > .01) { this.arm('R', this.hand.p, this.hand.q, this.wR, V(-.7, -.8, -.4)); this.fingers('R', this.shape.k, this.wR); }
    g.updateMatrixWorld(true);
    { const h = B.R_Hand; this.held.q.copy(h.getWorldQuaternion(Q())); this.held.p.copy(this.gripAt).applyQuaternion(this.held.q).add(h.getWorldPosition(V(0, 0, 0))); }

    // face
    this.moodT -= dt; this.moodNow = this.moodT > 0 ? this.mood : 0; this.shock = Math.max(0, this.shock - dt);
    const w = this.want; for (const n in this.mi) w[n] = 0; const mo = this.moodNow;
    if (mo > 0) { w.smileL = .62; w.smileR = .56; w.cheekL = w.cheekR = .45; w.squintL = w.squintR = .22; w.browUpL = w.browUpR = .15; }
    else if (mo < 0) { w.frownL = w.frownR = .5; w.browDownL = w.browDownR = .5; w.browIn = .25; w.press = .3; }
    else if (this.think) { w.browDownL = .32; w.browDownR = .22; w.pucker = .22; w.squintL = w.squintR = .2; }
    else if (this.flirt > 0) { const a = this.side > 0 ? 'L' : 'R', b = a === 'L' ? 'R' : 'L'; w['smile' + a] = .95; w['smile' + b] = .6; w['cheek' + a] = .55; w['cheek' + b] = .3; w.squintL = w.squintR = .22; w['browUp' + b] = .5; }
    else if (this.sex === 'f') { w.smileL = .26; w.smileR = .2; w.squintL = w.squintR = .08; }
    else { w.smileL = .1; w.smileR = .08; }
    if (this.shock > 0) { w.browUpL = w.browUpR = .8; w.browIn = .6; w.wideL = w.wideR = .55; w.jaw = .2; w.browDownL = w.browDownR = 0; }
    if (this.talkT > 0) { this.talkT -= dt; const v = Math.floor(t * 9 + this.ph), p = ['aa', 'ee', 'ss', 'oh', 'ff', 'aa', 'oh'][v * 7 % 7 === 0 ? v % 7 : (v * 5) % 7]; const l = this.loud ? this.loud() : .75; w[p] = l * .95; w.jaw += this.loud ? l * .22 : .06; }
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 1.6 + Math.random() * 4.2; this.blink = .17; } this.blink = Math.max(0, this.blink - dt); const bl = this.blink > 0 ? Math.sin((1 - this.blink / .17) * Math.PI) : 0;
    if (ep < 0) { w.blinkL = w.blinkR = clamp(-ep * .75, 0, .3); }
    const I = this.mesh.morphTargetInfluences || (this.mesh.updateMorphTargets(), this.mesh.morphTargetInfluences);
    for (const n in this.mi) { const f = this.face[n] = (this.face[n] || 0) + ((w[n] || 0) - (this.face[n] || 0)) * k(/^(aa|ee|ss|oh|ff|jaw)$/.test(n) ? 20 : 7); I[this.mi[n]] = f; }
    if (this.wink && this.flirt > 1.1 && this.flirt < 1.55) { const n = this.side > 0 ? 'blinkL' : 'blinkR'; I[this.mi[n]] = Math.max(I[this.mi[n]], Math.min(1, Math.sin((this.flirt - 1.1) / .45 * Math.PI) * 1.5)); }
    if (bl) for (const n of ['blinkL', 'blinkR']) I[this.mi[n]] = Math.max(I[this.mi[n]], bl);
  }
}
window.People = { upload, unpack, bytes, pic, loadMoves, loadPerson, Person };
}
