import {THREE,load} from './fbx.mjs';
for (const n of ['Male_Adult_03','Female_Adult_03']){
 const o=load(`../people/${n}/${n}_facial.fbx`);
 console.log(n,o.scale.toArray(),o.animations.length);
 o.traverse(x=>{ if(x.isMesh) console.log('MESH',x.name,x.type,'v',x.geometry.attributes.position.count,'mats',[].concat(x.material).map(m=>m.name+':'+m.type+':'+(m.map?.name||'')),'groups',x.geometry.groups.length,'bones',x.skeleton?.bones.length,'morphs',Object.keys(x.morphTargetDictionary||{}).length,'pos',x.position.toArray(),'scale',x.scale.toArray());});
 if(n[0]=='M'){ const m=[];o.traverse(x=>{if(x.morphTargetDictionary)m.push(...Object.keys(x.morphTargetDictionary))});console.log(m.join(' '));
  const pr=(b,d)=>{ if(b.isBone||d<3) console.log(' '.repeat(d)+b.name+' '+b.position.toArray().map(v=>v.toFixed(1))+' r '+[b.rotation.x,b.rotation.y,b.rotation.z].map(v=>(v*57.3).toFixed(0))+' '+b.type); b.children.forEach(c=>pr(c,d+1)); }; pr(o,0);}
}
const a=load('../anims/m_sit_table_idle_neutral_01.fbx'); const c=a.animations[0];console.log(a.animations.map(x=>[x.name,x.duration,x.tracks.length]));
console.log(c.tracks.map(t=>t.name+':'+t.times.length).slice(0,12)); a.traverse(x=>{if(/Head$|Pelvis|R_Hand$|L_Foot$/.test(x.name)){const v=new THREE.Vector3();a.updateMatrixWorld(true);x.getWorldPosition(v);console.log(x.name,v.toArray().map(q=>q.toFixed(1)))}});
