// Skatewear. Shoe patterns are laid out in millimetres, mirrored over the medial axis.
import * as T from 'three';

const { sin, cos, sqrt, abs, PI, exp, pow, max, min } = Math;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const tau = PI * 2,
  clamp = (x, l = 0, h = 1) => min(h, max(l, x)),
  mix = (a, b, t) => a + (b - a) * t;
const gauss = (t) => exp(-t * t);
const ease = (t) => {
  const f = clamp(t);
  return f * f * (3 - 2 * f);
};
const color = (hex) => new T.Color(hex);
function noiseSource(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Periodic grain at several scales, from rubbed-in grime down to the nap.
// Synthesised once in pattern space. No screen-space noise on moving fabric.
function dyeField(w, h, random) {
  const result = new Float32Array(w * h);
  for (const [size, gain] of [
    [128, 0.54],
    [64, 0.32],
    [32, 0.24],
    [16, 0.18],
    [8, 0.15],
    [4, 0.105],
  ]) {
    const cols = w / size,
      rows = h / size;
    const lattice = Float32Array.from({ length: cols * rows }, () => random() * 2 - 1);
    for (let y = 0, k = 0; y < h; y++) {
      const j = Math.floor(y / size),
        v = ease(y / size - j),
        bottom = j * cols,
        top = ((j + 1) % rows) * cols;
      for (let i = 0; i < cols; i++) {
        const a = mix(lattice[bottom + i], lattice[top + i], v);
        const b = mix(lattice[bottom + ((i + 1) % cols)], lattice[top + ((i + 1) % cols)], v);
        for (let x = 0; x < size; x++, k++) result[k] += gain * mix(a, b, ease(x / size));
      }
    }
  }
  return result;
}
function cloth(denim = false) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d');
  const w = (canvas.width = denim ? 768 : 512),
    h = (canvas.height = denim ? 1536 : 512);
  const random = noiseSource(317);
  const image = ctx.createImageData(w, h),
    p = image.data;
  const dye = dyeField(w, h, random);
  const warp = Array.from({ length: w }, () => random() * 24 - 12);
  for (let y = 0, i = 0; y < h; y++) {
    const weft = random() * 12 - 6,
      t = 1 - y / h;
    const knee = gauss((t - 0.363) / 0.089),
      shin = gauss((t - 0.16) / 0.125),
      thigh = gauss((t - 0.58) / 0.134);
    const seamRipple = 2.1 * sin(y * 0.017) + 1.3 * sin(y * 0.041) + 0.58 * sin(y * 0.091);
    for (let x = 0; x < w; x++) {
      const u = x / w,
        a = random() + random() + random() - 1.5,
        n = dye[y * w + x];
      if (denim) {
        // A 3/1 right-hand twill. Long indigo warp streaks and bleached weft.
        const thread = sin(PI * (x * 0.5 + y * 0.375) + 1.38 * n + 0.076 * warp[x] + 0.1 * weft);
        const grain = 0.69 * warp[x] + weft + a * 29 + thread * 10 + (a > 0.97 ? 38 : 0);
        const front = gauss((u - 0.5) / 0.18),
          inside = gauss((abs(u - 0.5) - 0.196) / 0.074);
        const seam = abs(abs(x - w * 0.5 - seamRipple) - w * 0.25);
        // The doubled plies take a deeper dye. The exposed lip bleaches first.
        const fade = front * (0.43 * knee + 0.19 * thigh + 0.15 * shin) + 0.097 * inside;
        const pucker = sin(y * 0.121 + n * 1.7) + 0.64 * cos(y * 0.247 + cos(y * 0.08));
        const haze =
          gauss((seam - 15) / 12) * (0.18 + 0.116 * pucker) -
          0.19 * gauss((seam - 31) / 10) -
          0.25 * gauss(seam / 10);
        const wear = clamp(fade + haze + 0.35 * n, -0.28, 0.82);
        const slub = sin(x * 0.234 + 1.91 * n) * 1.9 + sin(x * 0.045 + n * 3) * 2.4;
        p[i++] = 41 + wear * 128 + grain + slub;
        p[i++] = 61 + wear * 127 + grain + slub;
        p[i++] = 86 + wear * 104 + grain + slub;
      } else {
        const v = 205 + a * 64 + 9 * sin(0.7 * x + 1.1 * y + 0.81 * n) + 0.43 * warp[x] + n * 53;
        p[i++] = v;
        p[i++] = v;
        p[i++] = v;
      }
      p[i++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  if (denim) {
    // Frayed high points on the knee. Tiny horizontal threads catch the light.
    for (let i = 0; i < 2500; i++) {
      const u = (random() + random() + random() - 1.5) * 0.111;
      const x = w * (0.51 + u),
        y = h * (0.643 + 0.046 * (random() + random() - 1) + 0.11 * u + 0.004 * sin(57 * u));
      ctx.fillStyle = random() > 0.23 ? '#f3ead330' : '#0e192f2b';
      ctx.fillRect(x, y, random() * 7 + 1, random() * 0.8 + 0.32);
    }
    // Pale, broken weft threads where the kneecap stretches the cloth.
    for (let i = 0; i < 475; i++) {
      const u = random() + random() - 1;
      const x = w * 0.435 + u * 46;
      const y = h * 0.659 + 9 * u + 3 * sin(4 * u) + 23 * (random() + random() - 1);
      ctx.fillStyle = random() < 0.24 ? '#151b25aa' : '#fff3cc9a';
      ctx.fillRect(x, y, random() ** 2 * 14 + 1, random() * 0.86 + 0.28);
    }
    // Feathered whiskers converge where the trouser creases at the inseam.
    for (let i = 0; i < 42; ++i) {
      const sign = i % 2 ? 1 : -1;
      const start = 0.27 + random() * 0.31;
      const width = 2 + 7 * random(),
        reach = 46 + 141 * random(),
        slope = 0.67 * random() - 0.32;
      const y0 = h * (1 - start);
      for (let x = 0; x < reach; ++x) {
        const t = x / reach,
          X = w * (0.5 + sign * 0.24) - x * sign;
        const Y = y0 + x * slope + 5 * sin(t * 2.5 + i * 7) + 2 * sin(t * 6) + random();
        const strength = (1 - t) * (0.21 + 0.19 * random());
        ctx.fillStyle = 'rgba(11,22,38,' + strength + ')';
        ctx.fillRect(X, Y, 1, width * (1 - t));
        ctx.fillStyle = 'rgba(215,223,225,' + strength * 0.6 + ')';
        ctx.fillRect(X, Y - (1 - t) * width * 0.63, 1, 0.64 * width * (1 - t));
      }
    }
    // Raised flat-felled seams with a wavy edge, ochre top-stitch and wear halos.
    for (const sx of [w * 0.25, w * 0.75]) {
      for (let y = 0; y < h; y++) {
        const x = sx + 2.1 * sin(y * 0.017) + 1.3 * sin(y * 0.041) + 0.58 * sin(y * 0.091);
        for (const [dx, width, stroke] of [
          [-18, 4, '#16253065'],
          [-14, 4, '#abbaca57'],
          [-10, 7, '#0b193c7a'],
          [-4, 5, '#0c142590'],
          [0, 2, '#07101cef'],
          [2, 2, '#ece1c27a'],
          [4, 9, '#25345365'],
          [14, 3, '#192e4191'],
        ]) {
          ctx.fillStyle = stroke;
          ctx.fillRect(x + dx, y, width, 1);
        }
        if (y % 10 < 7)
          for (const dx of [-9, 8]) {
            ctx.fillStyle = '#141f36a0';
            ctx.fillRect(x + dx - 1, y, 4, 1);
            ctx.fillStyle = random() > 0.27 ? '#dfa95efa' : '#ffdb8de0';
            ctx.fillRect(x + dx + 0.24 * sin(y * 0.68), y, 2.35, 1);
          }
      }
    }
    // Store the two lines of fly stitching in the spare alpha channel.
    // The thread then shares the twill's mip levels and anisotropic filtering.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,0.77)';
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.setLineDash([4.5, 3.25]);
    for (const dx of [-2, 2]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.404, h * 0.241 + dx * 1.5);
      ctx.bezierCurveTo(w * 0.421, h * 0.238 + dx * 1.5, w * 0.438 + dx, h * 0.223, w * 0.438 + dx, h * 0.193);
      for (let y = 0.193 * h; y > h * 0.052; y -= 2)
        ctx.lineTo(w * 0.438 + dx + 0.7 * sin(y * 0.074) + 0.26 * cos(y * 0.163), y);
      ctx.stroke();
    }
    ctx.restore();
    for (const y of [h - 7, h - 26]) {
      ctx.fillStyle = '#0b152994';
      ctx.fillRect(0, y - 2, w, 3);
      ctx.fillStyle = '#c4cad480';
      ctx.fillRect(0, y + 1, w, 2);
      for (let x = 0; x < w; x += 9) {
        ctx.fillStyle = 'rgba(213,181,129,' + (0.43 + 0.42 * random()) + ')';
        ctx.fillRect(x, y, 6.4, 1.8);
      }
    }
  } else {
    ctx.lineWidth = 1;
    for (let i = 0; i < 24000; i++) {
      const x = random() * w,
        y = random() * h;
      ctx.strokeStyle = random() < 0.5 ? '#07070740' : '#ffffff98';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + random() * 5 - 1.5, y + random() * 2 - 1);
      ctx.stroke();
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Rib knit has raised wales and paired loop stitches. Filter both at distance
// with the same mip chain, so the yarn cannot crawl across the ankle.
function ribKnit() {
  const w = 768,
    h = 384,
    random = noiseSource(2891);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) {
    const row = y / 8,
      drift = 0.032 * sin((tau * y) / h) + 0.019 * cos((3 * tau * y) / h);
    for (let x = 0; x < w; x++) {
      const rib = (32 * x) / w + drift;
      const wale = 0.5 + 0.5 * cos(tau * rib);
      const thread = 3 * rib + 0.03 * sin(tau * row);
      const knit = cos(tau * row + 2.75 * abs(thread - Math.round(thread)) * 2);
      const fuzz = 32 * (random() + random() - 1);
      const yarn = 184 + 34 * wale - 28 * pow(1 - wale, 5) + 17 * knit + 10 * cos(tau * thread) + fuzz;
      image.data[i++] = yarn;
      image.data[i++] = yarn;
      image.data[i++] = yarn;
      image.data[i++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function material(map, roughness = 0.88, bump = 0.00019) {
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness,
    bumpMap: map,
    bumpScale: bump,
    side: T.DoubleSide,
  });
}
function meshOf(geo, mat) {
  const mesh = new T.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
function profile(rows) {
  // Piecewise Hermite interpolation with slope limiting at pattern extrema.
  return (z, k = 1) => {
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1][0] < z) i++;
    let a = rows[max(0, i - 1)],
      b = rows[i],
      c = rows[i + 1],
      d = rows[min(i + 2, rows.length - 1)];
    let len = c[0] - b[0],
      t = clamp((z - b[0]) / len);
    let m = (b[k] - a[k]) * (c[k] - b[k]) < 0 ? 0 : (len * (c[k] - a[k])) / (c[0] - a[0]);
    let n = (d[k] - c[k]) * (c[k] - b[k]) < 0 ? 0 : (len * (d[k] - b[k])) / (d[0] - b[0]);
    return mix(b[k], c[k], t * t * (3 - 2 * t)) + t * (1 - t) * ((1 - t) * m - t * n);
  };
}

// The upper, metal eyelets and rubber outsole share a single draw call.
// Individual pattern pieces carry their own surface roughness and metallic response.
function shoeMaterial(map) {
  const mat = material(map, 0.85, 0.00043);
  mat.onBeforeCompile = (shader) => {
    const response = 'varying vec3 vSurface;\n';
    shader.vertexShader =
      'attribute vec3 surface;\n' +
      response +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSurface=surface;');
    shader.fragmentShader =
      response +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        // Burnished nap and crushed leather catch smaller, sharper highlights.
        float nap=sampledDiffuseColor.r-.64;
        roughnessFactor=clamp(vSurface.x-nap*(.21+.16*vSurface.z),.24,1.);
        float woven=1.-smoothstep(.01,.06,abs(vSurface.z-.42));
        float cotton = 1.-smoothstep(.01,.05,abs(vSurface.z-.49));
        vec2 braid = vMapUv*mix(vec2(132.,101.),vec2(104.,81.),cotton);
        vec2 footprint = fwidth(braid);
        float visibility = 1.-smoothstep(.24,.84,max(footprint.x,footprint.y));
        float grain = cos(6.283185*braid.x+1.5*cos(braid.y*6.283185));
        diffuseColor.rgb*=1.+woven*visibility*.24*grain;
        float plait=cos(6.283185*(.41*abs(braid.x)+braid.y))*cos(3.141593*braid.x);
        diffuseColor.rgb*=1.+cotton*(.33*visibility*plait+.69*nap);
        diffuseColor.rgb*=1.+smoothstep(.55,.7,vSurface.z)*nap*.64;
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor=vSurface.y;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=vSurface.z*(.0015+.034*pow(grazing,2.75))*vec3(1.,.93,.81);
        #include <opaque_fragment>
      `,
        );
  };
  return mat;
}
const RUBBER = [0.71, 0, 0],
  NUBUCK = [0.91, 0, 0.73],
  LEATHER = [0.61, 0, 0.09],
  EYELET = [0.32, 0.72, 0];
const LACE = [0.83, 0, 0.49],
  WOVEN = [0.89, 0, 0.42],
  THREAD = [0.68, 0, 0.11],
  PLASTIC = [0.4, 0.07, 0];

// Project a coarser set of triangles through the actual animated vertices.
// Keep shared boundaries and both ends of every patch even for odd grids.
function castGrid(indices, start, nx, ny, sx, sy) {
  for (let y = 0; y < ny; y += sy) {
    const down = Math.min(sy, ny - y) * (nx + 1);
    for (let x = 0; x < nx; x += sx) {
      const a = start + y * (nx + 1) + x,
        b = a + Math.min(sx, nx - x);
      indices.push(a, a + down, b, b, a + down, b + down);
    }
  }
}

// Pattern coordinates are millimetres. Disjoint UV islands keep all fibres
// aligned with the direction of the corresponding seam or length of lace.
function pattern() {
  const pos = [],
    rgb = [],
    tex = [],
    indices = [],
    cast = [],
    surfaces = [],
    flex = [];
  let fabric = RUBBER,
    softStart = -1;
  function fabricType(value) {
    fabric = value;
  }
  function patch(nx, ny, fn, hex) {
    const start = pos.length / 3,
      base = color(hex);
    // Skip stitches, eyelets and sub-millimetre tread marks in the lamp pass.
    if (nx >= 12 && fabric !== EYELET && fabric !== THREAD)
      castGrid(cast, start, nx, ny, fabric === LACE ? 4 : 5, 5);
    for (let y = 0; y <= ny; y++)
      for (let x = 0; x <= nx; x++) {
        const u = x / nx,
          v = y / ny;
        const [p, shade = 1, s = u, t = v, weight = 0, roughness = fabric[0]] = fn(u, v, x, y);
        pos.push(0.001 * p.x, 0.001 * p.y, 0.001 * p.z);
        const c = max(0.005, shade);
        rgb.push(base.r * c, base.g * c, base.b * c);
        tex.push(s, t);
        surfaces.push(roughness, fabric[1], fabric[2]);
        if (weight !== 0 && softStart < 0) softStart = pos.length - 3;
        if (softStart >= 0) flex.push(weight);
        const i = start + x + y * (nx + 1);
        if (x < nx && y < ny) indices.push(i, i + nx + 1, i + 1, i + 1, i + nx + 1, i + nx + 2);
      }
  }
  function cord(
    points,
    w,
    h,
    hex,
    nx = 6,
    ny = 12,
    normal = V(0, 1, 0),
    twist = 0,
    shade = null,
    weight = null,
  ) {
    const curve = new T.CatmullRomCurve3(points);
    // A flat cotton tape has a rolled selvage. Pinch it where it enters
    // an eyelet and twist the two faces together around the knot.
    const tape = fabric === LACE;
    const repeats = tape ? curve.getLength() / 167 : 0.29;
    if (tape) nx = 16;
    let p, r, n;
    patch(
      nx,
      ny,
      (u, v, i) => {
        if (!i) {
          p = curve.getPoint(v);
          const t = curve.getTangent(v);
          r = V()
            .crossVectors(typeof normal === 'function' ? normal(v) : normal, t)
            .normalize();
          if (twist) r.applyAxisAngle(t, twist * sin(v * PI * 1.5));
          n = V().crossVectors(t, r).normalize();
        }
        const a = u * tau,
          x = cos(a),
          y = sin(a);
        let brightness = 0.66 + 0.34 * y;
        let along = w * x,
          up = h * y;
        if (tape) {
          const pinch = pow(abs(v * 2 - 1), 6);
          const edge = gauss((abs(x) - 0.81) / 0.155);
          const sag = 0.07 * sin(12 * v + 4.1 * x) + 0.12 * edge;
          along = w * x * (1.065 - 0.34 * pinch);
          up = h * Math.sign(y) * pow(abs(y), 0.69) * (0.84 + 0.16 * pinch + sag);
          // Keep the rounded hem light, with a narrow groove inside it.
          const hem = gauss((abs(x) - 0.92) / 0.087);
          brightness *= 1.18 + 0.53 * hem - 0.31 * pinch - 0.67 * gauss((abs(x) - 0.67) / 0.17);
        }
        const surface = p.clone().addScaledVector(r, along).addScaledVector(n, up);
        return [
          surface,
          shade ? brightness * shade(v, u, surface) : brightness,
          tape ? 0.048 * x : 0.087 * u,
          v * repeats,
          weight ? weight(v) : 0,
        ];
      },
      hex,
    );
  }
  function stitch(points, hex = 0xc7b8a7, normal = V(0, 1, 0), stride = 3.35, size = 0.5) {
    const curve = new T.CatmullRomCurve3(points),
      before = fabric;
    fabric = THREAD;
    const count = max(1, Math.round(curve.getLength() / stride));
    for (let i = 0; i < count; i++) {
      const p = curve.getPointAt((i + 0.09) / count),
        q = curve.getPointAt((i + 0.87) / count);
      const tan = q.clone().sub(p);
      const r = V().crossVectors(tan, normal).normalize().multiplyScalar(size);
      patch(
        1,
        1,
        (u, v) => [
          p
            .clone()
            .addScaledVector(tan, u)
            .addScaledVector(r, 2 * v - 1),
          1,
          u * 0.03,
          v * 0.01,
        ],
        hex,
      );
    }
    fabric = before;
  }
  function finish(mat) {
    const geo = new T.BufferGeometry();
    const vertices = new T.Float32BufferAttribute(pos, 3);
    geo.setAttribute('position', vertices);
    geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    geo.setAttribute('surface', new T.Float32BufferAttribute(surfaces, 3));
    geo.setIndex(indices);
    geo.userData.castIndex = cast;
    geo.computeVertexNormals();
    const mesh = meshOf(geo, mat);
    // The loose lace sections are the only deformable vertices on a shoe.
    // Sample from instantaneous pose to keep pausing and reverse scrubbing deterministic.
    const base = vertices.array.slice(softStart),
      down = V(),
      q = new T.Quaternion();
    vertices.setUsage(T.DynamicDrawUsage);
    let lastX, lastY, lastZ;
    mesh.userData.drape = function (foot) {
      if (softStart < 0) return;
      down.set(0, -1, 0).applyQuaternion(q.copy(foot.quaternion).invert());
      const lift = ease((foot.position.y - 0.2) / 0.42);
      const dx = 0.016 * down.x,
        dz = 0.017 * down.z - 0.007 * lift,
        dy = 0.009 * (1 + down.y) + 0.012 * lift;
      // The shoe moves rigidly during setup and most Street approaches.
      // Its mesh keeps the last uploaded lace shape until those inputs change.
      if (dx === lastX && dy === lastY && dz === lastZ) return;
      lastX = dx;
      lastY = dy;
      lastZ = dz;
      const out = vertices.array;
      for (let j = 0, i = softStart; j < flex.length; j++, i += 3) {
        const b = j * 3,
          a = flex[j];
        out[i] = base[b] + a * (dx + Math.sign(base[b]) * 0.004 * lift);
        out[i + 1] = base[b + 1] + a * dy;
        out[i + 2] = base[b + 2] + a * dz;
      }
      vertices.clearUpdateRanges();
      vertices.addUpdateRange(softStart, base.length);
      vertices.needsUpdate = true;
    };
    return mesh;
  }
  return { patch, cord, stitch, finish, fabricType };
}

export function outsole(side) {
  // Midsole plan, asymmetric toe box and a modest toe spring.
  const width = profile([
    [-141, 0],
    [-140, 10],
    [-137, 19],
    [-131, 29.5],
    [-121, 38.5],
    [-105, 46.2],
    [-85, 51],
    [-62, 53],
    [-41, 52],
    [0, 46.8],
    [39, 43.8],
    [80, 43.6],
    [103, 42.1],
    [119, 38],
    [130, 30],
    [138, 18],
    [140, 11],
    [141, 0],
  ]);
  const bias = (z) => side * (-6 * gauss((z + 124) / 37) + 3 * gauss((z - 18) / 45));
  const base = (z) => 9 * pow(clamp((-z - 68) / 73), 2) + 2 * pow(clamp((z - 98) / 43), 2);
  return { width, bias, base };
}

function shoe(side, mat) {
  const { patch, cord, stitch, finish, fabricType } = pattern(),
    rand = noiseSource(412 + side);
  const { width, bias, base } = outsole(side);
  const rim = (u, ext = 0) => {
    const a = tau * u,
      z = -141 * cos(a);
    const w = width(z),
      s = sin(a) < 0 ? -1 : 1;
    return V(bias(z) + s * w * (1 + ext / 51), base(z), z * (1 + ext / 141));
  };
  // The rubber picks up dark grip dust near the outside toe and the
  // heel. Bake it into the sidewall vertices, in the same space as the tread.
  function transfer(p, height) {
    const outer = p.x * side;
    const streak = sin(p.z * 1.77 + height * 0.43 + 4 * side) * 0.11 + sin(p.z * 0.48 + height * 0.32) * 0.12;
    const toe = gauss((outer - 39) / 16) * gauss((p.z + 94) / 33);
    const heel = gauss((outer - 19) / 26) * gauss((p.z - 127) / 21);
    const tip = gauss((p.z + 137) / 13);
    // Dirt collects along the joint above the tread, even on the inside
    // edge. Keep the deeper transfer from the grip on the flick side.
    const dust = gauss((height - 5.8) / 4.6) * (0.21 + 0.08 * sin(p.z * 0.16 + side));
    const pressure = 0.61 * toe + 0.43 * heel + 0.33 * tip + dust;
    return 1 - clamp(pressure * (0.69 + streak + 0.48 * gauss((height - 7) / 5)), 0, 0.78);
  }
  function band(rows, hex) {
    patch(
      120,
      rows.length - 1,
      (u, v, i, j) => {
        let [height, ext, shade = 1] = rows[j],
          p = rim(u, ext);
        p.y += height;
        const grime =
          (0.81 + 0.084 * sin(71 * u) + 0.035 * sin(94 * u) + 0.11 * rand()) *
          (1 - 0.32 * gauss((height - 5.2) / 2.7));
        return [p, shade * grime * transfer(p, height), u * 3.7, height / 93];
      },
      hex,
    );
  }
  band(
    [
      [0, -3, 0.65],
      [0.9, -1.4, 0.83],
      [3.1, -0.5],
      [4.5, -0.5],
    ],
    0x876049,
  );
  // Shade the recessed edges of the foxing tape at construction time.
  // Leave a narrow raised lip to catch the sun above the dark pinstripe.
  band(
    [
      [3, -1, 0.52],
      [3.7, -0.12, 0.83],
      [5, 0, 0.63],
      [7, 0, 0.75],
      [16, -0.6, 0.94],
      [17.5, -0.95, 0.54],
    ],
    0xfff6e5,
  );
  band(
    [
      [16.6, -0.6],
      [17, -0.44],
      [19.3, -0.55],
      [19.8, -0.8],
    ],
    0x26282a,
  );
  band(
    [
      [19.5, -0.64, 0.58],
      [20, -0.72, 0.86],
      [22, -1.1],
      [23, -2.8, 0.68],
      [22, -5, 0.32],
    ],
    0xfffaee,
  );
  // Waffle rubber tread on the bottom.
  patch(
    16,
    52,
    (u, v) => {
      let z = mix(138, -138, v);
      return [V(bias(z) + (u * 2 - 1) * width(z) * 0.945, base(z), z), 1, u * 0.7, v * 1.8];
    },
    0x9c664a,
  );
  for (let i = -4; i <= 4; i++)
    for (let j = -10; j <= 10; j++) {
      let z = j * 12 + (i % 2) * 6,
        x = i * 8.5;
      if (abs(x) > width(z) - 10) continue;
      patch(
        4,
        1,
        (u, v) => [V(x + 6 * cos(u * tau), base(z) - v, z + 6 * sin(u * tau)), 0.6 + 0.32 * v],
        0x7e4931,
      );
    }
  // Keep four samples per diamond across the bumper. Finer stamps
  // alias into wide stripes on this 60-column grid.
  patch(
    60,
    9,
    (u, v) => {
      let t = (u - 0.5) * 0.343,
        p = rim(t, 0.47);
      p.y += 4 + 12 * v;
      return [
        p,
        (0.68 + 0.26 * v - 0.16 * gauss((v - 0.22) / 0.1) - 0.1 * rand()) *
          (1 + 0.27 * cos(30 * PI * u) * cos(5 * PI * v)) *
          transfer(p, 4 + 12 * v),
        u,
        v * 0.16,
      ];
    },
    0xfff6e8,
  );
  // Fine skid marks caught by the sidewall and layers of foxing.
  for (let i = 0; i < 435; i++) {
    const start = rand(),
      y = 5 + rand() * 10,
      len = 0.001 + rand() ** 3 * 0.014;
    const h = 0.19 + rand() * 0.6,
      slope = rand() * 1.3 - 0.62;
    patch(
      1,
      1,
      (u, v) => {
        const t = start + len * u;
        const p = rim(t, min(t, 1 - t) < 0.17 ? 0.58 : 0.24 - (0.57 * (y - 5)) / 10);
        p.y += y + v * h + u * slope;
        return [p, 0.89, u * 0.017, v * 0.005];
      },
      rand() > 0.3 ? 0xbfad92 : 0x8b8073,
    );
  }
  // Toe cap, vamp, tongue and heel counter.
  const height = profile([
    [-138, 23],
    [-135, 32],
    [-129, 39],
    [-117, 45],
    [-96, 51],
    [-76, 54],
    [-57, 59],
    [-38, 68],
    [-11, 85],
    [9, 98],
    [20, 104],
    [43, 95],
    [71, 86],
    [94, 88],
    [115, 89],
    [128, 80],
    [135, 55],
    [138, 23],
  ]);
  const center = (z) => bias(z) + side * 1.7 * gauss(z / 66);
  // A compressed fan of ridges forms at the flex line across the toe box.
  function crease(f, z) {
    const q = z + 78 - 4.8 * cos(4 * f) - 4 * side * f - 0.8 * sin(13 * f);
    return (
      (-2.1 * gauss(q / 2.49) +
        1.1 * gauss((q + 4) / 3.4) -
        0.87 * gauss((q + 9 - 3 * f) / 2.4) -
        0.68 * gauss((q + 14 - 4 * f) / 1.95) +
        0.37 * gauss((q - 5) / 2.5)) *
      (0.42 + 0.75 * abs(f))
    );
  }
  const pos = (f, z, d = 0) => {
    const a = clamp(f, -1, 1) * PI * 0.5,
      ca = max(0, cos(a)),
      w = width(z) - 3.25;
    const flex = crease(f, z);
    const x = center(z) + (w + d + flex * 0.62) * sin(a);
    const y = base(z) + 20 + (height(z) - 20) * pow(ca, z < 0 ? 0.725 : 0.85) + (d + flex) * ca;
    return V(x, y, z);
  };
  const gather = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  function shading(f, z) {
    const hole = clamp((z - 18) / 14) * clamp((121 - z) / 12) * clamp((0.8 - abs(f)) / 0.53);
    const worn = 2.26 * gauss((f * side - 0.5) / 0.199) * gauss((z + 94 + 5 * sin(f * 17)) / 23);
    const fray = 1.21 * gauss((f * side - 0.321) / 0.12) * gauss((z + 116 - 3 * cos(35 * f)) / 5);
    const rubbed = 0.43 * gauss((z + 125) / 14) * (0.7 + 0.27 * sin(11 * f));
    return (
      (1 - 0.92 * hole + worn + fray + rubbed + 0.17 * crease(f, z)) *
      (0.84 + 0.28 * rand()) *
      (1 - 0.66 * gauss((abs(f) - 1) / 0.105))
    );
  }
  const seam = (f) => -113 + 24 * pow(min(1, abs(f) / 0.55), 2) + 47 * ease((abs(f) - 0.24) / 0.25);
  const piping = gather(42, (t) => {
    const f = 1.38 * t - 0.69;
    return pos(f, seam(f), 1.64);
  });
  fabricType(LEATHER);
  patch(
    48,
    98,
    (u, v) => {
      const f = u * 2 - 1,
        z = -138 * cos(v * PI);
      const tongueShadow = 0.56 * ease((z + 69) / 14) * ease((120 - z) / 10);
      // Bake the shadow of the raised piping onto the recessed leather.
      // The centre of the padded vamp picks up a softer, polished highlight.
      const p = pos(f, z);
      let shade = shading(f, z) * (1 - tongueShadow);
      if (z > -33) return [p, shade, f * 0.47, z / 126];
      let dist2 = Infinity;
      for (const edge of piping) dist2 = min(dist2, p.distanceToSquared(edge));
      const polish = gauss((z + 94) / 17) * gauss(f / 0.28);
      shade *= (1 - 0.85 * exp(-dist2 / 32)) * (1 + 0.35 * polish);
      return [p, shade, f * 0.47, z / 126, 0, LEATHER[0] - 0.17 * polish];
    },
    0x626263,
  );
  for (const sign of [-1, 1])
    patch(
      22,
      1,
      (u, v) => {
        const p = pos(2 * u - 1, 138 * sign, 1.15);
        if (v) p.y = base(p.z) + 21;
        return [p, 0.6 + rand() * 0.3, u * 0.17, v * 0.045];
      },
      0x393939,
    );

  // The suede toe guard wraps around the perforated, padded vamp.
  fabricType(NUBUCK);
  patch(
    68,
    36,
    (u, v) => {
      const f = 2 * u - 1,
        z = mix(-138, seam(f), v);
      // Abrasion flattens and lightens the nap around the leading curve.
      // Vary its roughness in shoe space so the light moves over the wear.
      const wear = gauss((z + 124 - 19 * f * f + 2 * sin(16 * f + side)) / 10) * gauss(f / 0.62);
      const edge = 1 - 0.53 * gauss((v - 1) * 29) + 0.32 * gauss((v - 0.95) * 27);
      const rimShade = (1 - 0.45 * gauss((abs(f) - 0.89) / 0.15)) * (1 - 0.53 * gauss((z + 137) / 4));
      return [
        pos(f, z, 1.65),
        shading(f, z) * edge * rimShade * (1 + 0.87 * wear),
        f * 0.53,
        z / 98,
        0,
        NUBUCK[0] - 0.31 * wear,
      ];
    },
    0x423f3c,
  );
  cord(piping, 1.62, 1.34, 0x201e20, 7, 64);
  // The cut leather edge beside the dark piping has lost its surface dye.
  cord(
    piping.map((p) => p.clone().add(V(0, 1.18, 0))),
    0.49,
    0.47,
    0x917e6e,
    5,
    64,
  );
  for (let k = 0; k < 2; k++) {
    const line = gather(64, (t) => {
      const f = 1.12 * t - 0.56,
        z = seam(f);
      const step = max(36, (width(z) - 2) * PI * 0.5 * cos(PI * 0.5 * f));
      const angle = Math.atan((seam(f + 0.008) - seam(f - 0.008)) / (0.016 * step));
      const inset = k * 3.3 + 3;
      return pos(f + (inset * sin(angle)) / step, z - inset * cos(angle), 2.39);
    });
    stitch(line, k === 0 ? 0xd5cbb7 : 0xbcb5a9, V(0, 1, 0), 3.7, 0.54);
  }
  // Debossed air holes with a pale rim on the compressed leather.
  for (let i = -4; i <= 4; i++)
    for (let j = 0; j < 4; j++) {
      const f = i * 0.083 + (j % 2) * 0.041,
        z = -103 + j * 9.7 + 1.16 * abs(i);
      if (z < seam(f) + 4 || z > -67) continue;
      patch(
        9,
        2,
        (u, v) => {
          const r = v === 0.5 ? 1.04 : v * 1.85;
          const p = pos(f + r * 0.014 * cos(u * tau), z + r * sin(u * tau), v * 0.66 + 0.23);
          const rim = 1.06 + 0.58 * sin(u * tau);
          return [p, v < 1 ? 0.037 : rim, u * 0.02, v * 0.012, 0, v < 1 ? 0.95 : 0.47];
        },
        0x9c9487,
      );
    }
  // Directional scuffing from the abrasive grip, concentrated on the flick side.
  for (let i = 0; i < 574; i++) {
    const f = side * (0.39 + 0.28 * (rand() + rand() + rand() - 1.5)),
      z = -105 + (rand() + rand() - 1) * 35;
    const l = 0.006 + 0.076 * rand(),
      h = 0.21 + 0.74 * rand(),
      r = 0.49 + rand() * 0.72;
    if (z > seam(f) - 3 || z < -134) continue;
    patch(
      1,
      1,
      (u, v) => [pos(f + u * l * side, z - u * 1.4 + v * h, 2.12), r, u * 0.016, v * 0.01],
      rand() > 0.32 ? 0xb4a28e : 0x352f2b,
    );
  }
  const eye = (s, i) => {
    const z = -58.5 + i * 13.5;
    return pos(s * (0.432 - (0.085 * i) / 5), z, 4.8);
  };
  for (const s of [-1, 1]) {
    const n = V(s, 0.82, 0);
    const edge = (z) =>
      0.304 - 0.062 * gauss((z - 8) / 43) + 0.041 * gauss((z + 58) / 34) + 0.26 * ease((z - 15) / 27);
    const lip = (z) => edge(z) + 0.251 + 0.022 * cos((z + 56) * 0.26);
    // Woven quarter, underneath a separate scalloped eye stay.
    fabricType(WOVEN);
    patch(
      18,
      41,
      (u, v) => {
        const z = mix(-66 + u * 28, 135, v),
          f = s * mix(edge(z), 0.992, u);
        const ao =
          1 - 0.43 * gauss((f * s - lip(z)) / 0.064) - 0.49 * gauss((z - 73) / 34) * gauss((u - 0.09) / 0.25);
        return [pos(f, z, 1.23), (0.87 + 0.23 * rand()) * (0.75 + 0.33 * sin(u * PI)) * ao, u * 0.55, z / 97];
      },
      0x565860,
    );
    fabricType(NUBUCK);
    patch(
      11,
      29,
      (u, v) => {
        const z = mix(-69 + u * 8, 39 - u * 12, v),
          f = s * mix(edge(z), lip(z), u);
        const ao = 1 - 0.51 * gauss(u / 0.22) - 0.29 * gauss((u - 1) / 0.16);
        return [pos(f, z, 3.6), (0.84 + 0.21 * rand()) * ao, u * 0.12, z / 117];
      },
      0x373639,
    );
    const eyeSeam = gather(30, (t) => {
      const z = mix(-61, 26, t);
      return pos(s * lip(z), z, 3.5);
    });
    cord(eyeSeam, 1.04, 1.02, 0x1a1717, 5, 32, n);
    for (const d of [0.038, 0.086]) {
      stitch(
        gather(28, (t) => {
          const z = mix(-60, 26, t);
          return pos(s * (lip(z) - d), z, 4.21);
        }),
        d < 0.06 ? 0xe2d4bc : 0x999489,
        n,
        3.55,
        0.53,
      );
    }
    // Reinforced heel with a shaped panel and twin lines of embroidery.
    const quarter = (u) => 86 - 36 * u + 11 * sin(4 * u);
    patch(
      14,
      20,
      (u, v) => {
        const z = mix(quarter(u), 136, v),
          f = s * mix(0.38, 0.995, u);
        return [pos(f, z, 2.57), (0.84 + 0.18 * rand()) * (1 - 0.54 * gauss(v / 0.069)), u * 0.56, v * 0.59];
      },
      0x353335,
    );
    for (const inset of [3.5, 7]) {
      stitch(
        gather(18, (t) => pos(s * mix(0.395, 0.965, t), quarter(t) + inset, 3.3)),
        0xb3aca0,
        n,
        3.7,
        0.57,
      );
    }
    // Original cut-leather tabs repeat the slant of the SOLE lettering.
    fabricType(LEATHER);
    const applique = (u, v) => {
      const f = s * mix(0.537, 0.943, u);
      const z = 36 - 61 * u + 17 * v + 4 * sin(4.2 * u);
      return pos(f, z, 3.27);
    };
    patch(19, 7, (u, v) => [applique(u, v), 0.81 + 0.2 * sin(v * PI), u * 0.32, v * 0.11], 0xf2e8d5);
    for (const v of [0.08, 0.91]) {
      const seam = gather(22, (t) => applique(t, v).addScaledVector(n, 0.5));
      stitch(seam, 0x8e8474, n, 3.4, 0.52);
    }
    patch(
      9,
      2,
      (u, v) => [pos(s * mix(0.59, 0.92, u), 22 - 50 * u + 5 * v, 3.3), 1, u * 0.16, v * 0.1],
      0xd74929,
    );
    // A small folded vermilion tab at the throat.
    fabricType(WOVEN);
    patch(
      5,
      4,
      (u, v) => [
        pos(s * (0.511 + 0.191 * u), -51 + 7.7 * v + u * 4, 4.8),
        0.73 + 0.27 * sin(u * PI),
        u * 0.12,
        v * 0.063,
      ],
      0xff5a27,
    );
    for (let j = 0; j < 3; j++)
      patch(
        2,
        2,
        (u, v) => [pos(s * (0.544 + j * 0.042 + 0.021 * u - 0.017 * v), -48.7 + v * 4.4, 5.29)],
        0xfff1d8,
      );
  }

  // Rolled and padded fabric collar, with a subtle line of binding on its edge.
  const collar = (u, v) => {
    const a = tau * u,
      b = tau * v,
      front = max(0, cos(a)),
      back = max(0, -cos(a));
    return V(
      (33.8 + 7.8 * cos(b)) * sin(a),
      80 + 19 * pow(front, 3) + 11 * back + 11 * sin(b),
      72 - (47 + 8 * cos(b)) * cos(a),
    );
  };
  patch(
    64,
    13,
    (u, v) => [collar(u, v), 0.7 + 0.22 * cos(v * tau) + 0.07 * sin(39 * u * tau), u * 1.7, v * 0.27],
    0x464348,
  );
  cord(
    gather(64, (t) => collar(t, 0.134)),
    0.96,
    0.93,
    0x938c7e,
    5,
    68,
  );
  stitch(
    gather(64, (t) => collar(t, 0.2).add(V(0, 0.54, 0))),
    0xa1968a,
  );
  // A foam roll fills the space behind the Achilles tendon. Its peak
  // follows the top binding, curving down and in under the sock.
  patch(
    80,
    13,
    (u, v) => {
      const a = tau * u;
      const rear = max(0, -cos(a));
      const lip = collar(u, 0.29);
      const roll = sin(v * PI * 0.93);
      const tuck = ease(v / 0.62);
      const dart = gauss((abs(sin(a)) - 0.62) / 0.061) * rear;
      const inset = 1.7 * roll + (11.3 + 7.1 * rear) * tuck - 1.4 * dart;
      lip.x -= sin(a) * inset;
      lip.z += cos(a) * inset;
      lip.y += 2.75 * roll - 18 * v * v + 1.12 * rear - 1.54 * dart;
      return [lip, (0.61 + 0.35 * roll) * (1 - 0.9 * tuck) * (1 - 0.38 * dart), u * 2.86, v * 0.32];
    },
    0x817974,
  );
  // The fixed lacing follows the padded tongue. Keep each centreline for
  // the contact shading pass when constructing the shoe, in millimetres.
  function crossing(i, j, s, lift) {
    const a = eye(s, i),
      b = eye(-s, j);
    const points = gather(11, (t) => {
      const p = a.clone().lerp(b, t);
      const f = clamp((p.x - center(p.z)) / (width(p.z) - 3), -0.9, 0.9);
      const arc = pow(max(0, sin(PI * t)), 0.46);
      p.z += arc * (0.72 * sin(i * 2.19 + s) - 1.32 + 0.42 * sin(i + 6 * t));
      p.y =
        pos((Math.asin(f) * 2) / PI, p.z, 4.85).y +
        arc * (3.95 + lift * pow(arc, 3) + 0.6 * sin(3.3 * t + i * 1.3));
      return p;
    });
    const spans = points.slice(1).map((b, i) => new T.Line3(points[i], b));
    return { points, spans, twist: 0.32 * s + 0.13 * sin(i * 1.7) };
  }
  const toeRun = crossing(0, 0, 1, 0);
  const rows = [toeRun];
  for (let i = 0; i < 5; i++) {
    const under = crossing(i, i + 1, -1, 0);
    const over = crossing(i, i + 1, 1, 3.64);
    if (i === 0) toeRun.cover = [...under.spans, ...over.spans];
    under.cover = over.spans;
    rows.push(under, over);
  }
  const bed = rows.flatMap((row) => row.spans);
  const closest = V();
  function distanceSq(p, segments) {
    let d2 = Infinity;
    for (const segment of segments)
      d2 = min(d2, segment.closestPointToPoint(p, true, closest).distanceToSquared(p));
    return d2;
  }

  // A quilted tongue with soft ribs at the edges and an embroidered label.
  const tongue = (u, z) => {
    const p = pos(u * 0.347, z, 3.5);
    p.y += max(0, z - 13) * 0.54 + 1.21 * gauss((abs(u) - 0.84) / 0.22);
    return p;
  };
  // Distance inside the bound edge of the tongue label, in millimetres.
  const labelInset = (f, z) => min((0.71 - abs(f)) * 24, z - 9, 28 - z);
  patch(
    21,
    34,
    (u, v) => {
      const z = mix(-66, 34 - 5 * pow(abs(2 * u - 1), 3), v),
        f = u * 2 - 1;
      const p = tongue(f, z);
      const shade = (1 - 0.82 * exp(-distanceSq(p, bed) / 51)) * (1 - 0.72 * gauss(labelInset(f, z) / 2.6));
      return [p, shade * (0.77 - 0.28 * f * f) * (1 + 0.16 * cos(z * 0.84)), u * 0.48, v * 0.83];
    },
    0x424145,
  );
  for (const s of [-1, 1]) {
    cord(
      gather(17, (t) => tongue(s, -63 + t * 93)),
      2.21,
      2.55,
      0x27292b,
      6,
      19,
    );
  }
  // The uppermost laces cast a soft shadow across both layers of embroidery.
  const topRow = rows.slice(-2).flatMap((row) => row.spans);
  const labelShade = (p) => 1 - 0.84 * exp(-distanceSq(p, topRow) / 115);
  patch(
    13,
    9,
    (u, v) => {
      const f = (u - 0.5) * 1.42,
        z = 9 + 19 * v;
      const p = tongue(f, z).add(V(0, 1.4, 0));
      const d = labelInset(f, z);
      const binding = 1 - 0.81 * gauss(d / 1.3) + 0.43 * gauss((d - 2.4) / 0.95);
      return [p, labelShade(p) * binding, u * 0.32, v * 0.18];
    },
    0xe54526,
  );
  for (let i = -1; i <= 1; i++)
    patch(
      4,
      5,
      (u, v) => {
        const p = tongue(0.22 * i + 0.131 * (u - 0.5) + 0.149 * v - 0.06, 12 + v * 12).add(V(0, 2, 0));
        return [p, labelShade(p) * (0.47 + 0.95 * sin(PI * u)), u * 0.07, v * 0.11];
      },
      0xfff3dc,
    );
  // Rolled metal eyelets with a dark socket visible beneath each lace.
  fabricType(EYELET);
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const p = eye(s, i),
        a = V(1, -s * 0.53, 0).normalize(),
        b = V(0, 0.47, 1).normalize();
      const n = V().crossVectors(b, a).normalize();
      const radial = (u, r) =>
        p
          .clone()
          .addScaledVector(a, r * cos(tau * u))
          .addScaledVector(b, r * sin(tau * u));
      // Leave the exposed rim bright while the cotton shades the inner lip.
      const roots = bed.filter((line) => line.start.distanceToSquared(p) < 14 * 14);
      patch(
        15,
        6,
        (u, v) => {
          const ring = 3.46 + 1.09 * cos(tau * v);
          const point = radial(u, ring).addScaledVector(n, 1.14 * sin(tau * v));
          const exposed = ease(distanceSq(point, roots) / 18);
          return [
            point,
            (0.18 + 1.14 * exposed) * (0.77 + 0.34 * sin(v * tau)),
            u * 0.06,
            v * 0.029,
          ];
        },
        0xdbd1be,
      );
      patch(13, 1, (u, v) => [radial(u, v * 3.58), 0.1, u * 0.07, v * 0.06], 0x171719);
    }
  fabricType(LACE);
  const lace = 0xfff5e5;
  // Only the fixed knot shades the crossed rows. The free tails move in flight.
  const knot = V(side * 1.4, 111.2, -9.4 + 2 * rand());
  const cinch = (p) => 0.18 + 0.82 * ease((p.distanceToSquared(knot) - 36) / 364);
  // Shade each edge independently where one diagonal crosses the other.
  // The lower strand sits in shade until it clears the width of both tapes.
  for (const { points, twist, cover } of rows) {
    cord(points, 3.24, 2.13, lace, 10, 20, V(0, 1, -0.45), twist, (v, u, p) => {
      const shade = cover ? 0.13 + 0.87 * ease((distanceSq(p, cover) - 16) / 145) : 1;
      // Grip dust settles in the folded cotton where it enters the metal ring.
      const eyelet = v < 0.5 ? points[0] : points[points.length - 1];
      const dust = (0.48 + 0.16 * side * Math.sign(eyelet.x)) * exp(-p.distanceToSquared(eyelet) / 136);
      return shade * (1 - dust) * cinch(p) * (1 + 0.14 * sin(6 * PI * v + cos(tau * u)));
    });
  }

  for (const s of [-1, 1]) {
    const root = eye(s, 5);
    const rel = (x, y, z) => knot.clone().add(V(s * x, y, z));
    cord(
      [root, root.clone().add(V(-s * 6, 8, 1)), rel(10, 1, 9), knot],
      3.33,
      1.91,
      lace,
      9,
      19,
      V(0, 1, -0.4),
      s * 0.58,
      (v, u, p) => cinch(p),
    );
    const w = 34 + rand() * 9.8,
      a = s * side;
    const bow = [
      rel(0, 1, -2),
      rel(14, 7 + 2 * a, -8),
      rel(w - 4, 1 + 3 * a, -13 + a * 6),
      rel(w + 5.5, -6, -9 + a * 6),
      rel(w + 6, -12, 2 + a * 5),
      rel(w - 4, -6, 8 + a * 5),
      rel(13, 3, 7),
      rel(0, 0, 2),
    ];
    cord(
      bow,
      3.64,
      1.79,
      lace,
      9,
      37,
      V(0, 1, 0),
      s * 1.34,
      (v, u, p) => cinch(p) * (0.91 + 0.18 * sin(5 * v)),
      (v) => 0.68 * sin(v * PI),
    );
    const z = -25 - 14 * rand() + 6 * a,
      x = 40 + 7 * rand() + 2 * a,
      end = rel(x, -39.7 - 6 * a, z);
    const tail = [rel(0, 2, -1), rel(12, 5, -10), rel(25, -4, -17), rel(x - 6, -21, z * 0.69), end];
    cord(
      tail,
      3.31,
      1.7,
      lace,
      9,
      23,
      V(0, 1, -0.46),
      s * 0.88,
      (v, u, p) => cinch(p) * (0.94 - 0.17 * cos(v * 5)),
      (v) => v * v,
    );
    fabricType(PLASTIC);
    const tip = end.clone().add(V(3.68 * s, -13.3, -8.13));
    cord([end, tip], 1.88, 1.83, 0xeed0ad, 8, 4, V(0, 1, -0.3), 0, null, () => 1);
    cord([tip.clone().lerp(end, 0.3), tip], 1.94, 1.9, 0xa85636, 8, 2, V(0, 1, -0.3), 0, null, () => 1);
    fabricType(LACE);
  }
  for (const s of [-1, 1]) {
    const offset = (x, y, z) => knot.clone().add(V(s * x, y, s * z));
    cord(
      [offset(-8, 0, -1), offset(-4, 6, 0), offset(2, 7, 4), offset(7, 4, 5), offset(6, -3, 1)],
      3.98,
      2.56,
      lace,
      10,
      18,
      V(0, 0, 1),
      0.6 * s,
      (v, u, p) => (0.92 + 0.18 * sin(5 * v)) * (1 - 0.78 * gauss((p.x - knot.x) / 5.6)),
    );
  }
  cord(
    [
      knot.clone().add(V(-4, -3, -5)),
      knot.clone().add(V(-1, 5, -6)),
      knot.clone().add(V(1, 10, 1)),
      knot.clone().add(V(-1, 3, 7)),
      knot.clone().add(V(-2, -3, 5)),
    ],
    4.12,
    2.88,
    0xfff8ea,
    10,
    20,
    V(1, 0, 0),
    0.36,
    (v) => 0.31 + 0.92 * sin(v * PI),
  );
  return finish(mat);
}

// Height of the wavy denim edge along the shin, in millimetres.
// Both the hem and its shadow on the sock use this profile.
function hemDrift(f) {
  return (sin(2 * f) + 0.38 * cos(5 * f) - 0.7 * cos(f)) * 7.1;
}

// The lower leg and the sock share a live centre line; the cuff sits over the sock.
// Pose changes reshape the fabric and shade the sock inside the collar.
function legMesh(side, mat, sock) {
  const nx = sock ? 96 : 60,
    ny = sock ? 38 : 134;
  const geo = new T.BufferGeometry();
  const count = (nx + 1) * (ny + 1);
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const uv = [],
    rgb = [],
    indices = [],
    local = [],
    rows = [];
  const R = profile([
    [0, 54],
    [0.018, 55],
    [0.048, 63],
    [0.078, 62],
    [0.129, 66],
    [0.21, 65],
    [0.29, 63],
    [0.365, 72],
    [0.428, 73],
    [0.543, 78],
    [0.637, 92],
    [0.75, 101],
    [1, 92],
  ]);
  // Each dart tapers around one side rather than crossing the entire leg.
  // Vertical placement, depth, slope, width, centre azimuth and angular taper.
  const ridges = [
    [0.034, 8, -0.018, 0.012, 1.95, 1.4],
    [0.06, 10, 0.042, 0.014, 3.8, 1.1],
    [0.081, 13, -0.021, 0.015, 2.66, 1.64],
    [0.115, 8, 0.061, 0.018, 1, 1.3],
    [0.139, 9, 0.048, 0.013, 3.95, 1.1],
    [0.159, 10, -0.062, 0.019, 2.05, 0.9],
    [0.203, 6, 0.092, 0.021, 5.2, 0.84],
    [0.222, 4, -0.07, 0.012, 3.66, 0.72],
    [0.292, 7, 0.078, 0.015, 1.74, 0.87],
    [0.304, 8, -0.1, 0.014, 4.45, 0.96],
    [0.327, 6, -0.029, 0.016, 2.81, 0.66],
    [0.349, 5, 0.041, 0.011, 1.08, 0.8],
    [0.374, 6, -0.092, 0.016, 5.21, 0.71],
    [0.4, 10, -0.101, 0.016, 1.13, 0.87],
    [0.437, 7, 0.12, 0.013, 4.61, 0.95],
    [0.479, 7, -0.1, 0.017, 1.94, 0.81],
    [0.516, 4, -0.09, 0.013, 1.91, 0.86],
    [0.596, 8, 0.117, 0.017, 3.86, 1.1],
    [0.655, 5, -0.068, 0.017, 3.15, 0.75],
    [0.696, 8, 0.097, 0.016, 4.2, 1.7],
    [0.728, 6, 0.085, 0.019, 4.11, 1.2],
    [0.755, 5, -0.038, 0.012, 2.55, 0.95],
    [0.777, 4, 0.069, 0.012, 3.75, 0.92],
    [0.801, 4, -0.082, 0.013, 3.01, 0.83],
  ];
  for (let j = 0; j <= ny; j++) {
    let t = j / ny;
    const d = sock ? (j < 5 ? j * 0.1 : 0.5 + (0.5 * (j - 5)) / (ny - 5)) : clamp((j - 3) / (ny - 3));
    rows.push(d);
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        a = tau * u;
      let r,
        shade = 1,
        drift = 0;
      if (sock) {
        // Malleoli are offset vertically. Bunch the knit just above them
        // in short diagonal folds that peter out around the circumference.
        const f = a * side;
        const rib = cos(32 * a);
        const bone = gauss((d - 0.621 - 0.021 * sin(f)) / 0.062) * pow(abs(sin(a)), 4);
        const high = ease((d - 0.56) / 0.16);
        r = 23 + 8.6 * ease((d - 0.255) * 2.46) + 0.47 * rib + 2.3 * bone;
        for (const [height, angle, slope, span, depth] of [
          [0.687, 0.53, 0.034, 1.4, 3.6],
          [0.724, 3.64, -0.038, 1.24, 3.25],
          [0.762, 1.6, 0.03, 1.68, 3.77],
          [0.8, 5.26, -0.043, 1.27, 3.06],
        ]) {
          const q = f - angle + 0.16 * side;
          const range = exp((2 * cos(q) - 2) / (span * span));
          const h = (d - height - slope * sin(q) - 0.005 * cos(3 * f + height * 45) - 0.008 * side) / 0.018;
          const fold = gauss(h) * range;
          const valley = gauss(1.26 * (h - 0.98)) * range;
          r += depth * (fold - 0.56 * valley);
          shade *= 1 + 0.19 * fold - 0.73 * valley;
          drift -= 1.8 * fold;
        }
        shade *= (0.72 + 0.26 * high) * (1 + 0.046 * rib);
        rgb.push(shade, shade * 0.96, shade * 0.87);
      } else {
        const f = side * a + 0.14 * side;
        const grain = sin(3 * f + 7 * d) + 0.62 * cos(5 * f - 16 * d) + 0.28 * sin(8 * f + 23 * d);
        const seam = gauss(cos(a) * 13);
        const channel = gauss((abs(cos(a)) - 0.149) * 11);
        const crease = sin(29 * d + 2 * a + side * 0.4);
        const stress = gauss((d - 0.387) / 0.092);
        const knee = gauss((d - 0.372) / 0.071) * gauss((u - 0.5) / 0.182);
        const gather = gauss((d - 0.077) / 0.109);
        r =
          R(d) -
          6.8 * gather * gauss((u - 0.5) / 0.21) +
          grain * (2.36 + 1.65 * gather) +
          0.53 * cos(13 * f + 24 * d + crease) +
          2.91 * seam -
          1.2 * channel +
          2.2 * knee +
          1.88 * sin(4 * f + 6 * d) * (1 - stress);
        let pale = 0;
        for (const [center, depth, m, w, azimuth, range] of ridges) {
          const delta = f - azimuth - 0.22 * side;
          const taper = exp((-2 * (1 - cos(delta))) / (range * range)) * (1 - 0.28 * seam);
          const dist =
            (d -
              center -
              m * sin(delta) -
              0.01 * cos(2 * delta + center * 5) -
              0.003 * sin(f * 5 + 21 * center) -
              0.011 * side * sin(31 * center)) /
            w;
          const q = depth * taper * (0.82 + 0.13 * cos(5 * f + center * 51)) * (1 - 0.61 * knee);
          const ridge = gauss(dist + 0.22),
            valley = gauss(1.62 * (dist - 0.62));
          r += q * (0.71 * ridge - 1.25 * valley + 0.21 * gauss(dist - 1.6));
          drift -= q * 0.52 * ridge;
          shade *= 1 - 0.72 * valley * taper * (1 - 0.7 * knee);
          pale += q * (0.038 * ridge + 0.019 * gauss(dist - 1.3));
        }
        // Turned, double-stitched hem and gathered folds just above it.
        if (j < 5) {
          r += [-17, -9, -3, 1, 1.6][j];
          shade *= [0.12, 0.28, 0.54, 0.87, 1.04][j];
          drift += [10, 3, 0, 1, 0][j];
        }
        drift += hemDrift(f) * exp(-9 * d);
        shade *= 1 + 0.08 * grain + 0.08 * sin(4 * f + 18 * d) + 0.06 * sin(9 * f + 60 * d);
        shade *= 1 - 0.32 * gauss((d - 0.018) / 0.007) + 0.19 * gauss((d - 0.011) / 0.007);
        shade *= 1 - 0.29 * channel + 0.055 * crease;
        // The inseam turns into the fly as the legs meet.
        const center = (side * u + 1.1) % 1;
        const line = center - 0.7;
        if (center > 0.57 && d > 0.61) {
          const rise = ease((d - 0.61) / 0.148);
          const hook = line + 0.037 * ease((d - 0.748) / 0.062);
          const flyEdge = gauss(line / 0.012);
          shade *= 1 - rise * (0.6 * flyEdge + 0.32 * gauss(hook / 0.009));
          pale += rise * (0.15 * gauss((line + 0.017) / 0.012) + 0.08 * gauss((hook + 0.012) / 0.008));
        }
        // Softer light on the inside of the thighs, under the waist.
        shade *= 1 - ease((d - 0.52) / 0.285) * (0.34 - 0.16 * sin(f));
        shade *= 1 - 0.46 * ease((d - 0.8) / 0.102);
        pale += 0.22 * knee + 0.16 * seam + 0.13 * gather;
        rgb.push(shade * (1.04 + 1.38 * pale), shade * (1.04 + 0.89 * pale), shade * (0.98 + 0.63 * pale));
      }
      // Tailor the silhouette and vary the wash slightly across the knees.
      const turn = sock ? a : a + side * (0.13 * sin(d * 6.9) - 0.08 * cos(17 * d));
      local.push(r * sin(turn) * 0.001, r * cos(turn) * 0.001, drift * 0.001);
      // A second repeat distinguishes the overlapping front panel in
      // the shared denim material while preserving the wrap of the twill.
      uv.push(
        !sock && side < 0 ? u + 1 : u,
        sock
          ? 2.74 * (d - 0.57)
          : clamp(d + 0.003 + side * 0.017 * gauss((d - 0.38) / 0.19) * sin(4 * a + 11 * d)),
      );
      let k = j * (nx + 1) + i;
      if (i < nx && j < ny) indices.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  geo.setAttribute('position', pos);
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.userData.castIndex = [];
  castGrid(geo.userData.castIndex, 0, nx, ny, sock ? 8 : 5, 5);
  const normals = new T.BufferAttribute(new Float32Array(count * 3), 3);
  geo.setAttribute('normal', normals);
  pos.setUsage(T.DynamicDrawUsage);
  normals.setUsage(T.DynamicDrawUsage);
  const mesh = meshOf(geo, mat);
  mesh.frustumCulled = false;
  const p = V(),
    before = V(),
    ax = V(),
    ay = V(),
    az = V();
  const invBoot = new T.Quaternion(),
    inBoot = V();
  const hemY = sock ? V() : null, hemHeight = sock ? new Float32Array(nx + 1) : null;
  const tint = geo.attributes.color;
  if (sock) tint.setUsage(T.DynamicDrawUsage);
  // Each half of the jeans flattens on its inner face at the rise.
  // A common cross-section joins both panels down the centre seam.
  const waist = [];
  if (!sock) {
    for (let i = 0; i <= nx; i++) {
      // The outer 70% turns into half an ellipse. Its two endpoints
      // meet the opposite leg. The inseam closes the remaining arc.
      const a = ((side * i + nx + nx * 0.1) % nx) / (nx * 0.7);
      const b = PI * min(1, a);
      const w = side * 0.188 * sin(b);
      const depth = a > 1 ? (a - 1) * (1.4 / 0.3) - 1 : cos(b);
      const fly = depth < -0.8 && a <= 1 ? gauss(w / 0.023) : 0;
      waist.push([w, depth, fly]);
    }
  }
  function update(curve, tCuff, foot, pelvis) {
    if (sock) {
      invBoot.copy(foot.quaternion).invert();
      mesh.position.copy(foot.position);
      mesh.quaternion.copy(foot.quaternion);
      // The jeans hang from the hip, while the ribbing turns with the foot.
      // Match their frames at the lip once per pose, then reuse one height
      // per column instead of finding the nearest seam at every vertex.
      curve.getPoint(tCuff - 0.0001, before);
      curve.getPoint(tCuff + 0.0001, hemY).sub(before).normalize();
      hemY.y = max(0.32, hemY.y);
      hemY.normalize();
      before.set(hemY.y, -hemY.x, 0).normalize().applyQuaternion(invBoot);
      hemY.applyQuaternion(invBoot);
      ax.set(1, 0, 0).addScaledVector(hemY, -hemY.x).normalize();
      az.crossVectors(ax, hemY);
      const offset = Math.atan2(before.dot(az), before.dot(ax)) + 0.14;
      curve.getPoint(tCuff, p).sub(foot.position).applyQuaternion(invBoot);
      const height = hemY.dot(p);
      for (let i = 0; i <= nx; i++)
        hemHeight[i] = height + 0.001 * hemDrift(side * (tau * i / nx + offset));
    }
    let k = 0,
      idx = 0;
    for (let j = 0; j <= ny; j++) {
      const t = sock ? mix(0, tCuff + 0.043, rows[j]) : mix(tCuff, 1, rows[j]);
      const join = sock ? 0 : ease((t - 0.65) / 0.177);
      const taper = 1 - 0.16 * ease((t - 0.828) / 0.15);
      const zRadius = 0.121 - 0.037 * ease((t - 0.817) / 0.148);
      curve.getPoint(t, p);
      // Match Curve.getTangent's centered difference without allocating
      // two temporary vectors per ring (696 across both legs each frame).
      curve.getPoint(max(0, t - 0.0001), before);
      curve.getPoint(min(1, t + 0.0001), ay).sub(before).normalize();
      if (!sock) {
        // Ease the last rings from the thigh axis into the vertical rise.
        const lift = ease((t - 0.605) / 0.204);
        ay.x *= 1 - lift;
        ay.z *= 1 - lift;
        ay.y = mix(max(0.32, ay.y), 1, lift);
      }
      ay.normalize();
      if (sock) {
        // Express each ring in boot coordinates once so the ribbing follows
        // ankle roll. The shoe and knit then share the same rigid transform.
        p.sub(foot.position).applyQuaternion(invBoot);
        ay.applyQuaternion(invBoot);
        ax.set(1, 0, 0).addScaledVector(ay, -ay.x).normalize();
      } else ax.set(ay.y, -ay.x, 0).normalize();
      az.crossVectors(ax, ay);
      for (let i = 0; i <= nx; i++) {
        const x = local[idx++],
          z = local[idx++],
          y = local[idx++];
        if (sock) {
          // Keep the lower knit seated in the opening when the shin tilts.
          // The shape constraint fades before reaching the denim cuff.
          inBoot.copy(p).addScaledVector(ax, x).addScaledVector(ay, y).addScaledVector(az, z);
          const cover = 1 - ease((inBoot.y - 0.088) / 0.048);
          if (cover > 0) {
            const dZ = inBoot.z - 0.071;
            const q = 1 / sqrt((inBoot.x / 0.029) ** 2 + (dZ / 0.036) ** 2 + 0.0001);
            const squeeze = 1 + cover * clamp(q - 1, -0.53, 0.64);
            inBoot.x *= squeeze;
            inBoot.z = 0.071 + dZ * squeeze;
          }
          const rise = (inBoot.z - 0.071) / 0.036;
          // Above the rolled binding the tongue still shelters the instep.
          const toe = clamp(-rise);
          const rim = 0.091 + 0.011 * clamp(abs(rise)) + 0.018 * toe * toe;
          // A tight contact shadow inside the turned edge and a wider
          // penumbra where the denim hides part of the sky.
          const gap = hemHeight[i] - inBoot.dot(hemY);
          const cuffLight = 0.06 + 0.53 * ease((gap - 0.008) / 0.035) + 0.41 * ease((gap - 0.019) / 0.046);
          const ao = cuffLight * (0.07 + 0.93 * ease((inBoot.y - rim + 0.002) / 0.04));
          tint.setXYZ(k, rgb[3 * k] * ao, rgb[3 * k + 1] * ao, rgb[3 * k + 2] * ao);
          pos.setXYZ(k++, inBoot.x, inBoot.y, inBoot.z);
          continue;
        }
        let X = p.x + ax.x * x + ay.x * y + az.x * z;
        let Y = p.y + ax.y * x + ay.y * y + az.y * z;
        let Z = p.z + ax.z * x + ay.z * y + az.z * z;
        if (join) {
          const [w, depth, fly] = waist[i];
          const h = (t - 5 / 6) * 0.97 + y;
          // Keep the diagonal creases running up the thigh to the waist.
          const ridge = (sqrt(x * x + z * z) - 0.095) * (1 - ease((t - 0.76) / 0.13))
            * (1 - 0.75 * fly);
          X = mix(X, pelvis.x + w * pelvis.span * (taper + ridge * 4), join);
          // Lap the fly over the right panel just above the inseam.
          if (side === -1) X += 0.009 * fly * join;
          Y = mix(Y, pelvis.y + h + w * pelvis.roll, join);
          Z = mix(Z, pelvis.z + depth * (zRadius + ridge) + w * pelvis.yaw - 0.065 * h - fly * (side === -1 ? 0.007 : 0.003), join);
        }
        pos.setXYZ(k++, X, Y, Z);
      }
    }
    if (sock) tint.needsUpdate = true;
    pos.needsUpdate = true;
    // Central differences on the wrapped cloth grid also smooth the UV seam.
    const a = pos.array,
      n = normals.array,
      step = (nx + 1) * 3;
    for (let j = 0, c = 0; j <= ny; j++) {
      const down = j > 0 ? step : 0,
        up = j < ny ? step : 0;
      for (let i = 0; i <= nx; i++, c += 3) {
        const f = c + up,
          b = c - down,
          l = c + (i === 0 ? step - 6 : -3),
          r = c + (i === nx ? 6 - step : 3);
        const x = a[f] - a[b],
          y = a[f + 1] - a[b + 1],
          z = a[f + 2] - a[b + 2];
        const u = a[r] - a[l],
          v = a[r + 1] - a[l + 1],
          w = a[r + 2] - a[l + 2];
        const X = y * w - z * v,
          Y = z * u - x * w,
          Z = x * v - y * u;
        const scale = 1 / (sqrt(X * X + Y * Y + Z * Z) || 1);
        n[c] = X * scale;
        n[c + 1] = Y * scale;
        n[c + 2] = Z * scale;
      }
    }
    normals.needsUpdate = true;
  }
  return { mesh, update };
}

// Ease into the end of a joint's useful rotation instead of snapping abruptly
// between a free pose and a hard constraint.
function limitDirection(v, limit) {
  const over = abs(v) - limit;
  return over > 0 ? Math.sign(v) * (limit + 0.13 * Math.tanh(over / 0.13)) : v;
}

// The hem of the skater's tee is visible below the hips in tall views.
// Keep the folds and coverstitch in cloth space as the waist turns.
function shirtTexture() {
  const w = 1536, h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  const random = noiseSource(7163);
  const field = dyeField(w, h, random);
  for (let y = 0, i = 0; y < h; y++) {
    const row = (random() - 0.5) * 5;
    for (let x = 0; x < w; x++) {
      const n = field[y * w + x];
      const knit = cos(x * PI + sin(2.1 * y) + n) * 6;
      const v = 46 + 22 * n + row + knit + (random() + random() - 1) * 26;
      image.data[i++] = v * 0.85;
      image.data[i++] = v;
      image.data[i++] = v * 1.12;
      image.data[i++] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  for (const edge of [h - 25, h - 32]) {
    for (let x = 0; x < w; x++) {
      const y = edge + sin(x * 0.044) * 0.58 + 0.35 * cos(x * 0.18);
      ctx.fillStyle = '#08090b85';
      ctx.fillRect(x, y, 1, 2.1);
      if (x % 5 < 4) {
        ctx.fillStyle = '#bbbdc2ca';
        ctx.fillRect(x, y - 0.6, 1, 1.5);
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function shirtMesh() {
  const nx = 144, ny = 48;
  const geo = new T.BufferGeometry();
  const pos = [], rgb = [], uv = [], faces = [], compressed = [];
  for (let j = 0; j <= ny; j++) {
    const h = j < 3 ? 0 : j < 15 ? (j - 3) * 0.003 : 0.036 + 0.592 * ((j - 15) / (ny - 15)) ** 1.36;
    const lip = j < 5 ? [-0.014, -0.005, -0.001, 0.001, 0.0015][j] : 0;
    for (let i = 0; i <= nx; i++) {
      const a = tau * i / nx, f = a + h * 0.68;
      const ripple = 0.008 * sin(5 * a - 0.38) + 0.004 * sin(11 * a + 1.3) + 0.011 * cos(2 * a);
      const q = h + 0.65 * ripple;
      const fold = 0.006 * sin(8 * f + cos(3 * a)) + 0.004 * cos(13 * a - 5 * h) + 0.002 * sin(21 * f);
      const roll = 0.012 * gauss((q - 0.053 - 0.022 * cos(a * 3)) / 0.018)
        - 0.009 * gauss((q - 0.082 - 0.028 * cos(a * 3)) / 0.013)
        + 0.01 * gauss((q - 0.11 + 0.033 * sin(a * 4)) / 0.02);
      const r = lip + fold + roll - 0.0028 * gauss((h - 0.023) / 0.003);
      const x = (0.2 + r - 0.022 * ease(h / 0.16)) * sin(a);
      const z = (0.141 + r) * cos(a) - 0.205 * h;
      const y = h + ripple * (1 - ease(h / 0.26)) + (j < 3 ? [0.004, 0.001, 0][j] : 0);
      const v = (j < 4 ? [0.1, 0.24, 0.43, 1.22][j] : 1) * (1 + fold * 16 + roll * 21) *
        (1 - 0.53 * gauss((h - 0.024) / 0.003) + 0.27 * gauss((h - 0.017) / 0.004));
      pos.push(x, y, z);
      // Cloth gathers above the double hem as the skater folds forward.
      const gather = 0.007 * sin(64 * q + 1.4 * sin(3 * a)) * gauss((h - 0.096) / 0.06);
      compressed.push(x + gather * sin(a), y + 0.012 * sin(4 * a) * gauss(h / 0.12), z + gather * cos(a));
      uv.push(i / nx, h / 0.628);
      rgb.push(v,v,v);
      const k = j * (nx + 1) + i;
      if (j < ny && i < nx) faces.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const folded = new T.BufferGeometry();
  folded.setIndex(geo.index);
  folded.setAttribute('position', new T.Float32BufferAttribute(compressed, 3));
  folded.computeVertexNormals();
  geo.morphAttributes.position = [folded.attributes.position];
  geo.morphAttributes.normal = [folded.attributes.normal];
  const tee = meshOf(geo, material(shirtTexture(), 0.96, 0.00028));
  // Matte jersey scatters sky light along fibers at a glancing angle.
  // Shade the recessed stitches with the cloth and let ridges pick up the sky.
  tee.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `
        #include <lights_fragment_end>
        float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        reflectedLight.indirectDiffuse *= 1.42 + 2.65 * edge * edge;
        reflectedLight.directSpecular *= .26;
        reflectedLight.directDiffuse *= .74;
      `,
    );
  };
  // The torso already has a separate low-cost shadow caster.
  tee.castShadow = false;
  tee.receiveShadow = true;
  return tee;
}

export function createRider() {
  const group = new T.Group();
  group.name = 'Rider';
  const nap = cloth(),
    suede = shoeMaterial(nap),
    knit = material(ribKnit(), 0.94, 0.00024),
    denim = material(cloth(true), 0.88, 0.00064);
  // The twill repeats on both legs. Only the overlapping panel is stitched.
  denim.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
        #include <map_fragment>
        float stitch = step(1., vMapUv.x) * (1. - sampledDiffuseColor.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38, .21, .076), stitch);
        diffuseColor.a = opacity;
      `,
    );
  };
  const pelvis = {};
  const legs = [-1, 1].map((side) => {
    const boot = shoe(side, suede);
    const sock = legMesh(side, knit, true),
      leg = legMesh(side, denim, false);
    const anchor = V(),
      ankle = V(),
      shin = V(),
      knee = V(),
      thigh = V(),
      hip = V(),
      end = V();
    const axis = V(),
      center = V(),
      pole = V(),
      localShin = V(),
      inv = new T.Quaternion();
    const curve = new T.CatmullRomCurve3([anchor, ankle, shin, knee, thigh, hip, end]);
    group.add(boot, sock.mesh, leg.mesh);
    return (foot, hipY) => {
      boot.userData.drape(foot);
      boot.position.copy(foot.position);
      boot.quaternion.copy(foot.quaternion);
      ankle.set(0, 0.075, 0.068).applyQuaternion(foot.quaternion).add(foot.position);
      anchor.set(0, 0.056, 0.068).applyQuaternion(foot.quaternion).add(foot.position);
      const compression = clamp((0.96 - hipY) / 0.34);
      const tuck = ease((ankle.y - 0.19) / 0.37),
        sweep = ease((ankle.z - 0.041) / 0.194) * tuck;
      const offset = side * 0.1;
      hip.set(
        pelvis.x + offset * pelvis.span,
        pelvis.y + offset * pelvis.roll,
        pelvis.z + offset * pelvis.yaw,
      );
      axis.subVectors(hip, ankle);
      const reach = axis.length();
      axis.normalize();
      // Two-bone IK with an outward pole so knees follow the open skating stance.
      pole.set(side * 0.826, 0, -0.735 - 0.34 * compression + 0.39 * sweep + 0.065 * tuck);
      pole.addScaledVector(axis, -axis.dot(pole)).normalize();
      // Ease into extension and keep both bones at their resting length.
      const slack = 0.418 ** 2 - 0.25 * reach * reach - 0.0016;
      const bend = sqrt(0.0016 + 0.5 * (slack + sqrt(slack * slack + 0.0085 ** 2)));
      center.lerpVectors(ankle, hip, 0.495);
      knee.copy(center).addScaledVector(pole, bend);
      // Express the shin in the shoe frame to limit sideways ankle roll separately
      // from forward flexion. Preserve the sole contact transform at all times.
      localShin.subVectors(knee, ankle).applyQuaternion(inv.copy(foot.quaternion).invert());
      const L = localShin.length();
      localShin.x = L * limitDirection(localShin.x / L, 0.3);
      localShin.z = L * limitDirection(localShin.z / L, 0.44);
      localShin.y = sqrt(max(0, L * L - localShin.x ** 2 - localShin.z ** 2));
      knee.lerp(localShin.applyQuaternion(foot.quaternion).add(ankle), 0.65);
      // Use the ankle limit to steer the knee around the hip-to-ankle
      // axis. Applying the correction to the socket would split the hips.
      knee.sub(center);
      knee.addScaledVector(axis, -axis.dot(knee));
      // The pole defines the forward hemisphere even when both bones
      // line up. Foot roll can turn the knee, never throw it backwards.
      knee.addScaledVector(pole, max(0.09, bend * 1.16) - knee.dot(pole));
      knee.normalize().multiplyScalar(bend).add(center);
      shin.lerpVectors(ankle, knee, 0.53);
      thigh.lerpVectors(knee, hip, 0.51);
      end.set(hip.x, hip.y + 0.162, hip.z - 0.025);
      const tCuff = 1 / 6 + 0.085 + 0.005 * side + 0.015 * compression + 0.003 * tuck;
      sock.update(curve, tCuff, foot);
      leg.update(curve, tCuff, null, pelvis);
    };
  });
  const tee = shirtMesh();
  group.add(tee);
  function update(left, right, hipY = 0.94, lean = 0) {
    // A single pelvic axis rolls and turns with the load on both feet.
    // The hip sockets stay 200 mm apart throughout the trick.
    const crouch = ease((0.966 - hipY) / 0.32);
    const air = ease((hipY - 0.96) / 0.26);
    pelvis.x = lean;
    pelvis.y = hipY - 0.02;
    pelvis.z = 0.271 + 0.091 * crouch + 0.067 * air;
    pelvis.roll = 0.108 * Math.tanh((right.position.y - left.position.y) * 4);
    pelvis.yaw = 0.17 * Math.tanh((right.position.z - left.position.z) * 3.1);
    pelvis.span = sqrt(1 - pelvis.roll ** 2 - pelvis.yaw ** 2);
    tee.position.set(lean, pelvis.y + 0.132 + 0.017 * air, pelvis.z + 0.02);
    tee.morphTargetInfluences[0] = crouch + 0.58 * air;
    tee.rotation.set(-0.046 * crouch, -pelvis.yaw * 0.63, 0.65 * pelvis.roll, 'YXZ');
    legs[0](left, hipY);
    legs[1](right, hipY);
  }
  return { group, update, shirt: tee, shoeMaterial: suede };
}
