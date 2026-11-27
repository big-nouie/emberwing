// WebGL2 rendering pipeline: sky, terrain, instanced pine forest, reflective water,
// mountain runway, canyon landmarks, articulated EW-415 aircraft, glowing target rings,
// dynamic PAPI/nav/landmark beacons, and volumetric particles with golden-hour & twilight modes.

import { buildAircraftMeshes } from './aircraft-mesh.js';
import { CAM_COCKPIT } from './camera.js';
import { basisFromEuler, mat4FromBasisAndPos, mat4Identity, mat4Multiply, mat4TranslateRotateScale } from './math3d.js';
import { RUNWAY, WORLD } from './missions/campaign-6-sorties.js';
import { FOREST_FS, FOREST_VS, PARTICLE_FS, PARTICLE_VS, RING_FS, RING_VS, SKY_FS, SKY_VS, SOLID_FS, SOLID_VS, TERRAIN_FS, TERRAIN_VS, WATER_FS, WATER_VS } from './shaders.js';
import { buildForestData, buildTerrainMesh, buildWaterMesh } from './world/alpine-terrain.js';
import { buildLandmarksMesh } from './world/lakeside-town-bridge.js';
import { buildAirstripMesh, buildRunwayBeacons, evaluatePapi } from './world/runway-papi-ils.js';

function createProg(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function bindAttr(gl, loc, data, size, div = 0, stride = 0, off = 0) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
  if (div) gl.vertexAttribDivisor(loc, div);
  return b;
}

function makeVao(gl, attrs, indices = null) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const bufs = attrs.map((a) => bindAttr(gl, ...a));
  if (indices) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return { vao, bufs, count: indices ? indices.length : 0, indexType: indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
}

const uploadSolid = (gl, m) => makeVao(gl, [[0, m.positions, 3], [1, m.normals, 3], [2, m.colors, 4]], m.indices);

function buildTorus(R = 1, r = 0.088, su = 36, sv = 10) {
  const pos = [], nrm = [], idx = [], st = sv + 1;
  for (let i = 0; i <= su; i += 1) {
    const u = (i / su) * Math.PI * 2, cu = Math.cos(u), su2 = Math.sin(u);
    for (let j = 0; j <= sv; j += 1) {
      const v = (j / sv) * Math.PI * 2, cv = Math.cos(v), sv2 = Math.sin(v), rad = R + r * cv;
      pos.push(cu * rad, su2 * rad, r * sv2); nrm.push(cu * cv, su2 * cv, sv2);
    }
  }
  for (let i = 0; i < su; i += 1) for (let j = 0; j < sv; j += 1) {
    const a = i * st + j, b = a + st; idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint16Array(idx) };
}

function localProp(mt, a) {
  const c = Math.cos(a), s = Math.sin(a), m = new Float32Array(16);
  m[0] = c; m[1] = s; m[4] = -s; m[5] = c; m[10] = 1; m[12] = mt[0]; m[13] = mt[1]; m[14] = mt[2]; m[15] = 1;
  return m;
}

function localPitch(yp, zp, a) {
  const c = Math.cos(a), s = Math.sin(a), m = mat4Identity();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c; m[13] = yp - yp * c + zp * s; m[14] = zp - yp * s - zp * c;
  return m;
}

