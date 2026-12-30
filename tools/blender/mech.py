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
NODES.update({'cutlass':('handR',(-3.55,0,7.5)),'cannon':('pack',(-2.3,2.0,15.3)),'hook':('foreL',(4.74,.1,8.9)),**{f'claw{i}':('hook',(4.74+.42*math.cos(math.pi*(.25+.5*i)),.1+.42*math.sin(math.pi*(.25+.5*i)),8.8)) for i in range(4)}})
MC={'black':((.030,.037,.082),.33,.55),'white':((.74,.75,.77),.3,.12),'red':((.33,.012,.022),.3,.35),'gold':((.72,.42,.11),.3,1),'frame':((.085,.09,.1),.45,.9),'steel':((.42,.43,.45),.32,1),'eye':((.1,1,.75),.3,0),'jet':((1,.42,.1),.4,0),'edge':((.15,1,.8),.3,0)}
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
# ---- sleek shells
def loft(node,mat,secs,cuts=(),glow=(),bev=.03,sub=4,mirror=False,gap=.018,sharp=.5):
    """Shell swept through cross-sections (equal-length point lists), curved along its length and creased round it.
    cuts: (axis, value) seams; glow: seams lit from inside."""
    secs=[[Vector((-p[0],p[1],p[2])) if mirror else Vector(p) for p in s] for s in secs];R=[];m=len(secs)
    for i in range(m-1):
        a,b,c,d=secs[max(i-1,0)],secs[i],secs[i+1],secs[min(i+2,m-1)]
        for k in range(sub+(i==m-2)):
            t=k/sub;R.append([.5*((2*q)+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t**3) for p,q,r,s in zip(a,b,c,d)])
    bm=bmesh.new();V=[[bm.verts.new(p) for p in r] for r in R];n=len(V[0])
    for i in range(len(V)-1):
        for j in range(n):bm.faces.new((V[i][j],V[i][(j+1)%n],V[i+1][(j+1)%n],V[i+1][j]))
    for r in(V[0],V[-1]):
        c=bm.verts.new(sum((v.co for v in r),Vector())/n)
        for j in range(n):bm.faces.new((r[j],r[(j+1)%n],c))
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    def side(b,co,no):
        bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=co,plane_no=no,clear_inner=True);e=[x for x in b.edges if x.is_boundary]
        if e:bmesh.ops.holes_fill(b,edges=e)
    ch=[bm]
    for lit,(ax,val) in[(0,c) for c in cuts]+[(1,c) for c in glow]:
        N=Vector((ax=='x',ax=='y',ax=='z')) if isinstance(ax,str) else Vector(ax).normalized()
        if mirror:N=Vector((-N.x,N.y,N.z));val=-val if ax=='x' else val
        if ax=='x' and mirror:N=Vector((1,0,0))
        g=gap*(1.5 if lit else 1);nx=[]
        for b0 in ch:
            if lit:
                b=b0.copy();side(b,N*val-N*g*1.2,N);
                if b.faces:side(b,N*val+N*g*1.2,-N)
                if len(b.faces)>3:
                    c=sum((v.co for v in b.verts),Vector())/len(b.verts)
                    for v in b.verts:
                        o=v.co-c;h=o-N*o.dot(N);v.co-=h*min(.3,.035/max(h.length,.05))
                    bmesh.ops.recalc_face_normals(b,faces=b.faces);add(node,b,'edge')
                else:b.free()
            for sg in(1,-1):
                b=b0.copy();side(b,N*val+N*sg*g,N*sg)
                if len(b.faces)>3:nx.append(b)
                else:b.free()
            b0.free()
        ch=nx
    for b in ch:
        bmesh.ops.recalc_face_normals(b,faces=b.faces)
        if bev:bmesh.ops.bevel(b,geom=[e for e in b.edges if e.calc_face_angle(0)>sharp],offset=bev,segments=2,profile=.6,affect='EDGES',clamp_overlap=True)
        o=add(node,b,mat,True);o.data.set_sharp_from_angle(angle=.45)
def lofts(node,mat,secs,**k):
    loft(node+'L',mat,secs,**k);loft(node+'R',mat,secs,mirror=True,**k)
def S(z,cx,cy,w,f,b,fz=0,bz=0,sz=0):
    """closed section: keel in front, chined sides. fz/bz/sz raise the front, back and sides, which slants the ends"""
    P=[(0,-f,fz),(.58*w,-.68*f,fz*.6+sz*.4),(w,-.08*f,sz),(.68*w,.66*b,bz*.6+sz*.4),(0,b,bz),(-.68*w,.66*b,bz*.6+sz*.4),(-w,-.08*f,sz),(-.58*w,-.68*f,fz*.6+sz*.4)]
    return [(cx+x,cy+y,z+q) for x,y,q in P]
def A(z,cx,cy,w,f,t=.12,fz=0,sz=0,y1=.1):
    """open plate wrapped round the front of a limb, t thick"""
    o=[(-w,y1,sz),(-.62*w,-.66*f,(fz+sz)/2),(0,-f,fz),(.62*w,-.66*f,(fz+sz)/2),(w,y1,sz)];i=[(x*(1-t/w),y+t if j in(1,2,3) else y,q) for j,(x,y,q) in enumerate(o)][::-1]
    return [(cx+x,cy+y,z+q) for x,y,q in o+i]
