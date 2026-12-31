// A piece that stands on the ground has its shadow right up against it, with no rim of light between the two.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const skill = path.resolve(import.meta.dirname, '..', 'skills', 'claymation');
const { PNG } = createRequire(path.join(skill, 'package.json'))('pngjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-contact-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('no rim of light shows between a standing piece and its shadow', () => {
  const out = path.join(tmp, 'bunny');
  execFileSync(process.execPath, [path.join(skill, 'scripts/render.mjs'), path.join(skill, 'assets/scenes/bunny.js'), '--still', '1', '--size', '640x360', '--ss', '2', '--nolens', '--grain', '0', '--out', out], { stdio: 'pipe' });
  const { width, height, data } = PNG.sync.read(fs.readFileSync(out + '.png'));
  const at = (x, y) => data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3);
  let looked = 0;
  for (let x = Math.round(width * 0.49); x < width * 0.55; x++) {
    let y = height - 1; while (y > 0 && at(x, y)[1] > at(x, y)[2] * 1.4) y--;       // up the yellow paper to the first pink
    const ground = []; for (let k = y + 2; k < y + height * 0.06; k++) ground.push(at(x, k)[0]);
    const darkest = ground.indexOf(Math.min(...ground)), before = Math.max(...ground.slice(0, darkest + 1));
    assert.ok(Math.max(...ground) - ground[darkest] > 30, `there is a shadow under the bunny at x ${x}`);
    assert.ok(before - ground[darkest] < 25, `light shows between the clay and its shadow at x ${x}: ${ground.slice(0, darkest + 1)}`);
    looked++;
  }
  assert.ok(looked > 30);
});
