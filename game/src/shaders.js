// GLSL ES 3.00 shaders for EmberWing supporting golden-hour sunset (uTwilight=0)
// and blue-hour twilight/dusk (uTwilight=1) across sky, terrain, forest, water, solids, and particles.

const GLSL_NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
}
float fbm(vec2 p){
  float v=0.0,a=0.5;
  for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.09+vec2(13.7,7.3);a*=0.48;}
  return v;
}`;

const GLSL_FOG_ACES = `
vec3 applyFogAndTone(vec3 col,vec3 camPos,vec3 wp,vec3 V,vec3 L,float tw,float emMask){
  float dist=length(camPos-wp);
  float fogT=1.0-exp(-max(0.0,dist-240.0)*0.00028);
  float sunA=max(dot(-V,L),0.0);
  vec3 fogD=mix(vec3(0.42,0.44,0.58),vec3(0.98,0.60,0.34),pow(sunA,1.7));
  vec3 fogN=mix(vec3(0.06,0.10,0.22),vec3(0.36,0.20,0.22),pow(sunA,1.9));
  col=mix(col,mix(fogD,fogN,tw),clamp(fogT*emMask,0.0,0.85));
  return clamp((col*(2.2*col+0.08))/(col*(2.1*col+0.55)+0.06),0.0,1.0);
}`;

export const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vNdc;
void main(){vNdc=aPos;gl_Position=vec4(aPos,0.9995,1.0);}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos,uSunDir;
uniform float uTime,uTwilight;
out vec4 fragColor;
${GLSL_NOISE}
void main(){
  vec4 fw=uInvViewProj*vec4(vNdc,1.0,1.0);
  vec3 dir=normalize(fw.xyz/fw.w-uCamPos);
  vec3 sDir=normalize(mix(uSunDir,vec3(-0.34,0.05,-0.94),uTwilight));
  float h=clamp(dir.y,-0.15,1.0),horT=pow(1.0-max(h,0.0),mix(2.6,3.5,uTwilight)),sd=max(dot(dir,sDir),0.0);
  vec3 zen=mix(vec3(0.025,0.11,0.38),vec3(0.012,0.035,0.15),uTwilight);
  vec3 mid=mix(vec3(0.16,0.33,0.64),vec3(0.045,0.10,0.28),uTwilight);
  vec3 hor=mix(vec3(1.22,0.50,0.18),vec3(0.68,0.25,0.18),uTwilight);
  vec3 col=mix(mix(zen,mid,smoothstep(0.54,0.12,h)),hor,horT);
  float sf=1.0-uTwilight*0.72;
  col+=vec3(1.22,0.60,0.20)*pow(sd,5.0)*0.92*sf+vec3(1.20,0.86,0.42)*pow(sd,36.0)*1.18*sf;
  col+=vec3(1.0,0.96,0.82)*smoothstep(0.9978,0.9994,sd)*2.8*(1.0-uTwilight*0.85);
  if(dir.y>0.015){
    vec2 uv=dir.xz/(dir.y+0.16)*1.12+vec2(uTime*0.004,-uTime*0.002);
    float c1=fbm(uv*1.35),c2=fbm(uv*2.85+vec2(4.2,-2.7)),c3=fbm(uv*5.6-vec2(1.8,3.4));
    float dens=smoothstep(0.36,0.70,c1*0.62+c2*0.28+c3*0.10)*smoothstep(0.01,0.11,dir.y)*smoothstep(0.92,0.24,dir.y);
    vec3 cSh=mix(vec3(0.18,0.18,0.40),vec3(0.035,0.055,0.15),uTwilight);
    vec3 cLt=mix(mix(vec3(1.22,0.52,0.18),vec3(1.22,0.88,0.52),pow(sd,1.4)),vec3(0.54,0.24,0.22),uTwilight);
    col=mix(col,mix(cSh,cLt,smoothstep(0.24,0.78,c2*0.68+c3*0.32+sd*0.45)),dens*0.90);
    float wsp=smoothstep(0.50,0.78,fbm(vec2(uv.x*2.4,uv.y*0.52)+vec2(8.1,-3.4)))*smoothstep(0.08,0.28,dir.y)*smoothstep(0.76,0.30,dir.y);
    col=mix(col,mix(vec3(1.08,0.66,0.38),vec3(0.36,0.22,0.32),uTwilight),wsp*0.52);
  }
  if(dir.y<0.0) col=mix(col,mix(vec3(0.40,0.30,0.28),vec3(0.05,0.08,0.16),uTwilight),clamp(-dir.y*5.0,0.0,1.0));
  col=(col*(2.2*col+0.08))/(col*(2.1*col+0.55)+0.06);
  fragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;

export const TERRAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aMeta;
uniform mat4 uViewProj;
out vec3 vWorldPos,vNormal;
out vec2 vMeta;
void main(){vWorldPos=aPos;vNormal=aNormal;vMeta=aMeta;gl_Position=uViewProj*vec4(aPos,1.0);}`;

