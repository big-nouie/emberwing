// Decoupled 60 Hz fixed-timestep simulation orchestrator: aerodynamics, wind/thermals,
// fuel/payload mass, water scooping/salvos, landing grading, and hands-off trim assist.

import { basisFromEuler, clamp, shortestAngleRad } from '../math3d.js';
import { WORLD } from '../missions/campaign-6-sorties.js';
import { stepAerodynamics } from './aerodynamics-stall.js';
import { stepFuelHeatDamage } from './fuel-weight-damage.js';
import { stepLandingAndCollision, triggerCrash } from './landing-crash-physics.js';
import { stepLakeScoop, stepWaterDrop } from './water-scoop-drop.js';
import { sampleWindAndTurbulence } from './wind-turbulence.js';

export function stepFlightPhysics(s, ctrl, sortie, fire, dt) {
  const ev = { dropVolume: 0, scoopAmount: 0, justLanded: false, justCrashed: false, touchdownChirp: false };
  if (s.crashed) {
    const d = Math.max(0, 1 - dt * 2.5);
    s.vel[0] *= d; s.vel[1] = 0; s.vel[2] *= d; s.rpm = Math.max(0, s.rpm - dt * 0.9);
    s.propAngle += dt * s.rpm * 26; s.dropping = false; s.scooping = false;
    return ev;
  }
  s.throttle = clamp(s.throttle + ctrl.throttleDelta * dt * 0.72, 0, 1);
  if (ctrl.throttleSet !== null) s.throttle = clamp(ctrl.throttleSet, 0, 1);
  if (ctrl.toggleFlaps) s.flaps = s.flaps > 0.5 ? 0 : 1;
  if (ctrl.toggleGear) s.gear = s.gear > 0.5 ? 0 : 1;
  s.brakes = ctrl.brakes;
  s.flapsPos += (s.flaps - s.flapsPos) * Math.min(1, dt * 3.5);
  s.gearPos += (s.gear - s.gearPos) * Math.min(1, dt * 3.2);

  const env = sampleWindAndTurbulence(s, sortie, fire);
  const hasFuel = stepFuelHeatDamage(s, env.thermal, dt);
  stepAerodynamics(s, ctrl, env, hasFuel, dt);
  stepWaterDrop(s, ctrl, dt, ev);
  if (!stepLakeScoop(s, dt, ev, (why) => triggerCrash(s, why, ev)) && !s.crashed) stepLandingAndCollision(s, dt, ev);
  return ev;
}

export function applyHandsOffTrim(ctrl, fl, mission) {
  if (ctrl.hasPlayerInteracted) return ctrl;
  const wp = mission.getWaypoint();
  const tHdg = wp ? Math.atan2(wp.pos[0] - fl.pos[0], -(wp.pos[2] - fl.pos[2])) : fl.heading;
  const tAlt = wp ? Math.max(125, wp.pos[1] + 24) : 148;
  const wantR = clamp(shortestAngleRad(fl.heading, tHdg) * 0.9, -0.42, 0.42);
  const wantP = clamp((tAlt - fl.pos[1]) * 0.004, -0.14, 0.18);
  return { ...ctrl, roll: clamp((wantR - fl.roll) * 2.2, -1, 1), pitch: clamp((wantP - fl.pitch) * 2.4, -1, 1), throttleSet: 0.74 };
}

export function createFixedStepLoop() {
  let acc = 0;
  function advance(dtFrame, ctx) {
    acc += Math.min(0.05, dtFrame);
    let ctrl = ctx.controls;
    const sortie = ctx.mission.getSortie();
    while (acc >= WORLD.simStep) {
      const ev = stepFlightPhysics(ctx.flight, applyHandsOffTrim(ctrl, ctx.flight, ctx.mission), sortie, ctx.fireSystem, WORLD.simStep);
      if (ev.dropVolume > 0) ctx.fireSystem.spawnRetardantDrop(ctx.flight.pos, ctx.flight.vel, ev.dropVolume, ctx.particles, ctx.dropRng);
      if (ctx.flight.waterSprayIntensity > 0.05) {
        const b = basisFromEuler(ctx.flight.heading, ctx.flight.pitch, ctx.flight.roll);
        ctx.particles.emitWaterScoopSpray(ctx.flight.pos, b.right, b.forward, ctx.flight.waterSprayIntensity, WORLD.simStep);
      }
      ctx.fireSystem.update(WORLD.simStep, ctx.simTime, sortie, ctx.particles);
      ctx.particles.update(WORLD.simStep);
      ctx.mission.update(WORLD.simStep, ctx.flight, ctx.fireSystem);
      ctx.audio.update(ctx.flight, ev, WORLD.simStep);
      ctrl = { ...ctrl, toggleFlaps: false, toggleGear: false };
      ctx.simTime += WORLD.simStep; acc -= WORLD.simStep;
    }
    return ctx.simTime;
  }
  return { reset: () => { acc = 0; }, advance };
}
