// kit.doodle(strokes, { gpu: true }): the vertex shader bends the creature. It must look as the processor bends it,
// shadows, stickers and limbs included, in headless-gl's WebGL1, and whatever reads the points (picking, model export)
// must still get the bent shape.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

globalThis.self = globalThis;
const repo = path.resolve(import.meta.dirname, '..');
const require = createRequire(path.join(repo, 'skills/claymation/package.json'));
const THREE = await import(pathToFileURL(require.resolve('three')).href);
const kit = await import(pathToFileURL(path.join(repo, 'skills/claymation/assets/lib/index.js')).href);

const W = 240, H = 180;
const gl = require('gl')(W, H, { preserveDrawingBuffer: true });
const canvas = { width: W, height: H, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => gl };
const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, W / H, 0.25, 30);
camera.position.set(0.4, 1.3, 4.2); camera.lookAt(0, 0.8, 0); camera.updateMatrixWorld();
const set = kit.claySet(scene); kit.setupRenderer(renderer, set);
renderer.debug.onShaderError = (ctx, program, vs, fs) => assert.fail(ctx.getShaderInfoLog(vs) + ctx.getShaderInfoLog(fs));
after(() => gl.getExtension('STACKGL_destroy_context').destroy());

const ring = (r, n = 48, cy = 1) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * Math.PI * 2; return [Math.cos(a) * r, cy + Math.sin(a) * r]; });
const line = (...p) => p.slice(1).flatMap((q, i) => Array.from({ length: 9 }, (_, k) => [p[i][0] + (q[0] - p[i][0]) * k / 8, p[i][1] + (q[1] - p[i][1]) * k / 8]));
// Limbs pulled out of the body, a hat, a bow on a waving arm and a finger mark.
const pulled = (gpu) => {
  const d = kit.doodle([{ points: ring(0.5, 48, 0.75), color: 0xd9472f }], { seed: 5, gpu });
  d.pull([[-0.4, 0.85], [-0.75, 1.05], [-0.95, 1.3]], true); d.pull([[0.4, 0.85], [0.75, 1.05], [0.95, 1.3]], true);
  d.pull([[-0.2, 0.32], [-0.22, -0.05]], true); d.pull([[0.2, 0.32], [0.22, -0.05]], true);
  d.stick({ sticker: 'tophat', ...kit.fitting(d, 'tophat') }); d.stick({ sticker: 'bow', at: [0.8, 1.2], size: 0.25 });
  d.mark({ r: 0.1, depth: 0.032, path: [{ p: [0.25, 0.55, +d.top(0.25, 0.55).toFixed(3)], n: [0, 0, 1] }] });
  return d;
};
// Arms and legs drawn as lines of their own, a star on one arm and a mouth that was drawn.
const drawn = (gpu) => {
  const d = kit.doodle([
    { points: ring(0.45, 48, 0.85), color: 0x3b84cc },
    { points: line([-0.38, 0.95], [-0.7, 1.15], [-0.9, 1.4]) }, { points: line([0.38, 0.95], [0.7, 1.15], [0.9, 1.4]) },
    { points: line([-0.18, 0.45], [-0.22, 0.02]) }, { points: line([0.18, 0.45], [0.22, 0.02]) },
  ], { seed: 4, gpu });
  d.stick({ sticker: 'star', at: [0.72, 1.17], size: 0.2 }); d.stick({ sticker: 'shades', ...kit.fitting(d, 'shades') });
  return d;
};
const POSES = [{}, { squash: 0.8, bend: 0.35, twist: 0.3 }, { sway: 0.9, squash: 1.1 }, { step: 1, lift: 1, sway: -0.5 }, { step: -0.7, lift: -1, bend: -0.2 }, { ripple: 0.1, phase: 1.3, swell: 0.7 }];

