// Extract selected real meshes from the HuBMAP female references and Z-Anatomy/BodyParts3D male organs.
// Converts both source coordinate systems (metres) into this viewer's centimetre body placement.
// Run from the project root. Sources: REPRODUCTIVE_SOURCE_DIR, default tools/atlas/src (git-ignored). The female organ files there were rebuilt
// from the shipped, already simplified meshes, because the original downloads were lost. How the other inputs were made:
//   npx @gltf-transform/cli@4 copy assets/body.glb body_raw.glb        (chest muscle the breasts rest on; undoes Draco)
//   npx @gltf-transform/cli@4 weld, then simplify --ratio 0.3 --error 0.002, on reproductive/3d-vh-f-pelvis.glb and 3d-vh-f-urinary-bladder.glb
// After: npx @gltf-transform/cli@4 meshopt assets/reproductive-bp3d.glb assets/reproductive-bp3d.glb
import fs from 'node:fs';
import * as THREE from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/build/three.module.js';
import { GLTFLoader } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '/home/touseeb/Desktop/motion-reel-kit/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { smooth } from '../atlas/lib.mjs';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const SRC=process.env.REPRODUCTIVE_SOURCE_DIR||'tools/atlas/src';
const tx = new THREE.Matrix4().set(100,0,0,-2.2, 0,100,0,-131.05, 0,0,100,-1.5, 0,0,0,1);
const out=[];
const FEMALE_OFFSET=[.9,84.55,6.8]; // lines the HuBMAP female pelvis up with the body's; one offset for every female pelvic part, never per organ
async function collect(file,pick,offset=[0,0,0]) {
  const buf=fs.readFileSync(file); const gltf=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'');
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o=>{ if(!o.isMesh) return; const hit=pick(o.name); if(!hit) return;
    const src=o.geometry, a=src.getAttribute('position'), pos=new Float32Array(a.count*3), v=new THREE.Vector3();
    for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).applyMatrix4(tx).add(new THREE.Vector3(...offset));pos.set([v.x,v.y,v.z],i*3)}
    let idx=src.index?Uint32Array.from(src.index.array):Uint32Array.from({length:a.count},(_,i)=>i);
    if(idx.length%3) throw new Error('non-triangle mesh '+o.name);
    out.push({name:hit+'|'+o.name,pos,idx});
  });
}
// Breasts: the source chest is deeper than this body's, so each one is set in z to rest on this body's chest muscle (ribs 2 to 6).
// The ducts are real; the gland around them is a dome whose back follows the muscle.
async function addBreasts(){
  const from=out.length;
  await collect(`${SRC}/body_raw.glb`,n=>/pectoralis_major|serratus_anterior|External_abdominal|_rib|sternum/i.test(n)?'chest':null);
  const chest=out.splice(from);
  await collect(`${SRC}/reproductive/breasts.glb`,n=>/^VH_F_(areolar|main_lactiferous)/i.test(n)?'rep-mammary-gland':null,[.9,86.6,9.8]);
  const front=(x,y)=>{let z=-Infinity;for(const {pos:p,idx:t} of chest)for(let i=0;i<t.length;i+=3){const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
    const bx=p[b]-p[a],by=p[b+1]-p[a+1],cx=p[c]-p[a],cy=p[c+1]-p[a+1],D=bx*cy-cx*by;if(Math.abs(D)<1e-9)continue;
    const dx=x-p[a],dy=y-p[a+1],u=(dx*cy-cx*dy)/D,v=(bx*dy-dx*by)/D;if(u>=0&&v>=0&&u+v<=1)z=Math.max(z,p[a+2]+u*(p[b+2]-p[a+2])+v*(p[c+2]-p[a+2]))}return z};
  for(const side of ['L','R']){
    const parts=out.slice(from).filter(o=>o.name.endsWith('_'+side)), box=new THREE.Box3();let gap=Infinity;
    for(const {pos:p} of parts)for(let i=0;i<p.length;i+=3){box.expandByPoint(new THREE.Vector3(p[i],p[i+1],p[i+2]));if(i%150===0)gap=Math.min(gap,p[i+2]-front(p[i],p[i+1]))}
    const dz=.3-gap;for(const {pos:p} of parts)for(let i=2;i<p.length;i+=3)p[i]+=dz;box.min.z+=dz;box.max.z+=dz;
    const c=box.getCenter(new THREE.Vector3()),A=box.max.x-c.x+1,B=box.max.y-c.y+1,N=48,R=14,pos=[],idx=[],edge=front(c.x,c.y)-5;
    // rings from the middle out: first the front of the dome, then its back on the muscle
    for(const back of [0,1])for(let r=0;r<=R;r++)for(let k=0;k<N;k++){const t=k/N*2*Math.PI,q=r/R,x=c.x+A*q*Math.cos(t),y=c.y+B*q*Math.sin(t);
      let s=1,z=front(x,y);while(z<edge&&s>0)z=front(c.x+(x-c.x)*(s-=.05),y); // past the side of the chest: carry on from its edge
      pos.push(x,y,back?z:z+Math.max(0,box.max.z-z)*(1-q**3)**.7)}
    const W=(R+1)*N;for(const b of [0,1])for(let r=0;r<R;r++)for(let k=0;k<N;k++){const a=b*W+r*N+k,d=b*W+r*N+(k+1)%N,e=a+N,f=d+N;b?idx.push(a,d,e,d,f,e):idx.push(a,e,d,d,e,f)}
    out.push({name:'rep-mammary-gland|gland_'+side,pos:Float32Array.from(pos),idx:Uint32Array.from(idx)});
    console.log(`breast ${side}: moved ${dz.toFixed(2)} cm in z, x ${box.min.x.toFixed(1)}..${box.max.x.toFixed(1)}, y ${box.min.y.toFixed(1)}..${box.max.y.toFixed(1)}, z ${box.min.z.toFixed(1)}..${box.max.z.toFixed(1)}`);
  }
}
await collect(`${SRC}/VisceralSystem100.glb`,n=>{
 const s=n.toLowerCase().replaceAll('_',' ').replaceAll('.',' ').trim();
 if(/^testis[rl]$/.test(s)) return 'rep-testis';
 if(/^epididymis[rl]$/.test(s)) return 'rep-epididymis';
 if(/^ductus deferens[rl]$/.test(s)) return 'rep-vas-deferens';
 if(/^seminal gland[rl]$/.test(s)) return 'rep-seminal-vesicle';
 if(s==='prostate') return 'rep-prostate';
 if(s==='glans penis'||s==='corpus cavernosum of penis'||s==='corpus spongiosum of penis') return 'rep-penis';
 return null;
});
for (const [file,rx,id] of [
 [`${SRC}/reproductive/3d-vh-f-uterus.glb`,/VH_F_(body_of_uterus|fundus_of_uterus|lower_uterine_segment)$/i,'rep-uterus'],
 [`${SRC}/reproductive/3d-vh-f-uterus.glb`,/VH_F_cervix$/i,'rep-cervix'],
 [`${SRC}/reproductive/3d-vh-f-ovary-l.glb`,/VH_F_left_ovary/i,'rep-ovary'],
 [`${SRC}/reproductive/3d-vh-f-ovary-r.glb`,/VH_F_right_ovary/i,'rep-ovary'],
 [`${SRC}/reproductive/3d-vh-f-fallopian-tube-l.glb`,/VH_F_(ampulla|isthmus|fibria).*_L$/i,'rep-uterine-tube'],
 [`${SRC}/reproductive/3d-vh-f-fallopian-tube-r.glb`,/VH_F_(ampulla|isthmus|fibria).*_R$/i,'rep-uterine-tube'],
 [`${SRC}/reproductive/vagina-ligaments.glb`,/VH_F_vagina$/i,'rep-vagina'],
 [`${SRC}/reproductive/vagina-ligaments.glb`,/VH_F_(right|left)_(round|uterosacral|cardinal).*|VH_F_suspensory_ligament_of_ovary_[RL]$/i,'rep-uterine-ligament'],
]) await collect(file,n=>rx.test(n)?(id==='rep-uterine-tube'&&/fibria/i.test(n)?'rep-fimbriae':id):null,FEMALE_OFFSET);
// Context for the female view, not clickable: the wider female pelvis (outer bone only) and the female bladder.
await collect(`${SRC}/reproductive/3d-vh-f-pelvis.glb`,n=>/sacrum|coccyx|compact/i.test(n)?'ctx-pelvis':null,FEMALE_OFFSET);
await collect(`${SRC}/reproductive/3d-vh-f-urinary-bladder.glb`,n=>/fundus|neck/i.test(n)?'ctx-bladder':null,FEMALE_OFFSET);
await addBreasts();
// testis and prostate are coarse in the source and looked faceted: Loop rounds that keep their size
for(const o of out){const n=/^rep-prostate\|/.test(o.name)?2:/^rep-testis\|/.test(o.name)?1:0;if(!n)continue;let m=o;for(let i=0;i<n;i++)m=smooth(m);o.pos=Float32Array.from(m.pos);o.idx=Uint32Array.from(m.idx)}
// the two source files leave 0.33 cm between cervix and vagina, which in life holds the cervix tip: its top 2 cm stretch up by that and a little more
for(const o of out)if(/^rep-vagina/.test(o.name)){let top=-1e9;for(let i=1;i<o.pos.length;i+=3)top=Math.max(top,o.pos[i]);for(let i=1;i<o.pos.length;i+=3){const t=Math.max(0,1-(top-o.pos[i])/2);o.pos[i]+=.6*t*t*(3-2*t)}}
if(!out.some(o=>o.name.startsWith('rep-testis|'))||!out.some(o=>o.name.startsWith('rep-uterus|'))) throw new Error('source mesh missing');
const bin=[];let offset=0;const views=[],accessors=[],meshes=[],nodes=[];
function addBytes(bytes,target,stride){while(offset%4){bin.push(0);offset++}const start=offset;for(const b of bytes)bin.push(b);offset+=bytes.byteLength;const v={buffer:0,byteOffset:start,byteLength:bytes.byteLength,target};if(stride)v.byteStride=stride;views.push(v);return views.length-1}
for(const o of out){const pv=addBytes(new Uint8Array(o.pos.buffer),34962,12);const pAcc=accessors.length;let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<o.pos.length;i+=3)for(let k=0;k<3;k++){min[k]=Math.min(min[k],o.pos[i+k]);max[k]=Math.max(max[k],o.pos[i+k])}accessors.push({bufferView:pv,componentType:5126,count:o.pos.length/3,type:'VEC3',min,max});const iv=addBytes(new Uint8Array(o.idx.buffer),34963);const iAcc=accessors.length;accessors.push({bufferView:iv,componentType:5125,count:o.idx.length,type:'SCALAR'});const mi=meshes.length;meshes.push({name:o.name,primitives:[{attributes:{POSITION:pAcc},indices:iAcc,mode:4}]});nodes.push({name:o.name,mesh:mi})}
const json={asset:{version:'2.0',generator:'BodyParts3D and HuBMAP reproductive mesh extraction'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,accessors,bufferViews:views,buffers:[{byteLength:offset}]};let js=Buffer.from(JSON.stringify(json));while(js.length%4)js=Buffer.concat([js,Buffer.from(' ')]);const bb=Buffer.from(bin);while(bb.length%4){};const total=12+8+js.length+8+bb.length;const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67);head.writeUInt32LE(2,4);head.writeUInt32LE(total,8);const jh=Buffer.alloc(8);jh.writeUInt32LE(js.length);jh.writeUInt32LE(0x4e4f534a,4);const bh=Buffer.alloc(8);bh.writeUInt32LE(bb.length);bh.writeUInt32LE(0x004e4942,4);fs.writeFileSync('assets/reproductive-bp3d.glb',Buffer.concat([head,jh,js,bh,bb]));console.log(`wrote ${out.length} meshes, ${(total/1e6).toFixed(2)} MB`);
