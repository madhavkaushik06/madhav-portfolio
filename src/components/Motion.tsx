"use client";
import { useEffect } from "react";
import { scatter } from "./seedFlight";

export const easing = "cubic-bezier(.22,1,.36,1)";
const KEY = "hero-motion";
/** The page moves for everyone, even with reduced motion set, by the owner's choice. Pause stops all of it and is remembered. */
export function startsPaused() {
  try {
    return localStorage.getItem(KEY) === "off";
  } catch { return false; }
}
export const still = () => document.documentElement.hasAttribute("data-still");
export function hold(value: boolean) {
  document.documentElement.toggleAttribute("data-still", value);
  // Blocks still on their way in settle at once.
  dispatchEvent(new Event("scroll"));
  try { localStorage.setItem(KEY, value ? "off" : "on"); } catch { /* Private windows may refuse storage. */ }
}

/** How far down the page is when a link to this section has arrived. */
export function landing(section: Element) {
  const root = document.documentElement;
  return Math.max(0, Math.min(root.scrollHeight - innerHeight, section.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(root).scrollPaddingTop)));
}

export function FlipLabel({ children }: { children: string }) {
  return <span className="label-window"><span className="drum">
    <span>{children}</span><span aria-hidden="true">{children}</span>
  </span></span>;
}

export function Faces({ children }: { children: React.ReactNode }) {
  return <span className="keycap">
    <span className="face">{children}</span>
    <span className="face" aria-hidden="true">{children}</span>
  </span>;
}

function play(el: Element, frames: Keyframe[], duration: number) {
  if (!el.animate) return;
  el.getAnimations().forEach(a => { if (a.id === "motion") a.cancel(); });
  el.animate(frames, { duration, easing, id: "motion" });
}

function press(el: HTMLElement, e: MouseEvent, calm: boolean) {
  if (calm) {
    play(el, [{transform:"perspective(600px) rotateX(6deg)"}, {transform:"none"}], 150);
    return;
  }
  const key = el.querySelector(".keycap");
  if (key) {
    const z = -el.offsetHeight / 2;
    play(key, [
      { transform: `translateZ(${z}px) rotateX(0deg)` },
      { transform: `translateZ(${z-12}px) rotateX(45deg)`, offset: .5 },
      { transform: `translateZ(${z}px) rotateX(90deg)` }
    ], 350);
  } else {
    const drum = el.querySelector(".drum");
    if (drum) {
      play(drum, [
        {transform:"translateZ(-.8em) rotateX(0deg)"},
        {transform:"translateZ(-.8em) rotateX(90deg)"}
      ], 305);
    } else {
      const tilt = el.offsetWidth > 270 ? 7 : 20;
      play(el, [
        { transform: `perspective(800px) translateZ(-26px) rotateX(${tilt}deg)` },
        { transform: "perspective(800px) translateZ(0) rotateX(0deg)" }
      ], 290);
    }
  }
  if (!el.matches(".actions > *, .copy, .resume, .contact-links a, .carousel button")) return;
  const bounds = el.getBoundingClientRect();
  scatter(el.closest("dialog") ?? document.body,
    e.detail ? e.clientX : bounds.left + bounds.width / 2,
    e.detail ? e.clientY : bounds.top + bounds.height / 2);
}

/** Everything that swings up out of the depth as it scrolls into view. globals.css says from where. */
const ARRIVES = ".sections h2:not(.story h2), .story, .photo, .split>.subhead, .community p, .job, .schools article, .skills>div, .credentials li, .projects>article, .lawn-info, .board, #contact p, .mail-line, .contact-links";

