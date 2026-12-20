import json,re,numpy as np
rows=json.load(open('bp3d/index.json')); byname={}
for r in rows: byname.setdefault(r[1].lower(),[]).append(r[0])
rng=np.random.default_rng(3)
def load(fid):
    V=[];F=[]
    for l in open(f'bp3d/partof_BP3D_4.0_obj_99/{fid}.obj',errors='ignore'):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '): F.append([int(t.split('/')[0])-1 for t in l.split()[1:4]])
    return np.array(V),np.array(F)
def sample(fid,n):
    V,F=load(fid); a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; ar=np.linalg.norm(np.cross(b-a,c-a),axis=1); p=ar/ar.sum()
    i=rng.choice(len(F),n,p=p); u=rng.random((n,1)); v=rng.random((n,1)); m=(u+v>1); u[m]=1-u[m]; v[m]=1-v[m]
    return a[i]*(1-u-v)+b[i]*u+c[i]*v
def cm(P): return np.stack([P[:,0]*0.1, P[:,2]*0.1, -P[:,1]*0.1],1)   # BP3D mm (x,y-ant-neg,z-up) -> scene cm (x, y up, z ant)
scene=json.load(open('scene_pts.json')); S={k:np.array(v).reshape(-1,3) for k,v in scene.items()}
def nn(A,B):
    A=A.astype(np.float32); B=B.astype(np.float32); out=np.empty(len(A),int); d=np.empty(len(A),np.float32); b2=(B**2).sum(1)
    for i in range(0,len(A),1000):
        a=A[i:i+1000]; D=(a**2).sum(1)[:,None]+b2[None,:]-2*a@B.T; j=D.argmin(1); out[i:i+1000]=j; d[i:i+1000]=D[np.arange(len(j)),j]
    return out,np.sqrt(np.maximum(d,0))
def icp(src,dst,T0,it=30,trim=0.85):
    # T: 4x4 affine; per-axis-ish full affine
    T=T0.copy()
    for k in range(it):
        X=(np.c_[src,np.ones(len(src))]@T.T)[:,:3]
        j,d=nn(X,dst); keep=d<=np.quantile(d,trim)
        M,_,_,_=np.linalg.lstsq(np.c_[src[keep],np.ones(keep.sum())],dst[j[keep]],rcond=None)
        T=np.eye(4); T[:3,:]=M.T
    X=(np.c_[src,np.ones(len(src))]@T.T)[:,:3]; j,d=nn(X,dst)
    return T,float(np.median(d)),float(np.quantile(d,.9))
def region(name,pairs):
    src=[];dst=[]
    for bn,sk in pairs:
        fids=byname.get(bn.lower()); 
        if not fids or sk not in S: print(name,flush=True,*[],sep='') if False else print(name,'missing',bn,sk); continue
        for f in fids: src.append(cm(sample(f,max(150,1500//len(fids)))))
        dst.append(S[sk])
    src=np.vstack(src); dst=np.vstack(dst); dst=dst[rng.choice(len(dst),min(len(dst),6000),replace=False)]
    # init: x*0.1 shift, y shift, z shift via centroids
    T0=np.eye(4); T0[3,3]=1; T0[:3,3]=dst.mean(0)-src.mean(0)
    T,med,p90=icp(src,dst,T0)
    # det/shape info
    print(name,flush=True,*[],sep='') if False else print(name,'median %.2f p90 %.2f cm'%(med,p90),'scales',np.round(np.linalg.norm(T[:3,:3],axis=0),3)); return T.tolist()
res={}
for side,sn in (('Right','R'),('Left','L')):
    res['leg'+sn]=region('leg'+sn,[(f'{side} femur',f'bone:{sn} femur'),(f'{side} tibia',f'bone:{sn} tibia'),(f'{side} fibula',f'bone:{sn} fibula'),(f'{side} talus',f'bone:{sn} talus'),(f'{side} calcaneus',f'bone:{sn} calcaneus')])
    res['arm'+sn]=region('arm'+sn,[(f'{side} humerus',f'bone:{sn} humerus'),(f'{side} radius',f'bone:{sn} radius'),(f'{side} ulna',f'bone:{sn} ulna'),(f'{side} scapula',f'bone:{sn} scapula'),(f'{side} clavicle',f'bone:{sn} clavicle')])
res['head']=region('head',[('mandible','bone:mandible'),('frontal bone','bone:frontal bone'),('occipital bone','bone:occipital bone')])
res['trunk']=region('trunk',[('right hip bone','bone:R hip bone'),('left hip bone','bone:L hip bone'),('sacrum','bone:sacrum'),('right clavicle','bone:R clavicle'),('left clavicle','bone:L clavicle'),('right first rib','bone:R first rib'),('left first rib','bone:L first rib'),
   ('inferior vena cava','ct:inferior_vena_cava'),('superior vena cava','ct:superior_vena_cava'),('right common carotid artery','ct:common_carotid_artery_right'),('left common carotid artery','ct:common_carotid_artery_left'),('brachiocephalic artery','ct:brachiocephalic_trunk')])
json.dump(res,open('fits.json','w'))
