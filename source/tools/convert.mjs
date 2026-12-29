// NOTE: assets/*.json are these .bin files in base64 (source/bin)
// source FBX -> small binary files the game reads. node convert.mjs people|anims
import fs from 'fs'; import {THREE,load} from './fbx.mjs';
console.warn=()=>{}; const OUT='../../assets/'; fs.mkdirSync(OUT,{recursive:true});
const CAST={arthur:'Male_Adult_03',maya:'Female_Adult_03',theo:'Male_Adult_04',elena:'Female_Adult_07',dev:'Male_Adult_07',clara:'Female_Adult_17',zara:'Female_Party_02',nina:'Female_Adult_08',sofia:'Female_Adult_15',marcus:'Male_Adult_12',valentina:'Female_Adult_11'};
const DRESS={elena:'Female_Adult_17'}; // head from one person, body and clothes from another; the women all share one skeleton
const MORPH={blinkL:'AK_09_',blinkR:'AK_10_',browDownL:'AK_01_',browDownR:'AK_02_',browIn:'AK_03_',browUpL:'AK_04_',browUpR:'AK_05_',squintL:'AK_19_',squintR:'AK_20_',cheekL:'AK_07_',cheekR:'AK_08_',wideL:'AK_21_',wideR:'AK_22_',jaw:'AK_25_',smileL:'MouthSmileLeft',smileR:'MouthSmileRight',frownL:'MouthFrownLeft',frownR:'MouthFrownRight',press:'MouthPressLeft',pucker:'MouthPucker',lookDL:'AK_11_',lookDR:'AK_12_',aa:'AA_VI_10_aa',oh:'AA_VI_13_O',ee:'AA_VI_11_E',ff:'AA_VI_02_FF',ss:'AA_VI_07_SS'};
class W{constructor(){this.b=[];this.n=0;this.d={}} add(k,arr){while(this.n%4){this.b.push(Buffer.from([0]));this.n++} const u=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength);this.d[k]=[arr.constructor.name,this.n,arr.length];this.b.push(u);this.n+=u.length} save(f,meta){const j=Buffer.from(JSON.stringify({...meta,data:this.d}));const p=(4-(j.length+4)%4)%4;const h=Buffer.alloc(4);h.writeUInt32LE(j.length+p);fs.writeFileSync(f,Buffer.concat([h,j,Buffer.alloc(p,32),...this.b]))}}
const r5=a=>a.map(v=>+v.toFixed(5));
function person(key,src){
  const o=load(`../people/${src}/${src}_facial.fbx`);o.updateMatrixWorld(true);let m;o.traverse(x=>{if(x.isSkinnedMesh)m=x});
  const g=m.geometry,P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight;
  // bones in tree order
  const root=o.children.find(c=>c.name==='Bip01'),bones=[];root.traverse(b=>{if(b.isBone)bones.push(b)});const idx=new Map(bones.map((b,i)=>[b,i]));
  const remap=m.skeleton.bones.map(b=>idx.get(b));
  // the rest pose must equal the bind pose, or baking is wrong
  const v=new THREE.Vector3(),w=new THREE.Vector3();let err=0;m.skeleton.update();for(let i=0;i<P.count;i+=97){v.fromBufferAttribute(P,i);const a=v.clone().applyMatrix4(m.matrixWorld);w.copy(v);m.applyBoneTransform(i,w);w.applyMatrix4(m.matrixWorld);err=Math.max(err,a.distanceTo(w))}
  const nm=new THREE.Matrix3().getNormalMatrix(m.matrixWorld),lin=new THREE.Matrix3().setFromMatrix4(m.matrixWorld);
  const dict=m.morphTargetDictionary,names=Object.keys(dict),want=Object.entries(MORPH).map(([k,s])=>{const n=names.find(x=>x.includes(s));if(!n)console.log('missing morph',k);return[k,n&&g.morphAttributes.position[dict[n]]]}).filter(x=>x[1]);
  const rel=g.morphTargetsRelative;let own=[];
  const map=new Map(),pos=[],nor=[],uv=[],si=[],sw=[],srcI=[],index=[[],[],[]];
  const parts=[[g,m,remap,nm,null]];if(DRESS[key]){parts[0][4]=x=>x>0;const o2=load(`../people/${DRESS[key]}/${DRESS[key]}_facial.fbx`);o2.updateMatrixWorld(true);let m2;o2.traverse(x=>{if(x.isSkinnedMesh)m2=x});const by=new Map(bones.map((b,i)=>[b.name,i]));parts.unshift([m2.geometry,m2,m2.skeleton.bones.map(b=>by.get(b.name)),new THREE.Matrix3().getNormalMatrix(m2.matrixWorld),x=>x===0])}
  for(const [g,m,remap,nm,take] of parts){const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight;for(const gr of g.groups)if(!take||take(gr.materialIndex))for(let i=gr.start;i<gr.start+gr.count;i++){
    const k=[gr.materialIndex,P.getX(i).toFixed(3),P.getY(i).toFixed(3),P.getZ(i).toFixed(3),U.getX(i).toFixed(5),U.getY(i).toFixed(5),N.getX(i).toFixed(2),N.getY(i).toFixed(2),N.getZ(i).toFixed(2)].join();
    let j=map.get(k);if(j===undefined){j=srcI.length;map.set(k,j);srcI.push(i);own.push(m===parts.at(-1)[1]);v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);pos.push(v.x*.01,v.y*.01,v.z*.01);v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();nor.push(v.x*127,v.y*127,v.z*127,0);uv.push(U.getX(i),U.getY(i));
      let s=[0,1,2,3].map(c=>[remap[SI.getComponent(i,c)]??0,SW.getComponent(i,c)]);const t=s.reduce((a,x)=>a+x[1],0)||1;const q=s.map(x=>Math.round(x[1]/t*255));q[0]+=255-q.reduce((a,b)=>a+b);si.push(...s.map(x=>x[0]));sw.push(...q)}
    index[gr.materialIndex].push(j);
  }}
  if(DRESS[key])join();
  function join(){ // the two necks were cut differently: slide the head's lower edge onto the body's, fading out up the neck
    const at=j=>new THREE.Vector3(pos[j*3],pos[j*3+1],pos[j*3+2]),rim=k=>{const E=new Map(),K=j=>at(j).toArray().map(q=>q.toFixed(4)).join(),I=index[k];for(let i=0;i<I.length;i+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){const e=[K(I[i+a]),K(I[i+b])].sort().join('|'),x=E.get(e)||[0,I[i+a],I[i+b]];x[0]++;E.set(e,x)}const nb=new Map(),any=new Map();E.forEach(x=>{if(x[0]!==1)return;const [p,q]=[at(x[1]),at(x[2])],ok=p=>p.y>1.36&&p.y<1.56&&Math.hypot(p.x,p.z+.05)<.14;if(!ok(p)||!ok(q))return;const A=K(x[1]),C=K(x[2]);any.set(A,x[1]);any.set(C,x[2]);nb.set(A,[...(nb.get(A)||[]),C]);nb.set(C,[...(nb.get(C)||[]),A])});
      let best=[];const seen=new Set();for(const st of nb.keys()){if(seen.has(st))continue;const L=[];let c=st,pv=null;while(c&&!seen.has(c)){seen.add(c);L.push(c);const n=nb.get(c).find(q=>q!==pv&&!seen.has(q));pv=c;c=n}if(L.length>best.length)best=L}return best.map(k=>any.get(k))}; // walk along the edge, point by point
    const H=rim(1),B=rim(0),n=B.length;console.log('neck edge points',H.length,n);let best=[1e9];for(const dir of [1,-1])for(let o=0;o<n;o++){const P=H.map((h,i)=>B[((Math.round(i*n/H.length)*dir+o)%n+n)%n]),e=H.reduce((t,h,i)=>t+at(h).distanceTo(at(P[i])),0);if(e<best[0])best=[e,P]}
    const pair=H.map((h,i)=>({h:at(h),b:best[1][i],d:at(best[1][i]).sub(at(h))}));console.log('mean slide cm',(best[0]/H.length*100).toFixed(2));
    const S0=si.slice(),W0=sw.slice();
    for(const j of new Set(index[1])){const p=at(j);if(p.y>1.56)continue;let w=0,dn=1e9;const J=new Map();const d=new THREE.Vector3(),nn=new THREE.Vector3();for(const q of pair){const l=p.distanceTo(q.h),k=1/(l*l*l+1e-9);dn=Math.min(dn,l);w+=k;d.addScaledVector(q.d,k);nn.addScaledVector(new THREE.Vector3(nor[q.b*4],nor[q.b*4+1],nor[q.b*4+2]),k);for(let c=0;c<4;c++)J.set(S0[q.b*4+c],(J.get(S0[q.b*4+c])||0)+k*W0[q.b*4+c])}
      { const f=1-THREE.MathUtils.smoothstep(dn,0,.06);if(f>0){const M=new Map();J.forEach((v,b)=>M.set(b,v/w*f));for(let c=0;c<4;c++)M.set(S0[j*4+c],(M.get(S0[j*4+c])||0)+W0[j*4+c]*(1-f));const T=[...M].sort((a,b)=>b[1]-a[1]).slice(0,4);while(T.length<4)T.push([0,0]);const t=T.reduce((a,x)=>a+x[1],0),Q=T.map(x=>Math.round(x[1]/t*255));Q[0]+=255-Q.reduce((a,b)=>a+b);T.forEach((x,c)=>{si[j*4+c]=x[0];sw[j*4+c]=Q[c]})} } // bend with the same joints as the body there
      const f=1-THREE.MathUtils.smoothstep(dn,0,.075);d.multiplyScalar(f/w);pos[j*3]+=d.x;pos[j*3+1]+=d.y;pos[j*3+2]+=d.z;
      const g=1-THREE.MathUtils.smoothstep(dn,0,.03);if(g>0){nn.normalize();const o=new THREE.Vector3(nor[j*4],nor[j*4+1],nor[j*4+2]).normalize().lerp(nn,g).normalize();nor[j*4]=o.x*127;nor[j*4+1]=o.y*127;nor[j*4+2]=o.z*127}}
    fs.writeFileSync('neck-rim.json',JSON.stringify(pair.map((q,i)=>[uv[H[i]*2],uv[H[i]*2+1],uv[q.b*2],uv[q.b*2+1]])));
  }
  const O=new W();O.add('pos',new Float32Array(pos));O.add('nor',new Int8Array(nor));O.add('uv',new Float32Array(uv));O.add('si',new Uint8Array(si));O.add('sw',new Uint8Array(sw));O.add('idx',new Uint16Array(index.flat()));
  const mk=[];for(const [k,a] of want){const ii=[],dd=[];srcI.forEach((s,j)=>{if(!own[j])return;v.fromBufferAttribute(a,s);if(!rel){w.fromBufferAttribute(P,s);v.sub(w)}v.applyMatrix3(lin);if(v.length()>.004){ii.push(j);dd.push(...v.toArray().map(q=>Math.round(q*1000)))}});if(ii.length){mk.push(k);O.add('mi_'+k,new Uint16Array(ii));O.add('md_'+k,new Int16Array(dd))}else console.log(key,'empty morph',k)}
  const fw=a=>new THREE.Vector3().setFromMatrixPosition(a.matrixWorld);
  O.save(OUT+key+'.bin',{groups:index.map(x=>x.length),morphs:mk,bones:bones.map(b=>({n:b.name.replace('Bip01_',''),p:b===root?-1:idx.get(b.parent),t:r5(b.position.toArray().map(x=>x*.01)),q:r5(b.quaternion.toArray())}))});
  console.log(key,'verts',srcI.length,'tris',index.flat().length/3,'bind error cm',err.toFixed(4),'groups',index.map(x=>x.length/3),'KB',fs.statSync(OUT+key+'.bin').size>>10);
}
function anims(){
  const O=new W(),meta={},FPS=12;
  for(const f of fs.readdirSync('../anims').filter(f=>f.endsWith('.fbx')).sort()){
    const o=load('../anims/'+f),c=o.animations[0],name=f.replace('_sit_table','').replace('.fbx',''),n=Math.floor(c.duration*FPS)+1;
    const keep=/^Bip01(_(Pelvis|Spine\d?|Neck|Head|[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger\d+|Thigh|Calf|Foot|Toe0)))?\.quaternion$/;const tr=c.tracks.filter(t=>keep.test(t.name));
    const q=new Int16Array(tr.length*n*4),p=new Float32Array(n*3),tp=c.tracks.find(t=>t.name==='Bip01.position').createInterpolant();
    tr.forEach((t,k)=>{const it=t.InterpolantFactoryMethodLinear?t.createInterpolant():t.createInterpolant();for(let i=0;i<n;i++){const v=it.evaluate(Math.min(i/FPS,c.duration));const s=1/Math.hypot(...v);for(let j=0;j<4;j++)q[(k*n+i)*4+j]=Math.round(v[j]*s*32767)}});
    for(let i=0;i<n;i++){const v=tp.evaluate(Math.min(i/FPS,c.duration));for(let j=0;j<3;j++)p[i*3+j]=v[j]*.01}
    O.add(name+'_q',q);O.add(name+'_p',p);meta[name]={n,fps:FPS,bones:tr.map(t=>t.name.split('.')[0].replace('Bip01_',''))};console.log(name,c.duration.toFixed(1)+'s',tr.length);
  }
  O.save(OUT+'moves.bin',{clips:meta});console.log('moves KB',fs.statSync(OUT+'moves.bin').size>>10);
}
const a=process.argv[2];if(a==='anims')anims();else{person(a,CAST[a]);const f=OUT+a+'.bin';fs.writeFileSync(OUT+a+'.json',JSON.stringify([fs.readFileSync(f).toString('base64')]));fs.mkdirSync('../bin',{recursive:true});fs.renameSync(f,`../bin/${a}.bin`)}
