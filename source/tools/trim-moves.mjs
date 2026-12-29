// drops motion clips the game never plays from assets/moves.json. node trim-moves.mjs
import fs from 'fs'; const F = '../../assets/moves.json', OUT = new Set(['m_idle_relaxed_01', 'm_idle_scratch_head', 'm_gestic_thoughtful', 'f_gestic_thoughtful']);
const u = Buffer.from(JSON.parse(fs.readFileSync(F))[0], 'base64'), n = u.readUInt32LE(0), m = JSON.parse(u.subarray(4, 4 + n).toString()), SZ = { Float32Array: 4, Int8Array: 1, Uint8Array: 1, Uint16Array: 2, Int16Array: 2 };
for (const k of Object.keys(m.clips)) if (OUT.has(k)) { delete m.clips[k]; delete m.data[k + '_q']; delete m.data[k + '_p']; }
const parts = []; let at = 0; for (const k in m.data) { const [t, o, l] = m.data[k], b = u.subarray(4 + n + o, 4 + n + o + l * SZ[t]), pad = (4 - b.length % 4) % 4; m.data[k] = [t, at, l]; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; }
let h = Buffer.from(JSON.stringify(m)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const z = Buffer.alloc(4); z.writeUInt32LE(h.length); fs.writeFileSync(F, JSON.stringify([Buffer.concat([z, h, ...parts]).toString('base64')])); console.log(Object.keys(m.clips).length, 'clips,', fs.statSync(F).size >> 10, 'KB');
