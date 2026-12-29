// node place.mjs <key> <photo.jpg> <light.hdr> [jpeg quality, 5 good, 9 smaller] : makes assets/place-<key>.jpg (the photo) and place-<key>.json (its measured light)
import fs from 'fs'; import { execFileSync } from 'child_process'; import { THREE } from './fbx.mjs';
const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js'), [key, jpg, hdr, q = '5'] = process.argv.slice(2), A = new URL('../../assets/', import.meta.url).pathname;
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', jpg, '-vf', 'scale=4096:2048:flags=lanczos', '-q:v', q, A + `place-${key}.jpg`]);
const f = fs.readFileSync(hdr), r = new RGBELoader(); r.setDataType(THREE.FloatType); const d = r.parse(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)), W = 256, H = 128, k = d.width / W, out = Buffer.alloc(W * H * 4); let avg = 0, w = 0, top = 0, at = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const s = [0, 0, 0]; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = ((y * k + j) * d.width + x * k + i) * 4; for (let c = 0; c < 3; c++) s[c] += d.data[o + c] / k / k; }
  const m = Math.max(...s), a = Math.sin((y + .5) / H * Math.PI), e = m > 1e-9 ? Math.ceil(Math.log2(m) + 1e-9) : -128; avg += Math.min(m, 40) * a; w += a; if (m > top) { top = m; at = [x / W, y / H]; } s.forEach((v, c) => { out[(y * W + x) * 4 + c] = Math.min(255, Math.floor(v / 2 ** e * 256)); }); out[(y * W + x) * 4 + 3] = e + 128;
}
fs.writeFileSync(A + `place-${key}.json`, JSON.stringify([out.toString('base64')])); console.log(key, 'average light', (avg / w).toFixed(3), 'brightest', top.toFixed(1), 'at', at);
