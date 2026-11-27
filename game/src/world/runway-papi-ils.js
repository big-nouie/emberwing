// Mountain Runway 36 tarmac, painted markings, firefighting hangar, control tower,
// 4-box PAPI glideslope evaluator (4.5 deg nominal), and perimeter/threshold/rabbit beacons.

import { RUNWAY, UNITS } from '../missions/campaign-6-sorties.js';

function pushBox(o, cx, cy, cz, sx, sy, sz, col, em = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const faces = [
    [[0, 1, 0], [[-hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz]]],
    [[0, -1, 0], [[-hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz]]],
    [[1, 0, 0], [[hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz], [hx, -hy, hz]]],
    [[-1, 0, 0], [[-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz], [-hx, -hy, -hz]]],
    [[0, 0, 1], [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]]],
    [[0, 0, -1], [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]]],
  ];
  for (const [n, vs] of faces) {
    const b = o.p.length / 3;
    for (const v of vs) { o.p.push(cx + v[0], cy + v[1], cz + v[2]); o.n.push(n[0], n[1], n[2]); o.c.push(col[0], col[1], col[2], em); }
    o.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
}

export function evaluatePapi(pos) {
  const dz = pos[2] - RUNWAY.papiZ;
  if (dz <= 8) return { active: false, lights: ['red', 'red', 'red', 'red'], angleDeg: 0 };
  const angleDeg = Math.atan2(pos[1] - RUNWAY.elevation, dz) * UNITS.radToDeg;
  return { active: true, lights: [5.3, 4.8, 4.2, 3.7].map((t) => (angleDeg >= t ? 'white' : 'red')), angleDeg };
}

export function buildAirstripMesh() {
  const o = { p: [], n: [], c: [], i: [] }, { centerX: cx, centerZ: cz, elevation: y, width: w, length: len } = RUNWAY, sy = y + 0.45;
  pushBox(o, cx, y + 0.12, cz, w + 10, 0.24, len + 20, [0.22, 0.23, 0.25]);
  pushBox(o, cx, y + 0.28, cz, w, 0.24, len, [0.14, 0.15, 0.17]);
  pushBox(o, cx - w * 0.5 + 1.4, sy, cz, 1.1, 0.08, len - 12, [0.92, 0.93, 0.90], 0.12);
  pushBox(o, cx + w * 0.5 - 1.4, sy, cz, 1.1, 0.08, len - 12, [0.92, 0.93, 0.90], 0.12);
  for (const dir of [-1, 1]) {
    const tz = cz + dir * (len * 0.5 - 22), az = cz + dir * (len * 0.5 - 102);
    for (let i = -3; i <= 3; i += 1) if (i !== 0) pushBox(o, cx + i * 5.2, sy, tz, 2.3, 0.08, 24, [0.95, 0.96, 0.94], 0.16);
    pushBox(o, cx - 10.5, sy, az, 5.2, 0.08, 34, [0.95, 0.96, 0.94], 0.16);
    pushBox(o, cx + 10.5, sy, az, 5.2, 0.08, 34, [0.95, 0.96, 0.94], 0.16);
  }
  for (let z = cz - len * 0.5 + 54; z <= cz + len * 0.5 - 54; z += 36) pushBox(o, cx, sy, z, 1.3, 0.08, 19, [0.95, 0.94, 0.88], 0.16);

  pushBox(o, cx + w * 0.5 + 24, y + 0.25, cz - 35, 42, 0.24, 96, [0.18, 0.19, 0.21]);
  pushBox(o, cx + w * 0.5 + 16, sy, cz - 35, 22, 0.08, 1.2, [0.95, 0.76, 0.18], 0.18);
  const hx = cx + w * 0.5 + 48, hz = cz - 46, tx = cx + w * 0.5 + 42, tz = cz + 18;
  pushBox(o, hx, y + 7, hz, 28, 14, 40, [0.76, 0.72, 0.65]);
  pushBox(o, hx, y + 15.2, hz, 31, 2.8, 43, [0.76, 0.17, 0.14]);
  pushBox(o, hx - 14.1, y + 5.2, hz, 0.5, 10, 26, [0.10, 0.12, 0.15]);
  pushBox(o, tx, y + 10, tz, 9, 20, 9, [0.68, 0.66, 0.62]);
  pushBox(o, tx, y + 22, tz, 13, 4.4, 13, [0.98, 0.82, 0.42], 0.78);
  pushBox(o, tx, y + 25.2, tz, 14.8, 2, 14.8, [0.76, 0.18, 0.14]);
  pushBox(o, hx + 2, y + 4.5, hz - 32, 9, 9, 9, [0.88, 0.88, 0.86]);
  pushBox(o, hx + 2, y + 6.5, hz - 32, 9.4, 2.2, 9.4, [0.92, 0.34, 0.12], 0.10);
  for (let i = 0; i < 4; i += 1) pushBox(o, RUNWAY.papiX - i * 8.5, y + 0.9, RUNWAY.papiZ, 3.2, 1.5, 3.2, [0.22, 0.22, 0.24]);
  return { positions: new Float32Array(o.p), normals: new Float32Array(o.n), colors: new Float32Array(o.c), indices: new Uint16Array(o.i) };
}

export function buildRunwayBeacons() {
  const list = [], rwY = RUNWAY.elevation + 1.4;
  for (let z = RUNWAY.farEndZ + 12; z <= RUNWAY.thresholdZ - 12; z += 56) {
    list.push({ pos: [RUNWAY.centerX - RUNWAY.width * 0.5 - 2.2, rwY, z], color: [1, 0.88, 0.56], size: 4.8 });
    list.push({ pos: [RUNWAY.centerX + RUNWAY.width * 0.5 + 2.2, rwY, z], color: [1, 0.88, 0.56], size: 4.8 });
  }
  for (let x = -18; x <= 18; x += 6) {
    list.push({ pos: [RUNWAY.centerX + x, rwY, RUNWAY.thresholdZ + 2], color: [0.18, 1, 0.44], size: 5.5 });
    list.push({ pos: [RUNWAY.centerX + x, rwY, RUNWAY.farEndZ - 2], color: [1, 0.18, 0.16], size: 5.0 });
  }
  for (let i = 1; i <= 4; i += 1) list.push({ pos: [RUNWAY.centerX, RUNWAY.elevation + 0.8, RUNWAY.thresholdZ + i * 26], color: [0.96, 0.98, 1], size: 3.4 });
  return list;
}