def fin(node,mat,out,th=.1,mid=.6,bev=.02,**k):
    """blade: convex outline swelling to a ridge plateau in the middle"""
    o=[Vector(p) for p in out];c=sum(o,Vector())/len(o);n=Vector()
    for i in range(len(o)):n+=(o[i]-c).cross(o[(i+1)%len(o)]-c)
    n.normalize();arm(node,mat,o+[c+(p-c)*mid+n*s*th for p in o for s in(1,-1)],bev=bev,**k)
def fins(node,mat,out,**k):
    fin(node+'L',mat,out,**k);fin(node+'R',mat,out,mirror=True,**k)
P=lambda *a:[Vector(p) for p in a]
# ---- FEET: pointed, on a heel
both('foot','frame',P((1.35,-1.5,0),(1.95,-1.5,0),(1.65,-2.3,.02),(1.28,.35,0),(2.02,.35,0),(1.4,-1.2,.42),(1.9,-1.2,.42),(1.35,.3,.55),(1.95,.3,.55)))
both('foot','white',P((1.65,-2.85,.14),(1.2,-1.0,.26),(2.1,-1.0,.26),(1.65,-1.5,.78),(1.36,-.55,1.12),(1.94,-.55,1.12),(1.24,-.35,.4),(2.06,-.35,.4)),cuts=[((0,.8,.6),-.42)],bev=.035)
fins('foot','black',P((1.65,-1.75,.82),(1.42,-.85,1.12),(1.52,-.3,1.72),(1.78,-.3,1.72),(1.88,-.85,1.12)),th=.08)
fins('foot','edge',P((1.62,-1.72,.86),(1.62,-.75,1.3),(1.68,-.75,1.3),(1.68,-1.72,.86)),th=.03)
both('foot','black',P((1.3,.1,.35),(2.0,.1,.35),(1.4,.3,1.35),(1.9,.3,1.35),(1.6,1.55,.02),(1.7,1.55,.02),(1.62,1.0,.7),(1.68,1.0,.7)),bev=.03)
fins('foot','white',P((2.12,-.55,.55),(2.18,.55,.5),(2.42,1.15,1.95),(2.3,.35,1.75),(2.16,-.35,1.25)),th=.06)
cyl('foot','frame',(1.3,.05,1.35),(2.02,.05,1.35),.36,mir=True);cyl('foot','gold',(2.0,.05,1.35),(2.1,.05,1.35),.17,mir=True)
# ---- SHINS: thin ankle, long keel, calf high up
cyl('shin','frame',(1.64,.05,1.4),(1.47,0,5.4),.3,mir=True)
lofts('shin','black',[S(1.75,1.64,.08,.36,.42,.42,sz=.1),S(2.6,1.62,.1,.5,.56,.62),S(3.9,1.57,.12,.74,.74,.98),S(4.7,1.52,.1,.68,.7,.86),S(5.15,1.49,.05,.5,.5,.55,bz=.25)],cuts=[('z',2.5)],glow=[((0,.35,.94),3.75)])
lofts('shin','white',[A(1.62,1.64,-.02,.42,.52,.1,fz=-.25,sz=.35),A(2.7,1.62,-.04,.6,.72,.1),A(3.9,1.57,-.05,.86,.94,.12),A(4.75,1.52,-.08,.76,.92,.12),A(5.3,1.49,-.1,.42,.8,.1,fz=.35,sz=-.35)],cuts=[((0,-.4,.92),3.05)])
lofts('shin','edge',[A(2.95,1.62,-.09,.05,.72,.02,y1=-.6),A(4.55,1.53,-.1,.05,.94,.02,y1=-.8)],bev=0)
fins('shin','white',P((2.36,.0,3.1),(2.44,.75,3.7),(2.36,1.35,5.6),(2.24,.55,5.0),(2.3,.0,4.3)),th=.07)
fins('shin','red',P((2.42,.42,3.55),(2.44,.72,3.72),(2.39,1.18,5.0),(2.36,.66,4.5)),th=.09,bev=.012)
fins('shin','white',P((1.5,.82,5.6),(1.05,.72,5.15),(1.0,.98,4.3),(1.35,1.15,3.75),(1.56,1.12,4.4)),th=.07)
fins('shin','white',P((1.56,.82,5.6),(1.98,.72,5.15),(2.1,.98,4.3),(1.85,1.15,3.75),(1.6,1.12,4.4)),th=.07)
bell('shin',(1.68,1.0,2.9),(0,.75,-.65),.44,mir=True);both('shin','black',[L(2.75,1.4,1.95,.4,1.0,.12),L(3.7,1.35,1.9,.5,1.25,.12)])
cyl('shin','frame',(1.0,0,5.5),(1.98,0,5.5),.4,mir=True);cyl('shin','gold',(1.96,0,5.5),(2.06,0,5.5),.2,mir=True)
fins('shin','white',P((1.5,-.95,4.75),(1.12,-.62,5.35),(1.22,-.62,6.05),(1.5,-1.0,6.75),(1.78,-.62,6.05),(1.88,-.62,5.35)),th=.17,mid=.45,bev=.03)
fins('shin','edge',P((1.5,-.98,5.4),(1.5,-1.0,6.1),(1.5,-.7,6.1),(1.5,-.7,5.4)),th=.05,bev=0)
# ---- THIGHS: long taper
cyl('thigh','frame',(1.45,0,5.6),(1.18,0,9),.34,mir=True);cyl('thigh','frame',(.55,0,9),(1.8,0,9),.45,mir=True)
lofts('thigh','black',[S(5.95,1.44,.05,.46,.42,.5,bz=.2),S(6.8,1.36,.08,.66,.62,.72),S(8.0,1.25,.08,.82,.76,.84),S(9.15,1.15,.05,.66,.66,.7,sz=.2)],cuts=[('z',6.6)],glow=[((.25,.2,.95),7.62)])
lofts('thigh','white',[A(6.05,1.46,-.02,.5,.62,.1,fz=.5,sz=0,y1=.2),A(6.9,1.39,-.03,.78,.8,.12,y1=.25),A(8.0,1.3,-.03,.96,.96,.12,y1=.3),A(8.75,1.24,-.02,.88,.9,.12,y1=.3),A(9.3,1.2,.0,.62,.7,.1,fz=-.5,sz=.3,y1=.2)],cuts=[((.35,-.3,.9),8.05)])
fins('thigh','white',P((2.26,-.35,7.0),(2.34,.35,7.0),(2.42,.75,8.9),(2.3,.1,9.45),(2.2,-.5,8.5)),th=.09)
fins('thigh','red',P((2.35,.1,7.45),(2.38,.3,7.45),(2.43,.5,8.6),(2.36,.1,8.8)),th=.1,bev=.012)
fins('thigh','white',P((1.2,.88,9.0),(.72,.72,8.6),(.85,.86,7.6),(1.32,.86,6.75),(1.8,.8,7.7),(1.72,.72,8.7)),th=.08,cuts=[('x',1.26)])
# ---- HIPS
loft('hips','frame',[S(8.6,0,0,.5,.5,.5),S(9.4,0,0,.85,.65,.65),S(10.5,0,0,.72,.6,.6)])
loft('hips','black',[S(8.0,0,-.1,.16,.42,.3),S(8.8,0,-.05,.42,.78,.62),S(9.6,0,0,.98,.86,.82,sz=.25),S(10.05,0,0,.92,.7,.72,sz=.35)],bev=.035)
fin('hips','white',P((0,-.62,7.55),(-.34,-.95,9.0),(-.5,-.9,9.85),(0,-1.05,9.6),(.5,-.9,9.85),(.34,-.95,9.0)),th=.1,mid=.5)
fin('hips','edge',P((0,-1.0,8.5),(0,-1.06,9.3),(0,-.8,9.3),(0,-.8,8.5)),th=.04,bev=0)
for m in(False,True):
    fin('hips','white',P((.62,-1.0,9.85),(1.5,-1.0,9.95),(1.72,-1.12,8.9),(1.28,-1.3,7.3),(.78,-1.12,8.6)),th=.08,mirror=m,cuts=[((.3,0,.95),8.95)])
    fin('hips','black',P((1.5,-.85,10.05),(2.0,-.2,10.15),(2.55,-.15,8.6),(2.62,.1,6.9),(2.3,-.75,8.3)),th=.09,mirror=m)
    fin('hips','white',P((1.7,.0,10.2),(2.0,.75,10.1),(2.75,1.0,8.4),(3.05,1.15,6.5),(2.7,.2,8.0)),th=.09,mirror=m,cuts=[((.35,0,.94),8.35)])
    fin('hips','red',P((2.7,.75,8.0),(2.82,.95,7.8),(3.08,1.17,6.45),(2.8,.6,7.6)),th=.1,bev=.012,mirror=m)
    fin('hips','black',P((.35,.8,10.0),(1.25,.75,10.0),(1.5,1.15,8.7),(1.15,1.45,7.4),(.45,1.2,8.6)),th=.08,mirror=m)