export const TERRAIN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos,vNormal;
in vec2 vMeta;
uniform vec3 uCamPos,uSunDir,uPlanePos;
uniform float uTwilight;
uniform vec4 uFireLights[8];
uniform int uFireCount;
out vec4 fragColor;
${GLSL_NOISE}
${GLSL_FOG_ACES}
void main(){
  vec3 N=normalize(vNormal),L=normalize(uSunDir),V=normalize(uCamPos-vWorldPos);
  float elev=vWorldPos.y,slope=1.0-clamp(N.y,0.0,1.0);
  float mN=fbm(vWorldPos.xz*0.0055),gr=fbm(vWorldPos.xz*0.032);
  float sW=fbm(vWorldPos.xz*0.0085+vec2(elev*0.006,-elev*0.005));
  float rBand=sin(elev*0.14+sW*7.5)*0.5+0.5,fN=fbm(vec2((vWorldPos.x+vWorldPos.z)*0.018,elev*0.055));
  N=normalize(N+vec3((gr-0.5)*0.24,0.0,(fN-0.5)*0.24)*(0.4+slope*1.4));
  vec3 shore=mix(vec3(0.32,0.29,0.24),vec3(0.58,0.49,0.37),smoothstep(0.5,4.2,elev));
  vec3 pFlr=mix(vec3(0.09,0.24,0.13),vec3(0.24,0.39,0.16),gr*0.65+mN*0.35);
  vec3 frst=mix(pFlr,vec3(0.33,0.41,0.19),smoothstep(0.55,0.80,mN)*(1.0-slope));
  vec3 rock=mix(vec3(0.27,0.24,0.27),vec3(0.56,0.45,0.39),rBand*0.52+fN*0.48);
  vec3 snow=mix(vec3(0.84,0.90,0.99),vec3(1.0,0.94,0.88),clamp(dot(N,L)*1.2,0.0,1.0));
  vec3 alb=mix(shore,frst,smoothstep(3.2,16.0,elev));
  alb=mix(alb,rock,smoothstep(0.18,0.44,slope+(gr-0.5)*0.08));
  alb=mix(alb,rock*0.95,smoothstep(182.0,248.0,elev));
  float sLine=218.0+(mN-0.5)*44.0;
  alb=mix(alb,snow,smoothstep(sLine,sLine+56.0,elev)*(1.0-smoothstep(0.40,0.66,slope)));
  alb=mix(alb,vec3(0.25,0.27,0.23),vMeta.y*0.85);
  vec3 fGlow=vec3(0.0);float sc=0.0;
  for(int i=0;i<8;i++){
    if(i>=uFireCount) break;
    vec3 toF=uFireLights[i].xyz+vec3(0.0,18.0,0.0)-vWorldPos;
    float d=length(toF),fi=uFireLights[i].w;
    fGlow+=vec3(1.5,0.46,0.08)*(fi/(1.0+d*d*0.000042))*max(dot(N,normalize(toF)),0.18)*1.55;
    sc=max(sc,smoothstep(145.0,25.0,d)*clamp(fi*0.9+0.25,0.0,1.0));
  }
  alb=mix(alb,vec3(0.10,0.08,0.07),sc*0.72);
  float sh=1.0,hAb=uPlanePos.y-elev;
  if(hAb>-1.0&&hAb<140.0){
    vec2 scP=uPlanePos.xz-L.xz*(max(0.0,hAb)/max(0.22,L.y));
    float rS=13.0+max(0.0,hAb)*0.16;
    sh=1.0-(1.0-smoothstep(rS*0.35,rS,length(vWorldPos.xz-scP)))*0.48*(1.0-smoothstep(12.0,130.0,hAb));
  }
  float ndl=max(dot(N,L),0.0)*sh,bk=max(dot(N,normalize(vec3(-L.x,0.30,-L.z))),0.0);
  vec3 sunC=mix(vec3(1.42,0.94,0.54),vec3(0.55,0.34,0.30),uTwilight);
  vec3 hemi=mix(mix(vec3(0.15,0.14,0.22),vec3(0.04,0.06,0.14),uTwilight),mix(vec3(0.28,0.46,0.74),vec3(0.12,0.22,0.44),uTwilight),N.y*0.5+0.5)*mix(0.70,0.82,uTwilight);
  vec3 col=alb*(sunC*ndl+hemi+mix(vec3(0.16,0.14,0.22),vec3(0.08,0.12,0.24),uTwilight)*bk)+alb*fGlow*1.15+fGlow*0.24;
  fragColor=vec4(applyFogAndTone(col,uCamPos,vWorldPos,V,L,uTwilight,1.0),1.0);
}`;

export const FOREST_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInstPosScale;
layout(location=4) in float aInstTint;
uniform mat4 uViewProj;
out vec3 vWorldPos,vNormal,vColor;
void main(){
  vec3 wp=aInstPosScale.xyz+aPos*aInstPosScale.w;
  vWorldPos=wp;vNormal=aNormal;vColor=aColor*aInstTint;gl_Position=uViewProj*vec4(wp,1.0);
}`;

