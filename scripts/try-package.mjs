// Tries the package the way somebody new would: packs it, installs the tarball in an empty folder with the line from
// the README, and renders the README's bunny with the README's command. The tests look at the files in this repo, so
// only this notices a file that never makes it into the tarball.   node scripts/try-package.mjs   (needs ffmpeg)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..'), readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claymation-try-'));
const run = (cmd, args, cwd = dir) => {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  try { execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }); } catch (e) { console.error(e.stdout); throw e; }
};
const line = (start) => { const found = readme.split('\n').find((l) => l.startsWith(start)); assert.ok(found, `the README has a line that starts with "${start}"`); return found.split('#')[0].trim().split(/\s+/); };

try {
  run('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', dir], root);
  const tarball = fs.readdirSync(dir).find((f) => f.endsWith('.tgz'));
  assert.ok(tarball, 'npm pack made a tarball');

  fs.writeFileSync(path.join(dir, 'package.json'), '{ "name": "somebody-new", "private": true, "type": "module" }\n');
  const [npm, ...install] = line('npm install claymation three@');
  run(npm, [...install.map((a) => (a === 'claymation' ? `./${tarball}` : a)), '--no-audit', '--no-fund']);

  // npm shows the first README.* it comes across on the package page, so there must be one, in English.
  const home = path.join(dir, 'node_modules/claymation');
  assert.deepEqual(fs.readdirSync(home).filter((f) => /^readme(\.|$)/i.test(f)), ['README.md'], 'README.md is the only one npm can pick');
  assert.equal(fs.readFileSync(path.join(home, 'README.md'), 'utf8'), readme);

  const bunny = readme.match(/```js\n(\/\/ bunny\.js\n[\s\S]+?)```/)?.[1];
  assert.ok(bunny, 'the README has bunny.js');
  fs.writeFileSync(path.join(dir, 'bunny.js'), bunny);
  const [npx, ...render] = line('npx claymation bunny.js --mp4');
  run(npx, ['--no-install', ...render, '--size', '320x180', '--out', 'film']);
  run(npx, ['--no-install', 'claymation', 'bunny.js', '--still', '0.5', '--size', '320x180', '--out', 'still']);
  run(npx, ['--no-install', 'claymation', 'bunny.js', '--glb', '--out', 'model']);
  const starts = (file, at, text) => assert.equal(fs.readFileSync(path.join(dir, file)).toString('latin1', at, at + text.length), text, `${file} is what it says it is`);
  starts('film.mp4', 4, 'ftyp'); starts('still.png', 1, 'PNG'); starts('model.glb', 0, 'glTF');

  // Every entry loads by name from here, as an import in somebody's own project does.
  const names = Object.keys(JSON.parse(fs.readFileSync(path.join(home, 'package.json'), 'utf8')).exports)
    .filter((n) => n !== './package.json').map((n) => `claymation${n.slice(1).replace('*', 'breakfast')}`);
  run(process.execPath, ['--input-type=module', '-e', `globalThis.self = globalThis; for (const n of ${JSON.stringify(names)}) await import(n);`]);

  // The types too, against the same uses npm run types checks here.
  fs.mkdirSync(path.join(dir, 'node_modules/@types'), { recursive: true });
  fs.symlinkSync(path.join(root, 'node_modules/@types/three'), path.join(dir, 'node_modules/@types/three'), 'dir');
  fs.copyFileSync(path.join(root, 'types/check.ts'), path.join(dir, 'check.ts'));
  fs.copyFileSync(path.join(root, 'types/tsconfig.json'), path.join(dir, 'tsconfig.json'));
  run(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', dir]);
  console.log(`${tarball} works from an empty folder: ${names.length} entries, the README's bunny as a film, a still and a model, and the types.`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
