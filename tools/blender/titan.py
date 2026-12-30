"""Build the titan GRAVEMAW from the base creature: clean 1-axis rig, denser displaced body, dorsal spires.
blender -b --disable-autoexec --python titan.py -- <base.blend> <out_dir>"""
import bpy,sys,math,random,bmesh,numpy as np
from mathutils import Vector,Matrix,noise,Quaternion
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
src,out=sys.argv[-2:]; random.seed(11)
bpy.ops.wm.open_mainfile(filepath=src,use_scripts=False)
body=bpy.data.objects['Body'];rig=bpy.data.objects['rig']
S=400/1.90
B={b.name:b.head_local.copy() for b in rig.data.bones}; T={b.name:b.tail_local.copy() for b in rig.data.bones}
bones=[('hips',None,'root.x'),('spine1','hips','spine_02.x'),('spine2','spine1','spine_03.x'),('spine3','spine2','spine_04.x'),('chest','spine3','spine_05.x'),('neck','chest','subneck_twist_1.x'),('head','neck','head.x')]
MAP={'root.x':'hips','spine_01.x':'hips','spine_02.x':'spine1','spine_03.x':'spine2','spine_04.x':'spine3','spine_05.x':'chest','neck.x':'neck','subneck_twist_1.x':'neck','head.x':'head'}
for s,t in(('l','L'),('r','R')):
    bones+=[(f'shoulder{t}','chest',f'shoulder.{s}'),(f'upperarm{t}',f'shoulder{t}',f'c_arm_twist_offset.{s}'),(f'forearm{t}',f'upperarm{t}',f'forearm_stretch.{s}'),(f'hand{t}',f'forearm{t}',f'hand.{s}'),
      (f'thigh{t}','hips',f'thigh_twist.{s}'),(f'shin{t}',f'thigh{t}',f'leg_stretch.{s}'),(f'foot{t}',f'shin{t}',f'foot.{s}'),(f'toe{t}',f'foot{t}',f'toes_01.{s}')]
    MAP.update({f'shoulder.{s}':f'shoulder{t}',f'hand.{s}':f'hand{t}',f'foot.{s}':f'foot{t}',f'toes_01.{s}':f'toe{t}'})
    for a in('c_arm_twist_offset','arm_twist_2','arm_stretch'):MAP[f'{a}.{s}']=f'upperarm{t}'
    for a in('forearm_stretch','forearm_twist_2','forearm_twist'):MAP[f'{a}.{s}']=f'forearm{t}'
    for a in('thigh_twist','thigh_twist_2','thigh_stretch'):MAP[f'{a}.{s}']=f'thigh{t}'
    for a in('leg_stretch','leg_twist_2','leg_twist'):MAP[f'{a}.{s}']=f'shin{t}'
    for f in('pinky','ring','middle'):
        bones+=[(f'{f}A{t}',f'hand{t}',f'c_{f}1_base.{s}'),(f'{f}B{t}',f'{f}A{t}',f'{f}1.{s}')]
        MAP.update({f'c_{f}1_base.{s}':f'{f}A{t}',f'{f}1.{s}':f'{f}B{t}',f'c_{f}2.{s}':f'{f}B{t}',f'c_{f}3.{s}':f'{f}B{t}'})
    bones+=[(f'thumbA{t}',f'hand{t}',f'thumb1.{s}'),(f'thumbB{t}',f'thumbA{t}',f'c_thumb2.{s}')]
    MAP.update({f'thumb1.{s}':f'thumbA{t}',f'c_thumb2.{s}':f'thumbB{t}',f'c_thumb3.{s}':f'thumbB{t}'})
# remap weights
idx={g.index:g.name for g in body.vertex_groups}
W=[]
for v in body.data.vertices:
    d={}
    for g in v.groups:
        n=MAP.get(idx[g.group])
        if n and g.weight>0:d[n]=d.get(n,0)+g.weight
    W.append(d)
