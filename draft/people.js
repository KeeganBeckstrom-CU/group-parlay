// Draft Night cast: real rigged human models, motion-captured walk and idle, and reach targets for hands and feet.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), Q=()=>new THREE.Quaternion();
const loader=new GLTFLoader();
// Models are stored as embedded glTF (JSON with one base64 buffer). The buffer is decoded here and handed to the loader as a binary glTF.
async function load(u){const j=await (await fetch(new URL(u,import.meta.url))).json(),s=atob(j.buffers[0].uri.split(',')[1]);delete j.buffers[0].uri;
  const pad=n=>(4-n%4)%4,js=new TextEncoder().encode(JSON.stringify(j)),jl=js.length+pad(js.length),bl=s.length+pad(s.length),out=new Uint8Array(28+jl+bl),dv=new DataView(out.buffer);
  dv.setUint32(0,0x46546C67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);dv.setUint32(12,jl,true);dv.setUint32(16,0x4E4F534A,true);out.fill(32,20,20+jl);out.set(js,20);
  dv.setUint32(20+jl,bl,true);dv.setUint32(24+jl,0x004E4942,true);const o=28+jl;for(let i=0;i<s.length;i++)out[o+i]=s.charCodeAt(i);
  return loader.parseAsync(out.buffer,'')}
const shortAng=(a,b)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d};
const ease=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
const damp=(a,b,l,dt)=>a+(b-a)*(1-Math.exp(-l*dt));

/* ---------- move a mocap clip from the source skeleton onto another rig ---------- */
// Works in world space, so it does not care how each rig's bones are oriented. Both rigs must rest in a T-pose facing +z.
function tpose(root){root.updateMatrixWorld(true);const a=V(),b=V(),d=V();for(const [s,x] of [['Left',1],['Right',-1]]){const ch=[s+'Arm',s+'ForeArm',s+'Hand',s+'HandMiddle1'].map(n=>root.getObjectByName(n));if(ch.some(c=>!c))continue;
    for(let i=0;i<3;i++){a.setFromMatrixPosition(ch[i].matrixWorld);b.setFromMatrixPosition(ch[i+1].matrixWorld);turnWorld(ch[i],b.sub(a).normalize(),d.set(x,0,0))}}}
function retarget(src,clip,tgtRoot,fps=30){
  const sRoot=src.scene;sRoot.updateMatrixWorld(true);tgtRoot.updateMatrixWorld(true);
  const sBone=n=>sRoot.getObjectByName('mixamorig'+n);
  const hips=tgtRoot.getObjectByName('Hips'),sh=sBone('Hips');if(!hips||!sh)return null;
  const bones=[];hips.traverse(b=>{if(b.isBone)bones.push(b)});
  const rest=src.rest,tRest=new Map(),tLocal=new Map();
  for(const b of bones){tRest.set(b,b.getWorldQuaternion(Q()));tLocal.set(b,b.quaternion.clone())}
  const parentRest=hips.parent.getWorldQuaternion(Q()),pt0=hips.getWorldPosition(V()),ps0=src.hips0,k=pt0.y/ps0.y;
  const mixer=new THREE.AnimationMixer(sRoot),act=mixer.clipAction(clip);act.play();
  const n=Math.max(2,Math.round(clip.duration*fps)+1),times=new Float32Array(n),vals=new Map(),pos=new Float32Array(n*3);
  const mapped=bones.filter(b=>sBone(b.name)&&rest.has(b.name));for(const b of mapped)vals.set(b,new Float32Array(n*4));
  const world=new Map(),q=Q(),d=Q(),p=V(),inv=Q(),fp=V(),sf=sBone('LeftFoot');let fmin=1e9,fmax=-1e9;
  for(let i=0;i<n;i++){const t=Math.min(clip.duration-1e-4,i/(n-1)*clip.duration);times[i]=i/(n-1)*clip.duration;mixer.setTime(t);sRoot.updateMatrixWorld(true);
    for(const b of bones){const pw=world.get(b.parent)||parentRest;const w=world.get(b)||Q();world.set(b,w);
      if(vals.has(b)){sBone(b.name).getWorldQuaternion(q);d.copy(q).multiply(inv.copy(rest.get(b.name)).invert());w.copy(d).multiply(tRest.get(b));
        q.copy(inv.copy(pw).invert()).multiply(w);q.toArray(vals.get(b),i*4)}
      else w.copy(pw).multiply(tLocal.get(b))}
    if(sf){sf.getWorldPosition(fp);sh.getWorldPosition(p);const rz=(fp.z-p.z)*k;fmin=Math.min(fmin,rz);fmax=Math.max(fmax,rz)}
    sh.getWorldPosition(p).sub(ps0).multiplyScalar(k);p.x*=.6;p.z=0;p.add(pt0);hips.parent.worldToLocal(p);p.toArray(pos,i*3)}
  // keep neighbouring quaternions on the same side so interpolation never takes the long way round
  for(const a of vals.values())for(let i=4;i<a.length;i+=4){if(a[i]*a[i-4]+a[i+1]*a[i-3]+a[i+2]*a[i-2]+a[i+3]*a[i-1]<0){a[i]*=-1;a[i+1]*=-1;a[i+2]*=-1;a[i+3]*=-1}}
  mixer.stopAllAction();mixer.uncacheRoot(sRoot);sRoot.traverse(o=>{if(src.pose.has(o)){const s=src.pose.get(o);o.position.copy(s.p);o.quaternion.copy(s.q)}});
  const tracks=[new THREE.VectorKeyframeTrack('Hips.position',times,pos)];
  for(const [b,a] of vals)tracks.push(new THREE.QuaternionKeyframeTrack(b.name+'.quaternion',times,a));
  const out=new THREE.AnimationClip(clip.name,clip.duration,tracks);out.pace=sf?(fmax-fmin)/.6/clip.duration:1.4;return out;
}

