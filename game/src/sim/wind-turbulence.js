// Canyon crosswind altitude profile and wildfire thermal updraft/buffeting sampler.

import { clamp } from '../math3d.js';

export function sampleWindAndTurbulence(state, sortie, fireSystem) {
  const thermal = fireSystem.sampleThermalAt(state.pos[0], state.pos[1], state.pos[2]);
  const altScale = 0.72 + clamp(state.pos[1] / 260, 0, 0.55);
  const windX = sortie.windX * altScale;
  const windZ = sortie.windZ * altScale;
  const windY = thermal.updraft;

  state.turbulence = clamp(
    thermal.turbulence + (state.scooping ? 0.35 : 0) + (state.stalling ? 0.45 : 0),
    0, 1.5
  );
  const buffRoll = thermal.turbulence * Math.sin(state.propAngle * 0.27) * 0.22;
  const buffPitch = thermal.turbulence * Math.cos(state.propAngle * 0.21) * 0.14;

  return { windX, windY, windZ, thermal, buffRoll, buffPitch };
}
