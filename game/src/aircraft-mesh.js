// Procedural 3D mesh builder for the EW-415 "EmberWing" amphibious wildfire water-bomber.
// Constructs sculpted lofted boat-hull fuselage, tinted cockpit canopy, high-mounted yellow/red
// cantilever wings, under-wing stabilizing pontoons, twin turboprop nacelles, cruciform T-tail,
// animated propellers, deflecting control surfaces, Fowler flaps, and retractable landing gear.

function createBuilder() {
  return { positions: [], normals: [], colors: [], indices: [] };
}

function finalizeMesh(b) {
  return {
    positions: new Float32Array(b.positions),
    normals: new Float32Array(b.normals),
    colors: new Float32Array(b.colors),
    indices: new Uint16Array(b.indices),
  };
}

function addQuad(b, v0, v1, v2, v3, color, emissive = 0) {
  const ax = v1[0] - v0[0], ay = v1[1] - v0[1], az = v1[2] - v0[2];
  const bx = v2[0] - v0[0], by = v2[1] - v0[1], bz = v2[2] - v0[2];
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;

  const base = b.positions.length / 3;
  for (const v of [v0, v1, v2, v3]) {
    b.positions.push(v[0], v[1], v[2]);
    b.normals.push(nx, ny, nz);
    b.colors.push(color[0], color[1], color[2], emissive);
  }
  b.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function addBox(b, cx, cy, cz, sx, sy, sz, color, emissive = 0) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const x0 = cx - hx, x1 = cx + hx;
  const y0 = cy - hy, y1 = cy + hy;
  const z0 = cz - hz, z1 = cz + hz;
  addQuad(b, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], color, emissive); // top
  addQuad(b, [x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], color, emissive); // bottom
  addQuad(b, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color, emissive); // +X
  addQuad(b, [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], color, emissive); // -X
  addQuad(b, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, emissive); // +Z
  addQuad(b, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, emissive); // -Z
}

/**
 * Lofts a sequence of cross-section rings along Z to create smooth boat-hull fuselages,
 * engine nacelles, and amphibious floats without blocky primitives.
 */
function addLoft(b, sections, colorFn) {
  for (let s = 0; s < sections.length - 1; s += 1) {
    const a = sections[s];
    const c = sections[s + 1];
    const n = a.ring.length;
    for (let i = 0; i < n; i += 1) {
      const ni = (i + 1) % n;
      const v0 = [a.ring[i][0], a.ring[i][1], a.z];
      const v1 = [a.ring[ni][0], a.ring[ni][1], a.z];
      const v2 = [c.ring[ni][0], c.ring[ni][1], c.z];
      const v3 = [c.ring[i][0], c.ring[i][1], c.z];
      const col = colorFn(s, i, n);
      addQuad(b, v0, v1, v2, v3, col.rgb, col.emissive ?? 0);
    }
  }
}

/** Generates an 8-point amphibious boat-hull cross-section with V-keel bottom and rounded crown. */
function hullRing(halfW, topY, chineY, keelY) {
  return [
    [0, topY],
    [halfW * 0.72, topY - (topY - chineY) * 0.16],
    [halfW, chineY + (topY - chineY) * 0.35],
    [halfW * 0.94, chineY],
    [0, keelY],
    [-halfW * 0.94, chineY],
    [-halfW, chineY + (topY - chineY) * 0.35],
    [-halfW * 0.72, topY - (topY - chineY) * 0.16],
  ];
}

/** Generates a 10-point elliptical ring for streamlined turboprop nacelles and spinners. */
function ellipseRing(cx, cy, rx, ry, sides = 10) {
  const ring = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    ring.push([cx + Math.sin(a) * rx, cy + Math.cos(a) * ry]);
  }
  return ring;
}

