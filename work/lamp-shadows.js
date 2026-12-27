import * as T from 'three';
import { surface, halfWidth } from './deck.js';
import { pierLamps, lampSpread } from './pier-light.js';

// A flat receiver needs only silhouettes. Project through each real fixture
// onto the pier, without six shadow cameras per point light. Each atlas
// quadrant holds both bulbs of one post. RG stores coverage, BA proximity.
const span = 3.2;
const project = `
uniform vec3 emitters[4];
uniform vec2 center;
varying vec2 footprint;
varying vec4 mask;
void main() {
  int slot = gl_InstanceID / 2;
  float side = float(gl_InstanceID - slot*2);
  vec3 light = emitters[slot];
  light.x += (side*2.-1.)*${lampSpread};
  vec3 p = (modelMatrix * vec4(position,1.)).xyz;
  float h = max(p.y,0.);
  vec2 ground = p.xz + (p.xz-light.xz)*(h/(light.y-h));
  footprint = (ground-center) * ${(2 / span).toFixed(6)};
  vec2 tile = vec2(slot-2*(slot/2),slot/2);
  gl_Position = vec4(footprint*.5+tile-.5,0.,1.);
  vec2 bulb = vec2(1.-side,side);
  mask = vec4(bulb,bulb/(1.+h*1.52));
}`;
const raster = `
varying vec2 footprint;
varying vec4 mask;
void main() {
  if (max(abs(footprint.x),abs(footprint.y))>1.) discard;
  gl_FragColor=mask;
}`;

export const lampDeclarations = `
uniform vec3 castTile[${pierLamps.length}];
uniform vec2 castCenter;
uniform float castDetail;
uniform sampler2D castAtlas;
float occluded(vec3 tile, vec2 d) {
  float reach = 1.-smoothstep(1.15,1.53,max(abs(d.x),abs(d.y)));
  if(tile.z*reach<=0.) return 0.;
  vec2 uv = tile.xy + d*${(0.5 / span).toFixed(7)};
  // The nearer the blocker, the tighter its penumbra. Sample a wide
  // footprint first so the soft edge extends beyond the hard silhouette.
  vec4 area = textureLod(castAtlas,uv,3.35+castDetail);
  vec2 near = area.ba/max(vec2(.001),area.rg);
  vec2 kernel = smoothstep(vec2(.21),vec2(.99),near);
  vec2 core = textureLod(castAtlas,uv,1.23+castDetail).rg;
  vec2 cover = mix(area.rg,core,.16+.82*kernel);
  return dot(cover,vec2(.48))*tile.z*reach;
}
`;

// One low-resolution, closed silhouette in deck space. The camera still
// sees the detailed castings, tread, fasteners and rotating wheel prints.
function deckHull(deck) {
  const xyz = [],
    indices = [];
  function tube(rows, n, sample) {
    const start = xyz.length / 3;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < n; j++) {
        xyz.push(...sample(i, j));
        if (i < rows) {
          const a = start + n * i + j,
            b = start + n * i + ((j + 1) % n);
          indices.push(a, b, b + n, a, b + n, a + n);
        }
      }
  }
  tube(40, 10, (i, j) => {
    const x = 0.4075 * Math.sin(Math.PI * (i / 40 - 0.5));
    const z = halfWidth(x) * ((j < 5 ? j : 9 - j) * 0.5 - 1);
    return [x, surface(x, z) - (j < 5 ? 0 : 0.011), z];
  });
  const hubs = deck.children.find((part) => part.isInstancedMesh);
  const local = new T.Matrix4();
  const section = [-0.016, -0.016, -0.01, 0.01, 0.016, 0.016];
  for (let i = 0; i < hubs.count; i++) {
    hubs.getMatrixAt(i, local);
    const [x, y, z] = local.elements.slice(12, 15);
    // The tire is axially symmetric, so its spin does not change the silhouette.
    tube(5, 12, (k, j) => {
      const a = (j * Math.PI) / 6;
      const r = k === 0 || k === 5 ? 0 : k === 1 || k === 4 ? 0.024 : 0.027;
      return [x + r * Math.sin(a), y + r * Math.cos(a), z + section[k]];
    });
    if (z > 0) {
      tube(4, 8, (k, j) => {
        const a = (j * Math.PI) / 4;
        const r = k === 2 ? 0.025 : 0.013;
        return [x + r * Math.sin(a), y + r * Math.cos(a) + (k === 2 ? 0.012 : 0), (k - 2) * z * 0.5];
      });
      tube(1, 8, (k, j) => [
        x + 0.025 * Math.cos((j * Math.PI) / 4),
        y * k,
        0.022 * Math.sin((j * Math.PI) / 4),
      ]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setIndex(indices);
  return g;
}

export function lampShadows(renderer) {
  const target = new T.WebGLRenderTarget(1024, 1024, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const scene = new T.Scene(),
    camera = new T.Camera();
  const center = new T.Vector2(),
    clear = new T.Color();
  const tiles = pierLamps.map(() => new T.Vector3());
  const emitters = Array.from({ length: 4 }, () => new T.Vector3());
  const uniforms = {
    castTile: { value: tiles },
    castCenter: { value: center },
    castAtlas: { value: target.texture },
    castDetail: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    vertexShader: project,
    fragmentShader: raster,
    uniforms: { emitters: { value: emitters }, center: { value: center } },
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
  });
  function bind(deck) {
    function add(part, shape) {
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', shape.attributes.position);
      g.setIndex(shape.userData.castIndex ?? shape.index);
      const proxy = new T.Mesh(g, mat);
      proxy.matrixWorldAutoUpdate = proxy.matrixAutoUpdate = proxy.frustumCulled = false;
      proxy.matrixWorld = part.matrixWorld;
      scene.add(proxy);
    }
    add(deck, deckHull(deck));
    // Share live garment positions. The shadow-only torso and arms follow
    // the same skeleton, without introducing body meshes into the camera.
    for (const obj of deck.parent.children) {
      if (obj === deck) continue;
      obj.traverse((part) => {
        if (part.isMesh && part.castShadow) add(part, part.geometry);
      });
    }
  }
  function update(deck, rig, low) {
    if (!rig.dusk) return;
    const p = deck.parent.position;
    center.set(p.x, p.z);
    let count = 0;
    for (let i = 0; i < pierLamps.length; i++) {
      const {
        at: [x, y, z],
        range,
      } = pierLamps[i];
      // A post fades out before it leaves the atlas. The outer north
      // pair are 41.5 m apart, so at most four posts can contribute.
      const end = Math.min(18.5, Math.sqrt(range * range - y * y));
      const w = 1 - T.MathUtils.smoothstep(Math.hypot(p.x - x, p.z - z), end - 4.5, end);
      tiles[i].z = w;
      if (!w) continue;
      emitters[count].set(x, y, z);
      tiles[i].set(0.25 + 0.5 * (count % 2), 0.25 + 0.5 * Math.floor(count / 2), w);
      count++;
    }
    if (!count) return;
    if (!scene.children.length) bind(deck);
    for (const part of scene.children) part.geometry.instanceCount = count * 2;
    const size = low ? 512 : 1024;
    target.setSize(size, size);
    uniforms.castDetail.value = low ? -1 : 0;
    const prior = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try {
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(prior);
      renderer.setClearColor(clear, alpha);
    }
  }
  return { uniforms, update };
}