const draw = (d, pose) => {
  scene.add(d.group); if (pose) d.pose(pose); kit.boil(3); renderer.render(scene, camera);
  const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); scene.remove(d.group); return px;
};
// Mean channel error out of 255, and the share of pixels off by more than a little (an outline that moved by one).
const compare = (a, b) => { let sum = 0, off = 0; for (let i = 0; i < a.length; i += 4) { let worst = 0; for (let k = 0; k < 3; k++) { const e = Math.abs(a[i + k] - b[i + k]); sum += e; worst = Math.max(worst, e); } if (worst > 40) off++; } return { mean: sum / (a.length * 0.75), off: off / (a.length / 4) }; };
const meshes = (d) => [...d.pieces.map((p) => p.mesh), ...d.stuck.flatMap((s) => s.lumps.map((l) => l.mesh)), ...Object.values(d.mouths).map((m) => m.mesh)];

const cpuPulled = pulled(false), gpuPulled = pulled(true), cpuDrawn = drawn(false), gpuDrawn = drawn(true);

// The graphics card works in single precision and a software one (SwiftShader, as on CI) with rougher sines, so the
// two pictures differ a little at outlines and shadow edges: a mean of up to 0.02 on Metal and 0.17 in SwiftShader, with
// at most 0.1% of the pixels off. Any of bend, twist, sway or ripple off by 0.05 gives a mean of 0.5 or more and 0.37%.
test('the shader bends a creature as the processor does in WebGL 1, shadows, glossy stickers, marks and limbs included', () => {
  assert.equal(renderer.capabilities.isWebGL2, false);
  for (const [name, cpu, gpu] of [['pulled', cpuPulled, gpuPulled], ['drawn', cpuDrawn, gpuDrawn]]) for (const pose of POSES) {
    const { mean, off } = compare(draw(cpu, pose), draw(gpu, pose));
    assert.ok(mean < 0.3 && off < 0.0025, `${name} ${JSON.stringify(pose)}: mean ${mean.toFixed(3)}, ${(off * 100).toFixed(2)}% of pixels off`);
    gpu.eyes.forEach((e, i) => assert.ok(e.group.position.distanceTo(cpu.eyes[i].group.position) < 1e-9, 'the eyes are where the processor puts them'));
  }
  const glossy = meshes(gpuDrawn).filter((m) => m.material.isMeshPhysicalMaterial), bends = (m) => 'CLAY_BEND' in (m.material.defines ?? {});
  assert.ok(glossy.length && glossy.every(bends), 'glossy stickers bend in the shader');
  assert.ok(!meshes(cpuDrawn).some(bends) && !meshes(cpuPulled).some(bends), 'the clay bent on the processor keeps its own shader, boil included');
});

test('the shadow is cast by the bent shape, not the one at rest', () => {
  const pose = { squash: 0.8, bend: 0.35, twist: 0.3 }, want = draw(cpuPulled, pose), kept = [];
  gpuPulled.group.traverse((o) => { if (o.customDepthMaterial) { kept.push([o, o.customDepthMaterial]); o.customDepthMaterial = undefined; } });
  const flat = compare(want, draw(gpuPulled, pose)).mean;
  for (const [o, m] of kept) o.customDepthMaterial = m;
  const bent = compare(want, draw(gpuPulled, pose)).mean;
  assert.ok(kept.length > 5 && flat > 0.3 && bent < flat / 5, `without its own shadow pass ${flat.toFixed(3)}, with ${bent.toFixed(3)}`);
});

test('every creature bends with the same few shader programs', () => {
  draw(gpuPulled, { sway: 0.4 }); draw(gpuDrawn, { sway: 0.4 });
  const before = renderer.info.programs.length, d = drawn(true);
  draw(d, { sway: 0.4, bend: 0.2 }); assert.equal(renderer.info.programs.length, before); d.dispose();
});

test('a pose sends nothing new to the graphics card, only on the processor does it', () => {
  const versions = (d) => meshes(d).flatMap((m) => [m.geometry.attributes.position.version, m.geometry.attributes.normal.version]).join();
  const life = (d) => kit.alive(d, { seed: 3 }), g = life(gpuPulled), c = life(cpuPulled);
  g.step(); c.step(); const was = [versions(gpuPulled), versions(cpuPulled)];
  for (let i = 0; i < 60; i++) { g.step(); c.step(); }
  assert.equal(versions(gpuPulled), was[0]); assert.notEqual(versions(cpuPulled), was[1]);
});

