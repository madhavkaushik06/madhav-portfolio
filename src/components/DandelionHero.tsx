"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces } from "./Motion";
import { startScene } from "./dandelionScene";

export default function DandelionHero({ mailto }: { mailto: string }) {
  const surface = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof startScene> | null>(null);
  const [loose,setLoose] = useState(false);
  useEffect(() => {
    const flower = startScene(surface.current!,setLoose);
    scene.current=flower;
    return () => {flower.stop();scene.current=null;};
  },[]);
  return <section className="hero" aria-label="Introduction">
    <div className="wrap hero-frame">
      <div className="intro">
        <div className="location"><MapPin />Edmonton, Alberta</div>
        <h1>Madhav<br/>Kaushik<span>.</span></h1>
        <p>I study computer science at MacEwan University and run a weed removal business called WeedOutYEG.</p>
        <div className="actions">
          <a className="button primary" href="#projects"><Faces>View projects</Faces></a>
          <a className="button outline" href={mailto}><Faces><Mail/>Email me</Faces></a>
        </div>
      </div>
      <div className="garden">
        <canvas ref={surface} role="img" aria-label="A three-dimensional dandelion. Touch the seed head to release seeds, or use the scatter button."/>
      </div>
      <div className="hero-foot">
        <a href="#about" className="explore"><Mouse/><FlipLabel>Scroll to explore</FlipLabel></a>
        <button type="button" className="breeze" onClick={()=>scene.current?.toggle()}>
          <span className="round">{loose ? <RotateCcw/> : <Wind/>}</span>
          <span key={String(loose)} className="turn-label">{loose ? "Grow it back" : "Scatter seeds"}</span>
        </button>
      </div>
    </div>
  </section>;
}
