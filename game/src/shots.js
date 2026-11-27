// Deterministic showcase scene stager (?shot=cover|cockpit|scoop|approach).

import { CAM_CHASE, CAM_COCKPIT } from './camera.js';
import { basisFromEuler } from './math3d.js';
import { RUNWAY, UNITS, WORLD } from './missions/campaign-6-sorties.js';
import { computeMassAndStall } from './sim/fuel-weight-damage.js';
import { lakeCenterX } from './world/alpine-terrain.js';

function warmWildfires(fireSystem, sortie, particles, seconds = 6.0) {
  let t = 0;
  for (let i = 0; i < seconds * 30; i += 1) { t += 1 / 30; fireSystem.update(1 / 30, t, sortie, particles); particles.update(1 / 30); }
  return t;
}

function applyPose(flight, p) {
  Object.assign(flight, p, { gear: p.gear ?? 0, gearPos: p.gear ?? 0, flaps: p.flaps ?? 0, flapsPos: p.flaps ?? 0 });
  computeMassAndStall(flight);
  const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
  flight.vel = p.vel ?? [b.forward[0] * flight.airspeed, b.forward[1] * flight.airspeed, b.forward[2] * flight.airspeed];
  flight.verticalSpeed = flight.vel[1];
  return b;
}

export function stageShowcaseShot(shotName, { selectSortie, mission, particles, camera }) {
  const idx = shotName === 'cockpit' ? 1 : (shotName === 'scoop' || shotName === 'action' || shotName === 'approach') ? 2 : 0;
  const { flight, fireSystem, sortie } = selectSortie(idx, false);
  camera.setChaseOverride(null);
  particles.clear();
  let simTime = warmWildfires(fireSystem, sortie, particles, 6.0);

  if (shotName === 'cover') {
    mission.setTwilight(0.0); mission.setRadioCallout(''); mission.setLastLandingBadge('');
    camera.setMode(CAM_CHASE);
    camera.setChaseOverride({ lift: 8.4, back: 28.0, targetY: 4.8, side: 0, fov: 56 });
    applyPose(flight, {
      pos: [32, 78, 145], heading: 338 * UNITS.degToRad, pitch: 0.02, roll: -0.18,
      airspeed: 70, throttle: 0.78, rpm: 0.84, water: 0.94, fuel: 0.88, heat: 0.14, gForce: 1.15, aoaDeg: 3.1, altitudeAgl: 78,
    });
  } else if (shotName === 'cockpit') {
    mission.setTwilight(0.0); mission.setRadioCallout('TOWER: WIND 241/12KT · CLEAR DROP ZONE A'); mission.setLastLandingBadge('');
    camera.setMode(CAM_COCKPIT);
    applyPose(flight, {
      pos: [-196, 156, -24], heading: 344 * UNITS.degToRad, pitch: -0.04, roll: -0.14,
      airspeed: 66, throttle: 0.76, rpm: 0.82, water: 0.86, fuel: 0.84, heat: 0.18, gForce: 1.1, aoaDeg: 4.2, altitudeAgl: 122,
    });
  } else if (shotName === 'scoop' || shotName === 'action') {
    mission.setTwilight(0.0); mission.setRadioCallout('OPS: SCOOPING 3,904 KG · WATCH BRIDGE CLEARANCE'); mission.setLastLandingBadge('');
    camera.setMode(CAM_CHASE);
    const sz = 42, b = applyPose(flight, {
      pos: [lakeCenterX(sz) - 6, WORLD.waterLevel + 1.95, sz], heading: 345 * UNITS.degToRad, pitch: 0.03, roll: 0.01,
      airspeed: 45.5, throttle: 0.64, rpm: 0.70, water: 0.64, fuel: 0.82, heat: 0.12, gForce: 1.0,
      scooping: true, waterSprayIntensity: 1.0, altitudeAgl: 1.95,
    });
    flight.vel[1] = 0; flight.verticalSpeed = 0;
    fireSystem.forceSuppressPercent(0.42);
    for (let i = 0; i < 28; i += 1) {
      const back = (28 - i) * 1.4;
      particles.emitWaterScoopSpray([flight.pos[0] - b.forward[0] * back, 1.4, flight.pos[2] - b.forward[2] * back], b.right, b.forward, 1.0, 1 / 30);
      particles.update(1 / 30);
    }
  } else if (shotName === 'approach') {
    mission.setTwilight(1.0); mission.setRadioCallout('');
    mission.setLastLandingBadge('SORTIE 3/6 · LAST LDG -132 FPM (GRADE S) · FUEL 54%');
    camera.setMode(CAM_CHASE);
    fireSystem.forceSuppressPercent(1.0);
    particles.clear();
    for (let i = 0; i < 65; i += 1) { simTime += 1 / 30; fireSystem.update(1 / 30, simTime, sortie, particles); particles.update(1 / 30); }
    const dist = 365, y = RUNWAY.elevation + dist * Math.tan(RUNWAY.glideslopeDeg * UNITS.degToRad);
    const b = applyPose(flight, {
      pos: [RUNWAY.centerX - 3, y, RUNWAY.papiZ + dist], heading: 0.6 * UNITS.degToRad, pitch: -0.04, roll: 0.02,
      airspeed: 48, throttle: 0.42, rpm: 0.52, water: 0.12, fuel: 0.54, heat: 0.06, gear: 1, flaps: 1, gForce: 1.0, altitudeAgl: y - RUNWAY.elevation,
    });
    flight.vel = [b.forward[0] * 48, -2.4, b.forward[2] * 48]; flight.verticalSpeed = -2.4;
  }

  mission.update(0.05, flight, fireSystem);
  camera.snapTo(flight);
  return { simTime, flight, fireSystem };
}
