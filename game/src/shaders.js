// All GLSL ES 3.00 shaders for EmberWing:
// 1. Golden-hour atmospheric scattering sky dome with volumetric sunset cloud bands & sun halo
// 2. Alpine canyon terrain with elevation/slope biomes, sunlit highlights & dynamic wildfire point lights
// 3. Instanced 3D pine forest shader with fire-scorch darkening and ember rim glow
// 4. Reflective Emerald Canyon Lake water with animated ripples, Fresnel sky reflection & sun shimmer
// 5. Lit PBR-inspired aircraft, propeller, and mountain airstrip geometry shader
// 6. Glowing 3D aerial waypoint/target rings and runway/PAPI light beacons
// 7. Soft procedural billboard particle shader for flames, smoke columns, embers, spray & retardant

export const SKY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
out vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.9995, 1.0);
}
`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTime;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.07 + vec2(17.1, 9.3);
    a *= 0.48;
  }
  return v;
}

void main() {
  vec4 farWorld = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(farWorld.xyz / farWorld.w - uCamPos);
  vec3 sunDir = normalize(uSunDir);

  float h = clamp(dir.y, -0.15, 1.0);
  float horizonT = pow(1.0 - max(h, 0.0), 2.8);
  float sunDot = max(dot(dir, sunDir), 0.0);

  // Vibrant golden-hour alpine sky: deep twilight cobalt zenith -> warm apricot/gold horizon
  vec3 zenith = vec3(0.06, 0.18, 0.46);
  vec3 midSky = vec3(0.24, 0.42, 0.68);
  vec3 horizon = vec3(1.06, 0.56, 0.25);
  vec3 col = mix(zenith, midSky, smoothstep(0.58, 0.15, h));
  col = mix(col, horizon, horizonT);

  // Blazing low golden-hour alpine sun & rich amber Mie scattering glow
  vec3 sunGlow = vec3(1.15, 0.68, 0.26) * pow(sunDot, 5.5) * 0.85;
  vec3 sunHalo = vec3(1.15, 0.86, 0.45) * pow(sunDot, 36.0) * 1.15;
  vec3 sunCore = vec3(1.0, 0.97, 0.84) * smoothstep(0.9978, 0.9994, sunDot) * 2.8;
  col += sunGlow + sunHalo + sunCore;

  // High-altitude sunlit sunset cloud layers
  if (dir.y > 0.025) {
    vec2 uv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.004, -uTime * 0.002);
    float c1 = fbm(uv * 1.4);
    float c2 = fbm(uv * 2.9 + vec2(4.2, -2.7));
    float density = smoothstep(0.47, 0.78, c1 * 0.72 + c2 * 0.28) * smoothstep(0.025, 0.20, dir.y) * smoothstep(0.95, 0.32, dir.y);
    vec3 cloudShadow = vec3(0.36, 0.32, 0.48);
    vec3 cloudLit = mix(vec3(1.05, 0.68, 0.36), vec3(1.08, 0.94, 0.68), pow(sunDot, 1.8));
    float rim = smoothstep(0.32, 0.84, c2 + sunDot * 0.42);
    vec3 cloudCol = mix(cloudShadow, cloudLit, rim);
    col = mix(col, cloudCol, density * 0.82);
  }

  // Below horizon haze match
  if (dir.y < 0.0) {
    col = mix(col, vec3(0.42, 0.32, 0.30), clamp(-dir.y * 5.0, 0.0, 1.0));
  }

  // Balanced ACES-inspired contrast curve preserving golden saturation
  col = (col * (2.2 * col + 0.08)) / (col * (2.1 * col + 0.55) + 0.06);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const TERRAIN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aMeta;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vMeta;

void main() {
  vWorldPos = aPos;
  vNormal = aNormal;
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const TERRAIN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vMeta;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform vec4 uFireLights[8]; // xyz = world pos, w = intensity (0..1.5)
uniform int uFireCount;

out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);
  float elev = vWorldPos.y;
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);
  float runwayMask = vMeta.y;

  // Procedural micro-detail variation across slopes and organic alpine granite faces
  float grain = noise(vWorldPos.xz * 0.024) * 0.62 + noise(vWorldPos.xz * 0.085) * 0.38;
  float cliffVar = noise(vWorldPos.xz * 0.011 + vec2(elev * 0.014, -elev * 0.009)) * 0.65 + grain * 0.35;

  // Biome layers: golden-pebble shore -> lush pine alpine forest -> sunlit granite cliffs -> crisp snow peaks
  vec3 shoreCol = vec3(0.54, 0.45, 0.34);
  vec3 forestCol = mix(vec3(0.11, 0.29, 0.15), vec3(0.22, 0.38, 0.18), grain);
  vec3 rockCol = mix(vec3(0.32, 0.28, 0.29), vec3(0.54, 0.45, 0.40), cliffVar);
  vec3 snowCol = vec3(0.96, 0.95, 0.94);
  vec3 padCol = vec3(0.26, 0.28, 0.24);

  vec3 albedo = mix(shoreCol, forestCol, smoothstep(2.0, 16.0, elev));
  albedo = mix(albedo, rockCol, smoothstep(0.20, 0.46, slope));
  albedo = mix(albedo, rockCol * 0.95, smoothstep(185.0, 255.0, elev));
  albedo = mix(albedo, snowCol, smoothstep(225.0, 295.0, elev) * (1.0 - smoothstep(0.44, 0.70, slope)));
  albedo = mix(albedo, padCol, runwayMask * 0.85);

  // Wildfire scorch mark & dynamic flickering orange-amber point illumination
  vec3 fireGlow = vec3(0.0);
  float scorch = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= uFireCount) break;
    vec3 fPos = uFireLights[i].xyz;
    float fInt = uFireLights[i].w;
    vec3 toFire = fPos + vec3(0.0, 18.0, 0.0) - vWorldPos;
    float d = length(toFire);
    float atten = fInt / (1.0 + d * d * 0.000042);
    float ndf = max(dot(N, normalize(toFire)), 0.18);
    fireGlow += vec3(1.5, 0.46, 0.08) * atten * ndf * 1.55;
    scorch = max(scorch, smoothstep(145.0, 25.0, d) * clamp(fInt * 0.9 + 0.25, 0.0, 1.0));
  }
  albedo = mix(albedo, vec3(0.10, 0.08, 0.07), scorch * 0.72);

  // Crisp golden-hour key sun + rich alpine blue sky bounce
  float ndl = max(dot(N, L), 0.0);
  vec3 sunLight = vec3(1.38, 0.92, 0.54) * ndl;
  vec3 hemiLight = mix(vec3(0.16, 0.14, 0.20), vec3(0.28, 0.44, 0.70), N.y * 0.5 + 0.5) * 0.70;

  float backLight = max(dot(N, normalize(vec3(-L.x, 0.30, -L.z))), 0.0);
  vec3 col = albedo * (sunLight + hemiLight + vec3(0.16, 0.14, 0.22) * backLight) + albedo * fireGlow * 1.15 + fireGlow * 0.24;

  // Lighter aerial perspective keeping foreground pines & ridges punchy and clear
  float dist = length(uCamPos - vWorldPos);
  float fogT = 1.0 - exp(-max(0.0, dist - 240.0) * 0.00028);
  float sunAlign = max(dot(-V, L), 0.0);
  vec3 fogCol = mix(vec3(0.42, 0.44, 0.58), vec3(0.98, 0.62, 0.38), pow(sunAlign, 1.7));
  col = mix(col, fogCol, clamp(fogT, 0.0, 0.86));

  col = (col * (2.2 * col + 0.08)) / (col * (2.1 * col + 0.55) + 0.06);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const FOREST_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec4 aInstPosScale; // xyz pos, w scale
layout(location = 4) in float aInstTint;

uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;

void main() {
  vec3 worldPos = aInstPosScale.xyz + aPos * aInstPosScale.w;
  vWorldPos = worldPos;
  vNormal = aNormal;
  vColor = aColor * aInstTint;
  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

export const FOREST_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform vec4 uFireLights[8];
uniform int uFireCount;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  vec3 albedo = vColor;
  vec3 fireGlow = vec3(0.0);
  float scorch = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= uFireCount) break;
    vec3 fPos = uFireLights[i].xyz;
    float fInt = uFireLights[i].w;
    float d = length(fPos - vWorldPos);
    float atten = fInt / (1.0 + d * d * 0.000075);
    fireGlow += vec3(1.4, 0.45, 0.08) * atten * 1.4;
    scorch = max(scorch, smoothstep(130.0, 30.0, d) * clamp(fInt, 0.0, 1.0));
  }
  albedo = mix(albedo, vec3(0.09, 0.07, 0.06), scorch * 0.8);

  float ndl = max(dot(N, L), 0.0);
  vec3 lit = albedo * (vec3(1.36, 0.92, 0.52) * ndl + vec3(0.20, 0.29, 0.42)) + fireGlow * 0.45;

  float dist = length(uCamPos - vWorldPos);
  float fogT = 1.0 - exp(-max(0.0, dist - 240.0) * 0.00028);
  float sunAlign = max(dot(-V, L), 0.0);
  vec3 fogCol = mix(vec3(0.42, 0.44, 0.58), vec3(0.98, 0.62, 0.38), pow(sunAlign, 1.7));
  vec3 col = mix(lit, fogCol, clamp(fogT, 0.0, 0.86));

  col = (col * (2.2 * col + 0.08)) / (col * (2.1 * col + 0.55) + 0.06);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export const WATER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vWorldPos;
void main() {
  vWorldPos = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uTime;
uniform vec3 uPlanePos;
uniform float uScooping;

out vec4 fragColor;

float wave(vec2 p, float t) {
  float w = 0.0;
  w += sin(p.x * 0.14 + t * 1.45 + cos(p.y * 0.08) * 1.2) * 0.45;
  w += sin(p.y * 0.19 - t * 1.15 + p.x * 0.06) * 0.35;
  w += sin((p.x - p.y) * 0.27 + t * 2.1) * 0.20;
  return w;
}

void main() {
  vec2 p = vWorldPos.xz;
  float eps = 0.65;
  float wC = wave(p, uTime);
  float wX = wave(p + vec2(eps, 0.0), uTime);
  float wZ = wave(p + vec2(0.0, eps), uTime);
  vec3 N = normalize(vec3((wC - wX) * 0.16, 1.0, (wC - wZ) * 0.16));

  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 R = reflect(-V, N);

  // Vibrant glacial emerald-turquoise lake with rich sky reflection & shimmering golden sun path
  float fresnel = 0.10 + 0.90 * pow(1.0 - max(dot(N, V), 0.0), 3.6);
  vec3 deepWater = vec3(0.03, 0.27, 0.36);
  vec3 skyReflect = mix(vec3(0.12, 0.34, 0.62), vec3(1.02, 0.60, 0.32), pow(1.0 - clamp(R.y, 0.0, 1.0), 2.2));

  // Sparkling golden sun reflection path on lake ripples
  vec3 H = normalize(L + V);
  float specBroad = pow(max(dot(N, H), 0.0), 32.0) * 1.15;
  float specSharp = pow(max(dot(N, H), 0.0), 220.0) * 3.2;
  vec3 sunGlint = vec3(1.05, 0.84, 0.46) * (specBroad + specSharp);

  vec3 col = mix(deepWater, skyReflect, clamp(fresnel * 0.78, 0.0, 0.86)) + sunGlint;

  // Dynamic white hull wake ring when scooping water on the lake
  if (uScooping > 0.05) {
    float wakeD = length(vWorldPos.xz - uPlanePos.xz);
    float foam = smoothstep(28.0, 3.0, wakeD) * (0.55 + 0.45 * sin(wakeD * 0.9 - uTime * 14.0));
    col = mix(col, vec3(0.92, 0.98, 1.0), foam * uScooping * 0.78);
  }

  float dist = length(uCamPos - vWorldPos);
  float fogT = 1.0 - exp(-max(0.0, dist - 240.0) * 0.00028);
  float sunAlign = max(dot(-V, L), 0.0);
  vec3 fogCol = mix(vec3(0.42, 0.44, 0.58), vec3(0.98, 0.62, 0.38), pow(sunAlign, 1.7));
  col = mix(col, fogCol, clamp(fogT, 0.0, 0.86));

  col = (col * (2.2 * col + 0.08)) / (col * (2.1 * col + 0.55) + 0.06);
  fragColor = vec4(clamp(col, 0.0, 1.0), 0.96);
}
`;

