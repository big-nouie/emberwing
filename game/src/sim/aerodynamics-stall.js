// 6-DOF aerodynamic forces: angle of attack, lift/drag/flaps/gear polar, stall curve, and G-load.

import { basisFromEuler, clamp, vec3Dot, vec3Length } from '../math3d.js';
import { AIRCRAFT, UNITS, WORLD } from '../missions/campaign-6-sorties.js';
import { getTerrainHeight } from '../world/alpine-terrain.js';
import { computeMassAndStall } from './fuel-weight-damage.js';

export function createFlightState(sortie) {
  const h = sortie.spawn.headingDeg * UNITS.degToRad, sp = sortie.spawn.speed;
  const s = {
    pos: [sortie.spawn.x, sortie.spawn.y, sortie.spawn.z], vel: [Math.sin(h) * sp, 0, -Math.cos(h) * sp],
    heading: h, pitch: 0.02, roll: 0, pitchRate: 0, rollRate: 0, yawRate: 0,
    throttle: 0.74, rpm: 0.74, propAngle: 0, flaps: 0, flapsPos: 0, gear: 0, gearPos: 0, brakes: false,
    fuel: sortie.startFuel, water: sortie.startWater, hull: 1, heat: 0,
    airspeed: sp, groundSpeed: sp, verticalSpeed: 0, altitudeAgl: 120, aoaDeg: 2.5, gForce: 1,
    payloadKg: 0, stallSpeedKts: 72, stalling: false, scooping: false, dropping: false, onRunway: false,
    landed: false, crashed: false, crashReason: '', landingGrade: null,
    aileronCmd: 0, elevatorCmd: 0, rudderCmd: 0, turbulence: 0, waterSprayIntensity: 0, dropPulseTimer: 0, touchdownReport: null,
  };
  computeMassAndStall(s);
  return s;
}

export function stepAerodynamics(s, ctrl, env, hasFuel, dt) {
  const rx = s.vel[0] - env.windX, ry = s.vel[1] - env.windY, rz = s.vel[2] - env.windZ;
  const spd = Math.hypot(rx, ry, rz);
  s.airspeed = spd; s.groundSpeed = Math.hypot(s.vel[0], s.vel[2]); s.verticalSpeed = s.vel[1];

  const auth = clamp((spd - 12) / 36, 0.24, 1.12);
  s.aileronCmd = ctrl.roll; s.elevatorCmd = ctrl.pitch; s.rudderCmd = ctrl.yaw;
  s.rollRate += (ctrl.roll * AIRCRAFT.rollRate * auth + env.buffRoll - s.rollRate) * Math.min(1, dt * 6.5);
  s.pitchRate += (ctrl.pitch * AIRCRAFT.pitchRate * auth + env.buffPitch - s.pitchRate) * Math.min(1, dt * 5.8);
  s.yawRate += (ctrl.yaw * AIRCRAFT.yawRate * auth - s.yawRate) * Math.min(1, dt * 5.2);

  const bankTurn = !s.onRunway ? Math.sin(s.roll) * (WORLD.gravity / Math.max(32, spd)) * 1.18 : 0;
  const rollStab = Math.abs(ctrl.roll) < 0.05 && Math.abs(s.roll) < 0.35 ? -s.roll * 0.28 : 0;
  s.roll = clamp(s.roll + (s.rollRate + rollStab) * dt, -1.28, 1.28);
  s.pitch = clamp(s.pitch + s.pitchRate * dt, -0.78, 0.72);
  s.heading = ((s.heading + (bankTurn + s.yawRate) * dt) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

  const b = basisFromEuler(s.heading, s.pitch, s.roll), rv = [rx, ry, rz];
  const vF = vec3Dot(rv, b.forward), vU = vec3Dot(rv, b.up), vR = vec3Dot(rv, b.right);
  const aoa = Math.atan2(-vU, Math.max(8, vF));
  s.aoaDeg = clamp(aoa * UNITS.radToDeg, -22, 32);

  const { totalMass, effectiveStallSpeed } = computeMassAndStall(s);
  s.stalling = !s.onRunway && !s.scooping && (spd < effectiveStallSpeed || s.aoaDeg > 17.5);
  if (s.stalling) s.pitch = clamp(s.pitch - dt * 0.42, -0.78, 0.72);

  const q = 0.5 * 1.14 * Math.exp(-Math.max(0, s.pos[1]) / 9200) * spd * spd;
  let cl = 0.28 + aoa * 4.4 + s.flapsPos * 0.48;
  if (s.aoaDeg > 16) cl *= clamp(1 - ((s.aoaDeg - 16) / 14) * 0.58, 0.35, 1);
  cl = clamp(cl, -0.8, 1.95);

  const gy = Math.max(0, getTerrainHeight(s.pos[0], s.pos[2]));
  s.altitudeAgl = Math.max(0, s.pos[1] - gy);
  const lift = q * AIRCRAFT.wingArea * cl * (1 + 0.16 * clamp(1 - s.altitudeAgl / 16, 0, 1));
  const cd = 0.032 + s.flapsPos * 0.042 + s.gearPos * 0.022 + (s.scooping ? 0.055 : 0) + cl * cl * 0.048;
  const drag = q * AIRCRAFT.wingArea * cd;
  const thr = hasFuel ? AIRCRAFT.maxThrust * s.rpm * (1.08 - clamp(spd / 140, 0, 0.42)) : 0;

  const ad = spd > 0.5 ? [rx / spd, ry / spd, rz / spd] : b.forward;
  const sideK = vR * totalMass * (s.onRunway ? 7.5 : 2.35 + s.flapsPos * 0.45) * 0.65;
  s.vel[0] += ((b.forward[0] * thr + b.up[0] * lift - ad[0] * drag - b.right[0] * sideK) / totalMass) * dt;
  s.vel[1] += ((b.forward[1] * thr + b.up[1] * lift - ad[1] * drag - b.right[1] * sideK) / totalMass - WORLD.gravity) * dt;
  s.vel[2] += ((b.forward[2] * thr + b.up[2] * lift - ad[2] * drag - b.right[2] * sideK) / totalMass) * dt;

  const vMag = vec3Length(s.vel);
  if (vMag > AIRCRAFT.maxSpeed) { const k = AIRCRAFT.maxSpeed / vMag; s.vel[0] *= k; s.vel[1] *= k; s.vel[2] *= k; }

  s.gForce = clamp(lift / (totalMass * WORLD.gravity), -1.2, 4.2);
  s.pos[0] += s.vel[0] * dt; s.pos[1] += s.vel[1] * dt; s.pos[2] += s.vel[2] * dt;
  const lim = WORLD.halfSize - 220;
  if (Math.abs(s.pos[0]) > lim) { s.pos[0] = clamp(s.pos[0], -lim, lim); s.vel[0] *= -0.4; }
  if (Math.abs(s.pos[2]) > lim) { s.pos[2] = clamp(s.pos[2], -lim, lim); s.vel[2] *= -0.4; }
  if (s.pos[1] > 760) { s.pos[1] = 760; s.vel[1] = Math.min(0, s.vel[1]); }
}
