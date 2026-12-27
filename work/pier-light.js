import * as T from 'three';

// Centres of the paired lamp heads, in pier coordinates. Geometry, direct
// illumination and wet reflections must agree even when the rider turns.
export const lampSpread = 0.72;
export const quayAmber = [19.6, 7.49, -12.1];
export const quayBlue = [-4, 7.49, 12.14];
export const pierLamps = [
  { at: [-23.5, 7.49, 12.14], cool: false, color: 0xff903e, range: 19, dusk: 124, rain: 315 },
  { at: quayBlue, cool: true, color: 0xacddff, range: 22, dusk: 153, rain: 586 },
  { at: [18, 7.49, 12.14], cool: false, color: 0xff9c54, range: 19, dusk: 124, rain: 315 },
  { at: [-19.6, 7.49, -12.1], cool: true, color: 0x76d2ff, range: 19, dusk: 112, rain: 286 },
  { at: quayAmber, cool: false, color: 0xff782d, range: 26, dusk: 184, rain: 895 },
];

// Broad light reflected from the two lamp banks and wet quayside.
// Use the pier coordinates and real surface normals, so a turning board
// catches a different reflection from the shoes even at the same pixel.
const lobes = `
uniform vec4 quayWarm, quayCool;
uniform float quayResponse;
vec3 quayLobe(vec3 n,vec3 v,vec4 bank,float rough,vec3 paint,float metallic) {
  vec3 l = mat3(viewMatrix) * bank.xyz;
  float incidence = max(0.,dot(n,l));
  vec3 h=normalize(l+v);
  float tightness=mix(76.,4.,sqrt(clamp(rough,0.,1.)));
  float highlight=pow(clamp(dot(h,n),0.,1.),tightness);
  vec3 base=mix(vec3(.04),paint,metallic);
  vec3 spec=base+(1.-base)*pow(1.-clamp(dot(v,h),0.,1.),5.);
  vec3 reflection=highlight*spec*(tightness*.08+.3)*incidence;
  // The second broad lobe is the lamp's return from the wet pavement.
  vec3 bounce=mat3(viewMatrix)*(bank.xyz*vec3(1.,-1.,1.));
  float glancing=pow(1.-clamp(dot(v,n),0.,1.),3.);
  float side=.24+.76*max(0.,dot(n,bounce));
  float diffuse=.27*incidence+.045*side;
  return bank.w*(paint*(1.-metallic)*diffuse + reflection + side*glancing*(.078+.085*rough));
}
`;
const scatter = `
#include <lights_fragment_end>
if(quayWarm.w>0.) {
  vec3 nPier=normalize(mix(nonPerturbedNormal,normal,.62));
  vec3 vPier=normalize(vViewPosition);
  vec3 amber=quayLobe(nPier,vPier,quayWarm,roughnessFactor,diffuseColor.rgb,metalnessFactor);
  vec3 blue=quayLobe(nPier,vPier,quayCool,roughnessFactor,diffuseColor.rgb,metalnessFactor);
  reflectedLight.indirectSpecular += quayResponse*(amber*vec3(1.,.441,.161)+blue*vec3(.225,.68,1.));
}
`;
export function pierLight(deck, rider) {
  const warm = new T.Vector4(),
    cool = new T.Vector4();
  // Install before the contact occlusion stage so soles still block bounced light.
  const response = new Map();
  for (const part of deck.children) response.set(part.material, 1);
  // The dry cloth scatters more broadly than the sealed veneers.
  for (const part of rider.group.children)
    response.set(part.material, part.material === rider.shoeMaterial ? 0.87 : 0.48);
  for (const [m, weight] of response) {
    const prepare = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + '-pier-return';
    m.onBeforeCompile = (s, renderer) => {
      prepare.call(m, s, renderer);
      s.uniforms.quayWarm = { value: warm };
      s.uniforms.quayCool = { value: cool };
      s.uniforms.quayResponse = { value: weight };
      s.fragmentShader = lobes + s.fragmentShader.replace('#include <lights_fragment_end>', scatter);
    };
  }
  function bank(u, p, [x, y, z], power) {
    const dx = x - p.x,
      dy = y - p.y,
      dz = z - p.z;
    const d = Math.hypot(dx, dy, dz);
    u.set(dx / d, dy / d, dz / d, (power * 550) / (310 + d * d));
  }
  return (p, sky) => {
    const level = sky === 2 ? 1 : sky === 3 ? 0.59 : 0;
    if (!level) {
      warm.w = cool.w = 0;
      return;
    }
    bank(warm, p, quayAmber, 1.35 * level);
    bank(cool, p, quayBlue, 1.52 * level);
  };
}