arm('hips','gold',[L(10.02,-.95,.95,-.72,.72,.35),L(10.12,-.93,.93,-.7,.7,.35)],bev=.02)
# ---- TORSO: wasp waist, keeled chest
loft('torso','frame',[S(10.0,0,0,.7,.55,.6),S(10.9,0,0,.62,.52,.58),S(11.8,0,0,.95,.8,.8),S(12.4,0,0,1.3,1.0,1.0)])
for i in range(4):
    z=10.32+i*.36;w=(.7,.68,.78,.95)[i];loft('torso','black',[S(z,0,-.03,w,.64+.05*i,.66,fz=-.16,sz=.1),S(z+.28,0,-.03,w*1.05,.7+.06*i,.68,fz=-.16,sz=.1)],sub=1,bev=.03)
for m in(False,True):
    fin('torso','white',P((.62,-.72,10.35),(.5,-1.02,11.3),(.95,-1.12,12.1),(1.55,-.6,12.2),(1.02,-.3,11.0)),th=.08,mirror=m)
    cyl('torso','steel',((-1 if m else 1)*.55,.55,10.3),((-1 if m else 1)*1.0,.6,12.2),.09)
loft('torso','black',[S(11.75,0,0,1.0,.98,.85,fz=-.3,sz=.35),S(12.6,0,0,1.72,1.5,1.2),S(13.5,0,.05,2.2,1.5,1.4),S(14.25,0,.1,1.85,1.05,1.3),S(14.75,0,.1,1.0,.6,.95,sz=-.1)],bev=.04)
for m in(False,True):
    # breastplate: a long swept wedge from sternum to shoulder
    arm('torso','white',P((.16,-1.62,12.05),(.3,-2.12,12.75),(.42,-1.92,13.45),(.62,-1.2,14.35),(1.5,-1.75,12.75),(2.42,-1.05,13.45),(2.35,-.75,14.05),(1.5,-.8,14.5),(1.3,-1.25,12.2),(.5,-1.2,12.3),(1.6,-.8,12.8)),cuts=[((.62,.2,-.76),-9.35),((.75,-.1,.65),9.55)],bev=.04,mirror=m)
    fin('torso','edge',P((.95,-1.86,12.68),(1.0,-1.86,12.72),(1.95,-1.42,13.42),(1.9,-1.42,13.42)),th=.04,bev=0,mirror=m)
    fin('torso','red',P((.5,-1.35,14.15),(1.3,-1.2,14.35),(2.3,-.2,14.75),(2.0,.7,14.85),(1.0,-.1,14.95)),th=.09,mirror=m)
    fin('torso','white',P((.55,-.75,14.5),(1.25,-.55,14.75),(1.45,.75,15.75),(1.05,.85,15.5),(.7,.1,14.8)),th=.08,mirror=m)
    arm('torso','frame',P((1.55,-1.35,12.2),(2.1,-.9,12.7),(2.0,.2,12.5),(1.3,.2,11.9),(1.35,-1.1,11.95),(1.9,-.6,12.9)),mirror=m,bev=.03)
    for i in range(3):fin('torso','black',P((1.55+i*.14,-1.25+i*.12,12.05+i*.2),(1.95+i*.1,-.8+i*.1,12.3+i*.2),(1.95+i*.1,-.1,12.2+i*.2),(1.5+i*.14,-.1,11.95+i*.2)),th=.035,bev=.01,mirror=m)
