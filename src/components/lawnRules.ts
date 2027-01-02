// The rules of the lawn game, kept apart from the drawing so they can be tested.
export const ROUND = 30;
export const LIMIT = 16;
export const WIDE = 2.7;
export const DEEP = 1.75;
const BLOOM = .5;

export type Weed = { id: number; x: number; z: number; age: number; ripe: number };
export type Lawn = { weeds: Weed[]; left: number; pulled: number; spread: number; wait: number; next: number };
type Dice = () => number;

export const white = (w: Weed) => w.age >= w.ripe;
export const gone = (w: Weed) => w.age >= w.ripe + 1.6;

/** Adds a weed where there is room. A full or crowded lawn stays as it is. */
export function sprout(lawn: Lawn, dice: Dice, near?: Weed) {
  for (let tries = 0; tries < 14 && lawn.weeds.length < LIMIT; tries++) {
    const x = near ? near.x + (dice() - .5) * 2.4 : (dice() * 2 - 1) * WIDE;
    const z = near ? near.z + (dice() - .5) * 2 : (dice() * 2 - 1) * DEEP;
    if (Math.abs(x) > WIDE || Math.abs(z) > DEEP) continue;
    if (lawn.weeds.some(w => Math.hypot(w.x - x, w.z - z) < .62)) continue;
    lawn.weeds.push({ id: lawn.next++, x, z, age: 0, ripe: 3.4 + dice() * 1.6 });
    return;
  }
}

export function newLawn(dice: Dice = Math.random): Lawn {
  const lawn: Lawn = { weeds: [], left: ROUND, pulled: 0, spread: 0, wait: .8, next: 1 };
  for (let i = 0; i < 5; i++) sprout(lawn, dice);
  for (const w of lawn.weeds) w.age = BLOOM + dice();
  return lawn;
}

/** Moves the round on by `dt` seconds and returns the weeds that just went to seed. */
export function grow(lawn: Lawn, dt: number, dice: Dice = Math.random): Weed[] {
  if (lawn.left <= 0) return [];
  lawn.left = Math.max(0, lawn.left - dt);
  for (const w of lawn.weeds) w.age += dt;
  const blown = lawn.weeds.filter(gone);
  lawn.weeds = lawn.weeds.filter(w => !gone(w));
  for (const w of blown) { lawn.spread++; sprout(lawn, dice, w); sprout(lawn, dice, w); }
  lawn.wait -= dt;
  if (lawn.wait <= 0) {
    sprout(lawn, dice);
    lawn.wait = .5 + .45 * (lawn.left / ROUND);
  }
  return blown;
}

export function pull(lawn: Lawn, id: number) {
  const w = lawn.left > 0 && lawn.weeds.find(w => w.id === id);
  if (!w) return;
  lawn.weeds = lawn.weeds.filter(other => other !== w);
  lawn.pulled++;
  return w;
}