export const FOREST_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos,vNormal,vColor;
uniform vec3 uCamPos,uSunDir;
uniform float uTwilight;
uniform vec4 uFireLights[8];
uniform int uFireCount;
out vec4 fragColor;
${GLSL_FOG_ACES}
void main(){
  vec3 N=normalize(vNormal),L=normalize(uSunDir),V=normalize(uCamPos-vWorldPos),alb=vColor,fg=vec3(0.0);
  float sc=0.0;
  for(int i=0;i<8;i++){
    if(i>=uFireCount) break;
    float d=length(uFireLights[i].xyz-vWorldPos),fi=uFireLights[i].w;
    fg+=vec3(1.4,0.45,0.08)*(fi/(1.0+d*d*0.000075))*1.4;
    sc=max(sc,smoothstep(130.0,30.0,d)*clamp(fi,0.0,1.0));
  }
  alb=mix(alb,vec3(0.09,0.07,0.06),sc*0.8);
  vec3 sunC=mix(vec3(1.36,0.92,0.52),vec3(0.45,0.28,0.28),uTwilight);
  vec3 ambC=mix(vec3(0.20,0.29,0.42),vec3(0.07,0.13,0.28),uTwilight);
  vec3 lit=alb*(sunC*max(dot(N,L),0.0)+ambC)+fg*0.45;
  fragColor=vec4(applyFogAndTone(lit,uCamPos,vWorldPos,V,L,uTwilight,1.0),1.0);
}`;

export const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
out vec3 vWorldPos;
void main(){vWorldPos=aPos;gl_Position=uViewProj*vec4(aPos,1.0);}`;

