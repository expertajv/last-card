import fs from 'fs';
globalThis.window=globalThis; globalThis.self=globalThis;
globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){},get src(){return''}}),createElement:()=>({getContext:()=>null})};
export const THREE=await import('three');
const {FBXLoader}=await import('three/examples/jsm/loaders/FBXLoader.js');
export function load(f){const b=fs.readFileSync(f);return new FBXLoader().parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'./');}
