// Procedural Alpine Canyon heightfield, glacial lake basin, mountain runway plateau,
// PAPI light boxes, hangar/tower landmarks, and instanced 3D pine forest generation.

import { RUNWAY, WORLD } from './config.js';
import { clamp, createRng, smoothstep } from './math3d.js';

/** Smooth 2D value noise with quintic interpolation for natural alpine ridges. */
function hash2(ix, iz) {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, octaves = 5) {
  let sum = 0;
  let amp = 0.52;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * noise2(x * freq, z * freq);
    norm += amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum / norm;
}

function ridgedFbm(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.55;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    const n = 1 - Math.abs(noise2(x * freq, z * freq) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum / norm;
}

/** Centerline X coordinate of Emerald Canyon Lake as a gentle S-curve along Z. */
export function lakeCenterX(z) {
  return Math.sin(z * 0.00175) * 145 - Math.cos(z * 0.00095) * 55;
}

/** Half-width of the navigable scooping lake at coordinate Z. */
export function lakeHalfWidth(z) {
  const base = 185 + Math.sin(z * 0.0024 + 0.6) * 42;
  const northPinch = smoothstep(-1550, -950, z);
  const southPinch = smoothstep(1450, 900, z);
  return base * northPinch * southPinch;
}

/** Returns signed distance inside the lake (< 0 means over open water). */
export function lakeSignedDistance(x, z) {
  const halfW = lakeHalfWidth(z);
  if (halfW < 10) return 500;
  return Math.abs(x - lakeCenterX(z)) - halfW;
}

/**
 * Evaluates exact terrain elevation in meters at any world (x, z).
 * Combines the carved glacial lake trough, sunlit pine canyon ridges, rugged alpine peaks,
 * and the graded flat mountain airstrip mesa at RUNWAY.
 */
export function getTerrainHeight(x, z) {
  const cx = lakeCenterX(z);
  const halfW = Math.max(12, lakeHalfWidth(z));
  const distFromLake = Math.abs(x - cx);

  // Broad canyon cross-section rising cleanly away from Emerald Lake
  const bankRatio = distFromLake / halfW;
  const valleyWalls = smoothstep(0.88, 3.6, bankRatio) * 270;
  const outerPeaks = smoothstep(2.4, 7.2, bankRatio) * 340;

  // Multi-scale alpine ridges and terraced forest benches
  const ridge = ridgedFbm(x * 0.00085 + 3.1, z * 0.00085 - 1.7, 4);
  const hills = fbm(x * 0.0017 - 4.2, z * 0.0017 + 2.5, 4);
  const detail = fbm(x * 0.0062 + 8.0, z * 0.0062 - 6.0, 3);

  let height = -18; // Deep lake floor
  const shoreMask = smoothstep(0.72, 1.18, bankRatio);
  height = -18 * (1 - shoreMask) + (valleyWalls * (0.52 + 0.72 * ridge) + outerPeaks * (0.45 + 0.85 * ridge) + hills * 78 * shoreMask + (detail - 0.5) * 24 * shoreMask);

  // Keep a dramatic sunlit pass open to the far north-northwest so the low golden sun shines into the canyon
  const passDist = Math.abs((x + 220) * 0.75 - (z + 1150) * 0.35);
  const passCarve = (1 - smoothstep(220, 720, passDist)) * smoothstep(-400, -1400, z);
  height -= passCarve * 95;

  // Smoothly grade the alpine airstrip plateau and clear its southern approach corridor
  const rx = x - RUNWAY.centerX;
  const rz = z - RUNWAY.centerZ;
  const padDistX = Math.max(0, Math.abs(rx) - (RUNWAY.width * 0.5 + 46));
  const padDistZ = Math.max(0, Math.abs(rz) - (RUNWAY.length * 0.5 + 70));
  const padDist = Math.hypot(padDistX, padDistZ);
  const padBlend = 1 - smoothstep(0, 155, padDist);
  height = height * (1 - padBlend) + RUNWAY.elevation * padBlend;

  // Gentle approach clearance south of Runway 36 threshold so glideslope is never obstructed
  if (rz > RUNWAY.length * 0.5) {
    const appSide = Math.abs(rx);
    const appAlong = rz - RUNWAY.length * 0.5;
    if (appAlong < 950 && appSide < 240) {
      const clearMask = (1 - smoothstep(70, 240, appSide)) * (1 - smoothstep(100, 950, appAlong));
      const maxApproachTerrain = RUNWAY.elevation - 6 + appAlong * 0.02;
      if (height > maxApproachTerrain) {
        height = height * (1 - clearMask) + maxApproachTerrain * clearMask;
      }
    }
  }

  return height;
}

/** Finite-difference surface normal for terrain shading and slope classification. */
export function getTerrainNormal(x, z) {
  const eps = 4.0;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const inv = 1 / Math.hypot(nx, ny, nz);
  return [nx * inv, ny * inv, nz * inv];
}

/** Checks whether (x, z) lies on the paved airstrip tarmac. */
export function isOnRunway(x, z) {
  const rx = Math.abs(x - RUNWAY.centerX);
  const rz = Math.abs(z - RUNWAY.centerZ);
  return rx <= RUNWAY.width * 0.5 + 3 && rz <= RUNWAY.length * 0.5 + 6;
}

/** Checks whether (x, z) is over deep, scoopable lake water. */
export function isOverWater(x, z) {
  return getTerrainHeight(x, z) < WORLD.waterLevel - 1.5;
}

/** Builds indexed triangle buffers for the Alpine Canyon heightfield mesh. */
export function buildTerrainMesh() {
  const res = WORLD.gridRes;
  const count = (res + 1) * (res + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const meta = new Float32Array(count * 2); // [elevation, runwayMask]

  const step = WORLD.size / res;
  let p = 0;
  let m = 0;
  for (let iz = 0; iz <= res; iz += 1) {
    const z = -WORLD.halfSize + iz * step;
    for (let ix = 0; ix <= res; ix += 1) {
      const x = -WORLD.halfSize + ix * step;
      const y = getTerrainHeight(x, z);
      const n = getTerrainNormal(x, z);
      positions[p] = x;
      positions[p + 1] = y;
      positions[p + 2] = z;
      normals[p] = n[0];
      normals[p + 1] = n[1];
      normals[p + 2] = n[2];
      p += 3;

      const rx = Math.abs(x - RUNWAY.centerX);
      const rz = Math.abs(z - RUNWAY.centerZ);
      const onPad = (1 - smoothstep(RUNWAY.width * 0.5 + 6, RUNWAY.width * 0.5 + 42, rx)) *
                    (1 - smoothstep(RUNWAY.length * 0.5 + 12, RUNWAY.length * 0.5 + 62, rz));
      meta[m] = y;
      meta[m + 1] = onPad;
      m += 2;
    }
  }

  const indices = new Uint32Array(res * res * 6);
  let k = 0;
  for (let iz = 0; iz < res; iz += 1) {
    for (let ix = 0; ix < res; ix += 1) {
      const a = iz * (res + 1) + ix;
      const b = a + 1;
      const c = a + (res + 1);
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }
  return { positions, normals, meta, indices };
}

/** Builds a clean sub-divided flat water plane covering the entire canyon valley. */
export function buildWaterMesh() {
  const res = 72;
  const half = WORLD.halfSize;
  const step = (half * 2) / res;
  const positions = new Float32Array((res + 1) * (res + 1) * 3);
  let p = 0;
  for (let iz = 0; iz <= res; iz += 1) {
    const z = -half + iz * step;
    for (let ix = 0; ix <= res; ix += 1) {
      const x = -half + ix * step;
      positions[p++] = x;
      positions[p++] = WORLD.waterLevel;
      positions[p++] = z;
    }
  }
  const indices = new Uint16Array(res * res * 6);
  let k = 0;
  for (let iz = 0; iz < res; iz += 1) {
    for (let ix = 0; ix < res; ix += 1) {
      const a = iz * (res + 1) + ix;
      const b = a + 1;
      const c = a + (res + 1);
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }
  return { positions, indices };
}

/** Helper to push a colored box into flat vertex arrays for runway structures and markings. */
function pushBox(out, cx, cy, cz, sx, sy, sz, color, emissive = 0) {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const faces = [
    { n: [0, 1, 0], v: [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]] },
    { n: [0, -1, 0], v: [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]] },
    { n: [1, 0, 0], v: [[hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz]] },
    { n: [-1, 0, 0], v: [[-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [-hx, -hy, -hz]] },
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
  ];
  for (const face of faces) {
    const base = out.positions.length / 3;
    for (const v of face.v) {
      out.positions.push(cx + v[0], cy + v[1], cz + v[2]);
      out.normals.push(face.n[0], face.n[1], face.n[2]);
      out.colors.push(color[0], color[1], color[2], emissive);
    }
    out.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/**
 * Builds the mountain airstrip tarmac, painted threshold piano keys, aiming bars,
 * centerline dashes, control tower, fire-bomber hangar, fuel depot, and PAPI housings.
 */
export function buildAirstripMesh() {
  const out = { positions: [], normals: [], colors: [], indices: [] };
  const cx = RUNWAY.centerX;
  const cz = RUNWAY.centerZ;
  const y = RUNWAY.elevation;
  const w = RUNWAY.width;
  const len = RUNWAY.length;

  // Main asphalt tarmac slab + gravel shoulder border
  pushBox(out, cx, y + 0.12, cz, w + 10, 0.24, len + 20, [0.22, 0.23, 0.25], 0);
  pushBox(out, cx, y + 0.28, cz, w, 0.24, len, [0.14, 0.15, 0.17], 0);

  // Crisp white runway side edge stripes
  const stripeY = y + 0.45;
  pushBox(out, cx - w * 0.5 + 1.4, stripeY, cz, 1.1, 0.08, len - 12, [0.92, 0.93, 0.90], 0.08);
  pushBox(out, cx + w * 0.5 - 1.4, stripeY, cz, 1.1, 0.08, len - 12, [0.92, 0.93, 0.90], 0.08);

  // Threshold piano keys at both south (Runway 36) and north (Runway 18) ends
  for (const dir of [-1, 1]) {
    const tz = cz + dir * (len * 0.5 - 22);
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      pushBox(out, cx + i * 5.2, stripeY, tz, 2.3, 0.08, 24, [0.95, 0.96, 0.94], 0.10);
    }
    // Touchdown aiming point bars
    const aimZ = cz + dir * (len * 0.5 - 102);
    pushBox(out, cx - 10.5, stripeY, aimZ, 5.2, 0.08, 34, [0.95, 0.96, 0.94], 0.10);
    pushBox(out, cx + 10.5, stripeY, aimZ, 5.2, 0.08, 34, [0.95, 0.96, 0.94], 0.10);
  }

  // Centerline dashed markings
  for (let z = cz - len * 0.5 + 54; z <= cz + len * 0.5 - 54; z += 36) {
    pushBox(out, cx, stripeY, z, 1.3, 0.08, 19, [0.95, 0.94, 0.88], 0.10);
  }

  // Yellow taxiway apron connecting east side of runway to firefighting hangar
  pushBox(out, cx + w * 0.5 + 24, y + 0.25, cz - 35, 42, 0.24, 96, [0.18, 0.19, 0.21], 0);
  pushBox(out, cx + w * 0.5 + 16, stripeY, cz - 35, 22, 0.08, 1.2, [0.95, 0.76, 0.18], 0.12);

  // Alpine Firefighting Hangar (high-vis red roof, warm cream walls, open bay shadow)
  const hx = cx + w * 0.5 + 48;
  const hz = cz - 46;
  pushBox(out, hx, y + 7, hz, 28, 14, 40, [0.76, 0.72, 0.65], 0);
  pushBox(out, hx, y + 15.2, hz, 31, 2.8, 43, [0.76, 0.17, 0.14], 0);
  pushBox(out, hx - 14.1, y + 5.2, hz, 0.5, 10, 26, [0.10, 0.12, 0.15], 0);

  // Control Tower with glowing amber observation glass
  const tx = cx + w * 0.5 + 42;
  const tz = cz + 18;
  pushBox(out, tx, y + 10, tz, 9, 20, 9, [0.68, 0.66, 0.62], 0);
  pushBox(out, tx, y + 22, tz, 13, 4.4, 13, [0.98, 0.82, 0.42], 0.58);
  pushBox(out, tx, y + 25.2, tz, 14.8, 2.0, 14.8, [0.76, 0.18, 0.14], 0);

  // Retardant Mixing Tanks beside hangar (white + safety-orange bands)
  pushBox(out, hx + 2, y + 4.5, hz - 32, 9, 9, 9, [0.88, 0.88, 0.86], 0);
  pushBox(out, hx + 2, y + 6.5, hz - 32, 9.4, 2.2, 9.4, [0.92, 0.34, 0.12], 0.08);

  // Four PAPI ground light housings left of Runway 36 touchdown zone
  for (let i = 0; i < 4; i += 1) {
    const px = RUNWAY.papiX - i * 8.5;
    pushBox(out, px, y + 0.9, RUNWAY.papiZ, 3.2, 1.5, 3.2, [0.22, 0.22, 0.24], 0);
  }

  return {
    positions: new Float32Array(out.positions),
    normals: new Float32Array(out.normals),
    colors: new Float32Array(out.colors),
    indices: new Uint16Array(out.indices),
  };
}

/**
 * Generates instanced 3D pine tree transforms across forested canyon ridges.
 * Returns per-instance [x, y, z, scale, tint] plus a shared 3-tier stylized pine cone geometry.
 */
export function buildForestData() {
  const rng = createRng(4152026);

  // Shared 3-tier alpine pine mesh (trunk + 3 stacked dark-emerald foliage cones)
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  function addCone(yBase, yTop, radius, sides, color) {
    const start = positions.length / 3;
    const tipIdx = start;
    positions.push(0, yTop, 0);
    normals.push(0, 1, 0);
    colors.push(color[0] * 1.12, color[1] * 1.14, color[2] * 1.08);
    const slope = radius / Math.max(0.1, yTop - yBase);
    for (let i = 0; i <= sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      positions.push(ca * radius, yBase, sa * radius);
      const inv = 1 / Math.hypot(ca, slope, sa);
      normals.push(ca * inv, slope * inv, sa * inv);
      colors.push(color[0] * 0.84, color[1] * 0.86, color[2] * 0.82);
    }
    for (let i = 0; i < sides; i += 1) {
      indices.push(tipIdx, start + 1 + i, start + 2 + i);
    }
  }

  // Trunk + 3 pine bough tiers
  addCone(0, 4.2, 0.7, 5, [0.28, 0.19, 0.12]);
  addCone(2.2, 9.0, 3.8, 6, [0.10, 0.27, 0.14]);
  addCone(5.8, 12.6, 3.0, 6, [0.12, 0.32, 0.16]);
  addCone(9.2, 16.0, 2.0, 6, [0.16, 0.37, 0.18]);

  // Scatter ~920 trees over sunlit slopes between shoreline and alpine snowline
  const instances = [];
  const maxTrees = 920;
  for (let attempt = 0; attempt < 4800 && instances.length < maxTrees * 5; attempt += 1) {
    const x = (rng() - 0.5) * 3000;
    const z = (rng() - 0.5) * 3000;
    const y = getTerrainHeight(x, z);
    if (y < 9 || y > 225) continue;

    // Keep trees clear of the mountain airstrip plateau & approach lane
    const rx = Math.abs(x - RUNWAY.centerX);
    const rz = z - RUNWAY.centerZ;
    if (rx < 115 && Math.abs(rz) < 420) continue;
    if (rx < 95 && rz > 0 && rz < 900) continue;

    const n = getTerrainNormal(x, z);
    if (n[1] < 0.74) continue; // Skip sheer rock cliffs

    const scale = 0.85 + rng() * 0.95;
    const tint = 0.82 + rng() * 0.36;
    instances.push(x, y - 0.8, z, scale, tint);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
    instances: new Float32Array(instances),
    count: instances.length / 5,
  };
}
