import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { PI, sin, cos } = Math;
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// Small curled plane-tree leaves. A fan of veins follows the lobes, with a
// separate pigment field across the outer leaf and little rust-coloured spots.
function leafMap(r) {
  const c = document.createElement('canvas');
  c.width = c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#d6c18d';
  g.fillRect(0, 0, 384, 384);
  const d = g.getImageData(0, 0, 384, 384),
    p = d.data;
  for (let j = 0; j < 384; j++)
    for (let i = 0; i < 384; i++) {
      const n =
        (r() + r() - 1) * 0.25 +
        sin(i * 0.028 + j * 0.089) * sin(i * 0.047 - j * 0.084) * 0.17 +
        cos(i * 0.14 - j * 0.174) * 0.058;
      const fall = Math.min(1, Math.hypot(i - 192, j - 205) / 202);
      const k = (i + j * 384) * 4;
      p[k] = 235 + 53 * n - 67 * fall ** 2;
      p[k + 1] = 205 + 75 * n - 94 * fall ** 2;
      p[k + 2] = 157 + 100 * n - 83 * fall ** 2;
    }
  g.putImageData(d, 0, 0);
  function line(x, y, X, Y, w) {
    g.strokeStyle = '#4a1e06a1';
    g.lineWidth = w + 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(X, Y);
    g.stroke();
    g.strokeStyle = '#fff2c4aa';
    g.lineWidth = w;
    g.stroke();
  }
  for (const [x, y] of [
    [192, 0],
    [51, 54],
    [5, 153],
    [77, 323],
    [329, 325],
    [381, 162],
    [337, 51],
  ]) {
    for (let i = 0; i < 23; i++) {
      let f = (i + 2) / 25;
      const tx = 192 + (x - 192) * f,
        ty = 303 + (y - 303) * f;
      line(tx, ty, tx + (i % 2 ? 1 : -1) * 37 * (1.37 - f), ty - 37 * (1 - f), 0.81);
    }
    line(192, 303, x, y, 1.65);
  }
  line(192, 384, 192, 303, 7);
  for (let j = 0; j < 240; j++) {
    g.fillStyle = r() < 0.23 ? '#402212d9' : '#79351591';
    g.beginPath();
    g.arc(r() * 384, r() * 384, 0.45 + r() ** 5 * 9, 0, PI * 2);
    g.fill();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const half = [
  [0, 0],
  [0.067, 0.198],
  [0.12, 0.137],
  [0.19, 0.292],
  [0.169, 0.354],
  [0.34, 0.188],
  [0.335, 0.241],
  [0.393, 0.265],
  [0.476, 0.198],
  [0.386, 0.402],
  [0.455, 0.381],
  [0.405, 0.468],
  [0.247, 0.57],
  [0.403, 0.536],
  [0.396, 0.581],
  [0.467, 0.584],
  [0.445, 0.67],
  [0.498, 0.713],
  [0.35, 0.76],
  [0.238, 0.737],
  [0.309, 0.836],
  [0.122, 0.786],
  [0.027, 0.76],
  [0.009, 0.795],
  [0.013, 0.998],
];
function outline() {
  const pts = [];
  for (const [x, y] of half) pts.push([x, y]);
  for (const [x, y] of half.slice(1).reverse()) pts.push([-x, y]);
  return pts;
}
export function scatter(scene) {
  const r = rng(14153212),
    leaves = [],
    mulch = [],
    points = outline();
  const tint = [
    0x8c4616, 0xe09524, 0xba530b, 0xac3610, 0x8a5e1c, 0x9d6512, 0xdf5e09, 0xc88428, 0x6d4529, 0x955e12,
  ];
  function leaf(x, z, size, spin, variant = 0) {
    const tone = new T.Color(tint[(r() * tint.length) | 0]);
    const sx = size * (0.7 + 0.23 * r()),
      sy = size,
      twist = r() * 0.22 - 0.11;
    const edges = points.map(([a, b]) => new T.Vector2(a * (0.91 + r() * 0.18), b));
    const uv = [],
      pos = [],
      colors = [],
      index = [];
    function vert(a, b) {
      const scale = Math.abs(a) * 2;
      let height =
        (0.035 +
          0.046 * sin(9 * b + variant * 2) ** 2 +
          0.123 * scale * scale +
          0.081 * sin(6.2 * a + 2.7 * b) ** 2 +
          twist * a) *
        size;
      const u = a * sx,
        v = (b - 0.52) * sy;
      pos.push(
        x + u * cos(spin) + v * sin(spin),
        Math.max(0.0009, height),
        z - u * sin(spin) + v * cos(spin),
      );
      uv.push(0.5 + a, 1 - b);
      colors.push(
        ...tone
          .clone()
          .multiplyScalar(0.82 + r() * 0.38)
          .toArray(),
      );
    }
    const tris = T.ShapeUtils.triangulateShape(edges, []);
    for (const e of edges) vert(e.x, e.y);
    for (const t of tris) index.push(...t);
    const geo = new T.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    leaves.push(geo);
  }
  const add = (x, z, size) => leaf(x, z, size, 6.283 * r(), r());
  // Windrows collect at the far curb, with only a handful of leaves in the line.
  for (let j = 0; j < 46; j++) {
    const x = r() * 55 - 27,
      z = (r() < 0.55 ? 1 : -1) * (12.2 + 1.8 * r());
    for (let i = 0; i < 12; i++) add(x + (r() + r() - 1) * 2.1, z + (r() - 0.39) * 1.82, 0.036 + r() * 0.1);
  }
  for (let j = 0; j < 130; j++) {
    const x = r() * 54 - 27,
      z = r() * 23.6 - 11.8;
    if (Math.abs(x - 8) > 0.9 || Math.abs(z) > 0.71) add(x, z, 0.033 + r() * 0.075);
  }
  leaf(7.426, -0.047, 0.083, 2.74);
  leaf(7.306, -0.281, 0.051, 0.49);
  leaf(8.433, -0.355, 0.077, 0.26);
  leaf(8.58, -0.371, 0.046, 1.21);
  leaf(7.948, 0.517, 0.057, 4.13);
  const litter = new T.Mesh(
    mergeGeometries(leaves),
    new T.MeshStandardMaterial({ map: leafMap(r), roughness: 0.74, side: T.DoubleSide, vertexColors: true }),
  );
  litter.name = 'Fallen sycamore leaves';
  litter.castShadow = litter.receiveShadow = true;
  scene.add(litter);
  const chips = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true, roughness: 0.89 }),
    3200,
  );
  const o = new T.Object3D(),
    color = new T.Color();
  for (let i = 0; i < chips.count; i++) {
    let x, z;
    if (i < 66) {
      x = 7.5 + r() * 1.42;
      z = -0.45 + r() * 0.16;
    } else {
      x = r() * 55 - 27.5;
      z = r() * 29.5 - 14.75;
    }
    let a = 0.0008 + r() ** 3 * 0.0032;
    const wood = r() < 0.084;
    o.position.set(x, 0.00036, z);
    o.scale.set(a * (wood ? 4.6 : 1.16), a * 0.5, a * (0.43 + r() * 0.56));
    o.rotation.set(0.03, r() * PI, 0.088);
    o.updateMatrix();
    chips.setMatrixAt(i, o.matrix);
    color.setHex(wood ? 0x754117 : 0x4d4843).multiplyScalar(0.38 + r() ** 2 * 3.9);
    chips.setColorAt(i, color);
  }
  chips.castShadow = chips.receiveShadow = true;
  scene.add(chips);
  const driftMesh = leaves.at(-4).clone();
  driftMesh.center();
  driftMesh.deleteAttribute('color');
  const drift = new T.InstancedMesh(driftMesh, litter.material, 73);
  const params = [];
  for (let i = 0; i < drift.count; i++) {
    params.push([r() * 54 - 27, r() * 16, r() * 7, 0.38 + r() * 0.42, r() * 6.28]);
    drift.setColorAt(i, color.setHex(tint[i % tint.length]).multiplyScalar(1.38));
  }
  drift.castShadow = drift.receiveShadow = true;
  drift.frustumCulled = false;
  scene.add(drift);
  return (t, rig, gaze) => {
    drift.visible = gaze > 0.01 && !rig.rain;
    if (!drift.visible) return;
    for (let i = 0; i < drift.count; i++) {
      const [x, b, seed, v, d] = params[i],
        age = (t * v + seed) % 8,
        u = age / 8;
      const a = age * 3.6 + d,
        p = Math.pow(1 - u, 1.4);
      o.position.set(
        x + Math.sin(a * 0.9) * 0.5 + age * 0.52,
        0.048 + 6.5 * p + 0.24 * Math.sin(a) * p,
        13 - b * 0.46 - age * 0.9 + 0.35 * Math.cos(a),
      );
      o.rotation.set(0.3 + 0.93 * Math.sin(d + age * 2.57), a, v * 0.87 * Math.cos(a));
      o.scale.setScalar(
        (0.52 + 0.87 * v) * Math.min(1, 8 * u, 10 - 10 * u) * T.MathUtils.smoothstep(gaze, 0.02, 0.43),
      );
      o.updateMatrix();
      drift.setMatrixAt(i, o.matrix);
    }
    drift.instanceMatrix.needsUpdate = true;
  };
}
