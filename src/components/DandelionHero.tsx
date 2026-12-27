"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, MapPin, Mouse, RotateCcw, Wind } from "lucide-react";
import { FlipLabel, Faces } from "./Motion";
import { bindSeeds } from "./seedScroll";

export default function DandelionHero({ mailto }: { mailto: string }) {
  const garden = useRef<HTMLDivElement>(null);
  const plant = useRef<HTMLDivElement>(null);
  const pivot = useRef<HTMLDivElement>(null);
  const release = useRef<ReturnType<typeof bindSeeds> | null>(null);
  const [loose, setLoose] = useState(false);

  useEffect(() => {
    const scene = garden.current!;
    const turn = pivot.current!;
    const seeds = bindSeeds(plant.current!, setLoose);
    release.current = seeds;
    const observer = new IntersectionObserver(([entry]) => {
      scene.classList.toggle("resting", !entry.isIntersecting);
    });
    observer.observe(scene);

    let pending = 0;
    let clientX = 0;
    let clientY = 0;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function tilt() {
      pending = 0;
      const bounds = scene.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = ((clientX - bounds.left) / bounds.width - .5) * 21;
      const y = (.5 - (clientY - bounds.top) / bounds.height) * 16;
      turn.style.transform = `rotateY(${x}deg) rotateX(${y}deg)`;
    }
    function follow(event: PointerEvent) {
      if (event.pointerType !== "mouse" || motion.matches) return;
      clientX = event.clientX;
      clientY = event.clientY;
      if (!pending) pending = requestAnimationFrame(tilt);
    }
    function reset() {
      cancelAnimationFrame(pending);
      pending = 0;
      turn.style.transform = "";
    }
    scene.addEventListener("pointermove", follow, { passive: true });
    scene.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
      seeds.destroy();
      release.current = null;
      scene.removeEventListener("pointermove", follow);
      scene.removeEventListener("pointerleave", reset);
    };
  }, []);

  function toggle() {
    release.current?.toggle();
  }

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
      <div className="garden" ref={garden}>
        <div ref={plant} className="plant">
          <div className="stem"/>
          <div className="swing">
            <div className="pivot" ref={pivot}>
              <div className="crown">
                <div className="filaments back"/>
                <div className="filaments middle"/>
                <div className="filaments front"/>
              </div>
            </div>
          </div>
          <div className="breezy" aria-hidden="true">
            {Array.from({length: 8}, (_, i) => <i key={i}/>)}
          </div>
          <div className="plucked" aria-hidden="true"/>
          <button type="button" className="seed-head" onClick={toggle}
            aria-label={loose ? "Regrow the dandelion" : "Scatter the dandelion seeds"}/>
        </div>
      </div>
      <div className="hero-foot">
        <a href="#about" className="explore"><Mouse/><FlipLabel>Scroll to explore</FlipLabel></a>
        <button type="button" className="breeze" onClick={toggle}>
          <span className="round">{loose ? <RotateCcw/> : <Wind/>}</span>
          <span key={String(loose)} className="turn-label">{loose ? "Grow it back" : "Scatter seeds"}</span>
        </button>
      </div>
    </div>
  </section>;
}
