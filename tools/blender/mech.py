"""Build the BLACK MARLIN, an original pirate mech. 1 unit = 1 m, front = -Y, height ~18 m.
blender -b --python mech.py -- <out_dir> [preview|bake]"""
import bpy,bmesh,sys,math,random
from mathutils import Vector,Matrix
out,mode=sys.argv[-2:]; random.seed(3)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
NODES={'hips':(None,(0,0,9.3)),'torso':('hips',(0,0,10.3)),'head':('torso',(0,-.1,14.9)),'pack':('torso',(0,1.6,12.8))}
for s,k in(('L',1),('R',-1)):
    NODES.update({f'arm{s}':('torso',(k*2.75,.1,13.6)),f'fore{s}':(f'arm{s}',(k*3.45,.1,10.7)),f'hand{s}':(f'fore{s}',(k*3.55,0,7.9)),
      f'thigh{s}':('hips',(k*1.15,0,9.0)),f'shin{s}':(f'thigh{s}',(k*1.45,-.1,5.5)),f'foot{s}':(f'shin{s}',(k*1.65,.1,1.35)),f'wing{s}':('pack',(k*1.3,2.5,14.0))})
NODES.update({'cutlass':('handR',(-3.55,0,7.5)),'cannon':('pack',(-2.3,2.0,15.3)),'anchor':('foreL',(4.75,.05,8.9))})
MC={'black':((.022,.026,.036),.42,.55),'white':((.62,.6,.55),.46,.15),'red':((.30,.018,.02),.4,.35),'gold':((.72,.42,.11),.3,1),'frame':((.085,.09,.1),.45,.9),'steel':((.42,.43,.45),.32,1),'eye':((.1,1,.75),.3,0),'jet':((1,.42,.1),.4,0),'edge':((.15,1,.8),.3,0)}
mats={}
for n in MC: mats[n]=bpy.data.materials.new(n)
parts={n:[] for n in NODES}
def add(node,bm,mat,smooth=False):
    me=bpy.data.meshes.new('m');bm.to_mesh(me);bm.free();me.materials.append(mats[mat]);o=bpy.data.objects.new('p',me);sc.collection.objects.link(o)
    for p in me.polygons:p.use_smooth=smooth
    parts[node].append(o);return o
def L(z,x0,x1,y0,y1,c=.12):
    return [Vector(p) for p in((x0+c,y0,z),(x1-c,y0,z),(x1,y0+c,z),(x1,y1-c,z),(x1-c,y1,z),(x0+c,y1,z),(x0,y1-c,z),(x0,y0+c,z))]
def hull(pts):
    bm=bmesh.new();[bm.verts.new(p) for p in pts];r=bmesh.ops.convex_hull(bm,input=bm.verts)
    bmesh.ops.delete(bm,geom=[g for g in set(r['geom_interior']+r['geom_unused']) if isinstance(g,bmesh.types.BMVert)],context='VERTS')
    bmesh.ops.dissolve_limit(bm,angle_limit=.03,verts=bm.verts,edges=bm.edges);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return bm
def arm(node,mat,pts,cuts=(),bev=.045,inset=0,mirror=False,gap=.022):
    """Convex armour plate; cuts split it into chunks with real seams; bevel; optional inset panels."""
    if isinstance(pts[0],list): pts=[p for l in pts for p in l]
    if mirror: pts=[Vector((-p.x,p.y,p.z)) for p in pts]
    ch=[hull(pts)]
    for ax,val in cuts:
        n=Vector((ax=='x',ax=='y',ax=='z')) if isinstance(ax,str) else Vector(ax).normalized()
        if mirror:
            n=Vector((-n.x,n.y,n.z))
        nx=[]
        for bm in ch:
            for sg in(1,-1):
                b=bm.copy();co=n*val*1.0+n*sg*gap if not mirror or n.x==0 else n*val+n*sg*gap
                bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=co,plane_no=n*sg,clear_inner=True)
                e=[x for x in b.edges if x.is_boundary]
                if e:bmesh.ops.holes_fill(b,edges=e)
                if len(b.faces)>3:nx.append(b)
                else:b.free()
            bm.free()
        ch=nx
    for bm in ch:
        if inset:
            fs=[f for f in bm.faces if f.calc_area()>1.0]
            r=bmesh.ops.inset_individual(bm,faces=fs,thickness=inset,depth=0,use_even_offset=True)
            for f in fs:
                if not f.is_valid:continue
                r=bmesh.ops.inset_individual(bm,faces=[f],thickness=.035,depth=-.045)
        bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.35],offset=bev,segments=2,profile=.6,affect='EDGES',clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);add(node,bm,mat)
def both(node,mat,pts,**k):
    arm(node+'L',mat,pts,**k);arm(node+'R',mat,pts,mirror=True,**k)
