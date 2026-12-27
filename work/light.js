import { pierLamps, quayAmber, quayBlue } from './pier-light.js';
import * as T from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import skyData from './sky.hdr';
import sunset from './sky-sunset.webp';
import day from './sky-day.webp';
import dusk from './sky-dusk.webp';
const V = T.Vector3;
export const looks = [
  {
    name: 'After rain',
    map: sunset,
    dir: [-1, 0.34, -0.506],
    sun: 0xffb167,
    energy: 9.26,
    ambient: 0xa5d2ff,
    base: 0xd6b696,
    fill: 0.71,
    fog: 0xe2ad82,
    air: 0.00825,
    environment: 0.505,
    exposure: 1.036,
    wet: 1,
  },
  {
    name: 'Daylight',
    map: day,
    dir: [-0.75, 0.88, -0.82],
    sun: 0xffe9cb,
    energy: 4.58,
    ambient: 0xd5e6ff,
    base: 0xcabdae,
    fill: 0.72,
    fog: 0xa4b9ce,
    air: 0.0059,
    environment: 0.58,
    exposure: 0.95,
    wet: 0,
  },
  {
    name: 'Blue hour',
    map: dusk,
    dir: [-0.54, 0.69, -0.97],
    sun: 0x7eafff,
    energy: 1.61,
    ambient: 0x84a9ef,
    base: 0xc5a390,
    fill: 0.44,
    fog: 0x495b76,
    air: 0.0094,
    environment: 0.235,
    exposure: 1.15,
    wet: 1.08,
  },
  {
    name: 'Night rain',
    map: dusk,
    dir: [-0.68, 0.665, -0.59],
    sun: 0x5fcaff,
    energy: 2.08,
    ambient: 0x66b8ff,
    base: 0xd6837e,
    fill: 0.42,
    fog: 0x244769,
    air: 0.0198,
    environment: 0.212,
    exposure: 1.18,
    wet: 1,
  },
];
// Adapt the PCF disk to receiver distance. A toe against the grip casts a sharp edge,
// while the rider's arm and the tree canopy cast wider penumbrae.
export function softShadow() {
  const source = T.ShaderChunk.shadowmap_pars_fragment;
  const marker = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
  const start = source.indexOf(marker);
  if (start === -1 || source.includes('soleBlocker')) return;
  const end = source.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start);
  if (end < 0) return;
  T.ShaderChunk.shadowmap_pars_fragment =
    source.slice(0, start) +
    marker +
    `
    vec2 px=1./shadowMapSize;
    vec2 coord=shadowCoord.xy;
    float depth=shadowCoord.z;
    float soleBlocker=0.,hits=0.;
    float maxDisk=clamp(shadowRadius*2.5,1.3,10.);
    vec2 dir=vec2(1.,0.);
    // Estimate penumbra from the blocker distance in the directional depth map.
    for(int k=0;k<5;k++){
     float z=unpackRGBAToDepth(texture2D(shadowMap,coord+dir*(px*maxDisk*(float(k)*.235))));
     float dd=depth-z;
     float valid=step(.00004,dd);
     hits+=valid;
     soleBlocker+=max(0.,dd)*valid;
     dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    float radius=clamp((soleBlocker/max(hits,1.))*shadowRadius*82.,.95,maxDisk);
    float phi=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*1.35;
    dir=vec2(cos(phi),sin(phi));
    float coverage=0.;
    for(int k=0;k<16;k++){
      float t=(float(k)+.5)*.0625;
      coverage+=texture2DCompare(shadowMap,coord+px*dir*(radius*sqrt(t)),depth);
      dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    }
    shadow=coverage*.0625;
    ` +
    source.slice(end);
}
function skyDome(scene, rig) {
  const loader = new T.TextureLoader();
  const skies = looks.map((o) => {
    const tex = loader.load(o.map);
    tex.wrapS = T.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  });
  const uniforms = {
    lightDir: { value: rig.direction },
    clouds: { value: skies[1] },
    sky: { value: skies[0] },
    phase: { value: 0 },
    mode: { value: 0 },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 50, 25),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `
   varying vec3 v;
   void main(){
    v=position;
    gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*v,1.)).xyww;
   }`,
      fragmentShader: `
   varying vec3 v;
   uniform vec3 lightDir;
   uniform sampler2D sky, clouds;
   uniform float mode,phase;
   // Remove the false derivative across the equirectangular seam.
   vec3 skyLod(sampler2D pic,vec2 uv){
      vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);
      return textureGrad(pic,uv,dx,dy).rgb;
   }
   void main(){
    vec3 dir=normalize(v);
    float d=distance(dir,lightDir);
    float h=max(dir.y,0.);
    vec2 l=normalize(lightDir.xz);
    float lng=atan(dot(dir.xz,vec2(-l.y,l.x)),dot(dir.xz,l))*.15915494;
    float elev=asin(clamp(h,0.,1.))*.63661977;
    float azimuth=.5996;
    if(mode<.5)elev=mix(elev,.048+elev*.825,smoothstep(.03,.6,elev));
    else if(mode>1.5)azimuth=.735;
    vec3 c=skyLod(sky,vec2(lng+azimuth,clamp(elev,.006,.998))).rgb;
    c=pow(c/max(vec3(.04),1.-c),vec3(2.));
    if(mode<.5){
     vec3 vapour=skyLod(clouds,vec2(lng+.205+phase*.00032,clamp(elev*.89,.004,.99))).rgb;
     float density=smoothstep(.489,.589,vapour.r);
     c=min(c,vec3(3.))*vec3(.096,.193,.322);
     vec3 silver=mix(vec3(1.18,.412,.173),vec3(1.57,.89,.564),.5+.5*cos(34.*vapour.r));
     c=mix(c,silver,density*.74*smoothstep(.045,.17,h));
     float veil=exp(-d*4.);
     c+=vec3(1.31,.376,.066)*exp(-h*7.3)+vec3(1.21,.253,.022)*veil;
     c+=vec3(1.,.61,.288)*(3.91*exp(-d*23.)+33.*exp(-d*94.)+165.*(1.-smoothstep(.007,.009,d)));
    }else if(mode<1.5){
     c=min(c,vec3(14.))*vec3(.224,.329,.482);
     c+=vec3(1.,.89,.72)*(3.*exp(-d*14.)+74.*(1.-smoothstep(.005,.007,d)));
    }else{
     c=pow(min(c,vec3(12.)),vec3(1.57))*vec3(.018,.042,.126);
     c+=vec3(.41,.086,.024)*exp(-h*8.);
     if(mode>2.5){
       vec3 cloudsTex=skyLod(clouds,vec2(lng+.344+phase*.0011,clamp(elev*.67,.001,.99))).rgb;
       float storm=smoothstep(.393,.601,cloudsTex.r);
       c=.11*c+vec3(.005,.031,.073)*(.27+storm*1.8)+vec3(.022,.086,.098)*exp(-h*5.);
       c+=vec3(.423,.052,.013)*exp(-h*9.)*(1.-storm*.43);
     }
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  );
  dome.name = 'Pier sky';
  dome.frustumCulled = false;
  // The dome sits at far depth. Draw it last among opaque surfaces so
  // the depth test rejects the hidden sky before shading its clouds.
  dome.renderOrder = 99;
  scene.add(dome);
  rig.skyTick = (t) => (uniforms.phase.value = t);
  return (i) => {
    uniforms.sky.value = skies[i];
    uniforms.mode.value = i;
  };
}
export function lightRig(scene, renderer, park) {
  const hd = new HDRLoader().parse(skyData.buffer);
  for (let i = 0; i < hd.data.length; i++) hd.data[i] = Math.min(hd.data[i], 0x4a00);
  const sky = new T.DataTexture(hd.data, hd.width, hd.height, T.RGBAFormat, hd.type);
  sky.colorSpace = T.LinearSRGBColorSpace;
  sky.mapping = T.EquirectangularReflectionMapping;
  sky.flipY = true;
  sky.needsUpdate = true;
  sky.minFilter = sky.magFilter = T.LinearFilter;
  scene.environment = sky;
  scene.fog = new T.FogExp2();
  const sun = new T.DirectionalLight(),
    hemi = new T.HemisphereLight(),
    bounce = new T.DirectionalLight(0xffffff, 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { near: 1, far: 90 });
  scene.add(sun, sun.target, hemi, bounce);
  const rig = { sun, rain: 0, direction: new V(), look: -1, day: 0, dusk: 0, wet: 1, exposure: 1 };
  const setSky = skyDome(scene, rig);
  // Keep the lamps fixed in world space. Choosing the nearest post made
  // entire walls and puddles flash when the skater crossed a midpoint.
  const lamps = pierLamps.map(({ at, color, range }) => {
    const light = new T.PointLight(color, 0, range, 2);
    light.position.set(...at);
    scene.add(light);
    return light;
  });
  const to = new V(),
    right = new V(),
    up = new V();
  rig.apply = (idx = 0) => {
    if (idx === rig.look) return;
    const a = looks[idx];
    rig.look = idx;
    rig.dusk = Number(idx >= 2);
    rig.rain = Number(idx === 3);
    rig.day = Number(idx === 1);
    rig.wet = a.wet;
    rig.exposure = a.exposure;
    setSky(idx);
    rig.direction.set(...a.dir).normalize();
    sun.color.setHex(a.sun);
    sun.intensity = a.energy;
    hemi.color.setHex(a.ambient);
    hemi.groundColor.setHex(a.base);
    hemi.intensity = a.fill;
    bounce.position.set(-a.dir[0], 0.46, -a.dir[2]);
    bounce.color.setHex(rig.rain ? 0xff652c : rig.dusk ? 0xffaa52 : 0xc5e2ff);
    bounce.intensity = rig.rain ? 1.54 : rig.dusk ? 0.85 : 0.26;
    scene.environmentRotation.y = 0.63 - Math.atan2(a.dir[2], a.dir[0]);
    scene.environmentIntensity = a.environment;
    scene.fog.color.setHex(a.fog);
    scene.fog.density = a.air;
    lamps.forEach((light, i) => {
      light.intensity = rig.rain ? pierLamps[i].rain : rig.dusk ? pierLamps[i].dusk : 0;
    });
    park.userData.setDusk?.(rig.dusk);
  };
  rig.update = (pos, forward, low) => {
    const span = 2.42 + forward * 32;
    const texel = (2 * span) / 2048;
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -span;
    cam.right = cam.top = span;
    cam.updateProjectionMatrix();
    sun.shadow.normalBias = 0.0013 + 0.0155 * forward;
    sun.shadow.bias = -0.000018 - 0.00005 * forward;
    sun.shadow.radius = low ? 0.5 : Math.min(4.1, 10 / span);
    // Snap in light space to avoid shimmering as wheels roll across fine aggregate.
    right.set(0, 1, 0).cross(rig.direction).normalize();
    up.crossVectors(rig.direction, right);
    to.copy(pos);
    for (const a of [right, up]) to.addScaledVector(a, Math.round(pos.dot(a) / texel) * texel - pos.dot(a));
    sun.target.position.copy(to);
    sun.position.copy(to).addScaledVector(rig.direction, 49);
    rig.meter = 1;
    if (rig.dusk) {
      let closest = Infinity;
      for (const {
        at: [x, , z],
      } of pierLamps)
        closest = Math.min(closest, Math.hypot(pos.x - x, pos.z - z));
      // A downward gaze meters the local light pool. Ease off toward the
      // horizon, and use position rather than a frame history for replay.
      const ground = 1 - T.MathUtils.smoothstep(forward, 0.07, 0.82);
      const proximity = (a) => 1 - T.MathUtils.smoothstep(Math.hypot(pos.x - a[0], pos.z - a[2]), 0, 11.6);
      const bank = Math.max(proximity(quayAmber), proximity(quayBlue));
      const pool = 1 - T.MathUtils.smoothstep(closest, 0, 11.6);
      rig.meter =
        1 / (1 + ground * ((rig.rain ? 0.81 : 0.42) * pool * pool + (rig.rain ? 2.21 : 0.64) * bank * bank));
      rig.exposure = looks[rig.look].exposure * rig.meter;
    }
  };
  rig.apply(0);
  return rig;
}
