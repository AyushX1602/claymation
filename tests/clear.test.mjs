// render.mjs --clear: the clay with nothing behind it, for a page of any colour.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const skill = path.resolve(import.meta.dirname, '..', 'skills', 'claymation');
const { PNG } = createRequire(path.join(skill, 'package.json'))('pngjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clay-clear-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const run = (...a) => execFileSync(process.execPath, [path.join(skill, 'scripts/render.mjs'), path.join(skill, 'assets/scenes/bunny.js'), '--size', '320x320', ...a], { encoding: 'utf8', stdio: 'pipe' });

test('--clear leaves the paper out and keeps the colour of the clay right to its edge', () => {
  run('--still', '0', '--clear', '--out', path.join(tmp, 'bunny'));
  const { data, width, height } = PNG.sync.read(fs.readFileSync(path.join(tmp, 'bunny.png'))), at = (x, y) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)];
  for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) assert.equal(at(x, y)[3], 0, 'nothing in the corners');
  // Down to three quarters of the way: the foot is in the shade, and dark in its own right.
  let solid = 0, edge = 0, dark = 0;
  for (let i = 0; i < width * height * 3; i += 4) { if (data[i + 3] === 255) solid++; else if (data[i + 3] > 0) { edge++; if (data[i] < 90) dark++; } }
  assert.ok(solid > width * height * 0.08, 'the bunny is there');
  assert.ok(edge > 100, 'its edge is soft');
  assert.ok(dark < edge * 0.1, `pink clay has a pink edge, not a dark one (${dark} of ${edge})`);
});

test('without --clear every pixel is solid, and --clear says no to a film that cannot be see-through', () => {
  run('--still', '0', '--out', path.join(tmp, 'paper'));
  const { data } = PNG.sync.read(fs.readFileSync(path.join(tmp, 'paper.png')));
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) assert.fail('a see-through pixel');
  assert.throws(() => run('--clear', '--mp4', '--out', path.join(tmp, 'no')), /--clear works with --still and --webp/);
  assert.throws(() => run('--clear', '--mp4-fps=30', '--out', path.join(tmp, 'no')), /--clear works with --still and --webp/);
});
