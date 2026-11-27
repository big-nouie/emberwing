// Pooled GPU-instanced billboard particle system separating alpha volume puffs
// (smoke, steam, water spray, retardant curtains) from additive luminous flames, embers, and beacons.

import { createRng } from './math3d.js';

const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 's0', 's1', 'r', 'g', 'b', 'a', 'kind', 'drag', 'grav'];

export function createParticleSystem(seed = 9091) {
  const rng = createRng(seed);
  const mkPool = (cap) => {
    const p = { cap, count: 0, posSizeOut: new Float32Array(cap * 4), colorOut: new Float32Array(cap * 4), kindOut: new Float32Array(cap) };
    for (const f of FIELDS) p[f] = new Float32Array(cap);
    return p;
  };
  const alphaPool = mkPool(1800), addPool = mkPool(1400);

  function add(p, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, kind, drag = 0.35, grav = 0) {
    const i = p.count >= p.cap ? Math.floor(rng() * p.cap) : p.count++;
    p.x[i] = x; p.y[i] = y; p.z[i] = z; p.vx[i] = vx; p.vy[i] = vy; p.vz[i] = vz;
    p.age[i] = 0; p.life[i] = life; p.s0[i] = s0; p.s1[i] = s1;
    p.r[i] = r; p.g[i] = g; p.b[i] = b; p.a[i] = a; p.kind[i] = kind; p.drag[i] = drag; p.grav[i] = grav;
  }

  function stepPool(p, dt) {
    let i = 0;
    while (i < p.count) {
      p.age[i] += dt;
      if (p.age[i] >= p.life[i]) { const l = --p.count; for (const f of FIELDS) p[f][i] = p[f][l]; continue; }
      const d = Math.max(0, 1 - p.drag[i] * dt);
      p.vx[i] *= d; p.vy[i] = p.vy[i] * d + p.grav[i] * dt; p.vz[i] *= d;
      p.x[i] += p.vx[i] * dt; p.y[i] += p.vy[i] * dt; p.z[i] += p.vz[i] * dt;
      i += 1;
    }
  }

  function packPool(p, extra = null) {
    let n = p.count;
    for (let i = 0; i < n; i += 1) {
      const t = p.age[i] / p.life[i], o = i * 4, al = p.a[i] * (t < 0.14 ? t / 0.14 : 1) * (1 - t * t);
      p.posSizeOut[o] = p.x[i]; p.posSizeOut[o + 1] = p.y[i]; p.posSizeOut[o + 2] = p.z[i]; p.posSizeOut[o + 3] = p.s0[i] + (p.s1[i] - p.s0[i]) * t;
      p.colorOut[o] = p.r[i]; p.colorOut[o + 1] = p.g[i]; p.colorOut[o + 2] = p.b[i]; p.colorOut[o + 3] = al; p.kindOut[i] = p.kind[i];
    }
    if (extra) {
      for (let j = 0; j < extra.length && n < p.cap; j += 1, n += 1) {
        const b = extra[j], o = n * 4;
        p.posSizeOut[o] = b.pos[0]; p.posSizeOut[o + 1] = b.pos[1]; p.posSizeOut[o + 2] = b.pos[2]; p.posSizeOut[o + 3] = b.size;
        p.colorOut[o] = b.color[0]; p.colorOut[o + 1] = b.color[1]; p.colorOut[o + 2] = b.color[2]; p.colorOut[o + 3] = b.alpha ?? 1; p.kindOut[n] = 2;
      }
    }
    return n;
  }

  function emitFireCell(c, _t, wx, wz, dt) {
    const k = c.intensity;
    if (rng() < dt * 7.5 * k) {
      const a = rng() * Math.PI * 2, r = rng() * c.maxRadius * 0.52;
      add(addPool, c.x + Math.cos(a) * r, c.y + 4 + rng() * 6, c.z + Math.sin(a) * r, wx * 0.45 + (rng() - 0.5) * 5, 12 + rng() * 14 * k, wz * 0.45 + (rng() - 0.5) * 5, 0.9 + rng() * 0.85, 11 + rng() * 10 * k, 22 + rng() * 14 * k, 1, 0.42 + rng() * 0.3, 0.08, 0.82 * k, 1, 0.25, 3);
    }
    if (rng() < dt * 3.6 * k) {
      const a = rng() * Math.PI * 2, r = rng() * c.maxRadius * 0.65, sh = 0.16 + rng() * 0.14;
      add(alphaPool, c.x + Math.cos(a) * r, c.y + 14 + rng() * 10, c.z + Math.sin(a) * r, wx * 1.15 + (rng() - 0.5) * 7, 16 + rng() * 11 * k, wz * 1.15 + (rng() - 0.5) * 7, 5.5 + rng() * 3.8, 16 + rng() * 8, 68 + rng() * 36 * k, sh + 0.07, sh + 0.03, sh + 0.02, 0.54 * k, 0, 0.08, 0.8);
    }
    if (rng() < dt * 2.8 * k) {
      add(addPool, c.x + (rng() - 0.5) * c.maxRadius, c.y + 10 + rng() * 12, c.z + (rng() - 0.5) * c.maxRadius, wx * 1.6 + (rng() - 0.5) * 14, 18 + rng() * 20, wz * 1.6 + (rng() - 0.5) * 14, 2.2 + rng() * 1.8, 2.8, 1.4, 1, 0.65, 0.16, 0.95, 2, 0.12, -1.2);
    }
  }

  function emitSteam(x, y, z, dt) {
    if (rng() <= dt * 4.5) add(alphaPool, x + (rng() - 0.5) * 18, y, z + (rng() - 0.5) * 18, (rng() - 0.5) * 4, 11 + rng() * 7, (rng() - 0.5) * 4, 2.8 + rng() * 1.5, 10, 34, 0.88, 0.91, 0.94, 0.48, 0, 0.18, 0.6);
  }

  function emitRetardantCurtain(p, v, n = 12) {
    for (let i = 0; i < n; i += 1) {
      const red = i % 3 !== 0;
      add(alphaPool, p[0] + (rng() - 0.5) * 3.4, p[1] - 2.6 - rng() * 3.2, p[2] + (rng() - 0.5) * 3.4, v[0] * 0.32 + (rng() - 0.5) * 4.5, -16 - rng() * 11, v[2] * 0.32 + (rng() - 0.5) * 4.5, 1.9 + rng() * 0.9, 2.2 + rng() * 1.4, 9 + rng() * 5, red ? 0.95 : 0.98, red ? 0.24 : 0.92, red ? 0.2 : 0.94, red ? 0.62 : 0.54, 3, 0.58, -14);
    }
  }

  function emitRetardantTrail(x, y, z, vx, vy, vz) {
    const red = rng() < 0.72;
    add(alphaPool, x + (rng() - 0.5) * 3.2, y - 1.5, z + (rng() - 0.5) * 3.2, vx * 0.5 + (rng() - 0.5) * 3.5, vy - 5.5, vz * 0.5 + (rng() - 0.5) * 3.5, 1.3 + rng() * 0.7, 3.2, 11.5, red ? 0.94 : 0.97, red ? 0.23 : 0.9, red ? 0.19 : 0.92, 0.52, 3, 0.65, -7);
  }

  function emitDropSplash(x, y, z, hit) {
    for (let i = 0; i < (hit ? 8 : 5); i += 1) {
      const a = rng() * Math.PI * 2, s = 7 + rng() * 14;
      add(alphaPool, x, y + 2, z, Math.cos(a) * s, 7 + rng() * 12, Math.sin(a) * s, 1.6 + rng() * 1.2, 6.5, 20, hit ? 0.96 : 0.92, hit ? 0.93 : 0.3, hit ? 0.91 : 0.26, 0.62, 3, 0.78, hit ? 2.2 : -4);
    }
  }

  function emitWaterScoopSpray(p, rgt, fwd, k, dt) {
    if (k <= 0.05) return;
    for (let i = 0, n = Math.max(2, Math.round(dt * 145 * k)); i < n; i += 1) {
      const sd = rng() < 0.5 ? -1 : 1, pt = rng() < 0.3;
      const bk = pt ? (-2.2 - rng() * 3.8) : (-2.8 - rng() * 5.8), sp = sd * (pt ? 10.3 + rng() * 0.9 : 2.2 + rng() * 1.8);
      const lv = sd * (pt ? 9.5 + rng() * 6.5 : 18.5 + rng() * 11.5);
      add(alphaPool, p[0] + rgt[0] * sp + fwd[0] * bk, 0.65 + rng() * 0.75, p[2] + rgt[2] * sp + fwd[2] * bk, rgt[0] * lv - fwd[0] * (8 + rng() * 5) + (rng() - 0.5) * 1.8, (pt ? 4.4 : 7.4) + rng() * 4.8, rgt[2] * lv - fwd[2] * (8 + rng() * 5) + (rng() - 0.5) * 1.8, 0.56 + rng() * 0.3, 1 + rng() * 0.7, 3.4 + rng() * 1.8, 0.94, 0.98, 1, 0.62 * k, 3, 0.92, -16.5);
    }
  }

  return {
    alphaPool, addPool, packPool,
    clear: () => { alphaPool.count = 0; addPool.count = 0; },
    update: (dt) => { stepPool(alphaPool, dt); stepPool(addPool, dt); },
    emitFireCell, emitSteam, emitRetardantCurtain, emitRetardantTrail, emitDropSplash, emitWaterScoopSpray,
  };
}
