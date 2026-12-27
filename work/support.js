import * as T from 'three';
const V = T.Vector3;

// A single projection feeds the concrete, pad, and rail shaders. X/Y in
// the uniforms are world X/Z. Z holds height above the pier datum.
export function rollingFootprint() {
  const shadowCenter = new V(),
    boardAxis = new T.Vector4(),
    hubs = Array.from({ length: 4 }, () => new V());

  const hub = new V();
  const uniforms = {
    shadowCenter: { value: shadowCenter },
    boardAxis: { value: boardAxis },
    hubs: { value: hubs },
    wet: { value: 0 },
  };
  function update(deck) {
    const m = deck.matrixWorld.elements;
    shadowCenter.set(m[12], m[14], m[13] - 0.006);
    const axleTilt = Math.abs(m[9]);
    const horizontal = Math.sqrt(Math.max(0, 1 - axleTilt * axleTilt));
    boardAxis.set(m[0], m[2], m[1], 0.016 + 0.073 * horizontal);
    // Four independently moving contact points, including a tilted wheel's
    // tread radius and half width. The center can be airborne during a pop.
    for (let i = 0; i < 4; i++) {
      hub.set(i < 2 ? -0.18 : 0.18, -0.063, i % 2 ? 0.082 : -0.082).applyMatrix4(deck.matrixWorld);
      const gap = hub.y - 0.027 * horizontal - 0.013 * axleTilt;
      hubs[i].set(hub.x, hub.z, Math.max(0, gap));
    }
  }
  return { uniforms, update };
}

export const boardOcclusion = `
uniform vec3 shadowCenter,hubs[4];
uniform vec4 boardAxis;
float boardOcclusion(vec2 p, float level){
 // Project the board length onto the ground. Interpolate height along
 // that segment so the nose lifts its shadow first, even before takeoff.
 vec2 delta=p-shadowCenter.xy;
 float along=clamp(dot(delta,boardAxis.xy)/max(.00001,dot(boardAxis.xy,boardAxis.xy)),-.291,.291);
 vec2 q=delta-boardAxis.xy*along;
 float height=max(.005,shadowCenter.z+along*boardAxis.z-level);
 float width=boardAxis.w+.57*height;
 float ao=exp2(-dot(q,q)/(width*width))*.83/(1.+height*4.1);
 if(dot(delta,delta)<.26){
    for(int i=0;i<4;i++) {
      vec2 wheel=p-hubs[i].xy;
      float gap=max(0.,hubs[i].z-level);
      // A small contact core and an outer penumbra follow each hub.
      float r2=dot(wheel,wheel);
      float penumbra=.032+.45*gap;
      float shade=.64*exp2(-r2/(penumbra*penumbra))/(1.+gap*72.)
                +.35*exp2(-r2*4150.)/(1.+gap*220.);
      ao+=(1.-ao)*shade*(1.-smoothstep(.064,.146,gap));
    }
 }
 return ao;
}
`;

// Each Street batch is baked in world coordinates. Use the actual height
// and slope of the receiving fragment, including the curved rail crown.
const supportShade = `
#include <aomap_fragment>
vec2 fromBoard=ridePoint.xz-shadowCenter.xy;
float dist2=dot(fromBoard,fromBoard);
if(ridePoint.w>0. && ridePoint.y>.18 && dist2<1.21) {
  float shade=boardOcclusion(ridePoint.xz,ridePoint.y);
  #ifdef GROUND_STEEL
    // A rail fits between the wheels. The short transverse hanger
    // occludes the crown even when neither wheel touches the tube.
    for(int k=0;k<4;k+=2) {
      vec3 axle=.5*(hubs[k]+hubs[k+1]);
      vec2 d=ridePoint.xz-axle.xy;
      vec2 unit=hubs[k].xy-hubs[k+1].xy;
      d-=unit*clamp(dot(d,unit)/max(dot(unit,unit),1e-5),-.37,.37);
      float gap=max(0.,axle.z+.014-ridePoint.y);
      float radius=.022+.52*gap;
      shade+=(1.-shade)*.91*exp2(-dot(d,d)/(radius*radius))/(1.+gap*85.);
    }
  #endif
  shade*=smoothstep(.18,.235,ridePoint.y)*smoothstep(0.,.72,ridePoint.w)*(1.-smoothstep(.56,1.21,dist2));
  reflectedLight.indirectDiffuse*=1.-.94*shade;
  reflectedLight.indirectSpecular*=1.-.98*shade;
  reflectedLight.directDiffuse*=1.-.44*shade;
  reflectedLight.directSpecular*=1.-.83*shade;
}
`;

export function shadeSupport(material, footprint, { steel = false, wear = null } = {}) {
  material.customProgramCacheKey = () => (steel ? 'pier-ground-steel' : wear ? 'pier-pad' : 'pier-ink');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, footprint.uniforms);
    const point = 'varying vec4 ridePoint;\n';
    shader.vertexShader =
      point +
      shader.vertexShader.replace('#include <begin_vertex>', '$&\n ridePoint=vec4(position,normal.y);');
    shader.fragmentShader =
      point + boardOcclusion + shader.fragmentShader.replace('#include <aomap_fragment>', supportShade);
    if (steel) {
      // Polished metal at the contact strip, duller oxidized shoulders.
      shader.fragmentShader =
        '#define GROUND_STEEL\n' +
        shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        float shoulder=smoothstep(.045,.154,abs(fract(vMapUv.y)-.5));
        roughnessFactor+=.17*shoulder+.15*max(0.,.57-diffuseColor.g);
      `,
        );
    }
    if (wear) {
      shader.uniforms.scuffs = { value: wear };
      shader.fragmentShader =
        'uniform sampler2D scuffs; uniform float wet;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        // One 1.2 m material repeat. The entire pad fits one wear mask.
        vec3 patina=texture2D(scuffs,(vMapUv-.5)*vec2(.4,2.4)+.5).rgb;
        float topFace=smoothstep(.55,.98,ridePoint.w);
        float film=topFace*min(wet,1.)*smoothstep(.38,.59,diffuseColor.g+.11*(1.-patina.r));
        diffuseColor.rgb*=mix(vec3(1.),patina*1.115,topFace)*(1.-.25*film);
      `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor=mix(max(.68,roughnessFactor),.26,film);
        `,
          );
    }
  };
}