const xform = (m, p) => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is required');

  const progs = {
    sky: createProg(gl, SKY_VS, SKY_FS), ter: createProg(gl, TERRAIN_VS, TERRAIN_FS),
    for: createProg(gl, FOREST_VS, FOREST_FS), wat: createProg(gl, WATER_VS, WATER_FS),
    sol: createProg(gl, SOLID_VS, SOLID_FS), rng: createProg(gl, RING_VS, RING_FS), prt: createProg(gl, PARTICLE_VS, PARTICLE_FS),
  };

  const skyVao = makeVao(gl, [[0, new Float32Array([-1, -1, 3, -1, -1, 3]), 2]]);
  const terData = buildTerrainMesh();
  const terVao = makeVao(gl, [[0, terData.positions, 3], [1, terData.normals, 3], [2, terData.meta, 2]], terData.indices);
  const forData = buildForestData();
  const forVao = makeVao(gl, [[0, forData.positions, 3], [1, forData.normals, 3], [2, forData.colors, 3]], forData.indices);
  gl.bindVertexArray(forVao.vao);
  const fInst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fInst); gl.bufferData(gl.ARRAY_BUFFER, forData.instances, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(4, 1);
  gl.bindVertexArray(null);

  const watData = buildWaterMesh();
  const watVao = makeVao(gl, [[0, watData.positions, 3]], watData.indices);
  const airstripMesh = uploadSolid(gl, buildAirstripMesh());
  const lmData = buildLandmarksMesh(), lmMesh = uploadSolid(gl, lmData.mesh);
  const rwyBeacons = buildRunwayBeacons();
  const acRaw = buildAircraftMeshes();
  const ac = {
    body: uploadSolid(gl, acRaw.body), prop: uploadSolid(gl, acRaw.prop), propDisc: uploadSolid(gl, acRaw.propDisc),
    gear: uploadSolid(gl, acRaw.gear), flaps: uploadSolid(gl, acRaw.flaps),
    propMounts: acRaw.propMounts, navLights: acRaw.navLights, landingLights: acRaw.landingLights,
  };
  const torus = buildTorus();
  const rngVao = makeVao(gl, [[0, torus.positions, 3], [1, torus.normals, 3]], torus.indices);
  const prtVao = makeVao(gl, [[0, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), 2], [1, null, 4, 1], [2, null, 4, 1], [3, null, 1, 1]]);

  const loc = (p, ks) => Object.fromEntries(ks.map((k) => [k, gl.getUniformLocation(p, k)]));
  const uSky = loc(progs.sky, ['uInvViewProj', 'uCamPos', 'uSunDir', 'uTime', 'uTwilight']);
  const uTer = loc(progs.ter, ['uViewProj', 'uCamPos', 'uSunDir', 'uPlanePos', 'uTwilight', 'uFireLights', 'uFireCount']);
  const uFor = loc(progs.for, ['uViewProj', 'uCamPos', 'uSunDir', 'uTwilight', 'uFireLights', 'uFireCount']);
  const uWat = loc(progs.wat, ['uViewProj', 'uCamPos', 'uSunDir', 'uTime', 'uTwilight', 'uPlanePos', 'uPlaneFwd', 'uScooping']);
  const uSol = loc(progs.sol, ['uModel', 'uViewProj', 'uCamPos', 'uSunDir', 'uPlanePos', 'uReceiveShadow', 'uTwilight', 'uAlpha']);
  const uRng = loc(progs.rng, ['uModel', 'uViewProj', 'uCamPos', 'uRingColor', 'uTime']);
  const uPrt = loc(progs.prt, ['uViewProj', 'uCamPos', 'uCamRight', 'uCamUp']);

  const drawSolid = (m, model, alpha = 1) => {
    gl.uniformMatrix4fv(uSol.uModel, false, model); gl.uniform1f(uSol.uAlpha, alpha);
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.indexType, 0);
  };
  const setLit = (p, u, cam, tw) => {
    gl.useProgram(p);
    if (u.uViewProj) gl.uniformMatrix4fv(u.uViewProj, false, cam.viewProj);
    gl.uniform3fv(u.uCamPos, cam.eye); gl.uniform3fv(u.uSunDir, WORLD.sunDir); gl.uniform1f(u.uTwilight, tw);
  };

  function drawParticles(pool, count, cam, additive) {
    if (count <= 0) return;
    gl.useProgram(progs.prt);
    gl.uniformMatrix4fv(uPrt.uViewProj, false, cam.viewProj);
    gl.uniform3fv(uPrt.uCamPos, cam.eye); gl.uniform3fv(uPrt.uCamRight, cam.right); gl.uniform3fv(uPrt.uCamUp, cam.up);
    gl.bindVertexArray(prtVao.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, prtVao.bufs[1]); gl.bufferData(gl.ARRAY_BUFFER, pool.posSizeOut.subarray(0, count * 4), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, prtVao.bufs[2]); gl.bufferData(gl.ARRAY_BUFFER, pool.colorOut.subarray(0, count * 4), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, prtVao.bufs[3]); gl.bufferData(gl.ARRAY_BUFFER, pool.kindOut.subarray(0, count), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  function render(cam, flight, fireSystem, mission, particles, time) {
    const tw = mission.getTwilight();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0.06, 0.08, 0.14, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.depthMask(false); setLit(progs.sky, uSky, cam, tw);
    gl.uniformMatrix4fv(uSky.uInvViewProj, false, cam.invViewProj); gl.uniform1f(uSky.uTime, time);
    gl.bindVertexArray(skyVao.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);

    const fLights = fireSystem.getFireLights(time), basis = basisFromEuler(flight.heading, flight.pitch, flight.roll);

    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    setLit(progs.ter, uTer, cam, tw); gl.uniform3fv(uTer.uPlanePos, flight.pos);
    gl.uniform4fv(uTer.uFireLights, fLights.data); gl.uniform1i(uTer.uFireCount, fLights.count);
    gl.bindVertexArray(terVao.vao); gl.drawElements(gl.TRIANGLES, terVao.count, gl.UNSIGNED_INT, 0);

    setLit(progs.for, uFor, cam, tw);
    gl.uniform4fv(uFor.uFireLights, fLights.data); gl.uniform1i(uFor.uFireCount, fLights.count);
    gl.bindVertexArray(forVao.vao); gl.drawElementsInstanced(gl.TRIANGLES, forVao.count, gl.UNSIGNED_SHORT, 0, forData.count);

    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    setLit(progs.wat, uWat, cam, tw); gl.uniform1f(uWat.uTime, time);
    gl.uniform3fv(uWat.uPlanePos, flight.pos); gl.uniform3fv(uWat.uPlaneFwd, basis.forward); gl.uniform1f(uWat.uScooping, flight.waterSprayIntensity);
    gl.bindVertexArray(watVao.vao); gl.drawElements(gl.TRIANGLES, watVao.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);

    setLit(progs.sol, uSol, cam, tw); gl.uniform3fv(uSol.uPlanePos, flight.pos);
    gl.uniform1f(uSol.uReceiveShadow, 1); drawSolid(airstripMesh, mat4Identity()); drawSolid(lmMesh, mat4Identity());
    gl.uniform1f(uSol.uReceiveShadow, 0);

    const pMod = mat4FromBasisAndPos(basis.right, basis.up, basis.forward, flight.pos, 1);
    if (cam.mode !== CAM_COCKPIT) {
      drawSolid(ac.body, pMod);
      if (flight.gearPos > 0.08) drawSolid(ac.gear, mat4Multiply(pMod, localPitch(-0.8, -0.5, (1 - flight.gearPos) * 1.1)));
      drawSolid(ac.flaps, mat4Multiply(pMod, localPitch(1.75, 0.72, -flight.flapsPos * 0.52)));
    }
    for (let i = 0; i < 2; i += 1) drawSolid(ac.prop, mat4Multiply(pMod, localProp(ac.propMounts[i], flight.propAngle * (i ? -1 : 1) + i * 0.8)));
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (let i = 0; i < 2; i += 1) drawSolid(ac.propDisc, mat4Multiply(pMod, localProp(ac.propMounts[i], 0)), 0.22 + flight.rpm * 0.16);
    gl.depthMask(true); gl.disable(gl.BLEND);

    const duskBoost = 1 + tw * 0.25, beacons = [];
    const strobe = (time % 1.15) < 0.18 || (time % 1.15 > 0.28 && time % 1.15 < 0.42);
    if (cam.mode !== CAM_COCKPIT) {
      for (const nl of ac.navLights) if (!nl.strobe || strobe) beacons.push({ pos: xform(pMod, nl.pos), color: nl.color, size: nl.size * duskBoost, alpha: 0.96 });
      if (flight.gearPos > 0.35) for (const ll of ac.landingLights) beacons.push({ pos: xform(pMod, ll.pos), color: ll.color, size: ll.size * flight.gearPos * (1 + tw * 0.38), alpha: 0.98 });
    }
    for (const rb of rwyBeacons) beacons.push({ pos: rb.pos, color: rb.color, size: rb.size * duskBoost, alpha: 1 });
    for (const lb of lmData.beacons) beacons.push({ pos: lb.pos, color: lb.color, size: lb.size * duskBoost, alpha: Math.min(1, (lb.alpha ?? 0.9) + tw * 0.25) });
    const papi = evaluatePapi(flight.pos);
    for (let i = 0; i < 4; i += 1) {
      beacons.push({ pos: [RUNWAY.papiX - i * 8.5, RUNWAY.elevation + 2.2, RUNWAY.papiZ], color: papi.lights[i] === 'white' ? [1, 0.98, 0.88] : [1, 0.14, 0.10], size: 8.8 * duskBoost, alpha: 1 });
    }

    drawParticles(particles.alphaPool, particles.packPool(particles.alphaPool), cam, false);

    const rings = mission.getRings();
    if (rings.length > 0) {
      gl.useProgram(progs.rng);
      gl.uniformMatrix4fv(uRng.uViewProj, false, cam.viewProj); gl.uniform3fv(uRng.uCamPos, cam.eye); gl.uniform1f(uRng.uTime, time);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false); gl.bindVertexArray(rngVao.vao);
      for (const r of rings) {
        gl.uniformMatrix4fv(uRng.uModel, false, mat4TranslateRotateScale(r.pos, r.yawRad, 0, 0, [r.radius, r.radius, r.radius]));
        gl.uniform4fv(uRng.uRingColor, r.color);
        gl.drawElements(gl.TRIANGLES, rngVao.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }

    drawParticles(particles.addPool, particles.packPool(particles.addPool, beacons), cam, true);
  }

  return { render };
}