export const WATER_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
uniform vec3 uCamPos,uSunDir,uPlanePos,uPlaneFwd;
uniform float uTime,uTwilight,uScooping;
out vec4 fragColor;
${GLSL_FOG_ACES}
float wave(vec2 p,float t){
  return sin(p.x*0.14+t*1.5+cos(p.y*0.08)*1.2)*0.42+sin(p.y*0.21-t*1.2+p.x*0.07)*0.32
        +sin((p.x-p.y)*0.31+t*2.2)*0.16+sin((p.x*0.58+p.y*0.42)-t*3.1)*0.10;
}
float lakeHW(float z){return (185.0+sin(z*0.0024+0.6)*42.0)*smoothstep(-1550.0,-950.0,z)*smoothstep(1450.0,900.0,z);}
void main(){
  vec2 p=vWorldPos.xz;float e=0.55,wC=wave(p,uTime);
  vec3 N=normalize(vec3((wC-wave(p+vec2(e,0.0),uTime))*0.20,1.0,(wC-wave(p+vec2(0.0,e),uTime))*0.20));
  vec3 V=normalize(uCamPos-vWorldPos),L=normalize(uSunDir),R=reflect(-V,N),H=normalize(L+V);
  float cxL=sin(p.y*0.00175)*145.0-cos(p.y*0.00095)*55.0,bDist=max(12.0,lakeHW(p.y))-abs(p.x-cxL);
  float inSh=smoothstep(-6.0,2.0,bDist)*smoothstep(22.0,2.5,bDist);
  float shT=smoothstep(-28.0,4.0,bDist)*(1.0-smoothstep(4.0,46.0,bDist));
  float foam=inSh*(0.55+0.45*sin(bDist*0.50-uTime*2.4+wC*2.0))*0.58*(1.0-uTwilight*0.45);
  float fr=0.08+0.92*pow(1.0-max(dot(N,V),0.0),3.6);
  vec3 deepW=mix(vec3(0.02,0.28,0.44),vec3(0.015,0.07,0.18),uTwilight);
  vec3 shalW=mix(vec3(0.06,0.48,0.52),vec3(0.03,0.14,0.26),uTwilight);
  vec3 sRef=mix(mix(vec3(0.10,0.38,0.72),vec3(0.96,0.62,0.36),pow(1.0-clamp(R.y,0.0,1.0),2.3)),
                mix(vec3(0.04,0.10,0.26),vec3(0.48,0.22,0.20),pow(1.0-clamp(R.y,0.0,1.0),2.8)),uTwilight);
  float sp=pow(max(dot(N,H),0.0),34.0)*1.15+pow(max(dot(N,H),0.0),220.0)*3.4;
  vec3 col=mix(mix(deepW,shalW,shT),sRef,clamp(fr*0.58,0.0,0.66))+mix(vec3(1.08,0.85,0.46),vec3(0.75,0.38,0.24),uTwilight)*sp*(1.0-uTwilight*0.65);
  col=mix(col,mix(vec3(0.93,0.97,1.0),vec3(0.45,0.55,0.72),uTwilight),clamp(foam,0.0,0.68));
  if(uPlanePos.y<145.0){
    vec2 sc=uPlanePos.xz-L.xz*(max(0.0,uPlanePos.y)/max(0.22,L.y)),rel=p-sc;
    vec2 f2=normalize(uPlaneFwd.xz+vec2(0.0001)),r2=vec2(-f2.y,f2.x);
    float al=dot(rel,f2),ac=dot(rel,r2),rs=1.0+max(0.0,uPlanePos.y)*0.015;
    float sh=clamp(exp(-(al*al)/(16.0*rs)-(ac*ac)/(155.0*rs))+exp(-(al*al)/(85.0*rs)-(ac*ac)/(14.0*rs)),0.0,1.0);
    col*=(1.0-sh*(1.0-smoothstep(8.0,135.0,uPlanePos.y))*0.52);
  }
  if(uScooping>0.05){
    vec2 rel=p-uPlanePos.xz,f2=normalize(uPlaneFwd.xz+vec2(0.0001)),r2=vec2(-f2.y,f2.x);
    float beh=-dot(rel,f2),side=abs(dot(rel,r2));
    if(beh>-6.0&&beh<210.0){
      float hw=2.0+max(0.0,beh)*0.25;
      float wk=exp(-pow((side-hw)/(1.8+max(0.0,beh)*0.028),2.0))+exp(-pow(side/(2.5+max(0.0,beh)*0.022),2.0))*0.78+exp(-pow((side-(10.4+max(0.0,beh)*0.14))/1.6,2.0))*0.58;
      col=mix(col,vec3(0.96,0.99,1.0),clamp(wk*(0.66+0.34*sin(beh*0.65-uTime*18.0+side*0.45))*smoothstep(-6.0,3.0,beh)*(1.0-smoothstep(55.0,200.0,beh))*uScooping,0.0,0.94));
    }
  }
  fragColor=vec4(applyFogAndTone(col,uCamPos,vWorldPos,V,L,uTwilight,1.0),0.96);
}`;

export const SOLID_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
uniform mat4 uModel,uViewProj;
out vec3 vWorldPos,vNormal;
out vec4 vColor;
void main(){vec4 wp=uModel*vec4(aPos,1.0);vWorldPos=wp.xyz;vNormal=normalize(mat3(uModel)*aNormal);vColor=aColor;gl_Position=uViewProj*wp;}`;

