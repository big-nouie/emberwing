// Amphibious hydroplane lake-scooping intake and pressurized belly-bay retardant salvo discharge.

import { clamp } from '../math3d.js';
import { AIRCRAFT, UNITS, WORLD } from '../missions/campaign-6-sorties.js';
import { isOverWater } from '../world/alpine-terrain.js';

export function stepWaterDrop(s, ctrl, dt, ev) {
  s.dropping = ctrl.drop && s.water > 0.01 && !s.onRunway && !s.scooping;
  if (s.dropping) {
    const vol = Math.min(s.water, AIRCRAFT.dropFlowRate * dt);
    s.water = Math.max(0, s.water - vol); ev.dropVolume = vol; s.dropPulseTimer = 0.25;
  } else s.dropPulseTimer = Math.max(0, s.dropPulseTimer - dt);
}

export function stepLakeScoop(s, dt, ev, onCrash) {
  s.scooping = false;
  s.waterSprayIntensity = Math.max(0, s.waterSprayIntensity - dt * 2.8);
  const hullY = WORLD.waterLevel + 1.85;
  if (!isOverWater(s.pos[0], s.pos[2]) || s.pos[1] > hullY + 2.8) return false;

  const bank = Math.abs(s.roll * UNITS.radToDeg), sink = -s.vel[1];
  const safe = s.gear < 0.5 && bank <= AIRCRAFT.scoopMaxBankDeg && sink <= 5.2 && s.airspeed >= AIRCRAFT.scoopMinSpeed && s.airspeed <= AIRCRAFT.scoopMaxSpeed;

  if (safe) {
    s.scooping = true; s.waterSprayIntensity = 1;
    if (s.pos[1] < hullY) { s.pos[1] = hullY; if (s.vel[1] < 0) s.vel[1] = 0; }
    s.roll *= Math.max(0, 1 - dt * 4.2); s.pitch = clamp(s.pitch, -0.02, 0.22);
    const prev = s.water; s.water = Math.min(1, s.water + AIRCRAFT.scoopFillRate * dt); ev.scoopAmount = s.water - prev;
  } else if (s.pos[1] <= hullY) {
    if (s.gear >= 0.5) onCrash('WATER IMPACT WITH LANDING GEAR DOWN');
    else if (bank > AIRCRAFT.scoopMaxBankDeg) onCrash(`WINGTIP WATER STRIKE — BANK ${Math.round(bank)}°`);
    else if (sink > 5.2) onCrash(`HARD WATER SLAM — SINK RATE ${Math.round(sink * UNITS.msToFpm)} FPM`);
    else { s.pos[1] = hullY; s.vel[1] = Math.max(0, s.vel[1]); s.waterSprayIntensity = 0.45; }
  }
  return true;
}
