// Wildfire sector simulation: active ridge fire cells, downwind spread, thermal updrafts,
// dynamic GPU point lights, and wind-compensated aerial retardant drop physics.

import { WORLD } from './config.js';
import { clamp, createRng } from './math3d.js';
import { getTerrainHeight } from './terrain.js';

export function createFireSystem(sortie, seed = 7001) {
  const rng = createRng(seed + sortie.id * 97);
  const sectors = [];
  const dropBlobs = [];
  let totalInitialIntensity = 0;

  for (const def of sortie.fires) {
    const cells = [];
    for (let i = 0; i < def.cells; i += 1) {
      const angle = (i / def.cells) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const dist = (0.18 + Math.sqrt(rng()) * 0.82) * def.radius;
      const x = def.x + Math.cos(angle) * dist;
      const z = def.z + Math.sin(angle) * dist;
      const y = Math.max(WORLD.waterLevel + 8, getTerrainHeight(x, z));
      const intensity = 0.78 + rng() * 0.22;
      totalInitialIntensity += intensity;
      cells.push({
        x, y, z,
        intensity,
        maxRadius: 24 + rng() * 14,
        phase: rng() * Math.PI * 2,
        steamTimer: 0,
      });
    }
    const centerY = Math.max(WORLD.waterLevel + 12, getTerrainHeight(def.x, def.z));
    sectors.push({
      id: def.id,
      name: def.name,
      x: def.x,
      y: centerY,
      z: def.z,
      radius: def.radius,
      ringHeadingDeg: def.ringHeadingDeg,
      cells,
      contained: false,
    });
  }

  let containment = 0;
  let totalSuppressedPoints = 0;
  let recentHitBanner = { text: '', timer: 0 };

  function computeContainment() {
    let remaining = 0;
    let activeSectors = 0;
    for (const sec of sectors) {
      let secActive = 0;
      for (const cell of sec.cells) {
        if (cell.intensity > 0.06) {
          remaining += cell.intensity;
          secActive += 1;
        }
      }
      sec.contained = secActive === 0;
      if (!sec.contained) activeSectors += 1;
    }
    containment = clamp(1 - remaining / Math.max(1, totalInitialIntensity), 0, 1);
    return { containment, activeSectors };
  }

  /** Releases falling aerial water/retardant slugs from the aircraft belly bay. */
  function spawnRetardantDrop(planePos, planeVel, volume, particles, rngDrop) {
    const count = Math.max(1, Math.round(volume * 90));
    for (let i = 0; i < count; i += 1) {
      const spreadX = (rngDrop() - 0.5) * 6;
      const spreadZ = (rngDrop() - 0.5) * 6;
      dropBlobs.push({
        x: planePos[0] + spreadX,
        y: planePos[1] - 2.2,
        z: planePos[2] + spreadZ,
        vx: planeVel[0] * 0.62 + (rngDrop() - 0.5) * 5,
        vy: planeVel[1] * 0.35 - 11 - rngDrop() * 6,
        vz: planeVel[2] * 0.62 + (rngDrop() - 0.5) * 5,
        power: 0.36,
        life: 6.5,
      });
    }
    particles.emitRetardantCurtain(planePos, planeVel, 14);
  }

  /** Advances fire spread, falling retardant impacts, smoke/flame emissions, and hit feedback. */
  function update(dt, time, sortieCfg, particles) {
    recentHitBanner.timer = Math.max(0, recentHitBanner.timer - dt);

    // Update falling retardant blobs with wind drift & gravity
    let cellsHitThisStep = 0;
    let damageDealtThisStep = 0;

    for (let i = dropBlobs.length - 1; i >= 0; i -= 1) {
      const b = dropBlobs[i];
      b.life -= dt;
      b.vx += (sortieCfg.windX * 0.45 - b.vx * 0.35) * dt;
      b.vz += (sortieCfg.windZ * 0.45 - b.vz * 0.35) * dt;
      b.vy -= WORLD.gravity * 1.45 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      // Trailing crimson-white retardant curtain particles
      if (Math.random() < 0.55) {
        particles.emitRetardantTrail(b.x, b.y, b.z, b.vx * 0.25, b.vy * 0.25, b.vz * 0.25);
      }

      const groundY = Math.max(WORLD.waterLevel, getTerrainHeight(b.x, b.z));
      if (b.y <= groundY + 1.5 || b.life <= 0) {
        // Impact ground: splash steam & extinguish nearby fire cells
        let hitFire = false;
        for (const sec of sectors) {
          const dxS = b.x - sec.x;
          const dzS = b.z - sec.z;
          if (dxS * dxS + dzS * dzS > (sec.radius + 95) * (sec.radius + 95)) continue;
          for (const cell of sec.cells) {
            if (cell.intensity <= 0.04) continue;
            const d = Math.hypot(b.x - cell.x, b.z - cell.z);
            const hitRadius = cell.maxRadius + 38;
            if (d < hitRadius) {
              const falloff = 1 - d / hitRadius;
              const delta = b.power * (0.45 + 0.55 * falloff);
              cell.intensity = Math.max(0, cell.intensity - delta);
              cell.steamTimer = 3.2;
              damageDealtThisStep += delta;
              cellsHitThisStep += 1;
              hitFire = true;
            }
          }
        }
        particles.emitDropSplash(b.x, groundY + 2, b.z, hitFire);
        dropBlobs.splice(i, 1);
      }
    }

    if (cellsHitThisStep > 0 && damageDealtThisStep > 0.14) {
      totalSuppressedPoints += Math.round(damageDealtThisStep * 120);
      const pctGain = Math.max(1, Math.round((damageDealtThisStep / Math.max(1, totalInitialIntensity)) * 100));
      recentHitBanner = {
        text: `DIRECT RETARDANT HIT  +${pctGain}% CONTAINMENT`,
        timer: 2.6,
      };
    }

    // Fire cell slow re-intensification & volumetric flame/smoke/ember emission
    for (const sec of sectors) {
      for (const cell of sec.cells) {
        if (cell.intensity > 0.06) {
          cell.intensity = Math.min(1.0, cell.intensity + sortieCfg.spreadRate * dt);
          particles.emitFireCell(cell, time, sortieCfg.windX, sortieCfg.windZ, dt);
        } else if (cell.steamTimer > 0) {
          cell.steamTimer = Math.max(0, cell.steamTimer - dt);
          particles.emitSteam(cell.x, cell.y + 3, cell.z, dt);
        }
      }
    }

    computeContainment();
  }

  /** Evaluates thermal updraft, turbulence, and direct flame heat at the aircraft's position. */
  function sampleThermalAt(x, y, z) {
    let updraft = 0;
    let turbulence = 0;
    let heat = 0;
    for (const sec of sectors) {
      if (sec.contained) continue;
      const dist = Math.hypot(x - sec.x, z - sec.z);
      if (dist > sec.radius + 110) continue;
      const radial = clamp(1 - dist / (sec.radius + 110), 0, 1);
      const aglOverFire = Math.max(0, y - sec.y);
      const heightFade = clamp(1 - aglOverFire / 220, 0, 1);
      // Average active intensity in this sector
      let avgInt = 0;
      for (const c of sec.cells) avgInt += c.intensity;
      avgInt /= Math.max(1, sec.cells.length);
      updraft += radial * heightFade * avgInt * 5.8;
      turbulence += radial * heightFade * avgInt * 0.95;
      if (aglOverFire < 36 && dist < sec.radius * 0.85 && avgInt > 0.25) {
        heat += (1 - aglOverFire / 36) * avgInt;
      }
    }
    return { updraft, turbulence, heat };
  }

  /** Packs up to 8 flickering wildfire sector glow lights for the terrain & forest shaders. */
  function getFireLights(time) {
    const out = new Float32Array(8 * 4);
    let count = 0;
    for (const sec of sectors) {
      if (count >= 8) break;
      let sumInt = 0;
      for (const c of sec.cells) sumInt += c.intensity;
      const avg = sumInt / Math.max(1, sec.cells.length);
      if (avg < 0.05) continue;
      const flicker = 0.88 + 0.18 * Math.sin(time * 9.5 + count * 2.1) + 0.08 * Math.cos(time * 17.3 + count);
      out[count * 4] = sec.x;
      out[count * 4 + 1] = sec.y + 8;
      out[count * 4 + 2] = sec.z;
      out[count * 4 + 3] = avg * 1.35 * flicker;
      count += 1;
    }
    return { data: out, count };
  }

  /** Returns the nearest active wildfire sector to guide the player's HUD waypoint & drop ring. */
  function getNearestActiveSector(x, z) {
    let best = null;
    let bestD = Infinity;
    for (const sec of sectors) {
      if (sec.contained) continue;
      const d = Math.hypot(sec.x - x, sec.z - z);
      if (d < bestD) {
        bestD = d;
        best = sec;
      }
    }
    return best;
  }

  return {
    sectors,
    dropBlobs,
    update,
    spawnRetardantDrop,
    sampleThermalAt,
    getFireLights,
    getNearestActiveSector,
    getContainment: () => containment,
    getScore: () => totalSuppressedPoints,
    getHitBanner: () => recentHitBanner,
    forceSuppressPercent(targetFrac) {
      for (const sec of sectors) {
        for (let i = 0; i < sec.cells.length; i += 1) {
          if (i / sec.cells.length < targetFrac) {
            sec.cells[i].intensity = 0.02;
            sec.cells[i].steamTimer = 2.5;
          }
        }
      }
      computeContainment();
    },
  };
}
