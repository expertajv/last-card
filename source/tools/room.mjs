import fs from 'fs';import{THREE}from'./fbx.mjs';
const {RGBELoader}=await import('three/examples/jsm/loaders/RGBELoader.js');
// chair: glTF -> one flat binary
const g=JSON.parse(fs.readFileSync('../room/chair/chair.gltf')),b=fs.readFileSync('../room/chair/'+g.buffers[0].uri);
console.log('meshes',g.meshes.length,g.meshes[0].primitives.length,'nodes',JSON.stringify(g.nodes),JSON.stringify(g.materials.map(m=>m.name)));
const T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array},N={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const acc=i=>{const a=g.accessors[i],v=g.bufferViews[a.bufferView];const o=(v.byteOffset||0)+(a.byteOffset||0);return new T[a.componentType](b.buffer.slice(b.byteOffset+o,b.byteOffset+o+a.count*N[a.type]*T[a.componentType].BYTES_PER_ELEMENT))};
const p=g.meshes[0].primitives[0],pos=acc(p.attributes.POSITION),nor=acc(p.attributes.NORMAL),uv=acc(p.attributes.TEXCOORD_0),idx=acc(p.indices);
const mn=[9,9,9],mx=[-9,-9,-9];pos.forEach((v,i)=>{mn[i%3]=Math.min(mn[i%3],v);mx[i%3]=Math.max(mx[i%3],v)});console.log('chair size',mn,mx,'v',pos.length/3,'max idx',idx.reduce((a,b)=>Math.max(a,b),0),idx.constructor.name);
const vc=pos.length/3,ix=new Uint16Array(idx);const h=Buffer.from(new Uint32Array([vc,ix.length]).buffer);fs.writeFileSync('../../assets/chair.bin',Buffer.concat([h,...[pos,nor,uv,ix].map(a=>Buffer.from(a.buffer))]));
// hdr -> 512x256 light map, stored as shared-exponent bytes
const f=fs.readFileSync('../room/combination_room_2k.hdr'),r=new RGBELoader();r.setDataType(THREE.FloatType);const d=r.parse(f.buffer.slice(f.byteOffset,f.byteOffset+f.length));console.log(d.width,d.height,d.data.length);
const Wd=512,H=256,k=d.width/Wd,out=Buffer.alloc(Wd*H*4);let mxv=0,best=[0,0],avg=0;
for(let y=0;y<H;y++)for(let x=0;x<Wd;x++){const s=[0,0,0];for(let j=0;j<k;j++)for(let i=0;i<k;i++){const o=((y*k+j)*d.width+x*k+i)*4;for(let c=0;c<3;c++)s[c]+=d.data[o+c]/k/k}const m=Math.max(...s);avg+=m/Wd/H;if(m>mxv){mxv=m;best=[x/Wd,y/H]}const e=m>1e-9?Math.ceil(Math.log2(m)+1e-9):-128;s.forEach((v,c)=>{out[(y*Wd+x)*4+c]=Math.min(255,Math.floor(v/2**e*256))});out[(y*Wd+x)*4+3]=e+128}
fs.writeFileSync('../../assets/room-light.bin',out);console.log('brightest',mxv,best,'avg',avg);
