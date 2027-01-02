"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, Pause, Play, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces, reduced } from "./Motion";
import type { growDandelion } from "./dandelion";

const KEY = "hero-motion";
/** A visitor's own choice wins. Otherwise the picture holds still for people who turned animations off. */
function startsPaused() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === "off";
  } catch { /* Private windows may refuse storage. */ }
  return reduced();
}

export default function DandelionHero({ mailto, intro }: { mailto: string; intro: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const hills = useRef<HTMLDivElement>(null);
  const night = useRef<HTMLDivElement>(null);
  const flower = useRef<Awaited<ReturnType<typeof growDandelion>>>(null);
  const [paused, setPaused] = useState(false);
  const [loose, setLoose] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");

  useEffect(() => {
    let gone = false;
    import("./dandelion").then(async ({ growDandelion }) => {
      if (gone) return;
      const paused = startsPaused();
      const grown = await growDandelion({
        canvas: canvas.current!, plant: plant.current!, hero: plant.current!.closest<HTMLElement>(".hero")!,
        hills: hills.current!, night: night.current!, paused, onChange: setLoose,
        lost() {
          flower.current?.destroy();
          flower.current = null;
          setState("flat");
        },
      });
      if (gone) return grown.destroy();
      flower.current = grown;
      setPaused(paused);
      setState("ready");
    }).catch(() => { if (!gone) setState("flat"); });
    return () => {
      gone = true;
      flower.current?.destroy();
      flower.current = null;
    };
  }, []);

  function hold(value: boolean) {
    flower.current?.hold(value);
    setPaused(value);
    try { localStorage.setItem(KEY, value ? "off" : "on"); } catch { /* Private windows may refuse storage. */ }
  }

  return <section className="hero" aria-label="Introduction">
    <div className="wrap hero-frame">
      <div className="sky" aria-hidden="true"/>
      <div ref={hills} className="hills" aria-hidden="true"/>
      <div ref={night} className="nightfall" aria-hidden="true"/>
      <div className={`grass ${state}`} aria-hidden="true"/>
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
        <div ref={plant} className={`plant ${state}`}><div className="poster"/></div>
      </div>
      <div className="hero-foot">
        <a href="#about" className="explore"><Mouse/><FlipLabel>Scroll to explore</FlipLabel></a>
        {state === "ready" && <div className="flower-controls">
        <button type="button" className="still" aria-label={paused ? "Play the animation" : "Pause the animation"} onClick={() => hold(!paused)}>
          <span className="round">{paused ? <Play/> : <Pause/>}</span>
          <span className="still-label">{paused ? "Play" : "Pause"}</span>
        </button>
        <button type="button" className="breeze" onClick={() => { if (paused) hold(false); flower.current?.toggle(); }}>
          <span className="round">{loose ? <RotateCcw/> : <Wind/>}</span>
          <span key={String(loose)} className="turn-label">{loose ? "Grow it back" : "Scatter seeds"}</span>
        </button>
        </div>}
      </div>
    </div>
  </section>;
}