/* ---------- two-bone reach: point a shoulder-elbow-hand (or hip-knee-foot) chain at a world target ---------- */
const _a=V(),_b=V(),_c=V(),_d=V(),_e=V(),_n=V(),_q=Q(),_q2=Q(),_pw=Q();
function turnWorld(bone,from,to){_q.setFromUnitVectors(from,to);bone.getWorldQuaternion(_q2);_q2.premultiply(_q);bone.parent.getWorldQuaternion(_pw).invert();bone.quaternion.copy(_pw.multiply(_q2));bone.updateMatrixWorld(true)}
function spinWorld(bone,axis,ang){_q.setFromAxisAngle(axis,ang);bone.getWorldQuaternion(_q2);_q2.premultiply(_q);bone.parent.getWorldQuaternion(_pw).invert();bone.quaternion.copy(_pw.multiply(_q2));bone.updateMatrixWorld(true)}
function reach(upper,lower,end,target,pole,w){
  if(w<.002)return;const u0=upper.quaternion.clone(),l0=lower.quaternion.clone();
  _a.setFromMatrixPosition(upper.matrixWorld);_b.setFromMatrixPosition(lower.matrixWorld);_c.setFromMatrixPosition(end.matrixWorld);
  const la=_a.distanceTo(_b),lb=_b.distanceTo(_c);_d.copy(target).sub(_a);const dist=Math.min(_d.length(),(la+lb)*.985);_d.normalize();
  const cos=THREE.MathUtils.clamp((la*la+dist*dist-lb*lb)/(2*la*dist),-1,1),sin=Math.sqrt(1-cos*cos);
  _n.copy(pole).addScaledVector(_d,-pole.dot(_d));if(_n.lengthSq()<1e-6)_n.set(0,-1,0);_n.normalize();
  _e.copy(_d).multiplyScalar(cos).addScaledVector(_n,sin).normalize();          // shoulder -> elbow direction
  turnWorld(upper,_b.sub(_a).normalize(),_e);
  _b.setFromMatrixPosition(lower.matrixWorld);_c.setFromMatrixPosition(end.matrixWorld);
  _e.copy(_a).addScaledVector(_d,dist).sub(_b).normalize();                     // elbow -> hand direction
  turnWorld(lower,_c.sub(_b).normalize(),_e);
  if(w<.998){upper.quaternion.copy(u0.slerp(upper.quaternion,w));lower.quaternion.copy(l0.slerp(lower.quaternion,w));upper.updateMatrixWorld(true)}
}

function greyMap(tex){ // make a clothing texture neutral so it can be tinted to any colour
  const im=tex.image,c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
  const d=g.getImageData(0,0,c.width,c.height),a=d.data;let mx=1;for(let i=0;i<a.length;i+=4){const l=a[i]*.3+a[i+1]*.59+a[i+2]*.11;a[i]=l;if(l>mx)mx=l}
  const k=235/mx;for(let i=0;i<a.length;i+=4){const l=Math.min(255,a[i]*k);a[i]=a[i+1]=a[i+2]=l}g.putImageData(d,0,0);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=tex.flipY;t.wrapS=tex.wrapS;t.wrapT=tex.wrapT;t.anisotropy=4;return t}