def cyl(node,mat,a,b,r,r2=None,seg=20,cap=True,bev=.03,mir=False):
    a,b=Vector(a),Vector(b)
    for m in((0,1) if mir else(0,)):
        A,B_=[Vector((-p.x,p.y,p.z)) if m else p for p in(a,b)]
        nd=node+('R' if m else 'L') if mir else node
        bm=bmesh.new();d=B_-A;bmesh.ops.create_cone(bm,cap_ends=cap,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
        if cap and bev:bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>1],offset=bev,segments=2,affect='EDGES',clamp_overlap=True)
        bm.transform(Matrix.Translation((A+B_)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4());o=add(nd,bm,mat,True)
def lathe(node,mat,a,d,prof,seg=28,mir=False):
    """prof: [(dist along d, radius)] open shell with thickness"""
    for m in((0,1) if mir else(0,)):
        A=Vector(a);D=Vector(d).normalized()
        if m:A.x*=-1;D.x*=-1
        q=D.to_track_quat('Z','Y');bm=bmesh.new();R=[]
        for t,r in prof:R.append([bm.verts.new(A+q@Vector((math.cos(i/seg*math.tau)*r,math.sin(i/seg*math.tau)*r,t))) for i in range(seg)])
        for i in range(len(R)-1):
            for j in range(seg):bm.faces.new((R[i][j],R[i][(j+1)%seg],R[i+1][(j+1)%seg],R[i+1][j]))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);add(node+('R' if m else 'L') if mir else node,bm,mat,True)
def bell(node,a,d,s,mir=False):
    lathe(node,'frame',a,d,[(-.35*s,.38*s),(0,.42*s),(.02*s,.5*s),(.3*s,.55*s),(.85*s,.74*s),(.95*s,.76*s),(.95*s,.69*s),(.8*s,.66*s),(.3*s,.46*s),(.12*s,.36*s)],mir=mir)
    lathe(node,'gold',a,d,[(.36*s,.585*s),(.36*s,.64*s),(.46*s,.66*s),(.46*s,.6*s)],mir=mir)
    lathe(node,'jet',a,d,[(.13*s,.40*s),(.14*s,.02*s)],mir=mir)
def slats(node,c,n,w,h,k,mat='frame',mir=False,ax='x'):
    """vent: recessed dark box with angled fins"""
    for m in((0,1) if mir else(0,)):
        nd=node+('R' if m else 'L') if mir else node
        for i in range(k):
            z=c[2]-h/2+h*(i+.5)/k; f=h/k*.32
            p=L(z-f,c[0]-w/2,c[0]+w/2,c[1]-.09,c[1]+.12,.02)+L(z+f,c[0]-w/2,c[0]+w/2,c[1]-.02,c[1]+.12,.02)
            arm(nd,mat,p,bev=.012,mirror=bool(m))
def bolts(node,pts,d,r=.07,mir=False):
    for p in pts:cyl(node,'steel',Vector(p)-Vector(d)*.03,Vector(p)+Vector(d)*.05,r,seg=8,bev=.01,mir=mir)
def cable(node,pts,r=.07,mat='frame',mir=False):
    from mathutils.geometry import interpolate_bezier as ib
    a,b,c,d=[Vector(p) for p in pts];ps=ib(a,b,c,d,12)
    for m in((0,1) if mir else(0,)):
        for i in range(11):
            A,B_=ps[i],ps[i+1]
            if m:A=Vector((-A.x,A.y,A.z));B_=Vector((-B_.x,B_.y,B_.z))
            cyl(node+('R' if m else 'L') if mir else node,mat,A,B_+(B_-A)*.08,r*(1 if i%2 else 1.18),seg=10,cap=False)