for m in list(body.modifiers):body.modifiers.remove(m)
body.vertex_groups.clear()
body.parent=None
G={}
def setw(ob,i,d):
    s=sum(d.values()) or 1
    for n,w in d.items():
        g=ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n); g.add([i],w/s,'REPLACE')
for i,d in enumerate(W): setw(body,i,d or {'hips':1})
me=body.data
for v in me.vertices: v.co=v.co*S
zmin=min(v.co.z for v in me.vertices)
for v in me.vertices:v.co.z-=zmin
P=lambda b:B[b]*S-Vector((0,0,zmin))
bpy.ops.object.select_all(action='DESELECT');body.hide_set(False);body.select_set(True);bpy.context.view_layer.objects.active=body
sub=body.modifiers.new('s','SUBSURF');sub.levels=1;bpy.ops.object.modifier_apply(modifier='s')
# cragged displacement: ridged noise, faded on the face and hands
nrm=[v.normal.copy() for v in me.vertices]
hz=P('head.x')
for v,n in zip(me.vertices,nrm):
    p=v.co; k=noise.ridged_multi_fractal(p*.022,1.0,2.1,4,1.0,2.0)
    c=noise.cell(p*.05)
    fade=min(1,max(.12,((p-hz).length-45)/50)); fade*=.35 if abs(p.x)>165 else 1
    v.co=p+n*((k-1.1)*2.6*fade)
kd=KDTree(len(me.vertices))
for v in me.vertices:kd.insert(v.co,v.index)
kd.balance(); bvh=BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
gn={g.index:g.name for g in body.vertex_groups}
def near(p):
    _,i,_=kd.find(p);return {gn[g.group]:g.weight for g in me.vertices[i].groups}
# spires
sv=[];sf=[];sw=[];st=[]
def spire(base,dirn,L,R,curve,sides=9,rings=11,w=None):
    w=w or near(base);d=dirn.normalized();up=Vector((0,.15,1)).normalized()
    a=d.orthogonal().normalized();off=len(sv);p=base-d*R*.9;seed=Vector((random.random()*99,0,0))
    tw=random.random()*6
    for r in range(rings+1):
        t=r/rings; rad=R*(1-t)**.78*(1+.25*math.sin(t*9+seed.x)); 
        q=Vector((0,0,1)).rotation_difference(d); 
        for s_ in range(sides):
            an=tw+s_/sides*math.tau; rr=rad*(1+.38*noise.noise(Vector((math.cos(an)*1.4,math.sin(an)*1.4,t*5))+seed)+(.22 if s_%3==0 else 0))
            sv.append(p+q@Vector((math.cos(an)*rr,math.sin(an)*rr*.72,0)));sw.append(w);st.append(t)
        p=p+d*(L+R*.9)/rings; d=(d+up*curve/rings).normalized()
    for r in range(rings):
        for s_ in range(sides):
            i=off+r*sides+s_;j=off+r*sides+(s_+1)%sides;sf.append((i,j,j+sides,i+sides))
def cast(x,z,back=True):
    o=Vector((x,400 if back else -400,z));h=bvh.ray_cast(o,Vector((0,-1 if back else 1,0)));return h[0],h[1]
top=max(v.co.z for v in me.vertices if abs(v.co.x)<60)
print('TOP',top, 'bbox',[ (min(v.co[i] for v in me.vertices),max(v.co[i] for v in me.vertices)) for i in range(3)])
for row,(x0,k) in enumerate(((0,1),(24,.72),(50,.5),(78,.34))):
    for z in np.arange(150,345,21 if row else 17):
        for sg in((1,) if row==0 else(1,-1)):
            x=sg*(x0+random.uniform(-6,6));zz=z+random.uniform(-6,6);h,n=cast(x,zz)
            if not h or n.y<.1: continue
            pr=math.exp(-((zz-275)/75)**2); L=(26+92*pr)*k*random.uniform(.75,1.2)
            d=(n*.9+Vector((sg*x0*.004,.35,.62))); spire(h,d,L,5+L*.115,.75)
