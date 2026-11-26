// Pooled GPU-instanced billboard particle system for EmberWing.
// Separates alpha-blended volume puffs (smoke, steam, water spray, crimson retardant curtains)
// from additive luminous effects (wildfire flames, drifting embers, and dynamic nav/PAPI lights).

import { createRng } from './math3d.js';

const MAX_ALPHA = 1800;
const MAX_ADDITIVE = 1400;

export function createParticleSystem(seed = 9091) {
  const rng = createRng(seed);

  function createPool(capacity) {
    return {
      capacity,
      count: 0,
      x: new Float32Array(capacity),
      y: new Float32Array(capacity),
      z: new Float32Array(capacity),
      vx: new Float32Array(capacity),
      vy: new Float32Array(capacity),
      vz: new Float32Array(capacity),
      age: new Float32Array(capacity),
      life: new Float32Array(capacity),
      size0: new Float32Array(capacity),
      size1: new Float32Array(capacity),
      r: new Float32Array(capacity),
      g: new Float32Array(capacity),
      b: new Float32Array(capacity),
      a: new Float32Array(capacity),
      kind: new Float32Array(capacity),
      drag: new Float32Array(capacity),
      gravity: new Float32Array(capacity),
      // Interleaved instance upload buffers: [x,y,z,size] and [r,g,b,a] and [kind]
      posSizeOut: new Float32Array(capacity * 4),
      colorOut: new Float32Array(capacity * 4),
      kindOut: new Float32Array(capacity),
    };
  }

  const alphaPool = createPool(MAX_ALPHA);
  const addPool = createPool(MAX_ADDITIVE);

  function spawn(pool, p) {
    let idx = pool.count;
    if (idx >= pool.capacity) {
      // Recycle oldest slot smoothly when pool saturates
      idx = Math.floor(rng() * pool.capacity);
    } else {
      pool.count += 1;
    }
    pool.x[idx] = p.x;
    pool.y[idx] = p.y;
    pool.z[idx] = p.z;
    pool.vx[idx] = p.vx;
    pool.vy[idx] = p.vy;
    pool.vz[idx] = p.vz;
    pool.age[idx] = 0;
    pool.life[idx] = p.life;
    pool.size0[idx] = p.size0;
    pool.size1[idx] = p.size1;
    pool.r[idx] = p.r;
    pool.g[idx] = p.g;
    pool.b[idx] = p.b;
    pool.a[idx] = p.a;
    pool.kind[idx] = p.kind;
    pool.drag[idx] = p.drag ?? 0.35;
    pool.gravity[idx] = p.gravity ?? 0;
  }

  function stepPool(pool, dt) {
    let i = 0;
    while (i < pool.count) {
      pool.age[i] += dt;
      if (pool.age[i] >= pool.life[i]) {
        const last = pool.count - 1;
        pool.x[i] = pool.x[last];
        pool.y[i] = pool.y[last];
        pool.z[i] = pool.z[last];
        pool.vx[i] = pool.vx[last];
        pool.vy[i] = pool.vy[last];
        pool.vz[i] = pool.vz[last];
        pool.age[i] = pool.age[last];
        pool.life[i] = pool.life[last];
        pool.size0[i] = pool.size0[last];
        pool.size1[i] = pool.size1[last];
        pool.r[i] = pool.r[last];
        pool.g[i] = pool.g[last];
        pool.b[i] = pool.b[last];
        pool.a[i] = pool.a[last];
        pool.kind[i] = pool.kind[last];
        pool.drag[i] = pool.drag[last];
        pool.gravity[i] = pool.gravity[last];
        pool.count -= 1;
        continue;
      }
      const damp = Math.max(0, 1 - pool.drag[i] * dt);
      pool.vx[i] *= damp;
      pool.vy[i] = pool.vy[i] * damp + pool.gravity[i] * dt;
      pool.vz[i] *= damp;
      pool.x[i] += pool.vx[i] * dt;
      pool.y[i] += pool.vy[i] * dt;
      pool.z[i] += pool.vz[i] * dt;
      i += 1;
    }
  }

  function packPool(pool, extraBeacons = null) {
    let n = pool.count;
    for (let i = 0; i < n; i += 1) {
      const t = pool.age[i] / pool.life[i];
      const size = pool.size0[i] + (pool.size1[i] - pool.size0[i]) * t;
      const fadeIn = t < 0.14 ? t / 0.14 : 1;
      const fadeOut = 1 - t * t;
      const alpha = pool.a[i] * fadeIn * fadeOut;

      const o4 = i * 4;
      pool.posSizeOut[o4]     = pool.x[i];
      pool.posSizeOut[o4 + 1] = pool.y[i];
      pool.posSizeOut[o4 + 2] = pool.z[i];
      pool.posSizeOut[o4 + 3] = size;

      pool.colorOut[o4]     = pool.r[i];
      pool.colorOut[o4 + 1] = pool.g[i];
      pool.colorOut[o4 + 2] = pool.b[i];
      pool.colorOut[o4 + 3] = alpha;
      pool.kindOut[i] = pool.kind[i];
    }

    if (extraBeacons) {
      for (let j = 0; j < extraBeacons.length && n < pool.capacity; j += 1) {
        const b = extraBeacons[j];
        const o4 = n * 4;
        pool.posSizeOut[o4]     = b.pos[0];
        pool.posSizeOut[o4 + 1] = b.pos[1];
        pool.posSizeOut[o4 + 2] = b.pos[2];
        pool.posSizeOut[o4 + 3] = b.size;
        pool.colorOut[o4]     = b.color[0];
        pool.colorOut[o4 + 1] = b.color[1];
        pool.colorOut[o4 + 2] = b.color[2];
        pool.colorOut[o4 + 3] = b.alpha ?? 1.0;
        pool.kindOut[n] = 2.0; // crisp glowing beacon halo
        n += 1;
      }
    }
    return n;
  }

  /** Emits billowing wildfire flames, towering smoke columns, and rising sparks from a fire cell. */
  function emitFireCell(cell, time, windX, windZ, dt) {
    const k = cell.intensity;
    // Blazing flame tongues (additive)
    if (rng() < dt * (7.5 * k)) {
      const ang = rng() * Math.PI * 2;
      const rad = rng() * cell.maxRadius * 0.52;
      spawn(addPool, {
        x: cell.x + Math.cos(ang) * rad,
        y: cell.y + 4 + rng() * 6,
        z: cell.z + Math.sin(ang) * rad,
        vx: windX * 0.45 + (rng() - 0.5) * 5,
        vy: 12 + rng() * 14 * k,
        vz: windZ * 0.45 + (rng() - 0.5) * 5,
        life: 0.9 + rng() * 0.85,
        size0: 11 + rng() * 10 * k,
        size1: 22 + rng() * 14 * k,
        r: 1.0,
        g: 0.42 + rng() * 0.30,
        b: 0.08,
        a: 0.82 * k,
        kind: 1.0,
        drag: 0.25,
        gravity: 3.0,
      });
    }

    // Tall sunlit-charcoal smoke plume landmark (alpha)
    if (rng() < dt * (3.6 * k)) {
      const ang = rng() * Math.PI * 2;
      const rad = rng() * cell.maxRadius * 0.65;
      const shade = 0.16 + rng() * 0.14;
      spawn(alphaPool, {
        x: cell.x + Math.cos(ang) * rad,
        y: cell.y + 14 + rng() * 10,
        z: cell.z + Math.sin(ang) * rad,
        vx: windX * 1.15 + (rng() - 0.5) * 7,
        vy: 16 + rng() * 11 * k,
        vz: windZ * 1.15 + (rng() - 0.5) * 7,
        life: 5.5 + rng() * 3.8,
        size0: 16 + rng() * 8,
        size1: 68 + rng() * 36 * k,
        r: shade + 0.07,
        g: shade + 0.03,
        b: shade + 0.02,
        a: 0.54 * k,
        kind: 0.0,
        drag: 0.08,
        gravity: 0.8,
      });
    }

    // Glowing floating wildfire embers (additive)
    if (rng() < dt * (2.8 * k)) {
      spawn(addPool, {
        x: cell.x + (rng() - 0.5) * cell.maxRadius,
        y: cell.y + 10 + rng() * 12,
        z: cell.z + (rng() - 0.5) * cell.maxRadius,
        vx: windX * 1.6 + (rng() - 0.5) * 14,
        vy: 18 + rng() * 20,
        vz: windZ * 1.6 + (rng() - 0.5) * 14,
        life: 2.2 + rng() * 1.8,
        size0: 2.8,
        size1: 1.4,
        r: 1.0,
        g: 0.65,
        b: 0.16,
        a: 0.95,
        kind: 2.0,
        drag: 0.12,
        gravity: -1.2,
      });
    }
  }

  /** Emits white steam plumes over newly extinguished wildfire ash. */
  function emitSteam(x, y, z, dt) {
    if (rng() > dt * 4.5) return;
    spawn(alphaPool, {
      x: x + (rng() - 0.5) * 18,
      y,
      z: z + (rng() - 0.5) * 18,
      vx: (rng() - 0.5) * 4,
      vy: 11 + rng() * 7,
      vz: (rng() - 0.5) * 4,
      life: 2.8 + rng() * 1.5,
      size0: 10,
      size1: 34,
      r: 0.88,
      g: 0.91,
      b: 0.94,
      a: 0.48,
      kind: 0.0,
      drag: 0.18,
      gravity: 0.6,
    });
  }

  /** Dense crimson-red and white aerial Phos-Chek retardant + water burst cascading below the belly bay. */
  function emitRetardantCurtain(planePos, planeVel, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const isRed = i % 3 !== 0;
      spawn(alphaPool, {
        x: planePos[0] + (rng() - 0.5) * 3.4,
        y: planePos[1] - 2.6 - rng() * 3.2,
        z: planePos[2] + (rng() - 0.5) * 3.4,
        vx: planeVel[0] * 0.32 + (rng() - 0.5) * 4.5,
        vy: -16 - rng() * 11,
        vz: planeVel[2] * 0.32 + (rng() - 0.5) * 4.5,
        life: 1.9 + rng() * 0.9,
        size0: 2.2 + rng() * 1.4,
        size1: 9.0 + rng() * 5.0,
        r: isRed ? 0.95 : 0.98,
        g: isRed ? 0.24 : 0.92,
        b: isRed ? 0.20 : 0.94,
        a: isRed ? 0.62 : 0.54,
        kind: 3.0,
        drag: 0.58,
        gravity: -14.0,
      });
    }
  }

  function emitRetardantTrail(x, y, z, vx, vy, vz) {
    const isRed = rng() < 0.72;
    spawn(alphaPool, {
      x: x + (rng() - 0.5) * 3.2,
      y: y - 1.5,
      z: z + (rng() - 0.5) * 3.2,
      vx: vx * 0.5 + (rng() - 0.5) * 3.5,
      vy: vy - 5.5,
      vz: vz * 0.5 + (rng() - 0.5) * 3.5,
      life: 1.3 + rng() * 0.7,
      size0: 3.2,
      size1: 11.5,
      r: isRed ? 0.94 : 0.97,
      g: isRed ? 0.23 : 0.90,
      b: isRed ? 0.19 : 0.92,
      a: 0.52,
      kind: 3.0,
      drag: 0.65,
      gravity: -7.0,
    });
  }

  function emitDropSplash(x, y, z, hitFire) {
    const count = hitFire ? 8 : 5;
    for (let i = 0; i < count; i += 1) {
      const ang = rng() * Math.PI * 2;
      const spd = 7 + rng() * 14;
      spawn(alphaPool, {
        x,
        y: y + 2,
        z,
        vx: Math.cos(ang) * spd,
        vy: 7 + rng() * 12,
        vz: Math.sin(ang) * spd,
        life: 1.6 + rng() * 1.2,
        size0: 6.5,
        size1: 20,
        r: hitFire ? 0.96 : 0.92,
        g: hitFire ? 0.93 : 0.30,
        b: hitFire ? 0.91 : 0.26,
        a: 0.62,
        kind: 3.0,
        drag: 0.78,
        gravity: hitFire ? 2.2 : -4.0,
      });
    }
  }

  /** Sleek turquoise-white hydroplane spray roostertails arcing laterally off the amphibious boat hull. */
  function emitWaterScoopSpray(planePos, rightVec, forwardVec, intensity, dt) {
    if (intensity <= 0.05) return;
    const count = Math.max(1, Math.round(dt * 110 * intensity));
    for (let i = 0; i < count; i += 1) {
      const side = rng() < 0.5 ? -1 : 1;
      const back = -2.5 - rng() * 6.5;
      const spread = side * (3.2 + rng() * 2.5);
      spawn(alphaPool, {
        x: planePos[0] + rightVec[0] * spread + forwardVec[0] * back,
        y: 0.9 + rng() * 0.9,
        z: planePos[2] + rightVec[2] * spread + forwardVec[2] * back,
        vx: rightVec[0] * side * (12 + rng() * 10) - forwardVec[0] * 8 + (rng() - 0.5) * 3,
        vy: 4.5 + rng() * 5.0,
        vz: rightVec[2] * side * (12 + rng() * 10) - forwardVec[2] * 8 + (rng() - 0.5) * 3,
        life: 0.85 + rng() * 0.45,
        size0: 1.8 + rng() * 1.2,
        size1: 6.2 + rng() * 3.4,
        r: 0.86,
        g: 0.96,
        b: 1.0,
        a: 0.56 * intensity,
        kind: 3.0,
        drag: 0.95,
        gravity: -12.0,
      });
    }
  }

  function clear() {
    alphaPool.count = 0;
    addPool.count = 0;
  }

  function update(dt) {
    stepPool(alphaPool, dt);
    stepPool(addPool, dt);
  }

  return {
    alphaPool,
    addPool,
    clear,
    update,
    packPool,
    emitFireCell,
    emitSteam,
    emitRetardantCurtain,
    emitRetardantTrail,
    emitDropSplash,
    emitWaterScoopSpray,
  };
}