# ---- FEET
both('foot','black',[L(0,1.0,2.35,-1.0,.75,.25),L(.55,.95,2.4,-1.0,.8,.25),L(1.15,1.2,2.15,-.75,.6,.2)],cuts=[('y',.15)],inset=.12)
both('foot','red',[L(0,1.05,2.3,-2.35,-1.03,.3),L(.32,1.05,2.3,-2.4,-1.03,.3),L(.95,1.25,2.12,-1.35,-1.03,.15)],cuts=[('x',1.675)])
both('foot','white',[L(.35,1.4,1.95,-1.95,-.5,.1),L(1.02,1.45,1.9,-1.4,-.5,.1),L(1.3,1.5,1.85,-.85,-.5,.1)])
both('foot','frame',[L(0,1.25,2.1,.8,1.5,.2),L(.5,1.35,2.0,.8,1.35,.15)])
cyl('foot','frame',(1.15,.05,1.35),(2.2,.05,1.35),.42,mir=True);cyl('foot','gold',(2.18,.05,1.35),(2.3,.05,1.35),.25,mir=True)
# ---- SHINS
cyl('shin','frame',(1.62,.05,1.4),(1.47,-.05,5.4),.42,mir=True)
both('shin','black',[L(1.75,.98,2.35,-.75,.55,.25),L(2.4,.85,2.5,-.95,.85,.3),L(3.9,.8,2.5,-.85,1.25,.35),L(5.0,.95,2.15,-.7,.85,.3)],cuts=[('z',2.65),('y',.3)],inset=.13)
both('shin','white',[L(2.0,1.25,2.02,-1.12,-.6,.12),L(3.6,1.05,2.12,-1.28,-.6,.15),L(5.0,1.12,1.98,-1.05,-.5,.15)],cuts=[('z',3.95)],inset=.1)
both('shin','red',[L(4.95,1.02,1.98,-1.35,-.4,.2),L(5.7,.98,2.02,-1.5,-.35,.25),L(6.35,1.2,1.75,-1.2,-.5,.15)])
both('shin','gold',[L(5.35,1.32,1.68,-1.62,-1.3,.08),L(5.85,1.38,1.62,-1.6,-1.2,.08)],bev=.03)
both('shin','red',[L(2.3,2.42,2.75,-.35,.75,.12),L(4.3,2.35,2.95,-.5,1.0,.15),L(4.7,2.3,2.6,-.2,.7,.1)],cuts=[('z',3.5)],inset=.1)
bell('shin',(1.68,1.0,2.9),(0,.75,-.65),.62,mir=True)
slats('shin',(1.55,1.18,4.1),0,.8,.7,5,mir=True)
cyl('shin','frame',(.95,0,5.5),(2.05,0,5.5),.5,mir=True);cyl('shin','gold',(2.02,0,5.5),(2.16,0,5.5),.3,mir=True)
cyl('shin','steel',(1.2,.75,3.6),(1.28,.6,5.3),.1,mir=True);cyl('shin','steel',(1.85,.75,3.6),(1.8,.6,5.3),.1,mir=True)
bolts('shin',[(2.8,-.05,3.0),(2.88,.5,3.9),(2.88,-.1,3.9)],(1,0,0),mir=True)
# ---- THIGHS
cyl('thigh','frame',(1.45,0,5.6),(1.18,0,9),.45,mir=True)
both('thigh','white',[L(6.2,.85,2.02,-.72,.62,.25),L(7.2,.62,2.1,-.95,.85,.3),L(8.6,.5,1.95,-.85,.8,.3)],cuts=[('z',6.95),('x',1.3)],inset=.12)
both('thigh','black',[L(6.6,1.9,2.2,-.4,.4,.08),L(8.3,1.85,2.25,-.55,.55,.1)],inset=.07)
cyl('thigh','frame',(.5,0,9),(1.9,0,9),.55,mir=True)
cable('thigh',[(1.0,.7,8.6),(.9,1.3,7.8),(1.1,1.2,6.4),(1.3,.6,5.8)],.08,mir=True)
# ---- HIPS
arm('hips','frame',[L(8.7,-.7,.7,-.7,.7,.2),L(10.4,-1.15,1.15,-.85,.85,.3)])
arm('hips','red',[L(8.0,-.32,.32,-1.05,-.3,.1),L(9.0,-.5,.5,-1.3,-.3,.12),L(9.9,-.42,.42,-1.2,-.3,.1)],cuts=[('z',9.05)])
arm('hips','gold',[L(9.2,-.3,.3,-1.42,-1.1,.08),L(9.65,-.36,.36,-1.42,-1.0,.08)],bev=.03)
for k in(1,-1):
    m=k<0
    arm('hips','black',[L(7.6,.62,1.75,-1.35,-1.05,.1),L(9.2,.52,1.95,-1.5,-1.0,.12),L(10.0,.5,1.7,-1.2,-.6,.12)],cuts=[('z',8.5)],inset=.11,mirror=m)
    arm('hips','white',[L(7.45,.75,1.62,-1.47,-1.3,.06),L(7.95,.72,1.68,-1.52,-1.3,.06)],bev=.03,mirror=m)
    arm('hips','black',[L(7.2,2.35,2.75,-.85,.95,.12),L(9.2,2.05,2.75,-1.0,1.05,.15),L(10.0,1.6,2.3,-.75,.8,.15)],cuts=[('z',8.7),('y',.05)],inset=.12,mirror=m)
    arm('hips','red',[L(7.0,2.6,2.85,-.6,.7,.08),L(7.6,2.6,2.9,-.7,.8,.08)],bev=.03,mirror=m)
    arm('hips','black',[L(7.3,.35,1.6,1.15,1.5,.1),L(9.4,.3,1.7,.85,1.4,.12),L(10,.3,1.5,.6,1.1,.1)],cuts=[('z',8.4)],inset=.12,mirror=m)
