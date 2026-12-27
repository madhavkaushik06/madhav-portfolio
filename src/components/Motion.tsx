"use client";
import { useEffect } from "react";
import { scatter } from "./seedFlight";

export const easing = "cubic-bezier(.22,1,.36,1)";
export function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

export default function Motion() {
  useEffect(() => {
    const arrival = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        arrival.unobserve(entry.target);
        if (reduced() || entry.boundingClientRect.top < 0) continue;
        play(entry.target, [
          { transform:"perspective(1100px) rotateX(-9deg) translate3d(0,14px,-36px)", opacity:.55 },
          { transform:"none", opacity:1 }
        ], 360);
      }
    }, { threshold: .04 });
    document.querySelectorAll("[data-arrive]").forEach(el => arrival.observe(el));

    function activate(e: MouseEvent) {
      if (!(e.target instanceof Element) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target.closest<HTMLElement>("button,a[href]");
      if (!el || el.matches(":disabled,.seed-head")) return;
      const href = el.getAttribute("href");
      const target = href?.startsWith("#") && document.getElementById(href.slice(1));
      const calm = reduced();
      if (!href || !target) {
        press(el, e, calm);
        return;
      }

      // Move immediately, then tilt only the arriving content. No page snapshots.
      e.preventDefault();
      const sign = target.getBoundingClientRect().top > 90 ? -1 : 1;
      if (el.closest(".mast")) press(el, e, calm);
      if (location.hash !== href) history.pushState(null, "", href);
      target.scrollIntoView({ behavior: "instant", block: "start" });
      if (!e.detail || el.matches(".skip")) target.focus({ preventScroll: true });
      if (el.matches(".skip")) return;

      const section = target.id === "home" ? target.querySelector(".intro")! : target;
      section.querySelectorAll("[data-arrive]").forEach(child => arrival.unobserve(child));
      const offset = calm ? 0 : 26 * sign;
      const tilt = calm ? 4 : 26;
      for (const part of Array.from(section.children)) {
        const top = part.getBoundingClientRect().top;
        if (top >= innerHeight || top < -innerHeight) continue;
        play(part, [
          { transform: `perspective(1200px) translate3d(0,${offset}px,${calm ? 0 : -85}px) rotateX(${sign * tilt}deg)`, opacity: calm ? .85 : .45 },
          { transform: "perspective(1200px) translate3d(0,0,0) rotateX(0deg)", opacity: 1 }
        ], calm ? 170 : 420);
      }
    }
    document.addEventListener("click", activate, true);
    return () => {
      document.removeEventListener("click", activate, true);
      arrival.disconnect();
    };
  }, []);
  return null;
}
