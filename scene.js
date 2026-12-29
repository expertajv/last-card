// The room, the table, the cards and who sits where. Knows nothing about the rules. Metres throughout.
{
const T = THREE, { CARDS } = Rules, { Person } = People;
const PAL = { red: '#d3261f', yellow: '#f2ac0a', green: '#0f8f50', blue: '#1a5fd0', ink: '#1d1a24', cream: '#fbf4e6', coral: '#c9a25a' };
const HEX = [PAL.red, PAL.yellow, PAL.green, PAL.blue];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const TOP = .757, RT = .6, SEAT = .85; // table height, table radius, how far out people sit

/* ---------- card pictures: one sheet, 11 x 5 ---------- */
const CW = 300, CH = 450, COLS = 11, ROWS = 5;
function pip(g, c, x, y, r) { // a shape per colour, so colour is never the only clue
  g.beginPath();
  if (c === 0) { g.moveTo(x, y - r); g.lineTo(x + r * .8, y); g.lineTo(x, y + r); g.lineTo(x - r * .8, y); }
  if (c === 1) for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r * 1.08; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  if (c === 2) g.rect(x - r * .75, y - r * .75, r * 1.5, r * 1.5);
  if (c === 3) g.arc(x, y, r * .86, 0, 7);
  g.closePath(); g.fill();
}
function wheel(g, x, y, r) {
  [0, 1, 3, 2].forEach((c, i) => { g.fillStyle = HEX[c]; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, Math.PI + i * Math.PI / 2, Math.PI * 1.5 + i * Math.PI / 2); g.fill(); });
}
function arrowRev(g, x, y, s) {
  for (const k of [0, 1]) {
    g.save(); g.translate(x, y); g.rotate(Math.PI * k + .5);
    g.beginPath(); g.moveTo(-s * .62, s * .1); g.lineTo(-s * .62, -s * .28); g.lineTo(s * .2, -s * .28); g.lineTo(s * .2, -s * .6); g.lineTo(s * .78, -s * .08 - s * .06); g.lineTo(s * .2, s * .32); g.lineTo(s * .2, s * .02); g.lineTo(-s * .3, s * .02);
    g.closePath(); g.fill(); g.restore();
  }
}
function glyph(g, v, x, y, s, small) {
  if (v === 'skip') {
    g.lineWidth = s * .2; g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(x, y, s * .52, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x - s * .36, y + s * .36); g.lineTo(x + s * .36, y - s * .36); g.stroke();
  } else if (v === 'rev') { g.save(); g.translate(x, y); g.scale(.78, .78); arrowRev(g, 0, 0, s); g.restore(); }
  else {
    g.font = `${s * (v.length > 1 ? 1.15 : 1.5)}px "Lilita One", "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = g.measureText(v), h = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent;
    g.fillText(v, x, y + h / 2);
    if (v === '6' || v === '9') g.fillRect(x - s * .34, y + h / 2 + s * (small ? .16 : .1), s * .68, s * .09);
  }
}
function drawCard(g, card) {
  const W = CW, H = CH, cx = W / 2, cy = H / 2;
  g.fillStyle = PAL.cream; g.fillRect(0, 0, W, H);
  const main = card === null ? PAL.ink : card.c < 4 ? HEX[card.c] : PAL.ink;
  g.fillStyle = main; g.beginPath(); g.roundRect(15, 15, W - 30, H - 30, 24); g.fill();
  if (card === null) { // the back: the round table seen from above
    g.save(); g.clip();
    g.strokeStyle = 'rgba(255,245,226,.13)'; g.lineWidth = 7;
    for (let r = 150; r < 330; r += 30) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    g.restore();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; g.fillStyle = HEX[i % 4]; g.beginPath(); g.arc(cx + Math.cos(a) * 104, cy + Math.sin(a) * 104, 19, 0, 7); g.fill(); }
    g.fillStyle = PAL.coral; g.beginPath(); g.arc(cx, cy, 72, 0, 7); g.fill();
    g.fillStyle = PAL.cream; g.save(); g.translate(cx, cy); g.rotate(-.2); g.beginPath(); g.roundRect(-24, -36, 48, 72, 8); g.fill();
    g.fillStyle = PAL.ink; g.font = '50px "Lilita One", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 0, 3); g.restore();
    return;
  }
  g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.17)'; g.lineWidth = 9;
  for (let r = 142; r < 300; r += 34) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
  g.restore();
  if (card.c === 4) {
    wheel(g, cx, cy, 116); g.lineWidth = 9; g.strokeStyle = PAL.cream; g.beginPath(); g.arc(cx, cy, 116, 0, 7); g.stroke();
    g.fillStyle = PAL.ink; g.beginPath(); g.arc(cx, cy, card.v === '+4' ? 72 : 40, 0, 7); g.fill();
    g.fillStyle = PAL.cream; if (card.v === '+4') glyph(g, '+4', cx, cy, 62); else pip(g, 1, cx, cy, 20);
  } else {
    g.fillStyle = PAL.cream; g.beginPath(); g.arc(cx, cy, 112, 0, 7); g.fill();
    g.fillStyle = main; glyph(g, card.v, cx, cy, card.v.length > 1 ? 98 : 118);
  }
  for (const k of [0, 1]) {
    g.save(); g.translate(cx, cy); g.rotate(k * Math.PI); g.translate(-cx, -cy); g.fillStyle = PAL.cream;
    if (card.v === 'wild') wheel(g, 56, 60, 24); else glyph(g, card.v, 56, 60, card.v === '+4' || card.v === '+2' ? 44 : 46, true);
    if (card.c < 4) pip(g, card.c, 56, 114, 15);
    g.restore();
  }
}
const slot = card => card === null ? 54 : card.c === 4 ? (card.v === 'wild' ? 52 : 53) : card.c * 13 + ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2'].indexOf(card.v);
function sheet() {
  const c = document.createElement('canvas'); c.width = CW * COLS; c.height = CH * ROWS;
  const g = c.getContext('2d'), done = {};
  for (const k of [...CARDS, null]) {
    const s = slot(k); if (done[s]) continue; done[s] = 1;
    g.save(); g.translate((s % COLS) * CW, Math.floor(s / COLS) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); drawCard(g, k); g.restore();
  }
  return c;
}
const W3 = .0775, H3 = .11625, THICK = .00065; // a little larger than life, to read across the table
const roundShape = (() => { const s = new T.Shape(), x = W3 / 2, y = H3 / 2, r = .0062; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s; })();
const geoCache = {};
function cardGeo(card) { // front and back in one mesh
  const s = slot(card); if (geoCache[s]) return geoCache[s];
  const f = new T.ShapeGeometry(roundShape, 5), p = f.attributes.position, n = p.count, idx = f.index.array;
  const pos = [], nor = [], uv = [], ind = [];
  for (const side of [0, 1]) {
    const q = side ? 54 : s, ox = q % COLS, oy = Math.floor(q / COLS);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i); pos.push(x, y, side ? -.00012 : .00012); nor.push(0, 0, side ? -1 : 1);
      const u = (side ? -x : x) / W3 + .5, v = y / H3 + .5;
      uv.push((ox + .004 + u * .992) / COLS, 1 - (oy + .004 + (1 - v) * .992) / ROWS);
    }
    for (let i = 0; i < idx.length; i += 3) side ? ind.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n) : ind.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
  return geoCache[s] = g;
}


const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
const lathe = (pts, mat, seg = 128) => mesh(new T.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? pts.slice().reverse() : pts).map(p => new T.Vector2(...p)), seg), mat);
const glowTex = stops => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); stops.forEach(([k, s]) => r.addColorStop(k, s)); g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new T.CanvasTexture(c); };

const CAST = [
  { key: 'arthur', name: 'Arthur', sex: 'm', forget: .12 },
  { key: 'maya', name: 'Maya', sex: 'f', forget: 0 },
  { key: 'theo', name: 'Theo', sex: 'm', forget: .18 },
  { key: 'elena', name: 'Elena', sex: 'f', forget: -.06 },
  { key: 'dev', name: 'Dev', sex: 'm', forget: .04 },
  { key: 'clara', name: 'Clara', sex: 'f', forget: .08 },
  { key: 'zara', name: 'Zara', sex: 'f', forget: .02 },
  { key: 'nina', name: 'Nina', sex: 'f', forget: -.04 },
  { key: 'sofia', name: 'Sofia', sex: 'f', forget: .05 },
  { key: 'marcus', name: 'Marcus', sex: 'm', forget: .06 },
  { key: 'valentina', name: 'Valentina', sex: 'f', forget: 0 },
];
const WHO = { 2: [1], 3: [0, 3], 4: [0, 1, 4], 5: [0, 1, 4, 3], 6: [2, 3, 0, 1, 4] };

// where the table stands: a photo all the way round, and the light measured there. turn: which part of the photo is behind the table; h, R: how high the camera was and how far away the walls are
const PLACES = [
  { name: 'Lounge', pic: 'room-small.jpg', light: 'room-light.json', turn: 0, h: 1.55, R: 4.4, gain: 1, dim: .9, key: '#fff3e2', keyI: 1.9, from: [1.25, 2.5, 1.5], warm: 5, shade: .42 },
  { name: 'Parlour', pic: 'place-parlour.jpg', light: 'place-parlour.json', turn: 0, h: 1.5, R: 4.6, gain: 1, dim: .9, key: '#fff0d8', keyI: 1.9, from: [1.25, 2.5, 1.5], warm: 4, shade: .4 },
  { name: 'Café', pic: 'place-cafe.jpg', light: 'place-cafe.json', turn: .35, h: 1.4, R: 4.6, gain: 1.5, dim: .95, key: '#fff4e6', keyI: 1.7, from: [1.25, 2.5, 1.5], warm: 4, shade: .38 },
  { name: 'Seaside', pic: 'place-seaside.jpg', light: 'place-seaside.json', turn: .36, h: 1.05, R: 3.4, gain: 1.5, dim: .95, key: '#ffc48a', keyI: 2.3, from: [2.1, 1.7, .5], warm: 2.5, shade: .4 },
  { name: 'City night', pic: 'place-city.jpg', light: 'place-city.json', turn: .39, h: .7, R: 3.6, gain: .8, dim: .95, key: '#ffd2a0', keyI: 1.3, from: [1.25, 2.5, 1.5], warm: 4, shade: .45 },
  { name: 'Park', pic: 'place-park.jpg', light: 'place-park.json', turn: .15, h: 1.15, R: 5, gain: 1.05, dim: .95, key: '#fffbe8', keyI: 2, from: [.9, 2.8, .9], warm: 0, shade: .42 },
];
const Stage = {
  PAL, HEX, CAST, PLACES, calm, ready: false, people: {},
  team(n, picked = []) { // who sits down: the people picked, or a good default group
    if (picked[0]?.look) return picked.map(x => Math.max(0, CAST.findIndex(c => c.key === x.look))); // online: exactly these, even two alike
    const L = [...new Set(picked)].map(k => CAST.findIndex(c => c.key === k)).filter(k => k >= 0).slice(0, n - 1); for (const k of [...WHO[n], ...CAST.keys()]) if (L.length < n - 1 && !L.includes(k)) L.push(k); return picked.length ? L : WHO[n].slice();
  },
  async init(canvas, onLoad = () => {}, need = 4, picked, where = 0) {
    const spot = PLACES[where] || PLACES[0]; this.where = PLACES.indexOf(spot);
    const dir = 'assets/'; let done = 0; const crew = this.team(need, picked), total = 12 + 8 * crew.length, tick = () => onLoad(++done / total), pic = (n, c, f) => People.pic(dir + n, c, 8, f).then(t => (tick(), t));
    const R = this.R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
    const S = this.S = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, .04, 30); S.add(this.cam);
    const font = Promise.race([document.fonts.load('80px "Lilita One"'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
    const get = (n, f) => People.bytes(dir + n).then(b => (tick(), f(b)));
    const [room, light, chair, cd, cn, ca, felt, feltN, wood, woodN, woodR] = await Promise.all([People.pic(dir + spot.pic, true, 1).then(t => (tick(), t)), get(spot.light, b => new Uint8Array(b)), get('chair.json', b => b), pic('chair.jpg', true, false), pic('chair-n.jpg', false, false), pic('chair-arm.jpg', false, false), pic('cloth.jpg', true), pic('cloth-n.jpg'), pic('wood.jpg', true), pic('wood-n.jpg'), pic('wood-r.jpg'), People.loadMoves(dir + 'moves.json').then(tick), ...crew.map(k => this.person(k, tick)), font]);
    await People.upload(R); this.lights(); this.room(room); this.air(spot, light); this.furniture({ chair, cd, cn, ca, felt, feltN, wood, woodN, woodR });
    this.tex = new T.CanvasTexture(sheet()); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = R.capabilities.getMaxAnisotropy();
    this.cards = new Map(); this.seats = []; this.handBase = []; this.hover = -1; this.dim = false; this.play = new Set(); this.color = new T.Color(PAL.cream); this.dir = 1; this.flip = 0; this.spin = 0; this.glowAt = V(0, TOP + .002, 0); this.glowOn = 0;
    this.ray = new T.Raycaster(); this.clock = new T.Clock(); this.t = 0; this.deckN = 80; this.confetti = null; this.ready = true;
  },
  person(k, tick = () => {}) { const c = CAST[k]; return this.people[k] || (this.people[k] = People.loadPerson(c.key, 'assets/', tick, c.sex).catch(e => { delete this.people[k]; throw e; })); },
  async go(where) { // move the table to another place; the old photo leaves the memory
    const spot = PLACES[where]; if (!spot || !this.ready) return true; const my = this.move = (this.move || 0) + 1; if (where === this.where) return true; const [map, light] = await Promise.all([People.pic('assets/' + spot.pic, true, 1), People.bytes('assets/' + spot.light)]);
    await People.upload(this.R); if (my !== this.move) { map.dispose(); return false; } const u = this.roomU, old = u.map.value; u.map.value = map; old.dispose(); this.where = where; this.air(spot, new Uint8Array(light)); return true;
  },
  air(o, px) { // the real light of the place, measured by the photographer's camera
    const S = this.S, W = Math.round(Math.sqrt(px.length / 2)), H = W / 2, f = new Float32Array(W * H * 4), u = this.roomU, by = Math.round(o.turn * W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + (x + by) % W) * 4, d = ((H - 1 - y) * W + x) * 4, e = Math.pow(2, px[s + 3] - 136) * o.gain; for (let c = 0; c < 3; c++) f[d + c] = Math.min(px[s + c] * e, 40); f[d + 3] = 1; }
    const t = new T.DataTexture(f, W, H, T.RGBAFormat, T.FloatType); t.mapping = T.EquirectangularReflectionMapping; t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
    const p = new T.PMREMGenerator(this.R); const was = this.envRT; this.envRT = p.fromEquirectangular(t); S.environment = this.envRT.texture; was?.dispose(); p.dispose(); t.dispose();
    u.h.value = o.h; u.R.value = o.R; u.turn.value = o.turn; u.dim.value = o.dim; this.keyL.color.set(o.key); this.keyL.intensity = o.keyI; this.keyL.position.set(...o.from); this.warmL.intensity = o.warm; this.shadeM.opacity = o.shade;
  },
  lights() {
    const S = this.S;
    const key = new T.DirectionalLight('#fff3e2', 1.9); key.position.set(1.25, 2.5, 1.5); key.target.position.set(0, TOP, 0); key.castShadow = true; const c = key.shadow.camera; c.left = c.bottom = -1.7; c.right = c.top = 1.7; c.near = .5; c.far = 6; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.radius = 5; S.add(key, key.target); this.keyL = key;
    const warm = new T.SpotLight('#ffd9a0', 5, 5, .62, .9, 2); warm.position.set(-.1, 2.55, -.1); warm.target.position.set(0, TOP, 0); S.add(warm, warm.target); this.warmL = warm;
  },
  room(map) { // the photo is projected onto a floor and walls, so it shifts correctly as the camera moves
    this.roomU = { map: { value: map }, h: { value: 1.55 }, R: { value: 4.4 }, turn: { value: 0 }, dim: { value: .9 } };
    const m = new T.Mesh(new T.SphereGeometry(12, 48, 32), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: this.roomU,
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; gl_Position.z = gl_Position.w * .99999; }',
      fragmentShader: `uniform sampler2D map; uniform float h, R, turn, dim; varying vec3 w;
      void main(){ vec3 c = cameraPosition, d = normalize(w - c), C = vec3(0., h, 0.); float r2 = R*R + h*h; vec3 p; float t = d.y < 0. ? -c.y / d.y : -1.; p = c + d*t;
        if (t < 0. || dot(p.xz,p.xz) > R*R) { vec3 o = c - C; float b = dot(o,d); t = -b + sqrt(max(b*b - dot(o,o) + r2, 0.)); p = c + d*t; }
        vec3 q = normalize(p - C); vec2 uv = vec2(fract(atan(q.z, q.x) / 6.2831853 + .5 + turn), asin(clamp(q.y,-1.,1.)) / 3.14159265 + .5);
        vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
        vec3 k = textureGrad(map, uv, dx * 1.6, dy * 1.6).rgb; gl_FragColor = vec4(k * dim, 1.);
        #include <colorspace_fragment>
      }` })); m.renderOrder = 10; m.frustumCulled = false; this.S.add(m);
    const sh = new T.Mesh(new T.CircleGeometry(3, 48), this.shadeM = new T.ShadowMaterial({ opacity: .42, color: '#1a0d06' })); sh.rotation.x = -Math.PI / 2; sh.position.y = .002; sh.receiveShadow = true; this.S.add(sh);
    this.aoTex = glowTex([[0, 'rgba(16,8,4,.72)'], [.5, 'rgba(16,8,4,.4)'], [1, 'rgba(16,8,4,0)']]);
    this.S.add(this.patch(1.5, 0, 0, .8));
  },
  patch(r, x, z, o) { const m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), new T.MeshBasicMaterial({ map: this.aoTex, transparent: true, depthWrite: false, opacity: o, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, .004, z); return m; },
  furniture(t) {
    const S = this.S, rep = (m, x, y = x) => { m.repeat.set(x, y); return m; };
    [t.wood, t.woodN, t.woodR].forEach(m => rep(m, 5, 1.2)); [t.felt, t.feltN].forEach(m => rep(m, 3.2));
    const wood = new T.MeshPhysicalMaterial({ map: t.wood, normalMap: t.woodN, roughnessMap: t.woodR, roughness: .85, color: '#7a4f38', clearcoat: .55, clearcoatRoughness: .22 });
    const r = RT, y = TOP; S.add(lathe([[0, y - .036], [r - .1, y - .036], [r - .02, y - .032], [r - .002, y - .02], [r + .002, y - .008], [r - .006, y + .001], [r - .02, y + .005], [r - .05, y + .005], [r - .056, y + .0015], [r - .058, y - .002]], wood, 160));
    S.add(lathe([[0, y - .03], [.34, y - .036], [.34, y - .1], [.325, y - .105], [0, y - .105]], wood));
    S.add(lathe([[.13, y - .1], [.075, y - .15], [.05, y - .24], [.058, .4], [.085, .3], [.07, .24], [.1, .19], [.24, .09], [.32, .045], [.335, .02], [.33, 0]], wood, 64));
    // wool cloth, dyed bottle green
    const cloth = new T.MeshPhysicalMaterial({ map: t.felt, normalMap: t.feltN, normalScale: new T.Vector2(.55, .55), color: '#2c5a4c', roughness: .96, sheen: .5, sheenRoughness: .6, sheenColor: new T.Color('#4d7a68'), envMapIntensity: .8 });
    const f = mesh(new T.CircleGeometry(r - .056, 128), cloth, 0, y, 0); f.rotation.x = -Math.PI / 2; f.castShadow = false; S.add(f);
    // stitched ring: its colour is the colour in play, its arrows point the way of play
    this.arrMat = new T.MeshStandardMaterial({ color: '#fff', roughness: .7, side: T.DoubleSide, emissiveIntensity: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.arrows = new T.Group();
    const s = new T.Shape(); s.moveTo(.0165, 0); s.lineTo(-.001, .0165); s.lineTo(-.0145, .0165); s.lineTo(.003, 0); s.lineTo(-.0145, -.0165); s.lineTo(-.001, -.0165); const sg = new T.ShapeGeometry(s);
    for (let i = 0; i < 14; i++) { const h = new T.Group(), a = new T.Mesh(sg, this.arrMat); a.rotation.x = -Math.PI / 2; a.receiveShadow = true; h.add(a); this.arrows.add(h); }
    this.ring = new T.Mesh(new T.RingGeometry(.1475, .1525, 128), this.arrMat); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = y + .0012; this.ring.receiveShadow = true; S.add(this.arrows, this.ring);
    this.glow = new T.Mesh(new T.PlaneGeometry(.52, .52), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: glowTex([[0, 'rgba(255,214,140,.5)'], [.5, 'rgba(255,196,120,.2)'], [1, 'rgba(255,190,110,0)']]) })); this.glow.rotation.x = -Math.PI / 2; S.add(this.glow);
    // chair
    { const b = t.chair, [n, m] = new Uint32Array(b, 0, 2), g = new T.BufferGeometry(); let o = 8; const take = k => { const a = new T.BufferAttribute(new Float32Array(b, o, n * k), k); o += n * k * 4; return a; };
      g.setAttribute('position', take(3)); g.setAttribute('normal', take(3)); g.setAttribute('uv', take(2)); g.setIndex(new T.BufferAttribute(new Uint16Array(b, o, m), 1));
      this.chairG = g; this.chairM = new T.MeshStandardMaterial({ map: t.cd, normalMap: t.cn, roughnessMap: t.ca, metalnessMap: t.ca, metalness: 1 }); }
    // two glasses of water, off to the side
    const clear = (o, k) => new T.MeshPhysicalMaterial({ color: k, transparent: true, blending: T.AdditiveBlending, opacity: o, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.1, side: T.DoubleSide, depthWrite: false }), glass = clear(.55, '#050606'), water = clear(.3, '#0a1210');
    this.glasses = [[2.62], [5.55]].map(([a]) => { const G = new T.Group(); const c = lathe([[0, 0], [.04, 0], [.041, .003], [0, .003]], new T.MeshStandardMaterial({ map: t.wood, color: '#6b4630', roughness: .6 }), 40), u = lathe([[0, .004], [.029, .004], [.031, .007], [.034, .1], [.0325, .1], [.0295, .013], [0, .013]], glass, 48), w = lathe([[0, .013], [.0293, .013], [.0318, .068], [0, .068]], water, 48); u.castShadow = false; w.castShadow = false; u.renderOrder = 3; w.renderOrder = 2; G.add(c, w, u); G.position.set(Math.cos(a) * .475, y + .001, Math.sin(a) * .475); S.add(G); return G; });
  },

  /* seats: 0 is you, then clockwise */
  async setPlayers(n, picked) {
    const crew = this.team(n, picked); this.seats.forEach(s => { if (s.a) { s.a.mesh.skeleton.dispose(); this.S.remove(s.a.g); this.S.remove(s.ch); } }); this.n = n; this.seats = [{ th: Math.PI / 2, o: V(0, 0, 1) }]; this.place(); const my = this.token = (this.token || 0) + 1;
    const data = await Promise.all(crew.map(k => this.person(k))); await People.upload(this.R); if (my !== this.token) return false;
    for (const k in this.people) if (!crew.includes(+k)) { const p = this.people[k]; delete this.people[k]; p.then(d => { d.g.dispose(); d.mats.forEach(m => { m.map?.dispose(); m.normalMap?.dispose(); m.roughnessMap?.dispose(); m.dispose(); }); }, () => {}); } // whoever left the table leaves the memory too
    crew.forEach((k, i) => { const s = this.seats[i + 1], a = s.a = new Person(data[i], picked?.[i]?.name ? { ...CAST[k], name: picked[i].name } : CAST[k]); s.ch = new T.Group(); const c = mesh(this.chairG, this.chairM, 0, 0, -.02); c.scale.setScalar(1.02); s.ch.add(c, this.patch(.42, 0, 0, .75)); this.S.add(a.g, s.ch); a.look.set(0, 1, .5); });
    this.place(); this.resize(); return true;
  },
  place() {
    const n = this.n, tall = this.tall, first = Math.max(360 / n, tall ? 84 : 72), stepA = n > 2 ? (360 - 2 * first) / (n - 2) : 0;
    for (let i = 1; i < n; i++) {
      const th = (90 + (n === 2 ? 180 : first + stepA * (i - 1))) * Math.PI / 180, s = this.seats[i] || (this.seats[i] = {}); s.th = th; s.o = V(Math.cos(th), 0, Math.sin(th)); s.yaw = Math.atan2(s.o.x, s.o.z);
      if (s.a) { s.a.g.position.copy(s.o).multiplyScalar(SEAT); s.a.g.rotation.y = s.yaw + Math.PI; s.ch.position.copy(s.a.g.position); s.ch.rotation.y = s.a.g.rotation.y; s.a.g.updateMatrixWorld(true); this.hide(s); }
    }
  },
  hide(s) { // turn a fan just enough that you never see its faces
    if (!this.camHome) return; const f = s.o.clone().multiplyScalar(SEAT - .3), c = this.camHome.clone().sub(f), a = Math.atan2(s.o.x, s.o.z), b = Math.atan2(c.x, c.z), d = Math.atan2(Math.sin(a - b), Math.cos(a - b)), need = 1.95; s.a.fanYaw = Math.abs(d) < need ? clamp(Math.sign(d) * (need - Math.abs(d)), -.75, .75) : 0;
  },
  resize() {
    const w = innerWidth, h = innerHeight, asp = w / h; this.w = w; this.h = h; this.tall = asp < .8;
    this.R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * (this.sharp || 1)); this.R.setSize(w, h, false); if (this.n) this.place();
    this.pile = this.tall ? 1.75 : 1.16; this.cardPx = this.tall ? clamp(w * .33, 104, 150) : clamp(h * .235, 104, 200);
    this.rowMax = Math.max(6, Math.floor((Math.min(w, 1000) - 40 - this.cardPx * .667) / (this.tall ? 25 : 27)) + 1); this.handBand = this.cardPx * (this.tall ? 1.12 : .98);
    const c = this.cam; c.aspect = asp; c.fov = 38; c.clearViewOffset(); c.updateProjectionMatrix();
    const topPx = h < 520 ? 30 : this.tall ? 108 : 56, botPx = this.handBand + (h < 520 ? 24 : this.tall ? 112 : 58), region = Math.max(h - topPx - botPx, 120), cy = topPx + region / 2;
    const pitch = (this.tall ? 33 : 21.5) * Math.PI / 180, look = V(0, this.tall ? .92 : 1, 0), pts = [V(-.3, TOP, .36), V(.3, TOP, .36)]; if (this.tall) pts.push(V(-RT * .9, TOP, 0), V(RT * .9, TOP, 0));
    this.seats.slice(1).forEach(s => { const side = V(-s.o.z, 0, s.o.x); for (const k of [-.2, .2]) pts.push(s.o.clone().multiplyScalar(SEAT - .06).addScaledVector(side, k).setY(1.41)); });
    for (let d = 1.15; d < 8; d += .03) { c.position.set(0, look.y + Math.sin(pitch) * d, look.z + Math.cos(pitch) * d); c.lookAt(look); c.updateMatrixWorld(); if (pts.every(p => { const q = p.clone().project(c); return Math.abs(q.x) < (this.tall ? 1.04 : .97) * (1 - (this.shiftX || 0) * 2 / w) && q.y < region / h && q.y > -region / h - .06; })) break; }
    this.camHome = c.position.clone(); this.lookAt = look; this.seats.forEach(s => s.a && this.hide(s)); c.setViewOffset(w, h, -(this.shiftX || 0), h / 2 - cy, w, h); c.updateMatrixWorld();
    this.D = .4; this.px = this.cam2(1, 0).x - this.cam2(0, 0).x; this.layoutHand();
  },
  cam2(x, y) { const v = V(x / this.w * 2 - 1, 1 - y / this.h * 2, .5).applyMatrix4(this.cam.projectionMatrixInverse); return v.multiplyScalar(-this.D / v.z); },
  project(p) { const v = p.clone().project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; },

  /* ---------- where everybody looks ---------- */
  face(p) { if (!p) return this.camHome; return this.seats[p].a.b.Head.getWorldPosition(V(0, 0, 0)).add(V(0, .08, 0)); },
  watch(p) { this.focus = p; this.focusT = 0; },
  attention(dt) { // people watch whoever's turn it is, glance at the pile, and study their own cards when it is theirs
    this.focusT = (this.focusT || 0) - dt; if (this.focusT > 0) return; this.focusT = .9 + Math.random() * 1.8;
    this.seats.forEach((s, i) => { const a = s.a; if (!a || a.locked || a.flirt > 0) return; if (a.sex === 'f' && i !== this.focus && Math.random() < .16) { a.look.copy(this.camHome); a.tease(Math.random() < .45); return; } const r = Math.random(), f = this.focus, pile = V(.05, TOP, 0), mine = a.hold ? a.g.localToWorld(a.fanP ? a.fanP.clone().add(V(0, .08, 0)) : V(0, 1, .3)) : pile;
      a.look.copy(f === undefined || f < 0 ? (r < .7 ? this.camHome : this.face(1 + Math.floor(Math.random() * (this.n - 1)))) : i === f ? (r < .72 ? mine : r < .92 ? pile : this.face((i + 1) % this.n)) : r < .55 ? this.face(f) : r < .8 ? pile : r < .93 ? mine : this.camHome); });
  },
  glowTo(p) { const o = this.seats[p].o; this.glowAt.set(o.x * .4, TOP + .0018, o.z * .4); this.glowOn = 1; },

  /* ---------- cards ---------- */
  card(id) {
    let c = this.cards.get(id); if (c) return c;
    const m = new T.Mesh(cardGeo(CARDS[id] || null), new T.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: .42, envMapIntensity: .9 })); m.castShadow = m.receiveShadow = true; this.S.add(m);
    c = { id, m, zone: 'deck', i: 0, n: 1, p: 0, pos: V(0, 0, 0), q: new T.Quaternion(), j: Math.random() - .5, j2: Math.random() - .5, an: null, lift: 0, sh: 1 };
    const s = this.home(c, c.pos, c.q); m.position.copy(c.pos); m.quaternion.copy(c.q); m.scale.setScalar(s); this.cards.set(id, c); return c;
  },
  rename(a, b) { const c = this.cards.get(a); if (!c || a === b) return; this.drop(b); this.cards.delete(a); c.id = b; c.m.geometry = cardGeo(CARDS[b] || null); this.cards.set(b, c); }, // online, a card you cannot see is a blank until it is shown
  drop(id) { const c = this.cards.get(id); if (c) { this.S.remove(c.m); c.m.material.dispose(); this.cards.delete(id); } },
  clear() { [...this.cards.keys()].forEach(id => this.drop(id)); this.seats.forEach(s => { if (s.a) { s.a.hold = false; s.a.path = null; } }); },
  send(id, zone, o = {}) {
    const c = this.card(id); Object.assign(c, { zone }, o.to || {});
    c.an = { t: -(o.delay || 0), d: calm ? .18 : (o.dur || .5), arc: calm ? 0 : (o.arc ?? .1), p: c.m.position.clone(), q: c.m.quaternion.clone(), s: c.m.scale.x, spin: calm ? 0 : (o.spin || 0) }; c.kill = !!o.kill;
  },
  home(c, pos, q) {
    const E = this.E || (this.E = new T.Euler()), Q = this.Q2 || (this.Q2 = new T.Quaternion()), P = this.pile;
    if (c.zone === 'hand') {
      const b = c.b || { x: 0, y: 0, r: 0 }; pos.set(b.x, b.y + c.lift, -this.D + c.i * .00035 + c.lift * .1); this.cam.localToWorld(pos);
      q.copy(this.cam.quaternion).multiply(Q.setFromEuler(E.set(0, 0, b.r))); return this.cardPx * this.px / H3;
    }
    if (c.zone === 'bot') { // in the fan this person is holding
      const a = this.seats[c.p].a; if (!a.fanP) return 1; const k = c.i - (c.n - 1) / 2, st = Math.min(.17, 1.15 / c.n), r = -k * st; pos.set(-Math.sin(r) * .078, Math.cos(r) * .078 - .012, c.i * .0007 - .002).applyQuaternion(a.fanQ).add(a.fanP); a.g.localToWorld(pos); q.copy(a.g.quaternion).multiply(a.fanQ).multiply(Q.setFromAxisAngle(this.zz || (this.zz = V(0, 0, 1)), r)); return 1;
    }
    if (c.zone === 'held') { // between thumb and finger of the right hand
      const a = this.seats[c.p].a, h = a.held; q.copy(h.q).multiply(Q.setFromEuler(E.set(-Math.PI / 2, 0, -Math.PI / 2 + (c.k || 0) * .05))); pos.set(.03, .001 * (c.k || 0), .012).applyQuaternion(h.q).add(h.p); return 1;
    }
    if (c.zone === 'stack') { const s = this.seats[c.p], r = c.p ? .43 : .36; pos.set(s.o.x * r + c.j * .012, TOP + .001 + c.i * THICK, s.o.z * r + c.j2 * .012); q.setFromEuler(E.set(Math.PI / 2, 0, Math.PI - (s.yaw || 0) + c.j * .22)); return 1; }
    if (c.zone === 'show') { const s = this.seats[c.p], sp = Math.min(.05, .3 / c.n); pos.set(clamp(s.o.x * .36, -.3, .3) + (c.i - (c.n - 1) / 2) * sp, TOP + .0015 + c.i * THICK, s.o.z * .37 - (Math.abs(s.o.x) > .8 ? .02 : 0)); q.setFromEuler(E.set(-Math.PI / 2, 0, c.j * .06)); return 1; }
    if (c.zone === 'pile') { pos.set(P * .053 + c.j * .016, TOP + .0015 + c.i * THICK, c.j2 * .016); q.setFromEuler(E.set(-Math.PI / 2, 0, c.j * .55)); return P; }
    pos.set(-P * .053, TOP + .0015 + this.deckN * THICK, 0); q.setFromEuler(E.set(Math.PI / 2, 0, Math.PI)); return P;
  },
  setHand(ids) { this.hand = ids; this.layoutHand(); },
  layoutHand() {
    const ids = this.hand || []; if (!this.px) return; const u = this.px, cw = this.cardPx * .667, N = ids.length, rows = Math.ceil(N / this.rowMax) || 1, per = Math.ceil(N / rows), org = this.cam2(this.w / 2, this.h);
    this.handBase = ids.map((id, i) => {
      const r = Math.floor(i / per), n = Math.min(per, N - r * per), k = i - r * per - (n - 1) / 2, room = Math.min(this.w, 1000) - 40 - cw, sp = n > 1 ? Math.min(cw * .8, room / (n - 1)) : 0, bend = Math.min(.035, .3 / n), up = this.cardPx * (this.tall ? .62 : .46) + (rows - 1 - r) * this.cardPx * .4 - k * k * sp * bend * .5;
      const b = { x: org.x + k * sp * u, y: org.y + up * u, r: -k * bend, sp, px: this.w / 2 + k * sp, py: this.h - up }, c = this.card(id); c.b = b; c.i = i; c.n = N; return b;
    });
  },
  pick(x, y) { for (let i = this.handBase.length - 1; i >= 0; i--) { const b = this.handBase[i], dx = x - b.px, dy = y - b.py, c = Math.cos(b.r), s = Math.sin(b.r), lx = dx * c - dy * s, ly = dx * s + dy * c, H = this.cardPx; if (Math.abs(lx) < H * .333 && ly > -H * (i === this.hover ? .68 : .5) && ly < H) return i; } return -1; },
  onDeck(x, y) { this.ray.setFromCamera(new T.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const p = this.ray.ray.intersectPlane(new T.Plane(V(0, 1, 0), -TOP - .03), V(0, 0, 0)); return !!p && Math.abs(p.x + this.pile * .053) < this.pile * .05 && Math.abs(p.z) < this.pile * .075; },
  setDeck(n) {
    this.deckN = n;
    if (!this.deck) {
      const g = new T.ExtrudeGeometry(roundShape, { depth: 1, bevelEnabled: false, curveSegments: 5 }), c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'); for (let i = 0; i < 256; i++) { const v = 205 + Math.random() * 45 | 0; x.fillStyle = `rgb(${v},${v - 5},${v - 16})`; x.fillRect(0, i, 8, 1); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      this.deck = mesh(g, new T.MeshStandardMaterial({ map: t, roughness: .8 })); this.deck.rotation.x = -Math.PI / 2; this.S.add(this.deck);
      this.deckTop = new T.Mesh(cardGeo(CARDS[0]), new T.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: '#fff', emissiveIntensity: 0, roughness: .42 })); this.deckTop.receiveShadow = true; this.S.add(this.deckTop);
    }
    this.deck.visible = this.deckTop.visible = n > 0;
  },

  /* ---------- people doing things ---------- */
  reachFan(a) { return () => { const q = a.frame(V(.72, .3, .18), V(.15, .25, -1)); return a.at(a.fanP.clone().add(V(-.055, .075, -.012)), q); }; },
  reachPile(a, up = .035) { return () => { const p = a.local(V(this.pile * .053, TOP + up, 0)), f = p.clone().setY(0).normalize(); return a.at(p.clone().addScaledVector(f, -.03), a.frame(f.clone().add(V(0, -.55, 0)), V(.75, .1, .1).add(V(0, -.35, 0)))); }; },
  reachDeck(a) { return () => { const p = a.local(V(-this.pile * .053, TOP + .012 + this.deckN * THICK, 0)), f = p.clone().setY(0).normalize(); return a.at(p.clone().addScaledVector(f, -.045), a.frame(f.clone().add(V(0, -.6, 0)), V(0, -1, 0).addScaledVector(f, -.5))); }; },
  async botPlay(p, id, depth, onGrab) { // take a card out of the fan, reach over, put it down
    const a = this.seats[p].a; if (calm) { onGrab(); this.send(id, 'pile', { to: { i: depth } }); await new Promise(r => setTimeout(r, 200)); return; }
    a.locked = true; a.look.copy(a.g.localToWorld(a.fanP.clone().add(V(0, .07, 0)))); let landed; const land = new Promise(r => { landed = r; });
    a.move([{ d: .5, to: this.reachFan(a), arc: .03, done: () => { this.send(id, 'held', { to: { p, k: 0 }, dur: .12, arc: 0 }); onGrab(); a.look.set(this.pile * .053, TOP, 0); } },
      { d: .62, to: this.reachPile(a), arc: .07, done: () => { this.send(id, 'pile', { to: { i: depth }, dur: .16, arc: 0 }); a.locked = false; setTimeout(landed, 110); } }, { d: .12, to: this.reachPile(a, .06), shape: 'open' }, { d: .75, rest: true }]);
    await land;
  },
  async botDraw(p, ids, onTake, onKeep) { // reach to the deck, bring the cards back into the fan
    const a = this.seats[p].a; if (calm) { ids.forEach((id, i) => { this.card(id); onTake(i); this.send(id, 'bot', { to: { p } }); }); onKeep(); await new Promise(r => setTimeout(r, 200)); return; }
    a.locked = true; a.look.set(-this.pile * .053, TOP, 0); let ok; const kept = new Promise(r => { ok = r; }), n = ids.length;
    const steps = [{ d: .6, to: this.reachDeck(a), arc: .05, shape: 'open', done: () => grab(0) }]; const grab = i => { this.card(ids[i]); this.send(ids[i], 'held', { to: { p, k: i }, dur: .13, arc: 0 }); onTake(i); };
    for (let i = 1; i < n; i++) steps.push({ d: .13, to: () => { const b = this.reachDeck(a)(); b.p.y += i % 2 ? .018 : 0; return b; }, done: () => grab(i) });
    steps.push({ d: .62, to: this.reachFan(a), arc: .05, done: () => { ids.forEach(id => this.send(id, 'bot', { to: { p }, dur: .22, arc: 0 })); onKeep(); a.locked = false; ok(); } }, { d: .7, rest: true });
    a.move(steps); await kept;
  },
  pickUp(p) { const a = this.seats[p].a; a.hold = true; }, putDown(p) { const a = this.seats[p]?.a; if (a) a.hold = false; },
  mood(p, m, t = 1.8) { const a = this.seats[p]?.a; if (!a) return; a.mood = m; a.moodT = t; if (m < 0) { a.shock = .45; if (!a.path && Math.random() < .5) a.gesture('gestic_shrug_01'); } },
  party() {
    if (calm) return; const n = 200, m = new T.InstancedMesh(new T.PlaneGeometry(.011, .018), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .35, metalness: .2 }), n), P = [];
    for (let i = 0; i < n; i++) { m.setColorAt(i, new T.Color([...HEX, '#d9b465'][i % 5])); P.push({ p: V((Math.random() - .5) * 1.5, 1.9 + Math.random() * .9, (Math.random() - .5) * 1.3), v: V((Math.random() - .5) * .3, -.2, (Math.random() - .5) * .3), r: V(Math.random() * 6, Math.random() * 6, Math.random() * 6), s: 2 + Math.random() * 5 }); }
    if (this.confetti) this.S.remove(this.confetti.m); this.confetti = { m, P, t: 0 }; this.S.add(m); m.frustumCulled = false; m.castShadow = true;
  },
  frame(fixed) {
    const raw = this.clock.getDelta(); // stay smooth: trade a little sharpness when frames come late
    if (raw < .2 && !this.resting) { this.slow = (this.slow || .016) * .97 + raw * .03; this.warm = (this.warm || 0) + 1; if (this.warm > 150 && !this.settled) { const s = this.sharp || 1; if (this.was && this.slow > this.was * .93) { this.sharp = this.wasSharp; this.settled = this.lite = true; } // it didn't help, so give the sharpness back
        else if (this.slow > .0205 && s > .73) { this.was = this.slow; this.wasSharp = s; this.sharp = Math.max(.72, s * .85); } else if (this.was) this.settled = true; if ((this.sharp || 1) !== s) { this.R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * this.sharp); this.R.setSize(this.w, this.h, false); } this.warm = 0; } }
    const dt = fixed || Math.min(raw, this.resting ? .12 : .05), t = this.t += dt, k = r => 1 - Math.exp(-r * dt), c = this.cam;
    c.position.copy(this.camHome); if (!calm) { c.position.x += Math.sin(t * .19) * .035; c.position.y += Math.sin(t * .27) * .008; } c.lookAt(this.lookAt); c.updateMatrixWorld();
    this.attention(dt); for (const s of this.seats) if (s.a) s.a.update(dt, t, TOP);
    if (this.deck) { const P = this.pile, h = Math.max(this.deckN * THICK, .0005); this.deck.position.set(-P * .053, TOP + .0005, 0); this.deck.scale.set(P, P, h); this.deckTop.position.set(-P * .053, TOP + .0012 + h + (this.deckHot ? .006 + Math.sin(t * 5) * .003 : 0), 0); this.deckTop.rotation.set(Math.PI / 2, 0, Math.PI); this.deckTop.scale.setScalar(P); this.deckTop.material.emissiveIntensity = this.deckHot ? .28 + Math.sin(t * 5) * .16 : 0; }
    const pos = this.tp || (this.tp = V(0, 0, 0)), q = this.tq || (this.tq = new T.Quaternion());
    for (const o of [...this.cards.values()]) {
      const up = o.zone === 'hand' && this.hover === o.i, want = o.zone === 'hand' ? (up ? this.cardPx * .24 * this.px : this.dim && this.play.has(o.id) ? this.cardPx * .085 * this.px : 0) : 0; o.lift += (want - o.lift) * k(18);
      const s = this.home(o, pos, q);
      if (o.an) {
        o.an.t += dt; const u = clamp(o.an.t / o.an.d, 0, 1), e = ease(u); o.m.position.lerpVectors(o.an.p, pos, e); o.m.position.y += Math.sin(u * Math.PI) * o.an.arc; o.m.quaternion.slerpQuaternions(o.an.q, q, e); if (o.an.spin) o.m.rotateZ(Math.sin(u * Math.PI) * o.an.spin); o.m.scale.setScalar(o.an.s + (s - o.an.s) * e);
        if (u >= 1) { o.an = null; if (o.kill) { this.drop(o.id); continue; } }
      } else if (o.zone === 'hand') { c.worldToLocal(pos); const l = o.loc || (o.loc = pos.clone()); l.lerp(pos, k(16)); if (l.distanceTo(pos) > .5) l.copy(pos); o.m.position.copy(l); c.localToWorld(o.m.position); o.m.quaternion.slerp(q, k(16)); o.m.scale.setScalar(s); }
      else if (o.zone === 'held') { o.m.position.copy(pos); o.m.quaternion.copy(q); }
      else if (o.zone === 'bot') { const a = this.seats[o.p].a, l = a.g.worldToLocal(pos.clone()), L = o.fl || (o.fl = l.clone()); L.lerp(l, k(12)); o.m.position.copy(a.g.localToWorld(pos.copy(L))); o.m.quaternion.slerp(q, k(14)); o.m.scale.setScalar(s); }
      else { o.m.position.lerp(pos, k(12)); o.m.quaternion.slerp(q, k(12)); o.m.scale.setScalar(o.m.scale.x + (s - o.m.scale.x) * k(12)); }
      if (o.an || o.zone !== 'hand') o.loc = null; if (o.an || o.zone !== 'bot') o.fl = null;
      const hand = o.zone === 'hand', M = o.m.material; o.m.castShadow = o.m.receiveShadow = !hand; const sh = hand && !o.an ? (this.dim && !this.play.has(o.id) ? .4 : 1) : 1; o.sh += (sh - o.sh) * k(12); M.color.setScalar(hand ? .48 * o.sh : 1); M.emissiveIntensity = hand ? .54 * o.sh : 0; M.envMapIntensity = hand ? .3 : .9; M.roughness = hand ? .7 : .42;
    }
    this.arrMat.color.lerp(this.color, k(7)); this.arrMat.emissive.copy(this.arrMat.color); this.flip += ((this.dir > 0 ? 0 : 1) - this.flip) * k(7); if (!calm) this.spin += dt * .24 * (1 - 2 * this.flip);
    const r = this.pile; this.ring.scale.setScalar(r * .98); this.arrows.children.forEach((h, i) => { const a = this.spin + i / 14 * Math.PI * 2, R = r * .176; h.position.set(Math.cos(a) * R, TOP + .0013, Math.sin(a) * R); h.scale.setScalar(r); h.rotation.y = -a - Math.PI / 2 + this.flip * Math.PI; });
    this.glow.position.lerp(this.glowAt, k(9)); this.glow.material.opacity += ((this.glowOn ? .8 + Math.sin(t * 3) * .15 : 0) - this.glow.material.opacity) * k(8);
    const C = this.confetti; if (C) { C.t += dt; const M = new T.Matrix4(), E = new T.Euler(), Q = new T.Quaternion(), one = V(1, 1, 1); C.P.forEach((p, i) => { const fl = p.p.y < TOP + .003 && Math.hypot(p.p.x, p.p.z) < RT; if (!fl && p.p.y > .01) { p.v.y += (-.75 - p.v.y) * 2 * dt; p.p.addScaledVector(p.v, dt); p.p.x += Math.sin(C.t * p.s + i) * .12 * dt; p.r.x += dt * p.s; p.r.z += dt * 2; } else p.r.set(Math.PI / 2, 0, p.r.z); M.compose(p.p, Q.setFromEuler(E.setFromVector3(p.r)), one); C.m.setMatrixAt(i, M); }); C.m.instanceMatrix.needsUpdate = true; if (C.t > 9) { this.S.remove(C.m); this.confetti = null; } }
    this.R.shadowMap.autoUpdate = !this.lite || (this.odd = !this.odd); this.R.render(this.S, c);
  },
};
window.Stage = Stage;
}
