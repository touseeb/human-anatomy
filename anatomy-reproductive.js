import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { tissue, grain } from './realism.js';
import { bake, loadBP3D, loadShaded } from './load-bp3d.js';

const TALL = innerWidth / innerHeight < 0.7; // phone: the inset's right column goes under the left one
export const REPRODUCTIVE_VIEWS = [
  new THREE.Vector3(-2.2, -34.5, 0), // whole body
  new THREE.Vector3(-2.2, -50, 0),   // male pelvis
  new THREE.Vector3(-2.2, -44, 1),   // female pelvis
  TALL ? new THREE.Vector3(60, -68, 0) : new THREE.Vector3(66, -48, 0),     // magnified teaching inset
];
const C = {
  'rep-testis':0xb98779,'rep-epididymis':0xc58b79,'rep-vas-deferens':0xd7b56f,
  'rep-seminal-vesicle':0xd8a36d,'rep-prostate':0xd88a78,'rep-penis':0xc98378,
  'rep-uterus':0xd47788,'rep-cervix':0xc66f7c,'rep-ovary':0xdf8799,
  'rep-uterine-tube':0xe7a577,'rep-vagina':0xb97181,'rep-uterine-ligament':0xd7a1a1,
};
const MALE = new Set(['rep-scrotum','rep-testis','rep-epididymis','rep-vas-deferens','rep-seminal-vesicle','rep-prostate','rep-bulbourethral-gland','rep-urethra','rep-penis','rep-seminiferous-tubule','rep-sertoli-cell','rep-leydig-cell','rep-sperm']);
const FEMALE = new Set(['rep-ovary','rep-uterine-tube','rep-fimbriae','rep-uterus','rep-endometrium','rep-myometrium','rep-perimetrium','rep-cervix','rep-vagina','rep-mammary-gland','rep-oocyte','rep-ovarian-follicle','rep-corpus-luteum']);
// Cut-open organs of the Inside view (assets/reproductive-inside.glb, tools/atlas/reproductive-inside.mjs):
// real size around their own origin in the file; here each gets a place beside the detail origin and a magnification.
const INSIDE = {
  uterus: { at:[-8,-65,0], mag:1.7, cap:'Uterus and tubes · 3D model ×1.7 · layers coloured by depth', capY:-56 },
  prostate: { at:[17,-33,0], mag:3.5, cap:'Prostate · 3D model ×3.5', capY:-25.5 },
  breast: { at:[17,-50,0], mag:.75, cap:'Breast · 3D model ×0.75 · ducts left whole', capY:-41.5 },
  placenta: { at:[17,-67,0], mag:.65, cap:'Placenta, fetal side · 3D model ×0.65', capY:-59 },
};
if (TALL) for (const k of ['prostate', 'breast', 'placenta']) { INSIDE[k].at[0] = -5; INSIDE[k].at[1] -= 46; INSIDE[k].capY -= 46; }
const INSIDE_COLORS = {
  'rep-endometrium':0xf0aaa9,'rep-myometrium':0xd77d89,'rep-perimetrium':0x8f3f68,'rep-fimbriae':0xf0be82,
  'rep-peripheral-zone':0xd88a78,'rep-central-zone':0x9782bd,'rep-transition-zone':0x6fa89c,'rep-ejaculatory-duct':0xe8b93c,'rep-urethra':0xf0d5a1,
  'rep-mammary-gland':0xf2d58a,'rep-mammary-lobe':0xd9808c,'rep-lactiferous-duct':0xf6efdc,'rep-lactiferous-ampulla':0x9fd0e0,
  'rep-placenta':0x8c3b58,'rep-umbilical-cord':0xe6d2c4,
};
const INSIDE_DETAIL = { areola:0xa86458, nipple:0x9c554e, placenta_vessels:0x5c2f7a, umbilical_vein:0xc0392b, umbilical_artery_1:0x3b5e96, umbilical_artery_2:0x3b5e96, basal_plate:0x7a2f3a, chorionic_plate:0x9d5570 };
export function createReproductive() {
  const group=new THREE.Group(), male=new THREE.Group(), female=new THREE.Group(), detail=new THREE.Group(); detail.position.x=66; group.add(male,female,detail);
  const parts={}, anchors={}, notes=[], maleOnly=[], targetsAt=[[],[],[],[]];
  const add=(id,geo,parent,level,color=C[id]??0xdba77d)=>{
    const mat=grain(tissue(color,{roughness:.38,bump:.12}),{bump:.2,scale:2.1,mottle:.07,sss:.16});
    mat.side=THREE.DoubleSide;
    const m=new THREE.Mesh(geo,mat);m.userData.id=id;m.userData.baseEmissive=0;
    (parts[id]??=[]).push(m);targetsAt[level].push(m);parent.add(m);return m;
  };
  const placeAnchor=(id,pos,level,left=false)=>{const world=pos.clone();if(level===3)world.add(detail.position);(anchors[id]??=[]).push({pos:world,left,levels:[level]});};
  function build(ctRoot,bodyRoot){
    return Promise.all([loadShaded(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),'./assets/reproductive-bp3d.glb'),loadBP3D('./assets/reproductive-inside.glb')]).then(([gltf,inside])=>{
      gltf.scene.updateMatrixWorld(true);
      const real=[];
      bodyRoot.traverse(o=>{if(o.isMesh&&/^(hip_bone|sacrum|coccyx)/i.test(o.name))maleOnly.push(o);});
      maleOnly.push(ctRoot.getObjectByName('urinary_bladder'));
      gltf.scene.traverse(o=>{if(!o.isMesh)return;const [id,source='']=o.name.split('|');
        // Female pelvis and bladder: context only. The bones share the male hip bone's material, so they fade with the skeleton.
        if(id==='ctx-pelvis')female.add(new THREE.Mesh(bake(o),maleOnly[0].material));
        if(id==='ctx-bladder')female.add(new THREE.Mesh(bake(o),tissue(0xe7a894,{roughness:.55,transparent:true,opacity:.3,depthWrite:false})));
        if(!id.startsWith('rep-'))return;
        const lev=MALE.has(id)?1:2, parent=lev===1?male:female, geo=bake(o), mesh=add(id,geo,parent,lev);
        if(source.startsWith('gland')){Object.assign(mesh.material,{transparent:true,opacity:.35,depthWrite:false});mesh.material.color.setHex(0xdbaa94);} // the ducts show through
        const b=geo.boundingBox,c=b.getCenter(new THREE.Vector3()),size=b.getSize(new THREE.Vector3());
        if(!(anchors[id]?.length))placeAnchor(id,c.clone().add(new THREE.Vector3(0,size.y*.25,size.z*.35)),lev,c.x< -2.2);
        real.push({id,geo});
      });
      // Clone each organ around one shared system centre so paired parts keep their anatomical spacing.
      for(const [id,scale,target] of [['rep-testis',1.6,new THREE.Vector3(-12,-34,0)]]){
        const group=real.filter(r=>r.id===id);if(!group.length)continue;
        const box=new THREE.Box3();for(const r of group)box.union(r.geo.boundingBox);const center=box.getCenter(new THREE.Vector3());
        for(const r of group){const dg=r.geo.clone();dg.translate(-center.x,-center.y,-center.z).scale(scale,scale,scale).translate(target.x,target.y,target.z);add(id,dg,detail,3);}
      }
      // Use one enlarged ovary as the representative inset organ; the body view keeps the paired ovaries.
      const ovary=real.find(r=>r.id==='rep-ovary');
      if(ovary){const center=ovary.geo.boundingBox.getCenter(new THREE.Vector3()),dg=ovary.geo.clone();dg.translate(-center.x,-center.y,-center.z).scale(2.2,2.2,2.2).translate(-12,-47,0);add('rep-ovary',dg,detail,3);}
      // Scrotal envelope and accessory duct cross-section are not represented by the public source mesh set.
      const scrotum=new THREE.Mesh(new THREE.SphereGeometry(1,48,36),grain(tissue(0xb58383,{roughness:.46,bump:.2,transparent:true,opacity:.38}),{bump:.22,scale:2,mottle:.08,sss:.12}));
      scrotum.scale.set(3.7,3.1,2.1);scrotum.position.set(-2.2,-57,3.2);scrotum.userData.id='rep-scrotum';scrotum.userData.baseEmissive=0;male.add(scrotum);(parts['rep-scrotum']??=[]).push(scrotum);targetsAt[1].push(scrotum);placeAnchor('rep-scrotum',new THREE.Vector3(-7,-59,5),1);
      const bulb=new THREE.SphereGeometry(.55,24,18);for(const p of [[-3.3,-53.5,1],[-1.1,-53.5,1]])add('rep-bulbourethral-gland',bulb,male,1,0xd8a37c).position.set(...p);
      add('rep-urethra',bake(ctRoot.getObjectByName('urethra')),male,1,0xf0d5a1); // the same mesh the Kidneys organ uses
      notes.push({text:'Urinary bladder',pos:new THREE.Vector3(.2,-46.5,4),levels:[2]});
      // Fine detail: magnified seminiferous tubule with supporting cells and sperm paths.
      const pts=[];for(let i=0;i<=160;i++){const t=i/160*Math.PI*7,r=3.2+.28*Math.sin(t*1.6);pts.push(new THREE.Vector3(-2+r*Math.cos(t),-32+r*.55*Math.sin(t),.4+.25*Math.sin(t*.4)));}
      add('rep-seminiferous-tubule',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),300,.44,12,false),detail,3,0xd8a36b);
      const sphere=(id,p,s,col)=>{const m=add(id,new THREE.SphereGeometry(1,28,20),detail,3,col);m.position.set(...p);m.scale.set(...s);return m;};
      sphere('rep-sertoli-cell',[1,-32.6,1],[.6,1.4,.55],0xe3dda2);sphere('rep-leydig-cell',[0,-35.7,0],[.8,.7,.55],0xe8a96e);
      for(let i=0;i<4;i++){const x=-3+i*1.05;add('rep-sperm',new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x,-38.5,.6),new THREE.Vector3(x+.45,-39,.8),new THREE.Vector3(x+.9,-38.2,1)]),18,.08,7,false),detail,3,0x79c3d0);sphere('rep-sperm',[x,-38.5,.6],[.2,.28,.18],0x79c3d0);}
      // Ovary detail inset: a follicle with an oocyte and a separate corpus luteum.
      sphere('rep-ovarian-follicle',[-1,-45.5,0],[2.2,2.1,1.5],0xd9859b);sphere('rep-oocyte',[.2,-45.9,1.25],[.58,.58,.54],0xf1d9bb);sphere('rep-corpus-luteum',[-1,-51.2,0],[1.7,1.6,1.3],0xe5ad55);
      // Left column: testis and ovary rows (organ, then its drawn details) and the uterus. Right column: prostate, breast, placenta.
      for(const [id,x,y,z] of [
        ['rep-seminiferous-tubule',-.7,-30.3,1],['rep-sertoli-cell',1.5,-32.6,1.4],['rep-leydig-cell',.6,-35.7,.5],['rep-sperm',.15,-38.5,.8],
        ['rep-ovary',-11.6,-44.4,1],['rep-ovarian-follicle',.5,-44,1],['rep-oocyte',.6,-46,1.8],['rep-corpus-luteum',.5,-51.2,1],
      ])placeAnchor(id,new THREE.Vector3(x,y,z),3);
      notes.push(...[
        ['Testis · 3D model ×1.6 · tubule, cells drawn',-10,-27],
        ['Ovary · 3D model ×2.2 · follicle, cells drawn',-10,-41.5],
        ...Object.values(INSIDE).map(o=>[o.cap,o.at[0],o.capY]),
      ].map(([text,x,y])=>({text,pos:new THREE.Vector3(x+detail.position.x,y,0),levels:[3],cls:'cap'})));
      for(const {name,geometry} of inside){
        const [id,organ,part]=name.split('|'),{at,mag}=INSIDE[organ];
        geometry.scale(mag,mag,mag).translate(...at);geometry.computeBoundingBox();
        const cutFace=part.endsWith('-cut'),kind=part.replace('-cut','');
        const mesh=add(id,geometry,detail,3,INSIDE_DETAIL[kind]??INSIDE_COLORS[id]);
        // flat cut faces and the drawn layers stay matte so their colour reads true
        if(cutFace||part==='layer')Object.assign(mesh.material,{roughness:.75,clearcoat:0});
      }
      // Each dot sits on its part: of its triangle centres that show from the front, the one nearest the wanted spot
      detail.updateMatrixWorld(true);
      const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,0,-1),dot=(id,x,y,left)=>{
        const near=[];
        for(const m of parts[id]??[]){if(m.parent!==detail||m.geometry.type!=='BufferGeometry')continue;const p=m.geometry.attributes.position,t=m.geometry.index;
          for(let i=0,n=t?t.count:p.count;i<n;i+=3){const c=new THREE.Vector3();for(let k=0;k<3;k++){const j=t?t.getX(i+k):i+k;c.x+=p.getX(j)/3;c.y+=p.getY(j)/3;c.z+=p.getZ(j)/3;}near.push([Math.hypot(c.x-x,c.y-y),c]);}}
        near.sort((a,b)=>a[0]-b[0]);
        for(let i=0;i<near.length&&i<2000;i+=10){const c=near[i][1];ray.set(new THREE.Vector3(c.x+detail.position.x,c.y,50),down);
          if(ray.intersectObjects(targetsAt[3],false)[0]?.object.userData.id===id)return placeAnchor(id,c,3,left);}
        console.assert(false,'reproductive inside: no visible spot',id);
      };
      dot('rep-testis',-14,-32,true);
      // wanted spots in cm of the real organ, from its own centre
      for(const [organ,id,x,y,left] of [
        ['uterus','rep-uterus',0,3.9,false],['uterus','rep-perimetrium',-1.9,1.7,true],['uterus','rep-myometrium',-1.4,1.2,true],['uterus','rep-endometrium',.8,1,false],
        ['uterus','rep-cervix',-.8,-1.8,true],['uterus','rep-uterine-tube',3.5,2,false],['uterus','rep-fimbriae',-6,3,true],
        ['prostate','rep-central-zone',.5,1.3,false],['prostate','rep-transition-zone',-.6,.4,true],['prostate','rep-peripheral-zone',1.2,-.8,false],
        ['prostate','rep-urethra',0,-.7,false],['prostate','rep-ejaculatory-duct',0,.3,false],
        ['breast','rep-mammary-gland',-2,3,true],['breast','rep-mammary-lobe',-1,-6,true],['breast','rep-lactiferous-duct',2,-3,false],['breast','rep-lactiferous-ampulla',5,-4.5,false],
        ['placenta','rep-placenta',-6,3,true],['placenta','rep-umbilical-cord',1,-7,false],
      ]){const {at,mag}=INSIDE[organ];dot(id,at[0]+x*mag,at[1]+y*mag,left);}
      placeAnchor('rep-male-system',new THREE.Vector3(-12,-52,5),0,true);placeAnchor('rep-female-system',new THREE.Vector3(1,-45,5),0);
      placeAnchor('rep-urethra',new THREE.Vector3(-2,-55,5),1);placeAnchor('rep-bulbourethral-gland',new THREE.Vector3(-5,-54,2),1);
      setDisplayState({organ:'',level:0});
    });
  }
  function setDisplayState({organ,level}){const on=organ==='reproductive';male.visible=on&&level===1;female.visible=on&&level===2;for(const m of maleOnly)m.layers.set(female.visible?1:0);detail.visible=on&&level===3;}
  return {group,parts,targetsAt,anchors,notes,build,setDisplayState};
}