arm('hips','gold',[L(9.85,-1.75,1.75,-1.12,1.0,.35),L(10.15,-1.7,1.7,-1.1,.98,.35)],cuts=[('x',.9),('x',-.9)])
# ---- TORSO
arm('torso','frame',[L(10.1,-1.0,1.0,-.75,.75,.25),L(11.6,-1.2,1.2,-.85,.85,.25)])
for i in range(3):arm('torso','black',[L(10.3+i*.38,-1.12-.06*i,1.12+.06*i,-.95-.06*i,.85,.3),L(10.58+i*.38,-1.18-.06*i,1.18+.06*i,-1.0-.06*i,.88,.3)],bev=.05)
arm('torso','black',[L(11.4,-1.5,1.5,-1.3,1.2,.4),L(12.9,-2.35,2.35,-1.75,1.5,.5),L(14.3,-2.2,2.2,-1.35,1.5,.4),L(14.75,-1.5,1.5,-.8,1.2,.3)],cuts=[('x',.62),('x',-.62),('z',13.5)],inset=.15)
for m in(False,True):
    arm('torso','white',[L(12.35,.7,2.0,-2.02,-1.4,.12),L(13.1,.62,2.35,-2.15,-1.3,.15),L(13.9,.7,2.25,-1.7,-1.0,.15)],cuts=[(('x'),1.5)],inset=.1,mirror=m)
    for i in range(4):arm('torso','frame',[L(12.52+i*.2,.95,1.95,-2.16-i*.02,-1.9,.02),L(12.6+i*.2,.95,1.95,-2.24-i*.02,-1.9,.02)],bev=.01,mirror=m)
    arm('torso','red',[L(13.95,1.0,2.2,-1.5,.9,.12),L(14.65,.95,1.9,-1.0,.8,.12)],cuts=[('y',-.3)],inset=.1,mirror=m)
    arm('torso','gold',[L(14.5,.55,.95,-1.15,.5,.06),L(14.95,.6,.85,-.75,.4,.06)],bev=.03,mirror=m)
    cable('torso',[((-1 if m else 1)*1.0,-.7,10.4),((-1 if m else 1)*1.5,-1.3,10.7),((-1 if m else 1)*1.6,-1.3,11.3),((-1 if m else 1)*1.2,-1.0,11.8)],.09)
arm('torso','red',[L(11.7,-.42,.42,-1.65,-1.0,.12),L(12.6,-.62,.62,-2.1,-1.0,.15),L(13.5,-.5,.5,-1.95,-1.0,.12)],cuts=[('z',12.2)])
cyl('torso','frame',(-2.95,.1,13.6),(2.95,.1,13.6),.55)
# skull emblem
bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=14,radius=1);bm.transform(Matrix.Translation((0,-2.08,13.05))@Matrix.Diagonal((.40,.16,.36,1)));add('torso',bm,'gold',True)
arm('torso','gold',[L(12.6,-.17,.17,-2.24,-1.95,.04),L(12.88,-.25,.25,-2.24,-1.95,.05)],bev=.03)
for x in(-.16,.16):
    bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=1);bm.transform(Matrix.Translation((x,-2.2,13.03))@Matrix.Diagonal((.105,.07,.105,1)));add('torso',bm,'eye' if x<0 else 'black',True)
for x in(-.1,0,.1):arm('torso','black',[L(12.62,x-.02,x+.02,-2.26,-2.2,.005),L(12.76,x-.02,x+.02,-2.26,-2.2,.005)],bev=.004)
for a in(1,-1):cyl('torso','gold',(-.72*a,-2.08,12.55),(.72*a,-2.02,13.5),.055,seg=10,bev=.01)
# ---- HEAD : helm, bicorne crest, eyepatch
cyl('head','frame',(0,0,14.5),(0,0,15.3),.42)
arm('head','white',[L(15.0,-.36,.36,-.85,.3,.12),L(15.35,-.5,.5,-.95,.55,.15),L(15.75,-.55,.55,-.8,.6,.15)],bev=.03)
arm('head','black',[L(15.35,-.72,.72,-.5,.75,.18),L(16.2,-.78,.78,-.82,.85,.25),L(16.75,-.5,.5,-.55,.65,.2),L(16.95,-.2,.2,-.3,.4,.1)],cuts=[('z',16.3)],bev=.035)
arm('head','frame',[L(15.72,-.62,.62,-.9,-.3,.08),L(16.05,-.62,.62,-.9,-.3,.08)],bev=.02)
arm('head','eye',[L(15.82,.1,.52,-.97,-.8,.03),L(15.95,.06,.58,-.95,-.8,.03)],bev=.01)
arm('head','red',[L(15.6,-.6,-.06,-1.02,-.8,.06),L(15.9,-.64,-.03,-1.05,-.75,.08),L(16.12,-.55,-.1,-1.0,-.7,.06)],bev=.025)
arm('head','gold',[(Vector(p)) for p in((-.05,-.98,16.12),(.7,-.86,15.93),(.72,-.8,16.02),(-.05,-.9,16.24),(.7,-.7,15.95),(-.05,-.75,16.2))],bev=.01)
arm('head','frame',[L(15.0,-.16,.16,-1.0,-.8,.05),L(15.28,-.22,.22,-1.02,-.8,.06)],bev=.025)
for x in(-.3,.3):
    for i in range(3):arm('head','frame',[L(15.32+i*.11,x-.12,x+.12,-1.0,-.9,.01),L(15.37+i*.11,x-.12,x+.12,-1.02,-.9,.01)],bev=.006)
