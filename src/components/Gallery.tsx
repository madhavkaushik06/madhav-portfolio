"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { reduced, easing } from "./Motion";

type Photo = {src:string; alt:string};
export default function Gallery({photos,portrait=false}:{photos:Photo[];portrait?:boolean}) {
  const [index,setIndex] = useState(0);
  const [sign,setSign] = useState(1);
  const [open,setOpen] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const pending = useRef(0);
  function resetTilt(photo: HTMLButtonElement) {
    cancelAnimationFrame(pending.current);
    photo.style.removeProperty("--pitch");
    photo.style.removeProperty("--yaw");
  }
  useEffect(() => () => cancelAnimationFrame(pending.current), []);
  const step = (n:number)=>{
    setSign(n);
    setIndex(i=>(i+n+photos.length)%photos.length);
  };
  function close() {
    if(closing.current) return;
    const dialog = modal.current!;
    const finish=()=>{dialog.close();setOpen(false);closing.current=false;};
    if(reduced()) return finish();
    closing.current = true;
    dialog.querySelector("figure")!.animate([
      {transform:"perspective(1300px) rotateY(0) translateZ(0)",opacity:1},
      {transform:"perspective(1300px) rotateY(-28deg) translateZ(-120px)",opacity:0}
    ],{duration:180,easing,fill:"forwards"}).onfinish=finish;
  }
  useEffect(()=>{
    if(open){
      const dialog=modal.current!;
      dialog.showModal();
      document.documentElement.classList.add("lightbox-open");
      return ()=>document.documentElement.classList.remove("lightbox-open");
    }
  },[open]);
  const active=photos[index];
  const gallery=photos.length>1;
  return <>
    <div className={portrait?"portrait":"gallery"} data-arrive="">
      {photos.map(({src,alt},i)=>
        <button key={src} aria-label={"Enlarge photo of "+alt}
          className="photo"
          onPointerMove={e => {
            if (e.pointerType !== "mouse") return;
            const photo = e.currentTarget;
            const {clientX, clientY} = e;
            cancelAnimationFrame(pending.current);
            pending.current = requestAnimationFrame(() => {
              const b = photo.getBoundingClientRect();
              if (!b.width || !b.height) return;
              const strength = reduced() ? 3 : 8;
              photo.style.setProperty("--yaw", ((clientX-b.left) / b.width - .5) * strength + "deg");
              photo.style.setProperty("--pitch", (.5 - (clientY-b.top) / b.height) * strength + "deg");
            });
          }}
          onPointerLeave={e => resetTilt(e.currentTarget)}
          onPointerCancel={e => resetTilt(e.currentTarget)}
          onClick={e => {resetTilt(e.currentTarget);setSign(1);setIndex(i);setOpen(true);}}>
          <span className="photo-surface">
            <Image src={src} alt={alt} fill sizes="(max-width:740px) 100vw, 36vw"/>
            <span className="enlarge round"><Expand/></span>
          </span>
        </button>)}
    </div>
    <dialog ref={modal} className="viewer" aria-label="Photo viewer"
      onCancel={e=>{e.preventDefault();close();}}
      onKeyDown={e=>{
        if(!gallery || closing.current)return;
        if(e.key==="ArrowRight")step(1);
        if(e.key==="ArrowLeft")step(-1);
      }}
      onClick={e=>{if(e.target===e.currentTarget) close();}}>
      {open && <>
        <button className="round close" onClick={close} aria-label="Close photo"><X/></button>
        <figure key={active.src} className={sign>0?"next-photo":"prev-photo"}>
          <Image alt={active.alt} src={active.src} width={1000} height={1300} unoptimized loading="eager"/>
        </figure>
        {gallery && <div className="carousel">
          <button className="round" aria-label="Previous photo" onClick={()=>step(-1)}><ChevronLeft/></button>
          <span aria-live="polite">{index+1} / {photos.length}</span>
          <button className="round" aria-label="Next photo" onClick={()=>step(1)}><ChevronRight/></button>
        </div>}
      </>}
    </dialog>
  </>;
}