test('its bounds hold every point it is bent to, without being much bigger', () => {
  const p = new THREE.Vector3();
  const wild = { squash: 0.6, bend: -1.2, twist: -0.9, sway: 1, step: 1, lift: 2, ripple: -0.2, phase: 4 };
  for (const [cpu, gpu] of [[cpuPulled, gpuPulled], [cpuDrawn, gpuDrawn]]) for (const pose of [...POSES, wild]) {
    cpu.pose(pose); gpu.pose(pose);
    meshes(cpu).forEach((m, i) => {
      if (!m.visible) return;
      const ball = meshes(gpu)[i].geometry.boundingSphere, a = m.geometry.attributes.position, what = `${m.userData.piece?.kind ?? 'a sticker'} in ${JSON.stringify(pose)}`;
      for (let k = 0; k < a.count; k++) assert.ok(ball.distanceToPoint(p.fromBufferAttribute(a, k)) <= 1e-4, `a point of ${what} is outside its bounds`);
      // The processor's own bounds are a box round the bent points: anything far bigger culls and picks for nothing.
      if (pose !== wild) assert.ok(ball.radius < m.geometry.boundingSphere.radius * 2, `bounds of ${ball.radius.toFixed(3)} for ${what}, ${m.geometry.boundingSphere.radius.toFixed(3)} on the processor`);
    });
  }
});

// The processor puts three points in four back between two others, and the shader and bake() bend every point. The
// points the processor bends itself come out the same either way; most is how far the others are apart. That is at
// most 0.005 for limbs drawn as lines, and for limbs pulled out of a body 1.56 tall 0.047 when it walks and 0.054 in
// the strongest pose here, where points move up to 1.7 from rest.
const against = (g, c) => {
  const a = g.geometry.attributes.position.array, b = c.geometry.attributes.position.array, from = (c.geometry.split?.from ?? a.length / 3) * 3;
  let same = a.length === b.length, most = 0; for (let i = 0; i < from; i++) if (a[i] !== b[i]) same = false; for (let i = from; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i]));
  return { same, most };
};
const STRONG = { squash: 0.6, bend: -1.2, twist: -0.9, sway: 1, step: 1, lift: 2, ripple: -0.2, phase: 4 };

test('picking finds the bent clay, and bends only what the ray can reach, sending nothing to the graphics card', () => {
  const pose = { squash: 0.85, bend: 0.4, twist: 0.25, sway: 0.6 }, ray = new THREE.Raycaster(), hit = (d) => { d.group.updateMatrixWorld(true); return ray.intersectObject(d.group, true)[0]; };
  cpuPulled.pose(pose); gpuPulled.pose(pose);
  const b = cpuPulled.body.mesh, at = new THREE.Vector3(), a = b.geometry.attributes, g = gpuPulled.body.mesh, versions = () => meshes(gpuPulled).map((m) => m.geometry.attributes.position.version).join();
  let best = 0; for (let i = 0; i < a.position.count; i++) if (a.normal.getZ(i) > a.normal.getZ(best)) best = i;      // a point on the front of the bent body
  b.localToWorld(at.fromBufferAttribute(a.position, best));
  ray.set(camera.position, at.clone().sub(camera.position).normalize());
  const sent = versions(), want = hit(cpuPulled), got = hit(gpuPulled);
  assert.ok(want && got && got.object === g && got.point.distanceTo(want.point) < 1e-3, 'the same spot on the same piece');
  const corners = (m, { a: i, b: j, c: k }) => [i, j, k].flatMap((n) => ['position', 'normal'].flatMap((of) => [0, 1, 2].map((c) => m.geometry.attributes[of].getComponent(n, c))));
  const picked = corners(g, got.face); assert.equal(versions(), sent, 'nothing sent');
  assert.ok(!against(g, b).same, 'only the points near the ray are bent');
  gpuPulled.bake(); assert.ok(against(g, b).same, 'bake() then bends all the others, as the processor does'); assert.deepEqual(picked, corners(g, got.face), 'the corners of the triangle that was hit were bent as bake() bends them');
  assert.equal(g.userData.bend.u.uBendM.value.y, 1, 'the shader still bends it');
  const hat = gpuPulled.stuck[0].lumps[0].mesh.userData.bend; gpuPulled.pose({ ...pose, squash: 0.9 }); const was = [g.userData.bend.baked, hat.baked];
  ray.set(camera.position, new THREE.Vector3(0, 1, 0)); assert.equal(hit(gpuPulled), undefined); assert.deepEqual([g.userData.bend.baked, hat.baked], was, 'a ray that cannot reach it bakes nothing');
});