// pick looks: [skin tone multiplier, shirt, trousers tint, height]
const STYLES=[[0xffffff,0x4a1226,0xffffff,1],[0xb98a66,0x12364a,0x5a5a5a,1.04],[0x7c543a,0x1d3a16,0xffffff,.97],[0xe9cdb6,0x38205c,0x4a4a4a,1.02],[0x94674a,0x26262b,0xffffff,.95],[0xffe9da,0x0a3c3c,0x6a6a6a,1.05],[0x6a4630,0x5a0f0f,0x555555,1.01],[0xd2a886,0x2a2f3a,0xffffff,.98],[0xa87754,0x4a2812,0x444444,1.03],[0xf3d9c6,0x3a3a3a,0xffffff,.96]];
/* ---------- one person ---------- */
// A person always has a group that can be placed, walked and turned. The model arrives later and is attached to it.
export function makePerson(scene,tw){
  const g=new THREE.Group();scene.add(g);
  const P={g,mode:'stand',talk:false,capup:false,capOn:false,wave:false,lookAt:null,speed:0,model:null,shakeAt:null,ph:Math.random()*6,w:{},
    set(x,z,ry){g.position.set(x,0,z);if(ry!=null)g.rotation.y=ry},
    turn(ry,ms=450){const r0=g.rotation.y;return tw(ms,k=>g.rotation.y=r0+shortAng(r0,ry)*k,ease)},
    // walk to a spot: speed ramps up and down, and the legs are driven by the real speed, so feet do not slide
    async moveTo(x,z,ms){const a=g.position.clone(),b=V(x,0,z),dist=a.distanceTo(b),ry=Math.atan2(b.x-a.x,b.z-a.z),r0=g.rotation.y,ac=Math.min(.3,700/ms),nrm=1-ac;
      const prof=k=>k<ac?k*k/(2*ac*nrm):k>1-ac?1-(1-k)*(1-k)/(2*ac*nrm):(k-ac/2)/nrm,vel=k=>(k<ac?k/ac:k>1-ac?(1-k)/ac:1)/nrm;
      P.mode='walk';const dr=shortAng(r0,ry);tw(Math.min(ms,350+Math.abs(dr)*260),k=>g.rotation.y=r0+dr*k,ease);
      await tw(ms,k=>{g.position.lerpVectors(a,b,prof(k));P.speed=vel(k)*dist/(ms/1000)});P.speed=0;P.mode='stand'},
    async moveVia(pts,ms){let tot=0,prev=g.position.clone();const ds=pts.map(([x,z])=>{const d=Math.hypot(x-prev.x,z-prev.z);prev=V(x,0,z);tot+=d;return d});for(let i=0;i<pts.length;i++)await P.moveTo(pts[i][0],pts[i][1],Math.max(300,ms*ds[i]/tot))},
    dress(){},look(){},style(){},setCap(){},update(){},
    attach(m){P.model=m;g.add(m.root);Object.assign(P,m.api(P,tw))}};
  return P}

