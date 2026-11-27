// Iconic alpine canyon landmarks: Pinehaven Lakeside Timber Village & Pier,
// Emerald Gorge Red Steel Suspension Bridge, and Eagle Bluff Hilltop Fire Lookout Tower.

import { WORLD } from '../missions/campaign-6-sorties.js';
import { getTerrainHeight, lakeCenterX, lakeHalfWidth } from './alpine-terrain.js';

export const LANDMARKS = { village: { x: -242, z: -245 }, bridgeZ: -520, bridgeDeckY: 36, lookout: { x: 128, z: -295 } };

function face(o, vs, col, em = 0) {
  const [v0, v1, v2] = vs, ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2], bx = v2[0] - v0[0], by = v2[1] - v0[1], bz = v2[2] - v0[2];
  let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  const inv = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= inv; ny *= inv; nz *= inv;
  const b = o.p.length / 3;
  for (const v of vs) { o.p.push(v[0], v[1], v[2]); o.n.push(nx, ny, nz); o.c.push(col[0], col[1], col[2], em); }
  if (vs.length === 4) o.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else o.i.push(b, b + 1, b + 2);
}

function box(o, cx, cy, cz, sx, sy, sz, col, em = 0, yaw = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5, c = Math.cos(yaw), s = Math.sin(yaw);
  const r = (x, y, z) => [cx + x * c - z * s, cy + y, cz + x * s + z * c];
  const [a, b, cc, d, e, f, g, h] = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]].map((v) => r(...v));
  for (const q of [[d, h, g, cc], [e, a, b, f], [b, cc, g, f], [e, h, d, a], [e, f, g, h], [b, a, d, cc]]) face(o, q, col, em);
}

function beam(o, a, b, th, col, em = 0) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
  if (len < 0.01) return;
  const ux = dx / len, uy = dy / len, uz = dz / len, rf = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let rx = uy * rf[2] - uz * rf[1], ry = uz * rf[0] - ux * rf[2], rz = ux * rf[1] - uy * rf[0];
  const rl = (Math.hypot(rx, ry, rz) || 1) / th; rx /= rl; ry /= rl; rz /= rl;
  const sx = uy * rz - uz * ry, sy = uz * rx - ux * rz, sz = ux * ry - uy * rx;
  const rg = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => [p[0] + m * rx + n * sx, p[1] + m * ry + n * sy, p[2] + m * rz + n * sz]);
  const rA = rg(a), rB = rg(b);
  for (let i = 0; i < 4; i += 1) face(o, [rA[i], rA[(i + 1) % 4], rB[(i + 1) % 4], rB[i]], col, em);
}

function addCabin(o, bc, x, z, w, h, d, yaw, roof) {
  const gy = Math.max(1.8, getTerrainHeight(x, z)), c = Math.cos(yaw), s = Math.sin(yaw);
  const tw = (lx, ly, lz) => [x + lx * c - lz * s, gy + ly, z + lx * s + lz * c];
  box(o, x, gy - 2.6, z, w + 1.2, 6.4, d + 1.2, [0.36, 0.35, 0.34], 0, yaw);
  box(o, x, gy + h * 0.5 + 0.4, z, w, h, d, [0.56, 0.36, 0.21], 0, yaw);
  const ey = h + 0.35, ry = h + w * 0.44 + 0.6, hw = w * 0.5 + 1.1, hd = d * 0.5 + 1.1;
  face(o, [tw(-hw, ey, -hd), tw(-hw, ey, hd), tw(0, ry, hd), tw(0, ry, -hd)], roof, 0.05);
  face(o, [tw(0, ry, -hd), tw(0, ry, hd), tw(hw, ey, hd), tw(hw, ey, -hd)], roof, 0.05);
  face(o, [tw(-w * 0.5, ey, hd - 1.1), tw(w * 0.5, ey, hd - 1.1), tw(0, ry - 0.1, hd - 1.1)], [0.92, 0.88, 0.8]);
  face(o, [tw(w * 0.5, ey, -hd + 1.1), tw(-w * 0.5, ey, -hd + 1.1), tw(0, ry - 0.1, -hd + 1.1)], [0.92, 0.88, 0.8]);
  const ch = tw(w * 0.24, ry + 0.6, -d * 0.18), wy = h * 0.56 + 0.4, win = [1, 0.8, 0.34];
  box(o, ch[0], ch[1], ch[2], 1.6, 3.8, 1.6, [0.36, 0.35, 0.34], 0, yaw);
  for (const sd of [-1, 1]) { const wp = tw(sd * (w * 0.5 + 0.12), wy, 0); box(o, wp[0], wp[1], wp[2], 0.3, h * 0.34, d * 0.54, win, 1, yaw); }
  const fw = tw(0, wy, d * 0.5 + 0.12); box(o, fw[0], fw[1], fw[2], w * 0.48, h * 0.34, 0.3, win, 1, yaw);
  bc.push({ pos: [x, gy + h * 0.72, z], color: [1, 0.76, 0.34], size: 5.2, alpha: 0.6 });
}

