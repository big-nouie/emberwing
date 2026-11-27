// Procedural 3D articulated EW-415 "EmberWing" amphibious water-bomber mesh builder.
// Local axes: +X right wing, +Y up, -Z nose forward.

const mk = () => ({ p: [], n: [], c: [], i: [] });
const fin = (b) => ({ positions: new Float32Array(b.p), normals: new Float32Array(b.n), colors: new Float32Array(b.c), indices: new Uint16Array(b.i) });

function addQuad(b, v0, v1, v2, v3, col, em = 0) {
  const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2];
  const bx = v2[0] - v0[0], by = v2[1] - v0[1], bz = v2[2] - v0[2];
  let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
  nx *= inv; ny *= inv; nz *= inv;
  const base = b.p.length / 3;
  for (const v of [v0, v1, v2, v3]) { b.p.push(v[0], v[1], v[2]); b.n.push(nx, ny, nz); b.c.push(col[0], col[1], col[2], em); }
  b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function addBox(b, cx, cy, cz, sx, sy, sz, col, em = 0) {
  const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5, y0 = cy - sy * 0.5, y1 = cy + sy * 0.5, z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
  addQuad(b, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], col, em);
  addQuad(b, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], col, em);
  addQuad(b, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, em);
  addQuad(b, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], col, em);
  addQuad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, em);
  addQuad(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, em);
}

function addLoft(b, secs, colFn) {
  for (let s = 0; s < secs.length - 1; s += 1) {
    const a = secs[s], c = secs[s + 1], n = a.ring.length;
    for (let i = 0; i < n; i += 1) {
      const ni = (i + 1) % n, col = colFn(s, i, n);
      addQuad(b, [a.ring[i][0], a.ring[i][1], a.z], [a.ring[ni][0], a.ring[ni][1], a.z], [c.ring[ni][0], c.ring[ni][1], c.z], [c.ring[i][0], c.ring[i][1], c.z], col.rgb, col.em ?? 0);
    }
  }
}

const hullRing = (hw, t, ch, k) => [
  [0, t], [hw * 0.72, t - (t - ch) * 0.16], [hw, ch + (t - ch) * 0.35], [hw * 0.94, ch],
  [0, k], [-hw * 0.94, ch], [-hw, ch + (t - ch) * 0.35], [-hw * 0.72, t - (t - ch) * 0.16],
];

const ellipseRing = (cx, cy, rx, ry, n = 10) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [cx + Math.sin(a) * rx, cy + Math.cos(a) * ry];
});

function addWing(b, x0, x1, y0, y1, zl0, zt0, zl1, zt1, th0, th1, topC, botC) {
  const s = x1 >= x0 ? 1 : -1, ti = th0 * 0.5, to = th1 * 0.5;
  const liT = [x0, y0 + ti * 0.55, zl0], miT = [x0, y0 + ti, zl0 + (zt0 - zl0) * 0.34], tr0 = [x0, y0 + ti * 0.1, zt0];
  const liB = [x0, y0 - ti * 0.45, zl0], miB = [x0, y0 - ti * 0.65, zl0 + (zt0 - zl0) * 0.34];
  const loT = [x1, y1 + to * 0.55, zl1], moT = [x1, y1 + to, zl1 + (zt1 - zl1) * 0.34], tr1 = [x1, y1 + to * 0.1, zt1];
  const loB = [x1, y1 - to * 0.45, zl1], moB = [x1, y1 - to * 0.65, zl1 + (zt1 - zl1) * 0.34];
  const q = (a, c, d, e, col) => (s > 0 ? addQuad(b, a, c, d, e, col) : addQuad(b, e, d, c, a, col));
  q(liT, miT, moT, loT, topC); q(miT, tr0, tr1, moT, topC);
  q(loB, moB, miB, liB, botC); q(moB, tr1, tr0, miB, botC);
  q(liB, liT, loT, loB, topC); q(loT, moT, moB, loB, topC); q(moT, tr1, tr1, moB, topC);
}