for sg in(1,-1):
    for i in range(16):   # shoulders
        o=Vector((sg*random.uniform(62,118),random.uniform(-5,50),420));h=bvh.ray_cast(o,Vector((0,0,-1)))
        if h[0]: L=random.uniform(16,52);spire(h[0],h[1]+Vector((sg*.35,.35,.4)),L,4+L*.13,.35)
    for i in range(12):   # forearms
        t=random.random();b='l' if sg>0 else 'r';p=P(f'forearm_stretch.{b}').lerp(P(f'hand.{b}'),t);o=p+Vector((sg*90,random.uniform(20,90),random.uniform(20,70)));h=bvh.ray_cast(o,(p-o).normalized())
        if h[0]: L=random.uniform(12,34);spire(h[0],h[1]+Vector((sg*.2,.3,.5)),L,3+L*.13,.2)
sm=bpy.data.meshes.new('Spires');sm.from_pydata(sv,[],sf);sm.update()
sp=bpy.data.objects.new('Spires',sm);bpy.context.scene.collection.objects.link(sp)
uv=sm.uv_layers.new(name='UVMap')
for p in sm.polygons:
    for l in p.loop_indices: uv.data[l].uv=(.5,st[sm.loops[l].vertex_index])
    p.use_smooth=False
for i,d in enumerate(sw):setw(sp,i,d)
# rig, every bone axis-aligned so runtime animation is trivial
arm=bpy.data.armatures.new('Rig');ro=bpy.data.objects.new('Rig',arm);bpy.context.scene.collection.objects.link(ro)
body.select_set(False);ro.select_set(True);bpy.context.view_layer.objects.active=ro;bpy.ops.object.mode_set(mode='EDIT')
for n,p,b in bones:
    e=arm.edit_bones.new(n);e.head=P(b);e.tail=P(b)+Vector((0,8,0));e.roll=0
    if p:e.parent=arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
for o in(body,sp):
    m=o.modifiers.new('a','ARMATURE');m.object=ro;o.parent=ro
body.name='Body'
for p in me.polygons:p.use_smooth=True
# textures
for n,sz,fn in(('Body_Base_color.png',4096,'titan_d'),('Body_Normal_OpenGL.png.001',4096,'titan_n'),('Body_Roughness.png.001',2048,'titan_r')):
    im=bpy.data.images[n].copy();
    if sz!=4096:im.scale(sz,sz)
    sc=bpy.context.scene;sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=88;im.file_format='JPEG'
    im.filepath_raw=f'{out}/{fn}.jpg';im.save(quality=88) if True else None
bpy.ops.object.select_all(action='DESELECT')
for o in(body,sp,ro):o.select_set(True)
mats=me.materials[0];
# preview
sc=bpy.context.scene
smat=bpy.data.materials.new('sp');smat.use_nodes=True;smat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.03,.03,.035,1);sm.materials.append(smat)
bpy.ops.export_scene.gltf(filepath=f'{out}/titan.glb',use_selection=True,export_materials='NONE',export_animations=False,export_skins=True,export_tangents=False)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam;cam.data.clip_end=5000;cam.data.lens=35
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));sun.data.energy=4;sun.rotation_euler=(1,.2,-.6);sc.collection.objects.link(sun)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.4,.5,1);w.node_tree.nodes['Background'].inputs[1].default_value=.7
for o in bpy.data.objects:
    if o not in(body,sp,cam,sun):o.hide_render=True
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x=700;sc.render.resolution_y=800;sc.render.image_settings.file_format='PNG'
try:
    pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='METAL';pr.get_devices();[setattr(d,'use',True) for d in pr.devices];sc.cycles.device='GPU'
except Exception as e:print(e)
for n,a in(('f',-.5),('b',2.5)):
    cam.location=(math.sin(a)*620,-math.cos(a)*620,140);cam.rotation_euler=(Vector((0,0,205))-cam.location).to_track_quat('-Z','Y').to_euler();sc.render.filepath=f'{out}/titan_{n}.png';bpy.ops.render.render(write_still=True)
print('DONE tris',sum(len(p.vertices)-2 for p in me.polygons),len(sf)*2)
