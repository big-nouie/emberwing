// Pure 3D vector, Euler basis, 4x4 matrix math, projection, and Mulberry32 PRNG.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngleDeg = (d) => { const a = d % 360; return a < 0 ? a + 360 : a; };
export function shortestAngleRad(from, to) {
  let d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

export function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const vec3Add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vec3Sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vec3Scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const vec3Dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vec3Length = (a) => Math.hypot(a[0], a[1], a[2]);
export const vec3Lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const vec3Cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const vec3Normalize = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l < 1e-8 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l]; };

/** Aviation Euler basis: heading (0=North/-Z, 90=East/+X), pitch (+up), roll (+right wing down). */
export function basisFromEuler(hdg, pitch, roll) {
  const cy = Math.cos(hdg), sy = Math.sin(hdg), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const lr = [cy, 0, sy], lu = [-sy * sp, cp, cy * sp];
  return {
    forward: [sy * cp, sp, -cy * cp],
    right: [lr[0] * cr - lu[0] * sr, lr[1] * cr - lu[1] * sr, lr[2] * cr - lu[2] * sr],
    up: [lu[0] * cr + lr[0] * sr, lu[1] * cr + lr[1] * sr, lu[2] * cr + lr[2] * sr],
  };
}

export const mat4Identity = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mat4Perspective(fovY, asp, near, far) {
  const m = new Float32Array(16), f = 1 / Math.tan(fovY * 0.5), nf = 1 / (near - far);
  m[0] = f / asp; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
  return m;
}

export function mat4LookAt(eye, tgt, up) {
  const z = vec3Normalize(vec3Sub(eye, tgt)), x = vec3Normalize(vec3Cross(up, z)), y = vec3Cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -vec3Dot(x, eye), -vec3Dot(y, eye), -vec3Dot(z, eye), 1]);
}

export function mat4Multiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 16; c += 4) {
    const b0 = b[c], b1 = b[c + 1], b2 = b[c + 2], b3 = b[c + 3];
    o[c] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

export const mat4FromBasisAndPos = (r, u, f, p, s = 1) => new Float32Array([
  r[0] * s, r[1] * s, r[2] * s, 0, u[0] * s, u[1] * s, u[2] * s, 0, -f[0] * s, -f[1] * s, -f[2] * s, 0, p[0], p[1], p[2], 1,
]);

export function mat4TranslateRotateScale(p, yaw, pitch, roll, s) {
  const b = basisFromEuler(yaw, pitch, roll);
  return new Float32Array([
    b.right[0] * s[0], b.right[1] * s[0], b.right[2] * s[0], 0, b.up[0] * s[1], b.up[1] * s[1], b.up[2] * s[1], 0,
    -b.forward[0] * s[2], -b.forward[1] * s[2], -b.forward[2] * s[2], 0, p[0], p[1], p[2], 1,
  ]);
}

export function mat4Invert(m) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return mat4Identity();
  det = 1 / det;
  return new Float32Array([
    (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ]);
}

export function projectPoint(p, vp, w, h) {
  const [x, y, z] = p;
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12], cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14], cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (cw <= 0.05) return { x: -1000, y: -1000, visible: false, inFrame: false, depth: cw };
  const nx = cx / cw, ny = cy / cw, nz = cz / cw;
  return { x: (nx * 0.5 + 0.5) * w, y: (0.5 - ny * 0.5) * h, visible: nz >= -1 && nz <= 1 && Math.abs(nx) <= 1.25 && Math.abs(ny) <= 1.25, inFrame: nz >= -1 && nz <= 1 && Math.abs(nx) <= 0.96 && Math.abs(ny) <= 0.94, depth: cw };
}
