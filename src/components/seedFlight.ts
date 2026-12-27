// A brief trail for clicks on controls away from the flower.
export function scatter(parent: HTMLElement, x: number, y: number) {
  if (typeof parent.animate !== "function") return;
  const burst = document.createElement("span");
  burst.className = "seed-burst";
  burst.ariaHidden = "true";
  burst.style.left = x + "px";
  burst.style.top = y + "px";
  const up = y > innerHeight * .33 ? -1 : 1;
  const wind = x > innerWidth * .72 ? -40 : 32;

  for (let i = 0; i < 4; i++) {
    const seed = document.createElement("i");
    const a = i * 2.399963;
    const depth = 1 - (i + .5) / 2;
    const vx = wind + Math.cos(a) * 62;
    const vy = up * (64 + 32 * Math.sin(i));
    const roll = -85 + 38 * Math.sin(a);
    const pose = (t: number) =>
      `perspective(820px) translate3d(${vx*t}px,${vy*t + t*t*28}px,${depth*290*t}px) rotateZ(${roll + 45*t}deg) rotateY(${Math.sin(a + 3*t)*50}deg)`;

    seed.style.width = "48px";
    seed.style.margin = "-24px";
    burst.append(seed);
    const flight = seed.animate([
      { transform: pose(0), opacity: 0 },
      { transform: pose(.09), opacity: .98, offset: .09 },
      { transform: pose(.6), opacity: .84, offset: .6 },
      { transform: pose(1), opacity: 0 }
    ], {
      duration: 490 + i * 36,
      delay: 20 * i,
      easing: "cubic-bezier(.16,.45,.54,1)",
      fill: "both"
    });
    flight.onfinish = () => {
      seed.remove();
      if (!burst.childElementCount) burst.remove();
    };
  }
  parent.querySelector(":scope > .seed-burst")?.remove();
  parent.append(burst);
}