# core in the keel, brass-ringed
fin('torso','frame',P((0,-1.75,11.95),(-.3,-1.98,12.7),(0,-1.98,13.55),(.3,-1.98,12.7)),th=.14)
fin('torso','gold',P((0,-1.95,12.2),(-.21,-2.1,12.75),(0,-2.05,13.35),(.21,-2.1,12.75)),th=.05,mid=.85,bev=.01)
fin('torso','edge',P((0,-2.02,12.36),(-.13,-2.14,12.76),(0,-2.1,13.2),(.13,-2.14,12.76)),th=.07,mid=.5,bev=0)
cyl('torso','frame',(-2.85,.1,13.6),(2.85,.1,13.6),.44)
# ---- HEAD: small, swept back; the crest keeps the line of a captain's hat
cyl('head','frame',(0,.05,14.4),(0,.05,15.3),.32)
loft('head','black',[S(15.05,0,.05,.3,.42,.4,fz=-.12),S(15.5,0,.08,.5,.62,.62),S(15.95,0,.12,.54,.64,.72),S(16.35,0,.2,.38,.45,.62,bz=.15)],bev=.02)
arm('head','white',P((0,-.92,14.78),(-.12,-.82,14.85),(.12,-.82,14.85),(-.33,-.55,15.35),(.33,-.55,15.35),(-.26,-.74,15.52),(.26,-.74,15.52),(0,-.95,15.42),(-.26,-.2,15.2),(.26,-.2,15.2)),bev=.02,cuts=[((0,-.3,.95),14.86)])
for x in(-.17,.17):
    for i in range(2):arm('head','frame',[L(15.2+i*.13,x-.055,x+.055,-.9,-.7,.01),L(15.26+i*.13,x-.065,x+.065,-.9,-.7,.01)],bev=.005)
