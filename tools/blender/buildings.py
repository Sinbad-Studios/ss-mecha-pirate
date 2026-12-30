"""Convert source tower .blends into one shared-material GLB (near LOD) + baked hull LODs.
blender -b --disable-autoexec --python buildings.py -- <dl_dir> <out_dir>
Vertex colour: rgb = albedo, a = baked AO. UV0.x = material class (0 wall,1 glass,2 metal), UV0.y = roughness.
"""
import bpy,sys,os,math,random,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src,out=sys.argv[-2:]
KEYS='0865bb83 1fa12b17 3dbc4653 661e7f3e 7c0a6747 da0526ef 809376ac 93ab9d44 fb8cd544 cd02067c 95217e58'.split()
SKIP=('base','floor.b','bush','u4','curtain','floor.base')
random.seed(4)
DIRS=[]
for i in range(20):
    z=(i+.5)/20; a=i*2.399963; r=math.sqrt(1-z*z); DIRS.append(Vector((r*math.cos(a),r*math.sin(a),z)))
def mean_img(img):
    if not img or not img.size[0]: return None
    p=np.empty(img.size[0]*img.size[1]*4,np.float32); img.pixels.foreach_get(p); m=p.reshape(-1,4)[:,:3].mean(0)
    if img.colorspace_settings.name=='sRGB': m=np.where(m<=.04045,m/12.92,((m+.055)/1.055)**2.4)
    return m
def trace(sock,depth=0):
    """Average colour feeding a socket."""
    if not sock.is_linked or depth>6:
        v=sock.default_value
        return np.array(v[:3]) if hasattr(v,'__len__') else None
    n=sock.links[0].from_node
    if n.type=='TEX_IMAGE': return mean_img(n.image)
    for s in n.inputs:
        if s.type=='RGBA' and (s.is_linked or n.type in('MIX','MIX_RGB')):
            c=trace(s,depth+1)
            if c is not None: return c
    return None
def classify(m):
    if not m: return (.4,.4,.4),0,.8
    n=m.name.lower(); col=np.array([.45,.44,.42]); rough=.8
    b=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None) if m.node_tree else None
    if b:
        c=trace(b.inputs['Base Color']); 
        if c is not None: col=np.array(c)
        if not b.inputs['Roughness'].is_linked: rough=b.inputs['Roughness'].default_value
    if 'glass' in n or 'window' in n: return (.03,.045,.06),1,.08
    if any(w in n for w in('alumin','steel','stainless','metal','chrome','radiator','grate','ac.')): return tuple(np.clip(col,.03,.6)),2,max(.3,min(rough,.6))
    return tuple(np.clip(col,.04,.62)),0,max(.55,rough)
