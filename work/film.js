import { lensShader } from './lens.js';
import * as T from 'three';
const vertexShader = `
varying vec2 st;
void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
`;
const filmPlane = new T.PlaneGeometry(2, 2);
function pass(fragment, uniforms) {
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: 'varying vec2 st;\n' + fragment,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new T.Mesh(filmPlane, mat);
  mesh.frustumCulled = false;
  return mesh;
}
const uniform = (value) => ({ value });
// Integrate occlusion over a spiral in eye space. The bilateral resolve checks
// depth again at native resolution so a close lace never darkens the ground.
const aoFrag = `
uniform sampler2D zBuffer;
uniform vec2 pixel, invProj;
uniform vec2 clipZ;
float depthAt(vec2 uv){
  return clipZ.x/(clipZ.y-texture2D(zBuffer,uv).x);
}
vec3 unproject(vec2 uv,float d){ return vec3((uv*2.-1.)*invProj*d,-d); }
void main(){
 // The half-size pass otherwise falls on full-resolution depth
 // texel boundaries. Centre its normal stencil on an actual texel.
 vec2 center=(floor(st/pixel)+.5)*pixel;
 float z=depthAt(center);
 if(z>88.){gl_FragColor=vec4(1.,z,0.,1.);return;}
 vec3 p=unproject(center,z);
 vec2 dX=vec2(pixel.x,0.), dY=vec2(0.,pixel.y);
 float l=depthAt(center-dX),r=depthAt(center+dX),u=depthAt(center+dY),d=depthAt(center-dY);
 vec3 ax=abs(l-z)<abs(r-z)?p-unproject(center-dX,l):unproject(center+dX,r)-p;
 vec3 ay=abs(d-z)<abs(u-z)?p-unproject(center-dY,d):unproject(center+dY,u)-p;
 vec3 n=normalize(cross(ax,ay));
 float a=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec2 dir=vec2(cos(a),sin(a));
 float radius=clamp(.072*z,.07,2.6);
 vec2 size=min(vec2(.12),radius/(z*invProj)*.5);
 float sum=0.;
 for(int i=0;i<14;i++){
  float f=(float(i)+.5)/14.;
  vec2 v=center+dir*(.044+f*f)*size;
  float t=depthAt(v);
  vec3 dv=unproject(v,t)-p;
  float d2=dot(dv,dv)+.0000005;
  float nd=dot(n,dv)-.00052*z;
  float w=max(0.,1.-d2/(radius*radius));
  sum+=w*w*max(0.,nd*inversesqrt(d2)-.075);
  dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
 }
 gl_FragColor=vec4(exp2(-sum*.324),min(z,500.),0.,1.);
}`;
const downFrag = `
uniform sampler2D source;
uniform vec2 delta;
uniform float threshold;
void main(){
 vec3 c=texture2D(source,st).rgb*4.;
 c+=texture2D(source,st+vec2(delta.x,0.)).rgb*2.;
 c+=texture2D(source,st-vec2(delta.x,0.)).rgb*2.;
 c+=texture2D(source,st+vec2(0.,delta.y)).rgb*2.;
 c+=texture2D(source,st-vec2(0.,delta.y)).rgb*2.;
 c+=texture2D(source,st+delta).rgb+texture2D(source,st-delta).rgb;
 c+=texture2D(source,st+vec2(-delta.x,delta.y)).rgb+texture2D(source,st+vec2(delta.x,-delta.y)).rgb;
 c*=.0625;
 float peak=max(c.r,max(c.g,c.b));
 gl_FragColor=vec4(min(vec3(18.),c*smoothstep(threshold*.62,threshold*1.55+.001,peak)),1.);
}`;
// A small radial integration of bright areas along the solar direction
// allows shafts to break apart when trees or the port cranes block the light.
const shaftFrag = `
uniform vec3 sun;
uniform sampler2D emissive, lightZ, zBuffer;
uniform vec2 clipZ,invProj;
uniform mat4 toShadow;
uniform float horizon,day;
#include <packing>
float hazeField(){
  if(horizon<.1)return 0.;
  float z=clipZ.x/(clipZ.y-texture2D(zBuffer,st).x);
  vec3 endPoint=vec3((st*2.-1.)*invProj,-1.)*min(z,32.);
  vec3 a=toShadow[3].xyz,b=mat3(toShadow)*endPoint;
  float r=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float exposure=0.;
  for(int i=0;i<32;i++){
    vec3 ray=a+b*((float(i)+r)/32.);
    float value=unpackRGBAToDepth(texture2D(lightZ,clamp(ray.xy,0.,1.)));
    float inView=1.-smoothstep(.455,.5,max(abs(ray.x-.5),abs(ray.y-.5)));
    exposure+=mix(.58,step(ray.z-.00005,value),inView);
  }
  float r2=dot(sun.xy-st,sun.xy-st);
  return (.000057+.000125*exp(-r2*7.))*smoothstep(.15,.95,horizon)*exposure*min(32.,length(endPoint));
}
uniform float dusk;
void main(){
 if(sun.z<=0.||dusk>.9){gl_FragColor=vec4(0.);return;}
 vec2 dist=sun.xy-st;
 float mag=length(dist);
 vec2 stepUV=dist/24.;
 float offset=fract(dot(gl_FragCoord.xy,vec2(.4312,.627)));
 vec2 uv=st+stepUV*offset;
 vec3 beams=vec3(0.);
 for(int j=0;j<24;j++){
  vec3 c=texture2D(emissive,uv).rgb;
  float border=max(abs(uv.x-.5),abs(uv.y-.5));
  beams+=min(c,vec3(5.))*max(0.,1.-float(j)/25.)*(1.-smoothstep(.47,.5,border));
  uv+=stepUV;
 }
 vec3 air=hazeField()*vec3(.89,.446,.168)*sun.z*(1.-day*.82);
 gl_FragColor=vec4(beams*(.0057*sun.z*exp2(-3.8*mag))+air,1.);
}`;
const develop = lensShader + `
uniform sampler2D raw,zBuffer,occ,halo,glow,veil,shafts;
uniform vec2 pixel,occPixel,clipZ;
uniform float dusk,exposure,day;
uniform vec3 focusBand;
uniform vec3 sun;
vec2 tap(vec2 uv,float z){
 vec2 data=texture2D(occ,uv).rg;
 float w=1./(1.+abs(z-data.g)*95./max(.5,z));
 return vec2(w*data.r,w);
}
float toneLum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 filmUV = lensUV(st);
 float z=clipZ.x/(clipZ.y-texture2D(zBuffer,filmUV).x);
 vec2 k=occPixel*.76;
 vec2 ao=tap(filmUV,z)*2.;
 ao+=tap(filmUV+k,z)+tap(filmUV-k,z)+tap(filmUV+vec2(k.x,-k.y),z)+tap(filmUV+vec2(-k.x,k.y),z);
 ao+=tap(filmUV+vec2(0.,k.y*1.55),z)+tap(filmUV-vec2(0.,k.y*1.55),z)+tap(filmUV+vec2(k.x*1.55,0.),z)+tap(filmUV-vec2(k.x*1.55,0.),z);
 float shade=clamp(ao.x/max(.00001,ao.y),.43,1.);
 vec3 base=texture2D(raw,filmUV).rgb;
 vec3 blur=texture2D(raw,filmUV+pixel).rgb+texture2D(raw,filmUV-pixel).rgb+
  texture2D(raw,filmUV+vec2(pixel.x,-pixel.y)).rgb+texture2D(raw,filmUV+vec2(-pixel.x,pixel.y)).rgb;
 // Bound sharpening near high-contrast silhouettes and keep the grain stationary.
 vec3 delta=base-.25*blur;
 // Estimate the circle of confusion in diopters outside the range
 // occupied by the deck and shoes. Reject taps from another depth layer.
 float coc=(max(0.,1./focusBand.x-1./z)+.41*max(0.,1./z-1./focusBand.y))*focusBand.z;
 float radius=min(.00242,coc);
 float amount=smoothstep(.00017,.00185,radius)*(z<focusBand.y?.79:1.);
 if(amount>.001){
   vec2 vec=vec2(1.,0.);
   vec2 aperture=vec2(pixel.x/pixel.y,1.)*radius;
   vec3 sum=base;
   float norm=1.;
   for(int tap=0;tap<12;tap++){
     vec2 at=filmUV+vec*aperture*sqrt((float(tap)+.6)/12.);
     float dep=clipZ.x/(clipZ.y-texture2D(zBuffer,at).x);
     float w=1.-smoothstep(.018,.075,abs(dep-z));
     sum+=texture2D(raw,at).rgb*w;norm+=w;
     vec=mat2(-.737369,.67549,-.67549,-.737369)*vec;
   }
   base=mix(base,sum/norm,amount);
 }
 base+=(1.-amount)*clamp(.205*delta,-.12*base,.14*base);
 vec3 c=base*mix(shade,1.,smoothstep(12.,67.,z)*.4);
 vec3 bloom=texture2D(halo,filmUV).rgb*.037+texture2D(glow,filmUV).rgb*.043+texture2D(veil,filmUV).rgb*.054;
 c+=bloom*mix(.91,1.62,dusk);
 vec2 uv=st-.5;
 vec2 p=uv*vec2(pixel.y/pixel.x,1.);
 vec2 sunXY=(sun.xy-.5)*vec2(pixel.y/pixel.x,1.);
 if(sun.z>0.&&dusk<.01) {
   vec3 shaftsColor=texture2D(shafts,filmUV).rgb*2.+texture2D(shafts,filmUV+pixel*4.).rgb+texture2D(shafts,filmUV-pixel*4.).rgb;
   c+=.25*shaftsColor;
   float sunVisible=sun.z*smoothstep(1.,5.,texture2D(halo,sun.xy).r);
   float r=length(p-sunXY);
   c+=vec3(1.,.53,.23)*sunVisible*(.11*exp(-r*3.)+.5*exp(-r*14.));
   vec2 g=p+sunXY*.62;
   c+=sunVisible*vec3(.012,.023,.018)*exp(-95.*dot(g,g));
 }
 c*=exposure*(1.-.36*dot(uv,uv));
 c=max(c,vec3(0.));
 vec3 mapped=toneMapping(c);
 // A gentle toe keeps the shadow side of dark suede readable.
 vec3 soft=c/(c+.66);
 vec3 color=mix(mapped,soft,.21);
 float lum=toneLum(color);
 color=mix(vec3(lum),color,1.052-.074*day);
 // Preserve detail in black grip tape while separating the blue ambient
 // hemisphere from warm sunlight. The high end rolls off into neutral white.
 color*=mix(vec3(.976,1.021,1.036),vec3(1.027,1.003,.976),smoothstep(.06,.56,lum));
 color=mix(color,vec3(lum),smoothstep(.75,.97,lum)*.14);
 color+=vec3(.002,.003,.0045)*(1.-lum)*(1.-lum);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 float dust=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 gl_FragColor.rgb+=vec3((dust-.5)*.0062);
}`;
export function createFilm(renderer) {
  const fullscreen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const half =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  const type = half ? T.HalfFloatType : T.UnsignedByteType;
  const make = (depthBuffer = false) => new T.WebGLRenderTarget(1, 1, { type, depthBuffer });
  const raw = make(true);
  raw.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  raw.samples = half ? Math.min(renderer.capabilities.maxSamples, 4) : 0;
  const occ = make(),
    halo = make(),
    glow = make(),
    veil = make(),
    shafts = make();
  const pixel = uniform(new T.Vector2()),
    invProj = uniform(new T.Vector2()),
    occPixel = uniform(new T.Vector2()),
    clipZ = uniform(new T.Vector2());
  const sun = uniform(new T.Vector3()),
    dusk = uniform(0),
    exposure = uniform(1),
    day = uniform(0);
  const zBuffer = uniform(raw.depthTexture);
  const ao = pass(aoFrag, { zBuffer, pixel, invProj, clipZ });
  const down = pass(downFrag, {
    source: uniform(null),
    delta: uniform(new T.Vector2()),
    threshold: uniform(1),
  });
  const lightZ = uniform(null),
    toShadow = uniform(new T.Matrix4()),
    horizon = uniform(0);
  const beams = pass(shaftFrag, {
    sun,
    emissive: uniform(halo.texture),
    dusk,
    lightZ,
    toShadow,
    horizon,
    day,
    zBuffer,
    clipZ,
    invProj,
  });
  const focusBand = uniform(new T.Vector3());
  const lensShape = uniform(new T.Vector4());
  const lensFrame = uniform(new T.Vector4());
  const lensStrength = uniform(1);
  const simple = pass(lensShader + `
    uniform sampler2D raw;
    void main() {
      gl_FragColor = texture2D(raw, lensUV(st));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, { raw: uniform(raw.texture), lensShape, lensFrame, lensStrength });
  const grade = pass(develop, {
    lensShape, lensFrame, lensStrength,
    focusBand,
    raw: uniform(raw.texture),
    zBuffer,
    occ: uniform(occ.texture),
    halo: uniform(halo.texture),
    glow: uniform(glow.texture),
    veil: uniform(veil.texture),
    shafts: uniform(shafts.texture),
    pixel,
    occPixel,
    clipZ,
    dusk,
    day,
    exposure,
    sun,
  });
  function draw(mesh, to) {
    renderer.setRenderTarget(to);
    renderer.render(mesh, fullscreen);
  }
  function blur(from, to, threshold, reach = 1.42) {
    const u = down.material.uniforms;
    u.source.value = from.texture;
    u.delta.value.set(reach / from.width, reach / from.height);
    u.threshold.value = threshold;
    draw(down, to);
  }
  const screen = new T.Vector2(),
    light = new T.Vector3();
  return (scene, camera, rig, low, lens) => {
    if (lens) {
      lensShape.value.copy(lens.shape);
      lensFrame.value.copy(lens.frame);
      lensStrength.value = lens.strength;
    } else lensShape.value.x = 0;
    if ((!half || low) && !lens) {
      renderer.toneMappingExposure = rig.exposure;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    renderer.toneMappingExposure = 1;
    renderer.getDrawingBufferSize(screen);
    // Use spare resolution across the lens where the near field expands.
    // Respect the auto pixel budget and leave Fast and 4K at native size.
    const extra = lens && !low ? Math.min(1.85, 2800000 / (screen.x * screen.y)) : 1;
    const w = Math.max(screen.x, Math.min(renderer.capabilities.maxTextureSize, Math.round(screen.x * extra))),
      h = screen.y;
    const resized = raw.width !== w || raw.height !== h;
    if (resized) {
      raw.setSize(w, h);
      for (const [rt, q] of [
        [occ, 2],
        [halo, 4],
        [glow, 12],
        [veil, 36],
        [shafts, 4],
      ])
        rt.setSize(Math.max(1, Math.ceil(w / q)), Math.max(1, Math.ceil(h / q)));
      pixel.value.set(1 / w, 1 / h);
      occPixel.value.set(1 / occ.width, 1 / occ.height);
    }
    if (!half || low) {
      renderer.setRenderTarget(raw);
      renderer.render(scene, camera);
      renderer.toneMappingExposure = rig.exposure;
      draw(simple, null);
      return;
    }
    const { near, far } = camera;
    focusBand.value.copy(rig.focusBand);
    clipZ.value.set((far * near) / (far - near), far / (far - near));
    invProj.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    light.copy(rig.direction).transformDirection(camera.matrixWorldInverse);
    let facing = Math.max(0, -light.z);
    light.applyMatrix4(camera.projectionMatrix);
    sun.value.set(
      light.x * 0.5 + 0.5,
      light.y * 0.5 + 0.5,
      facing * T.MathUtils.smoothstep(1.2 - Math.max(Math.abs(light.x), Math.abs(light.y)), 0, 0.26),
    );
    dusk.value = rig.dusk;
    day.value = rig.day;
    exposure.value = rig.exposure;
    renderer.setRenderTarget(raw);
    renderer.render(scene, camera);
    draw(ao, occ);
    blur(raw, halo, rig.dusk ? 0.57 / rig.meter : 1.11, 2.1);
    blur(halo, glow, 0, 1.65);
    blur(glow, veil, 0, 1.76);
    // Warm the shader and backing texture with the other targets, so looking
    // up mid-line never pays for a new shader or framebuffer. The resolve
    // ignores the stored result after dark and when the sun is out of frame.
    if (resized || (sun.value.z > 0 && !rig.dusk)) {
      lightZ.value = rig.sun.shadow.map.texture;
      toShadow.value.multiplyMatrices(rig.sun.shadow.matrix, camera.matrixWorld);
      horizon.value = rig.forward;
      draw(beams, shafts);
    }
    draw(grade, null);
  };
}