for m in(False,True):
    fin('head','white',P((.3,-.62,15.05),(.52,-.4,15.5),(.66,.35,15.95),(.6,.5,15.5),(.42,.0,15.0)),th=.05,mirror=m,bev=.015)
    arm('head','frame',P((.02,-.72,15.6),(.02,-.72,15.88),(.56,-.38,15.68),(.56,-.38,15.92),(.02,-.4,15.6),(.5,-.1,15.9)),mirror=m,bev=.01)
    arm('head','eye',P((.07,-.76,15.66),(.07,-.76,15.76),(.5,-.47,15.74),(.52,-.45,15.86),(.07,-.68,15.7),(.48,-.38,15.8)) if m is False else P((.12,-.75,15.68),(.12,-.75,15.74),(.36,-.59,15.72),(.38,-.57,15.79),(.12,-.66,15.7),(.34,-.5,15.75)),mirror=m,bev=0)
    # brow blades: hat brim swept to a point behind each ear
    fin('head','white',P((0,-1.0,15.86),(.45,-.72,16.0),(.98,.25,16.62),(1.12,1.05,17.05),(.55,.25,16.7),(0,-.62,16.4)),th=.06,mid=.5,mirror=m,bev=.015)
    fin('head','gold',P((0,-1.03,15.9),(.45,-.76,16.03),(1.0,.22,16.64),(.42,-.7,16.12),(0,-.97,16.0)),th=.02,mirror=m,bev=0)
    cyl('head','frame',((-1 if m else 1)*.46,.15,15.72),((-1 if m else 1)*.7,.15,15.72),.18);cyl('head','edge',((-1 if m else 1)*.69,.15,15.72),((-1 if m else 1)*.715,.15,15.72),.09,bev=0)
fin('head','red',P((0,-.92,16.12),(0,-.45,16.72),(0,.75,17.6),(0,1.35,17.75),(0,.55,16.75),(0,-.2,16.3)),th=.07,bev=.015)
fin('head','black',P((0,.4,15.7),(0,.6,16.6),(0,1.25,16.9),(0,.95,15.9)),th=.16)
# ---- ARMS: slim, under layered shoulder blades
cyl('arm','frame',(3.05,.1,13.4),(3.45,.1,10.7),.3,mir=True);cyl('arm','frame',(2.6,.1,13.6),(3.6,.1,13.6),.55,mir=True)
lofts('arm','black',[S(11.05,3.42,.1,.36,.36,.38),S(11.9,3.36,.1,.5,.48,.52),S(13.0,3.25,.1,.5,.5,.52)],glow=[('z',11.62)])
lofts('arm','white',[A(11.0,3.44,.05,.42,.46,.09,fz=-.2,sz=.25,y1=.15),A(12.0,3.38,.05,.6,.62,.1,y1=.15),A(12.9,3.28,.05,.56,.58,.1,y1=.15)])
lofts('arm','black',[S(12.55,3.45,.1,.62,.85,.85,sz=.2),S(13.3,3.45,.1,.95,1.12,1.15),S(14.2,3.4,.12,.92,1.05,1.12),S(14.75,3.3,.15,.5,.62,.75)],bev=.04)
# three overlapping plates, each longer than the one under it
both('arm','white',P((2.95,-1.0,14.75),(3.0,1.1,14.95),(3.55,-1.25,14.7),(3.65,1.45,15.05),(4.55,-1.02,13.9),(4.75,1.2,14.2),(4.72,-.55,12.9),(4.95,.8,12.75),(4.6,.2,12.35),(3.3,-.6,14.3),(4.2,-.7,13.3),(4.2,.8,13.2)),cuts=[((.5,-.12,.86),14.35),((.35,.93,-.1),.35)],bev=.045)
fins('arm','white',P((3.3,-1.15,14.55),(4.2,-1.35,13.9),(4.35,-1.15,12.7),(3.85,-.95,11.95),(3.45,-1.1,13.2)),th=.08)
fins('arm','white',P((3.0,1.05,14.7),(3.9,1.4,14.3),(4.4,1.25,13.1),(3.8,1.05,12.2),(3.2,1.2,13.3)),th=.08,cuts=[((.35,0,.94),13.9)])
fins('arm','red',P((4.86,-.35,13.7),(4.95,.75,13.8),(5.05,.75,12.6),(4.9,.15,12.1),(4.82,-.2,12.7)),th=.06,bev=.012)
fins('arm','white',P((4.0,.6,14.9),(4.45,1.5,14.6),(4.95,2.6,16.7),(4.75,2.35,16.9),(4.0,1.15,15.45)),th=.08,cuts=[((.2,.5,.84),14.75)])
fins('arm','edge',P((4.28,-1.24,13.55),(4.33,-1.24,13.5),(4.32,-1.24,12.85),(4.27,-1.24,12.85)),th=.05,bev=0)
fins('arm','gold',P((3.0,-1.05,14.72),(3.55,-1.3,14.66),(4.55,-1.07,13.86),(4.52,-1.07,13.78),(3.52,-1.3,14.58)),th=.025,bev=0)
# ---- FOREARMS
cyl('fore','frame',(3.02,.1,10.7),(3.9,.1,10.7),.36,mir=True);cyl('fore','gold',(3.88,.1,10.7),(3.97,.1,10.7),.18,mir=True);cyl('fore','frame',(3.45,.1,10.7),(3.55,0,8),.27,mir=True)
lofts('fore','black',[S(8.15,3.55,.0,.36,.36,.36),S(8.9,3.55,.03,.46,.46,.5),S(9.8,3.53,.08,.62,.62,.72),S(10.4,3.5,.1,.5,.5,.62,bz=.3)],glow=[((0,-.3,.95),9.0)])
lofts('fore','white',[A(8.05,3.56,-.04,.42,.46,.09,fz=-.15,sz=.2,y1=.2),A(9.0,3.56,-.02,.6,.64,.1,y1=.25),A(9.9,3.54,.0,.78,.82,.11,y1=.3),A(10.6,3.5,-.02,.5,.72,.1,fz=.55,sz=-.1,y1=.2)],cuts=[((0,.4,.92),9.45)])
fins('fore','white',P((3.5,.5,8.6),(3.5,.75,9.4),(3.5,1.55,11.3),(3.5,1.95,12.3),(3.5,1.05,11.0),(3.5,.55,9.9)),th=.13,mid=.5)
fins('fore','white',P((3.2,.66,10.6),(3.02,.6,9.7),(3.3,.55,8.7),(3.8,.55,8.7),(4.06,.6,9.7),(3.85,.66,10.6)),th=.07)
fins('fore','red',P((3.5,1.0,10.1),(3.5,1.6,11.4),(3.5,1.95,12.3),(3.5,1.35,11.35)),th=.12,mid=.5,bev=.012)
# hands
both('hand','frame',[L(7.2,3.25,3.88,-.36,.36,.12),L(8.05,3.3,3.8,-.34,.34,.12)],bev=.04)
for i in range(4):
    y=-.31+i*.205
    both('hand','black',[L(6.98,3.08,3.45,y-.085,y+.085,.03),L(7.35,3.0,3.42,y-.085,y+.085,.03)],bev=.025);both('hand','steel',[L(6.9,3.38,3.95,y-.085,y+.085,.03),L(7.2,3.65,4.0,y-.085,y+.085,.03)],bev=.025)