// raycast() skips the triangles whose boxes the ray misses. What it finds must be all that three.js finds when it
// tries every triangle: the same triangles, points and normals, in the same order.
test('a ray finds exactly what trying every triangle finds, in any pose and after a mark', () => {
  let seed = 7; const any = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  const said = (hits) => hits.map((h) => [h.object.id, h.faceIndex, h.distance, ...h.point, h.face.a, h.face.b, h.face.c, ...h.face.normal]);
  const seen = (d) => meshes(d).filter((m) => m.visible), all = (d, ray) => seen(d).flatMap((m) => {
    const g = m.geometry, box = g.boundingBox, hits = []; g.boundingBox = null; THREE.Mesh.prototype.raycast.call(m, ray, hits); g.boundingBox = box; return hits;
  }).sort((p, q) => p.distance - q.distance);
  let found = 0;
  for (const d of [cpuPulled, gpuPulled, cpuDrawn, gpuDrawn]) for (const [n, pose] of [...POSES, STRONG].entries()) {
    d.pose(pose); if (n === 2) d.mark({ r: 0.12, depth: 0.04, path: [{ p: [0.1, 0.7, +d.top(0.1, 0.7).toFixed(3)], n: [0, 0, 1] }] }); if (n === 4) d.undo();
    d.group.updateMatrixWorld(true);
    const rays = Array.from({ length: 8 }, () => { const from = new THREE.Vector3(any(-3, 3), any(-0.5, 3), any(2, 4)); return new THREE.Raycaster(from, new THREE.Vector3(any(-0.8, 0.8), any(0.2, 1.4), 0).sub(from).normalize()); });
    const got = rays.map((ray) => said(ray.intersectObjects(seen(d), false)));
    d.bake(); rays.forEach((ray, i) => { const want = said(all(d, ray)); found += want.length; assert.deepEqual(got[i], want, `${d.gpu ? 'shader' : 'processor'}, ${JSON.stringify(pose)}`); });
  }
  assert.ok(found > 100, `${found} hits compared`);
});

// Half of a pair is a mirror picture, with the corners of its triangles in another order.
test('a ray finds the corners of both stickers of a pair', () => {
  const at = Array.from({ length: 3 }, () => new THREE.Vector3()), n = new THREE.Vector3(), along = new THREE.Vector3(), to = new THREE.Vector3(), ray = new THREE.Raycaster();
  for (const gpu of [false, true]) {
    const d = kit.doodle([{ points: ring(0.5, 48, 0.75), color: 0xd9472f }], { seed: 5, gpu }); d.stick({ sticker: 'ears', ...kit.fitting(d, 'ears') });
    d.pose({ squash: 0.9, bend: 0.2 }); d.group.updateMatrixWorld(true); d.bake();
    for (const { mesh: m, side } of d.stuck[0].lumps) {
      const { index, attributes: { position } } = m.geometry; let missed = 0;
      for (let t = 0; t < index.count; t += 15) for (let k = 0; k < 3; k++) {        // skimming over the clay to just inside the corner
        at.forEach((p, i) => m.localToWorld(p.fromBufferAttribute(position, index.getX(t + i)))); THREE.Triangle.getNormal(...at, n); if (!n.lengthSq()) continue;
        to.set(0, 0, 0); at.forEach((p, i) => to.addScaledVector(p, i === k ? 0.98 : 0.01)); along.set(n.y, n.z, n.x).cross(n).normalize();
        ray.ray.origin.copy(to).addScaledVector(along, 0.1).addScaledVector(n, 0.01); ray.ray.direction.copy(to).sub(ray.ray.origin).normalize();
        const hits = []; m.raycast(ray, hits); if (!hits.some((h) => h.faceIndex === t / 3)) missed++;
      }
      assert.equal(missed, 0, `${gpu ? 'shader' : 'processor'}, side ${side}`);
    }
    d.dispose();
  }
});