for m in(False,True):
    P=lambda *a:[Vector(p) for p in a]
    arm('head','black',P((0,-1.0,16.25),(0,-.8,16.85),(1.0,-.75,16.4),(1.0,-.6,16.95),(1.9,-.2,17.0),(1.75,-.15,17.35),(0,-.7,17.35),(0,-.6,16.3),(1.0,-.45,16.45)),mirror=m,bev=.03)
    arm('head','gold',P((0,-1.06,16.98),(0,-.72,17.02),(1.15,-.72,16.98),(2.0,-.16,17.22),(2.05,-.1,17.45),(1.1,-.6,17.3),(0,-.62,17.5),(0,-.84,17.45)),mirror=m,bev=.02)
    cyl('head','frame',((-1 if m else 1)*.7,.1,15.85),((-1 if m else 1)*.92,.1,15.85),.26)
    cyl('head','steel',((-1 if m else 1)*.82,.2,15.9),((-1 if m else 1)*.95,.5,17.9),.035,.012,seg=8,bev=0)
arm('head','red',[L(16.9,-.09,.09,-.7,.2,.03),L(17.2,-.08,.08,-.7,.9,.03),L(18.3,-.04,.04,-.1,.9,.02)],bev=.02)
arm('head','gold',[L(16.45,-.14,.14,-1.12,-.8,.04),L(16.85,-.2,.2,-1.1,-.7,.05)],bev=.02)
# ---- ARMS
both('arm','black',[L(12.55,3.0,4.55,-1.15,1.25,.3),L(13.6,2.7,4.95,-1.4,1.5,.35),L(14.7,2.6,4.6,-1.15,1.25,.35),L(15.15,2.9,4.1,-.75,.85,.3)],cuts=[('z',13.55),('y',.05)],inset=.15)
both('arm','red',[L(12.3,3.2,4.72,-1.0,1.1,.25),L(12.75,3.1,4.85,-1.15,1.25,.28)],cuts=[('y',.05)])
both('arm','gold',[L(14.95,2.95,4.45,-.95,1.05,.3),L(15.2,3.1,4.25,-.8,.9,.28)],cuts=[('x',3.65)])
both('arm','white',[Vector(p) for p in((4.7,-.7,13.0),(4.7,.8,13.0),(5.05,-.5,13.5),(5.05,.6,13.5),(5.35,-.2,15.4),(5.35,.3,15.4),(4.6,-.7,14.4),(4.6,.8,14.4))],cuts=[('z',14.2)])
bolts('arm',[(4.98,-.95,13.6),(4.98,1.05,13.6)],(1,0,0),.1,mir=True)
cyl('arm','frame',(3.2,.1,13.2),(3.45,.1,10.7),.42,mir=True)
both('arm','white',[L(11.2,2.95,3.95,-.5,.68,.2),L(12.6,2.75,3.95,-.6,.75,.2)],cuts=[('z',11.9)],inset=.1)
cyl('fore','frame',(2.95,.1,10.7),(3.98,.1,10.7),.46,mir=True);cyl('fore','gold',(3.95,.1,10.7),(4.08,.1,10.7),.27,mir=True)
cyl('fore','frame',(3.45,.1,10.7),(3.55,0,8),.36,mir=True)
both('fore','black',[L(8.35,2.92,4.2,-.7,.75,.2),L(9.4,2.72,4.4,-.9,.95,.25),L(10.45,2.95,4.15,-.65,.75,.2)],cuts=[('z',9.2),('y',.05)],inset=.12)
both('fore','red',[L(8.2,3.1,4.0,-.62,.65,.15),L(8.55,2.85,4.28,-.8,.85,.2)])
both('fore','white',[L(8.7,3.15,3.95,-1.08,-.7,.1),L(10.3,3.2,3.9,-1.0,-.5,.1),L(11.1,3.35,3.75,-.95,-.55,.08)],cuts=[('z',9.6)],inset=.08)
slats('fore',(3.55,.93,9.5),0,.8,.6,4,mir=True)
# hands (fists)
both('hand','frame',[L(7.15,3.15,3.95,-.42,.42,.12),L(8.0,3.2,3.9,-.42,.42,.12)],bev=.04)
for i in range(4):
    y=-.36+i*.24
    both('hand','steel',[L(6.95,3.0,3.45,y-.1,y+.1,.03),L(7.35,2.9,3.4,y-.1,y+.1,.03)],bev=.03)
    both('hand','steel',[L(6.85,3.35,4.05,y-.1,y+.1,.03),L(7.2,3.7,4.12,y-.1,y+.1,.03)],bev=.03)
both('hand','black',[L(7.3,3.85,4.18,-.45,.45,.1),L(8.0,3.85,4.1,-.42,.42,.1)],bev=.03)
# ---- BACKPACK
arm('pack','frame',[L(11.2,-1.3,1.3,1.3,2.2,.25),L(14.6,-1.6,1.6,1.3,2.4,.3)])
arm('pack','black',[L(11.0,-1.0,1.0,1.9,2.9,.25),L(13.0,-1.35,1.35,1.9,3.3,.35),L(15.2,-1.1,1.1,1.7,2.9,.3)],cuts=[('x',0),('z',13.2)],inset=.14)
arm('pack','red',[L(13.6,-.45,.45,2.9,3.5,.12),L(15.7,-.3,.3,2.2,3.1,.1)],inset=.08)
for k in(1,-1):
    bell('pack',(k*.72,2.75,11.4),(k*.12,.45,-.9),1.05)
    arm('pack','white',[L(12.0,1.35,2.2,1.6,2.9,.2),L(14.2,1.35,2.35,1.6,3.0,.25),L(14.9,1.35,1.9,1.7,2.6,.15)],cuts=[('z',13.1)],inset=.1,mirror=k<0)
    bell('pack',(k*1.78,2.35,12.1),(k*.18,.35,-.92),.72)