export default function Motion() {
  useEffect(() => {
    const root = document.documentElement, stop = new AbortController(), { signal } = stop;
    root.toggleAttribute("data-still", startsPaused());
    const blocks = Array.from(document.querySelectorAll<HTMLElement>(ARRIVES), el => ({ el, rest: 0, out: 0 }));
    let frame = 0, last = 0, smooth = scrollY;
    let flight: { from: number; to: number; start: number; ms: number } | null = null;
    let goal = -1, at = 0;
    const limit = () => root.scrollHeight - innerHeight;

    function tick(now: number) {
      // A frame's own time can be a little before the moment it was asked for.
      const dt = Math.max(0, Math.min(now - last, 100)) / 1000;
      last = now;
      if (flight) {
        const t = Math.min(1, (now - flight.start) / flight.ms), eased = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
        scrollTo({ top: flight.from + (flight.to - flight.from) * eased, behavior: "instant" });
        if (t === 1) flight = null;
      } else if (goal >= 0) {
        // The scrollbar or keyboard took over.
        if (Math.abs(scrollY - at) > 2) goal = -1;
        else {
          at += (goal - at) * (1 - Math.exp(-dt / .1));
          if (Math.abs(goal - at) < .5) at = goal;
          scrollTo({ top: at, behavior: "instant" });
          if (at === goal) goal = -1;
        }
      }
      smooth += (scrollY - smooth) * (1 - Math.exp(-dt / .11));
      if (Math.abs(scrollY - smooth) < .3) smooth = scrollY;
      for (const block of blocks) {
        const out = still() ? 0 : Math.max(0, Math.min(1, (block.rest - smooth) / (innerHeight * .44)));
        if (out === block.out) continue;
        block.out = out;
        block.el.classList.toggle("away", out > 0);
        block.el.style.setProperty("--out", (out * out).toFixed(4));
      }
      frame = flight || goal >= 0 || smooth !== scrollY ? requestAnimationFrame(tick) : 0;
    }
    function wake() {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function measure() {
      const end = landing(document.getElementById("contact")!);
      for (const block of blocks) {
        let top = 0;
        // Offsets ignore transforms, so a block that is still swinging measures right.
        for (let el: Element | null = block.el; el instanceof HTMLElement; el = el.offsetParent) top += el.offsetTop;
        // Where it has settled: halfway up the screen, or once the last section has arrived.
        block.rest = Math.min(top - innerHeight * .54, end);
      }
      wake();
    }
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    addEventListener("resize", measure, { signal });
    addEventListener("scroll", wake, { signal, passive: true });

    // With animations off in the system, browsers jump 100 pixels per wheel notch. This glides there.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) addEventListener("wheel", e => {
      if (still() || e.defaultPrevented || e.ctrlKey || e.shiftKey || !e.deltaY || (e.target as Element).closest("dialog,.navigation.open")) return;
      e.preventDefault();
      flight = null;
      if (goal < 0) goal = at = scrollY;
      goal = Math.max(0, Math.min(limit(), goal + e.deltaY * [1, 33, innerHeight][e.deltaMode]));
      wake();
    }, { signal, passive: false });
    for (const type of ["wheel", "touchstart", "keydown"]) addEventListener(type, () => { flight = null; }, { signal, passive: true });

    document.addEventListener("click", e => {
      if (!(e.target instanceof Element) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target.closest<HTMLElement>("button,a[href]");
      if (!el || el.matches(":disabled")) return;
      const href = el.getAttribute("href"), skip = el.matches(".skip");
      const target = href?.startsWith("#") && document.getElementById(href.slice(1));
      if (!skip) press(el, e, still());
      if (!href || !target) return;

      // Links fly the camera there instead of jumping.
      e.preventDefault();
      if (location.hash !== href) history.pushState(null, "", href);
      const to = landing(target);
      goal = -1;
      if (skip || still()) scrollTo({ top: to, behavior: "instant" });
      else flight = { from: scrollY, to, start: performance.now(), ms: Math.min(1700, 600 + Math.abs(to - scrollY) * .22) };
      if (!e.detail || skip) target.focus({ preventScroll: true });
      wake();
    }, { signal, capture: true });
    return () => {
      stop.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