test('a ray follows a mark that changes while the pose does not, and takes clay without an index', () => {
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.35, 4), new THREE.Vector3(0, 0, -1)), hit = (d) => { d.group.updateMatrixWorld(true); return ray.intersectObject(d.body.mesh, false).map((h) => [h.faceIndex, h.distance]); };
  for (const gpu of [false, true]) {
    const d = kit.doodle([{ points: ring(0.5, 48, 0.75), color: 0xd9472f }], { seed: 5, gpu }), far = () => hit(d)[0][1], again = () => { d.pose({ squash: 0.8 }); d.pose({ squash: 0.9 }); return far(); };
    d.pose({ squash: 0.9 }); const before = far(), m = d.mark({ r: 0.12, depth: 0.03, path: [{ p: [0, 0.35, +d.top(0, 0.35).toFixed(3)], n: [0, 0, 1] }] });
    if (gpu) { const marked = far(); assert.ok(marked > before + 0.01, 'into the mark'); m.depth = 0.06; d.remark(); const deeper = far(); assert.ok(deeper > marked + 0.01, 'and deeper'); d.bake(); assert.equal(far(), deeper); assert.equal(again(), deeper, 'as after posing again'); d.undo(); assert.equal(far(), before, 'and back'); }
    const g = d.body.mesh.geometry, want = hit(d), loose = g.toNonIndexed(); loose.boundingSphere = g.boundingSphere; if (!gpu) { d.body.mesh.geometry = loose; assert.ok(want.length); assert.deepEqual(hit(d), want); d.body.mesh.geometry = g; }
    d.dispose();
  }
});

test('a ray finds a limb that has swung out of the box it has at rest, bent either way', () => {
  for (const d of [cpuDrawn, gpuDrawn]) {
    d.pose({ sway: 1 }); d.group.updateMatrixWorld(true); d.bake();
    const arm = d.pieces.find((p) => p.attach && !p.leg && p.mesh.geometry.boundingBox), m = arm.mesh, box = m.geometry.boundingBox, a = m.geometry.attributes, at = new THREE.Vector3(), n = new THREE.Vector3(), ray = new THREE.Raycaster();
    let found = false;
    for (let i = 0; i < a.position.count && !found; i += 7) {
      at.fromBufferAttribute(a.position, i); n.fromBufferAttribute(a.normal, i);
      if (box.containsPoint(at)) continue;
      ray.ray.set(at.clone().addScaledVector(n, 0.05), n.clone().negate());
      if (ray.ray.intersectsBox(box)) continue;                // a ray that misses the box at rest by a long way
      ray.ray.applyMatrix4(m.matrixWorld); found = true;
      assert.ok(ray.intersectObject(m)[0]?.object === m, `${d.gpu ? 'shader' : 'processor'}: the arm is found`);
    }
    assert.ok(found, 'a point out of the box at rest');
  }
});