export function buildLandmarksMesh() {
  const o = { p: [], n: [], c: [], i: [] }, bc = [];
  const RED = [0.8, 0.19, 0.13], RUST = [0.68, 0.26, 0.14], SLATE = [0.24, 0.3, 0.38];
  const WOOD = [0.52, 0.36, 0.22], DARK = [0.26, 0.27, 0.3], CABLE = [0.74, 0.76, 0.78], GLOW = [1, 0.84, 0.44];

  for (const args of [
    [-292, -242, 18, 9.5, 28, 0.12, RED], [-304, -206, 13, 7.4, 18, 0.2, RUST], [-316, -278, 14, 7.8, 20, -0.1, RED], [-332, -228, 13, 7.2, 17, 0.08, SLATE],
    [-308, -316, 14, 7.6, 19, -0.18, RED], [-286, -174, 12, 6.8, 16, 0.26, RED], [-346, -268, 13, 7.4, 18, -0.05, RUST], [-324, -192, 12, 7, 16, 0.15, RED],
  ]) addCabin(o, bc, ...args);

  const pz = -242, px0 = -278, px1 = -202, py = 2.3;
  box(o, (px0 + px1) * 0.5, py, pz, px1 - px0, 0.9, 7.6, WOOD);
  box(o, px1 + 2, py, pz, 12, 0.95, 24, WOOD);
  for (let x = px0 + 4; x <= px1 + 4; x += 12) for (const dz of [-3.3, 3.3]) box(o, x, py - 3.6, pz + dz, 1.1, 8.6, 1.1, [0.28, 0.2, 0.14]);
  box(o, px1 + 2, 1.1, pz + 17, 13, 2, 4.8, [0.95, 0.94, 0.92]); box(o, px1 + 2, 2.2, pz + 17, 6.2, 1.8, 3.6, RED);
  bc.push({ pos: [px1 + 6, py + 3.2, pz - 10], color: GLOW, size: 5.5, alpha: 0.95 }, { pos: [px1 + 6, py + 3.2, pz + 10], color: GLOW, size: 5.5, alpha: 0.95 });

  // Emerald Gorge Red Steel Suspension Bridge
  const bz = LANDMARKS.bridgeZ, dy = LANDMARKS.bridgeDeckY, cx = lakeCenterX(bz), hw = lakeHalfWidth(bz);
  const xW = cx - hw - 125, xE = cx + hw + 125, span = xE - xW, tXs = [cx - hw * 0.62, cx + hw * 0.62], topY = dy + 62;
  box(o, cx, dy, bz, span, 3.6, 13.5, [0.16, 0.17, 0.2]); box(o, cx, dy - 2.6, bz, span, 2.4, 14.2, RED);
  box(o, cx, dy + 2.6, bz - 6.6, span, 1.4, 0.8, RED); box(o, cx, dy + 2.6, bz + 6.6, span, 1.4, 0.8, RED);
  for (let x = xW + 20; x <= xE - 20; x += 28) box(o, x, dy + 1.9, bz, 12, 0.14, 0.65, [0.98, 0.82, 0.18], 0.18);
  for (const tx of tXs) {
    box(o, tx, 1.5, bz, 14, 18, 22, [0.52, 0.51, 0.49]);
    for (const dz of [-8.4, 8.4]) {
      box(o, tx, (topY - 14) * 0.5, bz + dz, 4.4, topY + 14, 4.4, RED);
      bc.push({ pos: [tx, topY + 2.5, bz + dz], color: [1, 0.16, 0.12], size: 5.8, alpha: 0.95 });
    }
    for (const cy of [dy - 12, dy + 22, dy + 42, topY - 3]) box(o, tx, cy, bz, 3.6, 3.4, 17.5, RED);
    for (const [y0, y1] of [[dy + 22, dy + 42], [dy + 42, topY - 3]]) {
      beam(o, [tx, y0, bz - 8], [tx, y1, bz + 8], 0.85, RED); beam(o, [tx, y0, bz + 8], [tx, y1, bz - 8], 0.85, RED);
    }
  }
  const cY = (x) => {
    if (x >= tXs[0] && x <= tXs[1]) { const u = ((x - tXs[0]) / (tXs[1] - tXs[0])) * 2 - 1; return dy + 9 + (topY - dy - 9) * u * u; }
    const u = x < tXs[0] ? (x - xW) / (tXs[0] - xW) : (xE - x) / (xE - tXs[1]);
    return dy + 2 + (topY - dy - 2) * u * u;
  };
  for (const sd of [-8.2, 8.2]) for (let i = 0; i < 28; i += 1) {
    const x0 = xW + (i / 28) * span, x1 = xW + ((i + 1) / 28) * span, y0 = cY(x0);
    beam(o, [x0, y0, bz + sd], [x1, cY(x1), bz + sd], 0.72, CABLE);
    if (i > 0 && i % 2 === 0 && Math.abs(x0 - tXs[0]) > 10 && Math.abs(x0 - tXs[1]) > 10) beam(o, [x0, y0, bz + sd], [x0, dy + 1.5, bz + sd * 0.85], 0.34, DARK);
  }
  for (let x = xW + 36; x <= xE - 36; x += 48) bc.push({ pos: [x, dy + 4.4, bz], color: GLOW, size: 4.4, alpha: 0.85 });

  // Eagle Bluff Hilltop Fire Lookout Tower
  const { x: lx, z: lz } = LANDMARKS.lookout, ly = getTerrainHeight(lx, lz), cabY = ly + 24, cr = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [cx2, cz2] of cr) beam(o, [lx + cx2 * 5.4, ly - 3, lz + cz2 * 5.4], [lx + cx2 * 3.2, cabY, lz + cz2 * 3.2], 0.58, [0.28, 0.2, 0.14]);
  for (let i = 0; i < 4; i += 1) {
    const [ax, az] = cr[i], [bx, bz2] = cr[(i + 1) % 4], my = ly + 12;
    for (const [y0, r0, y1, r1] of [[ly + 1, 5.4, my, 4.3], [my, 4.3, cabY, 3.2]]) {
      beam(o, [lx + ax * r0, y0, lz + az * r0], [lx + bx * r1, y1, lz + bz2 * r1], 0.34, DARK);
      beam(o, [lx + bx * r0, y0, lz + bz2 * r0], [lx + ax * r1, y1, lz + az * r1], 0.34, DARK);
    }
  }
  box(o, lx, cabY, lz, 13.5, 1.2, 13.5, WOOD); box(o, lx, cabY + 3.6, lz, 9.2, 5.8, 9.2, GLOW, 0.85);
  box(o, lx, cabY + 1.4, lz, 9.6, 2, 9.6, [0.9, 0.88, 0.82]);
  const ap = [lx, cabY + 10.6, lz], rb = cabY + 6.5, rc = cr.map(([u, v]) => [lx + u * 6.6, rb, lz + v * 6.6]);
  for (let i = 0; i < 4; i += 1) face(o, [rc[i], rc[(i + 1) % 4], ap], RED, 0.08);
  box(o, lx, cabY + 15.1, lz, 0.4, 9.5, 0.4, CABLE);
  bc.push({ pos: [lx, cabY + 20.2, lz], color: [1, 0.42, 0.14], size: 5.8, alpha: 0.95 });

  return { mesh: { positions: new Float32Array(o.p), normals: new Float32Array(o.n), colors: new Float32Array(o.c), indices: new Uint32Array(o.i) }, beacons: bc };
}
