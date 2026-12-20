import json,re,struct,numpy as np
rows=json.load(open('bp3d/index.json')); fits={k:np.array(v) for k,v in json.load(open('fits.json')).items()}
# (regex on lowercase name, group id, kind A/V) ; first match wins
R=[
 (r'pulmonary|lobar|segmental|lingular|venule|arteriole|ventricle|marginal vein|conus|choroidal|splenial|thalamo|pontine|occipital artery|hepatovenous|coronary|cardiac|sinus|branch of (right|left) (portal|hepatic)|caudate|middle hepatic|tributary',None,None),
 (r'ascending aorta|arch of aorta|superior vena cava|renal artery|ureteric',None,None),
 (r'^descending aorta$','descending-aorta','A'),   # BP3D 'Descending aorta' = thoracic + abdominal (the other two are duplicates)
 (r'^(descending thoracic|abdominal) aorta$',None,None),
 (r'^pre-hepatic portal vein$','hepatic-portal-vein','V'),
 (r'^brachiocephalic artery$','brachiocephalic-trunk','A'),
 (r'common carotid','common-carotid-artery','A'),
 (r'^(right|left) subclavian artery','subclavian-artery','A'),
 (r'common iliac artery|external iliac artery','iliac-artery','A'),
 (r'^inferior vena cava$','v-ivc','V'),
 (r'brachiocephalic vein','brachiocephalic-vein','V'),
 (r'common iliac vein|external iliac vein','iliac-vein','V'),
 (r'^hepatic portal vein$',None,None),   # duplicate of the pre-hepatic portal vein
 (r'celiac artery|left gastric',  'celiac-trunk','A'),
 (r'hepatic artery|gastroduodenal|right gastric|pancreaticoduodenal','hepatic-artery','A'),
 (r'splenic artery','splenic-artery','A'),
 (r'superior mesenteric|ileal|ileocolic|cecal|appendicular|middle colic|right colic|marginal colic|marginal artery of colon','superior-mesenteric-artery','A'),
 (r'inferior mesenteric|left colic|sigmoid|superior rectal','inferior-mesenteric-artery','A'),
 (r'internal iliac artery','internal-iliac-artery','A'),
 (r'inferior epigastric','iliac-artery','A'),
 (r'testicular artery|suprarenal artery|phrenic artery|subcostal|esophageal artery|superior intercostal artery','descending-aorta','A'),
 (r'testicular vein|suprarenal vein|inferior phrenic vein','v-ivc','V'),
 (r'internal iliac vein','iliac-vein','V'),
 (r'hepatic vein','hepatic-veins','V'),
 (r'portal vein','hepatic-portal-vein','V'),
 (r'azygos|superior intercostal vein','azygos-vein','V'),
 (r'internal jugular','internal-jugular-vein','V'),
 (r'subclavian vein|internal thoracic vein','subclavian-vein','V'),
 (r'inferior thyroid|transverse cervical|superficial cervical|suprascapular|dorsal scapular|deep cervical|internal thoracic artery|musculophrenic|superior epigastric','subclavian-artery','A'),
 (r'thoraco-acromial|lateral thoracic|subscapular|circumflex scapular|thoracodorsal|circumflex humeral','axillary-artery','A'),
 (r'brachial artery|deep brachial|ulnar collateral','brachial-artery','A'),
 (r'radial','radial-artery','A'),
 (r'ulnar|interosseous','ulnar-artery','A'),
 (r'medial brachial vein','brachial-vein','V'),
 (r'basilic','basilic-vein','V'),
 (r'cephalic','cephalic-vein','V'),
 (r'superficial epigastric|lateral circumflex femoral|femoral artery|genicular','femoral-artery','A'),
 (r'popliteal','popliteal-artery','A'),
 (r'anterior tibial','anterior-tibial-artery','A'),
 (r'posterior tibial','posterior-tibial-artery','A'),
 (r'dorsalis pedis|arcuate|lateral tarsal|distal perforating','dorsalis-pedis-artery','A'),
 (r'plantar','plantar-arch','A'),
 (r'vertebral artery','vertebral-artery','A'),
  (r'basilar artery','basilar-artery','A'),
 (r'posterior communicating|anterior communicating|cerebral artery|superior cerebellar|anterior inferior cerebellar|ophthalmic','circle-of-willis','A'),
 (r'internal carotid','internal-carotid-artery','A'),
]
MIRROR=r'internal jugular|subclavian vein|medial brachial|internal thoracic vein|superior intercostal vein'
sel=[]
for fid,name,_,_,_ in rows:
    n=name.lower()
    if not re.search(r'arter|vein|vena|aorta|trunk of',n): continue
    for rx,g,k in R:
        if re.search(rx,n):
            if g: sel.append((fid,name,g,k))
            break
