"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, Pause, Play, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces, hold as holdPage, startsPaused } from "./Motion";
import type { growDandelion } from "./dandelion";

/** The first screen, and the 3D world that stays behind the whole page. */
export default function DandelionHero({ mailto, intro }: { mailto: string; intro: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const forest = useRef<HTMLDivElement>(null);
  const flower = useRef<Awaited<ReturnType<typeof growDandelion>>>(null);
  const [paused, setPaused] = useState(false);
  const [loose, setLoose] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "still">("loading");

  useEffect(() => {
    let gone = false;
    import("./dandelion").then(async ({ growDandelion }) => {
      if (gone) return;
      const paused = startsPaused();
      setPaused(paused);
      const grown = await growDandelion({
        canvas: canvas.current!, plant: plant.current!, hero: hero.current!, forest: forest.current!,
        paused, onChange: setLoose,
        lost() {
          flower.current?.destroy();
          flower.current = null;
          setState("still");
        },
      });
      if (gone) return grown.destroy();
      flower.current = grown;
      setState("ready");
    }).catch(error => {
      if (gone) return;
      console.warn(error);
      setState("still");
    });
    return () => {
      gone = true;
      flower.current?.destroy();
      flower.current = null;
    };
  }, []);

  function hold(value: boolean) {
    flower.current?.hold(value);
    setPaused(value);
    holdPage(value);
  }

  return <>
    <div className={`world ${state}`} aria-hidden="true">
      <div ref={forest} className="forest"/>
      <canvas ref={canvas}/>
    </div>
    <section ref={hero} className="hero" aria-label="Introduction">
      <div className="wrap hero-frame">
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
    </section>
  </>;
}
