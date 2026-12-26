"use client";
import { Download, Menu, X, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { listenMotion, setMotion } from "./motionPreference";
import { reduced, FlipLabel, Faces } from "./Motion";

const sections = [
  ["about","About"],["photos","Photos"],["experience","Experience"],
  ["certs","Skills"],["projects","Projects"],["contact","Contact"]
];

export function Flower() {
  return <svg className="flower" aria-hidden="true" viewBox="-20 -20 40 40">
    {Array.from({length:16},(_,i)=>
      <path d="M0 -19C2 -16 1 -6 0 -2C-1 -6 -2 -16 0 -19Z" fill="currentColor" transform={`rotate(${i*22.5})`} key={i}/>
    )}
    <circle r="3" fill="currentColor"/>
  </svg>;
}

function MotionButton(){
  const [playing,setPlaying]=useState(true);
  useEffect(()=>{
    const refresh=()=>setPlaying(!reduced());
    refresh();
    return listenMotion(refresh);
  },[]);
  const label=playing?"Pause animations":"Play 3D animations";
  return <button type="button" className={"motion-switch "+(playing?"round":"playing-off")}
    data-motion-switch="" aria-label={label} title={label}
    onClick={()=>setMotion(!playing)}>
    {playing?<Pause/>:<><Play/>Play 3D</>}
  </button>;
}

export default function Header() {
  const [open,setOpen] = useState(false);
  const [active,setActive] = useState("");
  const menu = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(()=>{
    function mark() {
      const threshold = innerHeight * .32;
      let focus = "";
      for(const [id] of sections) {
        if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= threshold) focus = id;
      }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight-2) focus = "contact";
      setActive(focus);
    }
    const esc = (e:KeyboardEvent) => { if(e.key==="Escape" && menu.current?.getAttribute("aria-expanded")==="true") {setOpen(false); menu.current?.focus();} };
    const outside = (e:Event) => { if (!bar.current?.contains(e.target as Node)) setOpen(false); };
    const wide = matchMedia("(min-width: 941px)");
    const close = () => setOpen(false);
    wide.addEventListener("change",close);
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    window.addEventListener("keydown",esc);
    window.addEventListener("scroll",mark,{passive:true});
    mark();
    return () => {
      wide.removeEventListener("change",close);
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("focusin",outside);
      window.removeEventListener("keydown",esc);
      window.removeEventListener("scroll",mark);
    };
  },[]);
  return <header ref={bar} className="mast">
    <div className="wrap nav-row">
      <a href="#home" aria-label="Madhav Kaushik home" className="mark" onClick={()=>setOpen(false)}>MK<Flower/></a>
      <nav aria-label="Main" id="navigation" className={open ? "navigation open" : "navigation"}>
        {sections.map(([id,label])=>
          <a key={id} href={"#"+id} aria-current={active === id ? "location" : undefined}
             onClick={()=>{ if(open) window.setTimeout(()=>setOpen(false),reduced()?0:115) }}><FlipLabel>{label}</FlipLabel></a>
        )}
      </nav>
      <div className="nav-actions">
        <MotionButton/>
        <a href="/Madhav-Kaushik-Resume.pdf" className="resume button outline" download="Madhav-Kaushik-Resume.pdf"><Faces>Résumé <Download/></Faces></a>
        <button ref={menu} className="menu-trigger round" onClick={(e)=>{
          if(!open && e.detail===0) requestAnimationFrame(()=>bar.current?.querySelector<HTMLAnchorElement>("nav a")?.focus());
          setOpen(!open);
        }} aria-expanded={open} aria-label={open?"Close menu":"Open menu"} aria-controls="navigation">{open ? <X/> : <Menu/>}</button>
      </div>
    </div>
  </header>;
}
