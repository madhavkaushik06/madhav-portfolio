"use client";
import { Download, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FlipLabel, Faces } from "./Motion";

const sections = [
  ["about","About"],["experience","Experience"],["education","Education"],
  ["certs","Skills"],["projects","Projects"],["photos","Photos"],["contact","Contact"]
];

export function Flower() {
  return <svg className="flower" aria-hidden="true" viewBox="-20 -20 40 40">
    {Array.from({length:16},(_,i)=>
      <path d="M0 -19C2 -16 1 -6 0 -2C-1 -6 -2 -16 0 -19Z" fill="currentColor" transform={`rotate(${i*22.5})`} key={i}/>
    )}
    <circle r="3" fill="currentColor"/>
  </svg>;
}

export default function Header() {
  const [open,setOpen] = useState(false);
  const [active,setActive] = useState("");
  const menu = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(()=>{
    const targets = sections.map(([id]) => document.getElementById(id)!);
    let starts: number[] = [];
    let bottom = 0;
    let last = "";
    function mark() {
      const y = window.scrollY;
      let focus = "";
      for (let i = 0; i < starts.length && y >= starts[i]; i++) focus = sections[i][0];
      if (y >= bottom) focus = "contact";
      if (focus !== last) {
        last = focus;
        setActive(focus);
      }
    }
    function measure() {
      const offset = window.scrollY - window.innerHeight * .32;
      starts = targets.map(section => offset + section.getBoundingClientRect().top);
      bottom = document.documentElement.scrollHeight - window.innerHeight - 2;
      mark();
    }
    const observer = new ResizeObserver(measure);
    targets.forEach(section => observer.observe(section));
    observer.observe(document.body);
    const esc = (e:KeyboardEvent) => { if(e.key==="Escape" && menu.current?.getAttribute("aria-expanded")==="true") {setOpen(false); menu.current?.focus();} };
    const outside = (e:Event) => { if (!bar.current?.contains(e.target as Node)) setOpen(false); };
    const wide = matchMedia("(min-width: 941px)");
    const close = () => setOpen(false);
    wide.addEventListener("change",close);
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    window.addEventListener("keydown",esc);
    window.addEventListener("scroll",mark,{passive:true});
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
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
             onClick={()=>setOpen(false)}><FlipLabel>{label}</FlipLabel></a>
        )}
      </nav>
      <div className="nav-actions">
        <a href="/Madhav-Kaushik-Resume.pdf" className="resume button outline" download="Madhav-Kaushik-Resume.pdf"><Faces>Résumé <Download/></Faces></a>
        <button ref={menu} className="menu-trigger round" onClick={(e)=>{
          if(!open && e.detail===0) requestAnimationFrame(()=>bar.current?.querySelector<HTMLAnchorElement>("nav a")?.focus());
          setOpen(!open);
        }} aria-expanded={open} aria-label={open?"Close menu":"Open menu"} aria-controls="navigation">{open ? <X/> : <Menu/>}</button>
      </div>
    </div>
  </header>;
}