fins('hand','white',P((3.93,-.36,7.25),(3.95,.36,7.25),(3.92,.36,8.05),(3.95,0,8.35),(3.92,-.36,8.05)),th=.07)
# ---- BACKPACK
loft('pack','frame',[S(11.3,0,1.6,.75,.35,.7),S(12.8,0,1.7,1.25,.5,.9),S(14.6,0,1.7,1.1,.5,.7)])
loft('pack','black',[S(11.1,0,2.2,.62,.4,.55),S(12.4,0,2.25,1.05,.6,.85),S(13.9,0,2.2,1.15,.6,.85),S(15.1,0,2.0,.6,.4,.6,bz=.4)],glow=[((0,.3,.95),13.55)])
for m in(False,True):
    fin('pack','white',P((.1,2.98,12.6),(.16,2.86,14.9),(.62,2.55,15.9),(1.12,2.1,15.2),(1.0,2.5,13.6),(.5,2.95,12.7)),th=.09,mirror=m,cuts=[((.3,0,.95),14.2)])
    fin('pack','white',P((.08,2.9,11.55),(.1,3.12,12.5),(.55,3.05,12.62),(1.02,2.6,13.35),(.85,2.7,12.3)),th=.08,mirror=m)
    fin('pack','black',P((.62,2.55,15.2),(1.0,2.35,15.4),(1.35,2.9,17.0),(1.2,2.85,16.9)),th=.08,mirror=m)
arm('pack','edge',P((-.05,2.9,12.5),(.05,2.9,12.5),(-.05,3.02,12.5),(.05,3.02,12.5),(-.05,2.7,14.9),(.05,2.7,14.9),(-.05,2.88,14.8),(.05,2.88,14.8)),bev=0)
for k in(1,-1):fin('pack','red',P((k*.66,3.0,13.0),(k*.95,2.72,13.6),(k*1.04,2.42,14.7),(k*.8,2.8,13.9)),th=.07,bev=.01)
for k in(1,-1):
    bell('pack',(k*.72,2.75,11.4),(k*.12,.45,-.9),.82);bell('pack',(k*1.78,2.35,12.1),(k*.18,.35,-.92),.56)
    loft('pack','white',[S(12.05,1.62,2.3,.34,.4,.42,sz=.1),S(13.2,1.58,2.3,.5,.55,.6),S(14.6,1.45,2.2,.28,.35,.4,bz=.3)],mirror=k<0,cuts=[((0,.3,.95),13.2)])
