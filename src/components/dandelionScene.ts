import { reduced, listenMotion } from "./motionPreference";

// Seed positions, wind and camera use the flower radius as one unit.
type Vec = { x: number; y: number; z: number };
type Seed = Vec & {
  id:number; size:number; length:number; phase:number; drift:number;
  delay:number; spread:number; start:number; from:number; target:number;
};
type Point = Vec & {k:number};
type Context = CanvasRenderingContext2D;
const tau=2*Math.PI;
const clamp=(v:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
const blend=(a:number,b:number,t:number)=>a+t*(b-a);
const smooth=(a:number)=>a*a*(3-2*a);

function randomSequence(initial:number) {
  let n=initial;
  return () => (n = n*16807%2147483647)/2147483647;
}

function surface(size:number) {
  const c=document.createElement("canvas");
  c.width=c.height=size;
  return c;
}

// Each pappus is a flared, shallow cone of fine bristles. Cache views by angle
// so that perspective changes don't require tracing 20,000 hairs on every frame.
export function bristles(tilt:number,variation:number) {
  const N=216, c=surface(N), g=c.getContext("2d")!;
  const random=randomSequence(23+variation*341);
  g.translate(N/2,N/2);
  const side=Math.sqrt(1-tilt*tilt);
  const count=88;
  g.lineCap="round";
  for(let i=0;i<count;i++) {
    const a=(i+random()*.8)/count*tau, r=(.72+.28*random())*79;
    const curl=(random()-.5)*.22, bend=.36+random()*.38;
    const xy=(u:number) => {
      const t=a+curl*u;
      return [
        r*u*(Math.cos(t)*tilt+side*bend*(1.33-.62*u)),
        r*u*Math.sin(t)
      ] as const;
    };
    const p=xy(.44),q=xy(.8),end=xy(1);
    const col=i%5===0?"255,228,169":i%3===0?"224,230,212":"255,253,235";
    const opacity=(.52+.48*random());
    const stroke=g.createLinearGradient(0,0,end[0],end[1]);
    stroke.addColorStop(0,`rgba(${col},${.78*opacity})`);
    stroke.addColorStop(.63,`rgba(${col},${opacity})`);
    stroke.addColorStop(1,`rgba(${col},${opacity*.24})`);
    g.lineWidth=.68+random()*.78;
    g.strokeStyle=stroke;
    g.beginPath();g.moveTo(0,0);g.bezierCurveTo(...p,...q,...end);g.stroke();
    g.strokeStyle=`rgba(${col},.48)`;g.lineWidth=.56;
    g.beginPath();
    for(let k=0;k<6;k++){
      const t=.26+.68*random(),f=xy(t),s=xy(t+.045);
      const shift=(k%2===0?-1:1)*(1+random()*2.1);
      g.moveTo(f[0],f[1]);g.lineTo(s[0]+shift*Math.sin(a),s[1]-shift*Math.cos(a));
    }
    g.stroke();
  }
  const soft=surface(N);
  const gs=soft.getContext("2d")!;
  gs.filter="blur(2.5px)";gs.drawImage(c,0,0);
  return [c,soft];
}

function buildHead() {
  const random=randomSequence(2459);
  const seeds:Seed[]=[];
  const count=252;
  for(let i=0;i<count;i++){
    const z=1-2*(i+.5)/count;
    const r=Math.sqrt(1-z*z);
    const a=i*2.399963+(.5-random())*.19;
    const x=r*Math.cos(a), y=r*Math.sin(a);
    // A small opening at the bottom leaves space for the stalk.
    if(.28*x+.91*y-.29*z>.94)continue;
    seeds.push({
      x,y,z,id:i, length:.81+random()*.20,size:.165+random()*.10,
      phase:random()*tau,drift:random(),delay:random()*.24+(1-x)*.092,
      spread:0,start:0,from:0,target:0
    });
  }
  return seeds;
}

export function kernel(g:Context,x:number,y:number,angle:number,length:number,w:number,bright:boolean) {
  g.save();g.translate(x,y);g.rotate(angle);
  g.fillStyle=bright?"#ab6d32":"#654222";
  g.beginPath();
  g.moveTo(0,0);
  g.bezierCurveTo(length*.3,-w*1.6,length*.72,-w*.84,length,0);
  g.bezierCurveTo(length*.62,w*.78,length*.28,w*1.48,0,0);
  g.fill();
  g.strokeStyle=bright?"#f2c478":"#bc8547";g.lineWidth=Math.max(.35,w*.26);
  g.beginPath();g.moveTo(length*.08,-w*.14);g.quadraticCurveTo(length*.34,-w*.91,length*.92,0);g.stroke();
  g.strokeStyle="#432c19";g.lineWidth=Math.max(.28,w*.22);
  g.beginPath();g.moveTo(length*.18,w*.33);g.lineTo(length*.81,w*.12);g.stroke();
  g.restore();
}

function stalk(g:Context,cx:number,cy:number,R:number,H:number,lean:number) {
  // Parallel curved fibres give the stem a lit side and a shaded edge.
  const bottom=cx+R*lean;
  const W=R*.042;
  const colors=["#1e2918","#47552a","#85944b","#adac5b","#879340","#616f28","#485821","#37441e","#29361b","#1a2516","#162114"];
  g.save();
  for(let i=0;i<colors.length;i++){
    const u=(i/(colors.length-1)-.5)*2;
    g.strokeStyle=colors[i];g.lineWidth=W*.29;
    const s=W*u;
    g.beginPath();g.moveTo(cx+s,cy);
    g.bezierCurveTo(cx+R*.21+s,cy+R*.56,bottom+R*.07+s*.88,H-R*.55,bottom+s*1.04,H+12);g.stroke();
  }
  const shadow=g.createLinearGradient(0,cy,0,H);
  shadow.addColorStop(0,"rgba(5,12,6,.86)");shadow.addColorStop(.48,"rgba(7,10,5,.1)");shadow.addColorStop(1,"rgba(10,18,15,.89)");
  g.lineWidth=W*2.45;g.strokeStyle=shadow;
  g.beginPath();g.moveTo(cx,cy);g.bezierCurveTo(cx+R*.21,cy+R*.56,bottom+R*.07,H-R*.55,bottom,H+12);g.stroke();
  g.translate(cx,cy);g.rotate(-.29);
  for(let i=-4;i<=4;i++){
    g.rotate((i===-4?-.92:.23));
    g.fillStyle=i%2===0?"#354723":"#4b5b29";
    g.beginPath();g.moveTo(-R*.044,0);
    g.quadraticCurveTo(-R*.065,R*.17,-R*.025,R*(.18+.048*Math.cos(i)));g.quadraticCurveTo(R*.04,R*.12,R*.025,0);g.fill();
  }
  g.restore();
}

function receptacle() {
  const ball=surface(280),g=ball.getContext("2d")!,rnd=randomSequence(212);
  g.translate(140,140);
  const tone=g.createRadialGradient(-46,-65,0,0,0,126);
  tone.addColorStop(0,"#b29362");tone.addColorStop(.56,"#70532b");tone.addColorStop(1,"#29190c");
  g.fillStyle=tone;g.beginPath();g.arc(0,0,118,0,tau);g.fill();
  for(let i=0;i<780;i++){
    const a=i*2.4,r=Math.sqrt(rnd())*118,x=r*Math.sin(a),y=r*Math.cos(a);
    g.fillStyle=rnd()>.4?"#14080180":"#f4d59870";g.beginPath();g.arc(x,y,2+4*rnd(),0,tau);g.fill();
  }
  return ball;
}

const freeSeeds = [
  // positions and facing angles of a few loose seeds caught above the flower
  [1.18,-.89,.21,-1.14,.68], [1.41,-1.16,-.65,-1.7,.36],
  [1.39,-.32,-.45,-.79,.48], [.61,-1.19,-.3,-.8,.56],
  [-.74,-1.14,-.71,-1.83,.4],[-1.36,-.71,.35,-2.34,.54],
  [-1.10,.91,.35,-2.16,.54],[1.31,.65,-.64,-.48,.4],
];

export function startScene(canvas:HTMLCanvasElement,onChange:(loose:boolean)=>void) {
  const g=canvas.getContext("2d",{alpha:false})!;
  let calm=reduced();
  const seeds=buildHead();
  const puff=Array.from({length:13},(_,i)=>bristles(i/12,i%3));
  const core=receptacle();
  const rnd=randomSequence(1801);
  const dust=Array.from({length:90},()=>({
    a:tau*rnd(),r:.98+Math.pow(rnd(),1.6)*.86,size:rnd()**3,alpha:.15+.64*rnd()
  }));
  let W=0,H=0,R=0,X=0,Y=0,ratio=1,small=false,frame=0,visible=false;
  let yaw=0,pitch=0,wantYaw=0,wantPitch=0,scroll=0,wind=0,loose=false;
  let clock=0,first=0,latest=0,lastTouch=-500,stopped=false;
  let fullScatter=0, scrollBase=0, hoverSeeds=0;
  let impulseStart=-10000,playing=0,lastDraw=0;
  const pulse=(now:number)=>Math.max(0,1-(now-impulseStart)/1600);
  const back=document.createElement("canvas");
  function measure() {
    W=canvas.clientWidth;H=canvas.clientHeight;
    if(!W||!H)return;
    ratio=Math.min(devicePixelRatio||1,2,2600/W);
    canvas.width=back.width=Math.round(W*ratio);
    canvas.height=back.height=Math.round(H*ratio);
    g.setTransform(ratio,0,0,ratio,0,0);
    const bg=back.getContext("2d")!;
    bg.setTransform(ratio,0,0,ratio,0,0);
    small=canvas.parentElement!.getBoundingClientRect().height<canvas.closest("section")!.clientHeight*.84;
    R=small?Math.min(W*.326,H*.374):Math.min(W*.185,H*.329,340);
    X=small?W*.5:W*.5+Math.min(W*.205,352);
    Y=small?H*.47:H*.464;
    bg.fillStyle="#0a120f";bg.fillRect(0,0,W,H);
    for(const p of dust){
      const x=X+Math.cos(p.a)*R*p.r,y=Y+Math.sin(p.a)*R*p.r;
      if(y<8||y>H-28||(!small && x<W*.43))continue;
      bg.fillStyle=`rgba(254,220,145,${p.alpha})`;
      bg.beginPath();bg.arc(x,y,Math.max(.34,R*(.0011+.0034*p.size)),0,tau);bg.fill();
    }
    request();
  }
  function progress(s:Seed,now:number) {
    if(s.from===s.target||calm)return s.target;
    const t=clamp((now-s.start)/(s.target>0?1580:1080));
    return blend(s.from,s.target,smooth(t));
  }
  function blow(s:Seed,to:number,delay:number) {
    s.from=progress(s,clock);s.start=clock+delay;s.target=to;
  }
  function moveAll(release:boolean) {
    for(const s of seeds)blow(s,release?1:0,s.delay*(release?1100:640));
    loose=release;hoverSeeds=0;onChange(loose);
    if(!release){scrollBase=window.scrollY;scroll=0;wantYaw=0;wantPitch=0;}
    request();
  }
  function request() {
    if(!stopped && visible && !frame)frame=requestAnimationFrame(tick);
  }
  function rotate(p:Vec,cy:number,sy:number,cp:number,sp:number) {
    const x=p.x*cy+p.z*sy,z=p.z*cy-p.x*sy;
    return {x,y:p.y*cp-z*sp,z:p.y*sp+z*cp};
  }
  let cx=0,cy=0;
  function project(x:number,y:number,z:number):Point {
    const k=4.6/(4.6-clamp(z,-3,2.55));
    return {x:cx+R*x*k,y:cy+R*y*k,z,k};
  }
  function parachute(x:number,y:number,angle:number,z:number,size:number,soft:boolean) {
    const img=puff[Math.round(clamp(Math.abs(z))*12)][soft?1:0];
    g.save();g.translate(x,y);g.rotate(angle);
    const half=1.34*size;
    g.drawImage(img,-half,-half,half*2,half*2);
    g.restore();
  }
  function draw(now:number) {
    const calmMode=calm;
    const t=calmMode ? 1 : clamp((now-first)/2000);
    const ease=1-(1-t)**3;
    const time=calmMode?0:playing*.001;
    const gustWave=calmMode?0:Math.sin((1-pulse(now))*Math.PI)*pulse(now);
    const sway=Math.sin(time*.93)*.26+Math.sin(time*.47)*.19;
    const rise=Math.sin(time*.69)*.12;
    const gust=calmMode ? 0 : wind;
    const air=calmMode ? 0 : (1-clamp((now-first)/4500))**2;
    const a=yaw+sway+gust*.55-1.92*(1-ease)+gustWave*1.52;
    const b=pitch+rise-.39*(1-ease);
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    cx=X+R*(yaw*.14+gust*.13+sway*.166+gustWave*.08);
    cy=Y+R*(pitch*.04+rise*.11+(1-ease)*.14);
    g.globalAlpha=1;
    g.drawImage(back,0,0,W,H);
    stalk(g,cx,cy,R,H,small?.25:.45);
    // Painter's order keeps airborne seeds behind, in front of, or across the head.
    const layers=seeds.map(s=>{
      const v=rotate(s,ca,sa,cb,sb);
      const page=clamp((gust*1.55-s.delay*.98-.02)*1.16);
      const u=s.spread+(1-s.spread)*page;
      const shake=Math.sin(s.phase+u*6)*u;
      const f=clamp(u*3.8);
      const size=s.length*(.46+.54*ease);
      const x=v.x*size+u*(1.75+3.3*s.drift)+shake*.4;
      const y=v.y*size-u*(1.25+1.8*s.delay)+Math.sin(s.phase+u*8)*u*.44;
      const z=v.z*size+u*(Math.cos(s.phase)*1.96);
      const top=project(x,y,z);
      const angle=blend(Math.atan2(v.y,v.x),-1.18+Math.cos(s.phase+u*8)*.7,f);
      const depth=blend(v.z,Math.sin(s.phase+u*7)*.6,f);
      const reach=Math.sqrt(Math.max(0,1-depth*depth));
      const length=(size-.126)*blend(1,.74,f);
      const base=project(x-Math.cos(angle)*length*reach,y-Math.sin(angle)*length*reach,z-depth*length);
      return {top,base,s,u,depth,f,angle};
    }).sort((l,r)=>l.top.z-r.top.z);
    let middle=false;
    fullScatter=layers.reduce((n,l)=>n+l.s.spread,0)/layers.length;
    for(const {top,base,s,u,depth,f,angle} of layers) {
      if(!middle && top.z>=0){
        middle=true;
        const r=R*.148;
        g.globalAlpha=1;g.drawImage(core,cx-r,cy-r,2*r,2*r);
      }
      if(u>=1||top.x>W+R*.6||top.y<-R*.55)continue;
      const dx=top.x-base.x,dy=top.y-base.y;
      const len=Math.hypot(dx,dy);
      const weight=(.9+.2*s.drift)*Math.max(.86,top.k);
      const sun=clamp(.73+.17*depth-.37*s.y-.26*s.x,.18,1);
      const luminosity=clamp((sun+.09)*(.64+s.drift*.35)+.22*f);
      const fade=clamp((1-u)*2.1);
      const fadeIn=.54+.46*ease;
      const backSeed=depth<-.34;
      const curve=(.009+f*.064)*R*Math.sin(s.phase);
      const qx=base.x+dx*.46+Math.sin(angle)*curve;
      const qy=base.y+dy*.46-Math.cos(angle)*curve;
      g.globalAlpha=fade*luminosity*fadeIn;
      g.strokeStyle=backSeed?"#9f9063":"#eee0b7";
      g.lineWidth=R*(.0033+f*.0007)*weight;
      g.beginPath();g.moveTo(base.x,base.y);g.quadraticCurveTo(qx,qy,top.x,top.y);g.stroke();
      g.globalAlpha=fade*(backSeed?.67:1);
      kernel(g,base.x,base.y,angle,Math.max(len*(.19+f*.045),R*.016),R*(.009+.004*s.drift)*top.k,!backSeed&&s.y<.35);
      const edge=1-Math.min(1,Math.abs(depth-.13)*2.1);
      g.globalAlpha=fade*clamp(luminosity*(1-.31*edge)+.015)*fadeIn;
      const soft=backSeed || top.z>1.19 || (s.id%19===0 && s.y>.15);
      const scale=R*s.size*top.k*(.8+.2*ease);
      parachute(top.x,top.y,angle+.16*Math.sin(s.phase),depth+.15*Math.cos(s.phase),scale,soft);
    }
    // A few full profiles make the individual seeds visible even at rest.
    for(const [i,[x,y,z,angle,sz]] of freeSeeds.entries()) {
      const float=time*(.46+i*.038)+i*2.4;
      const shift=gust*1.36-air*.29+fullScatter*2+.102*Math.sin(float)+gustWave*.31;
      const px=cx+(x+shift+yaw*z*.5)*R;
      const py=cy+(y-shift*.42+pitch*.5*z+air*Math.sin(i+now*.002)*.07+Math.sin(float*.91)*.086)*R;
      if(px<0||px>W||py<0||py>H)continue;
      const dir=angle+yaw*.75+.09*Math.sin(shift*4)+.32*Math.sin(float*1.45);
      const length=R*.68*sz;
      const ax=px-Math.cos(dir)*length,ay=py-Math.sin(dir)*length;
      g.globalAlpha=(i===1||i===4?.46:.88)*ease*clamp(py/(R*.19))*clamp((W-px)/(R*.15));
      g.strokeStyle="#ebddbc";g.lineWidth=Math.max(.55,R*.0035*sz);
      g.beginPath();g.moveTo(ax,ay);g.quadraticCurveTo((ax+px)*.5+length*.06,(ay+py)*.5,px,py);g.stroke();
      kernel(g,ax,ay,dir,length*.23,length*.023,true);
      parachute(px,py,dir,.15+.20*Math.abs(z),R*.264*sz,i===1||i===4);
    }
    g.globalAlpha=1;
  }
  function tick(now:number) {
    frame=0;
    if(!visible||stopped||!W||!H||document.hidden)return;
    if(!first)first=now;
    const dt=latest?Math.min(64,now-latest):16;
    if(!calm)playing+=dt;
    latest=now;clock=now;
    const response=calm?1:1-Math.exp(-dt*.009);
    yaw=blend(yaw,wantYaw,response);pitch=blend(pitch,wantPitch,response);
    wind=blend(wind,scroll,response);
    let moving=!calm&&(now-first<4520||Math.abs(yaw-wantYaw)+Math.abs(pitch-wantPitch)+Math.abs(wind-scroll)>.001);
    for(const s of seeds) {
      s.spread=progress(s,now);
      if(s.spread!==s.target)moving=true;
    }
    // Draw the quieter breeze at half rate, with full refresh during gestures.
    if(calm || moving || pulse(now)>0 || now-lastDraw>=31) {
      draw(now);lastDraw=now;
    }
    if(!calm && (moving||fullScatter<1||pulse(now)>0))request();
  }
  function pointer(e:PointerEvent) {
    const box=canvas.getBoundingClientRect();
    const x=(e.clientX-box.left-X)/R,y=(e.clientY-box.top-Y)/R;
    const inside=x*x+y*y<1.28;
    canvas.style.cursor=inside?"pointer":"default";
    if(!calm){
      wantYaw=clamp(x,-1.45,1.45)*.19;
      wantPitch=-clamp(y,-1.45,1.45)*.145;
    }
    if(inside && e.type==="click"){
      impulseStart=performance.now();
      if(loose && seeds.every(s=>s.target===1)) {
        moveAll(false);
      }else{
        clock=performance.now();
        const ca=Math.cos(yaw),sa=Math.sin(yaw),cb=Math.cos(pitch),sb=Math.sin(pitch);
        const hit=seeds.filter(s=>!s.target).map(s=>{
          const v=rotate(s,ca,sa,cb,sb);
          return {s,d:Math.hypot(x-v.x,y-v.y)+.14*(1-v.z)};
        }).sort((a,b)=>a.d-b.d);
        hit.slice(0,58).forEach(({s,d})=>blow(s,1,300*d));
        loose=true;onChange(true);
      }
    } else if(inside && e.type==="pointermove" && !loose && hoverSeeds<12 && e.pointerType==="mouse" && !calm && performance.now()-lastTouch>145) {
      lastTouch=performance.now();
      const s=seeds.find(p=>!p.target && p.z>.12 && Math.hypot(p.x-x,p.y-y)<.12);
      if(s) {clock=lastTouch;blow(s,1,0);hoverSeeds++;}
    }
    request();
  }
  const leave=()=>{wantYaw=wantPitch=0;request()};
  const reposition=()=>{
    scrollBase=Math.min(scrollBase,window.scrollY);
    const start=small?Math.max(0,canvas.getBoundingClientRect().top+window.scrollY-H*.55):0;
    scroll=calm?0:clamp((window.scrollY-Math.max(start,scrollBase))/Math.max(1,H*1.02));
    if(window.scrollY<1 && !loose && hoverSeeds>0) { clock=performance.now();moveAll(false); }
    if(visible)request();
  };
  const sync=()=>{measure();reposition()};
  const breeze=()=>{impulseStart=performance.now();request()};
  const motionUpdate=listenMotion(()=>{
    calm=reduced();wantYaw=wantPitch=0;
    if(calm) {pitch=yaw=0;wind=0;}
    else { first=0;playing=0;moveAll(false); }
    reposition();
    request();
  });
  const handleVisibility=()=>{if(!document.hidden)request()};
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible){reposition();request()}
  });
  const resize=new ResizeObserver(sync);
  observer.observe(canvas);resize.observe(canvas);
  canvas.addEventListener("pointermove",pointer);
  canvas.addEventListener("click",pointer);
  canvas.addEventListener("pointerleave",leave);
  window.addEventListener("scroll",reposition,{passive:true});
  window.addEventListener("seed-breeze",breeze);
  document.addEventListener("visibilitychange",handleVisibility);
  sync();
  return {
    toggle:()=>{clock=impulseStart=performance.now();moveAll(!loose)},
    stop:()=>{
      stopped=true;
      observer.disconnect();resize.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove",pointer);
      canvas.removeEventListener("click",pointer);
      canvas.removeEventListener("pointerleave",leave);
      window.removeEventListener("scroll",reposition);
      window.removeEventListener("seed-breeze",breeze);
      motionUpdate();
      document.removeEventListener("visibilitychange",handleVisibility);
    }
  };
}
