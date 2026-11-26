// Pure 3D vector, quaternion, and column-major 4x4 matrix math plus a deterministic PRNG.
// Zero external dependencies; designed for tight per-frame WebGL2 rendering and 6-DOF flight physics.

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapAngleDeg(deg) {
  let a = deg % 360;
  if (a < 0) a += 360;
  return a;
}

export function shortestAngleRad(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Deterministic Mulberry32 PRNG for reproducible terrain, forests, fires, and showcase shots. */
export function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function vec3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function vec3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Length(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vec3Normalize(a) {
  const len = Math.hypot(a[0], a[1], a[2]);
  if (len < 1e-8) return [0, 0, 0];
  return [a[0] / len, a[1] / len, a[2] / len];
}

export function vec3Lerp(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/**
 * Aircraft orientation helper from aviation Euler angles:
 * heading (0 = North/-Z, 90 = East/+X), pitch (+nose up), roll (+right wing down).
 * Local aircraft axes: +X right wing, +Y canopy up, -Z nose forward.
 */
export function basisFromEuler(headingRad, pitchRad, rollRad) {
  const cy = Math.cos(headingRad);
  const sy = Math.sin(headingRad);
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);

  // Forward (-Z in local aircraft space)
  const forward = [sy * cp, sp, -cy * cp];
  // Level right (before roll)
  const levelRight = [cy, 0, sy];
  // Level up (before roll)
  const levelUp = [-sy * sp, cp, cy * sp];

  // Apply roll around forward axis (+roll banks right wing down)
  const right = [
    levelRight[0] * cr - levelUp[0] * sr,
    levelRight[1] * cr - levelUp[1] * sr,
    levelRight[2] * cr - levelUp[2] * sr,
  ];
  const up = [
    levelUp[0] * cr + levelRight[0] * sr,
    levelUp[1] * cr + levelRight[1] * sr,
    levelUp[2] * cr + levelRight[2] * sr,
  ];
  return { forward, right, up };
}

export function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4Perspective(fovYRad, aspect, near, far) {
  const m = new Float32Array(16);
  const f = 1 / Math.tan(fovYRad * 0.5);
  const nf = 1 / (near - far);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

export function mat4LookAt(eye, target, upHint) {
  const z = vec3Normalize(vec3Sub(eye, target));
  const x = vec3Normalize(vec3Cross(upHint, z));
  const y = vec3Cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0]; m[3] = 0;
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1]; m[7] = 0;
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2]; m[11] = 0;
  m[12] = -vec3Dot(x, eye);
  m[13] = -vec3Dot(y, eye);
  m[14] = -vec3Dot(z, eye);
  m[15] = 1;
  return m;
}

export function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    const c = col * 4;
    const b0 = b[c];
    const b1 = b[c + 1];
    const b2 = b[c + 2];
    const b3 = b[c + 3];
    out[c]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function mat4FromBasisAndPos(right, up, forward, pos, scale = 1) {
  const m = new Float32Array(16);
  // Local -Z is forward, so local +Z is -forward
  m[0] = right[0] * scale;    m[1] = right[1] * scale;    m[2] = right[2] * scale;    m[3] = 0;
  m[4] = up[0] * scale;       m[5] = up[1] * scale;       m[6] = up[2] * scale;       m[7] = 0;
  m[8] = -forward[0] * scale; m[9] = -forward[1] * scale; m[10] = -forward[2] * scale; m[11] = 0;
  m[12] = pos[0];             m[13] = pos[1];             m[14] = pos[2];             m[15] = 1;
  return m;
}

export function mat4TranslateRotateScale(pos, yawRad, pitchRad, rollRad, scaleVec) {
  const basis = basisFromEuler(yawRad, pitchRad, rollRad);
  const sx = scaleVec[0];
  const sy = scaleVec[1];
  const sz = scaleVec[2];
  const m = new Float32Array(16);
  m[0] = basis.right[0] * sx;     m[1] = basis.right[1] * sx;     m[2] = basis.right[2] * sx;
  m[4] = basis.up[0] * sy;        m[5] = basis.up[1] * sy;        m[6] = basis.up[2] * sy;
  m[8] = -basis.forward[0] * sz;  m[9] = -basis.forward[1] * sz;  m[10] = -basis.forward[2] * sz;
  m[12] = pos[0];                 m[13] = pos[1];                 m[14] = pos[2];
  m[15] = 1;
  return m;
}

/** Standard 4x4 matrix inversion used to reconstruct sky-dome rays from clip coordinates. */
export function mat4Invert(m) {
  const out = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return mat4Identity();
  det = 1 / det;

  out[0]  = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1]  = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2]  = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3]  = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4]  = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5]  = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6]  = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7]  = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8]  = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9]  = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

/** Project a world 3D coordinate to normalized screen pixels (x, y) and clip-space depth. */
export function projectPoint(worldPos, viewProj, width, height) {
  const x = worldPos[0];
  const y = worldPos[1];
  const z = worldPos[2];
  const cx = viewProj[0] * x + viewProj[4] * y + viewProj[8]  * z + viewProj[12];
  const cy = viewProj[1] * x + viewProj[5] * y + viewProj[9]  * z + viewProj[13];
  const cz = viewProj[2] * x + viewProj[6] * y + viewProj[10] * z + viewProj[14];
  const cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
  if (cw <= 0.05) {
    return { x: -1000, y: -1000, visible: false, depth: cw };
  }
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  const ndcZ = cz / cw;
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (0.5 - ndcY * 0.5) * height,
    visible: ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 1.25 && Math.abs(ndcY) <= 1.25,
    inFrame: ndcZ >= -1 && ndcZ <= 1 && Math.abs(ndcX) <= 0.96 && Math.abs(ndcY) <= 0.94,
    depth: cw,
  };
}
