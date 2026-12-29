// Hindi text to the sound symbols Kokoro reads (the npm tool only knows English)
const C = { क: 'k', ख: 'kʰ', ग: 'ɡ', घ: 'ɡʰ', ङ: 'ŋ', च: 'ʧ', छ: 'ʧʰ', ज: 'ʤ', झ: 'ʤʰ', ञ: 'ɲ', ट: 'ʈ', ठ: 'ʈʰ', ड: 'ɖ', ढ: 'ɖʰ', ण: 'ɳ', त: 't', थ: 'tʰ', द: 'd', ध: 'dʰ', न: 'n', प: 'p', फ: 'pʰ', ब: 'b', भ: 'bʰ', म: 'm', य: 'j', र: 'ɾ', ल: 'l', व: 'ʋ', श: 'ʃ', ष: 'ʃ', स: 's', ह: 'h' };
const N = { क: 'k', ख: 'x', ग: 'ɣ', ज: 'z', झ: 'ʒ', ड: 'ɽ', ढ: 'ɽʰ', फ: 'f' }, M = { 'ा': 'aː', 'ि': 'ɪ', 'ी': 'iː', 'ु': 'ʊ', 'ू': 'uː', 'े': 'eː', 'ै': 'ɛː', 'ो': 'oː', 'ौ': 'ɔː', 'ृ': 'ɾɪ', 'ॉ': 'ɔː' }, I = { अ: 'ə', आ: 'aː', इ: 'ɪ', ई: 'iː', उ: 'ʊ', ऊ: 'uː', ए: 'eː', ऐ: 'ɛː', ओ: 'oː', औ: 'ɔː', ऑ: 'ɔː' };
function word(w) {
  const u = []; w = [...w.normalize('NFD')]; // units: {c} consonant or {v} vowel
  for (let i = 0; i < w.length; i++) { const ch = w[i];
    if (C[ch]) { let c = C[ch]; if (w[i + 1] === '़') { c = N[ch] || c; i++; } u.push({ c }); if (w[i + 1] === '्') i++; else if (!M[w[i + 1]]) u.push({ v: 'ə', free: true }); }
    else if (M[ch] || I[ch]) u.push({ v: M[ch] || I[ch] }); else if (ch === 'ँ' || ch === 'ं') { const nx = C[w[i + 1]], p = u.at(-1); p.free = false; if (ch === 'ं' && nx && !/ː/.test(p.v)) u.push({ c: /^[kɡ]/.test(nx) ? 'ŋ' : /^[pbm]/.test(nx) ? 'm' : 'n' }); else p.v = p.v[0] + '̃' + p.v.slice(1); } }
  const nv = () => u.filter(x => x.v).length; if (u.at(-1).free && nv() > 1) u.pop();
  for (let i = u.length - 3; i > 1; i--) if (u[i].free && u[i - 1].c && u[i - 2].v && u[i + 1]?.c && u[i + 2]?.v) u.splice(i, 1); // silent inner vowels
  u.forEach((x, i) => { if (x.free && u[i + 1]?.c === 'h' && !u[i + 2]?.v) x.v = 'ɛ'; }); // kahte is said 'kehte'
  const s = u.find(x => x.v && /ː/.test(x.v)) || u.find(x => x.v); return u.map(x => (x === s && nv() > 1 ? 'ˈ' : '') + (x.c || (x === s && x.v === 'ə' ? 'ʌ' : x.v))).join('');
}
export const ipa = t => t.normalize('NFD').replace(/।/g, '.').replace(/[\u0900-\u097F]+/g, word);
