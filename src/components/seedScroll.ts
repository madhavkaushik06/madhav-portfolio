const clamp = (n: number) => Math.max(0, Math.min(1, n));

function makeSeeds(host: HTMLElement, count: number) {
  // Distribute the starting points over a sphere, then follow the wind
  // from the upper right. The same path runs backwards when scrolling up.
  return Array.from({ length: count }, (_, i) => {
    const el = document.createElement("i");
    const angle = i * 2.399963;
    const depth = 1 - (i + .5) * 2 / count;
    const radius = .374 * Math.sqrt(1 - depth * depth);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const bearing = Math.acos(Math.cos(angle + Math.PI / 4)) / Math.PI;
    const start = Math.max(.006, .024 + .488*bearing - .064*depth + .025*Math.sin(i*17));
    const duration = Math.min(1 - start, .43 + .085*Math.cos(i*29));
    const width = .196 + .044*depth + .043*Math.sin(i*37);
    el.style.left = (50 + 100*x) + "%";
    el.style.top = (50 + 100*y) + "%";
    el.style.width = (100*width) + "%";
    host.append(el);
    const lift = .52 + .4*Math.cos(i*11);
    const wind = .49 + 1.24*x + .38*Math.sin(i*7);
    const roll = Math.atan2(y, x) * 180 / Math.PI;
    const twist = ((-76 + 47*Math.sin(i) - roll + 540) % 360) - 180;
    return { el, start, duration, depth, wind, lift, roll, twist, angle, active: false };
  });
}

export function bindSeeds(plant: HTMLElement, onChange: (released: boolean) => void) {
  const hero = plant.closest<HTMLElement>(".hero")!;
  const frame = plant.closest<HTMLElement>(".hero-frame")!;
  const crown = plant.querySelector<HTMLElement>(".crown")!;
  const host = plant.querySelector<HTMLElement>(".plucked")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let seeds: ReturnType<typeof makeSeeds> = [];
  let size = 0;
  let start = 0;
  let travel = 1;
  let scroll = 0;
  let manual: { at: number; released: boolean } | null = null;
  let target = 0;
  let progress = 0;
  let pending = 0;
  let last = 0;
  let loose = false;

  function paint(p: number) {
    const empty = p >= .61;
    plant.classList.toggle("scattered", empty);
    crown.classList.toggle("releasing", p > 0 && !empty);
    if (p > 0 && !empty) {
      // Open the crown around its centre so the remaining stalks stay attached.
      crown.style.setProperty("--open", Math.round(p * 355) + "deg");
      crown.style.setProperty("--density", String(clamp((.61 - p) * 6.25)));
    }
    const distance = motion.matches ? .24 : 1;
    for (const s of seeds) {
      const t = (p - s.start) / s.duration;
      if (t <= 0 || t >= 1) {
        if (s.active) s.el.style.opacity = "0";
        s.active = false;
        continue;
      }
      s.active = true;
      const wave = Math.sin(t * Math.PI);
      const x = size * distance * (t*s.wind + .1*wave*Math.sin(s.angle + 4*t));
      const y = size * distance * (t*(.32*t - s.lift) - .12*wave);
      const z = distance * s.depth * t * 225;
      const roll = s.roll + distance * (s.twist*t + 18*wave);
      const tilt = Math.sin(s.angle + 4*t) * 39;
      s.el.style.transform = `perspective(820px) translate3d(${x}px,${y}px,${z}px) rotateZ(${roll}deg) rotateY(${tilt}deg)`;
      s.el.style.opacity = String(Math.min(1,t*10,(1-t)*3.7) * (.88 + .12*s.depth));
    }
  }

  function tick(now: number) {
    pending = 0;
    const dt = Math.max(0, now - last);
    last = now;
    const lag = motion.matches ? 32 : manual === null ? 72 : 220;
    progress += (target - progress) * (1 - Math.exp(-dt / lag));
    if (Math.abs(progress - target) < .003) progress = target;
    paint(progress);
    if (progress !== target) pending = requestAnimationFrame(tick);
  }

  function update(value: number, immediate = false) {
    target = value;
    if (loose !== (target > .5)) {
      loose = target > .5;
      onChange(loose);
    }
    if (immediate) {
      cancelAnimationFrame(pending);
      pending = 0;
      progress = target;
      paint(progress);
    } else if (!pending && progress !== target) {
      last = performance.now();
      pending = requestAnimationFrame(tick);
    }
  }

  function onScroll() {
    const next = clamp((window.scrollY - start) / travel);
    if (next === scroll) return;
    scroll = next;
    // A manual scatter or regrowth starts a new interval at the current point.
    if (manual && (scroll === 0 || scroll === 1)) manual = null;
    const value = manual === null ? scroll : manual.released
      ? clamp(scroll / Math.max(.01, manual.at))
      : clamp((scroll - manual.at) / Math.max(.01, 1 - manual.at));
    const jumping = !!document.documentElement.dataset.turn || window.scrollY > start + travel + size;
    update(value, jumping);
  }

  function measure() {
    const bounds = hero.getBoundingClientRect();
    const top = Math.min(bounds.top + window.scrollY, innerHeight - frame.offsetHeight);
    start = bounds.top + window.scrollY - top;
    travel = Math.max(1, bounds.height - frame.offsetHeight);
    size = plant.clientWidth;
    const count = size < 390 ? 38 : 68;
    if (seeds.length !== count) {
      host.replaceChildren();
      seeds = makeSeeds(host, count);
    }
    frame.style.top = top + "px";
    onScroll();
    paint(progress);
  }

  const observer = new ResizeObserver(measure);
  observer.observe(hero);
  observer.observe(plant);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", measure);
  measure();
  return {
    toggle() {
      manual = { at: scroll, released: !loose };
      update(loose ? 0 : 1);
    },
    destroy() {
      cancelAnimationFrame(pending);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      observer.disconnect();
      host.replaceChildren();
    },
  };
}