test('a model export holds the bent shape as the shader draws it, and none of what the shader reads', async () => {
  const scene = (d) => { const s = new THREE.Scene(); s.add(d.group); return s; }, vs = (t) => t.match(/^v .+$/gm).map((l) => l.split(' ').slice(1, 4).map(Number));
  for (const pose of [{ squash: 0.8, bend: 0.3, twist: 0.2, sway: 0.7 }, { step: 1, lift: 1, ripple: 0.05 }]) for (const [cpu, gpu] of [[cpuDrawn, gpuDrawn], [cpuPulled, gpuPulled]]) {
    cpu.pose(pose); gpu.pose(pose);
    const a = vs(kit.toOBJ(scene(cpu)).obj), b = vs(kit.toOBJ(scene(gpu)).obj); let most = 0;
    assert.equal(b.length, a.length); a.forEach((p, i) => p.forEach((x, k) => { most = Math.max(most, Math.abs(x - b[i][k])); }));
    assert.ok(most < 0.06, `${JSON.stringify(pose)}: ${most.toFixed(4)} from the processor's`);
    meshes(gpu).forEach((m, i) => { if (m.visible) assert.ok(against(m, meshes(cpu)[i]).same); });
  }
  const glb = async (d) => { const b = Buffer.from(await kit.toGLB(scene(d))); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); };
  const names = (j) => j.meshes.flatMap((m) => m.primitives.flatMap((p) => Object.keys(p.attributes))).sort().join();
  const [c, g] = [await glb(cpuPulled), await glb(gpuPulled)];
  assert.equal(names(g), names(c)); assert.ok(Object.keys(gpuPulled.body.mesh.geometry.attributes).includes('clayRest'), 'put back after');
  const boxes = (j) => j.meshes.map((m) => j.accessors[m.primitives[0].attributes.POSITION]).flatMap((x) => [...x.min, ...x.max]), [p, q] = [boxes(c), boxes(g)];
  assert.ok(p.every((x, i) => Math.abs(x - q[i]) < 0.01), 'the same bent bounds in the file');
});

test('an export that fails part way leaves what the shader reads where it was', async () => {
  const s = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.userData.self = camera;   // camera.clone() cannot copy that
  s.add(gpuPulled.group); gpuPulled.pose({ sway: 0.4 });
  await assert.rejects(kit.toGLB(s, { camera }));
  s.remove(gpuPulled.group);
  assert.ok(gpuPulled.body.mesh.geometry.attributes.clayRest && gpuPulled.body.mesh.geometry.attributes.clayPull, 'still there');
  assert.ok(gpuPulled.body.mesh.userData.bend, 'and its userData'); gpuPulled.pose({ sway: 0.5 });
});

test('bake() gives the shape the shader draws, in a strong pose too', () => {
  for (const d of [gpuPulled, gpuDrawn]) {
    const shown = draw(d, STRONG); d.bake();
    for (const m of meshes(d)) { const { u } = m.userData.bend; if (u.uBendM.value.y) { u.uBendM.value.y = 0; m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; } }
    const baked = draw(d); d.pose(); const { mean, off } = compare(shown, baked);
    assert.ok(mean < 0.3 && off < 0.0025, `mean ${mean.toFixed(3)}, ${(off * 100).toFixed(2)}% of pixels off`);
  }
});

test('the processor stays within a few hundredths of the shader in a strong pose, and exactly on the points it bends itself', () => {
  for (const [cpu, gpu] of [[cpuPulled, gpuPulled], [cpuDrawn, gpuDrawn]]) {
    cpu.pose(STRONG); gpu.pose(STRONG); gpu.bake();
    meshes(gpu).forEach((m, i) => { if (!m.visible) return; const { same, most } = against(m, meshes(cpu)[i]); assert.ok(same && most < 0.06, `${most.toFixed(4)} apart`); });
  }
});

test('a program that bends reads no more than the eight attributes every WebGL1 device has, however many limbs', () => {
  draw(gpuPulled, { sway: 0.3 }); draw(gpuDrawn, { sway: 0.3 });
  const bends = renderer.info.programs.filter((p) => p.cacheKey.includes(':bend'));
  assert.ok(bends.length >= 3);
  for (const p of bends) assert.ok(gl.getProgramParameter(p.program, gl.ACTIVE_ATTRIBUTES) <= 8, p.name);
});

