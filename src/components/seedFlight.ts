import { bristles, kernel } from "./dandelionScene";

type Flight = {x:number;y:number;z:number;vx:number;vy:number;vz:number;phase:number;start:number;duration:number};
const clamp=(x:number)=>Math.min(1,Math.max(0,x));

// The camera faces the button. Some seeds float away from it and others pass
// close to the lens. The changing angle exposes the underside of the pappus.
export function createFlights(){
  const canvas=document.createElement("canvas");
  canvas.className="seed-flight";
  canvas.setAttribute("aria-hidden","true");
  const g=canvas.getContext("2d");
  const active:Flight[]=[];
  let atlas:HTMLCanvasElement[][]|undefined;
  let frame=0;
  let w=0,h=0;
  function size(){
    const scale=Math.min(window.devicePixelRatio||1,1.6);
    w=window.innerWidth;h=window.innerHeight;
    canvas.width=w*scale;canvas.height=h*scale;
    g?.setTransform(scale,0,0,scale,0,0);
  }
  function stop(){
    cancelAnimationFrame(frame);
    frame=0;
    active.length=0;
    canvas.remove();
  }
  function paint(now:number){
    if(!g||!atlas)return;
    if(w!==window.innerWidth||h!==window.innerHeight)size();
    g.clearRect(0,0,w,h);
    for(let i=active.length-1;i>=0;i--){
      const f=active[i];
      const t=(now-f.start)/f.duration;
      if(t>=1){active.splice(i,1);continue}
      if(t<0)continue;
      const travel=1-Math.pow(1-t,2);
      const angle=f.phase+t*4.5;
      const depth=f.z+f.vz*travel;
      const scale=600/(600-depth);
      const x=f.x+scale*(travel*f.vx+Math.sin(angle)*t*12);
      const y=f.y+scale*(f.vy*travel+48*t*t+Math.cos(angle)*t*12);
      const roll=Math.sin(angle)*.94+f.vx*.003;
      const tilt=Math.abs(Math.cos(angle))*.78;
      const radius=scale*(10+6*clamp(t*5));
      const tail=radius*2.15*Math.sqrt(1-tilt*tilt);
      g.save();
      g.globalAlpha=clamp(t*14)*clamp((1-t)*2.4);
      g.translate(x,y);g.rotate(roll-Math.PI/2);
      g.lineWidth=Math.max(.85,radius*.06);g.strokeStyle="#fbebb6";
      g.beginPath();g.moveTo(-tail,0);g.quadraticCurveTo(-tail*.48,Math.sin(angle)*5,0,0);g.stroke();
      kernel(g,-tail,0,0,tail*.32,radius*.116,true);
      const tuft=atlas[Math.round(tilt*8)][depth<-70?1:0];
      g.drawImage(tuft,-radius*1.46,-radius*1.46,radius*2.92,radius*2.92);
      g.restore();
    }
    if(active.length)frame=requestAnimationFrame(paint);
    else stop();
  }
  function launch(x:number,y:number,dialog:HTMLElement|null) {
    if(!g)return;
    if(!canvas.isConnected)size();
    const parent=dialog??document.body;
    if(canvas.parentElement!==parent)parent.append(canvas);
    atlas??=Array.from({length:9},(_,i)=>bristles(i/8,i));
    const dir=y<h*.34?1:-1;
    const side=x>w*.75?-1:x<w*.25?1:0;
    const now=performance.now();
    for(let i=0;i<6;i++){
      const angle=i*2.4;
      active.push({
        x,y,z:-65,vx:Math.cos(angle)*92+side*34,vy:dir*(52+60*Math.abs(Math.sin(angle))),
        vz:[-114,214,86,-128,366,176][i],phase:angle,
        start:now+22*i,duration:1040+72*i
      });
    }
    if(active.length>24)active.splice(0,active.length-24);
    if(!frame)frame=requestAnimationFrame(paint);
  }
  return {launch,stop};
}
