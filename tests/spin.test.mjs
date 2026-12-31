import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTS, alive } from '../skills/claymation/assets/lib/clayalive.js';

test('spin crouches, turns once in the air and squashes on landing', () => {
  const rows = ACTS.spin;
  const first = rows.findIndex((p) => p.y > 0);
  const last = rows.findLastIndex((p) => p.y > 0);
  assert.ok(first > 0 && rows[first - 1].squash < 0.8, 'crouches first');
  const air = rows.slice(first, last + 1);
  assert.ok(air.every((p) => p.y > 0 && p.sway > 0), 'arms out in the air');
  assert.ok(air.every((p, i) => i === 0 || p.turn > air[i - 1].turn));
  assert.equal(air.at(-1).turn, Math.PI * 2);
  assert.ok(rows[last + 1].squash < 0.8 && !rows[last + 1].y, 'squashes on landing');
  assert.deepEqual(rows.at(-1), {});
});

test('spin plays and mirrors through life', () => {
  for (const mirror of [false, true]) {
    const poses = [];
    const life = alive({ height: 1, width: 1, arms: 2, legs: [], pose: (p) => poses.push(p) }, { calm: true });
    life.play('spin', { mirror });
    assert.equal(life.busy, true);
    for (let i = 0; i < ACTS.spin.length; i++) life.step();
    assert.equal(life.busy, false);
    assert.equal(poses.find((p) => Math.abs(p.turn) === Math.PI * 2).turn, (mirror ? -1 : 1) * Math.PI * 2);
    assert.equal(poses.at(-1).turn, 0);
  }
});

test('alive includes spin in its idle rotation', () => {
  let spins = 0;
  const life = alive({ height: 1, width: 1, arms: 2, legs: [], pose: (p) => { if (Math.abs(p.turn) > Math.PI) spins++; } }, { seed: 2 });
  for (let i = 0; i < 6000; i++) life.step();
  assert.ok(spins > 0);
});
