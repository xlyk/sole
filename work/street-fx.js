import * as T from 'three';
import { pathAt } from './line.js';
// All particle positions are functions of time, including on a scrub backwards.
// Local sparks scatter off the moving hanger. Streaks follow a short ballistic arc.
export function streetFX(scene) {
  const geo = new T.BufferGeometry(),
    N = 64;
  const pos = new T.BufferAttribute(new Float32Array(N * 6), 3),
    rgb = new T.BufferAttribute(new Float32Array(N * 6), 3);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', rgb);
  const sparks = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      vertexColors: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      toneMapped: false,
    }),
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const seed = (i) => (Math.sin(i * 73.22) * 47632.39) % 1;
  const paint = document.createElement('canvas');
  paint.width = 256;
  paint.height = 128;
  const g = paint.getContext('2d');
  g.fillStyle = '#e4ff44';
  g.beginPath();
  g.moveTo(2, 88);
  g.lineTo(128, 8);
  g.lineTo(254, 88);
  g.lineTo(254, 118);
  g.lineTo(128, 55);
  g.lineTo(2, 118);
  g.fill();
  const tex = new T.CanvasTexture(paint);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    toneMapped: false,
  });
  const marks = new T.InstancedMesh(new T.PlaneGeometry(0.58, 0.29), mat, 15);
  marks.frustumCulled = false;
  scene.add(marks);
  const temp = new T.Object3D(),
    tint = new T.Color();
  return (s) => {
    const f = s.line;
    marks.visible = false;
    sparks.visible = false;
    if (!f) return;
    const { route, d, gate, grind, speed } = f;
    if (gate >= route.length) return;
    const item = route[gate];
    if (grind === 1) {
      sparks.visible = true;
      for (let i = 0; i < N; i++) {
        const pulse = 5.1 * d + seed(i) * 6;
        const dt = (pulse - Math.floor(pulse)) * 0.123;
        const u = seed(i + 101),
          w = seed(187 - i),
          j = seed(i * 3 + 701);
        const x = s.x + (i % 2 ? 0.18 : -0.18) + dt * speed;
        const fade =
          x < item.x + item.length * 0.5 && x > item.x - item.length * 0.5 ? (1 - dt / 0.123) ** 2 : 0;
        for (let k = 0; k < 2; k++) {
          const a = dt + k * (0.002 + 0.015 * Math.abs(u));
          pos.setXYZ(
            2 * i + k,
            x + a * (0.34 + j),
            item.height + 0.002 + Math.abs(w) * a * 0.82 - 4.9 * a * a,
            item.z + (0.034 + a * (0.3 + Math.abs(u) * 1.26)) * Math.sign(u),
          );
          rgb.setXYZ(
            2 * i + k,
            fade * (k ? 0.61 : 3.95),
            fade * (k ? 0.143 : 1.53),
            fade * (k ? 0.008 : 0.25),
          );
        }
      }
      pos.needsUpdate = rgb.needsUpdate = true;
    }
    // Braking marks ahead indicate the approaching pop zone on the moving ground.
    if (!f.visibleMarks || (!s.fisheye && s.look < 0.29) || f.feetOnly) return;
    let count = 0;
    for (let i = gate; i < route.length; i++) {
      const o = route[i];
      for (let k = 0; k < 3; k++) {
        const a = o.takeoff - 0.44 * k;
        if (s.fisheye && a < d + .55) continue;
        const z = pathAt(route, a),
          slope = (pathAt(route, a + 0.12) - z) / 0.12;
        temp.position.set(23 - a, 0.004, z);
        temp.rotation.set(-Math.PI / 2, 0, Math.PI * 0.5 - Math.atan(slope), 'XYZ');
        temp.updateMatrix();
        marks.setMatrixAt(count, temp.matrix);
        const b = i === gate ? 0.59 + 0.35 * Math.sin(s.idle * 6 + k * 1.4) : 0.21;
        tint.setRGB(b, b, b);
        marks.setColorAt(count++, tint);
      }
    }
    marks.count = count;
    marks.visible = true;
    marks.instanceMatrix.needsUpdate = true;
    marks.instanceColor.needsUpdate = true;
  };
}
