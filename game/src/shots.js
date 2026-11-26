// Deterministic showcase scene stager (?shot=cover|cockpit|action|approach).
// Advances the real flight, wildfire, particle, and camera systems cleanly into each
// hero gameplay moment so screenshots are 100% authentic browser WebGL2 renders.

import { CAM_CHASE, CAM_COCKPIT } from './camera.js';
import { RUNWAY, UNITS, WORLD } from './config.js';
import { basisFromEuler, createRng } from './math3d.js';
import { lakeCenterX } from './terrain.js';

/** Pre-warms wildfire smoke columns, glowing flames, and embers across all active sectors. */
function warmWildfires(fireSystem, sortie, particles, seconds = 5.5) {
  const step = 1 / 30;
  let t = 0;
  for (let i = 0; i < seconds / step; i += 1) {
    t += step;
    fireSystem.update(step, t, sortie, particles);
    particles.update(step);
  }
  return t;
}

export function stageShowcaseShot(shotName, { flight, fireSystem, mission, particles, camera }) {
  const sortie = mission.getSortie();
  const rng = createRng(20261126);
  particles.clear();

  let simTime = warmWildfires(fireSystem, sortie, particles, 6.0);

  if (shotName === 'cover') {
    // Shot 1 (Cover): Unobstructed golden-hour chase view — yellow-and-red EW-415 banking cleanly
    // above shimmering Emerald Canyon Lake, with the blazing amber 3D drop rings floating cleanly
    // above and ahead of the wing, roaring Pine Ridge wildfire, smoke columns, and low sunset sun!
    camera.setMode(CAM_CHASE);
    flight.pos = [-18, 128, 168];
    flight.heading = 337 * UNITS.degToRad;
    flight.pitch = 0.02;
    flight.roll = -0.34;
    flight.airspeed = 70;
    flight.throttle = 0.78;
    flight.rpm = 0.84;
    flight.water = 0.94;
    flight.fuel = 0.88;
    flight.gear = 0;
    flight.gearPos = 0;
    flight.flaps = 0;
    flight.flapsPos = 0;
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    flight.vel = [b.forward[0] * 70, b.forward[1] * 70, b.forward[2] * 70];
    flight.verticalSpeed = flight.vel[1];
    flight.altitudeAgl = 128;
    mission.update(0.05, flight, fireSystem);
    camera.snapTo(flight);
    return simTime;
  }

  if (shotName === 'cockpit') {
    // Shot 2 (Cockpit): First-person lit cockpit view with spinning outboard propellers flanking the
    // side windows and the glowing amber 3D target drop ring + Pine Ridge flames centered in the HUD combiner!
    camera.setMode(CAM_COCKPIT);
    flight.pos = [-224, 178, -56];
    flight.heading = 344 * UNITS.degToRad;
    flight.pitch = -0.03;
    flight.roll = -0.14;
    flight.airspeed = 66;
    flight.throttle = 0.76;
    flight.rpm = 0.82;
    flight.water = 0.86;
    flight.fuel = 0.84;
    flight.gear = 0;
    flight.gearPos = 0;
    flight.flaps = 0;
    flight.flapsPos = 0;
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    flight.vel = [b.forward[0] * 66, b.forward[1] * 66, b.forward[2] * 66];
    flight.verticalSpeed = flight.vel[1];
    flight.altitudeAgl = 122;
    mission.update(0.05, flight, fireSystem);
    camera.snapTo(flight);
    return simTime;
  }

  if (shotName === 'action') {
    // Shot 3 (Action Drop): Past the lead-in gate over the golden sunlit rim of Pine Ridge, unleashing
    // a vivid crimson-white aerial retardant waterfall straight down onto the orange flames while Emerald Lake shines below!
    camera.setMode(CAM_CHASE);
    flight.pos = [-286, 136, -342];
    flight.heading = 342 * UNITS.degToRad;
    flight.pitch = 0.035;
    flight.roll = 0.24;
    flight.airspeed = 62;
    flight.throttle = 0.86;
    flight.rpm = 0.88;
    flight.water = 0.56;
    flight.fuel = 0.76;
    flight.dropping = true;
    flight.gear = 0;
    flight.gearPos = 0;
    flight.flaps = 1;
    flight.flapsPos = 1;
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    flight.vel = [b.forward[0] * 62, b.forward[1] * 62, b.forward[2] * 62];
    flight.verticalSpeed = flight.vel[1];
    flight.altitudeAgl = 74;

    // Emit an authentic falling retardant curtain & ground splash cleanly below the fuselage
    const trailStart = [
      flight.pos[0] - b.forward[0] * 48,
      flight.pos[1] - 4,
      flight.pos[2] - b.forward[2] * 48,
    ];
    for (let step = 0; step < 24; step += 1) {
      const f = step / 23;
      const p = [
        trailStart[0] + (flight.pos[0] - trailStart[0]) * f,
        trailStart[1] + (flight.pos[1] - trailStart[1]) * f,
        trailStart[2] + (flight.pos[2] - trailStart[2]) * f,
      ];
      fireSystem.spawnRetardantDrop(p, flight.vel, 0.055, particles, rng);
      fireSystem.update(1 / 30, simTime, sortie, particles);
      particles.update(1 / 30);
      simTime += 1 / 30;
    }
    fireSystem.forceSuppressPercent(0.58);
    mission.update(0.05, flight, fireSystem);
    camera.snapTo(flight);
    return simTime;
  }

  if (shotName === 'approach') {
    // Shot 4 (Runway Approach): Fires 100% contained (clean post-containment white steam on distant ridges),
    // trimmed dead-center on the 4.5 deg glideslope (2 WHITE + 2 RED PAPI lights) with gear & flaps down!
    camera.setMode(CAM_CHASE);
    fireSystem.forceSuppressPercent(1.0);
    particles.clear();
    for (let i = 0; i < 65; i += 1) {
      simTime += 1 / 30;
      fireSystem.update(1 / 30, simTime, sortie, particles);
      particles.update(1 / 30);
    }
    const distFromPapi = 365;
    const gsTan = Math.tan(RUNWAY.glideslopeDeg * UNITS.degToRad);
    flight.pos = [RUNWAY.centerX - 3, RUNWAY.elevation + distFromPapi * gsTan, RUNWAY.papiZ + distFromPapi];
    flight.heading = 0.6 * UNITS.degToRad;
    flight.pitch = -0.04;
    flight.roll = 0.02;
    flight.airspeed = 48;
    flight.throttle = 0.42;
    flight.rpm = 0.52;
    flight.water = 0.12;
    flight.fuel = 0.54;
    flight.gear = 1;
    flight.gearPos = 1;
    flight.flaps = 1;
    flight.flapsPos = 1;
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    flight.vel = [b.forward[0] * 48, -2.4, b.forward[2] * 48];
    flight.verticalSpeed = -2.4;
    flight.altitudeAgl = flight.pos[1] - RUNWAY.elevation;
    mission.update(0.05, flight, fireSystem);
    camera.snapTo(flight);
    return simTime;
  }

  if (shotName === 'scoop') {
    // Bonus helper shot for testing Emerald Lake water-scooping hydroplane spray
    camera.setMode(CAM_CHASE);
    const sz = 160;
    flight.pos = [lakeCenterX(sz), WORLD.waterLevel + 2.4, sz];
    flight.heading = 355 * UNITS.degToRad;
    flight.pitch = 0.03;
    flight.roll = 0.02;
    flight.airspeed = 44;
    flight.throttle = 0.58;
    flight.rpm = 0.65;
    flight.water = 0.46;
    flight.scooping = true;
    flight.waterSprayIntensity = 1.0;
    flight.altitudeAgl = 2.4;
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    flight.vel = [b.forward[0] * 44, 0, b.forward[2] * 44];
    for (let i = 0; i < 35; i += 1) {
      const back = (35 - i) * 1.4;
      const sp = [flight.pos[0] - b.forward[0] * back, 1.8, flight.pos[2] - b.forward[2] * back];
      particles.emitWaterScoopSpray(sp, b.right, b.forward, 1.0, 1 / 30);
      particles.update(1 / 30);
    }
    mission.update(0.05, flight, fireSystem);
    camera.snapTo(flight);
    return simTime;
  }

  return simTime;
}