/* ---------- a loaded model, ready to be attached to a person ---------- */
function build(gltf,clips,o={}){
  const root=cloneSkinned(gltf.scene);root.scale.setScalar(o.scale||1);
  const mats=new Map(),morphs=[];
  root.traverse(m=>{if(!m.isMesh)return;m.castShadow=true;m.receiveShadow=false;m.frustumCulled=false;
    const mm=m.material;if(!mats.has(mm.name)){const c=mm.clone();c.envMapIntensity=o.env??.55;if(c.transparent&&/hair/i.test(c.name)){c.alphaTest=.35;c.transparent=false;c.depthWrite=true;c.side=THREE.DoubleSide}mats.set(mm.name,c)}
    m.material=mats.get(mm.name);if(m.morphTargetDictionary)morphs.push(m)});
  const B=n=>root.getObjectByName(n);
  const bones={hips:B('Hips'),spine:B('Spine1')||B('Spine'),chest:B('Spine2'),neck:B('Neck'),head:B('Head'),top:B('HeadTop_End')};
  for(const s of ['Left','Right']){const k=s[0];bones['arm'+k]=B(s+'Arm');bones['fore'+k]=B(s+'ForeArm');bones['hand'+k]=B(s+'Hand');bones['up'+k]=B(s+'UpLeg');bones['leg'+k]=B(s+'Leg');bones['foot'+k]=B(s+'Foot')}
  const restPose=[];root.traverse(b=>{if(b.isBone)restPose.push([b,b.position.clone(),b.quaternion.clone()])});
  const mixer=new THREE.AnimationMixer(root),acts={};
  for(const n in clips)if(clips[n]){acts[n]=mixer.clipAction(clips[n]);acts[n].play();acts[n].setEffectiveWeight(n==='idle'?1:0);acts[n].time=Math.random()*clips[n].duration}
  // cap: sized from the skull, parented to the head bone so it follows every nod
  root.updateMatrixWorld(true);const hp=bones.head.getWorldPosition(V()),sc=o.scale||1;
  const capM=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.78,metalness:0}),cap=new THREE.Group(),r=(o.capR||.108)*sc;
  const dome=new THREE.Mesh(new THREE.SphereGeometry(r,28,14,0,Math.PI*2,0,Math.PI*.5),capM);dome.scale.set(1,.98,1.13);
  const brim=new THREE.Mesh(new THREE.CylinderGeometry(r*.8,r*.8,r*.06,28,1,false,-Math.PI/2,Math.PI),capM);brim.scale.set(1,1,1.05);brim.position.set(0,-r*.17,r*.98);brim.rotation.x=.12;
  const btn=new THREE.Mesh(new THREE.SphereGeometry(r*.1,8,6),capM);btn.position.y=r*.92;
  const band=new THREE.Mesh(new THREE.CylinderGeometry(r*1.002,r*1.002,r*.22,28,1,true),capM);band.scale.z=1.13;band.position.y=-r*.1;
  for(const m of [dome,brim,btn,band]){m.castShadow=true;cap.add(m)}
  const capPos=V(hp.x,hp.y+(o.capY||.115)*sc,hp.z+(o.capZ||.012)*sc);bones.head.add(cap);bones.head.worldToLocal(capPos);cap.position.copy(capPos);
  cap.quaternion.copy(bones.head.getWorldQuaternion(Q()).invert());cap.rotateX(-.1);cap.scale.setScalar(.001);cap.visible=false;const capS=1/bones.head.getWorldScale(V()).x*sc;
  const tint=(name,c,k=1)=>{const m=mats.get(name);if(!m)return;if(m.map&&!m.userData.grey&&o.grey&&o.grey.includes(name)){m.map=greyMap(m.map);m.userData.grey=true}m.color.set(c).multiplyScalar(k)};
  const show=(re,v)=>root.traverse(m=>{if(m.isMesh&&re.test(m.name+' '+m.material.name))m.visible=v});
  const T={},poleA=V(),tgt=V(),tmp=V(),seat=V();let blink=2+Math.random()*3,blinkT=-1,jaw=0,nod=0,built=false;
  const setMorph=(names,v)=>{for(const m of morphs)for(const n of names){const i=m.morphTargetDictionary[n];if(i!=null){m.morphTargetInfluences[i]=v;break}}};
  const local=(x,y,z,g)=>tgt.set(x,y,z).applyMatrix4(g.matrixWorld);
  return {root,api(P,tw){const g=P.g,W=P.w;for(const k of ['walk','podium','hold','shake','cap','sit','desk','wave'])W[k]=0;let yaw=0,pit=0;const up=V(0,1,0),side=V(),hw=V(),fl=V();
    return {
      dress(c){if(o.tint)for(const n of o.tint)tint(n,c,o.tintK||1)},
      look(i){if(o.looks)o.looks(i,{tint,show,mats})},
      style(n){if(!o.styles)return;const i=((n|0)%STYLES.length+STYLES.length)%STYLES.length,v=STYLES[i];tint('outfit_top',v[1],1.9);const pb=mats.get('outfit_bottom');if(pb)pb.color.set(v[2]);for(const k of ['AvatarBody','AvatarHead']){const m=mats.get(k);if(m)m.color.set(v[0])}root.scale.setScalar((o.scale||1)*v[3])},
      setCap(c){if(c==null){P.capOn=false;cap.visible=false;cap.scale.setScalar(.001);return}capM.color.set(c).multiplyScalar(.42);P.capOn=true;cap.visible=true;tw(380,k=>cap.scale.setScalar(Math.max(.001,capS*k*(1+.2*Math.sin(k*Math.PI)))))},
      update(dt,t){
        const m=P.mode,goal={walk:m==='walk'?THREE.MathUtils.clamp((P.speed||0)/.55,0,1):0,wave:P.wave?1:0,podium:m==='podium'?1:0,hold:m==='hold'?1:0,shake:m==='shake'?1:0,cap:P.capup?1:0,sit:m==='sit'?1:0,desk:m==='sit'&&o.desk?1:0};
        for(const k in goal)W[k]=built?damp(W[k],goal[k],k==='walk'?8:k==='sit'?60:k==='shake'||k==='cap'?5.5:6,dt):goal[k];built=true;
        if(acts.walk){acts.walk.setEffectiveWeight(W.walk);acts.walk.timeScale=THREE.MathUtils.clamp((P.speed||.01)/(clips.walk.pace||1.4),.35,1.6)}
        if(acts.idle)acts.idle.setEffectiveWeight(1-W.walk);
        if(!acts.idle)for(const [b,p,q] of restPose){b.position.copy(p);b.quaternion.copy(q)}
        mixer.update(dt);
        // seated: drop the hips to the chair, then plant the feet
        if(W.sit>.01&&bones.hips){g.updateMatrixWorld(true);seat.set(0,(o.seatY||.52),-.02).applyMatrix4(g.matrixWorld);bones.hips.parent.worldToLocal(seat);bones.hips.position.lerp(seat,W.sit)}
        if(bones.spine){const lean=(m==='podium'?.06:m==='sit'?.05:0);bones.spine.rotation.x+=lean+Math.sin(t*1.1+P.ph)*.008}
        // talking: jaw and a light nod, driven by layered noise so it never loops visibly
        const sp=P.talk?Math.max(0,Math.sin(t*9.3+P.ph)*.5+Math.sin(t*14.1)*.3+Math.sin(t*5.2+1)*.35)*(.55+.45*Math.sin(t*1.7)):0;jaw=damp(jaw,sp,18,dt);
        setMorph(['jawOpen','mouthOpen'],Math.min(.75,jaw*.62));setMorph(['viseme_O'],Math.max(0,Math.sin(t*3.1+P.ph))*jaw*.4);setMorph(['mouthSmile'],m==='shake'?.55:.08);
        blink-=dt;if(blink<0){blink=2.2+Math.random()*3.5;blinkT=0}let bl=0;if(blinkT>=0){blinkT+=dt;bl=Math.sin(Math.min(1,blinkT/.16)*Math.PI);if(blinkT>.16)blinkT=-1}
        setMorph(['eyeBlinkLeft','eyesClosed'],bl);setMorph(['eyeBlinkRight'],bl);
        nod=damp(nod,P.talk?Math.sin(t*2.3+P.ph)*.035+Math.sin(t*5.2)*.02:0,8,dt);if(bones.head)bones.head.rotation.x+=nod;
        g.updateMatrixWorld(true);
        // head and neck turn toward whatever the person is looking at
        if(bones.head){let ty=0,tp=0;if(P.lookAt){bones.head.getWorldPosition(hw);if(P.lookAt.g)fl.copy(P.lookAt.g.position).setY(1.62);else fl.copy(P.lookAt);fl.sub(hw);fl.applyAxisAngle(up,-g.rotation.y);ty=THREE.MathUtils.clamp(Math.atan2(fl.x,fl.z),-1,1);tp=THREE.MathUtils.clamp(-Math.atan2(fl.y,Math.hypot(fl.x,fl.z)),-.35,.35)}
          yaw=damp(yaw,ty,4,dt);pit=damp(pit,tp,4,dt);if(Math.abs(yaw)>.005||Math.abs(pit)>.005){side.set(1,0,0).transformDirection(g.matrixWorld);if(bones.neck)spinWorld(bones.neck,up,yaw*.4);spinWorld(bones.head,up,yaw*.6);spinWorld(bones.head,side,pit)}}
        // standing: bring the feet in under the hips (the idle clip stands very wide)
        const st=(1-W.walk)*(1-W.sit)*(o.stance??1);if(st>.02&&acts.idle)for(const s of ['L','R']){const sx=s==='L'?1:-1;fl.setFromMatrixPosition(bones['foot'+s].matrixWorld);g.worldToLocal(fl);fl.x=sx*.105;fl.z*=.5;tgt.copy(fl).applyMatrix4(g.matrixWorld);poleA.set(sx*.12,0,1).transformDirection(g.matrixWorld);reach(bones['up'+s],bones['leg'+s],bones['foot'+s],tgt,poleA,st)}
        if(W.sit>.01)for(const s of ['L','R']){const sx=s==='L'?1:-1;local(sx*.11,(o.ankle||.09),.4,g);poleA.set(sx*.15,.6,1).transformDirection(g.matrixWorld);reach(bones['up'+s],bones['leg'+s],bones['foot'+s],tgt,poleA,W.sit)}
        if(W.desk>.01)for(const s of ['L','R']){const sx=s==='L'?1:-1;local(sx*.2,o.desk[0],o.desk[1],g);poleA.set(sx*1,-.7,-.2).transformDirection(g.matrixWorld);reach(bones['arm'+s],bones['fore'+s],bones['hand'+s],tgt,poleA,W.desk)}
        if(W.podium>.01)for(const s of ['L','R']){const sx=s==='L'?1:-1;local(sx*.27,1.16,.36,g);poleA.set(sx*1,-.5,-.7).transformDirection(g.matrixWorld);reach(bones['arm'+s],bones['fore'+s],bones['hand'+s],tgt,poleA,W.podium)}
        if(W.hold>.01)for(const s of ['L','R']){const sx=s==='L'?1:-1;local(sx*.33,1.33,.55,g);poleA.set(sx*1,-.8,-.3).transformDirection(g.matrixWorld);reach(bones['arm'+s],bones['fore'+s],bones['hand'+s],tgt,poleA,W.hold)}
        if(W.wave>.01){local(.34+Math.sin(t*8.5)*.09,1.74+Math.cos(t*8.5)*.03,.16,g);poleA.set(1,-.5,-.1).transformDirection(g.matrixWorld);reach(bones.armL,bones.foreL,bones.handL,tgt,poleA,W.wave)}
        if(W.shake>.01){if(P.shakeAt)tgt.copy(P.shakeAt);else local(-.12,1.05,.45,g);tgt.y+=Math.sin(t*9)*.022*W.shake;poleA.set(-1,-.9,-.3).transformDirection(g.matrixWorld);reach(bones.armR,bones.foreR,bones.handR,tgt,poleA,W.shake)}
        if(W.cap>.01){bones.head.getWorldPosition(tgt);tmp.set(-.1,.16,.1).transformDirection(g.matrixWorld).multiplyScalar(.19);tgt.add(tmp);poleA.set(-1,.1,.4).transformDirection(g.matrixWorld);reach(bones.armR,bones.foreR,bones.handR,tgt,poleA,W.cap)}
      }}}}
}