# wing binders: mast-like sail fins
P=lambda *a:[Vector(p) for p in a]
cyl('wing','frame',(1.3,2.5,14.0),(2.2,2.9,14.5),.3,mir=True)
both('wing','black',P((1.9,2.5,13.6),(1.9,3.2,13.6),(2.5,2.45,14.0),(2.5,3.3,13.8),(5.6,3.5,18.6),(5.5,3.9,18.4),(4.4,3.4,18.2),(1.95,2.6,15.0),(1.95,3.3,14.9),(2.05,2.5,14.4)),cuts=[((.55,0,.83),14.6),((.55,0,.83),16.3)],inset=.13)
both('wing','red',P((2.6,2.7,13.4),(2.6,3.2,13.4),(3.1,2.8,13.9),(3.1,3.25,13.9),(6.0,3.55,17.6),(5.9,3.85,17.5),(5.2,3.4,17.3),(2.7,2.7,14.1)),cuts=[((.62,0,.78),14.8)],inset=.09)
both('wing','white',P((2.0,2.55,11.6),(2.0,3.1,11.6),(2.5,2.6,13.4),(2.5,3.3,13.4),(4.4,3.2,8.6),(4.3,3.5,8.6),(3.7,3.1,8.9),(3.3,2.8,12.8),(3.3,3.3,12.8)),cuts=[((-.5,0,.86),7.5)],inset=.1)
both('wing','gold',P((5.35,3.45,18.35),(5.3,3.95,18.2),(5.75,3.5,18.7),(5.7,3.9,18.6),(6.5,3.9,20.0),(6.1,3.6,18.4)),bev=.02)
bell('wing',(3.2,3.2,13.0),(.35,.55,-.76),.68,mir=True)
# ---- CANNON on right pack
cyl('cannon','frame',(-2.3,1.6,15.2),(-2.3,2.4,15.2),.5)
arm('cannon','black',[L(14.95,-2.9,-1.75,-.4,3.2,.2),L(15.8,-2.95,-1.7,-.6,3.4,.25),L(16.2,-2.7,-1.95,-.2,2.9,.2)],cuts=[('y',1.4)],inset=.12)
arm('cannon','red',[L(15.95,-2.55,-2.1,-.5,1.2,.08),L(16.4,-2.45,-2.2,0,1.0,.06)])
for z in(15.3,15.72):
    cyl('cannon','steel',(-2.33,-.4,z),(-2.33,-4.3,z),.17);cyl('cannon','frame',(-2.33,-.5,z),(-2.33,-1.9,z),.25)
    for i in range(4):cyl('cannon','frame',(-2.33,-2.2-i*.2,z),(-2.33,-2.3-i*.2,z),.22)
    lathe('cannon','gold',(-2.33,-4.0,z),(0,-1,0),[(0,.18),(0,.27),(.5,.29),(.5,.12),(.1,.11)])
# ---- CUTLASS : curved blade with emissive edge
bx=-3.55
cyl('cutlass','frame',(bx,.55,7.35),(bx,-.75,7.35),.15);cyl('cutlass','gold',(bx,.55,7.35),(bx,.85,7.35),.24)
arm('cutlass','gold',[L(6.6,bx-.13,bx+.13,-.95,-.72,.05),L(8.0,bx-.13,bx+.13,-.95,-.72,.05)],bev=.03)
cable('cutlass',[(bx,-.85,6.65),(bx,-.6,5.9),(bx,.6,6.1),(bx,.75,7.2)],.09,'gold')
N=16
def cz(t):return 7.45+2.1*t*t
def blade(o0,o1,th0,th1,mat):
    bm=bmesh.new();R=[]
    for i in range(N+1):
        t=i/N;y=-.95-t*12.0;w=(.46+.30*math.sin(t*2.6))*(1 if t<.8 else max(.0,1-((t-.8)/.2)**2));z=cz(t)
        lo=z-.35-w*.9;hi=z+.42*(1 if t<.75 else max(0,1-(t-.75)/.25)); a=lo+(hi-lo)*o0;b=lo+(hi-lo)*o1
        R.append([bm.verts.new(p) for p in((bx-th0,y,a),(bx+th0,y,a),(bx+th1,y,b),(bx-th1,y,b))])
    for i in range(N):
        for j in range(4):bm.faces.new((R[i][j],R[i][(j+1)%4],R[i+1][(j+1)%4],R[i+1][j]))
    bm.faces.new(R[0]);bm.faces.new(R[-1][::-1]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);add('cutlass',bm,mat)
