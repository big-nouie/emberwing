// Complete WebGL2 3D rendering pipeline for EmberWing.
// Draws golden-hour atmospheric sky, fire-illuminated alpine canyon terrain, mountain airstrip,
// instanced 3D pine forest, reflective Emerald Lake water, articulated EW-415 aircraft,
// glowing 3D waypoint/glideslope rings, runway/PAPI beacons, and volumetric billboard particles.

import { buildAircraftMeshes } from './aircraft-mesh.js';
import { CAM_COCKPIT } from './camera.js';
import { RUNWAY, WORLD } from './config.js';
import { evaluatePapi } from './flight-model.js';
import { basisFromEuler, mat4FromBasisAndPos, mat4Identity, mat4Multiply, mat4TranslateRotateScale } from './math3d.js';
import { FOREST_FS, FOREST_VS, PARTICLE_FS, PARTICLE_VS, RING_FS, RING_VS, SKY_FS, SKY_VS, SOLID_FS, SOLID_VS, TERRAIN_FS, TERRAIN_VS, WATER_FS, WATER_VS } from './shaders.js';
import { buildAirstripMesh, buildForestData, buildTerrainMesh, buildWaterMesh } from './terrain.js';

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  return prog;
}

/** Builds a smooth 3D glowing torus geometry for aerial target / glideslope rings. */
function buildTorusMesh(majorR = 1, minorR = 0.065, segU = 36, segV = 10) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i <= segU; i += 1) {
    const u = (i / segU) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    for (let j = 0; j <= segV; j += 1) {
      const v = (j / segV) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const r = majorR + minorR * cv;
      positions.push(cu * r, su * r, minorR * sv);
      normals.push(cu * cv, su * cv, sv);
    }
  }
  const stride = segV + 1;
  for (let i = 0; i < segU; i += 1) {
    for (let j = 0; j < segV; j += 1) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

function uploadSolidMesh(gl, mesh) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const pb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const nb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nb);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const cb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cb);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);

  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  return {
    vao,
    count: mesh.indices.length,
    indexType: mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
  };
}

/** Creates a local Z-rotation + translation matrix for spinning propellers and hinged flaps. */
function localPropMatrix(mount, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const m = new Float32Array(16);
  m[0] = c; m[1] = s;
  m[4] = -s; m[5] = c;
  m[10] = 1;
  m[12] = mount[0]; m[13] = mount[1]; m[14] = mount[2]; m[15] = 1;
  return m;
}

function localPitchOffsetMatrix(yPivot, zPivot, pitchRad) {
  const c = Math.cos(pitchRad);
  const s = Math.sin(pitchRad);
  const m = mat4Identity();
  // Rotate around X axis about (0, yPivot, zPivot)
  m[5] = c;  m[6] = s;
  m[9] = -s; m[10] = c;
  m[13] = yPivot - yPivot * c + zPivot * s;
  m[14] = zPivot - yPivot * s - zPivot * c;
  return m;
}

