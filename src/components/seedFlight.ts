// Set up a short flight once. Only transforms and opacity change after launch.
export function scatter(
  parent: HTMLElement, x: number, y: number, radius = 0, returning = false
) {
  if (typeof parent.animate !== "function") return;
  const bloom = radius > 0;
  const burst = document.createElement("span");
  burst.className = bloom ? "seed-burst bloom-burst" : "seed-burst";
  burst.ariaHidden = "true";
  burst.style.left = x + "px";
  burst.style.top = y + "px";
  const count = bloom ? (radius < 175 ? 28 : 42) : 4;
  const up = bloom || y > innerHeight * .33 ? -1 : 1;
  const wind = bloom ? radius * 1.7 : x > innerWidth * .72 ? -40 : 32;

  for (let i = 0; i < count; i++) {
    const seed = document.createElement("i");
    const a = i * 2.399963;
    const depth = 1 - (i + .5) * 2 / count;
    const r = radius * Math.sqrt(1 - depth * depth) * .86;
    const dx = r * Math.cos(a);
    const dy = r * Math.sin(a);
    const size = bloom ? radius * (.48 + .21 * Math.cos(i * 13)) : 48;
    const vx = wind + Math.cos(a) * (bloom ? radius * 1.6 : 62);
    const vy = up * (bloom ? (1.4 + Math.sin(i) * .9) * radius : 64 + 32 * Math.sin(i));
    const roll = -85 + 38 * Math.sin(a);
    const start = bloom ? roll + 90 * Math.sin(a) : roll;
    const pose = (t: number) => {
      const fall = t * t * (bloom ? radius * .64 : 28);
      const z = depth * (bloom ? 92 + 290 * t : 290 * t);
      return `perspective(820px) translate3d(${dx + vx * t}px,${dy + vy * t + fall}px,${z}px) rotateZ(${start + (roll - start + 45) * t}deg) rotateY(${Math.sin(a + 3 * t) * 50}deg)`;
    };

    seed.style.width = size + "px";
    seed.style.margin = -size / 2 + "px";
    burst.append(seed);
    const flight = seed.animate([
      { transform: pose(0), opacity: 0 },
      { transform: pose(.09), opacity: .98, offset: .09 },
      { transform: pose(.6), opacity: .84, offset: .6 },
      { transform: pose(1), opacity: 0 }
    ], {
      duration: bloom ? 820 + i % 6 * 65 : 490 + i * 36,
      delay: bloom ? (1 - dx / radius) * 82 : 20 * i,
      easing: "cubic-bezier(.16,.45,.54,1)",
      fill: "both",
      direction: returning ? "reverse" : "normal"
    });
    flight.onfinish = () => {
      seed.remove();
      if (!burst.childElementCount) burst.remove();
    };
  }
  parent.querySelector(":scope > .seed-burst")?.remove();
  parent.append(burst);
}