export function buildAircraftMeshes() {
  const YEL = [0.96, 0.76, 0.10], YDK = [0.80, 0.60, 0.08], RED = [0.86, 0.14, 0.11];
  const HULL = [0.22, 0.25, 0.30], WHT = [0.93, 0.94, 0.96], CHR = [0.13, 0.15, 0.19];
  const CNP = [0.16, 0.34, 0.48], CRM = [0.82, 0.85, 0.90], TIR = [0.09, 0.10, 0.12];
  const body = mk();

  // Boat-hull fuselage (-9.3m nose to +9.9m tail)
  const hullSpec = [
    [-9.3, 0.14, -0.05, -0.20, -0.30], [-8.4, 0.76, 0.46, -0.46, -0.96], [-6.9, 1.22, 0.80, -0.64, -1.32],
    [-5.4, 1.38, 1.62, -0.68, -1.44], [-3.2, 1.44, 1.72, -0.68, -1.48], [0.8, 1.42, 1.70, -0.64, -1.42],
    [1.2, 1.36, 1.66, -0.42, -1.04], [5.4, 0.92, 1.42, 0.10, -0.28], [8.9, 0.42, 1.16, 0.48, 0.25], [9.9, 0.10, 0.96, 0.72, 0.62],
  ];
  addLoft(body, hullSpec.map(([z, ...r]) => ({ z, ring: hullRing(...r) })), (s, i) => {
    if (i === 3 || i === 4) return { rgb: HULL };
    if (i === 2 || i === 5) return { rgb: (s === 0 || s === 8 || (s >= 1 && s <= 6)) ? RED : WHT };
    if (s === 2 && (i <= 1 || i >= 6)) return { rgb: CNP, em: 0.24 };
    if (s === 1 && (i === 0 || i === 7)) return { rgb: CHR };
    return { rgb: (s === 0 || s === 7) ? RED : YEL };
  });
  addBox(body, 1.33, 1.08, -4.65, 0.14, 0.56, 1.55, CNP, 0.22);
  addBox(body, -1.33, 1.08, -4.65, 0.14, 0.56, 1.55, CNP, 0.22);
  addBox(body, 0, 1.92, -1.1, 2.2, 0.56, 4.1, YEL);
  addBox(body, 0, 1.96, -1.1, 0.52, 0.62, 4.25, RED);

  // High cantilever wings, twin nacelles, and stabilizing amphibious pontoons
  for (const s of [-1, 1]) {
    addWing(body, s * 1.1, s * 9.8, 1.88, 2.02, -3.15, 0.95, -2.75, 0.72, 0.68, 0.46, YEL, YDK);
    addWing(body, s * 9.8, s * 10.6, 2.02, 2.04, -2.75, 0.72, -2.70, 0.68, 0.46, 0.43, WHT, WHT);
    addWing(body, s * 10.6, s * 14.1, 2.04, 2.12, -2.70, 0.68, -2.42, 0.42, 0.43, 0.24, RED, RED);
    addBox(body, s * 14.15, 2.48, -1.0, 0.16, 0.85, 2.75, RED);

    const nx = s * 4.55, ny = 1.82;
    const nac = [[-5.35, 0, 0.14, 0.14], [-4.9, 0, 0.54, 0.58], [-4.35, -0.04, 0.68, 0.76], [-2.1, -0.05, 0.72, 0.82], [0.85, 0.02, 0.52, 0.54], [1.95, 0.08, 0.16, 0.16]];
    addLoft(body, nac.map(([z, dy, rx, ry]) => ({ z, ring: ellipseRing(nx, ny + dy, rx, ry) })), (sec, idx) => ({
      rgb: sec === 0 ? CRM : sec === 1 ? (idx >= 3 && idx <= 6 ? CHR : RED) : sec === 4 ? CHR : YEL,
    }));
    addBox(body, nx + s * 0.68, ny + 0.08, -3.55, 0.24, 0.22, 0.55, CHR);

    const px = s * 10.4, py = 0.08;
    const pts = [[-3.4, 0.08, 0.05, -0.05, -0.12], [-2.6, 0.46, 0.34, -0.16, -0.42], [-0.2, 0.48, 0.35, -0.18, -0.44], [1.4, 0.14, 0.20, 0.02, -0.08]];
    addLoft(body, pts.map(([z, hw, t, ch, k]) => ({ z, ring: hullRing(hw, py + t, py + ch, py + k).map(([x, y]) => [px + x, y]) })), (sec, idx) => ({
      rgb: (idx === 3 || idx === 4) ? HULL : sec === 0 ? RED : YEL,
    }));
    addBox(body, px, 1.05, -1.65, 0.14, 1.85, 0.42, CHR);
    addBox(body, px, 1.05, -0.55, 0.14, 1.85, 0.42, CHR);
  }

  // Cruciform T-tail empennage
  addLoft(body, [
    { z: 5.2, ring: [[0.22, 1.28], [0.22, 1.65], [-0.22, 1.65], [-0.22, 1.28]] },
    { z: 7.4, ring: [[0.20, 1.08], [0.16, 4.95], [-0.16, 4.95], [-0.20, 1.08]] },
    { z: 9.4, ring: [[0.14, 0.90], [0.12, 5.20], [-0.12, 5.20], [-0.14, 0.90]] },
  ], (sec) => ({ rgb: sec === 0 ? YEL : RED }));
  addBox(body, 0, 5.18, 8.35, 0.34, 0.45, 2.25, YEL);
  addBox(body, 0, 3.65, 8.20, 0.36, 0.24, 2.35, WHT);
  for (const s of [-1, 1]) {
    addWing(body, s * 0.16, s * 4.85, 3.35, 3.38, 6.85, 8.85, 7.25, 8.65, 0.34, 0.20, YEL, YDK);
    addWing(body, s * 4.85, s * 5.35, 3.38, 3.38, 7.25, 8.65, 7.35, 8.60, 0.20, 0.15, RED, RED);
    addBox(body, s * 5.36, 3.40, 7.96, 0.12, 1.05, 1.55, RED);
  }

  // Propellers & motion-blur disc
  const prop = mk(), propDisc = mk();
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), wx = -sa * 0.14, wy = ca * 0.14;
    addQuad(prop, [ca * 0.22 - wx, sa * 0.22 - wy, -0.02], [ca * 0.22 + wx, sa * 0.22 + wy, 0.02], [ca * 1.68 + wx * 0.85, sa * 1.68 + wy * 0.85, 0.02], [ca * 1.68 - wx * 0.85, sa * 1.68 - wy * 0.85, -0.02], [0.15, 0.16, 0.19]);
    addQuad(prop, [ca * 1.68 - wx * 0.85, sa * 1.68 - wy * 0.85, -0.02], [ca * 1.68 + wx * 0.85, sa * 1.68 + wy * 0.85, 0.02], [ca * 2.02 + wx * 0.6, sa * 2.02 + wy * 0.6, 0.01], [ca * 2.02 - wx * 0.6, sa * 2.02 - wy * 0.6, -0.01], [0.98, 0.84, 0.14], 0.18);
  }
  for (let i = 0; i < 24; i += 1) {
    const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
    addQuad(propDisc, [Math.cos(a0) * 0.38, Math.sin(a0) * 0.38, 0], [Math.cos(a1) * 0.38, Math.sin(a1) * 0.38, 0], [Math.cos(a1) * 2.04, Math.sin(a1) * 2.04, 0], [Math.cos(a0) * 2.04, Math.sin(a0) * 2.04, 0], [0.86, 0.88, 0.92], 0.16);
  }

  // Retractable landing gear & Fowler flaps
  const gear = mk(), flaps = mk();
  addBox(gear, 0, -1.78, -6.15, 0.22, 1.35, 0.22, CRM);
  addBox(gear, 0, -2.42, -6.15, 0.44, 0.72, 0.72, TIR);
  for (const s of [-1, 1]) {
    addBox(gear, s * 1.88, -1.52, -0.45, 0.26, 1.55, 0.26, CRM);
    addBox(gear, s * 1.48, -1.25, -0.45, 0.72, 0.18, 0.18, CHR);
    addBox(gear, s * 2.15, -2.32, -0.45, 0.56, 1.06, 1.06, TIR);
    addBox(gear, s * 2.15, -2.32, -0.45, 0.60, 0.44, 0.44, CRM);
    addBox(flaps, s * 5.6, 1.72, 1.08, 7.2, 0.14, 0.92, RED);
  }

  return {
    body: fin(body), prop: fin(prop), propDisc: fin(propDisc), gear: fin(gear), flaps: fin(flaps),
    propMounts: [[-4.55, 1.82, -5.36], [4.55, 1.82, -5.36]],
    navLights: [
      { pos: [-14.22, 2.38, -1.80], color: [1.0, 0.16, 0.12], size: 1.7, strobe: false },
      { pos: [ 14.22, 2.38, -1.80], color: [0.16, 1.0, 0.36], size: 1.7, strobe: false },
      { pos: [  0.00, 5.45,  8.55], color: [1.0, 0.22, 0.10], size: 1.6, strobe: true },
      { pos: [  0.00, 1.05, 10.05], color: [0.96, 0.98, 1.0], size: 1.05, strobe: true },
    ],
    landingLights: [
      { pos: [-2.6, 1.52, -3.22], color: [1.0, 0.94, 0.74], size: 1.75 },
      { pos: [ 2.6, 1.52, -3.22], color: [1.0, 0.94, 0.74], size: 1.75 },
    ],
  };
}