function transformLocalPoint(model, p) {
  return [
    model[0] * p[0] + model[4] * p[1] + model[8]  * p[2] + model[12],
    model[1] * p[0] + model[5] * p[1] + model[9]  * p[2] + model[13],
    model[2] * p[0] + model[6] * p[1] + model[10] * p[2] + model[14],
  ];
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    depth: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    throw new Error('WebGL2 is required to run EmberWing');
  }

  // Compile all shader programs
  const skyProg = createProgram(gl, SKY_VS, SKY_FS);
  const terrainProg = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
  const forestProg = createProgram(gl, FOREST_VS, FOREST_FS);
  const waterProg = createProgram(gl, WATER_VS, WATER_FS);
  const solidProg = createProgram(gl, SOLID_VS, SOLID_FS);
  const ringProg = createProgram(gl, RING_VS, RING_FS);
  const partProg = createProgram(gl, PARTICLE_VS, PARTICLE_FS);

  // 1. Sky fullscreen triangle VAO
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // 2. Alpine terrain VAO
  const terrainData = buildTerrainMesh();
  const terrainVao = gl.createVertexArray();
  gl.bindVertexArray(terrainVao);
  const tPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tPos);
  gl.bufferData(gl.ARRAY_BUFFER, terrainData.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const tNorm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tNorm);
  gl.bufferData(gl.ARRAY_BUFFER, terrainData.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const tMeta = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tMeta);
  gl.bufferData(gl.ARRAY_BUFFER, terrainData.meta, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

  const tIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, terrainData.indices, gl.STATIC_DRAW);

  // 3. Instanced pine forest VAO
  const forestData = buildForestData();
  const forestVao = gl.createVertexArray();
  gl.bindVertexArray(forestVao);
  const fPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fPos);
  gl.bufferData(gl.ARRAY_BUFFER, forestData.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const fNorm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fNorm);
  gl.bufferData(gl.ARRAY_BUFFER, forestData.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const fCol = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fCol);
  gl.bufferData(gl.ARRAY_BUFFER, forestData.colors, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);

  const fInst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fInst);
  gl.bufferData(gl.ARRAY_BUFFER, forestData.instances, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 20, 0);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 20, 16);
  gl.vertexAttribDivisor(4, 1);

  const fIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, forestData.indices, gl.STATIC_DRAW);

  // 4. Reflective lake water VAO
  const waterData = buildWaterMesh();
  const waterVao = gl.createVertexArray();
  gl.bindVertexArray(waterVao);
  const wPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, wPos);
  gl.bufferData(gl.ARRAY_BUFFER, waterData.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const wIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, waterData.indices, gl.STATIC_DRAW);

  // 5. Mountain airstrip & EW-415 aircraft meshes
  const airstripMesh = uploadSolidMesh(gl, buildAirstripMesh());
  const aircraftRaw = buildAircraftMeshes();
  const aircraftGpu = {
    body: uploadSolidMesh(gl, aircraftRaw.body),
    prop: uploadSolidMesh(gl, aircraftRaw.prop),
    propDisc: uploadSolidMesh(gl, aircraftRaw.propDisc),
    gear: uploadSolidMesh(gl, aircraftRaw.gear),
    flaps: uploadSolidMesh(gl, aircraftRaw.flaps),
    propMounts: aircraftRaw.propMounts,
    navLights: aircraftRaw.navLights,
    landingLights: aircraftRaw.landingLights,
  };

  // 6. 3D glowing aerial target ring VAO (bold tube thickness for crisp visibility at all distances)
  const torus = buildTorusMesh(1.0, 0.088, 36, 10);
  const ringVao = gl.createVertexArray();
  gl.bindVertexArray(ringVao);
  const rPos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, rPos);
  gl.bufferData(gl.ARRAY_BUFFER, torus.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const rNorm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, rNorm);
  gl.bufferData(gl.ARRAY_BUFFER, torus.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const rIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, torus.indices, gl.STATIC_DRAW);

  // 7. Instanced billboard particle VAO
  const partVao = gl.createVertexArray();
  gl.bindVertexArray(partVao);
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const partPosSizeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partPosSizeBuf);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(1, 1);

  const partColorBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partColorBuf);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(2, 1);

  const partKindBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partKindBuf);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(3, 1);

  gl.bindVertexArray(null);

  // Cache uniform locations once
  const uSky = {
    invVP: gl.getUniformLocation(skyProg, 'uInvViewProj'),
    camPos: gl.getUniformLocation(skyProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
    time: gl.getUniformLocation(skyProg, 'uTime'),
  };
  const uTer = {
    vp: gl.getUniformLocation(terrainProg, 'uViewProj'),
    camPos: gl.getUniformLocation(terrainProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(terrainProg, 'uSunDir'),
    fogColor: gl.getUniformLocation(terrainProg, 'uFogColor'),
    fireLights: gl.getUniformLocation(terrainProg, 'uFireLights'),
    fireCount: gl.getUniformLocation(terrainProg, 'uFireCount'),
  };
  const uFor = {
    vp: gl.getUniformLocation(forestProg, 'uViewProj'),
    camPos: gl.getUniformLocation(forestProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(forestProg, 'uSunDir'),
    fogColor: gl.getUniformLocation(forestProg, 'uFogColor'),
    fireLights: gl.getUniformLocation(forestProg, 'uFireLights'),
    fireCount: gl.getUniformLocation(forestProg, 'uFireCount'),
  };
  const uWat = {
    vp: gl.getUniformLocation(waterProg, 'uViewProj'),
    camPos: gl.getUniformLocation(waterProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(waterProg, 'uSunDir'),
    fogColor: gl.getUniformLocation(waterProg, 'uFogColor'),
    time: gl.getUniformLocation(waterProg, 'uTime'),
    planePos: gl.getUniformLocation(waterProg, 'uPlanePos'),
    scooping: gl.getUniformLocation(waterProg, 'uScooping'),
  };
  const uSol = {
    model: gl.getUniformLocation(solidProg, 'uModel'),
    vp: gl.getUniformLocation(solidProg, 'uViewProj'),
    camPos: gl.getUniformLocation(solidProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(solidProg, 'uSunDir'),
    fogColor: gl.getUniformLocation(solidProg, 'uFogColor'),
    alpha: gl.getUniformLocation(solidProg, 'uAlpha'),
  };
  const uRing = {
    model: gl.getUniformLocation(ringProg, 'uModel'),
    vp: gl.getUniformLocation(ringProg, 'uViewProj'),
    camPos: gl.getUniformLocation(ringProg, 'uCamPos'),
    color: gl.getUniformLocation(ringProg, 'uRingColor'),
    time: gl.getUniformLocation(ringProg, 'uTime'),
  };
  const uPart = {
    vp: gl.getUniformLocation(partProg, 'uViewProj'),
    camPos: gl.getUniformLocation(partProg, 'uCamPos'),
    camRight: gl.getUniformLocation(partProg, 'uCamRight'),
    camUp: gl.getUniformLocation(partProg, 'uCamUp'),
  };

  /** Precomputed runway perimeter & threshold beacon positions. */
  const runwayEdgeBeacons = [];
  const rwY = RUNWAY.elevation + 1.4;
  for (let z = RUNWAY.farEndZ + 12; z <= RUNWAY.thresholdZ - 12; z += 56) {
    runwayEdgeBeacons.push({ pos: [RUNWAY.centerX - RUNWAY.width * 0.5 - 2.2, rwY, z], color: [1.0, 0.88, 0.56], size: 4.4 });
    runwayEdgeBeacons.push({ pos: [RUNWAY.centerX + RUNWAY.width * 0.5 + 2.2, rwY, z], color: [1.0, 0.88, 0.56], size: 4.4 });
  }
  // Green Runway 36 threshold lights + red far-end stop lights
  for (let x = -18; x <= 18; x += 6) {
    runwayEdgeBeacons.push({ pos: [RUNWAY.centerX + x, rwY, RUNWAY.thresholdZ + 2], color: [0.18, 1.0, 0.44], size: 5.2 });
    runwayEdgeBeacons.push({ pos: [RUNWAY.centerX + x, rwY, RUNWAY.farEndZ - 2], color: [1.0, 0.18, 0.16], size: 4.8 });
  }
  // Lead-in approach rabbit lights tucked cleanly along the Runway 36 threshold approach deck
  for (let i = 1; i <= 4; i += 1) {
    runwayEdgeBeacons.push({ pos: [RUNWAY.centerX, RUNWAY.elevation + 0.8, RUNWAY.thresholdZ + i * 26], color: [0.96, 0.98, 1.0], size: 3.2 });
  }

  function drawSolid(gpuMesh, modelMatrix, alpha = 1.0) {
    gl.uniformMatrix4fv(uSol.model, false, modelMatrix);
    gl.uniform1f(uSol.alpha, alpha);
    gl.bindVertexArray(gpuMesh.vao);
    gl.drawElements(gl.TRIANGLES, gpuMesh.count, gpuMesh.indexType, 0);
  }

  function drawParticleBatch(pool, count, cam, additive) {
    if (count <= 0) return;
    gl.useProgram(partProg);
    gl.uniformMatrix4fv(uPart.vp, false, cam.viewProj);
    gl.uniform3fv(uPart.camPos, cam.eye);
    gl.uniform3fv(uPart.camRight, cam.right);
    gl.uniform3fv(uPart.camUp, cam.up);

    gl.bindVertexArray(partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partPosSizeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pool.posSizeOut.subarray(0, count * 4), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, partColorBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pool.colorOut.subarray(0, count * 4), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, partKindBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pool.kindOut.subarray(0, count), gl.DYNAMIC_DRAW);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    if (additive) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function render(cam, flight, fireSystem, mission, particles, time) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0.14, 0.17, 0.24, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky dome (no depth write)
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.uniformMatrix4fv(uSky.invVP, false, cam.invViewProj);
    gl.uniform3fv(uSky.camPos, cam.eye);
    gl.uniform3fv(uSky.sunDir, WORLD.sunDir);
    gl.uniform1f(uSky.time, time);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    const fireLights = fireSystem.getFireLights(time);

    // 2. Alpine canyon terrain
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(terrainProg);
    gl.uniformMatrix4fv(uTer.vp, false, cam.viewProj);
    gl.uniform3fv(uTer.camPos, cam.eye);
    gl.uniform3fv(uTer.sunDir, WORLD.sunDir);
    gl.uniform3fv(uTer.fogColor, WORLD.fogColor);
    gl.uniform4fv(uTer.fireLights, fireLights.data);
    gl.uniform1i(uTer.fireCount, fireLights.count);
    gl.bindVertexArray(terrainVao);
    gl.drawElements(gl.TRIANGLES, terrainData.indices.length, gl.UNSIGNED_INT, 0);

    // 3. Instanced 3D pine forest
    gl.useProgram(forestProg);
    gl.uniformMatrix4fv(uFor.vp, false, cam.viewProj);
    gl.uniform3fv(uFor.camPos, cam.eye);
    gl.uniform3fv(uFor.sunDir, WORLD.sunDir);
    gl.uniform3fv(uFor.fogColor, WORLD.fogColor);
    gl.uniform4fv(uFor.fireLights, fireLights.data);
    gl.uniform1i(uFor.fireCount, fireLights.count);
    gl.bindVertexArray(forestVao);
    gl.drawElementsInstanced(gl.TRIANGLES, forestData.indices.length, gl.UNSIGNED_SHORT, 0, forestData.count);

    // 4. Reflective Emerald Lake water
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(waterProg);
    gl.uniformMatrix4fv(uWat.vp, false, cam.viewProj);
    gl.uniform3fv(uWat.camPos, cam.eye);
    gl.uniform3fv(uWat.sunDir, WORLD.sunDir);
    gl.uniform3fv(uWat.fogColor, WORLD.fogColor);
    gl.uniform1f(uWat.time, time);
    gl.uniform3fv(uWat.planePos, flight.pos);
    gl.uniform1f(uWat.scooping, flight.waterSprayIntensity);
    gl.bindVertexArray(waterVao);
    gl.drawElements(gl.TRIANGLES, waterData.indices.length, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);

    // 5. Mountain airstrip + EW-415 amphibious aircraft
    gl.useProgram(solidProg);
    gl.uniformMatrix4fv(uSol.vp, false, cam.viewProj);
    gl.uniform3fv(uSol.camPos, cam.eye);
    gl.uniform3fv(uSol.sunDir, WORLD.sunDir);
    gl.uniform3fv(uSol.fogColor, WORLD.fogColor);

    drawSolid(airstripMesh, mat4Identity(), 1.0);

    const basis = basisFromEuler(flight.heading, flight.pitch, flight.roll);
    const planeModel = mat4FromBasisAndPos(basis.right, basis.up, basis.forward, flight.pos, 1.0);

    // Draw fuselage/wing in chase view; in cockpit view skip central hull roof so windscreen is crystal clear,
    // while keeping the spinning outboard twin propellers visibly framing the left & right side windows!
    if (cam.mode !== CAM_COCKPIT) {
      drawSolid(aircraftGpu.body, planeModel, 1.0);
    }

    // Retractable tricycle landing gear when deployed
    if (flight.gearPos > 0.08 && cam.mode !== CAM_COCKPIT) {
      const gearMat = mat4Multiply(planeModel, localPitchOffsetMatrix(-0.8, -0.5, (1 - flight.gearPos) * 1.1));
      drawSolid(aircraftGpu.gear, gearMat, 1.0);
    }

    // Deployable Fowler flaps
    if (cam.mode !== CAM_COCKPIT) {
      const flapAngle = -flight.flapsPos * 0.52;
      const flapMat = mat4Multiply(planeModel, localPitchOffsetMatrix(1.75, 0.72, flapAngle));
      drawSolid(aircraftGpu.flaps, flapMat, 1.0);
    }

    // Spinning twin 4-blade propellers
    for (let i = 0; i < 2; i += 1) {
      const spin = flight.propAngle * (i === 0 ? 1 : -1) + i * 0.8;
      const pMat = mat4Multiply(planeModel, localPropMatrix(aircraftGpu.propMounts[i], spin));
      drawSolid(aircraftGpu.prop, pMat, 1.0);
    }

    // Translucent spinning propeller motion-blur discs
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (let i = 0; i < 2; i += 1) {
      const pMat = mat4Multiply(planeModel, localPropMatrix(aircraftGpu.propMounts[i], 0));
      drawSolid(aircraftGpu.propDisc, pMat, 0.22 + flight.rpm * 0.16);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    // 6. Assemble dynamic glowing light beacons (aircraft nav/strobes + runway edges + live 4-box PAPI)
    const beacons = [];
    const strobeOn = (time % 1.15) < 0.18 || (time % 1.15 > 0.28 && time % 1.15 < 0.42);
    if (cam.mode !== CAM_COCKPIT) {
      for (const nl of aircraftGpu.navLights) {
        if (nl.strobe && !strobeOn) continue;
        beacons.push({
          pos: transformLocalPoint(planeModel, nl.pos),
          color: nl.color,
          size: nl.size,
          alpha: 0.95,
        });
      }
      if (flight.gearPos > 0.35) {
        for (const ll of aircraftGpu.landingLights) {
          beacons.push({
            pos: transformLocalPoint(planeModel, ll.pos),
            color: ll.color,
            size: ll.size * flight.gearPos,
            alpha: 0.95,
          });
        }
      }
    }

    // Runway edge & threshold lights
    for (const rb of runwayEdgeBeacons) {
      beacons.push(rb);
    }

    // Dynamic 4-light PAPI glideslope bar (left of Runway 36 touchdown zone)
    const papi = evaluatePapi(flight.pos);
    for (let i = 0; i < 4; i += 1) {
      const isWhite = papi.lights[i] === 'white';
      beacons.push({
        pos: [RUNWAY.papiX - i * 8.5, RUNWAY.elevation + 2.2, RUNWAY.papiZ],
        color: isWhite ? [1.0, 0.98, 0.88] : [1.0, 0.14, 0.10],
        size: 8.6,
        alpha: 1.0,
      });
    }

    // 7. Alpha-blended volume particles (smoke plumes, water spray, retardant curtains)
    const alphaCount = particles.packPool(particles.alphaPool);
    drawParticleBatch(particles.alphaPool, alphaCount, cam, false);

    // 8. Glowing 3D aerial target / glideslope rings rendered AFTER smoke so guidance gates read crisply
    const rings = mission.getRings();
    if (rings.length > 0) {
      gl.useProgram(ringProg);
      gl.uniformMatrix4fv(uRing.vp, false, cam.viewProj);
      gl.uniform3fv(uRing.camPos, cam.eye);
      gl.uniform1f(uRing.time, time);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.bindVertexArray(ringVao);
      for (const ring of rings) {
        const rModel = mat4TranslateRotateScale(ring.pos, ring.yawRad, 0, 0, [ring.radius, ring.radius, ring.radius]);
        gl.uniformMatrix4fv(uRing.model, false, rModel);
        gl.uniform4fv(uRing.color, ring.color);
        gl.drawElements(gl.TRIANGLES, torus.indices.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 9. Additive luminous flames, embers, nav strobes, runway & PAPI lights
    const addCount = particles.packPool(particles.addPool, beacons);
    drawParticleBatch(particles.addPool, addCount, cam, true);
  }

  return { render };
}