# ---- WINGS: three swept blades a side, no sails
cyl('wing','frame',(1.3,2.5,14.0),(2.5,2.9,14.2),.24,mir=True)
cyl('wing','frame',(2.75,2.62,13.95),(2.75,3.25,13.95),.62,.5,seg=28,mir=True);cyl('wing','gold',(2.75,3.2,13.95),(2.75,3.32,13.95),.42,seg=28,mir=True);cyl('wing','black',(2.75,3.25,13.95),(2.75,3.42,13.95),.34,.26,seg=28,mir=True);cyl('wing','edge',(2.75,3.4,13.95),(2.75,3.45,13.95),.13,mir=True,bev=0)
fins('wing','white',P((2.05,2.85,14.3),(2.2,3.05,15.3),(2.75,3.2,15.0),(3.35,3.3,14.6),(3.0,3.2,14.55),(2.45,3.1,14.55)),th=.1)
fins('wing','black',P((2.2,2.9,13.5),(2.6,3.05,12.7),(3.3,3.2,12.9),(3.5,3.3,13.6),(3.1,3.2,13.4),(2.5,3.1,13.35)),th=.1)
fins('wing','white',P((2.3,2.95,14.3),(3.1,3.05,14.1),(5.0,3.75,16.9),(6.6,4.4,20.2),(4.6,3.75,18.0),(2.6,3.05,15.5)),th=.13,mid=.5,cuts=[((.55,0,.83),15.0),((.55,0,.83),17.3)])
fins('wing','black',P((3.0,3.1,13.7),(3.6,3.2,13.5),(5.6,3.95,15.6),(7.0,4.5,17.7),(5.2,3.9,16.4),(3.3,3.15,14.5)),th=.11,mid=.5,cuts=[((.65,0,.76),14.6)])
fins('wing','red',P((5.3,3.92,16.1),(5.7,4.02,15.75),(7.0,4.52,17.7),(6.1,4.2,17.0)),th=.12,mid=.5,bev=.012)
fins('wing','white',P((2.7,3.0,13.3),(3.6,3.2,13.0),(4.3,3.5,10.6),(4.7,3.85,7.6),(3.7,3.35,9.6),(2.9,3.05,11.8)),th=.12,mid=.5,cuts=[((-.35,0,.94),9.6)])
fins('wing','edge',P((3.05,3.2,14.75),(3.1,3.2,14.7),(4.75,3.88,17.35),(4.7,3.88,17.4)),th=.17,mid=.8,bev=0)
cyl('wing','frame',(3.0,2.95,13.6),(3.2,3.2,13.0),.2,mir=True);bell('wing',(3.2,3.2,13.0),(.35,.55,-.76),.5,mir=True)
# ---- CANNON: twin rails in one long shroud
cyl('cannon','frame',(-2.3,1.6,15.2),(-2.3,2.4,15.2),.36)
arm('cannon','black',P((-2.68,-.6,15.05),(-1.98,-.6,15.05),(-2.72,-.4,15.8),(-1.94,-.4,15.8),(-2.62,2.6,15.0),(-2.04,2.6,15.0),(-2.68,2.4,15.95),(-1.98,2.4,15.95),(-2.33,3.5,15.35),(-2.33,-.9,15.5)),cuts=[('y',1.3)],bev=.035)
fin('cannon','white',P((-2.33,-2.7,15.98),(-2.33,-.4,16.05),(-2.33,2.6,16.35),(-2.33,3.5,16.15),(-2.33,2.2,15.8),(-2.33,-.6,15.85)),th=.22,mid=.6,cuts=[('y',.6)])
for x in(-2.74,-1.92):fin('cannon','white',P((x,-1.8,15.35),(x,-.2,15.75),(x,2.0,15.7),(x,2.7,15.35),(x,1.0,15.15)),th=.06)
for z in(15.3,15.72):
    cyl('cannon','steel',(-2.33,-.4,z),(-2.33,-4.3,z),.12);cyl('cannon','frame',(-2.33,-.5,z),(-2.33,-2.3,z),.17)
    lathe('cannon','frame',(-2.33,-3.7,z),(0,-1,0),[(0,.12),(.05,.18),(.75,.18),(.8,.15),(.8,.08),(.1,.07)])
arm('cannon','edge',[L(15.49,-2.36,-2.3,-3.2,-.6,.005),L(15.53,-2.36,-2.3,-3.2,-.6,.005)],bev=0)
# ---- SWORD: straight energy blade. Steel cutting half and armoured spine, split by a live channel; cutting edge down
bx=-3.55
def sl(mat,out,t,te=None,bev=.02,**k):
    """slab in the blade plane: out=[(y,z)], half-thickness t, or per-point list te"""
    arm('cutlass',mat,[Vector((bx+g*(te[i] if te else t),y,z)) for i,(y,z) in enumerate(out) for g in(1,-1)],bev=bev,**k)
