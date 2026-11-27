// Procedural Alpine Canyon heightfield, Emerald Lake basin, Pinehaven cove bench,
// terrain/water mesh builders, and 2,150-tree organically clustered instanced pine forest.

import { clamp, createRng, smoothstep } from '../math3d.js';
import { RUNWAY, WORLD } from '../missions/campaign-6-sorties.js';

function hash2(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = Math.imul((n ^ (n >>> 13)) >>> 0, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, oct = 4, ridged = false) {
  let sum = 0, amp = ridged ? 0.55 : 0.52, freq = 1, norm = 0;
  for (let i = 0; i < oct; i += 1) {
    const n = noise2(x * freq, z * freq);
    sum += amp * (ridged ? (1 - Math.abs(n * 2 - 1)) ** 2 : n);
    norm += amp; freq *= ridged ? 2.08 : 2.04; amp *= 0.48;
  }
  return sum / norm;
}

export const lakeCenterX = (z) => Math.sin(z * 0.00175) * 145 - Math.cos(z * 0.00095) * 55;
export const lakeHalfWidth = (z) => (185 + Math.sin(z * 0.0024 + 0.6) * 42) * smoothstep(-1550, -950, z) * smoothstep(1450, 900, z);

export function getTerrainHeight(x, z) {
  const bankRatio = Math.abs(x - lakeCenterX(z)) / Math.max(12, lakeHalfWidth(z));
  const ridge = fbm(x * 0.00085 + 3.1, z * 0.00085 - 1.7, 4, true);
  const hills = fbm(x * 0.0017 - 4.2, z * 0.0017 + 2.5, 4);
  const detail = fbm(x * 0.0062 + 8, z * 0.0062 - 6, 3);
  const sm = smoothstep(0.72, 1.18, bankRatio);
  let h = -18 * (1 - sm) + smoothstep(0.88, 3.6, bankRatio) * 270 * (0.52 + 0.72 * ridge)
        + smoothstep(2.4, 7.2, bankRatio) * 340 * (0.45 + 0.85 * ridge) + hills * 78 * sm + (detail - 0.5) * 24 * sm;

  h -= (1 - smoothstep(220, 720, Math.abs((x + 220) * 0.75 - (z + 1150) * 0.35))) * smoothstep(-400, -1400, z) * 95;

  const rx = x - RUNWAY.centerX, rz = z - RUNWAY.centerZ;
  const padD = Math.hypot(Math.max(0, Math.abs(rx) - (RUNWAY.width * 0.5 + 46)), Math.max(0, Math.abs(rz) - (RUNWAY.length * 0.5 + 70)));
  const padB = 1 - smoothstep(0, 155, padD);
  h = h * (1 - padB) + RUNWAY.elevation * padB;

  if (rz > RUNWAY.length * 0.5) {
    const side = Math.abs(rx), along = rz - RUNWAY.length * 0.5;
    if (along < 950 && side < 240) {
      const m = (1 - smoothstep(70, 240, side)) * (1 - smoothstep(100, 950, along));
      const maxH = RUNWAY.elevation - 6 + along * 0.02;
      if (h > maxH) h = h * (1 - m) + maxH * m;
    }
  }

  const vd = Math.hypot((x + 314) / 62, (z + 245) / 92);
  if (vd < 1.8 && h > 1) {
    const vb = (1 - smoothstep(0.65, 1.8, vd)) * 0.65;
    h = h * (1 - vb) + clamp(4.5 + Math.max(0, -278 - x) * 0.28, 3, 26) * vb;
  }
  return h;
}

export function getTerrainNormal(x, z) {
  const e = 4, nx = getTerrainHeight(x - e, z) - getTerrainHeight(x + e, z), nz = getTerrainHeight(x, z - e) - getTerrainHeight(x, z + e);
  const inv = 1 / Math.hypot(nx, 2 * e, nz);
  return [nx * inv, 2 * e * inv, nz * inv];
}

export const isOnRunway = (x, z) => Math.abs(x - RUNWAY.centerX) <= RUNWAY.width * 0.5 + 3 && Math.abs(z - RUNWAY.centerZ) <= RUNWAY.length * 0.5 + 6;
export const isOverWater = (x, z) => getTerrainHeight(x, z) < WORLD.waterLevel - 1.5;

function gridIndices(res, Ctor) {
  const idx = new Ctor(res * res * 6);
  for (let iz = 0, k = 0; iz < res; iz += 1) for (let ix = 0; ix < res; ix += 1) {
    const a = iz * (res + 1) + ix, c = a + res + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = c; idx[k++] = c + 1;
  }
  return idx;
}

export function buildTerrainMesh() {
  const res = WORLD.gridRes, cnt = (res + 1) ** 2, step = WORLD.size / res;
  const positions = new Float32Array(cnt * 3), normals = new Float32Array(cnt * 3), meta = new Float32Array(cnt * 2);
  for (let iz = 0, p = 0, m = 0; iz <= res; iz += 1) {
    const z = -WORLD.halfSize + iz * step;
    for (let ix = 0; ix <= res; ix += 1) {
      const x = -WORLD.halfSize + ix * step, y = getTerrainHeight(x, z), n = getTerrainNormal(x, z);
      positions[p] = x; positions[p + 1] = y; positions[p + 2] = z;
      normals[p] = n[0]; normals[p + 1] = n[1]; normals[p + 2] = n[2]; p += 3;
      const rx = Math.abs(x - RUNWAY.centerX), rz = Math.abs(z - RUNWAY.centerZ);
      meta[m++] = y;
      meta[m++] = (1 - smoothstep(RUNWAY.width * 0.5 + 6, RUNWAY.width * 0.5 + 42, rx)) * (1 - smoothstep(RUNWAY.length * 0.5 + 12, RUNWAY.length * 0.5 + 62, rz));
    }
  }
  return { positions, normals, meta, indices: gridIndices(res, Uint32Array) };
}

export function buildWaterMesh() {
  const res = 72, half = WORLD.halfSize, step = (half * 2) / res, positions = new Float32Array((res + 1) ** 2 * 3);
  for (let iz = 0, p = 0; iz <= res; iz += 1) for (let ix = 0; ix <= res; ix += 1) {
    positions[p++] = -half + ix * step; positions[p++] = WORLD.waterLevel; positions[p++] = -half + iz * step;
  }
  return { positions, indices: gridIndices(res, Uint16Array) };
}

export function buildForestData() {
  const rng = createRng(4152026), positions = [], normals = [], colors = [], indices = [];
  const addCone = (y0, y1, r, sides, col) => {
    const st = positions.length / 3, sl = r / Math.max(0.1, y1 - y0);
    positions.push(0, y1, 0); normals.push(0, 1, 0); colors.push(col[0] * 1.12, col[1] * 1.14, col[2] * 1.08);
    for (let i = 0; i <= sides; i += 1) {
      const a = (i / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), inv = 1 / Math.hypot(ca, sl, sa);
      positions.push(ca * r, y0, sa * r); normals.push(ca * inv, sl * inv, sa * inv); colors.push(col[0] * 0.84, col[1] * 0.86, col[2] * 0.82);
    }
    for (let i = 0; i < sides; i += 1) indices.push(st, st + 1 + i, st + 2 + i);
  };
  addCone(0, 4.2, 0.7, 5, [0.28, 0.19, 0.12]);
  addCone(2.2, 9.0, 3.8, 6, [0.10, 0.27, 0.14]);
  addCone(5.8, 12.6, 3.0, 6, [0.12, 0.32, 0.16]);
  addCone(9.2, 16.0, 2.0, 6, [0.16, 0.37, 0.18]);

  const inst = [];
  for (let i = 0; i < 11500 && inst.length < 2150 * 5; i += 1) {
    const x = (rng() - 0.5) * 3200, z = (rng() - 0.5) * 3200, y = getTerrainHeight(x, z);
    if (y < 7.5 || y > 235) continue;
    if (noise2(x * 0.0042 + 1.9, z * 0.0042 - 2.3) < 0.34 && rng() < 0.72) continue;
    const rx = Math.abs(x - RUNWAY.centerX), rz = z - RUNWAY.centerZ;
    if ((rx < 115 && Math.abs(rz) < 420) || (rx < 95 && rz > 0 && rz < 900)) continue;
    if (Math.hypot(x + 312, z + 245) < 88 || (Math.abs(z + 520) < 26 && Math.abs(x + 150) < 340) || Math.hypot(x - 128, z + 295) < 26) continue;
    if (getTerrainNormal(x, z)[1] < 0.70) continue;
    inst.push(x, y - 0.9, z, 0.72 + rng() * 1.18, 0.74 + rng() * 0.44);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors), indices: new Uint16Array(indices), instances: new Float32Array(inst), count: inst.length / 5 };
}
