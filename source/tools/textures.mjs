// original pictures -> the small ones the game loads. node textures.mjs <who>...
import fs from 'fs'; import {execFileSync as run} from 'child_process';
const SRC={arthur:'Male_Adult_03',maya:'Female_Adult_03',theo:'Male_Adult_04',elena:'Female_Adult_07',dev:'Male_Adult_07',clara:'Female_Adult_17',zara:'Female_Party_02',nina:'Female_Adult_08',sofia:'Female_Adult_15',marcus:'Male_Adult_12',valentina:'Female_Adult_11'},DRESS={elena:'Female_Adult_17'},A='../../assets/';
const green=(r,g,b)=>g>r*1.12&&g>b*1.02, skin=(r,g,b)=>r>g*1.12&&g>b*1.02&&r>70;
const DYE={ // colour of the cloth at normal brightness
  elena:(r,g,b)=>green(r,g,b)?dye(g/150,[142,16,34]):null, clara:(r,g,b)=>green(r,g,b)?dye(g/150,[104,158,206]):null };
DYE.valentina=(r,g,b)=>{const l=(r+g+b)/3;return l<98&&r>=g*.98&&g>=b*.95&&r-b<64?dye(l/56,[10,92,66]):null}; // the brown knit; belt, boots and skin stay
const dye=(l,c)=>{l=Math.max(0,l);return c.map(v=>Math.min(255,v*l+Math.max(0,l-1.05)*70))};
const G0=1/2500; // how quickly the local match fades into the overall one
const file=(who,kind)=>{const d='../people/'+(kind.startsWith('body')&&DRESS[who]||SRC[who])+'/',f=fs.readdirSync(d).find(x=>x.endsWith(`_${kind}.tga`));return f&&d+f};
const raw=(f,w)=>run('ffmpeg',['-v','error','-i',f,'-vf',`scale=${w}:${w}:flags=lanczos`,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:1e9});
for(const who of process.argv.slice(2)){
  const F=(kind,vf,q,out)=>run('ffmpeg',['-v','error','-y','-i',file(who,kind),'-vf',vf,...q.split(' '),A+who+'-'+out]);
  F('head_color','scale=1024:1024:flags=lanczos','-q:v 3','head.jpg');F('head_normal','scale=1024:1024:flags=lanczos','-q:v 4 -pix_fmt yuvj444p','head-n.jpg');F('head_specular','scale=512:512,format=gray','-q:v 4','head-s.jpg');
  F('body_normal','scale=1024:1024:flags=lanczos','-q:v 4 -pix_fmt yuvj444p','body-n.jpg');F('body_specular','scale=512:512,format=gray','-q:v 4','body-s.jpg');
  const W=1536,p=raw(file(who,'body_color'),W);let k=[1,1,1];const pts=[];
  if(DRESS[who]){ // match the new body's skin to the neck above it
    const H=1024,h=raw(file(who,'head_color'),H),near=(d,w,u,v)=>{ // the average skin colour close to a point on the edge
      const X=u*w|0,Y=(1-v)*w|0,o=[0,0,0];let n=0;for(let r=3;r<=w/20&&n<12;r+=4){o.fill(0);n=0;for(let y=Y-r;y<=Y+r;y+=2)for(let x=X-r;x<=X+r;x+=2){if(x<0||y<0||x>=w||y>=w)continue;const i=(y*w+x)*3;if(d[i]>140&&skin(d[i],d[i+1],d[i+2])){n++;for(let j=0;j<3;j++)o[j]+=d[i+j]}}}return n?o.map(x=>x/n):null};
    for(const [u,v,s,t] of JSON.parse(fs.readFileSync('neck-rim.json'))){const a=near(h,H,u,v),b=near(p,W,s,t);if(a&&b)pts.push([s*W,(1-t)*W,a.map((x,j)=>x/b[j])])}
    k=[0,1,2].map(j=>{const L=pts.map(q=>q[2][j]).sort((a,b)=>a-b);return L[L.length*.8|0]});console.log(who,'neck/body skin',k.map(x=>x.toFixed(2)).join(' '),pts.length,'points',pts.map(q=>q[2][0].toFixed(2)).join(' '))}
  for(let i=0;i<p.length;i+=3){const c=[p[i],p[i+1],p[i+2]],d=DYE[who]?.(...c);if(d){for(let j=0;j<3;j++)p[i+j]=d[j]}else if(DRESS[who]&&skin(...c))for(let j=0;j<3;j++){const x=i/3%W,y=i/3/W|0;let g=k[j]*G0,w=G0;if(Math.abs(x-W/2)<W*.12&&Math.abs(y-W*.47)<W*.12)for(const q of pts){const l=1/((x-q[0])**2+(y-q[1])**2+60);g+=q[2][j]*l;w+=l}p[i+j]=Math.min(255,c[j]*g/w)}}
  run('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',`${W}x${W}`,'-i','-','-q:v','4',A+who+'-body.jpg'],{input:p});
  const o=file(who,'opacity_color'),t=`.${who}-hair.png`;run('ffmpeg',['-v','error','-y',...(o?['-i',o,'-vf','scale=768:-1:flags=lanczos']:['-f','lavfi','-i','color=black@0:s=8x8,format=rgba','-frames:v','1']),t]);
  run('cwebp',['-quiet','-exact','-q','84','-alpha_q','92','-m','6',t,'-o',A+who+'-hair.webp']);fs.unlinkSync(t);
  console.log(who,Math.round(fs.readdirSync(A).filter(f=>f.startsWith(who)).reduce((s,f)=>s+fs.statSync(A+f).size,0)/1024),'KB');
}