/** Adds an airfoil-tapered swept wing panel between inner and outer chord profiles. */
function addWingPanel(b, xIn, xOut, yIn, yOut, zLeadIn, zTrailIn, zLeadOut, zTrailOut, thickIn, thickOut, topCol, botCol) {
  const sideSign = xOut >= xIn ? 1 : -1;
  const ti = thickIn * 0.5;
  const to = thickOut * 0.5;

  const liTop = [xIn, yIn + ti * 0.55, zLeadIn];
  const miTop = [xIn, yIn + ti, zLeadIn + (zTrailIn - zLeadIn) * 0.34];
  const trIn  = [xIn, yIn + ti * 0.10, zTrailIn];
  const liBot = [xIn, yIn - ti * 0.45, zLeadIn];
  const miBot = [xIn, yIn - ti * 0.65, zLeadIn + (zTrailIn - zLeadIn) * 0.34];

  const loTop = [xOut, yOut + to * 0.55, zLeadOut];
  const moTop = [xOut, yOut + to, zLeadOut + (zTrailOut - zLeadOut) * 0.34];
  const trOut = [xOut, yOut + to * 0.10, zTrailOut];
  const loBot = [xOut, yOut - to * 0.45, zLeadOut];
  const moBot = [xOut, yOut - to * 0.65, zLeadOut + (zTrailOut - zLeadOut) * 0.34];

  const q = (p0, p1, p2, p3, c) => {
    if (sideSign > 0) addQuad(b, p0, p1, p2, p3, c);
    else addQuad(b, p3, p2, p1, p0, c);
  };

  // Upper airfoil cambered faces
  q(liTop, miTop, moTop, loTop, topCol);
  q(miTop, trIn, trOut, moTop, topCol);
  // Lower airfoil faces
  q(loBot, moBot, miBot, liBot, botCol);
  q(moBot, trOut, trIn, miBot, botCol);
  // Leading edge nose wrap
  q(liBot, liTop, loTop, loBot, topCol);
  // Wingtip cap
  q(loTop, moTop, moBot, loBot, topCol);
  q(moTop, trOut, trOut, moBot, topCol);
}

/**
 * Builds the complete articulated EW-415 amphibious water-bomber mesh set.
 * Aircraft local coordinates: +X right wing, +Y up, -Z nose forward.
 */
