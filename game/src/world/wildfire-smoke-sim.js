// Wildfire sector simulation: active fire cells, downwind spread, wind-drifted retardant impact,
// extinguishing/steam clouds, thermal updrafts, and flickering dynamic GPU fire point lights.

import { clamp, createRng } from '../math3d.js';
import { WORLD } from '../missions/campaign-6-sorties.js';
import { getTerrainHeight } from './alpine-terrain.js';

export function createFireSystem(sortie, seed = 7001) {
  const rng = createRng(seed + sortie.id * 97), sectors = [], blobs = [];
  let totalInit = 0, containment = 0, score = 0, hitBanner = { text: '', timer: 0 };

  for (const d of sortie.fires) {
    const cells = [];
    for (let i = 0; i < d.cells; i += 1) {
      const a = (i / d.cells) * Math.PI * 2 + (rng() - 0.5) * 0.5, r = (0.18 + Math.sqrt(rng()) * 0.82) * d.radius;
      const x = d.x + Math.cos(a) * r, z = d.z + Math.sin(a) * r, intensity = 0.78 + rng() * 0.22;
      totalInit += intensity;
      cells.push({ x, y: Math.max(8, getTerrainHeight(x, z)), z, intensity, maxRadius: 24 + rng() * 14, steamTimer: 0 });
    }
    sectors.push({ id: d.id, name: d.name, x: d.x, z: d.z, y: Math.max(12, getTerrainHeight(d.x, d.z)), radius: d.radius, ringHeadingDeg: d.ringHeadingDeg, cells, contained: false });
  }

  function recompute() {
    let rem = 0;
    for (const s of sectors) {
      let act = 0;
      for (const c of s.cells) if (c.intensity > 0.06) { rem += c.intensity; act += 1; }
      s.contained = act === 0;
    }
    containment = clamp(1 - rem / Math.max(1, totalInit), 0, 1);
  }

  function spawnRetardantDrop(pos, vel, vol, particles, r) {
    for (let i = 0, n = Math.max(1, Math.round(vol * 90)); i < n; i += 1) {
      blobs.push({
        x: pos[0] + (r() - 0.5) * 6, y: pos[1] - 2.2, z: pos[2] + (r() - 0.5) * 6,
        vx: vel[0] * 0.62 + (r() - 0.5) * 5, vy: vel[1] * 0.35 - 11 - r() * 6, vz: vel[2] * 0.62 + (r() - 0.5) * 5,
        power: 0.36, life: 6.5,
      });
    }
    particles.emitRetardantCurtain(pos, vel, 12);
  }

  function update(dt, time, cfg, particles) {
    hitBanner.timer = Math.max(0, hitBanner.timer - dt);
    let hits = 0, dmg = 0;
    for (let i = blobs.length - 1; i >= 0; i -= 1) {
      const b = blobs[i];
      b.life -= dt;
      b.vx += (cfg.windX * 0.45 - b.vx * 0.35) * dt; b.vz += (cfg.windZ * 0.45 - b.vz * 0.35) * dt; b.vy -= WORLD.gravity * 1.45 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (Math.random() < 0.55) particles.emitRetardantTrail(b.x, b.y, b.z, b.vx * 0.25, b.vy * 0.25, b.vz * 0.25);
      const gy = Math.max(0, getTerrainHeight(b.x, b.z));
      if (b.y <= gy + 1.5 || b.life <= 0) {
        let hit = false;
        for (const s of sectors) {
          if (Math.hypot(b.x - s.x, b.z - s.z) > s.radius + 95) continue;
          for (const c of s.cells) {
            if (c.intensity <= 0.04) continue;
            const d = Math.hypot(b.x - c.x, b.z - c.z), rH = c.maxRadius + 38;
            if (d < rH) { const dl = b.power * (0.45 + 0.55 * (1 - d / rH)); c.intensity = Math.max(0, c.intensity - dl); c.steamTimer = 3.2; dmg += dl; hits += 1; hit = true; }
          }
        }
        particles.emitDropSplash(b.x, gy + 2, b.z, hit);
        blobs.splice(i, 1);
      }
    }
    if (hits > 0 && dmg > 0.14) {
      score += Math.round(dmg * 120);
      hitBanner = { text: `DIRECT RETARDANT HIT  +${Math.max(1, Math.round((dmg / Math.max(1, totalInit)) * 100))}% CONTAINMENT`, timer: 2.6 };
    }
    for (const s of sectors) for (const c of s.cells) {
      if (c.intensity > 0.06) { c.intensity = Math.min(1, c.intensity + cfg.spreadRate * dt); particles.emitFireCell(c, time, cfg.windX, cfg.windZ, dt); }
      else if (c.steamTimer > 0) { c.steamTimer = Math.max(0, c.steamTimer - dt); particles.emitSteam(c.x, c.y + 3, c.z, dt); }
    }
    recompute();
  }

  function sampleThermalAt(x, y, z) {
    let updraft = 0, turbulence = 0, heat = 0;
    for (const s of sectors) {
      if (s.contained) continue;
      const dist = Math.hypot(x - s.x, z - s.z);
      if (dist > s.radius + 110) continue;
      const rad = clamp(1 - dist / (s.radius + 110), 0, 1), agl = Math.max(0, y - s.y), hF = clamp(1 - agl / 220, 0, 1);
      const avg = s.cells.reduce((a, c) => a + c.intensity, 0) / Math.max(1, s.cells.length);
      updraft += rad * hF * avg * 5.8; turbulence += rad * hF * avg * 0.95;
      if (agl < 36 && dist < s.radius * 0.85 && avg > 0.25) heat += (1 - agl / 36) * avg;
    }
    return { updraft, turbulence, heat };
  }

  function getFireLights(time) {
    const data = new Float32Array(32); let count = 0;
    for (const s of sectors) {
      if (count >= 8) break;
      const avg = s.cells.reduce((a, c) => a + c.intensity, 0) / Math.max(1, s.cells.length);
      if (avg < 0.05) continue;
      const flk = 0.88 + 0.18 * Math.sin(time * 9.5 + count * 2.1) + 0.08 * Math.cos(time * 17.3 + count);
      data[count * 4] = s.x; data[count * 4 + 1] = s.y + 8; data[count * 4 + 2] = s.z; data[count * 4 + 3] = avg * 1.35 * flk;
      count += 1;
    }
    return { data, count };
  }

  function getNearestActiveSector(x, z) {
    let best = null, bestD = Infinity;
    for (const s of sectors) { if (!s.contained) { const d = Math.hypot(s.x - x, s.z - z); if (d < bestD) { bestD = d; best = s; } } }
    return best;
  }

  return {
    sectors, update, spawnRetardantDrop, sampleThermalAt, getFireLights, getNearestActiveSector,
    getContainment: () => containment, getScore: () => score, getHitBanner: () => hitBanner,
    forceSuppressPercent(frac) {
      for (const s of sectors) s.cells.forEach((c, i) => { if (i / s.cells.length < frac) { c.intensity = 0.02; c.steamTimer = 2.5; } });
      recompute();
    },
  };
}
