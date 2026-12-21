// Draft Night 3D stage: an original arena set, characters, camera work, lights and sound.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadCast,makePerson} from './people.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const ease=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2, lin=k=>k, out=k=>1-Math.pow(1-k,3);
const DISPLAY='"Big Shoulders Display","Arial Narrow",Impact,sans-serif';
const ROOM=60; // x offset of the meeting room set

export function createStage(el){
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const S={skipping:false,sound:true}, tweens=[];
  /* ---------- time: tweens that a skip can finish at once ---------- */
  function tw(ms,fn,e=lin){if(S.skipping||reduce||ms<=0){fn(1);return Promise.resolve()}return new Promise(res=>tweens.push({t:0,ms,fn,e,res}))}
  const wait=ms=>tw(ms,()=>{});
  function skip(){S.skipping=true;for(const t of tweens.splice(0)){t.fn(1);t.res()}}
  function stepTweens(dt){for(let i=tweens.length-1;i>=0;i--){const t=tweens[i];t.t+=dt*1000;const k=Math.min(1,t.t/t.ms);t.fn(t.e(k));if(k>=1){tweens.splice(tweens.indexOf(t),1);t.res()}}}

  /* ---------- sound: synthesized, nothing recorded ---------- */
  let ac=null,noise=null;
  function audio(){if(!S.sound)return null;try{if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)();const b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;noise=b}if(ac.state==='suspended')ac.resume();return ac}catch(e){return null}}
  function nz(type,f,q,g0,env,dur){const a=audio();if(!a||S.skipping)return;const s=a.createBufferSource();s.buffer=noise;s.loop=true;const fl=a.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=a.createGain(),t=a.currentTime;g.gain.setValueAtTime(g0,t);env(g.gain,t);s.connect(fl).connect(g).connect(a.destination);s.start(t);s.stop(t+dur)}
  const sfx={
    // the crowd, murmur, whoosh and shutter sounds were made from filtered noise and read as static, so they are silent now
    roar(){},murmur(){},shutter(){},whoosh(){},
    thump(){const a=audio();if(!a||S.skipping)return;const t=a.currentTime;for(const d of [0,.22]){const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(70,t+d);o.frequency.exponentialRampToValueAtTime(42,t+d+.16);g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(d?.22:.32,t+d+.015);g.gain.exponentialRampToValueAtTime(.0001,t+d+.2);o.connect(g).connect(a.destination);o.start(t+d);o.stop(t+d+.22)}},
    sting(){const a=audio();if(!a||S.skipping)return;const t=a.currentTime;[[220,0],[330,.09],[440,.18],[660,.27],[880,.36]].forEach(([f,d])=>{for(const m of [1,2.005]){const o=a.createOscillator(),g=a.createGain();o.type=m===1?'sawtooth':'triangle';o.frequency.value=f*m;const lp=a.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2400;g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.07/m,t+d+.03);g.gain.exponentialRampToValueAtTime(.0001,t+d+1.6);o.connect(lp).connect(g).connect(a.destination);o.start(t+d);o.stop(t+d+1.7)}});
      const o=a.createOscillator(),g=a.createGain();o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(38,t+.9);g.gain.setValueAtTime(.35,t);g.gain.exponentialRampToValueAtTime(.0001,t+1.2);o.connect(g).connect(a.destination);o.start(t);o.stop(t+1.3)}
  };

  /* ---------- renderer ---------- */
  let renderer=null;
  try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}catch(e){}
  if(!renderer)return{ok:false,wait,skip,state:S,sfx,setMachine(){},drawBall:()=>wait(600),setReps(){},react:()=>wait(300),setShow(){},setBrand(){},screen(){},idle(){},announce:()=>wait(900),reveal:()=>wait(600),walkOn:()=>wait(2500),showCard:()=>wait(300),flipCard:()=>wait(700),settle(){},setSound(v){S.sound=v}};
  const small=()=>el.clientWidth<640;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  el.prepend(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x02040a);scene.fog=new THREE.FogExp2(0x0a0c12,.006);
  const camera=new THREE.PerspectiveCamera(36,2.2,.1,120);
  // smooth edges: the whole frame is rendered into a multisampled target before the glow is added
  const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:small()?2:4}));composer.addPass(new RenderPass(scene,camera));
  // arena light for reflections: a dark hall with a few soft panels, baked once into an environment map
  {const es=new THREE.Scene(),pm=new THREE.PMREMGenerator(renderer),pan=(c,k,w,h,x,y,z)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,1,0);es.add(m)};
    es.add(new THREE.Mesh(new THREE.BoxGeometry(40,24,40),new THREE.MeshBasicMaterial({color:0x05070d,side:THREE.BackSide})));
    pan(0xfff2e0,7,7,3,0,8,7);pan(0x4f7dff,5,5,7,-12,5,-3);pan(0xffc45a,4,5,7,12,5,-3);pan(0x2f6bff,2.2,14,5,0,4,-9);pan(0xffffff,1.2,10,2,0,1,12);
    scene.environment=pm.fromScene(es,.03).texture;scene.environmentIntensity=.75;pm.dispose()}
  const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.22,.6,.97);composer.addPass(bloom);composer.addPass(new OutputPass());

  /* ---------- canvas textures: the big screen, banners, podium plate ---------- */
  const brand={league:'',year:'',logo:null}, scr={eyebrow:'',big:'',sub:'',flash:0};
  const mkCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  const ctex=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t};
  const scrC=mkCanvas(1600,904),scrT=ctex(scrC),banC=mkCanvas(256,768),banT=ctex(banC),podC=mkCanvas(256,256),podT=ctex(podC),wallC=mkCanvas(512,256),wallT=ctex(wallC);
  const sideC=[mkCanvas(256,768),mkCanvas(256,768)],sideT=sideC.map(ctex),boardC=[mkCanvas(512,768),mkCanvas(512,768)],boardT=boardC.map(ctex),bigC=mkCanvas(2048,266),bigT=ctex(bigC),headC=mkCanvas(1600,96),headT=ctex(headC),decC=mkCanvas(512,512),decT=ctex(decC);
  const show={teams:[],clock:null,board:null},logos=new Map();
  function fit(g,text,weight,max,min,width){let s=max;do{g.font=`${weight} ${s}px ${DISPLAY}`;if(g.measureText(text).width<=width)break;s-=6}while(s>min);return s}
  function initials(){return (brand.league||'DN').split(/\s+/).map(w=>w[0]).join('').slice(0,3).toUpperCase()}
  function emblem(g,cx,cy,r){ // league logo, or a monogram shield until one is uploaded
    if(brand.logo){g.save();g.beginPath();g.arc(cx,cy,r,0,7);g.clip();g.drawImage(brand.logo,cx-r,cy-r,r*2,r*2);g.restore();g.lineWidth=r*.06;g.strokeStyle='#f0b429';g.beginPath();g.arc(cx,cy,r,0,7);g.stroke();return}
    g.save();g.translate(cx,cy);g.beginPath();g.moveTo(-r*.8,-r*.9);g.lineTo(r*.8,-r*.9);g.lineTo(r*.8,r*.2);g.quadraticCurveTo(r*.8,r*.8,0,r);g.quadraticCurveTo(-r*.8,r*.8,-r*.8,r*.2);g.closePath();g.fillStyle='#0b1533';g.fill();g.lineWidth=r*.09;g.strokeStyle='#f0b429';g.stroke();
    g.fillStyle='#f3efe6';g.textAlign='center';g.textBaseline='middle';g.font=`900 ${r*.9}px ${DISPLAY}`;g.fillText(initials(),0,-r*.05);g.restore()}
  function drawScreen(){const g=scrC.getContext('2d'),W=1600,H=904;
    const bg=g.createRadialGradient(W/2,H*.4,60,W/2,H/2,W*.7);bg.addColorStop(0,'#1d3f9c');bg.addColorStop(.6,'#0b1a4a');bg.addColorStop(1,'#050b22');g.fillStyle=bg;g.fillRect(0,0,W,H);
    g.save();g.globalAlpha=.13;g.strokeStyle='#8fb0ff';g.lineWidth=2;for(let i=-H;i<W;i+=70){g.beginPath();g.moveTo(i,H);g.lineTo(i+H,0);g.stroke()}g.restore();
    g.save();g.globalAlpha=.1;emblem(g,W-190,H/2,260);g.globalAlpha=.1;emblem(g,190,H/2,260);g.restore();
    g.textAlign='center';g.textBaseline='middle';
    g.fillStyle='#f0b429';g.font=`800 54px ${DISPLAY}`;g.letterSpacing='12px';g.fillText((scr.eyebrow||'').toUpperCase(),W/2,170);g.letterSpacing='0px';
    const big=(scr.big||'').toUpperCase();let lines=[big];g.font=`900 150px ${DISPLAY}`;
    if(g.measureText(big).width>W*.86&&big.includes(' ')){const w=big.split(' ');let best=1,bd=1e9;for(let i=1;i<w.length;i++){const d=Math.abs(w.slice(0,i).join(' ').length-w.slice(i).join(' ').length);if(d<bd){bd=d;best=i}}lines=[w.slice(0,best).join(' '),w.slice(best).join(' ')]}
    const size=Math.min(...lines.map(l=>fit(g,l,900,lines.length>1?170:230,60,W*.86)));g.font=`900 ${size}px ${DISPLAY}`;
    g.fillStyle='#fff';g.shadowColor='rgba(120,170,255,.8)';g.shadowBlur=30;const mid=scr.sub?450:480;
    lines.forEach((l,i)=>g.fillText(l,W/2,mid+(i-(lines.length-1)/2)*size*.92));g.shadowBlur=0;
    if(scr.sub){g.fillStyle='#cdd8f5';g.font=`600 46px ${DISPLAY}`;g.letterSpacing='4px';g.fillText(scr.sub.toUpperCase(),W/2,mid+lines.length*size*.5+50);g.letterSpacing='0px'}
    g.fillStyle='rgba(0,0,0,.22)';for(let y=0;y<H;y+=4)g.fillRect(0,y,W,1.5);
    g.fillStyle='#f0b429';g.fillRect(0,H-14,W,14);
    if(scr.flash>0){g.fillStyle=`rgba(255,255,255,${scr.flash})`;g.fillRect(0,0,W,H)}
    scrT.needsUpdate=true}
  function logoImg(src){if(!src)return null;let im=logos.get(src);if(!im){im=new Image();im.onload=()=>{im.ok=true;drawSides();drawBoards();drawBig()};im.src=src;logos.set(src,im)}return im.ok?im:null}
  function badge(g,cx,cy,r,color,text,logo){ // team mark: the uploaded logo in a team-colour ring, or a shield with initials
    const li=logoImg(logo);if(li){g.save();g.beginPath();g.arc(cx,cy,r*.92,0,7);g.clip();const k=Math.max(r*1.84/li.width,r*1.84/li.height);g.drawImage(li,cx-li.width*k/2,cy-li.height*k/2,li.width*k,li.height*k);g.restore();g.lineWidth=r*.12;g.strokeStyle=color;g.beginPath();g.arc(cx,cy,r*.92,0,7);g.stroke();return}
    g.save();g.translate(cx,cy);g.beginPath();g.moveTo(-r*.82,-r*.92);g.lineTo(r*.82,-r*.92);g.lineTo(r*.82,r*.12);g.quadraticCurveTo(r*.82,r*.72,0,r);g.quadraticCurveTo(-r*.82,r*.72,-r*.82,r*.12);g.closePath();
    const c=new THREE.Color(color),gr=g.createLinearGradient(0,-r,0,r);gr.addColorStop(0,'#'+c.clone().lerp(new THREE.Color(0xffffff),.18).getHexString());gr.addColorStop(1,'#'+c.clone().multiplyScalar(.55).getHexString());g.fillStyle=gr;g.fill();g.lineWidth=r*.09;g.strokeStyle='rgba(255,255,255,.92)';g.stroke();
    g.fillStyle='rgba(0,0,0,.22)';g.fillRect(-r*.78,-r*.88,r*1.56,r*.34);g.textAlign='center';g.textBaseline='middle';g.font=`900 ${r*(text.length>2?.7:.9)}px ${DISPLAY}`;g.lineWidth=r*.1;g.strokeStyle='rgba(0,0,0,.55)';g.strokeText(text,0,r*.1);g.fillStyle='#fff';g.fillText(text,0,r*.1);g.restore()}
  function panel(g,W,H,top='#12296e',bot='#060c26'){const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,top);gr.addColorStop(1,bot);g.fillStyle=gr;g.fillRect(0,0,W,H);g.fillStyle='rgba(0,0,0,.2)';for(let y=0;y<H;y+=4)g.fillRect(0,y,W,1.4)}
  function drawSides(){const ck=show.clock,tm=ck&&show.teams[ck.team];
    sideC.forEach((cv,i)=>{const g=cv.getContext('2d');g.textAlign='center';g.textBaseline='middle';
      if(!tm){panel(g,256,768);g.fillStyle='#f0b429';g.fillRect(0,0,256,10);g.fillRect(0,758,256,10);emblem(g,128,150,92);g.save();g.translate(128,520);g.rotate(-Math.PI/2);g.fillStyle='#fff';const t=(brand.league||'Draft Night').toUpperCase();fit(g,t,900,120,40,440);g.fillText(t,0,-10);g.fillStyle='#f0b429';g.font=`800 40px ${DISPLAY}`;g.fillText(`${brand.year||''} DRAFT`,0,80);g.restore()}
      else if(i===0){panel(g,256,768);g.fillStyle=tm.color;g.fillRect(0,0,256,14);g.fillRect(0,754,256,14);g.fillStyle='#f0b429';g.font=`800 46px ${DISPLAY}`;g.fillText('ROUND '+ck.round,128,110);g.fillStyle='#cdd8f5';g.font=`800 60px ${DISPLAY}`;g.fillText('PICK',128,250);g.fillStyle='#fff';const n=String(ck.pick);g.font=`900 ${n.length>2?170:250}px ${DISPLAY}`;g.shadowColor='rgba(120,170,255,.8)';g.shadowBlur=24;g.fillText(n,128,430);g.shadowBlur=0;g.fillStyle='#f0b429';g.font=`800 40px ${DISPLAY}`;g.fillText('ON THE CLOCK',128,650)}
      else{const c=new THREE.Color(tm.color);panel(g,256,768,'#'+c.clone().multiplyScalar(.75).getHexString(),'#'+c.clone().multiplyScalar(.16).getHexString());g.fillStyle='#fff';g.fillRect(0,0,256,8);g.fillRect(0,760,256,8);badge(g,128,250,104,tm.color,tm.abbr,tm.logo);g.fillStyle='#fff';const w=tm.name.toUpperCase().split(/\s+/);let lines=[''];for(const x of w){const l=lines[lines.length-1];if((l+' '+x).trim().length>11&&l)lines.push(x);else lines[lines.length-1]=(l+' '+x).trim()}lines=lines.slice(0,4);lines.forEach((l,j)=>{fit(g,l,900,62,26,224);g.fillText(l,128,470+j*64)})}
      sideT[i].needsUpdate=true})}
  function drawBoards(){const n=show.teams.length,half=Math.ceil(n/2)||1;
    boardC.forEach((cv,bi)=>{const g=cv.getContext('2d');panel(g,512,768,'#0c1a48','#04081c');g.fillStyle='#f0b429';g.fillRect(0,0,512,8);g.textBaseline='middle';
      g.textAlign='left';g.fillStyle='#f0b429';g.font=`800 34px ${DISPLAY}`;g.fillText(bi?'DRAFT ORDER':(brand.league||'DRAFT').toUpperCase(),26,44);
      const list=show.teams.map((t,i)=>({t,i})).slice(bi*half,bi*half+half),rh=Math.min(132,(768-90)/Math.max(1,list.length));
      list.forEach(({t,i},j)=>{const y=82+j*rh,on=show.clock&&show.clock.team===i;if(on){g.fillStyle=t.color;g.globalAlpha=.9;g.fillRect(0,y,512,rh-8);g.globalAlpha=1;g.fillStyle='#fff';g.fillRect(0,y,10,rh-8)}else{g.fillStyle='rgba(255,255,255,.05)';g.fillRect(14,y,484,rh-8)}
        badge(g,26+rh*.36,y+(rh-8)/2,rh*.36,t.color,t.abbr,t.logo);g.fillStyle='#fff';g.textAlign='left';const nm=t.name.toUpperCase();fit(g,nm,900,Math.min(52,rh*.42),22,512-(60+rh*.72));g.fillText(nm,44+rh*.72,y+(rh-8)/2+2)});
      boardT[bi].needsUpdate=true})}
  // the draft board: every slot of the draft, filled in as picks are made
  function drawBig(){const g=bigC.getContext('2d'),W=2048,H=266,b=show.board;g.fillStyle='#05070c';g.fillRect(0,0,W,H);g.textBaseline='middle';
    if(!b||!b.teams){g.textAlign='center';g.fillStyle='#f0b429';g.letterSpacing='14px';g.font=`900 120px ${DISPLAY}`;g.fillText(`${(brand.league||'DRAFT NIGHT')} DRAFT ${brand.year||''}`.toUpperCase(),W/2,H/2+6);g.letterSpacing='0px';bigT.needsUpdate=true;return}
    const T=b.teams,rows=T<=12?Math.min(6,Math.ceil(T/2)):Math.ceil(T/3),cpr=Math.ceil(T/rows),maxR=Math.max(1,Math.floor(8/cpr)),nR=Math.min(b.rounds,maxR),cur=Math.floor(Math.min(b.slots.length-1,b.at)/T),r0=Math.max(0,Math.min(b.rounds-nR,cur-nR+1));
    const bw=W/nR,cw=(bw-46)/cpr,rh=(H-12)/rows;
    for(let r=0;r<nR;r++){const R=r0+r,x0=r*bw;g.fillStyle='#f0b429';g.fillRect(x0+6,6,30,H-12);g.save();g.translate(x0+21,H/2);g.rotate(-Math.PI/2);g.textAlign='center';g.fillStyle='#1a1300';g.font=`900 22px ${DISPLAY}`;g.fillText('ROUND '+(R+1),0,1);g.restore();
      for(let i=0;i<T;i++){const k=R*T+i,sl=b.slots[k];if(!sl)continue;const c=Math.floor(i/rows),rr=i%rows,x=x0+42+c*cw,y=6+rr*rh,tm=show.teams[sl.team],on=k===b.at;
        g.fillStyle=on?(tm?tm.color:'#f0b429'):sl.name?'#101a36':'#0b0f1a';g.fillRect(x,y,cw-5,rh-4);if(on){g.strokeStyle='#fff';g.lineWidth=3;g.strokeRect(x+1.5,y+1.5,cw-8,rh-7)}
        g.textAlign='left';g.fillStyle=on?'#fff':'#f0b429';g.font=`800 ${Math.min(22,rh*.5)}px ${DISPLAY}`;g.fillText(String(k+1),x+6,y+rh/2);
        if(tm)badge(g,x+50,y+rh/2-2,Math.min(17,rh*.4),tm.color,tm.abbr,tm.logo);
        g.fillStyle=sl.name?'#fff':on?'#fff':'#7f8aa6';const tx=(sl.name||(tm?tm.abbr:'')).toUpperCase();fit(g,tx,sl.name?900:700,Math.min(27,rh*.62),12,cw-84);g.fillText(tx,x+72,y+rh/2+1)}}
    bigT.needsUpdate=true}
  function drawBrand(){drawSides();drawBoards();drawBig();
    let g=headC.getContext('2d');g.fillStyle='#070b1a';g.fillRect(0,0,1600,96);g.fillStyle='#f0b429';g.fillRect(0,0,1600,5);g.fillRect(0,91,1600,5);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';const ht=`${brand.year||''} ${(brand.league||'Draft Night')} DRAFT`.toUpperCase().trim();g.letterSpacing='10px';fit(g,ht,900,70,30,1450);g.fillText(ht,800,50);g.letterSpacing='0px';headT.needsUpdate=true;
    g=decC.getContext('2d');g.clearRect(0,0,512,512);g.strokeStyle='rgba(240,180,41,.9)';g.lineWidth=10;g.beginPath();g.arc(256,256,240,0,7);g.stroke();g.lineWidth=3;g.beginPath();g.arc(256,256,222,0,7);g.stroke();emblem(g,256,256,170);decT.needsUpdate=true;
    g=podC.getContext('2d');g.fillStyle='#0a1230';g.fillRect(0,0,256,256);emblem(g,128,128,100);podT.needsUpdate=true;
    g=wallC.getContext('2d');g.fillStyle='#0d1836';g.fillRect(0,0,512,256);emblem(g,90,128,62);g.textAlign='left';g.textBaseline='middle';g.fillStyle='#fff';const n=(brand.league||'Draft Night').toUpperCase();fit(g,n,900,90,30,320);g.fillText(n,175,110);g.fillStyle='#f0b429';g.font=`800 34px ${DISPLAY}`;g.fillText('FRONT OFFICE',177,175);wallT.needsUpdate=true}

  /* ---------- the arena ---------- */
  const std=(c,r=.8,m=0,x={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m,...x});
  const glow=(c,k=1)=>new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),toneMapped:false});
  const add=(m,p)=>{(p||scene).add(m);return m};
  const box=(w,h,d,mat,x,y,z,p)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);return add(m,p)};
  let mirror=null;
  // stage floor: tan carpet, as in a theatre draft hall (no mirror finish)
  const gloss=new THREE.Mesh(new THREE.PlaneGeometry(30,10),std(0x8d6f4d,.95,0));gloss.rotation.x=-Math.PI/2;gloss.position.set(0,.004,-.5);gloss.receiveShadow=true;add(gloss);
  box(30,1.2,.3,std(0x4a2f18,.6),0,-.6,4.6);box(30,.06,.08,std(0x7a4f28,.5),0,.0,4.52);
  box(60,.2,14,std(0x030408,1),0,-1.3,10);
  box(60,16,.3,std(0x04060e,.95),0,6,-5.4);
  // back wall: an arched draft hall with a blue wall, a blank board and a blank screen (image made in Google Flow). The live board and screen sit exactly over the blank ones.
  {const bt=new THREE.TextureLoader().load(new URL('./assets/backdrop.jpg',import.meta.url).href);bt.colorSpace=THREE.SRGBColorSpace;bt.anisotropy=8;
    const bw=new THREE.Mesh(new THREE.PlaneGeometry(26,14.623),new THREE.MeshBasicMaterial({map:bt,toneMapped:false,fog:false,color:new THREE.Color(.92,.92,.92)}));bw.position.set(0,4.953,-5.22);add(bw)}

  const screenMesh=new THREE.Mesh(new THREE.PlaneGeometry(5.96,3.37),new THREE.MeshBasicMaterial({map:scrT,toneMapped:false}));screenMesh.position.set(0,2.505,-5.17);add(screenMesh);
  const lit=(map,w,h,x,y,z,k=.8)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,toneMapped:false,color:new THREE.Color(k,k,k)}));m.position.set(x,y,z);return add(m)};
  // header sign over the main screen, a light ribbon under it, team boards either side, the league mark on the floor
  lit(bigT,14.05,1.82,0,5.78,-5.17,.95);lit(headT,5.96,.36,0,4.53,-5.16,.9);
  for(const s of [-1,1]){box(2.9,4.3,.12,std(0x1b120a,.5,.2),s*9.1,2.55,-5.12);lit(boardT[s<0?0:1],2.7,4.05,s*9.1,2.55,-5.04,.85)}
  {const d=new THREE.Mesh(new THREE.PlaneGeometry(3.4,3.4),new THREE.MeshBasicMaterial({map:decT,transparent:true,opacity:.5,depthWrite:false,toneMapped:false}));d.rotation.x=-Math.PI/2;d.position.set(-1.6,.012,1.3);add(d)}
  // stage front: steps down to the floor and a lit edge
  for(let i=0;i<3;i++)box(5,.2,.34,std(0x0a0e1a,.5,.3),-1.6,-.1-i*.2,4.9+i*.34);
  for(const s of [-1,1]){lit(sideT[s<0?0:1],1.35,4.05,s*5.0,2.55,-5.04,.88);box(1.5,4.2,.12,std(0x1b120a,.5,.2),s*5.0,2.55,-5.12);}
  const strips=[];
  // truss, fixtures and beams

  const beamMat=c=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,fog:false,uniforms:{c:{value:new THREE.Color(c)},o:{value:.3}},
    vertexShader:'varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader:'uniform vec3 c;uniform float o;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float e=pow(abs(dot(vN,vV)),1.6);gl_FragColor=vec4(c,o*e*smoothstep(0.,.95,vUv.y));}'});
  const beams=[];
  // podium
  const pod=new THREE.Group();pod.position.set(2.3,0,.75);add(pod);
  box(.78,1.08,.46,std(0x0b1024,.35,.6),0,.54,0,pod).castShadow=true;box(.9,.05,.56,std(0x1b2547,.3,.7),0,1.1,0,pod);box(.8,.03,.02,glow(0xf0b429,1.4),0,1.0,.235,pod);
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(.5,.5),new THREE.MeshBasicMaterial({map:podT,toneMapped:false,color:0xdddddd}));plate.position.set(0,.6,.232);pod.add(plate);
  const mic=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.3,6),std(0x888888,.3,.9));mic.position.set(.33,1.26,.12);mic.rotation.x=-.5;pod.add(mic);
  // lights
  add(new THREE.HemisphereLight(0xfff0dc,0x4a3824,1.25));
  const spot=(c,i,x,y,z,tx,ty,tz,ang=.5,pen=.6)=>{const l=new THREE.SpotLight(c,i,40,ang,pen,1.3);l.position.set(x,y,z);l.target.position.set(tx,ty,tz);add(l);add(l.target);return l};
  const key=spot(0xfff0dc,150,1,10,10,1,1,0,.62,.8);key.castShadow=!small();key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;key.shadow.normalBias=.02;key.shadow.radius=3;
  spot(0xffe2b0,90,-9,8,6,-3,1,.5,.7);spot(0xffe2b0,90,9,8,6,4,1,.5,.7);
  {const rim=new THREE.DirectionalLight(0x7fa4ff,1.1);rim.position.set(0,7,-7);rim.target.position.set(0,0,8);add(rim);add(rim.target)}
  const follow=spot(0xffffff,0,-3,9.5,8,0,1,1,.085,.5);
  const flashL=new THREE.DirectionalLight(0xffffff,0);flashL.position.set(0,2,10);add(flashL);
  // crowd, phones and camera flashes
  const CR=5,CC=56,CNT=CR*CC,M=new THREE.Matrix4();
  const fan=mergeGeometries([new THREE.CapsuleGeometry(.17,.34,3,10).scale(1.25,1,.7).translate(0,.3,0),new THREE.SphereGeometry(.105,12,10).scale(.95,1.18,1).translate(0,.78,0),new THREE.CylinderGeometry(.045,.05,.1,8).translate(0,.64,0)]);
  const crowd=new THREE.InstancedMesh(fan,std(0xffffff,.9),CNT);crowd.receiveShadow=false;
  const seats=[],tones=[0x0b0e16,0x11151f,0x161a26,0x0d1420,0x1a1614,0x0a1a1c,0x1c1424],cc=new THREE.Color();
  for(let i=0;i<CNT;i++){const row=i%CR,col=(i/CR|0),x=-16+(col+(row%2)*.5)*.585+(Math.random()-.5)*.12,z=6.45+row*.92,y=-.9+row*.2+Math.random()*.1,sc=.92+Math.random()*.16;seats.push([x,y,z,sc,Math.random()*6]);
    M.makeScale(sc,sc,sc).setPosition(x,y,z);crowd.setMatrixAt(i,M);crowd.setColorAt(i,cc.set(tones[(Math.random()*tones.length)|0]))}
  crowd.instanceColor.needsUpdate=true;add(crowd);
  // team tables: blue cloths, open laptops, one row facing the stage
  for(let i=0;i<9;i++){const x=-12.4+i*3.1;if(Math.abs(x+1.6)<2.9)continue;box(2.6,.78,.8,std(0x1c3f8f,.9),x,-.82,5.85);box(2.66,.03,.86,std(0x2a55b8,.85),x,-.42,5.85);for(const dx of [-.7,.25]){const lp=box(.34,.22,.02,glow(0xbfd4ff,.9),x+dx,-.29,5.98);lp.rotation.x=.25;box(.34,.015,.24,std(0x1a1c22,.4,.6),x+dx,-.4,5.84)}}
  const fg=mkCanvas(64,64),fgc=fg.getContext('2d'),rg=fgc.createRadialGradient(32,32,0,32,32,32);rg.addColorStop(0,'#fff');rg.addColorStop(.25,'rgba(255,255,255,.7)');rg.addColorStop(1,'rgba(255,255,255,0)');fgc.fillStyle=rg;fgc.fillRect(0,0,64,64);const flareT=new THREE.CanvasTexture(fg);
  const flashes=[];for(let i=0;i<70;i++){const s=seats[(i*37)%CNT],sp=new THREE.Sprite(new THREE.SpriteMaterial({map:flareT,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:0,fog:false}));sp.position.set(s[0],s[1]+.75,s[2]-.2);sp.scale.setScalar(.9);add(sp);flashes.push(sp)}
  for(let i=0;i<16;i++){const s=seats[(i*23+5)%CNT];box(.07,.13,.01,glow(0x9fc0ff,.9),s[0]+.15,s[1]+.72,s[2]-.25)}
  let flashLevel=0;
  // confetti
  const CN=260,conf=new THREE.InstancedMesh(new THREE.PlaneGeometry(.07,.11),new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false}),CN),cp=[];conf.frustumCulled=false;conf.visible=false;add(conf);let confT=-1;
  function confetti(color){const cols=[new THREE.Color(color),new THREE.Color(0xf0b429),new THREE.Color(0xffffff)];cp.length=0;for(let i=0;i<CN;i++){cp.push({p:V(-5+Math.random()*12,7+Math.random()*4,-1.5+Math.random()*4),v:V((Math.random()-.5)*.6,-(1.2+Math.random()*1.6),(Math.random()-.5)*.4),r:Math.random()*6,w:2+Math.random()*6});conf.setColorAt(i,cols[i%3].clone().multiplyScalar(1.3))}conf.instanceColor.needsUpdate=true;conf.visible=true;confT=0}

  /* ---------- lottery card: held up at the podium, then flipped ---------- */
  const cbC=mkCanvas(768,512),cbT=ctex(cbC),cfC=mkCanvas(768,512),cfT=ctex(cfC);
  const card=new THREE.Group();card.visible=false;add(card);
  const cardSide=(t,z,ry)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(.84,.56),new THREE.MeshBasicMaterial({map:t,toneMapped:false,color:0xd0d0d0}));m.position.z=z;m.rotation.y=ry;card.add(m)};
  cardSide(cbT,.007,0);cardSide(cfT,-.007,Math.PI);box(.86,.58,.012,std(0xf0b429,.4,.6),0,0,0,card).castShadow=true;
  const envC=mkCanvas(768,512),envT=ctex(envC),env=new THREE.Mesh(new THREE.PlaneGeometry(.88,.6),new THREE.MeshBasicMaterial({map:envT,toneMapped:false,color:0xd8d8d8,side:THREE.DoubleSide}));env.position.z=-.02;env.rotation.y=Math.PI;env.visible=false;card.add(env);let cardStyle='card';
  function drawEnvelope(label){const g=envC.getContext('2d');g.fillStyle='#efe6d2';g.fillRect(0,0,768,512);g.strokeStyle='#b9a987';g.lineWidth=6;g.strokeRect(6,6,756,500);g.beginPath();g.moveTo(8,8);g.lineTo(384,300);g.lineTo(760,8);g.stroke();g.beginPath();g.moveTo(8,504);g.lineTo(300,250);g.moveTo(760,504);g.lineTo(468,250);g.stroke();
    g.fillStyle='#8a1c1c';g.beginPath();g.arc(384,300,62,0,7);g.fill();g.strokeStyle='#5c1010';g.lineWidth=6;g.stroke();emblem(g,384,300,44);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#3a2f1c';g.font=`900 76px ${DISPLAY}`;g.fillText(label.toUpperCase(),384,440);envT.needsUpdate=true}
  function drawCardBack(label){const g=cbC.getContext('2d');const gr=g.createLinearGradient(0,0,768,512);gr.addColorStop(0,'#16308a');gr.addColorStop(1,'#070e2c');g.fillStyle=gr;g.fillRect(0,0,768,512);g.strokeStyle='#f0b429';g.lineWidth=10;g.strokeRect(22,22,724,468);emblem(g,384,215,150);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.font=`900 84px ${DISPLAY}`;g.fillText(label.toUpperCase(),384,430);cbT.needsUpdate=true}
  function drawCardFace(o){const g=cfC.getContext('2d'),c=new THREE.Color(o.color),d=c.clone().multiplyScalar(.35);const gr=g.createLinearGradient(0,0,0,512);gr.addColorStop(0,'#'+c.getHexString());gr.addColorStop(1,'#'+d.getHexString());g.fillStyle=gr;g.fillRect(0,0,768,512);
    g.fillStyle='rgba(0,0,0,.28)';g.fillRect(0,0,768,512);g.fillStyle='#'+c.getHexString();g.fillRect(0,0,768,22);g.fillRect(0,490,768,22);g.strokeStyle='#fff';g.lineWidth=6;g.strokeRect(30,44,708,424);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f0b429';g.font=`800 60px ${DISPLAY}`;g.fillText(o.label.toUpperCase(),384,112);
    const name=o.name.toUpperCase();let lines=[name];g.font=`900 150px ${DISPLAY}`;if(g.measureText(name).width>660&&name.includes(' ')){const w=name.split(' ');let best=1,bd=1e9;for(let i=1;i<w.length;i++){const q=Math.abs(w.slice(0,i).join(' ').length-w.slice(i).join(' ').length);if(q<bd){bd=q;best=i}}lines=[w.slice(0,best).join(' '),w.slice(best).join(' ')]}
    const size=Math.min(...lines.map(l=>fit(g,l,900,lines.length>1?130:170,44,660)));g.font=`900 ${size}px ${DISPLAY}`;g.fillStyle='#fff';g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=14;lines.forEach((l,i)=>g.fillText(l,384,265+(i-(lines.length-1)/2)*size*.95));g.shadowBlur=0;
    if(o.sub){g.fillStyle='#fff';g.font=`600 44px ${DISPLAY}`;g.fillText(o.sub.toUpperCase(),384,415)}cfT.needsUpdate=true}
  async function showCard(label,style='card'){drift=null;cardStyle=style==='envelope'?'envelope':'card';drawCardBack(label);card.visible=true;card.rotation.set(0,0,0);card.scale.setScalar(.78);commish.talk=false;commish.mode='hold';
    env.visible=cardStyle==='envelope';env.position.set(0,0,-.02);env.rotation.set(0,Math.PI,0);env.material.opacity=1;env.material.transparent=false;if(env.visible){drawEnvelope(label);card.rotation.y=Math.PI}
    const a=V(POD[0],1.2,.8),b=V(POD[0],1.37,.8);card.position.copy(a);sfx.whoosh();camCut(V(3.4,1.65,3.9),V(2.3,1.5,.8));camTo(V(2.7,1.6,2.9),V(2.3,1.5,.8),2600,out);await tw(700,k=>card.position.lerpVectors(a,b,k),out)}
  async function flipCard(o,hot){drawCardFace(o);sfx.sting();flashLevel=hot?1:.5;
    if(cardStyle==='envelope'){env.material.transparent=true;await tw(900,k=>{env.position.y=-k*.5;env.rotation.z=k*.5;env.material.opacity=1-k*k;card.scale.setScalar(.78+Math.sin(k*Math.PI)*.08)},ease);env.visible=false}
    else await tw(750,k=>{card.rotation.y=Math.PI*k;card.position.y=1.37+Math.sin(k*Math.PI)*.07;card.scale.setScalar(.78+Math.sin(k*Math.PI)*.1)},ease);
    camTo(V(2.45,1.56,2.35),V(2.3,1.5,.8),2600,out)}

  /* ---------- lottery ball machine: a glass drum of team-coloured balls; one rises out when a pick is drawn ---------- */
  const MX=4.7,MZ=-1.3,MY=1.55,MR=.55,BN=30,machine=new THREE.Group();machine.visible=false;add(machine);
  {const st=new THREE.Mesh(new THREE.CylinderGeometry(.2,.34,1,20),std(0x1b120a,.5,.3));st.position.set(MX,.5,MZ);st.castShadow=true;machine.add(st);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(MR+.01,.025,10,48),std(0xf0b429,.3,.8));ring.position.set(MX,MY,MZ);machine.add(ring);const ring2=ring.clone();ring2.rotation.x=Math.PI/2;machine.add(ring2);
    const glass=new THREE.Mesh(new THREE.SphereGeometry(MR,32,20),new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.05,metalness:0,transparent:true,opacity:.16,depthWrite:false}));glass.position.set(MX,MY,MZ);glass.renderOrder=3;machine.add(glass);
    const tube=new THREE.Mesh(new THREE.CylinderGeometry(.095,.095,.5,16,1,true),new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.05,transparent:true,opacity:.2,depthWrite:false,side:THREE.DoubleSide}));tube.position.set(MX,MY+MR+.22,MZ);machine.add(tube)}
  const ballsM=new THREE.InstancedMesh(new THREE.SphereGeometry(.07,14,10),std(0xffffff,.35,0),BN);ballsM.castShadow=true;machine.add(ballsM);
  const drawn=new THREE.Mesh(new THREE.SphereGeometry(.07,20,14),std(0xffffff,.3,0));drawn.visible=false;machine.add(drawn);
  const bph=Array.from({length:BN},()=>[Math.random()*6,Math.random()*6,Math.random()*6,.6+Math.random()*.8]);let agit=.15,agitGoal=.15,ballT=0;
  function setMachine(on,colors){machine.visible=!!on;if(!on||!colors||!colors.length)return;const c=new THREE.Color();for(let i=0;i<BN;i++)ballsM.setColorAt(i,c.set(colors[i%colors.length]));ballsM.instanceColor.needsUpdate=true}
  function stepMachine(dt){if(!machine.visible)return;agit+=(agitGoal-agit)*Math.min(1,dt*3);ballT+=dt*(1+agit*9);const R=MR-.09;
    for(let i=0;i<BN;i++){const p=bph[i],sp=p[3],x=Math.sin(ballT*sp+p[0]),y=Math.sin(ballT*sp*1.3+p[1]),z=Math.cos(ballT*sp*.9+p[2]),settle=1-agit;
      let px=x*R*.8,py=y*R*.8*(.25+agit*.75)-settle*R*.55,pz=z*R*.8;const l=Math.hypot(px,py,pz);if(l>R){px*=R/l;py*=R/l;pz*=R/l}M.makeTranslation(MX+px,MY+py,MZ+pz);ballsM.setMatrixAt(i,M)}ballsM.instanceMatrix.needsUpdate=true}
  async function drawBall(color){if(!machine.visible)return;drift=null;commish.talk=false;agitGoal=1;camCut(V(MX+1.5,1.75,2.3),V(MX,MY,MZ));camTo(V(MX+.9,1.7,1.2),V(MX,MY+.15,MZ),2600,out);await wait(2300);
    drawn.material.color.set(color);drawn.visible=true;drawn.scale.setScalar(1);const a=V(MX,MY,MZ),b=V(MX,MY+MR+.5,MZ);await tw(1000,k=>drawn.position.lerpVectors(a,b,k),out);sfx.sting();agitGoal=.25;
    await tw(500,k=>drawn.scale.setScalar(1+k*.9),out);await wait(900);drawn.visible=false;agitGoal=.15}

  /* ---------- team reps: one person per lottery team waits on stage and reacts when their pick is called ---------- */
  const reps=new Map();let castLib=null,wantReps=[];
  function setReps(list){wantReps=list||[];if(!castLib||small())return;const keep=new Set(wantReps.map(r=>r.key)),n=wantReps.length,gap=Math.min(1.25,10.4/Math.max(1,n));
    wantReps.forEach((r,i)=>{let p=reps.get(r.key);if(!p){p=makePerson(scene,tw);p.attach(castLib.pick());p.style(r.style);people.push(p);reps.set(r.key,p)}if(!p.leaving){p.set(-9.6+i*gap,-2.7,0);p.mode='stand';p.lookAt=CROWD;p.wave=false}p.g.visible=true});
    for(const [k,p] of reps)if(!keep.has(k)&&!p.leaving)p.g.visible=false}
  async function react(key,mood){const p=reps.get(key);if(!p||!p.g.visible||small())return;drift=null;const x=p.g.position.x,z=p.g.position.z;card.visible=false;
    camCut(V(x+1.5,1.55,z+3.6),V(x,1.42,z));camTo(V(x+.9,1.55,z+2.7),V(x,1.45,z),2400,out);flashLevel=mood==='up'?.8:.2;
    if(mood==='up'){p.wave=true;await wait(2100);p.wave=false}else{p.lookAt=V(x,.1,z+.9);await wait(2100);p.lookAt=null}
    flashLevel=0;p.leaving=true;p.moveTo(-15,z,Math.max(1800,(x+15)/1.5*1000)).then(()=>{p.g.visible=false;p.leaving=false});await wait(900)}

  /* ---------- meeting room set ---------- */
  const room=new THREE.Group();room.position.x=ROOM;add(room);
  box(9,.1,8,std(0x15110d,.55,.1),0,-.05,0,room).receiveShadow=true;box(9,4.2,.2,std(0x101a36,.9),0,2.1,-2.6,room);box(.2,4.2,8,std(0x0c1430,.9),-4.2,2.1,0,room);box(.2,4.2,8,std(0x0c1430,.9),4.2,2.1,0,room);
  const wallSign=new THREE.Mesh(new THREE.PlaneGeometry(2.6,1.3),new THREE.MeshBasicMaterial({map:wallT,toneMapped:false,color:0x999999}));wallSign.position.set(-.2,2.15,-2.49);room.add(wallSign);
  box(2.9,.05,.06,glow(0xf0b429,1.1),-.2,1.42,-2.48,room);
  for(const x of [-3.6,-2.9,2.9,3.6])box(.62,2.1,.5,std(0x18244a,.5,.5),x,1.05,-2.2,room);
  box(1.9,.06,.9,std(0x2a1a10,.35,.1),0,.76,0,room).castShadow=true;box(1.7,.72,.06,std(0x1d120b,.5),0,.38,-.38,room);box(.06,.74,.8,std(0x1d120b,.5),-.9,.37,0,room);box(.06,.74,.8,std(0x1d120b,.5),.9,.37,0,room);
  box(.34,.02,.24,std(0xe8e4da,.8),-.35,.8,.05,room);box(.3,.015,.22,std(0x10131c,.3,.5),.4,.8,-.05,room);
  const lamp=new THREE.Mesh(new THREE.ConeGeometry(.12,.16,16,1,true),glow(0xffd9a0,1.1));lamp.position.set(.72,1.12,-.2);room.add(lamp);box(.02,.34,.02,std(0x333333,.4,.8),.72,.95,-.2,room);
  for(const z of [-.95,1.0]){box(.5,.06,.5,std(0x12161f,.6),0,.48,z,room);box(.5,.6,.06,std(0x12161f,.6),0,.8,z+(z<0?-.24:.24),room)}
  const rl=new THREE.SpotLight(0xffe2b8,38,14,.6,.7,1.3);rl.position.set(ROOM+1.5,3.8,2.5);rl.target.position.set(ROOM,1,-.6);rl.castShadow=!small();rl.shadow.mapSize.set(1024,1024);rl.shadow.bias=-.0004;add(rl);add(rl.target);
  const rl2=new THREE.PointLight(0x5f86ff,7,9,1.6);rl2.position.set(ROOM-2.5,2.6,-1.5);add(rl2);const rl3=new THREE.PointLight(0xffc78a,2.2,5,1.6);rl3.position.set(ROOM+.7,1.2,-.1);add(rl3);

  /* ---------- people: real models, loaded after the set so the stage appears at once ---------- */
  const commish=makePerson(scene,tw),walker=makePerson(scene,tw),gm=makePerson(scene,tw),guest=makePerson(scene,tw);
  const people=[commish,walker,gm,guest];
  const SUITS=[0x4a1226,0x12364a,0x1d3a16,0x38205c,0x4a2812,0x0a3c3c,0x26262b,0x5a0f0f,0x2a2f3a,0x3a3a3a];
  const POD=[2.3,.22],HS=V(1.19,1.03,1.5);
  gm.set(ROOM,-.8,0);gm.mode='sit';guest.set(ROOM,.85,Math.PI);guest.mode='sit';
  commish.set(13,.22,0);walker.set(-14,1.4,Math.PI/2);
  let castReady=false;
  const chip=document.createElement('div');chip.textContent='Loading the cast…';chip.style.cssText='position:absolute;right:1.4cqw;bottom:1.4cqw;font:600 12px system-ui,sans-serif;color:#c9d2e8;background:rgba(4,7,14,.72);border:1px solid rgba(255,255,255,.12);padding:4px 9px;pointer-events:none';el.append(chip);
  loadCast().then(c=>{castLib=c;commish.attach(c.host());walker.attach(c.pick());gm.attach(c.gm());guest.attach(c.guest());commish.look(3);gm.look(gmLook);guest.dress(0x24406e);walker.style(0);castReady=true;chip.remove();setReps(wantReps)}).catch(e=>{console.error('cast',e);chip.textContent='The cast could not load'});
  let gmLook=0;

  /* ---------- camera ---------- */
  const cam={p:V(0,2.6,12.5),t:V(0,2.4,-2)};let drift=null,T=0;
  // only the newest camera move may steer the camera, so an older glide cannot fight a new cut
  let camGen=0;const camCut=(p,t)=>{camGen++;cam.p.copy(p);cam.t.copy(t)};
  function camTo(p,t,ms,e=ease){const p0=cam.p.clone(),t0=cam.t.clone(),g=++camGen;return tw(ms,k=>{if(g!==camGen)return;cam.p.lerpVectors(p0,p,k);cam.t.lerpVectors(t0,t,k)},e)}
  const WIDE=()=>[V(0,2.6,16.5),V(0,4.2,-3)];

  /* ---------- sequences ---------- */
  let mode='wide';const CROWD=V(0,1.4,12);
  function idle(m,gi=0){mode=m;drift=null;card.visible=false;follow.intensity=0;flashLevel=0;walker.setCap(null);walker.capup=false;walker.shakeAt=commish.shakeAt=null;walker.wave=false;walker.lookAt=null;commish.lookAt=m==='podium'?CROWD:null;walker.set(-14,1.4,Math.PI/2);walker.mode='stand';commish.talk=false;gm.talk=false;
    if(m==='meet'){gmLook=gi%3;gm.look(gmLook);gm.talk=true;const side=gi%2?-1:1;camCut(V(ROOM+side*.78,1.42,2.5),V(ROOM-side*.12,1.22,-1));drift=t=>{cam.p.x=ROOM+side*(.78+Math.sin(t*.25)*.08);cam.p.z=2.5-((t*.02)%.3)};return}
    if(m==='podium'){commish.set(POD[0],POD[1],0);commish.mode='podium'}else{commish.set(13,.22,0);commish.mode='stand'}
    camCut(...WIDE());drift=t=>{cam.p.x=Math.sin(t*.13)*2.2;cam.p.y=2.6+Math.sin(t*.09)*.2;cam.t.x=Math.sin(t*.13)*.5}}
  async function announce(){drift=null;sfx.murmur(5);
    if(commish.mode!=='podium'){commish.set(9.5,.22,-Math.PI/2);camCut(V(-7,5.6,10.5),V(2,1.6,0));camTo(V(-1.5,2.4,9.5),V(2,1.5,0),2600);await commish.moveTo(POD[0],POD[1],5200);await commish.turn(0,500)}
    commish.mode='podium';commish.talk=true;sfx.whoosh();camCut(V(4.3,1.62,4.6),V(2.2,1.5,.2));camTo(V(3.6,1.6,3.9),V(2.25,1.52,.2),6000,out)}
  async function reveal(hot){drift=null;sfx.sting();if(hot)sfx.roar(3.5,.16);flashLevel=hot?.9:.25;camCut(V(.4,2.0,8.5),V(0,2.9,-4.6));camTo(V(0,2.2,5.6),V(0,2.9,-4.6),2400,out);
    await tw(700,k=>{scr.flash=(1-k)*.95;drawScreen()});scr.flash=0;drawScreen()}
  async function walkOn(color,big,who=0){drift=null;card.visible=false;commish.talk=false;walker.style(who);walker.setCap(null);walker.set(-9.6,1.5,Math.PI/2);walker.lookAt=CROWD;commish.lookAt=walker;
    follow.intensity=70;flashLevel=.55;sfx.roar(9,.2);if(big)confetti(color);
    camCut(V(-7.4,1.5,5.2),V(-9.2,1.3,1.4));drift=()=>{const x=walker.g.position.x;cam.p.set(x+2.6,1.45,5.4);cam.t.set(x+.2,1.28,1.2)};
    const w=walker.moveTo(.72,1.5,7600);
    await wait(900);walker.wave=true;await wait(1900);walker.wave=false;await wait(500);walker.lookAt=null;walker.capup=true;await wait(800);walker.setCap(color);await wait(600);walker.capup=false;walker.lookAt=commish;
    commish.mode='stand';const c=commish.moveVia([[1.72,.5],[1.66,1.5]],2500);await Promise.all([w,c]);
    await Promise.all([walker.turn(Math.PI/2,420),commish.turn(-Math.PI/2,420)]);
    drift=null;flashLevel=1;walker.shakeAt=commish.shakeAt=HS;walker.mode='shake';commish.mode='shake';camCut(V(1.9,1.5,5.0),V(1.15,1.36,1.7));camTo(V(1.45,1.5,4.5),V(1.17,1.4,1.7),3600,out);
    await wait(1700);walker.lookAt=commish.lookAt=CROWD;await Promise.all([walker.turn(Math.PI/4,800),commish.turn(-Math.PI/4,800)]);await wait(2100);
    walker.mode='stand';commish.mode='stand';walker.lookAt=null;commish.lookAt=null;flashLevel=.35;await wait(450);camCut(...WIDE());camTo(V(0,2.9,17.2),V(0,4.2,-3),3000,out);
    await Promise.all([walker.moveTo(12,1.6,7400),commish.moveVia([[1.72,.5],[POD[0],POD[1]]],2600).then(()=>commish.turn(0,450)).then(()=>{commish.mode='podium'})]);
    follow.intensity=0;flashLevel=0;walker.setCap(null);walker.shakeAt=commish.shakeAt=null}
  function settle(){S.skipping=false;idle(mode==='meet'?'meet':mode)}

  /* ---------- loop ---------- */
  function resize(){const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);composer.setSize(w,h);camera.aspect=w/h;const hf=2*Math.atan(Math.tan(THREE.MathUtils.degToRad(18))*2.2);camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(hf/2)/Math.max(1.2,w/h)));camera.updateProjectionMatrix()}
  new ResizeObserver(resize).observe(el);resize();
  let vis=true;new IntersectionObserver(e=>vis=e[0].isIntersecting).observe(el);
  const clock=new THREE.Clock(),Q=new THREE.Quaternion(),E=new THREE.Euler(),SC=V(1,1,1);let shutterT=0,crowdK=0;
  function frame(){requestAnimationFrame(frame);const d=Math.min(.05,clock.getDelta());if(!S.manual)tick(d)}
  function tick(dt){T+=dt;stepTweens(dt);if(!S.manual&&(!vis||document.hidden))return;
    people.forEach(p=>{if(p.g.visible)p.update(dt,T)});stepMachine(dt);if(drift)drift(T);
    follow.target.position.copy(walker.g.position).setY(1.1);
    beams.forEach(b=>{b.piv.rotation.z=Math.sin(T*.35+b.i*1.3)*.32;b.piv.rotation.x=.25+Math.sin(T*.27+b.i)*.18;b.m.material.uniforms.o.value=mode==='wide'?.16:.3});
    strips.forEach((s,i)=>{const k=.55+.45*Math.sin(T*2.2-i*.55);s.material.color.setRGB(.18*k*1.6,.42*k*1.6,1*k*1.6)});
    let burst=0;for(const f of flashes){const m=f.material;m.opacity*=Math.exp(-dt*16);if(flashLevel>0&&Math.random()<flashLevel*dt*1.1){m.opacity=1;f.scale.setScalar(.7+Math.random()*.9);burst+=1}}
    if(flashLevel>.3||crowdK>.01){crowdK+=((flashLevel>.3?1:0)-crowdK)*Math.min(1,dt*2);for(let i=0;i<CNT;i++){const c=seats[i];M.makeScale(c[3],c[3],c[3]).setPosition(c[0],c[1]+Math.abs(Math.sin(T*5.5+c[4]))*.07*crowdK*(.4+(i%5)*.15),c[2]);crowd.setMatrixAt(i,M)}crowd.instanceMatrix.needsUpdate=true}
    flashL.intensity=Math.max(flashL.intensity*Math.exp(-dt*14),burst?.5+Math.random()*.5:0);
    if(confT>=0){confT+=dt;for(let i=0;i<CN;i++){const c=cp[i];c.p.addScaledVector(c.v,dt);c.p.x+=Math.sin(T*2+c.r)*dt*.5;c.r+=dt*c.w;E.set(c.r,c.r*.7,c.r*.3);Q.setFromEuler(E);M.compose(c.p,Q,SC);conf.setMatrixAt(i,M)}conf.instanceMatrix.needsUpdate=true;if(confT>9){confT=-1;conf.visible=false}}
    camera.position.set(cam.p.x+Math.sin(T*.9)*.012,cam.p.y+Math.sin(T*1.3)*.01,cam.p.z);camera.lookAt(cam.t);
    composer.render()}
  drawScreen();drawBrand();idle('wide');frame();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{drawScreen();drawBrand()});

  return{ok:true,wait,skip,state:S,sfx,idle,announce,reveal,walkOn,showCard,flipCard,settle,tick,setMachine,drawBall,setReps,react,
    setShow(v){show.teams=v.teams||[];show.clock=v.clock||null;show.board=v.board||null;drawSides();drawBoards();drawBig()},
    setSound(v){S.sound=!!v},
    screen(eyebrow,big,sub){scr.eyebrow=eyebrow;scr.big=big;scr.sub=sub||'';drawScreen()},
    setBrand(b){brand.league=b.league;brand.year=b.year;const done=()=>{drawScreen();drawBrand()};
      if(b.logo&&(!brand.logo||brand.logo.src!==b.logo)){const im=new Image();im.onload=()=>{brand.logo=im;done()};im.src=b.logo}else if(!b.logo)brand.logo=null;done()}};
}
