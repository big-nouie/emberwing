// Runway 36 touchdown evaluation, rollout braking, S/A/B/C landing grading, and terrain crash diagnostics.

import { clamp, shortestAngleRad, wrapAngleDeg } from '../math3d.js';
import { RUNWAY, UNITS } from '../missions/campaign-6-sorties.js';
import { getTerrainHeight, isOnRunway } from '../world/alpine-terrain.js';

export function triggerCrash(s, reason, ev) {
  s.crashed = true; s.hull = 0; s.crashReason = reason; s.vel[1] = 0; s.dropping = false; s.scooping = false; ev.justCrashed = true;
}

export function gradeTouchdown(rep, gearDown) {
  let sc = 100 - (gearDown ? 0 : 35) - clamp((rep.fpm - 180) * 0.08, 0, 32) - clamp((rep.centerlineErr - 3) * 1.6, 0, 26) - clamp((rep.alignErr - 4) * 1.8, 0, 22);
  return {
    grade: sc >= 88 ? 'S' : sc >= 74 ? 'A' : sc >= 58 ? 'B' : 'C',
    score: Math.round(clamp(sc, 20, 100)), fpm: rep.fpm,
    centerlineErr: Number(rep.centerlineErr.toFixed(1)), alignErr: Number(rep.alignErr.toFixed(1)),
  };
}

export function stepLandingAndCollision(s, dt, ev) {
  const gy = getTerrainHeight(s.pos[0], s.pos[2]), bank = Math.abs(s.roll * UNITS.radToDeg), sink = -s.vel[1];

  if (isOnRunway(s.pos[0], s.pos[2]) && s.pos[1] <= RUNWAY.elevation + 2.65) {
    if (!s.onRunway) {
      if (s.gear < 0.5) {
        if (sink > 4.2) { triggerCrash(s, 'GEAR-UP HARD RUNWAY IMPACT', ev); return; }
        s.hull = Math.max(0.25, s.hull - 0.35); s.onRunway = true; ev.touchdownChirp = true;
      } else if (sink > 6.2 || bank > 18) {
        triggerCrash(s, sink > 6.2 ? `HARD TOUCHDOWN — SINK RATE ${Math.round(sink * UNITS.msToFpm)} FPM` : `WING STRIKE ON LANDING — BANK ${Math.round(bank)}°`, ev);
        return;
      } else {
        s.onRunway = true; ev.touchdownChirp = true;
        const h = wrapAngleDeg(s.heading * UNITS.radToDeg) * UNITS.degToRad;
        s.touchdownReport = {
          fpm: Math.max(30, Math.round(sink * UNITS.msToFpm)),
          centerlineErr: Math.abs(s.pos[0] - RUNWAY.centerX),
          alignErr: Math.min(Math.abs(shortestAngleRad(h, 0) * UNITS.radToDeg), Math.abs(shortestAngleRad(h, Math.PI) * UNITS.radToDeg)),
        };
      }
    }
    if (s.onRunway && !s.crashed) {
      s.pos[1] = RUNWAY.elevation + 2.45; if (s.vel[1] < 0) s.vel[1] = 0;
      s.roll *= Math.max(0, 1 - dt * 8); s.pitch = clamp(s.pitch * Math.max(0, 1 - dt * 4.5), -0.02, 0.24);
      const decel = (s.brakes || s.throttle < 0.18) ? 14.5 : 3.2, hz = Math.hypot(s.vel[0], s.vel[2]);
      if (hz > 0.2) { const r = Math.max(0, hz - decel * dt) / hz; s.vel[0] *= r; s.vel[2] *= r; }
      if (s.throttle > 0.65 && hz > 34 && s.pitch > 0.08) { s.onRunway = false; s.landed = false; }
      if (hz < 13.5 && !s.landed && s.touchdownReport) {
        s.landed = true; s.fuel = 1; s.hull = Math.min(1, s.hull + 0.35);
        s.landingGrade = gradeTouchdown(s.touchdownReport, s.gear >= 0.5); ev.justLanded = true;
      }
    }
    return;
  }

  s.onRunway = false;
  if (s.pos[1] <= gy + 2.2) triggerCrash(s, s.stalling ? 'STALL IMPACT ON CANYON SLOPE' : 'TERRAIN COLLISION — WATCH CANYON RIDGE CLEARANCE', ev);
}
