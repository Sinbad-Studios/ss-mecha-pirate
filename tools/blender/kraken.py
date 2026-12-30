"""Build the second boss from "Space cephalopod" (XennaDemonorph, CC BY 4.0).
Every tentacle is straightened along its own centreline, lengthened, and given a chain of bones, so the game can bend it into any curve. Copies fill the ring.
blender -b --disable-autoexec --python kraken.py -- <scene.gltf> <out_dir>"""
import bpy,sys,math,heapq,json,numpy as np
from mathutils import Vector
from collections import defaultdict
src,out=sys.argv[-2:];S=76.;N=16   # model units per source unit (the game doubles them to metres); bones in a tentacle
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=src);sc=bpy.context.scene
obs=[o for o in sc.objects if o.type=='MESH'];bpy.context.view_layer.update();bpy.ops.object.select_all(action='DESELECT')
for o in obs:o.select_set(True)
bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();o=bpy.context.object
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM');bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5);bpy.ops.object.mode_set(mode='OBJECT')
me=o.data;P=np.array([v.co for v in me.vertices]);uvl=me.uv_layers.active.data
img=next(i for i in bpy.data.images if 'emissive' in i.name);W,H=img.size;px=np.array(img.pixels[:],dtype=np.float32).reshape(H,W,4)[...,:3].sum(2)
par=list(range(len(P)))
def find(a):
    while par[a]!=a:par[a]=par[par[a]];a=par[a]
    return a
adj=defaultdict(list)
for e in me.edges:
    a,b=e.vertices;l=float(np.linalg.norm(P[a]-P[b]));adj[a].append((b,l));adj[b].append((a,l));a,b=find(a),find(b)
    if a!=b:par[a]=b
isl=defaultdict(list);fac=defaultdict(list)
for i in range(len(P)):isl[find(i)].append(i)
for p in me.polygons:fac[find(p.vertices[0])].append(p)
glow=np.zeros(len(P))
for l,u in zip(me.loops,uvl):glow[l.vertex_index]=px[int(u.uv[1]%1*(H-1)),int(u.uv[0]%1*(W-1))]
def geo(s):
    D={s:0.};q=[(0.,s)]
    while q:
        d,a=heapq.heappop(q)
        if d>D[a]:continue
        for b,l in adj[a]:
            if d+l<D.get(b,1e9):D[b]=d+l;heapq.heappush(q,(d+l,b))
    return D
unit=lambda v:v/(np.linalg.norm(v)+1e-12)
def straighten(ids):
    """The island laid out along +t: per vertex (t 0..1, x, y) with the suckers towards +y, plus where and which way it grew."""
    c=np.array([0,.4,0.]);ids=list(ids);a=max(ids,key=lambda i:np.linalg.norm(P[i]-c));D=geo(a);L=max(D.values())
    M=40;b=defaultdict(list)
    for i in ids:b[min(M-1,int((1-D[i]/L)*M))].append(i)
    k=sorted(b);C=np.array([P[b[j]].mean(0) for j in k]);T=np.array([(j+.5)/M for j in k]);C[-1]=P[a]
    for _ in range(4):C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4
    G=np.linspace(0,1,120);X=np.stack([np.interp(G,T,C[:,j]) for j in range(3)],1)
    for _ in range(12):X[1:-1]=(X[:-2]+2*X[1:-1]+X[2:])/4
    d=np.gradient(X,axis=0);d/=np.linalg.norm(d,axis=1)[:,None]+1e-12;u=unit(np.cross(d[0],[1,0.13,0.07]));U=[u]
    for j in range(1,len(X)):u=unit(u-d[j]*u.dot(d[j]));U.append(u)
    U=np.array(U);V=np.cross(d,U);al=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]);R=[]
    for i in ids:
        j=int(np.argmin(((X-P[i])**2).sum(1)));q=P[i]-X[j];t=al[j]+q.dot(d[j]);R.append((t/al[-1],q.dot(U[j]),q.dot(V[j])))
    R=np.array(R);g=glow[ids];g=np.where(g>.6,g,0)*(R[:,0]>.15);an=math.atan2((g*R[:,2]).sum(),(g*R[:,1]).sum()) if g.sum()>0 else 0
    r=math.pi/2-an;x=R[:,1]*math.cos(r)-R[:,2]*math.sin(r);y=R[:,1]*math.sin(r)+R[:,2]*math.cos(r)
    return ids,np.stack([R[:,0],x,y],1),X[0],d[0],al[-1]
big=[k for k,v in isl.items() if 300<len(v)<850 and len(v)!=599]
arms=[]
for k in big:
    if P[isl[k],0].mean()<0:continue
    arms.append((k,)+straighten(isl[k]))
for a in arms:print('ARM',len(a[1]),'length',round(a[5],2),'root',a[3].round(2))
# ---- assemble
verts=[];faces=[];uvs=[];uv2=[];wts=[];chains=[]
def add(k,ids,co,w,st,flip=False):
    off=len(verts);ix={v:off+n for n,v in enumerate(ids)};verts.extend(co);wts.extend(w)
    for p in fac[k]:
        vs=[ix[v] for v in p.vertices];ls=list(p.loop_indices)
        if flip:vs.reverse();ls.reverse()
        faces.append(vs);uvs.extend(tuple(uvl[l].uv) for l in ls);uv2.extend((st[v-off],0.) for v in vs)
