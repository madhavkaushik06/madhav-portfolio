"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, Pause, Play, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces } from "./Motion";
import type { growDandelion } from "./dandelion";

const KEY = "hero-motion";
/** When the flower sits below the words. Matches dandelion.css. */
const TALL = "(max-width:740px), (max-aspect-ratio:4/5) and (max-width:1000px)";
/** Moves for everyone, even with reduced motion set, by the owner's choice. Pause is remembered. */
function startsPaused() {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch { return false; }
}

export default function DandelionHero({ mailto, intro }: { mailto: string; intro: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const hills = useRef<HTMLDivElement>(null);
  const night = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const flower = useRef<Awaited<ReturnType<typeof growDandelion>>>(null);
  const [paused, setPaused] = useState(false);
  const [loose, setLoose] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "flat" | "film">("loading");

  useEffect(() => {
    let gone = false;
    import("./dandelion").then(async ({ growDandelion }) => {
      if (gone) return;
      const paused = startsPaused();
      setPaused(paused);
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
      setState("ready");
    }).catch(() => { if (!gone) setState("flat"); });
    return () => {
      gone = true;
      flower.current?.destroy();
      flower.current = null;
    };
  }, []);

  // Without a usable graphics card the same scene plays as a film, and only while it is on screen.
  const filmed = state === "flat" || state === "film";
  useEffect(() => {
    const video = film.current;
    if (!video) return;
    const sight = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !startsPaused()) video.play().catch(() => { /* Autoplay refused: the still stays. */ });
      else video.pause();
    });
    sight.observe(video);
    return () => sight.disconnect();
  }, [filmed]);

  function hold(value: boolean) {
    flower.current?.hold(value);
    if (value) film.current?.pause(); else film.current?.play().catch(() => {});
    setPaused(value);
    try { localStorage.setItem(KEY, value ? "off" : "on"); } catch { /* Private windows may refuse storage. */ }
  }

  return <section className="hero" aria-label="Introduction">
    <div className="wrap hero-frame">
      <div className="sky" aria-hidden="true">
        <div ref={hills} className="hills"/>
        {filmed && <video ref={film} className={state} muted loop playsInline preload="auto" onPlaying={() => setState("film")}
          src={matchMedia(TALL).matches ? "/dandelion/film-tall.mp4" : "/dandelion/film-wide.mp4"}/>}
        <div ref={night} className="nightfall"/>
      </div>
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
        {state !== "loading" && <div className="flower-controls">
        <button type="button" className="still" aria-label={paused ? "Play the animation" : "Pause the animation"} onClick={() => hold(!paused)}>
          <span className="round">{paused ? <Play/> : <Pause/>}</span>
          <span className="still-label">{paused ? "Play" : "Pause"}</span>
        </button>
        {!filmed && <button type="button" className="breeze" onClick={() => { if (paused) hold(false); flower.current?.toggle(); }}>
          <span className="round">{loose ? <RotateCcw/> : <Wind/>}</span>
          <span key={String(loose)} className="turn-label">{loose ? "Grow it back" : "Scatter seeds"}</span>
        </button>}
        </div>}
      </div>
    </div>
  </section>;
}
