"use client";
import Image from "next/image";

/** A screenshot on a solid panel that turns towards the pointer. */
export default function ProjectShot({ src, alt }: { src: string; alt: string }) {
  return <div className="shot"
    onPointerMove={e => {
      if (e.pointerType !== "mouse") return;
      const box = e.currentTarget.getBoundingClientRect();
      e.currentTarget.style.setProperty("--yaw", ((e.clientX - box.left) / box.width - .5) * 22 + "deg");
      e.currentTarget.style.setProperty("--pitch", (.5 - (e.clientY - box.top) / box.height) * 14 + "deg");
    }}
    onPointerLeave={e => {
      e.currentTarget.style.removeProperty("--yaw");
      e.currentTarget.style.removeProperty("--pitch");
    }}>
    <div className="shot-screen">
      {[4, 3, 2, 1].map(n => <i key={n} style={{ "--n": n } as React.CSSProperties}/>)}
      <Image src={src} alt={alt} width={1440} height={900} sizes="(max-width:740px) 100vw, 50vw"/>
    </div>
  </div>;
}