export const SOLID_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos,vNormal;
in vec4 vColor;
uniform vec3 uCamPos,uSunDir,uPlanePos;
uniform float uReceiveShadow,uTwilight,uAlpha;
out vec4 fragColor;
${GLSL_FOG_ACES}
void main(){
  vec3 N=normalize(vNormal),L=normalize(uSunDir),V=normalize(uCamPos-vWorldPos),H=normalize(L+V);
  float sh=1.0;
  if(uReceiveShadow>0.5){
    float hA=uPlanePos.y-vWorldPos.y;
    if(hA>-0.5&&hA<110.0){
      vec2 sc=uPlanePos.xz-L.xz*(max(0.0,hA)/max(0.22,L.y));
      float rS=13.0+max(0.0,hA)*0.14;
      sh=1.0-(1.0-smoothstep(rS*0.35,rS,length(vWorldPos.xz-sc)))*0.52*(1.0-smoothstep(10.0,105.0,hA));
    }
  }
  float ndl=max(dot(N,L),0.0)*sh,fill=max(dot(N,normalize(vec3(0.45,0.65,0.60))),0.0)*0.42;
  float sp=pow(max(dot(N,H),0.0),40.0)*0.65,rim=pow(1.0-max(dot(N,V),0.0),2.6)*0.30;
  vec3 sunC=mix(vec3(1.32,0.98,0.64),vec3(0.68,0.46,0.38),uTwilight);
  vec3 fillC=mix(vec3(0.92,0.86,0.80),vec3(0.32,0.44,0.72),uTwilight);
  vec3 hemi=mix(mix(vec3(0.28,0.26,0.30),vec3(0.10,0.14,0.24),uTwilight),mix(vec3(0.58,0.68,0.88),vec3(0.26,0.38,0.68),uTwilight),N.y*0.5+0.5);
  vec3 col=vColor.rgb*(sunC*ndl+fillC*fill+hemi*0.64)+mix(vec3(1.0,0.88,0.64),vec3(0.66,0.76,1.0),uTwilight)*(sp+rim)+vColor.rgb*vColor.a*(1.75+uTwilight*1.25);
  fragColor=vec4(applyFogAndTone(col,uCamPos,vWorldPos,V,L,uTwilight,1.0-vColor.a*0.78),uAlpha);
}`;

export const RING_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel,uViewProj;
out vec3 vNormal,vWorldPos;
void main(){vec4 wp=uModel*vec4(aPos,1.0);vWorldPos=wp.xyz;vNormal=normalize(mat3(uModel)*aNormal);gl_Position=uViewProj*wp;}`;

export const RING_FS = `#version 300 es
precision highp float;
in vec3 vNormal,vWorldPos;
uniform vec3 uCamPos;
uniform vec4 uRingColor;
uniform float uTime;
out vec4 fragColor;
void main(){
  float edge=0.55+0.45*pow(1.0-abs(dot(normalize(vNormal),normalize(uCamPos-vWorldPos))),1.5);
  fragColor=vec4(uRingColor.rgb*edge*(0.85+0.15*sin(uTime*4.2+vWorldPos.y*0.08))*1.48,uRingColor.a);
}`;

export const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPosSize;
layout(location=2) in vec4 aColor;
layout(location=3) in float aKind;
uniform mat4 uViewProj;
uniform vec3 uCamPos,uCamRight,uCamUp;
out vec2 vUv;
out vec4 vColor;
out float vKind;
void main(){
  vec3 wp=aPosSize.xyz+uCamRight*(aCorner.x*aPosSize.w)+uCamUp*(aCorner.y*aPosSize.w);
  float nf=(aKind>1.5&&aKind<2.5)?1.0:smoothstep(9.0,24.0,length(aPosSize.xyz-uCamPos));
  vUv=aCorner;vColor=vec4(aColor.rgb,aColor.a*nf);vKind=aKind;gl_Position=uViewProj*vec4(wp,1.0);
}`;

export const PARTICLE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
in float vKind;
out vec4 fragColor;
void main(){
  float r=length(vUv);if(r>1.0) discard;
  float a=0.0;vec3 c=vColor.rgb;
  if(vKind<0.5){c*=clamp(vUv.y*0.35+0.65,0.45,1.12);a=pow(1.0-r*r,1.55)*vColor.a;}
  else if(vKind<1.5){c=mix(c,vec3(1.0,0.97,0.80),exp(-r*r*5.2)*0.85);a=pow(1.0-r,1.35)*vColor.a;}
  else if(vKind<2.5){float core=exp(-r*r*7.5),halo=pow(1.0-r,2.2)*0.68;c=mix(c,vec3(1.0,1.0,0.96),core*0.9);a=clamp((core+halo)*vColor.a,0.0,1.0);}
  else{c+=vec3(smoothstep(0.4,-0.4,vUv.y)*0.14);a=pow(1.0-r*r,1.3)*vColor.a;}
  fragColor=vec4(c,a);
}`;
