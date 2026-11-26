// Dual flight camera controller for EmberWing:
// - 'chase' (default): spring-damped dynamic third-person framing that never fights the pilot,
//   keeping the yellow-and-red amphibious plane bold in frame with unobstructed horizon/targets.
// - 'cockpit': authentic pilot's eye view looking over the nose cowling & twin spinning propellers.

import { WORLD } from './config.js';
import { basisFromEuler, clamp, mat4Invert, mat4LookAt, mat4Multiply, mat4Perspective, vec3Add, vec3Cross, vec3Lerp, vec3Normalize, vec3Scale, vec3Sub } from './math3d.js';
import { getTerrainHeight } from './terrain.js';

export const CAM_CHASE = 'chase';
export const CAM_COCKPIT = 'cockpit';

export function createCamera() {
  let mode = CAM_CHASE;
  let eye = [0, 150, 350];
  let target = [0, 145, 300];
  let upVec = [0, 1, 0];
  let fovDeg = 58;
  let initialized = false;

  function setMode(nextMode) {
    mode = nextMode === CAM_COCKPIT ? CAM_COCKPIT : CAM_CHASE;
  }

  function toggleMode() {
    mode = mode === CAM_CHASE ? CAM_COCKPIT : CAM_CHASE;
    return mode;
  }

  function snapTo(flight) {
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    if (mode === CAM_COCKPIT) {
      eye = [
        flight.pos[0] + b.forward[0] * 1.45 + b.up[0] * 2.18,
        flight.pos[1] + b.forward[1] * 1.45 + b.up[1] * 2.18,
        flight.pos[2] + b.forward[2] * 1.45 + b.up[2] * 2.18,
      ];
      target = vec3Add(eye, vec3Scale(b.forward, 140));
      upVec = b.up;
      fovDeg = 68;
    } else {
      const back = 27.5;
      const lift = 6.8;
      eye = [
        flight.pos[0] - b.forward[0] * back + b.up[0] * lift * 0.45,
        flight.pos[1] - b.forward[1] * back + lift * 0.72,
        flight.pos[2] - b.forward[2] * back + b.up[2] * lift * 0.45,
      ];
      target = [
        flight.pos[0] + b.forward[0] * 42,
        flight.pos[1] + b.forward[1] * 42 + 1.4,
        flight.pos[2] + b.forward[2] * 42,
      ];
      upVec = [b.up[0] * 0.25, 1, b.up[2] * 0.25];
      fovDeg = 57;
    }
    initialized = true;
  }

  function update(flight, dt, time, aspect) {
    if (!initialized) snapTo(flight);
    const b = basisFromEuler(flight.heading, flight.pitch, flight.roll);

    // Subtle procedural shake from wildfire turbulence, lake scooping, or stall buffet
    const shakeAmp = flight.turbulence * (mode === CAM_COCKPIT ? 0.08 : 0.28);
    const sx = Math.sin(time * 31.4) * shakeAmp;
    const sy = Math.cos(time * 27.9) * shakeAmp;

    if (mode === CAM_COCKPIT) {
      // Pilot's eye positioned cleanly inside forward cockpit looking between twin spinning outboard props
      eye = [
        flight.pos[0] + b.forward[0] * 1.45 + b.up[0] * (2.18 + sy * 0.3) + b.right[0] * sx * 0.3,
        flight.pos[1] + b.forward[1] * 1.45 + b.up[1] * (2.18 + sy * 0.3) + b.right[1] * sx * 0.3,
        flight.pos[2] + b.forward[2] * 1.45 + b.up[2] * (2.18 + sy * 0.3) + b.right[2] * sx * 0.3,
      ];
      target = vec3Add(eye, vec3Scale(b.forward, 160));
      upVec = b.up;
      fovDeg += (68 - fovDeg) * Math.min(1, dt * 8);
    } else {
      // Dynamic chase camera: subtle speed pull-back, gentle bank framing, never clips below terrain
      const speedExtra = clamp((flight.airspeed - 55) * 0.09, -2.5, 4.5);
      const back = 26.8 + speedExtra;
      const lift = 6.8;
      // Slight lateral offset into turn so the yellow/red wing silhouette gleams against canyon
      const bankSlide = -Math.sin(flight.roll) * 4.2;

      const desiredEye = [
        flight.pos[0] - b.forward[0] * back + b.right[0] * bankSlide + sx,
        flight.pos[1] - b.forward[1] * back + lift + sy,
        flight.pos[2] - b.forward[2] * back + b.right[2] * bankSlide,
      ];
      const floorY = Math.max(WORLD.waterLevel, getTerrainHeight(desiredEye[0], desiredEye[2])) + 3.2;
      if (desiredEye[1] < floorY) desiredEye[1] = floorY;

      const desiredTarget = [
        flight.pos[0] + b.forward[0] * 48,
        flight.pos[1] + b.forward[1] * 48 + 1.5,
        flight.pos[2] + b.forward[2] * 48,
      ];
      const desiredUp = vec3Normalize([b.up[0] * 0.22, 1.0, b.up[2] * 0.22]);

      const smooth = 1 - Math.exp(-dt * 8.2);
      eye = vec3Lerp(eye, desiredEye, smooth);
      target = vec3Lerp(target, desiredTarget, 1 - Math.exp(-dt * 11.5));
      upVec = vec3Normalize(vec3Lerp(upVec, desiredUp, smooth));

      const desiredFov = 56 + clamp((flight.airspeed - 55) * 0.14, -3, 8);
      fovDeg += (desiredFov - fovDeg) * Math.min(1, dt * 5);
    }

    const view = mat4LookAt(eye, target, upVec);
    const proj = mat4Perspective((fovDeg * Math.PI) / 180, aspect, mode === CAM_COCKPIT ? 0.65 : 1.0, 5600);
    const viewProj = mat4Multiply(proj, view);
    const invViewProj = mat4Invert(viewProj);

    // Camera right & up vectors extracted for GPU particle billboarding
    const forward = vec3Normalize(vec3Sub(target, eye));
    const right = vec3Normalize(vec3Cross(forward, upVec));
    const up = vec3Cross(right, forward);

    return {
      mode,
      eye,
      target,
      forward,
      right,
      up,
      fovDeg,
      view,
      proj,
      viewProj,
      invViewProj,
    };
  }

  return {
    getMode: () => mode,
    setMode,
    toggleMode,
    snapTo,
    update,
  };
}
