import assert from "node:assert/strict";
import { test } from "node:test";
import { DEEP, LIMIT, ROUND, WIDE, grow, newLawn, pull } from "./lawnRules.ts";

function dice(seed = 7) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

test("a pulled weed scores once", () => {
  const lawn = newLawn(dice());
  const { id } = lawn.weeds[0];
  assert.ok(pull(lawn, id));
  assert.equal(pull(lawn, id), undefined);
  assert.equal(lawn.pulled, 1);
});

test("an ignored weed goes to seed and is replaced nearby", () => {
  const lawn = newLawn(dice());
  lawn.weeds = [{ id: 99, x: 0, z: 0, age: 0, ripe: 1 }];
  lawn.wait = 100;
  assert.equal(grow(lawn, 2.7, dice()).length, 1);
  assert.equal(lawn.spread, 1);
  assert.ok(lawn.weeds.length >= 1 && lawn.weeds.every(w => w.id !== 99));
});

test("a neglected round stays in bounds, under the limit and ends on time", () => {
  const roll = dice(42), lawn = newLawn(roll);
  for (let t = 0; t < ROUND + 1; t += .05) {
    grow(lawn, .05, roll);
    assert.ok(lawn.weeds.length <= LIMIT);
    assert.ok(lawn.weeds.every(w => Math.abs(w.x) <= WIDE && Math.abs(w.z) <= DEEP));
  }
  assert.equal(lawn.left, 0);
  assert.equal(pull(lawn, lawn.weeds[0].id), undefined);
});
