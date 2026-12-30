// Pack Blender output into web assets. node pack.mjs <scratch> <game>  (needs @gltf-transform, sharp, meshoptimizer)
import {createRequire} from 'module';import fs from 'fs';import path from 'path';
const [S,G,only='all']=process.argv.slice(2);const req=createRequire(path.join(S,'npm/x.js'));
const {NodeIO,Document}=req('@gltf-transform/core');const {ALL_EXTENSIONS,EXTMeshoptCompression}=req('@gltf-transform/extensions');
const F=req('@gltf-transform/functions');const {MeshoptEncoder,MeshoptDecoder}=req('meshoptimizer');const sharp=req('sharp');
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const A=path.join(G,'assets');fs.mkdirSync(A+'/tex',{recursive:true});
async function pack(doc,out){
  await doc.transform(F.dedup(),F.weld(),F.quantize({pattern:/^(NORMAL|TEXCOORD_0|COLOR_0|JOINTS_0|WEIGHTS_0)$/,quantizeNormal:10,quantizeTexcoord:14,quantizeColor:8,quantizeWeight:8}),F.reorder({encoder:MeshoptEncoder}));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  await io.write(out,doc);console.log(path.basename(out),(fs.statSync(out).size/1e6).toFixed(2)+'MB');
}
const jobs=[];const want=k=>only==='all'||only===k;
const webp=(i,o,size,q=82,extra=x=>x)=>jobs.push(extra(sharp(i).resize(size,size,{fit:'fill'})).webp({quality:q,effort:4,smartSubsample:true}).toFile(`${A}/${o}.webp`).then(r=>console.log(o,(r.size/1e6).toFixed(2)+'MB')));
if(want('titan')){await pack(await io.read(`${S}/tout/titan.glb`),`${A}/titan.glb`);
  webp(`${S}/tout/titan_d.jpg`,'tex/titan_d',4096,80);webp(`${S}/tout/titan_n.jpg`,'tex/titan_n',4096,82);webp(`${S}/tout/titan_r.jpg`,'tex/titan_r',1024,80);}
if(want('kraken')){await pack(await io.read(`${S}/kout/kraken.glb`),`${A}/kraken.glb`);fs.copyFileSync(`${S}/kout/kraken.json`,`${A}/kraken.json`);
  const T=`${S}/ceph/textures/defaultMat_`;for(const [k,o,q] of [['baseColor','d',84],['normal','n',86],['metallicRoughness','orm',84],['emissive','e',82]])webp(`${T}${k}.png`,`tex/kraken_${o}`,2048,q,x=>x.removeAlpha());}
if(want('mech')){await pack(await io.read(`${S}/mout/mech.glb`),`${A}/mech.glb`);
  webp(`${S}/mout/mech_d.png`,'tex/mech_d',4096,84);webp(`${S}/mout/mech_n.png`,'tex/mech_n',4096,86);
  // R=ao, G=rough, B=metal, emissive mask separate
  const [ao,rm]=await Promise.all(['ao','rm'].map(k=>sharp(`${S}/mout/mech_${k}.png`).resize(2048,2048).removeAlpha().raw().toBuffer()));
  const o=Buffer.alloc(2048*2048*3),e=Buffer.alloc(2048*2048);for(let i=0;i<e.length;i++){o[i*3]=ao[i*3];o[i*3+1]=rm[i*3+1];o[i*3+2]=rm[i*3+2];e[i]=rm[i*3];}
  jobs.push(sharp(o,{raw:{width:2048,height:2048,channels:3}}).webp({quality:84,smartSubsample:true}).toFile(`${A}/tex/mech_orm.webp`),sharp(e,{raw:{width:2048,height:2048,channels:1}}).webp({quality:80}).toFile(`${A}/tex/mech_e.webp`));}
if(want('city')){const meta=JSON.parse(fs.readFileSync(`${S}/bout/buildings.json`));const doc=new Document();
  for(const m of meta)F.mergeDocuments(doc,await io.read(`${S}/bout/b_${m.key}.glb`));
  const b=doc.getRoot().listBuffers();doc.getRoot().listAccessors().forEach(a=>a.setBuffer(b[0]));b.slice(1).forEach(x=>x.dispose());
  await pack(doc,`${A}/city.glb`);fs.writeFileSync(`${A}/city.json`,JSON.stringify(meta));
  for(const m of meta){webp(`${S}/bout/b_${m.key}_col.png`,`tex/b_${m.key}_c`,1024,80);
    const n=await sharp(`${S}/bout/b_${m.key}_nrm.png`).removeAlpha().raw().toBuffer(),c=await sharp(`${S}/bout/b_${m.key}_cls.png`).removeAlpha().raw().toBuffer();
    for(let i=0;i<n.length;i+=3)n[i+2]=c[i];jobs.push(sharp(n,{raw:{width:1024,height:1024,channels:3}}).webp({quality:85,smartSubsample:true}).toFile(`${A}/tex/b_${m.key}_n.webp`));}}
if(want('env')){const P=`${S}/ph/`;fs.copyFileSync(P+'sky_1k.hdr',A+'/sky_1k.hdr');
  for(const [k,o,s] of [['asphalt_02','asphalt',2048],['rock_face_03','rock',1024],['concrete_debris','debris',1024],['concrete_wall_006','concrete',1024]])
    for(const c of ['d','n','r'])webp(`${P}${k}_${c}.jpg`,`tex/${o}_${c}`,s,78);
  webp(P+'rock_face_03_h.jpg','tex/rock_h',1024,80);
  // 4k sky -> tonemapped c/(1+c) webp, upper half only
  const buf=fs.readFileSync(P+'sky_4k.hdr');const {HDRLoader,FloatType}=await import(path.join(G,'lib/three.js'));const h=new HDRLoader().setDataType(FloatType).parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
  const W=h.width,H=Math.round(h.height*.53),o=Buffer.alloc(W*H*3);let best=0,bi=0;
  for(let i=0;i<W*H;i++){let l=0;for(let c=0;c<3;c++){const v=h.data[i*4+c];l+=v;o[i*3+c]=Math.round(Math.sqrt(v/(1+v))*255);}if(l>best){best=l;bi=i;}}
  console.log('sky',W,h.height,'sun u',(bi%W)/W,'v',Math.floor(bi/W)/h.height,'lum',best);
  jobs.push(sharp(o,{raw:{width:W,height:H,channels:3}}).webp({quality:88,smartSubsample:true}).toFile(`${A}/tex/sky.webp`));}
if(want('heli')){const H=`${S}/hout/`;await pack(await io.read(H+'heli.glb'),`${A}/heli.glb`);
  webp(H+'ch_albedo.png','tex/heli_d',1024,82,x=>x.removeAlpha());webp(H+'ch_normal.png','tex/heli_n',512,84,x=>x.removeAlpha());
  const [ao,ro,me]=await Promise.all(['ao','roughness','metalness'].map(k=>sharp(`${H}ch_${k}.png`).resize(512,512).removeAlpha().extractChannel(0).raw().toBuffer())),o=Buffer.alloc(512*512*3);
  for(let i=0;i<512*512;i++){o[i*3]=ao[i];o[i*3+1]=ro[i];o[i*3+2]=me[i];}jobs.push(sharp(o,{raw:{width:512,height:512,channels:3}}).webp({quality:82,smartSubsample:true}).toFile(`${A}/tex/heli_orm.webp`));}
if(want('fx')){for(const k of ['smoke','boom'])jobs.push(sharp(`${S}/fx/${k}.png`).webp({quality:86,alphaQuality:88}).toFile(`${A}/tex/${k}.webp`));}
await Promise.all(jobs);console.log('packed');
