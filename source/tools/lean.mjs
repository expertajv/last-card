// how far each seated clip tips the trunk and head, in degrees and cm, on each person's own skeleton
import * as T from 'three'; import fs from 'fs';
const TY={Float32Array,Int8Array,Uint8Array,Uint16Array,Int16Array};
const un=f=>{const u=Buffer.from(JSON.parse(fs.readFileSync(f))[0],'base64'),b=u.buffer.slice(u.byteOffset,u.byteOffset+u.length),n=new DataView(b).getUint32(0,true),m=JSON.parse(Buffer.from(b,4,n).toString());m.get=k=>{const[t,o,l]=m.data[k];return new TY[t](b,4+n+o,l)};return m};
const A='../../assets/',mv=un(A+'moves.json');
for(const [who,sex] of [['arthur','m'],['elena','f']]){const m=un(A+who+'.json'),G=new T.Group(),B={},bs=m.bones.map(b=>{const o=new T.Bone();o.name=b.n;o.position.fromArray(b.t);o.quaternion.fromArray(b.q);return B[b.n]=o});m.bones.forEach((b,i)=>(b.p<0?G:bs[b.p]).add(bs[i]));
 for(const [n,c] of Object.entries(mv.clips)){if(n[0]!==sex)continue;const q=mv.get(n+'_q'),p=mv.get(n+'_p');const R=[];
  for(let i=0;i<c.n;i+=3){c.bones.forEach((b,k)=>{const o=(k*c.n+i)*4;B[b]&&B[b].quaternion.set(q[o]/32767,q[o+1]/32767,q[o+2]/32767,q[o+3]/32767).normalize()});B.Bip01.position.set(p[i*3],p[i*3+1],p[i*3+2]);G.updateMatrixWorld(true);
   const w=x=>B[x].getWorldPosition(new T.Vector3()),h=w('Head'),s=w('Spine'),nk=w('Neck');R.push({side:Math.atan2(nk.x-s.x,nk.y-s.y)*57.3,fwd:Math.atan2(nk.z-s.z,nk.y-s.y)*57.3,hx:h.x*100,hz:h.z*100,t:i/c.fps})}
  const mm=k=>{const a=R.map(r=>r[k]).sort((x,y)=>x-y);return a[0].toFixed(0)+'/'+a[a.length>>1].toFixed(0)+'/'+a[a.length-1].toFixed(0)},big=R.filter(r=>Math.abs(r.side)>12);if(/neutral|relaxed|waiting/.test(n)){for(const F of [24,32]){let b=[0,0],st=null;R.concat({side:99}).forEach(r=>{const ok=Math.abs(r.side)<=5.5&&r.fwd<=F;if(ok&&st===null)st=r.t;if(!ok&&st!==null){const e=R[R.findIndex(x=>x.t===r.t)-1]?.t??R.at(-1).t;if(e-st>b[1]-b[0])b=[st,e];st=null}});console.log('   steady, fwd<='+F,b.map(x=>x.toFixed(1)).join(' to '))}}
  console.log(who.padEnd(7),n.padEnd(22),(c.n/c.fps).toFixed(1)+'s','side° '+mm('side'),' fwd° '+mm('fwd'),' headX '+mm('hx'),' headZ '+mm('hz'),big.length?`over12° ${big[0].t.toFixed(1)}-${big.at(-1).t.toFixed(1)}s`:'')}}