cyl('cutlass','frame',(bx,.75,7.35),(bx,-.8,7.35),.14)
for i in range(5):cyl('cutlass','steel',(bx,.5-i*.24,7.35),(bx,.42-i*.24,7.35),.165)
sl('white',[(.7,7.15),(.7,7.55),(1.25,7.75),(1.9,7.4),(1.2,7.1)],.13);sl('edge',[(.95,7.36),(.95,7.44),(1.4,7.42),(1.4,7.38)],.145,bev=0)
sl('frame',[(-.7,6.95),(-.7,7.8),(-1.5,8.0),(-2.4,7.85),(-2.4,6.75),(-1.5,6.6)],.2)
sl('white',[(-.62,7.75),(-.95,8.35),(-1.5,8.45),(-3.3,8.12),(-2.6,7.72),(-1.2,7.6)],.25,cuts=[('y',-1.75)])
sl('white',[(-.62,6.95),(-.8,6.2),(-1.1,5.85),(-1.7,6.35),(-2.9,6.62),(-2.3,6.98),(-1.2,7.08)],.23,cuts=[('y',-1.55)])
sl('gold',[(-.72,7.12),(-.72,7.55),(-1.0,7.62),(-1.0,7.05)],.26)
cyl('cutlass','frame',(bx-.27,-1.65,7.34),(bx+.27,-1.65,7.34),.3);cyl('cutlass','edge',(bx-.3,-1.65,7.34),(bx+.3,-1.65,7.34),.17,bev=0)
# cutting half: thins to the lit edge
sl('steel',[(-2.2,7.24),(-12.55,7.24),(-13.35,7.0),(-12.6,6.72),(-2.2,6.62)],0,te=[.13,.09,.03,.035,.05],cuts=[((0,1,-.55),-8.6)])
sl('edge',[(-2.5,6.66),(-12.6,6.76),(-13.4,7.04),(-14.0,7.5),(-12.7,6.6),(-2.7,6.5)],0,te=[.055,.045,.03,.01,.012,.012],bev=0)
# live channel
sl('edge',[(-2.0,7.27),(-2.0,7.43),(-12.4,7.4),(-12.4,7.28)],.05,bev=0)
# spine: navy core under stepped white plates, tip raked back
sl('black',[(-2.2,7.44),(-2.2,7.98),(-9.6,7.92),(-12.9,7.62),(-13.7,7.42),(-12.5,7.4)],0,te=[.15,.13,.11,.06,.02,.09],cuts=[('y',-10.6)])
sl('white',[(-3.1,7.62),(-2.9,8.12),(-5.6,8.2),(-6.3,7.94),(-5.7,7.62)],.185)
sl('white',[(-6.3,7.62),(-6.6,8.06),(-8.7,8.14),(-9.5,7.86),(-8.9,7.62)],.165)
sl('red',[(-9.6,7.62),(-9.85,8.0),(-10.3,8.02),(-10.9,7.8),(-10.4,7.62)],.145,bev=.012)
# ---- GRAPPLE CLAW: lit palm and four jointed talons (own nodes, so they open and clamp), docked on the left forearm
hx,hy=4.74,.1
arm('foreL','frame',[L(8.95,4.0,4.4,-.2,.4,.05),L(10.5,4.0,4.4,-.25,.45,.06)])
fin('foreL','white',P((4.95,-.4,9.6),(5.0,.6,9.6),(4.85,.7,10.4),(4.35,.35,11.2),(4.35,-.2,11.2),(4.8,-.5,10.4)),th=.1)
cyl('hook','frame',(hx,hy,10.3),(hx,hy,9.2),.2);lathe('hook','gold',(hx,hy,9.55),(0,0,-1),[(0,.21),(0,.3),(.12,.3),(.12,.21)])
cyl('hook','black',(hx,hy,9.25),(hx,hy,8.75),.3,.46,seg=16);cyl('hook','frame',(hx,hy,8.76),(hx,hy,8.62),.4);cyl('hook','edge',(hx,hy,8.63),(hx,hy,8.58),.22,bev=0)
for i in range(4):
    a=math.pi*(.25+.5*i);u=Vector((math.cos(a),math.sin(a),0));v=Vector((-u.y,u.x,0));o=Vector((hx,hy,0))
    q=lambda r,w,z:o+u*r+v*w+Vector((0,0,z))
    n=f'claw{i}';cyl(n,'frame',q(.42,-.17,8.8),q(.42,.17,8.8),.13,seg=14)
    arm(n,'black',[q(r,w,z) for r,z in((.34,8.75),(.55,8.85),(.86,8.2),(.68,8.12)) for w in(-.12,.12)],bev=.02)
    arm(n,'white',[q(r,w,z) for r,w,z in((.58,-.1,8.92),(.58,.1,8.92),(.72,-.15,8.62),(.72,.15,8.62),(.98,0,8.18),(.9,0,8.12),(.62,0,8.6))],bev=.018)
    cyl(n,'steel',q(.78,-.15,8.16),q(.78,.15,8.16),.11,seg=14)
    arm(n,'steel',[q(r,w,z) for r,w,z in((.7,-.1,8.18),(.7,.1,8.18),(.9,-.07,8.1),(.9,.07,8.1),(.84,0,7.5),(.62,0,7.55),(.3,0,6.95))],bev=.012)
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
    chips=mth('MULTIPLY',edge,mr(noi(2.2),.52,.68,0,.7),True) # light wear: a few bright edges, no flaking
    ao=N_.new('ShaderNodeAmbientOcclusion');ao.samples=8;ao.inputs['Distance'].default_value=.6
    dirt=mth('MULTIPLY',mr(ao.outputs['AO'],.75,.25,0,1),mr(noi(1.1),.3,.65,.35,1),True)
    strk=N_.new('ShaderNodeTexNoise');mp=N_.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(7,7,.5);Lk(geo.outputs['Position'],mp.inputs[0]);Lk(mp.outputs[0],strk.inputs['Vector']);strk.inputs['Detail'].default_value=5
    s=mr(strk.outputs[0],.58,.85,0,.28); var=mr(noi(.5,3),.3,.7,.92,1.06)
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
    for n,l,t in(('f',(-13,-27,9),(0,0,10)),('b',(15,27,16),(0,0,10.5)),('h',(3.5,-9,16.5),(0,0,14.8)),('s',(17,-6,9),(4,0,8.8))):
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
