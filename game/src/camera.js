// Dual flight camera controller: spring-damped dynamic chase camera and first-person cockpit eye.

import { basisFromEuler, clamp, mat4Invert, mat4LookAt, mat4Multiply, mat4Perspective, vec3Add, vec3Cross, vec3Lerp, vec3Normalize, vec3Scale, vec3Sub } from './math3d.js';
import { WORLD } from './missions/campaign-6-sorties.js';
import { getTerrainHeight } from './world/alpine-terrain.js';

export const CAM_CHASE = 'chase', CAM_COCKPIT = 'cockpit';

export function createCamera() {
  let mode = CAM_CHASE, eye = [0, 150, 350], target = [0, 145, 300], upVec = [0, 1, 0], fov = 58, init = false, ov = null;

  function snapTo(fl) {
    const b = basisFromEuler(fl.heading, fl.pitch, fl.roll);
    if (mode === CAM_COCKPIT) {
      eye = [0, 1, 2].map((i) => fl.pos[i] + b.forward[i] * 1.45 + b.up[i] * 2.18);
      target = vec3Add(eye, vec3Scale(b.forward, 140)); upVec = b.up; fov = 68;
    } else {
      const lift = ov?.lift ?? 7.2, back = ov?.back ?? 27.2, ty = ov?.targetY ?? 1.4, sd = ov?.side ?? 0;
      eye = [
        fl.pos[0] - b.forward[0] * back + b.right[0] * sd + b.up[0] * lift * 0.25,
        fl.pos[1] - b.forward[1] * back + lift,
        fl.pos[2] - b.forward[2] * back + b.right[2] * sd + b.up[2] * lift * 0.25,
      ];
      target = [fl.pos[0] + b.forward[0] * 48, fl.pos[1] + b.forward[1] * 48 + ty, fl.pos[2] + b.forward[2] * 48];
      upVec = [b.up[0] * 0.22, 1, b.up[2] * 0.22]; fov = ov?.fov ?? 57;
    }
    init = true;
  }

  function update(fl, dt, time, aspect) {
    if (!init) snapTo(fl);
    const b = basisFromEuler(fl.heading, fl.pitch, fl.roll);
    const sh = fl.turbulence * (mode === CAM_COCKPIT ? 0.08 : 0.28), sx = Math.sin(time * 31.4) * sh, sy = Math.cos(time * 27.9) * sh;

    if (mode === CAM_COCKPIT) {
      eye = [0, 1, 2].map((i) => fl.pos[i] + b.forward[i] * 1.45 + b.up[i] * (2.18 + sy * 0.3) + b.right[i] * sx * 0.3);
      target = vec3Add(eye, vec3Scale(b.forward, 160)); upVec = b.up; fov += (68 - fov) * Math.min(1, dt * 8);
    } else {
      const back = (ov?.back ?? 26.8) + clamp((fl.airspeed - 55) * 0.09, -2.5, 4.5), lift = ov?.lift ?? 7.2, ty = ov?.targetY ?? 1.5;
      const slide = (ov?.side ?? 0) - Math.sin(fl.roll) * 4.2;
      const dEye = [
        fl.pos[0] - b.forward[0] * back + b.right[0] * slide + sx,
        fl.pos[1] - b.forward[1] * back + lift + sy,
        fl.pos[2] - b.forward[2] * back + b.right[2] * slide,
      ];
      const floorY = Math.max(WORLD.waterLevel, getTerrainHeight(dEye[0], dEye[2])) + 3.2;
      if (dEye[1] < floorY) dEye[1] = floorY;
      const dTgt = [fl.pos[0] + b.forward[0] * 48, fl.pos[1] + b.forward[1] * 48 + ty, fl.pos[2] + b.forward[2] * 48];
      const sm = 1 - Math.exp(-dt * 8.2);
      eye = vec3Lerp(eye, dEye, sm);
      target = vec3Lerp(target, dTgt, 1 - Math.exp(-dt * 11.5));
      upVec = vec3Normalize(vec3Lerp(upVec, vec3Normalize([b.up[0] * 0.22, 1, b.up[2] * 0.22]), sm));
      fov += ((ov?.fov ?? (56 + clamp((fl.airspeed - 55) * 0.14, -3, 8))) - fov) * Math.min(1, dt * 5);
    }
    const view = mat4LookAt(eye, target, upVec), proj = mat4Perspective((fov * Math.PI) / 180, aspect, mode === CAM_COCKPIT ? 0.65 : 1, 5600);
    const viewProj = mat4Multiply(proj, view), forward = vec3Normalize(vec3Sub(target, eye)), right = vec3Normalize(vec3Cross(forward, upVec));
    return { mode, eye, target, forward, right, up: vec3Cross(right, forward), fovDeg: fov, view, proj, viewProj, invViewProj: mat4Invert(viewProj) };
  }

  return {
    getMode: () => mode, setMode: (m) => { mode = m === CAM_COCKPIT ? CAM_COCKPIT : CAM_CHASE; },
    toggleMode: () => (mode = mode === CAM_CHASE ? CAM_COCKPIT : CAM_CHASE),
    setChaseOverride: (o) => { ov = o; }, snapTo, update,
  };
}