export const SOLID_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aColor; // rgb albedo, a emissive factor

uniform mat4 uModel;
uniform mat4 uViewProj;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vColor;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor;
  gl_Position = uViewProj * wp;
}
`;

export const SOLID_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vColor;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uAlpha;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 H = normalize(L + V);

  float ndl = max(dot(N, L), 0.0);
  float fill = max(dot(N, normalize(vec3(0.45, 0.65, 0.60))), 0.0) * 0.42;
  float spec = pow(max(dot(N, H), 0.0), 40.0) * 0.65;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6) * 0.28;

  vec3 hemi = mix(vec3(0.28, 0.26, 0.30), vec3(0.58, 0.68, 0.88), N.y * 0.5 + 0.5);
  vec3 diffuse = vColor.rgb * (vec3(1.32, 0.98, 0.64) * ndl + vec3(0.92, 0.86, 0.80) * fill + hemi * 0.62);
  vec3 specular = vec3(1.0, 0.88, 0.64) * (spec + rim);
  vec3 col = diffuse + specular + vColor.rgb * vColor.a * 1.75;

  float dist = length(uCamPos - vWorldPos);
  float fogT = 1.0 - exp(-max(0.0, dist - 260.0) * 0.00026);
  float sunAlign = max(dot(-V, L), 0.0);
  vec3 fogCol = mix(vec3(0.42, 0.44, 0.58), vec3(0.98, 0.62, 0.38), pow(sunAlign, 1.7));
  col = mix(col, fogCol, clamp(fogT * (1.0 - vColor.a * 0.65), 0.0, 0.82));

  col = (col * (2.2 * col + 0.08)) / (col * (2.1 * col + 0.55) + 0.06);
  fragColor = vec4(clamp(col, 0.0, 1.0), uAlpha);
}
`;