os.makedirs(out,exist_ok=True)
import json
meta=[]; finals=[]
for key in KEYS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(os.path.join(src,key+'.blend')) as (a,b): b.objects=a.objects
    sc=bpy.context.scene
    for o in bpy.data.objects:
        if o.name not in sc.collection.all_objects: sc.collection.objects.link(o)
    bpy.context.view_layer.update()
    V=[];F=[];C=[];U=[]
    for o in list(bpy.data.objects):
        if o.type!='MESH' or not len(o.data.polygons): continue
        nm=o.name.lower()
        if any(nm.startswith(s) for s in SKIP): continue
        cl=[classify(m) for m in o.data.materials] or [classify(None)]
        M=o.matrix_world; off=len(V); V+= [M@v.co for v in o.data.vertices]
        flip=M.determinant()<0
        for p in o.data.polygons:
            idx=[off+i for i in p.vertices]
            if flip: idx.reverse()
            F.append(idx); C.append(cl[min(p.material_index,len(cl)-1)])
    zmin=min(v.z for v in V)
    # drop slab/plaza faces that extend the footprint at ground level
    xs=[v.x for v in V];ys=[v.y for v in V];cx=(min(xs)+max(xs))/2;cy=(min(ys)+max(ys))/2
    V=[Vector((v.x-cx,v.y-cy,v.z-zmin)) for v in V]
    bvh=BVHTree.FromPolygons(V,F)
    keepF=[];keepC=[];ao=[]
    for f,c in zip(F,C):
        vs=[V[i] for i in f]; n=Vector((0,0,0))
        for i in range(len(vs)):
            a,b2=vs[i],vs[(i+1)%len(vs)]; n+=a.cross(b2)
        area=n.length/2
        if area<.02: continue
        n.normalize(); ctr=sum(vs,Vector())/len(vs)
        if n.z<-.9: continue
        q=Vector((0,0,1)).rotation_difference(n); vis=0
        pts=[ctr]+([vs[0].lerp(ctr,.15),vs[len(vs)//2].lerp(ctr,.15)])
        for pi,p in enumerate(pts):
            for d in DIRS[pi::3]:
                w=q@d
                if bvh.ray_cast(p+n*.03,w,25)[0] is None: vis+=1
        if vis==0: continue
        keepF.append(f);keepC.append(c);ao.append(min(1,.25+vis/16))
    me=bpy.data.meshes.new(key); me.from_pydata(V,[],keepF); 
    ca=me.color_attributes.new('Color','FLOAT_COLOR','CORNER'); uv=me.uv_layers.new(name='UVMap')
    for p,c,a in zip(me.polygons,keepC,ao):
        for li in p.loop_indices: ca.data[li].color=(*c[0],a); uv.data[li].uv=(c[1],1-c[2])
    me.validate()
    bpy.ops.object.select_all(action='DESELECT')
    ob=bpy.data.objects.new('hi_'+key,me); sc.collection.objects.link(ob); bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.delete_loose()
    bpy.ops.mesh.remove_doubles(threshold=.001,use_sharp_edge_from_normals=False)
    bpy.ops.mesh.dissolve_limited(angle_limit=math.radians(.5),delimit={'UV','MATERIAL'}); bpy.ops.object.mode_set(mode='OBJECT')
    # material used only for baking
    def mk(kind):
        m=bpy.data.materials.new(kind);m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();o_=nt.nodes.new('ShaderNodeOutputMaterial');e=nt.nodes.new('ShaderNodeEmission');nt.links.new(e.outputs[0],o_.inputs[0])
        at=nt.nodes.new('ShaderNodeVertexColor');at.layer_name='Color'
        if kind=='col':
            mu=nt.nodes.new('ShaderNodeVectorMath');mu.operation='SCALE';nt.links.new(at.outputs[0],mu.inputs[0]);nt.links.new(at.outputs[1],mu.inputs['Scale']);nt.links.new(mu.outputs[0],e.inputs[0])
        else:
            u=nt.nodes.new('ShaderNodeUVMap');u.uv_map='UVMap';s=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(u.outputs[0],s.inputs[0]);co=nt.nodes.new('ShaderNodeCombineXYZ')
            d=nt.nodes.new('ShaderNodeMath');d.operation='DIVIDE';d.inputs[1].default_value=2;nt.links.new(s.outputs[0],d.inputs[0]);nt.links.new(d.outputs[0],co.inputs[0]);nt.links.new(s.outputs[1],co.inputs[1]);nt.links.new(at.outputs[1],co.inputs[2]);nt.links.new(co.outputs[0],e.inputs[0])
        return m
    mc,mm=mk('col'),mk('cls')
    me.materials.append(mc)
    # hull LOD
    import bmesh
    bm=bmesh.new();
    for v in me.vertices: 
        if abs(v.co.x)<200: bm.verts.new(v.co)
    r=bmesh.ops.convex_hull(bm,input=bm.verts); 
    bmesh.ops.delete(bm,geom=[g for g in set(r['geom_interior']+r['geom_unused']) if isinstance(g,bmesh.types.BMVert)],context='VERTS')
    lm=bpy.data.meshes.new('lo_'+key);bm.to_mesh(lm);bm.free();lo=bpy.data.objects.new('lo_'+key,lm);sc.collection.objects.link(lo)
    ob.select_set(False);lo.select_set(True);bpy.context.view_layer.objects.active=lo
    mod=lo.modifiers.new('d','DECIMATE');mod.decimate_type='DISSOLVE';mod.angle_limit=math.radians(8);bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.uv.smart_project(angle_limit=math.radians(40),island_margin=.004);bpy.ops.object.mode_set(mode='OBJECT')
    sc.render.engine='CYCLES';sc.cycles.samples=4;sc.cycles.device='CPU'
    m=bpy.data.materials.new('lo');m.use_nodes=True;lm.materials.append(m);t=m.node_tree.nodes.new('ShaderNodeTexImage');m.node_tree.nodes.active=t
    ext=max(6,min(max(xs)-min(xs),max(ys)-min(ys))*.5)
    ob.select_set(True)
    for kind,mat in(('col',mc),('cls',mm),('nrm',mc)):
        im=bpy.data.images.new(kind+key,1024,1024); 
        if kind!='col': im.colorspace_settings.name='Non-Color'
        t.image=im; me.materials[0]=mat
        a=dict(use_selected_to_active=True,cage_extrusion=.6,max_ray_distance=ext,margin=6)
        bpy.ops.object.bake(type='NORMAL' if kind=='nrm' else 'EMIT',**a)
        im.filepath_raw=f'{out}/b_{key}_{kind}.png';im.file_format='PNG';im.save()
    me.materials.clear();lm.materials.clear()
    d=[max(v.co[i] for v in me.vertices)-min(v.co[i] for v in me.vertices) for i in range(3)]
    meta.append(dict(key=key,dim=[round(x,2) for x in d],tris=sum(len(p.vertices)-2 for p in me.polygons)))
    print('BLD',meta[-1],'lo',len(lm.polygons),'removed',len(F)-len(keepF),flush=True)
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);lo.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{out}/b_{key}.glb',use_selection=True,export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_normals=True)
json.dump(meta,open(f'{out}/buildings.json','w'))
