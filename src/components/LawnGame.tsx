"use client";
import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { Faces } from "./Motion";
import { ROUND } from "./lawnRules";
import type { openLawn } from "./lawn";

const KEY = "lawn-best";
function readBest() {
  try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; }
}
function saveBest(n: number) {
  try { localStorage.setItem(KEY, String(n)); } catch { /* Private windows may refuse storage. */ }
}

export default function LawnGame() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const lawn = useRef<Awaited<ReturnType<typeof openLawn>>>(null);
  const [stage, setStage] = useState<"loading" | "idle" | "playing" | "over" | "broken">("loading");
  const [score, setScore] = useState({ left: ROUND, pulled: 0, spread: 0 });
  const [best, setBest] = useState(0);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    let gone = false;
    // Starting WebGL stalls for a moment, so do it while the visitor reads the first screen, or when the lawn is close.
    const load = () => {
      near.disconnect();
      clearTimeout(soon);
      import("./lawn").then(async ({ openLawn }) => {
        if (gone) return;
        setBest(readBest());
        const opened = await openLawn(canvas.current!, plain, ({ over, ...now }) => {
          setScore(now);
          if (!over) return;
          setStage("over");
          const top = Math.max(readBest(), now.pulled);
          saveBest(top);
          setBest(top);
        }, () => {
          // The graphics card let go. Start again on a fresh canvas that does not need it.
          setStage("loading");
          setPlain(true);
        });
        if (gone) return opened.destroy();
        lawn.current = opened;
        setStage("idle");
      }).catch(error => {
        console.error(error);
        if (!gone) setStage("broken");
      });
    };
    const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) load(); }, { rootMargin: "800px" });
    const soon = setTimeout(load, 2500);
    near.observe(canvas.current!);
    return () => {
      gone = true;
      near.disconnect();
      clearTimeout(soon);
      lawn.current?.destroy();
      lawn.current = null;
    };
  }, [plain]);

  function start() {
    setScore({ left: ROUND, pulled: 0, spread: 0 });
    setStage("playing");
    lawn.current?.start();
  }
  const playing = stage === "playing", over = stage === "over";

  return <article className="lawn" id="lawn" tabIndex={-1} data-arrive="">
    <div className="lawn-info">
      <h3>Weed the lawn</h3>
      <p>WeedOutYEG started with me pulling weeds by hand. Here’s a lawn for you. Click or tap each weed before it turns white, or it spreads.</p>
      <div className="lawn-stats">
        <div><strong>{score.pulled}</strong> pulled</div>
        <div><strong>{score.left}</strong> seconds</div>
      </div>
      <p className="verdict" role="status">
        {over ? `Time’s up. You pulled ${score.pulled} and ${score.spread} went to seed.` : best ? `Your best is ${best}` : "You get 30 seconds"}
      </p>
      <div className="actions">
        <button className="button primary" onClick={start} disabled={stage === "loading" || stage === "broken"}>
          <Faces>{playing || over ? <RotateCcw/> : <Play/>}{playing ? "Start over" : over ? "Play again" : "Start weeding"}</Faces>
        </button>
      </div>
    </div>
    <div className="board">
      <canvas key={String(plain)} ref={canvas} tabIndex={playing ? 0 : -1} role="img"
        aria-label="A 3D front lawn with dandelions. While playing, use the left and right arrow keys to choose a weed and Enter to pull it."/>
      {stage === "broken" && <p className="no-lawn">The game didn’t load. Refresh the page to try again.</p>}
    </div>
  </article>;
}