test('a sticker still landing grows on the processor, and goes back to the shader once it has', () => {
  const [cs, gs] = [cpuPulled, gpuPulled].map((d) => d.stuck[0]), lump = gs.lumps[0], on = () => lump.mesh.userData.bend.u.uBendM.value.y;
  cs.pop = gs.pop = 1.3; cpuPulled.pose({ sway: 0.2 }); gpuPulled.pose({ sway: 0.2 });
  assert.equal(on(), 0); assert.deepEqual(lump.mesh.geometry.attributes.position.array, cs.lumps[0].mesh.geometry.attributes.position.array);
  cs.pop = gs.pop = 1; cpuPulled.pose({ sway: 0.2 }); gpuPulled.pose({ sway: 0.2 });
  assert.equal(on(), 1); assert.equal(lump.mesh.geometry.attributes.clayRest.array, lump.shape, 'the shader bends from the shape at rest');
});

test('a finger mark gives the limbs new weights in the buffers they had, so none are left behind on the graphics card', () => {
  let live = 0; const { createBuffer, deleteBuffer } = gl;
  gl.createBuffer = function () { live++; return createBuffer.call(this); }; gl.deleteBuffer = function (b) { live--; return deleteBuffer.call(this, b); };
  try {
    const d = pulled(true); draw(d, { sway: 0.3 }); const was = live;
    const rest = d.body.mesh.geometry.attributes.clayRest;
    for (const x of [-0.2, 0, 0.2]) {
      const was = rest.version; d.mark({ r: 0.08, depth: 0.03, path: [{ p: [x, 0.7, +d.top(x, 0.7).toFixed(3)], n: [0, 0, 1] }] }); draw(d, { sway: 0.3 });
      assert.ok(rest.array === d.body.shape && rest.version > was, 'the mark is sent to the shader');
    }
    assert.equal(live, was, 'buffers on the graphics card after three marks');
    d.dispose();
  } finally { gl.createBuffer = createBuffer; gl.deleteBuffer = deleteBuffer; }
});

test('baking bends the mouths that are hidden too, as an animated export shows one later', () => {
  const talk = (gpu) => { const d = pulled(gpu); d.pose({ bend: 1, mouth: 'laugh' }); d.pose({ bend: 1, mouth: 'smile' }); return d; };
  const cpu = talk(false), gpu = talk(true); gpu.bake();
  assert.ok(Object.keys(gpu.mouths).length > 1 && !gpu.mouths.laugh.mesh.visible);
  for (const [name, m] of Object.entries(cpu.mouths)) { const { same, most } = against(gpu.mouths[name].mesh, m.mesh); assert.ok(same && most < 0.02, `the ${name} mouth`); }
  cpu.dispose(); gpu.dispose();
});

