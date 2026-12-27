import * as T from 'three';
// Camera-relative wrapping only chooses which cells to draw. All paths are
// evaluated in world space so drops and fine airborne seeds move with the wind.
export function atmosphere(scene) {
  const uniforms = {
    clock: { value: 0 },
    anchor: { value: new T.Vector3() },
    wet: { value: 0 },
    night: { value: 0 },
    sunPos: { value: new T.Vector3() },
    sunColor: { value: new T.Color() },
    motion: { value: new T.Vector3() },
    wheels: { value: new T.Vector3() },
    hit: { value: 0 },
  };
  const geometry = new T.InstancedBufferGeometry();
  const plane = new T.PlaneGeometry(2, 2);
  geometry.index = plane.index;
  geometry.attributes.position = plane.attributes.position;
  geometry.attributes.uv = plane.attributes.uv;
  const points = new Float32Array(22000 * 4);
  let seed = 491924898;
  for (let i = 0; i < points.length; i++)
    points[i] = ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  geometry.setAttribute('cell', new T.InstancedBufferAttribute(points, 4));
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
 attribute vec4 cell;
 uniform float clock,wet,night;
 uniform vec3 anchor,sunPos,sunColor;
 varying vec2 loc;
 varying vec4 light;
 void main(){
  loc=position.xy;
  bool rain=wet>.5;
  float range=rain?27.:18.;
  float y=rain?13.:8.;
  float time=clock;
  vec3 period=vec3(range,y,range);
  vec3 vel=rain?vec3(.83+cell.x*.43,-6.-cell.w*1.6,.51):vec3(.19+.22*cell.w,-.067,.14);
  vec3 p=cell.xyz*period+vel*time;
  if(!rain)p+=vec3(sin(time*.85+cell.z*72.),cos(time*1.8+cell.y*35.),sin(time+cell.z*72.))*.119;
  vec3 eye=anchor*vec3(1.,0.,1.);
  p=mod(p-eye+period*vec3(.5,0.,.5),period)+eye-period*vec3(.5,0.,.5);
  vec4 view=viewMatrix*vec4(p,1.);
  float fade=smoothstep(.49,1.24,-view.z)*(1.-smoothstep(.35,.5,length(p.xz-anchor.xz)/range));
  float phase=max(0.,dot(normalize(p-cameraPosition),sunPos));
  float h=mod(time*2.+cell.x,1.);
  vec4 q;
  if(rain){
   vec3 streak=mat3(viewMatrix)*vel;
   vec2 projected=normalize(streak.xy+vec2(.001));
   float width=.00064*max(.85,-view.z)+.00046;
   view.xy+=position.y*streak.xy*.009+vec2(projected.y,-projected.x)*position.x*width;
   float alpha=(.039+.11*cell.w*cell.w)*fade*(.4+.6*smoothstep(.02,.16,p.y));
   float block=smoothstep(.43,.9,distance(p.xz,anchor.xz));
   light=vec4(mix(vec3(.47,.62,.93),vec3(1.5,.95,.54),pow(cell.z,5.)),alpha*mix(.13,1.,block));
  }else{
   float glow=pow(phase,6.)*.7+.12;
   float a=.5+.5*cos(2.6*time+54.*cell.x);
   float width= (.0008*max(1.,-view.z)+.0022)*(1.+cell.w);
   view.xy+=position.xy*width;
   light=vec4(sunColor*(1.+2.*a),glow*fade*(.08+.42*cell.w*cell.w));
  }
  gl_Position=projectionMatrix*view;
 }`,
    fragmentShader: `varying vec2 loc;varying vec4 light;
 void main(){
  float r=dot(loc,loc);if(r>1.)discard;
  gl_FragColor=vec4(light.rgb,light.a*(1.-r)*(1.-r));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  });
  const cloud = new T.Mesh(geometry, mat);
  cloud.name = 'Suspended dust and rain';
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  scene.add(cloud);
  const waveGeom = new T.InstancedBufferGeometry();
  waveGeom.attributes = { ...geometry.attributes };
  waveGeom.index = geometry.index;
  waveGeom.instanceCount = 3800;
  const splashes = new T.Mesh(
    waveGeom,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
     attribute vec4 cell;
     uniform float clock,wet,hit;
     uniform vec3 anchor,wheels,motion;
     varying vec2 st;
     varying float alpha;
     void main(){
      bool wake=gl_InstanceID<224;
      float u=fract(cell.z+clock*(2.5+cell.y));
      float a=cell.x*6.283185;
      vec3 p;
      float sz;
      if(wake){
       vec2 fwd=normalize(motion.xz+vec2(.00001)),lateral=vec2(-fwd.y,fwd.x);
       float side=gl_InstanceID%2==0?1.:-1.;
       p=vec3(0.);
       p.xz=wheels.xz+fwd*(gl_InstanceID%4<2?.18:-.18)+lateral*side*.083;
       p.xz+=lateral*side*.135*cell.x*u-motion.xz*u*.145;
       p.y=.002+(cell.y*.139+.027)*4.*u*(1.-u);
       alpha=(1.-u)*smoothstep(.5,3.,length(motion.xz))*(1.-smoothstep(.097,.157,wheels.y))*.72;
       sz=.00135+.0018*cell.x;
      }else{
       vec2 q=mod(cell.xy*12.-anchor.xz+6.,12.)-6.;
       p=vec3(anchor.x+q.x,0.,anchor.z+q.y);
       float t=fract(clock*1.6+cell.w);
       u=t*4.;
       p.xz+=vec2(cos(a),sin(a))*max(.017,cell.w*.07)*u;
       p.y=.003+.075*cell.z*4.*u*(1.-u);
       alpha=wet*(1.-smoothstep(.57,1.,u))*.27*smoothstep(.49,1.18,length(q))*(1.-smoothstep(4.,6.,length(q)));
       sz=.00135+.0028*cell.z;
      }
      st=position.xy;
      vec4 v=viewMatrix*vec4(p,1.);v.xy+=position.xy*vec2(sz,sz*1.8);
      gl_Position=projectionMatrix*v;
     }`,
      fragmentShader: `varying vec2 st;varying float alpha;
     void main(){
       float r=dot(st,st);
       if(r>1.)discard;
       gl_FragColor=vec4(1.45,1.67,2.13,alpha*(1.-r));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    }),
  );
  splashes.name = 'Wheel spray';
  splashes.frustumCulled = false;
  scene.add(splashes);
  const prev = new T.Vector3();
  let prevT = -1;
  return (rig, time, skater, deck, forward, low) => {
    uniforms.clock.value = time;
    uniforms.wet.value = rig.rain;
    uniforms.sunPos.value.copy(rig.direction);
    uniforms.sunColor.value.setHex(0xffd08b);
    uniforms.anchor.value.copy(skater.position);
    deck.getWorldPosition(uniforms.wheels.value);
    const delta = time - prevT;
    if (delta > 0.00001 && delta < 0.15)
      uniforms.motion.value
        .subVectors(skater.position, prev)
        .multiplyScalar(1 / delta)
        .clampLength(0, 6.2);
    else if (delta < 0 || delta >= 0.15) uniforms.motion.value.set(0, 0, 0);
    prevT = time;
    prev.copy(skater.position);
    geometry.instanceCount = rig.rain ? (low ? 7200 : 22000) : 1280;
    cloud.visible = !!rig.rain || (!rig.dusk && forward > 0.16);
    splashes.visible = !!rig.rain || (rig.wet > 0 && uniforms.motion.value.length() > 0.23);
    waveGeom.instanceCount = rig.rain ? 3800 : 224;
  };
}