for k,ids in isl.items():
    if k in big:continue
    add(k,ids,[tuple(P[i]*S) for i in ids],[{'body':1.}]*len(ids),[-1.]*len(ids))
def tentacle(a,root,out_,length,thick,role,mirror):
    """Lay arm `a` along -Z from its root; the game bends it. Laying it out this way mirrors it, so it is the unmirrored copy whose faces need turning round."""
    k,ids,R,_,_,L=a;n=len(chains);root=Vector(root);tm=R[:,0].clip(-.05,1);Z=-tm*length
    m=-1 if mirror else 1;co=[(root.x+m*r[1]*S*thick,root.y+r[2]*S*thick,root.z+z) for r,z in zip(R,Z)];w=[]
    for t in tm:
        f=max(0.,min(N-1.,t*N-.5));i=int(f);q=f-i;q=q*q*(3-2*q);d={f't{n}_{i}':1-q}
        if q>0 and i+1<N:d[f't{n}_{i+1}']=q
        w.append(d)
    add(k,ids,co,w,[max(0.,float(t)) for t in tm],not mirror);chains.append(dict(root=[root.x,root.z,-root.y],out=out_,len=length,role=role,r=float(np.abs(R[:,1:]).max()*S*thick)))
A={len(a[1]):a for a in arms}
def at(ang,rx=.50,ry=.72,cy=.45,z=-.22):  # around the underside; 0 = front, +x = left
    return [math.sin(ang)*rx*S,(cy-math.cos(ang)*ry)*S,(z+(.42*(1-math.cos(ang))/2))*S]
legs=[(22,541,360,1.25),(52,570,385,1.35),(84,836,400,1.0),(118,570,385,1.35),(150,836,390,.95)]
for deg,k,L,th in legs:
    for m in(0,1):
        a=math.radians(deg)*(-1 if m else 1);tentacle(A[k],at(a),a,L,th,'leg',m)
free=[(10,541,330,1.0),(36,531,430,1.1),(68,505,410,1.2),(100,531,430,1.1),(134,505,400,1.25),(168,541,410,1.15)]
for deg,k,L,th in free:
    for m in(0,1):
        a=math.radians(deg)*(-1 if m else 1);tentacle(A[k],at(a,.40,.55,.45,-.30),a,L,th,'free',m)
for deg in(18,62,110,155):                    # thin feelers near the mouth
    for m in(0,1):
        a=math.radians(deg)*(-1 if m else 1);tentacle(A[312],at(a,.26,.36,.40,-.42),a,190,1.0,'feeler',m)
nm=bpy.data.meshes.new('Kraken');nm.from_pydata([tuple(v) for v in verts],[],faces);bad=nm.validate(clean_customdata=False);print('validate changed',bad)
ob=bpy.data.objects.new('Kraken',nm);sc.collection.objects.link(ob)
for name,dat in(('UVMap',uvs),('Along',uv2)):
    l=nm.uv_layers.new(name=name);l.data.foreach_set('uv',np.array(dat,dtype=np.float32).ravel())
for p in nm.polygons:p.use_smooth=True
arm=bpy.data.armatures.new('Rig');ro=bpy.data.objects.new('Rig',arm);sc.collection.objects.link(ro);bpy.ops.object.select_all(action='DESELECT');ro.select_set(True);bpy.context.view_layer.objects.active=ro;bpy.ops.object.mode_set(mode='EDIT')
def bone(n,h,p=None):
    e=arm.edit_bones.new(n);e.head=h;e.tail=Vector(h)+Vector((0,8,0));e.roll=0
    if p:e.parent=arm.edit_bones[p]
    e.use_deform=True
bone('body',(0,0,0))
for n,c in enumerate(chains):
    r=c['root'];b=Vector((r[0],-r[2],r[1]))
    for i in range(N):bone(f't{n}_{i}',b-Vector((0,0,c['len']*i/N)),'body')   # flat: the game places every joint itself
bpy.ops.object.mode_set(mode='OBJECT')
G={}
for i,d in enumerate(wts):
    for n,w in d.items():
        g=G.get(n) or G.setdefault(n,ob.vertex_groups.new(name=n));g.add([i],w,'REPLACE')
bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
s=ob.modifiers.new('s','SUBSURF');s.levels=1;bpy.ops.object.modifier_apply(modifier='s')
m=ob.modifiers.new('a','ARMATURE');m.object=ro;ob.parent=ro;ro.select_set(True)
bpy.ops.export_scene.gltf(filepath=out+'/kraken.glb',use_selection=True,export_materials='NONE',export_animations=False,export_skins=True,export_tangents=False)
json.dump(dict(joints=N,chains=chains),open(out+'/kraken.json','w'))
print('DONE tris',sum(len(p.vertices)-2 for p in nm.polygons),'verts',len(nm.vertices),'tentacles',len(chains),'body',[ (round(min(v[i] for v in verts)),round(max(v[i] for v in verts))) for i in range(3)])
bpy.ops.wm.save_as_mainfile(filepath=out+'/kraken.blend')