test('updating finger marks in place matches a fresh recompute and does not rebuild clayPull', () => {
  let live = 0; const { createBuffer, deleteBuffer } = gl;
  gl.createBuffer = function () { live++; return createBuffer.call(this); }; gl.deleteBuffer = function (b) { live--; return deleteBuffer.call(this, b); };
  try {
    const fresh = (marks) => {
      const d = pulled(true);
      for (const m of marks) d.mark({ ...m, path: m.path.map((q) => ({ p: [...q.p], n: [...q.n] })) });
      return d;
    };
    const d = pulled(true); draw(d, { sway: 0.3 }); const buffersBefore = live;
    const pull = d.body.mesh.geometry.attributes.clayPull, pullBefore = pull.version;
    const rest = d.body.mesh.geometry.attributes.clayRest;
    const m1 = { r: 0.1, depth: 0.032, path: [{ p: [0.18, 0.58, +d.top(0.18, 0.58).toFixed(3)], n: [0, 0, 1] }] };
    const m2 = { r: 0.09, depth: 0.028, path: [{ p: [0.24, 0.62, +d.top(0.24, 0.62).toFixed(3)], n: [0, 0, 1] }] };
    let restVer = rest.version;
    d.mark(m1); draw(d, { sway: 0.3 });
    assert.ok(rest.version > restVer, 'clayRest updates on first mark'); restVer = rest.version;
    m1.depth = 0.05; d.remark(); draw(d, { sway: 0.3 });
    assert.ok(rest.version > restVer, 'clayRest updates when mark deepens'); restVer = rest.version;
    d.mark(m2); draw(d, { sway: 0.3 });
    assert.ok(rest.version > restVer, 'clayRest updates on overlapping mark'); restVer = rest.version;
    assert.equal(pull.version, pullBefore, 'clayPull is not rebuilt or re-uploaded for marks');
    const ref = fresh([m1, m2]);
    let maxPos = 0, maxNrm = 0;
    for (let i = 0; i < d.body.shape.length; i++) {
      maxPos = Math.max(maxPos, Math.abs(d.body.shape[i] - ref.body.shape[i]));
      maxNrm = Math.max(maxNrm, Math.abs(d.body.shapeN[i] - ref.body.shapeN[i]));
    }
    assert.ok(maxPos < 1e-5, `position diff ${maxPos}`);
    assert.ok(maxNrm < 1e-5, `normal diff ${maxNrm}`);
    d.undo(); draw(d, { sway: 0.3 });
    assert.equal(pull.version, pullBefore, 'clayPull stays untouched on undo');
    assert.ok(rest.version > restVer, 'clayRest updates on undo');
    const refAfterUndo = fresh([m1]);
    for (let i = 0; i < d.body.shape.length; i++) {
      assert.ok(Math.abs(d.body.shape[i] - refAfterUndo.body.shape[i]) < 1e-5, `pos after undo at ${i}`);
      assert.ok(Math.abs(d.body.shapeN[i] - refAfterUndo.body.shapeN[i]) < 1e-5, `nrm after undo at ${i}`);
    }
    assert.equal(live, buffersBefore, 'no leaked WebGL buffers');
    ref.dispose(); refAfterUndo.dispose(); d.dispose();
  } finally { gl.createBuffer = createBuffer; gl.deleteBuffer = deleteBuffer; }
});

test('a sticker that is moved, resized or arranged takes its bounds along, and a ray finds it there', () => {
  const ray = new THREE.Raycaster(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const d = kit.doodle([{ points: ring(0.5, 48, 0.75), color: 0xd9472f }], { seed: 5, gpu: true }), s = d.stick({ sticker: 'star', at: [-0.25, 0.6], size: 0.2 });
  const check = (what) => {
    d.group.updateMatrixWorld(true); d.bake();
    for (const { mesh: m } of s.lumps) {
      const { position: a, normal: b } = m.geometry.attributes, ball = m.geometry.boundingSphere; let front = 0, reach = 0; const middle = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) { middle.add(p.fromBufferAttribute(a, i)); if (b.getZ(i) > b.getZ(front)) front = i; } middle.divideScalar(a.count);
      for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); reach = Math.max(reach, p.distanceTo(middle)); assert.ok(ball.distanceToPoint(p) <= 1e-4, `${what}: a point is outside its bounds`); }
      assert.ok(ball.radius < reach * 2, `${what}: bounds of ${ball.radius.toFixed(3)} round a sticker that reaches ${reach.toFixed(3)}`);
      p.fromBufferAttribute(a, front); n.fromBufferAttribute(b, front); ray.ray.set(p.clone().addScaledVector(n, 0.5), n.clone().negate()); ray.ray.applyMatrix4(m.matrixWorld);
      assert.ok(ray.intersectObject(m, false).length, `${what}: a ray finds it`);
    }
  };
  check('where it was put');
  d.restick(s, { at: [0.25, 0.95] }); check('moved');
  d.restick(s, { size: 0.4 }); check('made larger');
  d.arrange([[s, { at: [-0.1, 0.5], size: 0.15 }]]); check('arranged');
  d.mark({ r: 0.1, depth: 0.03, path: [{ p: [-0.1, 0.5, +d.top(-0.1, 0.5).toFixed(3)], n: [0, 0, 1] }] }); check('with a mark on it');
  d.restick(s, { at: [0.2, 0.9] }); check('moved away from the mark');
  d.dispose();
});
