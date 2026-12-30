// Gravemaw's skin: cracked basalt plates over wet hide, lava in the cracks, volcanic glass spikes.
import * as T from '../lib/three.js';
import { LITE } from './device.js';
import { SKY_SUN } from './engine.js';
/** Tuning. `crease`: how dark the folds get. `lava`: crack brightness. `plate`: how far the rock plates stand out. `edge`: cool light along his dark side. */
export const HIDE = { crease: 1.35, lava: 1, plate: 2.6, edge: 1 };
const f = x => x.toFixed(3);

const HEAD = /* glsl */`varying vec3 vR,vRn,vAo;varying float vTip;uniform sampler2D tCk,tRk,tRn;uniform float uT,uHeat,uWard,uSpire,uDead,uClose;uniform vec4 uW[6],uHit,uFlare;
vec4 tri(sampler2D t,vec3 p,vec3 b){return texture2D(t,p.zy)*b.x+texture2D(t,p.xz)*b.y+texture2D(t,p.xy)*b.z;}vec3 gE;float gH,gK,gRo,gCr;
vec3 lava(float h){return mix(vec3(.75,.055,.004),mix(vec3(1.,.19,.015),vec3(1.,.36,.06),smoothstep(.6,1.,h)),smoothstep(.1,.6,h))*h;}
`;
const COMMON = /* glsl */`vec3 bw=pow(abs(vRn),vec3(5.));bw/=bw.x+bw.y+bw.z;vec3 rk=tri(tRk,vR*.040,bw).rgb,rk2=tri(tRk,vR*.20,bw).rgb;float g1=dot(rk,vec3(.33)),g2=dot(rk2,vec3(.33));
float open=pow(vAo.x,${f(HIDE.crease)}),near=vAo.y,edge=clamp((vAo.z-.5)*2.,-1.,1.);gCr=open*mix(.55,1.,near);gE=vec3(0.);vec3 col;`;
const SPIKE = /* glsl */`
{ float root=1.-vTip,ck=tri(tCk,vR*vec3(.03,.012,.03),bw).r,cr=1.-smoothstep(0.,.07+.10*root+uSpire*.12,ck),up=max(uSpire,uFlare.z);
  col=mix(vec3(.010,.010,.016),vec3(.030,.026,.036),g1)*(.6+g2);col+=vec3(.10,.09,.10)*smoothstep(.45,.9,edge+g2*.3)*.5;
  float glow=pow(root,2.6)*(.35+uHeat*.9+up*2.6)+cr*pow(root,1.4)*(.7+uHeat*1.8+up*6.);gE+=lava(clamp(glow*.55,0.,1.))*glow*2.2*(.8+.2*sin(uT*2.1+vR.x*.07));
  gE+=vec3(1.,.20,.03)*up*1.4*(1.-smoothstep(0.,.8,vTip));gRo=.13+.32*smoothstep(.25,.7,g1)+.25*root;gH=g1*.35; }`;
const BODY = /* glsl */`
{ vec3 sk=texture2D(map,vMapUv).rgb;float lm=dot(sk,vec3(.3,.59,.11)),big=tri(tRk,vR*.0045,bw).g,ax=abs(vR.x);
  // where the rock has grown: back, shoulders, brow, forearms and shins. The rest stays hide.
  float grow=max(max(smoothstep(.15,-.45,vRn.z),smoothstep(222.,262.,vR.y)*smoothstep(38.,70.,ax)),max(max(smoothstep(118.,150.,ax),max(smoothstep(188.,215.,vR.y)*smoothstep(285.,262.,vR.y)*.9,smoothstep(48.,82.,ax)*.85)),max(1.-smoothstep(62.,112.,vR.y),smoothstep(338.,352.,vR.y))));
  vec4 c1=tri(tCk,vR*.0062,bw),c2=tri(tCk,vR*.021+.3,bw);float rock=smoothstep(.36,.60,grow*.62+(big-.25)*.8+(c1.g-.5)*.22+edge*.10);
  float top=smoothstep(.02,.24,c1.r),chip=smoothstep(0.,.13,c2.r),pl=c1.g;
  vec3 wet=mix(vec3(lm),sk,.7);wet=wet*wet*vec3(.62,.44,.42)+wet*vec3(.030,.020,.024);wet*=.55+g2*1.1;
  vec3 st=mix(vec3(.040,.040,.047),vec3(.125,.117,.115),g1*1.3)*(.55+.9*pl)*(.45+g2*1.35);st*=mix(.5,1.,chip)*mix(.25,1.,top);
  st+=vec3(.085,.078,.074)*smoothstep(.10,.55,edge+(g2-.35)*.5)*top;st=mix(st,vec3(.17,.155,.145)*(.6+g2),smoothstep(.55,.95,vRn.y)*open*.45*top); // worn rims, ash on the tops
  col=mix(wet,st,rock);
  // lava between the plates: a hot core, and its light on the plate sides
  float side=smoothstep(40.,95.,ax)*smoothstep(330.,300.,vR.y)*smoothstep(95.,125.,vR.y+max(ax-120.,0.)),fl=(vR.x>0.?uFlare.x:uFlare.y)*side+uFlare.z*smoothstep(.2,-.4,vRn.z)+uFlare.w*smoothstep(150.,70.,distance(vR,vec3(0.,275.,60.)));
  float flow=.62+.38*sin(uT*1.3+vR.y*.035+c1.g*6.+big*9.),live=mix(.30,1.,smoothstep(.10,.34,big+uHeat*.12+fl*.3)),h=(uHeat*.9+.55+fl*1.7)*live*flow;
  float core=1.-smoothstep(.03,.105+.045*uHeat,c1.r),halo=exp(-c1.r*8.),fine=(1.-smoothstep(0.,.05,c2.r))*smoothstep(.45,1.1,uHeat+fl*.6)*.5;
  float hot=max(core,fine*(1.-top*.4))*rock;col*=1.-hot*.9;gE+=(lava(clamp(hot*(.55+h*.45),0.,1.))*hot*3.1+vec3(1.,.17,.015)*halo*rock*.55)*min(h,1.9)*${f(HIDE.lava)};
  // heat under the thin skin of the throat and belly folds
  gE+=vec3(1.,.13,.012)*(1.-rock)*(1.-near)*(.10+uHeat*.28+fl*.9)*flow*${f(HIDE.lava)};
  gRo=mix(clamp(.42+(1.-lm)*.12+g2*.30,.4,.85),clamp(.76+g2*.4-.08*pl,.7,1.),rock);gRo=mix(gRo,.9,hot);gH=top*${f(HIDE.plate)};gK=rock; }`;