/* ---------- load everything ---------- */
export async function loadCast(){
  const [moves,pick,gm]=await Promise.all([load('./assets/moves.json'),load('./assets/pick.json'),load('./assets/gm.json')]);
  const src={scene:moves.scene,rest:new Map(),pose:new Map()};moves.scene.updateMatrixWorld(true);
  moves.scene.traverse(o=>{src.pose.set(o,{p:o.position.clone(),q:o.quaternion.clone()});if(o.name.startsWith('mixamorig'))src.rest.set(o.name.slice(9),o.getWorldQuaternion(Q()))});
  src.hips0=moves.scene.getObjectByName('mixamorigHips').getWorldPosition(V());
  const clipsFor=g=>{const out={};for(const n of ['idle','walk']){const c=moves.animations.find(a=>a.name===n);if(c)out[n]=retarget(src,c,g.scene)}return out};
  tpose(gm.scene);const hc=clipsFor(gm),pc=clipsFor(pick);
  const gmLooks=(i,{tint,show})=>{const L=[[0x3a342c,true,true],[0x1d3442,false,false],[0x4a4a50,true,false],[0x141c33,false,true]][i%4];tint('Wolf3D_Outfit_Top',L[0],2.1);tint('Wolf3D_Outfit_Bottom',L[0],1.9);show(/Headwear/,L[1]);show(/Beard/,L[2])};
  return {
    // the commissioner: the suited man, navy suit, no hat
    host:()=>build(gm,hc,{looks:gmLooks,grey:['Wolf3D_Outfit_Top','Wolf3D_Outfit_Bottom']}),
    // the pick: one base model, restyled per team (skin tone, shirt, trousers, height)
    pick:()=>build(pick,pc,{tint:['outfit_top'],grey:[],tintK:1.9,capR:.118,capY:.1,capZ:.02,styles:true}),
    guest:()=>build(pick,{idle:pc.idle},{tint:['outfit_top'],tintK:1.6,seatY:.6}),
    gm:()=>build(gm,{idle:null},{looks:gmLooks,grey:['Wolf3D_Outfit_Top','Wolf3D_Outfit_Bottom'],desk:[.84,.36],seatY:.6})};
}
