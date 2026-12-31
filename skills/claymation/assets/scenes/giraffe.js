// "A baby giraffe looks out over the bushes, with a small blue bird on its head. A tall 9:16 loop for a phone."
// The long neck fills the tall frame and sways, the head follows a little later, an ear flicks and the bird hops.
export const meta = {
  size: [1080, 1920], seconds: 4, loop: true, light: 'morning',
  set: { backdrop: 0xc4e6ea, size: 8, back: 4 },
  lens: { focus: 0.68, band: 0.24, blur: 2.4 },     // sharp on the face, soft on the bushes in front
};

export function build({ THREE, kit, scene, camera, aspect }) {
  const { sd, op, piece, eye } = kit;
  const yellow = 0xf2bf5e, brown = 0xa8643a, cream = 0xf8e6c4, pink = 0xee9a86, dark = 0x4a2c22, blue = 0x5b93c9;
  const fit = (a) => kit.frame(camera, a, { target: [0, 2.12, 0], dir: [0, 0.16, 1], width: 2.6, height: 4.6, tallFov: 30 });
  fit(aspect);

  // Chest and neck are one lump of clay that turns at the shoulders. Its spots are flat bits pressed on.
  const neck = new THREE.Group(); neck.position.set(-0.06, 0.6, 0); scene.add(neck);
  const long = op.blend(0.3, sd.ellipsoid(0, -0.2, -0.08, 0.78, 0.7, 0.55), sd.capsule([0, 0.2, 0], [0, 2.3, 0], 0.36, 0.24)), box = [-0.95, -1, -0.8, 0.95, 2.65, 0.65];
  const spots = op.union(...[[-0.42, 0.22, 0.17], [0.05, 0.14, 0.19], [0.47, 0.32, 0.15], [-0.22, 0.6, 0.15], [0.21, 0.68, 0.14], [0, 1.02, 0.14], [-0.27, 1.22, 0.11], [0.25, 1.3, 0.13],
    [-0.04, 1.52, 0.12], [-0.24, 1.78, 0.09], [0.2, 1.82, 0.1]].map(([x, y, r], i) => op.move(op.rotateZ(sd.box(0, 0, 0, r, r * 0.82, 0.9, r * 0.6), 0.5 * Math.sin(i * 2.4)), x, y, 0)));
  neck.add(piece(long, box, yellow, { seed: 2, dents: 5, floor: null }), piece(op.skin(long, spots, 0.025, 0.02), box, brown, { seed: 3, lumps: 0.5, dents: 0, detail: 60, floor: null }));

  // The head: a round skull, a big soft muzzle, two little horns and ears that turn on their own.
  const head = new THREE.Group(); head.position.set(0, 2.45, 0.08); neck.add(head);
  const add = (shape, bounds, color, opts) => { const m = piece(shape, bounds, color, { floor: null, dents: 0, lumps: 0.6, detail: 80, ...opts }); head.add(m); return m; };
  const both = (f) => op.union(f(-1), f(1));
  add(op.blend(0.12, sd.ellipsoid(0, 0, 0, 0.42, 0.4, 0.38), both((s) => sd.capsule([s * 0.17, 0.25, -0.02], [s * 0.21, 0.6, -0.04], 0.075, 0.06))), [-0.6, -0.55, -0.55, 0.6, 0.8, 0.55], yellow, { seed: 5, dents: 2 });
  add(both((s) => sd.sphere(s * 0.215, 0.64, -0.04, 0.1)), [-0.4, 0.48, -0.2, 0.4, 0.8, 0.12], brown, { seed: 6 });
  add(sd.ellipsoid(0, -0.2, 0.27, 0.33, 0.23, 0.25), [-0.42, -0.5, -0.05, 0.42, 0.1, 0.6], cream, { seed: 7, dents: 1 });
  add(both((s) => sd.sphere(s * 0.11, -0.1, 0.49, 0.03)), [-0.2, -0.18, 0.4, 0.2, -0.02, 0.56], dark, { seed: 8, lumps: 0.1, detail: 150 });
  add(sd.coil([-1, -0.5, 0, 0.5, 1].map((u) => [u * 0.13, -0.27 + 0.045 * u * u, 0.51 - 0.03 * u * u]), 0.016), [-0.2, -0.32, 0.42, 0.2, -0.18, 0.56], dark, { seed: 9, lumps: 0.1, detail: 150 });
  add(both((s) => sd.ellipsoid(s * 0.315, -0.045, 0.235, 0.07, 0.055, 0.05)), [-0.44, -0.14, 0.14, 0.44, 0.04, 0.34], pink, { seed: 10, lumps: 0.3, detail: 110 });
  const eyes = [-1, 1].map((s) => { const e = eye(0.105, { pupilSize: 0.68 }); e.position.set(s * 0.2, 0.09, 0.33); e.rotation.y = s * 0.2; head.add(e); return e; });
  // Eyes that are shut: two rolled lines that take the place of the eyes for two pictures.
  const lids = add(both((s) => sd.coil([-1, -0.5, 0, 0.5, 1].map((u) => [s * 0.21 + u * 0.09, 0.05 + 0.05 * u * u, 0.375 - 0.025 * u * u - 0.02 * u * s]), 0.017)), [-0.36, -0.02, 0.26, 0.36, 0.16, 0.44], dark, { seed: 11, lumps: 0.1, detail: 150 });
  const ears = [-1, 1].map((s) => {
    const ear = new THREE.Group(), leaf = sd.ellipsoid(s * 0.24, 0, 0, 0.25, 0.12, 0.07), around = [s < 0 ? -0.6 : -0.1, -0.2, -0.16, s < 0 ? 0.1 : 0.6, 0.2, 0.16];
    ear.position.set(s * 0.36, 0.17, -0.06); head.add(ear);
    ear.add(piece(leaf, around, yellow, { seed: 12 + s, dents: 0, detail: 80, floor: null }), piece(op.skin(leaf, sd.ellipsoid(s * 0.25, 0, 0.08, 0.17, 0.065, 0.08), 0.015, 0.02), around, pink, { seed: 15, dents: 0, lumps: 0.3, detail: 100, floor: null }));
    return ear;
  });

  // The bird sits between the horns.
  const bird = new THREE.Group(); bird.position.set(0, 0.36, 0.02); bird.rotation.y = 0.45; head.add(bird);
  const soft = { floor: null, dents: 0, lumps: 0.5, detail: 100 }, round = op.blend(0.05, sd.ellipsoid(0, 0.15, 0, 0.15, 0.15, 0.17), sd.capsule([0, 0.16, -0.1], [0, 0.24, -0.27], 0.06, 0.04)), nest = [-0.24, -0.05, -0.36, 0.24, 0.36, 0.24];
  bird.add(piece(round, nest, blue, { ...soft, seed: 20 }), piece(op.skin(round, sd.sphere(0, 0.07, 0.17, 0.12), 0.012, 0.02), nest, cream, { ...soft, seed: 21 }));
  bird.add(piece(sd.capsule([0, 0.18, 0.15], [0, 0.17, 0.24], 0.035, 0.012), [-0.08, 0.1, 0.08, 0.08, 0.26, 0.3], 0xf08a3c, { ...soft, seed: 22, detail: 160 }));
  for (const s of [-1, 1]) { const e = eye(0.028, { white: 0x15110e }); e.position.set(s * 0.075, 0.215, 0.12); bird.add(e); }

  // Bushes hide the legs and the floor, and two clouds fill the sky. Each one is a few balls of clay pressed together.
  const puff = (color, r, x, y, z, seed) => {
    const balls = [[0, 0.5, 0, 0.72], [-0.62, 0.3, 0.1, 0.5], [0.62, 0.32, 0.05, 0.52], [-0.25, 0.85, 0, 0.42], [0.35, 0.8, 0.05, 0.4]].map(([a, b, c, q]) => sd.sphere(a * r, b * r, c * r, q * r));
    const m = piece(op.noise(op.blend(0.05, ...balls), 9, 0.02, seed), [-1.25 * r, -0.35 * r, -0.85 * r, 1.25 * r, 1.4 * r, 0.9 * r], color, { seed: 30 + seed, dents: 6, detail: 44, floor: y ? null : 0 });
    m.position.set(x, y, z); scene.add(m); return m;
  };
  puff(0x7fae6a, 0.74, -0.8, 0, 0.8, 1); puff(0x8dba74, 0.66, 0.86, 0, 0.85, 2); puff(0xa3c97f, 0.64, 0.1, 0, 1.05, 3);
  puff(0xa9d1a8, 0.95, -1.25, 0, -0.9, 4); puff(0xb8dab4, 1.1, 1.3, 0, -1, 5);
  const clouds = [puff(0xfdf6ea, 0.42, -1.15, 3.55, -1.6, 6), puff(0xfdf6ea, 0.34, 1.2, 2.65, -1.7, 7)];

  // Called twelve times a second. Everything repeats a whole number of times in the loop, so it closes.
  const flick = (t, at) => (t >= at && t < at + 0.5 ? Math.sin(((t - at) / 0.25) * Math.PI * 2) * 0.35 : 0);
  return {
    update(time) {
      const t = ((time % 4) + 4) % 4, a = (t / 4) * Math.PI * 2, shut = [0.75, 2.75].some((b) => t >= b && t < b + 0.16);
      neck.rotation.z = 0.075 * Math.sin(a); neck.scale.y = 1 + 0.012 * Math.sin(a * 2);
      head.rotation.set(0.04 * Math.sin(a * 2 - 0.5), 0.28 * Math.sin(a - 0.6), -0.13 * Math.sin(a - 0.6));
      ears[0].rotation.z = 0.25 - flick(t, 1.25); ears[1].rotation.z = -0.25 + flick(t, 3.25);
      for (const e of eyes) e.visible = !shut;
      lids.visible = shut;
      const h = t >= 1.75 && t < 2.5 ? kit.hop(t - 1.75, 0.75, 0.16) : { y: 0, s: 1 };
      clouds.forEach((c, i) => { c.position.x = (i ? 1.2 : -1.15) + 0.05 * Math.sin(a + i * 2); });
      bird.position.y = 0.36 + h.y; kit.squash(bird, h.s);
    },
    resize: fit,
  };
}
