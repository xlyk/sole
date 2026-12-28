import { boardOcclusion } from './support.js';
import { lampShadows, lampDeclarations } from './lamp-shadows.js';
import * as T from 'three';
import { pierLamps, lampSpread } from './pier-light.js';
import baseURL from './worn.jpg';
import normURL from './worn-n.jpg';
import roughURL from './worn-r.jpg';
import grainURL from './grit.webp';
const { sin, cos, PI } = Math;
const V = T.Vector3;
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
function tile(c) {
  const t = new T.CanvasTexture(c.canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function moisture() {
  const rand = rng(98102);
  const n = 512,
    t = canvas(n, n);
  t.fillStyle = '#000';
  t.fillRect(0, 0, n, n);
  t.globalCompositeOperation = 'lighter';
  t.imageSmoothingEnabled = true;
  // Wrapped height field. Separate channels control standing water and staining.
  for (let i = 0; i < 8; i++) {
    let w = 4 << i;
    const src = canvas(w + 2, w + 2),
      px = src.createImageData(w + 2, w + 2);
    const data = Uint8Array.from({ length: w * w * 3 }, () => 255 * rand());
    for (let x = 0; x < w + 2; x++)
      for (let y = 0; y < w + 2; y++) {
        const j = 4 * (x + (w + 2) * y),
          k = 3 * (((x + w - 1) % w) + w * ((y + w - 1) % w));
        px.data[j] = data[k];
        px.data[j + 1] = data[k + 1];
        px.data[j + 2] = data[k + 2];
        px.data[j + 3] = 255;
      }
    src.putImageData(px, 0, 0);
    t.globalAlpha = [0.363, 0.231, 0.157, 0.109, 0.063, 0.041, 0.022, 0.014][i];
    t.drawImage(src.canvas, -n / w, -n / w, n + (2 * n) / w, n + (2 * n) / w);
  }
  return tile(t);
}
function paintMap() {
  const rand = rng(318),
    g = canvas(4096, 2048);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 4096, 2048);
  g.translate(2048, 1024);
  g.scale(4096 / 56, 2048 / 30);
  // R, G and B encode stencil ink, rubber and tar respectively.
  g.globalCompositeOperation = 'lighter';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  function mark(x, z, a, text, scale) {
    g.save();
    g.translate(x, z);
    g.rotate(a);
    g.scale(0.001 * scale, 0.001 * scale);
    g.fillStyle = '#ed0000';
    g.font = '900 1000px Arial';
    g.fillText(text, 0, 0);
    g.restore();
  }
  for (let i = 0; i < 9; i++) {
    const x = 20 - i * 5;
    for (const k of [-1, 1]) {
      g.fillStyle = '#ff0000';
      g.fillRect(x - 2.5, k * 7.6, 0.069, k * 3.62);
      mark(x - 1.53, k * 8.18, Math.PI / 2, '0' + (i + 1), 0.73);
      if (i % 3 === 0) {
        g.save();
        g.translate(x, k * 4.49);
        if (k < 0) g.scale(-1, -1);
        g.fillRect(-0.24, -0.079, 1.65, 0.158);
        g.beginPath();
        g.moveTo(-1.08, 0);
        g.lineTo(-0.23, -0.39);
        g.lineTo(-0.23, 0.39);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
  }
  mark(21.3, 1.8, PI / 2, '07', 1.7);
  mark(-21.55, -3.67, PI / 2, '07', 2.25);
  for (let i = 0; i < 26; i++) {
    let x = rand() * 62 - 31,
      z = rand() * 32 - 16,
      r = 3 + rand() * 7,
      a = rand() * 7;
    for (const k of [0, 1.67]) {
      for (let j = 0; j < 12; j++) {
        g.strokeStyle = 'rgba(0,255,0,' + (0.01 + 0.045 * rand()) + ')';
        g.lineWidth = 0.012 + 0.08 * rand();
        g.beginPath();
        g.arc(x, z, r + k + rand() * 0.19, a + rand() * 0.19, a + 0.8 + rand() * 1.54);
        g.stroke();
      }
    }
  }
  for (let i = 0; i < 145; i++) {
    const x = rand() * 54 - 27,
      z = rand() * 30 - 15,
      a = rand() * 7,
      L = 0.31 + rand() * 3.4;
    g.beginPath();
    g.moveTo(x, z);
    for (let j = 1; j < 24; j++) {
      let r = (L * j) / 23;
      g.lineTo(x + cos(a) * r + rand() * 0.084, z + sin(a) * r + rand() * 0.082);
    }
    g.strokeStyle = 'rgba(0,0,255,' + (0.23 + rand() * 0.69) + ')';
    g.lineWidth = 0.008 + rand() * 0.017;
    g.stroke();
  }
  return tile(g);
}
function reflections(renderer, scene, floor) {
  const mirror = new T.PerspectiveCamera(),
    target = new V(),
    rot = new T.Quaternion();
  const clip = new T.Plane(),
    plane = new T.Vector4(),
    q = new T.Vector4();
  const rt = new T.WebGLRenderTarget(8, 8, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  });
  const transform = new T.Matrix4(),
    up = new V(0, 1, 0);
  const size = new T.Vector2(),
    area = new T.Vector4();
  // Looking up and every Street approach animate the reflection resolution.
  // Reserve its maximum extent once, keeping the original active pixel count
  // without deleting and rebuilding a framebuffer every time the view tilts.
  const minScale = 0.48, maxScale = 0.66;
  rt.scissorTest = true;
  function capture(camera, street) {
    renderer.getDrawingBufferSize(size);
    const scale = minScale + (maxScale - minScale) * street;
    const w = Math.max(64, Math.round(size.x * scale)),
      h = Math.max(64, Math.round(size.y * scale));
    rt.setSize(Math.max(64, Math.round(size.x * maxScale)), Math.max(64, Math.round(size.y * maxScale)));
    rt.viewport.set(0, 0, w, h);
    rt.scissor.copy(rt.viewport);
    area.set(w / rt.width, h / rt.height, 0.5 / rt.width, 0.5 / rt.height);
    camera.getWorldPosition(mirror.position).reflect(up);
    camera.getWorldQuaternion(rot);
    mirror.up.set(0, 1, 0).applyQuaternion(rot).reflect(up);
    camera.getWorldDirection(target).reflect(up).add(mirror.position);
    mirror.lookAt(target);
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    transform.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    // Oblique projection clips the second camera to the water surface.
    clip.set(up, -0.001).applyMatrix4(mirror.matrixWorldInverse);
    plane.set(...clip.normal.toArray(), clip.constant);
    const m = mirror.projectionMatrix.elements;
    q.set((Math.sign(plane.x) + m[8]) / m[0], (Math.sign(plane.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    plane.multiplyScalar(2 / plane.dot(q));
    m[2] = plane.x;
    m[6] = plane.y;
    m[10] = plane.z + 1;
    m[14] = plane.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    const saved = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    floor.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(saved);
    renderer.shadowMap.autoUpdate = auto;
    floor.visible = true;
  }
  return { texture: rt.texture, transform, area, capture };
}
const pavementHelpers = `
 float paintBand(float distanceToLine, float halfWidth, float pixelWidth){
   return clamp(.5+(halfWidth-distanceToLine)/pixelWidth,0.,min(1.,2.*halfWidth/pixelWidth));
 }
 uniform vec4 mirrorArea;
 // Reproduce CLAMP_TO_EDGE at the active viewport's outer texel centers.
 vec3 reflected(vec2 uv){
   vec2 c=clamp(uv*mirrorArea.xy,mirrorArea.zw,mirrorArea.xy-mirrorArea.zw);
   return texture2D(mirrorImage,c).rgb;
 }
`;
const paintShader = `
 #include <color_fragment>
 vec2 p=wp.xz;
 vec3 micro=texture2D(grit,p/1.67).rgb;
 float d=dot(micro,vec3(.42,.47,.11))-.53;
 float w=texture2D(grit,p/9.7).g-.50;
 vec3 hv=texture2D(terrain,p*.129).rgb-.5;
 vec3 hv2=texture2D(terrain,p*.29+vec2(.235,.15)).rgb-.5;
 vec3 hv3=texture2D(terrain,p*.037).rgb-.5;
 vec3 ink=texture2D(stripe,.5+(p+vec2(w,d)*.01)/vec2(56.,30.)).rgb;
 float varg=d*.66+.42*w+.58*hv.b+.14*hv2.b;
 float grains=clamp(1.+varg*2.25,.3,1.85);
 diffuseColor.rgb *= vec3(1.71,1.73,1.75)*grains;
 vec2 sc=abs(mod(p+vec2(.59,.35)+.002*d+.006*w,vec2(3.8,3.53))-vec2(1.9,1.765));
 float f=min(sc.x,sc.y);
 float pixel=max(.0006,fwidth(f)*.72);
 float seam=smoothstep(.003-pixel,.003+pixel,f+.003*d);
 float bevel=(1.-smoothstep(.004-pixel,.006+pixel,f+.006*w))*seam;
 // Filter each marking across its own axis, including subpixel stripes.
 vec2 span=max(vec2(.00025),fwidth(p)*1.5);
 float edge=p.y+.417+.01*sin(p.x*.43)+.008*w+.004*d;
 float line=abs(edge);
 float lane=abs(abs(p.y)-6.9+.006*d);
 float dash=abs(mod(p.x-.71,3.2)-2.275);
 float pin=abs(line-.085);
 float paint=max(paintBand(line,.048,span.y),paintBand(pin,.013,span.y));
 paint=max(paint,paintBand(abs(abs(p.y)-11.35),.048,span.y));
 paint=max(paint,paintBand(abs(abs(p.x)-23.5),.048,span.x));
 float white=max(ink.r,paintBand(lane,.033,span.y)*paintBand(dash,.925,span.x));
 // Streaks run along the pier. Broaden the coverage transition where
 // several chips fall inside one pixel, keeping larger flakes distinct.
 vec2 streakUV=p*vec2(.135,1.73);
 vec2 streakDx=dFdx(streakUV),streakDy=dFdy(streakUV);
 float marking=max(paint,white);
 float drag=marking>0. ? textureGrad(grit,streakUV,streakDx,streakDy).g-.50 : 0.;
 float coat=.63*d+.40*w+.69*hv2.g+.38*hv3.g+.35*drag;
 float spread=.086+min(.132,.48*fwidth(coat));
 float chips=smoothstep(-.117-spread,-.117+spread,coat);
 float binder=marking*chips;
 // Tilt the normal along the raised paint edge. Fade the relief
 // once the 2.4 mm bevel becomes too narrow to resolve.
 float rim=min(line-.048,pin-.013);
 float facing=sign(edge)*(line<.06 ? 1. : sign(line-.085));
 float lip=facing*(1.-smoothstep(.0,.0024,abs(rim)))*chips;
 lip*=.14*(1.-smoothstep(.001,.004,span.y));
 float chalk=1.-smoothstep(-.148,.026,coat);
 float pigment=.872+.68*varg+.37*drag;
 vec3 yellow=mix(vec3(.90,.47,.054),vec3(.69,.424,.117),chalk);
 diffuseColor.rgb=mix(diffuseColor.rgb,yellow*pigment,paint*chips*.89);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.7,.6)*pigment,white*chips*.74);
 diffuseColor.rgb*=.21+.66*seam+.17*smoothstep(0.,.055,f)+.21*bevel;
 diffuseColor.rgb*=1.-.54*ink.g-.68*ink.b;
 vec2 patchCell=(p-vec2(7.52,.186))*vec2(2.76,3.2)+vec2(hv.b,hv2.g)*1.18;
 float edgePatch=exp(-dot(patchCell,patchCell));
 float level=.134*edgePatch+.023+rain*.079+hv.r+.42*hv2.g+.71*hv3.b-.15*d-.057*w+.004*(1.-seam);
 float moisture=wet*smoothstep(-.15,.12,level);
 float pool=min(1.,wet*smoothstep(.088,.119,level+.128*d));
 vec2 ripple=vec2(0.);
 float slopeMask=1.-smoothstep(.006,.048,length(fwidth(p)));
 if(rain>.001&&pool>.03&&slopeMask>.001){
   for(int channel=0;channel<3;channel++){
     vec2 uv=p*(2.75+.92*float(channel))+float(channel)*10.;
     vec2 tile=floor(uv);
     vec3 noise=fract(vec3(tile.xyx)*vec3(.1031,.1030,.0973));
     noise+=dot(noise,noise.yzx+33.33);
     noise=fract((noise.xxy+noise.yzz)*noise.zyx);
     vec2 q=fract(uv)-.5-(noise.xy-.5)*.29;
     float r=length(q)+d*.024+hv2.g*.076;
     float age=fract(clock*(.64+noise.y*.421)+noise.z);
     float offset=r-age*.62;
     float amp=(1.-smoothstep(.02,.68,age))*(1.-smoothstep(.29,.37,r));
     amp*=sin(offset*69.)*exp(-abs(offset)*25.)*smoothstep(0.,.027,r);
     ripple+=q/(.004+r)*amp;
   }
   ripple*=slopeMask*pool;
 }
 float microPit=smoothstep(.104,.255,abs(d-hv.b*.17));
 diffuseColor.rgb*=1.-microPit*.18*(1.-pool);
 float film=clamp(.5*moisture+.58*pool,0.,1.);
 diffuseColor.rgb*=1.-.765*film;
 // Only the occluded lamp loses energy. Keep the sky, directional light
 // and other posts visible through the moving silhouettes.
 float postVisibility[${pierLamps.length}];
 for(int k=0;k<${pierLamps.length};k++){
    postVisibility[k]=night>.5 ? 1.-occluded(castTile[k],p-castCenter) : 1.;
 }
 float ao=boardOcclusion(p,0.);
 diffuseColor.rgb*=1.-.82*ao;

`;
const mirrorShader = `
 // Account for occluded sky in the wet surface's specular lobe as well.
 outgoingLight*=1.-.31*ao;
 vec3 worldN=inverseTransformDirection(normal,viewMatrix);
 vec3 eye=normalize(cameraPosition-wp);
 float grazing=pow(clamp(1.-dot(eye,worldN),0.,1.),3.);
 float msk=clamp(pool*.66+.34*moisture,0.,1.);
 if(mirrorOn>.5&&msk>.01){
   vec4 mirrorPoint=mirrorTransform*vec4(wp,1.);
   vec2 uv=mirrorPoint.xy/mirrorPoint.w*.5+.5;
   vec2 skew=(mat3(viewMatrix)*vec3(worldN.x,0.,worldN.z)).xy;
   vec2 shake=skew*.105+vec2(hv.b,hv2.b)*.012+vec2(w,d)*.006;
   uv+=shake;
   vec2 bound=smoothstep(vec2(0.),vec2(.025),min(uv,1.-uv));
   vec2 r=vec2(.00073,.0012)*mix(5.,1.,pool);
   vec3 sheen=(reflected(uv)*2.+reflected(uv+r)+reflected(uv-r)+reflected(uv+vec2(r.x,-r.y))+reflected(uv+vec2(-r.x,r.y)))/6.;
   float v=msk*bound.x*bound.y*(.128+.765*grazing+.039*rain);
   sheen*=vec3(.89,1.,1.015);
   outgoingLight=outgoingLight*(1.-.79*v)+min(sheen,vec3(12.))*v*(1.-.81*min(ao,1.));
 }
 if(night>.01){
   // Resolve each pair of lights along the viewing ray. A surface slope
   // across that ray breaks up the streak no matter which way we skate.
   vec2 sight=eye.xz/max(.001,length(eye.xz));
   vec2 across=vec2(-sight.y,sight.x);
   float tilt=dot(worldN.xz,across);
   float incidence=max(0.,dot(eye,worldN));
   // Low waves in standing water bend the reflected lamps into smaller,
   // broken highlights. Keep this field fixed to the concrete in replay.
   vec3 waves=texture2D(terrain,p*1.78).rgb-.5;
   float chop=pool*rain;
   float grain=.16*d+.63*hv2.g+chop*(1.47*waves.g+.49*waves.b);
   float sparkle=clamp(1.+chop*(3.45*waves.r+1.1*d),.32,1.77);
   vec3 pools=vec3(0.),glints=vec3(0.);
   for(int k=0;k<${pierLamps.length};k++){
     vec4 head=lampHeads[k];
     vec2 dr=head.xz-p;
     float r2=dot(dr,dr);
     vec3 tint=mix(vec3(1.,.265,.048),vec3(.095,.57,1.),head.w)*postVisibility[k];
     pools+=tint*exp2(-.051*r2);
     float alongRay=-dot(dr,sight);
     float dist=sqrt(r2+head.y*head.y);
     // The mirror point has equal elevation to the light and the eye.
     // Wet aggregate scatters the reflection along the ray away from it.
     float slope=eye.y-head.y/dist-2.*dot(worldN.xz,sight);
     float sheen=1./(1.+slope*slope*5.5);
     float crossRay=dot(dr,across)-2.*incidence*dist*tilt+grain;
     float gap=${lampSpread}*across.x;
     vec2 offset=abs(crossRay+vec2(gap,-gap));
     float spread=.094+.0046*dist+.28*(1.-pool);
     vec2 twin=exp2(-offset/spread);
     float broad=exp2(-abs(crossRay)*.93);
     float falloff=exp2(-dist*.077)*smoothstep(0.,3.,alongRay);
     glints+=tint*falloff*sheen*(.72*broad+3.76*sparkle*(twin.x+twin.y));
   }
   outgoingLight+=diffuseColor.rgb*pools*1.36;
   outgoingLight+=glints*(1.34+rain*2.52)*msk*grazing*(1.-.93*ao);
   outgoingLight+=rain*pool*(.024*length(ripple)+.04*pow(length(ripple),3.))*(1.+.47*w+1.3*d)*vec3(.35,.615,1.);

 }
 #include <opaque_fragment>
`;
export function pavement(scene, renderer, footprint) {
  const loader = new T.TextureLoader();
  function tex(url, color = false) {
    const t = loader.load(url);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(20, 30 / 2.8);
    t.anisotropy = 8;
    if (color) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  const geo = new T.PlaneGeometry(56, 30);
  geo.rotateX(-PI / 2);
  const mat = new T.MeshStandardMaterial({
    map: tex(baseURL, true),
    normalMap: tex(normURL),
    normalScale: new T.Vector2(0.82, 0.82),
    roughness: 0.96,
    roughnessMap: tex(roughURL),
  });
  const mesh = new T.Mesh(geo, mat);
  mesh.name = 'Pier pavement';
  mesh.receiveShadow = true;
  const mirror = reflections(renderer, scene, mesh);
  const cast = lampShadows(renderer);
  const u = {
    grit: tex(grainURL),
    terrain: moisture(),
    stripe: paintMap(),
    lampHeads: pierLamps.map(({ at, cool }) => new T.Vector4(...at, Number(cool))),
    rain: 0,
    clock: 0,
    mirrorTransform: mirror.transform,
    mirrorArea: mirror.area,
    mirrorImage: mirror.texture,
    mirrorOn: 0,
    night: 0,
  };
  const uniforms = Object.fromEntries(Object.entries(u).map(([name, value]) => [name, { value }]));
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, footprint.uniforms, cast.uniforms);
    s.vertexShader =
      'varying vec3 wp;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n wp=position;');
    s.fragmentShader =
      boardOcclusion +
      lampDeclarations +
      `uniform vec4 lampHeads[${pierLamps.length}];\n` +
      'varying vec3 wp;uniform sampler2D grit,terrain,stripe,mirrorImage;uniform float wet,night,mirrorOn,rain,clock;uniform mat4 mirrorTransform;\n' +
      pavementHelpers +
      s.fragmentShader
        .replace('#include <color_fragment>', paintShader)
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     // Exposed concrete scatters more light than the dry paint.
     float matte=clamp(.22+roughnessFactor*.78+d*.33,.48,.94);
     matte=mix(matte,.48+.18*chalk+.21*w,binder);
     roughnessFactor=mix(matte,.119+abs(d)*.33,film);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     #include <normal_fragment_maps>
     normal=normalize(mix(normal,nonPerturbedNormal,mix(.34*binder,.952,pool)));
     normal=normalize(normal+mat3(viewMatrix)*vec3(ripple.x*.078,0.,ripple.y*.078+lip*(1.-film)));
   `,
        )
        .replace(
          '#include <lights_fragment_begin>',
          T.ShaderChunk.lights_fragment_begin.replace(
            'getPointLightInfo( pointLight, geometryPosition, directLight );',
            '$&\n directLight.color *= postVisibility[ i ];',
          ),
        )
        .replace('#include <opaque_fragment>', mirrorShader);
  };
  scene.add(mesh);
  return (deck, camera, rig, forward, low) => {
    cast.update(deck, rig, low);
    footprint.uniforms.wet.value = rig.wet;
    uniforms.clock.value = rig.time;
    uniforms.rain.value = rig.rain;
    uniforms.night.value = rig.dusk;
    uniforms.mirrorOn.value = Number(!!camera && !low && rig.wet > 0);
    if (uniforms.mirrorOn.value) mirror.capture(camera, forward);
  };
}