blade(.0,.16,.012,.05,'edge');blade(.16,.72,.05,.11,'steel');blade(.72,1,.13,.1,'black')
# ---- ANCHOR on left forearm
ax,ay,az=4.75,.05,8.9
arm('foreL','frame',[L(8.6,4.2,4.6,-.35,.45,.06),L(10.3,4.2,4.65,-.4,.5,.08)])
cyl('anchor','steel',(ax,ay,10.6),(ax,ay,7.3),.14);cyl('anchor','gold',(ax,ay-.75,10.05),(ax,ay+.75,10.05),.1)
lathe('anchor','steel',(ax,ay-.06,10.85),(0,1,0),[(0,.2),(0,.32),(.12,.32),(.12,.2),(0,.2)])
for k in(1,-1):
    cable('anchor',[(ax,ay,7.35),(ax,ay+k*.7,7.3),(ax,ay+k*1.25,7.7),(ax,ay+k*1.4,8.4)],.15,'steel')
    arm('anchor','gold',P((ax-.08,ay+k*1.15,8.2),(ax+.08,ay+k*1.15,8.2),(ax-.3,ay+k*1.55,8.15),(ax+.3,ay+k*1.55,8.15),(ax,ay+k*1.55,9.1)),bev=.02)
# ===== assemble
objs={}
for n,(p,pos) in NODES.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts[n]:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[n][0]
    if len(parts[n])>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;o.name=n;o.data.transform(Matrix.Translation(-Vector(pos)));o.location=pos;objs[n]=o
print('TRIS',sum(len(p.vertices)-2 for o in objs.values() for p in o.data.polygons))
# ===== shading: painted metal with bevel wear, grime, chips
def shader(m,name,bake):
    col,rough,metal=MC[name];m.use_nodes=True;nt=m.node_tree;N_=nt.nodes;N_.clear();Lk=nt.links.new
    o=N_.new('ShaderNodeOutputMaterial');b=N_.new('ShaderNodeBsdfPrincipled');Lk(b.outputs[0],o.inputs[0]);b.name='B'
    def mth(op,a,c=None,cl=False):
        x=N_.new('ShaderNodeMath');x.operation=op;x.use_clamp=cl
        for i,v in enumerate((a,c)):
            if v is None:continue
            if isinstance(v,(int,float)):x.inputs[i].default_value=v
            else:Lk(v,x.inputs[i])
        return x.outputs[0]
    def noi(s,d=6):
        t=N_.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=s;t.inputs['Detail'].default_value=d;t.inputs['Roughness'].default_value=.65;Lk(geo.outputs['Position'],t.inputs['Vector']);return t.outputs[0]
    def mr(v,a,c,d,e):
        x=N_.new('ShaderNodeMapRange')
        for i,q in enumerate((a,c,d,e)):x.inputs[i+1].default_value=q
        Lk(v,x.inputs[0]);return x.outputs[0]
    def mix(f,a,c):
        x=N_.new('ShaderNodeMix');x.data_type='RGBA';Lk(f,x.inputs[0]) if not isinstance(f,float) else setattr(x.inputs[0],'default_value',f)
        for s,v in((x.inputs[6],a),(x.inputs[7],c)):
            if isinstance(v,tuple):s.default_value=(*v,1)
            else:Lk(v,s)
        return x.outputs[2]
    geo=N_.new('ShaderNodeNewGeometry')
    bv=N_.new('ShaderNodeBevel');bv.samples=8;bv.inputs['Radius'].default_value=.05
    if name in('eye','jet','edge'):
        b.inputs['Base Color'].default_value=(*col,1);b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=6;m['em']=col
        return
    dt=N_.new('ShaderNodeVectorMath');dt.operation='DOT_PRODUCT';Lk(bv.outputs[0],dt.inputs[0]);Lk(geo.outputs['True Normal'],dt.inputs[1])
    edge=mr(dt.outputs['Value'],.995,.90,0,1)
    chips=mth('MULTIPLY',edge,mr(noi(2.2),.42,.6,0,1),True); chips=mth('MAXIMUM',chips,mr(noi(5.5,9),.70,.73,0,.8))
    ao=N_.new('ShaderNodeAmbientOcclusion');ao.samples=8;ao.inputs['Distance'].default_value=.6
    dirt=mth('MULTIPLY',mr(ao.outputs['AO'],.75,.25,0,1),mr(noi(1.1),.3,.65,.35,1),True)
    strk=N_.new('ShaderNodeTexNoise');mp=N_.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(7,7,.5);Lk(geo.outputs['Position'],mp.inputs[0]);Lk(mp.outputs[0],strk.inputs['Vector']);strk.inputs['Detail'].default_value=5
    s=mr(strk.outputs[0],.5,.78,0,.55); var=mr(noi(.5,3),.3,.7,.82,1.15)
    vm=N_.new('ShaderNodeVectorMath');vm.operation='SCALE';vm.inputs[0].default_value=col;Lk(var,vm.inputs['Scale'])
    c=mix(s,vm.outputs[0],tuple(x*.45+.012 for x in col)); c=mix(dirt,c,(.018,.014,.011))
    painted=name in('black','white','red')
    if painted:c=mix(chips,c,(.30,.29,.28))
    Lk(c,b.inputs['Base Color'])
    r=mth('ADD',mth('ADD',mth('MULTIPLY',mr(noi(3),.3,.7,-.12,.16),1),rough),mth('MULTIPLY',dirt,.35),True)
    if painted:r=mth('SUBTRACT',r,mth('MULTIPLY',chips,.1))
    Lk(r,b.inputs['Roughness'])
    if painted:Lk(mth('MAXIMUM',mth('MULTIPLY',chips,.95),metal),b.inputs['Metallic'])
    else:b.inputs['Metallic'].default_value=metal
    Lk(bv.outputs[0],b.inputs['Normal'])