export function buildAircraftMeshes() {
  const YELLOW     = [0.96, 0.76, 0.10]; // High-visibility safety sunburst yellow
  const YELLOW_DK  = [0.80, 0.60, 0.08];
  const RED        = [0.86, 0.14, 0.11]; // Rescue crimson stripes, wingtips, tail band
  const HULL_GRAY  = [0.22, 0.25, 0.30]; // Waterproof dark-slate amphibious hull bottom
  const WHITE      = [0.93, 0.94, 0.96]; // Trim cheatline
  const CHARCOAL   = [0.13, 0.15, 0.19]; // Anti-glare nose panel, intakes, struts
  const CANOPY     = [0.16, 0.34, 0.48]; // Tinted cockpit glass with subtle sheen
  const CHROME     = [0.82, 0.85, 0.90]; // Prop spinners & oleo struts
  const TIRE       = [0.09, 0.10, 0.12];

  const body = createBuilder();

  // 1. Sculpted amphibious boat-hull fuselage (-9.2m nose to +9.8m tailcone)
  const hullSections = [
    { z: -9.3, ring: hullRing(0.14, -0.05, -0.20, -0.30) },
    { z: -8.4, ring: hullRing(0.76,  0.46, -0.46, -0.96) },
    { z: -6.9, ring: hullRing(1.22,  0.80, -0.64, -1.32) },
    { z: -5.4, ring: hullRing(1.38,  1.62, -0.68, -1.44) }, // Cockpit forehead rise
    { z: -3.2, ring: hullRing(1.44,  1.72, -0.68, -1.48) }, // Main wing box & tank bay
    { z:  0.8, ring: hullRing(1.42,  1.70, -0.64, -1.42) }, // Hydroplane hull step
    { z:  1.2, ring: hullRing(1.36,  1.66, -0.42, -1.04) }, // Stepped keel up-sweep
    { z:  5.4, ring: hullRing(0.92,  1.42,  0.10, -0.28) }, // Rear boom taper
    { z:  8.9, ring: hullRing(0.42,  1.16,  0.48,  0.25) },
    { z:  9.9, ring: hullRing(0.10,  0.96,  0.72,  0.62) },
  ];

  addLoft(body, hullSections, (s, i) => {
    // Lower V-hull belly painted waterproof charcoal-slate
    if (i === 3 || i === 4) return { rgb: HULL_GRAY };
    // Crisp crimson rescue stripe running along the fuselage flanks
    if (i === 2 || i === 5) {
      if (s === 0 || s === 8) return { rgb: RED };
      return { rgb: s >= 1 && s <= 6 ? RED : WHITE };
    }
    // Cockpit tinted wraparound windshield panels
    if (s === 2 && (i === 0 || i === 1 || i === 6 || i === 7)) {
      return { rgb: CANOPY, emissive: 0.24 };
    }
    // Anti-glare charcoal nose deck in front of windshield
    if (s === 1 && (i === 0 || i === 7)) return { rgb: CHARCOAL };
    // Red nose cap & tail rescue band
    if (s === 0 || s === 7) return { rgb: RED };
    return { rgb: YELLOW };
  });

  // Cockpit side window panes & frame mullions
  addBox(body,  1.33, 1.08, -4.65, 0.14, 0.56, 1.55, CANOPY, 0.22);
  addBox(body, -1.33, 1.08, -4.65, 0.14, 0.56, 1.55, CANOPY, 0.22);
  // Roof cabin center wing-fairing hump
  addBox(body, 0, 1.92, -1.1, 2.2, 0.56, 4.1, YELLOW);
  addBox(body, 0, 1.96, -1.1, 0.52, 0.62, 4.25, RED);

  // 2. High-mounted straight-tapered cantilever wings (total span 28.4m)
  for (const s of [-1, 1]) {
    // Inner yellow wing section
    addWingPanel(body, s * 1.1, s * 9.8, 1.88, 2.02, -3.15, 0.95, -2.75, 0.72, 0.68, 0.46, YELLOW, YELLOW_DK);
    // White transition accent band
    addWingPanel(body, s * 9.8, s * 10.6, 2.02, 2.04, -2.75, 0.72, -2.70, 0.68, 0.46, 0.43, WHITE, WHITE);
    // High-visibility red outer wing & upturned winglet tip
    addWingPanel(body, s * 10.6, s * 14.1, 2.04, 2.12, -2.70, 0.68, -2.42, 0.42, 0.43, 0.24, RED, RED);
    // Cantilevered upturned wingtip fences
    addBox(body, s * 14.15, 2.48, -1.0, 0.16, 0.85, 2.75, RED);

    // 3. Twin wing-mounted turboprop engine nacelles (at x = ±4.5m)
    const nx = s * 4.55;
    const ny = 1.82;
    const nacelle = [
      { z: -5.35, ring: ellipseRing(nx, ny, 0.14, 0.14) },
      { z: -4.90, ring: ellipseRing(nx, ny, 0.54, 0.58) },
      { z: -4.35, ring: ellipseRing(nx, ny - 0.04, 0.68, 0.76) },
      { z: -2.10, ring: ellipseRing(nx, ny - 0.05, 0.72, 0.82) },
      { z:  0.85, ring: ellipseRing(nx, ny + 0.02, 0.52, 0.54) },
      { z:  1.95, ring: ellipseRing(nx, ny + 0.08, 0.16, 0.16) },
    ];
    addLoft(body, nacelle, (sec, idx) => {
      if (sec === 0) return { rgb: CHROME };
      if (sec === 1 && idx >= 3 && idx <= 6) return { rgb: CHARCOAL }; // Chin turbine air scoop
      if (sec === 1) return { rgb: RED };
      if (sec === 4) return { rgb: CHARCOAL }; // Exhaust fairing
      return { rgb: YELLOW };
    });
    // Exhaust stack stubs on nacelle sides
    addBox(body, nx + s * 0.68, ny + 0.08, -3.55, 0.24, 0.22, 0.55, CHARCOAL);

    // 4. Iconic under-wing amphibious stabilizing pontoons (floats) at x = ±10.4m
    const px = s * 10.4;
    const py = 0.08;
    const pontoon = [
      { z: -3.4, ring: hullRing(0.08, py + 0.05, py - 0.05, py - 0.12).map(([x, y]) => [px + x, y]) },
      { z: -2.6, ring: hullRing(0.46, py + 0.34, py - 0.16, py - 0.42).map(([x, y]) => [px + x, y]) },
      { z: -0.2, ring: hullRing(0.48, py + 0.35, py - 0.18, py - 0.44).map(([x, y]) => [px + x, y]) },
      { z:  1.4, ring: hullRing(0.14, py + 0.20, py + 0.02, py - 0.08).map(([x, y]) => [px + x, y]) },
    ];
    addLoft(body, pontoon, (sec, idx) => {
      if (idx === 3 || idx === 4) return { rgb: HULL_GRAY };
      if (sec === 0) return { rgb: RED };
      return { rgb: YELLOW };
    });
    // Vertical & diagonal pontoon struts up to the wing underside
    addBox(body, px, 1.05, -1.65, 0.14, 1.85, 0.42, CHARCOAL);
    addBox(body, px, 1.05, -0.55, 0.14, 1.85, 0.42, CHARCOAL);
  }

  // 5. Tall Cruciform T-Tail Empennage (Vertical Fin + High Horizontal Stabilizer)
  const finSections = [
    { z: 5.2, ring: [[0.22, 1.28], [0.22, 1.65], [-0.22, 1.65], [-0.22, 1.28]] },
    { z: 7.4, ring: [[0.20, 1.08], [0.16, 4.95], [-0.16, 4.95], [-0.20, 1.08]] },
    { z: 9.4, ring: [[0.14, 0.90], [0.12, 5.20], [-0.12, 5.20], [-0.14, 0.90]] },
  ];
  addLoft(body, finSections, (sec) => ({ rgb: sec === 0 ? YELLOW : RED }));
  // Dorsal yellow fin tip fairing & white tail stripe
  addBox(body, 0, 5.18, 8.35, 0.34, 0.45, 2.25, YELLOW);
  addBox(body, 0, 3.65, 8.20, 0.36, 0.24, 2.35, WHITE);

  // Horizontal stabilizer mounted halfway up the vertical fin (distinctive water-bomber cruciform tail)
  for (const s of [-1, 1]) {
    addWingPanel(body, s * 0.16, s * 4.85, 3.35, 3.38, 6.85, 8.85, 7.25, 8.65, 0.34, 0.20, YELLOW, YELLOW_DK);
    addWingPanel(body, s * 4.85, s * 5.35, 3.38, 3.38, 7.25, 8.65, 7.35, 8.60, 0.20, 0.15, RED, RED);
    // Stabilizer endplate finlets
    addBox(body, s * 5.36, 3.40, 7.96, 0.12, 1.05, 1.55, RED);
  }

  // 6. Separate Propeller Blade Mesh (instanced at left and right engine spinners)
  const prop = createBuilder();
  const bladeCol = [0.15, 0.16, 0.19];
  const tipYellow = [0.98, 0.84, 0.14];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const w = 0.14;
    const r0 = 0.22, r1 = 1.68, r2 = 2.02;
    const wx = -sa * w, wy = ca * w;
    addQuad(prop,
      [ca * r0 - wx, sa * r0 - wy, -0.02],
      [ca * r0 + wx, sa * r0 + wy,  0.02],
      [ca * r1 + wx * 0.85, sa * r1 + wy * 0.85,  0.02],
      [ca * r1 - wx * 0.85, sa * r1 - wy * 0.85, -0.02],
      bladeCol
    );
    addQuad(prop,
      [ca * r1 - wx * 0.85, sa * r1 - wy * 0.85, -0.02],
      [ca * r1 + wx * 0.85, sa * r1 + wy * 0.85,  0.02],
      [ca * r2 + wx * 0.6,  sa * r2 + wy * 0.6,   0.01],
      [ca * r2 - wx * 0.6,  sa * r2 - wy * 0.6,  -0.01],
      tipYellow,
      0.18
    );
  }

  // Translucent motion-blur propeller disc ring
  const propDisc = createBuilder();
  const discSegs = 24;
  for (let i = 0; i < discSegs; i += 1) {
    const a0 = (i / discSegs) * Math.PI * 2;
    const a1 = ((i + 1) / discSegs) * Math.PI * 2;
    const rIn = 0.38, rOut = 2.04;
    addQuad(propDisc,
      [Math.cos(a0) * rIn,  Math.sin(a0) * rIn,  0],
      [Math.cos(a1) * rIn,  Math.sin(a1) * rIn,  0],
      [Math.cos(a1) * rOut, Math.sin(a1) * rOut, 0],
      [Math.cos(a0) * rOut, Math.sin(a0) * rOut, 0],
      [0.86, 0.88, 0.92],
      0.16
    );
  }

  // 7. Retractable Tricycle Amphibious Landing Gear Mesh (shown when gear is extended)
  const gear = createBuilder();
  // Nose gear strut + twin nose wheel
  addBox(gear, 0, -1.78, -6.15, 0.22, 1.35, 0.22, CHROME);
  addBox(gear, 0, -2.42, -6.15, 0.44, 0.72, 0.72, TIRE);
  // Main landing gear sponsons & heavy bogie wheels left/right of boat hull
  for (const s of [-1, 1]) {
    addBox(gear, s * 1.88, -1.52, -0.45, 0.26, 1.55, 0.26, CHROME);
    addBox(gear, s * 1.48, -1.25, -0.45, 0.72, 0.18, 0.18, CHARCOAL);
    addBox(gear, s * 2.15, -2.32, -0.45, 0.56, 1.06, 1.06, TIRE);
    addBox(gear, s * 2.15, -2.32, -0.45, 0.60, 0.44, 0.44, CHROME);
  }

  // 8. Deployable Fowler Flaps Mesh (angled down when flaps > 0)
  const flaps = createBuilder();
  for (const s of [-1, 1]) {
    addBox(flaps, s * 5.6, 1.72, 1.08, 7.2, 0.14, 0.92, RED);
  }

  return {
    body: finalizeMesh(body),
    prop: finalizeMesh(prop),
    propDisc: finalizeMesh(propDisc),
    gear: finalizeMesh(gear),
    flaps: finalizeMesh(flaps),
    propMounts: [
      [-4.55, 1.82, -5.36],
      [ 4.55, 1.82, -5.36],
    ],
    navLights: [
      { pos: [-14.22, 2.38, -1.80], color: [1.0, 0.16, 0.12], size: 1.7, strobe: false }, // Port Red
      { pos: [ 14.22, 2.38, -1.80], color: [0.16, 1.0, 0.36], size: 1.7, strobe: false }, // Starboard Green
      { pos: [  0.00, 5.45,  8.55], color: [1.0, 0.22, 0.10], size: 1.6, strobe: true  }, // Tail Beacon
      { pos: [  0.00, 1.05, 10.05], color: [0.96, 0.98, 1.0], size: 1.05, strobe: true }, // Tail White Strobe
    ],
    landingLights: [
      { pos: [-2.6, 1.52, -3.22], color: [1.0, 0.94, 0.74], size: 1.75 },
      { pos: [ 2.6, 1.52, -3.22], color: [1.0, 0.94, 0.74], size: 1.75 },
    ],
  };
}