export const RING_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;

uniform mat4 uModel;
uniform mat4 uViewProj;

out vec3 vNormal;
out vec3 vWorldPos;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  gl_Position = uViewProj * wp;
}
`;

export const RING_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorldPos;

uniform vec3 uCamPos;
uniform vec4 uRingColor;
uniform float uTime;

out vec4 fragColor;

void main() {
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 N = normalize(vNormal);
  float edge = 0.55 + 0.45 * pow(1.0 - abs(dot(N, V)), 1.5);
  float pulse = 0.85 + 0.15 * sin(uTime * 4.2 + vWorldPos.y * 0.08);
  vec3 col = uRingColor.rgb * edge * pulse * 1.45;
  fragColor = vec4(col, uRingColor.a);
}
`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;      // quad corner [-1..1]
layout(location = 1) in vec4 aPosSize;     // xyz world pos, w billboard radius
layout(location = 2) in vec4 aColor;       // rgba
layout(location = 3) in float aKind;       // 0=smoke, 1=fire, 2=ember/glow, 3=water/retardant

uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vUv;
out vec4 vColor;
out float vKind;

void main() {
  vec3 worldPos = aPosSize.xyz
    + uCamRight * (aCorner.x * aPosSize.w)
    + uCamUp * (aCorner.y * aPosSize.w);
  float camDist = length(aPosSize.xyz - uCamPos);
  // Prevent near-camera billboard puffs from washing out the pilot or chase lens
  float nearFade = (aKind > 1.5 && aKind < 2.5) ? 1.0 : smoothstep(9.0, 24.0, camDist);
  vUv = aCorner;
  vColor = vec4(aColor.rgb, aColor.a * nearFade);
  vKind = aKind;
  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
in float vKind;

out vec4 fragColor;

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;

  float alpha = 0.0;
  vec3 col = vColor.rgb;

  if (vKind < 0.5) {
    // Soft billowing smoke puff with subtle sunlit upper rim
    float soft = pow(1.0 - r * r, 1.55);
    float topLit = clamp(vUv.y * 0.35 + 0.65, 0.45, 1.12);
    col *= topLit;
    alpha = soft * vColor.a;
  } else if (vKind < 1.5) {
    // Luminous wildfire tongue: white-hot core -> blazing orange -> crimson edge
    float core = exp(-r * r * 5.2);
    float body = pow(1.0 - r, 1.35);
    col = mix(vColor.rgb, vec3(1.0, 0.97, 0.80), core * 0.85);
    alpha = body * vColor.a;
  } else if (vKind < 2.5) {
    // Crisp glowing beacon / nav strobe / ember spark halo
    float core = exp(-r * r * 7.5);
    float halo = pow(1.0 - r, 2.2) * 0.65;
    col = mix(vColor.rgb, vec3(1.0, 1.0, 0.96), core * 0.9);
    alpha = clamp((core + halo) * vColor.a, 0.0, 1.0);
  } else {
    // Water spray & aerial retardant mist curtain
    float puff = pow(1.0 - r * r, 1.3);
    float highlight = smoothstep(0.4, -0.4, vUv.y) * 0.14;
    col += vec3(highlight);
    alpha = puff * vColor.a;
  }

  fragColor = vec4(col, alpha);
}
`;