for n,m in mats.items():shader(m,n,mode=='bake')
def gpu():
    sc.render.engine='CYCLES'
    try:
        pr=bpy.context.preferences.addons['cycles'].preferences;pr.compute_device_type='METAL';pr.get_devices();[setattr(d,'use',True) for d in pr.devices];sc.cycles.device='GPU'
    except Exception as e:print(e)
gpu()
def look(cam,loc,tgt):cam.location=loc;cam.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
if mode=='preview':
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));sc.collection.objects.link(cam);sc.camera=cam;cam.data.lens=50
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;e=w.node_tree.nodes.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load('/private/tmp/claude-502/s/332955972489/scratchpad/ph/sky_1k.hdr');w.node_tree.links.new(e.outputs[0],w.node_tree.nodes['Background'].inputs[0]);w.node_tree.nodes['Background'].inputs[1].default_value=1.6
    sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));sun.data.energy=3.5;sun.data.color=(1,.8,.6);sun.rotation_euler=(.9,.1,-.7);sc.collection.objects.link(sun)
    sc.cycles.samples=40;sc.cycles.use_denoising=True;sc.render.resolution_x=800;sc.render.resolution_y=950;sc.view_settings.look='AgX - Medium High Contrast' if 'AgX' in sc.view_settings.view_transform else 'None'
    for n,l,t in(('f',(-13,-27,9),(0,0,10)),('b',(15,27,16),(0,0,10.5)),('h',(3.5,-9,16.5),(0,0,14.8))):
        look(cam,l,t);sc.render.filepath=f'{out}/mech_{n}.png';bpy.ops.render.render(write_still=True)
else:
    # one UV atlas over all nodes
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs.values():
        if not o.data.uv_layers:o.data.uv_layers.new(name='UVMap')
        o.select_set(True)
    bpy.context.view_layer.objects.active=objs['torso'];bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0012);bpy.ops.object.mode_set(mode='OBJECT')
    sc.cycles.samples=16;sc.render.bake.margin=4;sc.render.bake.use_clear=False
    SZ=4096
    def run(tag,typ,srgb):
        im=bpy.data.images.new(tag,SZ,SZ);im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'
        for m in mats.values():
            t=m.node_tree.nodes.get('BK') or m.node_tree.nodes.new('ShaderNodeTexImage');t.name='BK';t.image=im;m.node_tree.nodes.active=t
        bpy.ops.object.bake(type=typ);im.filepath_raw=f'{out}/mech_{tag}.png';im.file_format='PNG';im.save();print('baked',tag,flush=True)
    run('n','NORMAL',False);run('ao','AO',False)
    # route channels through emission
    for ch in('d','rm'):
        for n,m in mats.items():
            nt=m.node_tree;b=nt.nodes['B'];o=next(x for x in nt.nodes if x.type=='OUTPUT_MATERIAL');e=nt.nodes.get('EM') or nt.nodes.new('ShaderNodeEmission');e.name='EM'
            if ch=='d':
                s=b.inputs['Base Color']
                if s.is_linked:nt.links.new(s.links[0].from_socket,e.inputs[0])
                else:e.inputs[0].default_value=s.default_value
            else:
                c=nt.nodes.new('ShaderNodeCombineXYZ')
                for i,k in((1,'Roughness'),(2,'Metallic')):
                    s=b.inputs[k]
                    if s.is_linked:nt.links.new(s.links[0].from_socket,c.inputs[i])
                    else:c.inputs[i].default_value=s.default_value
                c.inputs[0].default_value=1 if n in('eye','jet','edge') else 0   # R = emissive mask
                for l in list(e.inputs[0].links):nt.links.remove(l)
                nt.links.new(c.outputs[0],e.inputs[0])
            nt.links.new(e.outputs[0],o.inputs[0])
        run(ch,'EMIT',ch=='d')
    for n,(p,pos) in NODES.items():
        o=objs[n];o.data.materials.clear()
        if p:o.parent=objs[p];o.matrix_parent_inverse=Matrix();o.location=Vector(pos)-Vector(NODES[p][1])
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f'{out}/mech.glb',export_materials='NONE',use_selection=True,export_animations=False,export_tangents=False)
print('DONE')