const WOUNDS = /* glsl */`
for(int i=0;i<6;i++){float w=uW[i].w;if(w>.5){float r=distance(vR,uW[i].xyz)/w;if(r<2.){float n=tri(tCk,vR*.05,bw).r;float q=smoothstep(1.,.45,r+n*.35);col=mix(col,vec3(.02,.008,.006),smoothstep(1.7,.8,r));gE*=smoothstep(.9,1.9,r);gE+=mix(vec3(1.4,.12,.015),vec3(3.4,1.5,.45),q)*(q*3.2+smoothstep(1.7,.9,r)*(1.-smoothstep(0.,.13,n))*2.)*(.75+.25*sin(uT*9.))*(1.-uClose*(.55+.37*q));}}}
float hd=distance(vR,uHit.xyz);gE+=vec3(1.6,.9,.5)*uHit.w*exp(-hd*hd*.004);diffuseColor.rgb=col*mix(.45,1.,gCr)*(1.-uDead*.55);gE*=1.-uDead;`;
const NORMALS = spire => /* glsl */`#include <normal_fragment_maps>
{ vec3 na=tri(tRn,vR*.040,bw).xyz*2.-1.,nb=tri(tRn,vR*.22,bw).xyz*2.-1.;vec2 dn=na.xy*${spire ? '.30' : '.55'}+nb.xy*${spire ? '.18' : '.25'};vec3 tx=normalize(cross(normal,vec3(.13,.99,.05))),ty=cross(normal,tx);normal=normalize(normal+(tx*dn.x+ty*dn.y)*faceDirection);
  ${spire ? '' : `/* the plates stand proud of the cracks */ vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),rx=cross(py,normal),ry=cross(normal,px);float dt=dot(px,rx)*faceDirection;vec3 gr=sign(dt)*(dFdx(gH)*rx+dFdy(gH)*ry)*4.*gK;float cap=abs(dt)*1.1/max(length(gr),1e-6);normal=normalize(abs(dt)*normal-gr*min(1.,cap));`} }`;
const LIGHT = /* glsl */`totalEmissiveRadiance+=gE;
{ vec3 gn=normalize(vNormal)*faceDirection,vd=normalize(vViewPosition),wn=inverseTransformDirection(gn,viewMatrix);float nv=max(dot(gn,vd),0.),fr=pow(1.-nv,3.),bnd=.55+.45*sin(vR.y*.12-uT*5.);
  totalEmissiveRadiance+=vec3(.30,.18,1.)*uWard*pow(fr,1.5)*(.12+.34*bnd);
  float dark=smoothstep(.35,-.35,dot(wn,vec3(${f(SKY_SUN.x)},${f(SKY_SUN.y)},${f(SKY_SUN.z)})));totalEmissiveRadiance+=vec3(.13,.21,.36)*pow(1.-nv,2.4)*dark*(.35+.65*smoothstep(-.4,.7,wn.y))*vAo.x*(.4+diffuseColor.r*5.)*${f(HIDE.edge)}*(1.-uDead*.7); }`;

/** Attach the measured creases (tools/titan-ao.mjs) to the body and the spikes. */
export function creases(body, spires, data) {
  const n = body.geometry.attributes.position.count, m = spires.geometry.attributes.position.count; if (data.byteLength !== (n + m) * 4) throw new Error('titan_ao.bin does not match titan.glb: run node tools/titan-ao.mjs');
  body.geometry.setAttribute('ao', new T.BufferAttribute(new Uint8Array(data, 0, n * 4), 4, true)); spires.geometry.setAttribute('ao', new T.BufferAttribute(new Uint8Array(data, n * 4, m * 4), 4, true));
}
/** Material for the body, or for the spikes. `u`: live uniforms shared by both. */
export function hide(tex, u, spire) {
  const m = new T.MeshStandardMaterial(spire ? { envMapIntensity: 1.5 } : { map: tex.titan_d, normalMap: tex.titan_n }); if (!spire) m.normalScale.set(1.5, 1.5);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = 'attribute vec4 ao;varying vec3 vR,vRn,vAo;varying float vTip;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;vRn=normal;vTip=1.-uv.y;vAo=ao.xyz;');
    s.fragmentShader = HEAD + s.fragmentShader.replace('#include <map_fragment>', COMMON + (spire ? SPIKE : BODY) + WOUNDS)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRo;').replace('#include <normal_fragment_maps>', NORMALS(spire)).replace('#include <emissivemap_fragment>', LIGHT)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gCr;reflectedLight.indirectSpecular*=gCr*gCr;reflectedLight.directDiffuse*=mix(.55,1.,gCr);reflectedLight.directSpecular*=gCr*' + (spire ? '1.' : '.4') + ';');
  }; m.customProgramCacheKey = () => 'titan' + spire + LITE; return m;
}
