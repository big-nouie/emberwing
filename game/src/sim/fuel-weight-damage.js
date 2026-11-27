// Fuel burn, 6,100 kg water payload mass dynamics, dynamic stall speed (VS0), and wildfire heat/hull damage.

import { AIRCRAFT, UNITS } from '../missions/campaign-6-sorties.js';
import { clamp } from '../math3d.js';

export function computeMassAndStall(state) {
  const payloadKg = Math.round(state.water * AIRCRAFT.maxWaterMass);
  const totalMass = AIRCRAFT.emptyMass + state.fuel * AIRCRAFT.maxFuelMass + state.water * AIRCRAFT.maxWaterMass;
  const stallBase = AIRCRAFT.stallSpeedClean * (1 - state.flapsPos * 0.22);
  const massRatio = 1 + (state.water * AIRCRAFT.maxWaterMass) / AIRCRAFT.emptyMass;
  const effectiveStallSpeed = stallBase * Math.sqrt(massRatio);
  state.payloadKg = payloadKg;
  state.stallSpeedKts = Math.round(effectiveStallSpeed * UNITS.msToKnots);
  return { totalMass, effectiveStallSpeed };
}

export function stepFuelHeatDamage(state, thermal, dt) {
  const hasFuel = state.fuel > 0.001;
  const targetRpm = hasFuel ? 0.18 + state.throttle * 0.82 : 0.04;
  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 3.4);
  state.propAngle += dt * (4 + state.rpm * 36);

  if (hasFuel && !state.landed) {
    const burn = AIRCRAFT.fuelBurnIdle + (AIRCRAFT.fuelBurnFull - AIRCRAFT.fuelBurnIdle) * state.throttle;
    state.fuel = Math.max(0, state.fuel - burn * dt);
  }

  if (thermal.heat > 0.05) {
    state.heat = clamp(state.heat + thermal.heat * dt * 0.55, 0, 1);
    state.hull = Math.max(0.05, state.hull - thermal.heat * dt * 0.09);
  } else {
    state.heat = Math.max(0, state.heat - dt * 0.35);
  }
  return hasFuel;
}