print(len(sel),'meshes selected')
def load(fid):
    V=[];F=[]
    for l in open(f'bp3d/partof_BP3D_4.0_obj_99/{fid}.obj',errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): F.append([int(t.split('/')[0])-1 for t in l.split()[1:4]])
    return np.array(V),np.array(F)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def place(V,side):  # V: BP3D mm; side +1 left(x>0) / -1 right ; returns scene cm
    P=np.stack([V[:,0]*0.1,V[:,2]*0.1,-V[:,1]*0.1],1); x=np.abs(V[:,0]); z=V[:,2]
    wl=(1-ss(780,900,z))*(1-ss(130,170,x)); wh=ss(1330,1420,z)*(1-ss(110,160,x)); wa=ss(100,150,x)*ss(700,780,z)
    s=wl+wh+wa; sc=np.where(s>1,1/np.maximum(s,1e-9),1); wl*=sc; wh*=sc; wa*=sc; wt=np.maximum(0,1-wl-wh-wa)
    sn='L' if side>0 else 'R'; H=np.c_[P,np.ones(len(P))]
    f=lambda T:(H@T.T)[:,:3]
    return wl[:,None]*f(fits['leg'+sn])+wh[:,None]*f(fits['head'])+wa[:,None]*f(fits['arm'+sn])+wt[:,None]*f(fits['trunk'])
meshes=[]
for fid,name,g,k in sel:
    V,F=load(fid)
    if len(V)==0 or len(F)==0: continue
    n=name.lower(); side=1 if V[:,0].mean()>0 else -1
    variants=[(V,F,side)]
    if re.search(MIRROR,n) and n.startswith('right'):
        Vm=V.copy(); Vm[:,0]*=-1; variants.append((Vm,F[:,::-1],-side))
    for v,f,sd in variants:
        P=place(v,sd).astype(np.float32)
        # weld
        q=np.round(P/0.005).astype(np.int64); _,idx,inv=np.unique(q,axis=0,return_index=True,return_inverse=True)
        P2=P[idx]; f2=inv[f]; ok=(f2[:,0]!=f2[:,1])&(f2[:,1]!=f2[:,2])&(f2[:,0]!=f2[:,2]); f2=f2[ok]
        if len(f2): meshes.append((f'{g}|{k}|{fid}',P2,f2.astype(np.uint32)))
print(len(meshes),'meshes;',sum(len(m[1]) for m in meshes),'verts;',sum(len(m[2]) for m in meshes),'tris')
# GLB
bin_=bytearray(); bv=[];acc=[];nodes=[];mesh=[]
def pad(): 
    while len(bin_)%4: bin_.append(0)
for i,(nm,P,F) in enumerate(meshes):
    pad(); o=len(bin_); bin_+=P.tobytes(); bv.append({'buffer':0,'byteOffset':o,'byteLength':P.nbytes,'target':34962})
    acc.append({'bufferView':len(bv)-1,'componentType':5126,'count':len(P),'type':'VEC3','min':P.min(0).tolist(),'max':P.max(0).tolist()})
    pad(); o=len(bin_); I=F.reshape(-1); bin_+=I.tobytes(); bv.append({'buffer':0,'byteOffset':o,'byteLength':I.nbytes,'target':34963})
    acc.append({'bufferView':len(bv)-1,'componentType':5125,'count':len(I),'type':'SCALAR'})
    mesh.append({'primitives':[{'attributes':{'POSITION':len(acc)-2},'indices':len(acc)-1,'mode':4}]}); nodes.append({'name':nm,'mesh':i})
pad()
j={'asset':{'version':'2.0','generator':'bp3d-vessel-export'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':mesh,'accessors':acc,'bufferViews':bv,'buffers':[{'byteLength':len(bin_)}]}
js=json.dumps(j,separators=(',',':')).encode(); 
while len(js)%4: js+=b' '
out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bin_))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(bin_),0x004E4942)+bytes(bin_)
open('vessels_raw.glb','wb').write(out); print(len(out)/1e6,'MB raw')
