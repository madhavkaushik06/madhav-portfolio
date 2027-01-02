"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces } from "./Motion";
import type { growDandelion } from "./dandelion";

export default function DandelionHero({ mailto, intro }: { mailto: string; intro: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const flower = useRef<ReturnType<typeof growDandelion>>(null);
  const [loose, setLoose] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");

  useEffect(() => {
    let gone = false;
    import("./dandelion").then(({ growDandelion }) => {
      if (gone) return;
      flower.current = growDandelion(canvas.current!, plant.current!, plant.current!.closest<HTMLElement>(".hero")!, setLoose);
      setState(flower.current ? "ready" : "flat");
    }).catch(() => setState("flat"));
    return () => {
      gone = true;
      flower.current?.destroy();
      flower.current = null;
    };
  }, []);

  return <section className="hero" aria-label="Introduction">
    <div className="wrap hero-frame">
      <canvas ref={canvas} className={`dandelion ${state}`} aria-hidden="true"/>
      <div className="intro">
        <div className="location"><MapPin />Edmonton, Alberta</div>
        <h1>Madhav<br/>Kaushik<span>.</span></h1>
        <p>{intro}</p>
        <div className="actions">
          <a className="button primary" href="#projects"><Faces>View projects</Faces></a>
          <a className="button outline" href={mailto}><Faces><Mail/>Email me</Faces></a>
        </div>
      </div>
      <div className="garden">
        <div ref={plant} className={`plant ${state}`}/>
      </div>
      <div className="hero-foot">
        <a href="#about" className="explore"><Mouse/><FlipLabel>Scroll to explore</FlipLabel></a>
        {state !== "flat" && <button type="button" className="breeze" onClick={() => flower.current?.toggle()}>
          <span className="round">{loose ? <RotateCcw/> : <Wind/>}</span>
          <span key={String(loose)} className="turn-label">{loose ? "Grow it back" : "Scatter seeds"}</span>
        </button>}
      </div>
    </div>
  </section>;
}
