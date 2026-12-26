"use client";
import { useEffect } from "react";
import { initMotion, listenMotion, reduced } from "./motionPreference";
import { createFlights } from "./seedFlight";
import { turnController } from "./sectionTurn";

export {reduced};
export const easing = "cubic-bezier(.22,1,.36,1)";

export function FlipLabel({children}:{children:string}) {
  return <span className="label-window"><span className="drum">
    <span>{children}</span><span aria-hidden="true">{children}</span>
  </span></span>;
}

export function Faces({children}:{children:React.ReactNode}) {
  return <span className="keycap">
    <span className="face">{children}</span>
    <span className="face" aria-hidden="true">{children}</span>
  </span>;
}

function press(el:HTMLElement,x:number,y:number) {
  const rect=el.getBoundingClientRect();
  const px=x&&rect.width?(x-rect.left)/rect.width-.5:0;
  const py=y&&rect.height?(y-rect.top)/rect.height-.5:0;
  const large=rect.width>320||rect.height>120;
  const tilt=(large?9:29)-py*(large?4:15);
  const turn=(large?9:30)*px;
  const rest="perspective(900px) translateZ(0px) rotateX(0deg) rotateY(0deg)";
  el.getAnimations().filter(a=>a.id==="press").forEach(a=>a.cancel());
  const key=el.querySelector<HTMLElement>(".keycap");
  if(key){
    key.getAnimations().forEach(a=>a.cancel());
    const z=-rect.height/2;
    key.animate([
      {transform:`translateZ(${z}px) rotateX(0deg)`},
      {transform:`translateZ(${z-30}px) rotateX(45deg)`,offset:.46},
      {transform:`translateZ(${z}px) rotateX(90deg)`}
    ],{duration:660,easing:"cubic-bezier(.37,.08,.18,1)"});
    return;
  }
  el.animate([
    {transform:rest,easing},
    {transform:`perspective(900px) translateZ(${large?-22:-54}px) rotateX(${tilt}deg) rotateY(${turn}deg)`,offset:.28,easing},
    {transform:rest}
  ],{duration:620,id:"press"});
  const drum=el.querySelector<HTMLElement>(".drum");
  drum?.getAnimations().forEach(a=>a.cancel());
  drum?.animate([
    {transform:"translateZ(-.8em) rotateX(0deg)"},
    {transform:"translateZ(-.8em) rotateX(90deg)"},
  ],{duration:600,easing:"cubic-bezier(.37,.08,.18,1)"});
  const icon=el.querySelector<SVGElement>(".lucide");
  icon?.animate([{transform:"perspective(200px) rotateY(-132deg)"},{transform:"perspective(200px) rotateY(0deg)"}],{duration:650,easing});
}

export default function Motion() {
  useEffect(()=>{
    const reset=initMotion();
    const seeds=createFlights();
    const nav=turnController();
    const stop=()=>{nav.cancel();seeds.stop()};
    const unlisten=listenMotion(stop);
    const activate=(e:MouseEvent)=>{
      const target=(e.target as Element).closest<HTMLElement>("button,a[href],summary");
      if(!target||target.hasAttribute("disabled")||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||target.hasAttribute("data-motion-switch"))return;
      const href=target.getAttribute("href");
      const section=href?.startsWith("#")?document.getElementById(href.slice(1)):null;
      if(!reduced()){
        if(typeof target.animate==="function")press(target,e.clientX,e.clientY);
        const b=target.getBoundingClientRect();
        if(!section && !target.matches(".photo,.breeze,.close,.menu-trigger")){
          seeds.launch(e.clientX||b.left+b.width/2,e.clientY||b.top+b.height/2,target.closest("dialog"));
        }
        if(window.scrollY<window.innerHeight*.45)window.dispatchEvent(new Event("seed-breeze"));
      }
      if(!href||!section)return;
      e.preventDefault();
      const jump=()=>{
        if(location.hash!==href)history.pushState(null,"",href);
        section.scrollIntoView({behavior:"instant",block:"start"});
        if(e.detail===0)section.focus({preventScroll:true});
      };
      if(reduced()||target.matches(".skip")){nav.cancel();jump();}
      else nav.turn(section.getBoundingClientRect().top>=90?1:-1,jump);
    };
    const arrival=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const el=entry.target as HTMLElement;
        arrival.unobserve(el);
        if(reduced()||document.documentElement.dataset.turn||!el.animate||entry.boundingClientRect.top<0)continue;
        el.animate([
          {transform:"perspective(1000px) rotateX(-21deg) translate3d(0,20px,-72px)",opacity:.24},
          {transform:"perspective(1000px) rotateX(0) translate3d(0,0,0)",opacity:1}
        ],{duration:720,easing});
      }
    },{rootMargin:"0px 0px -4% 0px",threshold:.04});
    document.querySelectorAll("[data-arrive]").forEach(el=>arrival.observe(el));
    document.addEventListener("click",activate,true);
    window.addEventListener("popstate",stop);
    return ()=>{
      document.removeEventListener("click",activate,true);
      window.removeEventListener("popstate",stop);
      arrival.disconnect();stop();reset();unlisten();
    };
  },[]);
  return null;
}
