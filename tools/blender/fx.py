"""Render volumetric sprite sheets. blender -b --python fx.py -- <out_dir> smoke|boom
smoke: 4x4 puff variants (RGB light, A density). boom: 8x8 explosion flipbook."""
import bpy,sys,math,numpy as np,os
out,kind=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
bpy.ops.mesh.primitive_cube_add(size=4);o=bpy.context.object
m=bpy.data.materials.new('v');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();N=nt.nodes.new;K=nt.links.new
O=N('ShaderNodeOutputMaterial');pv=N('ShaderNodeVolumePrincipled');K(pv.outputs[0],O.inputs['Volume']);tc=N('ShaderNodeTexCoord')
def M(op,a,b=None,cl=False):
    x=N('ShaderNodeMath');x.operation=op;x.use_clamp=cl
    for i,v in enumerate((a,b)):
        if v is None:continue
        if isinstance(v,(int,float)):x.inputs[i].default_value=v
        else:K(v,x.inputs[i])
    return x
def noise(scale,det):
    t=N('ShaderNodeTexNoise');t.noise_dimensions='4D';t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=det;t.inputs['Roughness'].default_value=.6;K(tc.outputs['Object'],t.inputs['Vector']);return t
n1,n2=noise(.9,2),noise(2.6,7)
ln=N('ShaderNodeVectorMath');ln.operation='LENGTH';K(tc.outputs['Object'],ln.inputs[0])
R=M('MULTIPLY',1,1.0)          # radius
d=M('SUBTRACT',R.outputs[0],ln.outputs['Value'])
w=M('ADD',M('MULTIPLY',M('SUBTRACT',n1.outputs[0],.5).outputs[0],2.4).outputs[0],M('MULTIPLY',M('SUBTRACT',n2.outputs[0],.5).outputs[0],1.7).outputs[0])
s=M('ADD',d.outputs[0],w.outputs[0]);dens=M('MULTIPLY',s.outputs[0],(3.0 if kind=='smoke' else 9.0),True);dm=M('MULTIPLY',dens.outputs[0],2.6 if kind=='smoke' else 7.0);K(dm.outputs[0],pv.inputs['Density'])
pv.inputs['Color'].default_value=(.72,.70,.68,1);pv.inputs['Anisotropy'].default_value=.2
o.data.materials.append(m)
if kind=='boom':
    pv.inputs['Color'].default_value=(.16,.14,.13,1)
    heat=M('SUBTRACT',1,0);h=M('MULTIPLY',M('ADD',s.outputs[0],-.05).outputs[0],1.6,True)
    cr=N('ShaderNodeValToRGB');e=cr.color_ramp.elements;e[0].color=(0,0,0,1);e[0].position=.15;e[1].color=(1,.75,.35,1);e[1].position=1;x=e.new(.45);x.color=(.9,.13,.01,1);x=e.new(.7);x.color=(1,.38,.06,1)
    hh=M('MULTIPLY',h.outputs[0],heat.outputs[0]);K(hh.outputs[0],cr.inputs[0]);K(cr.outputs[0],pv.inputs['Emission Color']);es=M('MULTIPLY',heat.outputs[0],14.0);K(es.outputs[0],pv.inputs['Emission Strength'])
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam;cam.location=(0,-10,0);cam.rotation_euler=(math.pi/2,0,0);cam.data.type='ORTHO';cam.data.ortho_scale=3.1
sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));sun.data.energy=7;sun.rotation_euler=(.75,.35,0);sc.collection.objects.link(sun)
wd=bpy.data.worlds.new('w');sc.world=wd;wd.use_nodes=True;wd.node_tree.nodes['Background'].inputs[0].default_value=(.5,.55,.65,1);wd.node_tree.nodes['Background'].inputs[1].default_value=.5
sc.render.engine='CYCLES';pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='METAL';pr.get_devices();[setattr(x,'use',True) for x in pr.devices];sc.cycles.device='GPU'
sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.cycles.volume_bounces=3;sc.render.film_transparent=True;sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
g,px=(4,256) if kind=='smoke' else (8,192)
sc.render.resolution_x=sc.render.resolution_y=px;sheet=np.zeros((g*px,g*px,4),np.float32)
for i in range(g*g):
    t=i/(g*g-1)
    if kind=='smoke': n1.inputs['W'].default_value=i*7.3;n2.inputs['W'].default_value=i*3.1;R.inputs[1].default_value=.82
    else:
        n1.inputs['W'].default_value=2+t*.8;n2.inputs['W'].default_value=5+t*1.6;R.inputs[1].default_value=.25+.85*(1-(1-t)**3);heat.inputs[1].default_value=min(.98,t**.7*1.05);dm.inputs[1].default_value=8*(1-t)**1.1+.05
    f=f'{out}/_{kind}.png';sc.render.filepath=f;bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(f);a=np.empty(px*px*4,np.float32);im.pixels.foreach_get(a);bpy.data.images.remove(im);r=g-1-i//g;c=i%g;sheet[r*px:(r+1)*px,c*px:(c+1)*px]=a.reshape(px,px,4)
im=bpy.data.images.new('s',g*px,g*px,alpha=True);im.pixels.foreach_set(sheet.ravel());im.filepath_raw=f'{out}/{kind}.png';im.file_format='PNG';im.save();os.remove(f);print('DONE',kind)
