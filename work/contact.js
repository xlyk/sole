// Local, two-way occlusion. The foot and the deck can be in different poses
// on every frame, so cache the shape of each object, not the shadow.
import * as T from 'three';
import { outsole } from './rider.js';
import { surface, halfWidth } from './deck.js';

// Millimetre grid with a signed edge distance (R) and surface elevation (G).
// Two chamfer sweeps keep the contours continuous around the toe and nose.
function profileMap(w, h, sample) {
  const n = w * h,
    data = new Uint8Array(2 * n);
  const edge = new Float32Array(n).fill(64);
  for (let j = 0, i = 0; j < h; j++) {
    for (let k = 0; k < w; k++, i++) {
      const [inside, y] = sample(k + 0.5 - w / 2, j + 0.5 - h / 2);
      data[i * 2] = Number(inside);
      data[i * 2 + 1] = Math.round(4 * y);
      if (k && data[2 * i] !== data[2 * i - 2]) edge[i] = edge[i - 1] = 0.5;
      if (j && data[2 * i] !== data[2 * (i - w)]) edge[i] = edge[i - w] = 0.5;
    }
  }
  for (const step of [1, -1]) {
    for (let i = step === 1 ? w + 1 : n - w - 2; i > w && i < n - w - 1; i += step) {
      const row = i - step * w;
      edge[i] = Math.min(
        edge[i],
        edge[i - step] + 1,
        edge[row] + 1,
        Math.min(edge[row - 1], edge[row + 1]) + Math.SQRT2,
      );
    }
  }
  for (let i = 0; i < n; i++) {
    data[i * 2] = Math.min(255, Math.round(128 + (data[i * 2] ? -2 : 2) * edge[i]));
  }
  const map = new T.DataTexture(data, w, h, T.RGFormat);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function shade(material, uniforms, declarations, point, coverage, finish = '') {
  const previous = material.onBeforeCompile;
  material.customProgramCacheKey = () => declarations;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    const varying = 'varying vec3 contactPoint;\n';
    shader.vertexShader =
      varying +
      (point === 'position' ? '' : 'uniform mat4 toGrip;\n') +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n contactPoint=' + point + ';',
      );
    shader.fragmentShader =
      varying +
      declarations +
      shader.fragmentShader.replace(
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        float blocked = ${coverage};
        reflectedLight.indirectDiffuse *= 1. - blocked;
        reflectedLight.indirectSpecular *= 1. - .92 * blocked;
        // The shadow map resolves direct light except in the narrow bias gap.
        float seam = smoothstep(.125,.88,blocked);
        reflectedLight.directDiffuse *= 1. - .85 * seam;
        reflectedLight.directSpecular *= 1. - .95 * seam;
        ${finish}
      `,
      );
  };
}

export function contactLight(deck, shoeMaterial) {
  const { width, bias, base } = outsole(1);
  const sole = profileMap(256, 416, (x, z) => [
    Math.abs(z) < 141 && Math.abs(x - bias(z)) < width(z) - 0.7,
    base(z),
  ]);
  const board = profileMap(960, 352, (x, z) => {
    const u = T.MathUtils.clamp(x * 0.001, -0.4075, 0.4075),
      w = halfWidth(u);
    return [
      Math.abs(x) < 407.5 && Math.abs(z) < 1000 * w,
      1000 * surface(u, Math.min(w, Math.abs(z) * 0.001)),
    ];
  });
  const ready = { value: 0 };
  const grip = deck.children[1];
  const gripToSkater = new T.Matrix4(),
    left = new T.Matrix4(),
    right = new T.Matrix4(),
    toGrip = new T.Matrix4();
  shade(
    grip.material,
    {
      soleField: { value: sole },
      gripReady: ready,
      rimField: { value: board },
      toLeft: { value: left },
      toRight: { value: right },
    },
    `
    uniform sampler2D soleField, rimField;
    uniform float gripReady;
    uniform mat4 toLeft, toRight;
    float footprint(vec3 p,float side) {
      vec2 uv=vec2(p.x*side,p.z)/vec2(.256,.416);
      vec2 sampleRG=texture2D(soleField,uv+.5).rg * 255.;
      float edge=(sampleRG.r-128.)*.5;
      float gap=abs(p.y*1000. - sampleRG.g*.25 + 1.);
      float inside=1.-smoothstep(-6.,5.,edge);
      float reach=length(vec2(max(0.,edge-1.),gap*.74));
      // Tight tread shadow and a soft skirt from the upper. Fade when raised.
      return (.52*exp2(-reach*.072)+.36*exp2(-reach*.024)
        +.11*inside*exp2(-gap*.041)) * (1.-smoothstep(43.,63.,reach));
    }
  `,
    'position',
    'max(footprint((toLeft*vec4(contactPoint,1.)).xyz,-1.), footprint((toRight*vec4(contactPoint,1.)).xyz,1.))',
    `
    // Inlay follows the grip cut and gets occluded by the soles. The
    // existing board distance texture also describes the curved ends.
    if (gripReady > 0.) {
      float inset = (128. - texture2D(rimField, contactPoint.xz / vec2(.96,.352)+.5).r * 255.) * .5;
      float band = 1. - smoothstep(2.35,4.8,abs(inset-7.5));
      float halo = exp2(-.15 * abs(inset-7.5));
      totalEmissiveRadiance += vec3(.78,1.,.053) * (band * 1.8 + halo * .27) * (1. - blocked);
    }
    `,
  );
  shade(
    shoeMaterial,
    { deckField: { value: board }, toGrip: { value: toGrip } },
    `
    uniform sampler2D deckField;
    float deckShade(vec3 p) {
      vec2 sampleRG=texture2D(deckField,p.xz/vec2(.96,.352)+.5).rg * 255.;
      float edge=(sampleRG.r-128.)*.5;
      float gap=p.y*1000.-sampleRG.g*.25;
      float dist=length(vec2(max(0.,edge),max(0.,gap)));
      return (.63*exp2(-dist*.065)+.33*exp2(-dist*.029))
        * (1.-smoothstep(-8.,22.,edge)) * smoothstep(-12.,-1.,gap)
        * (1.-smoothstep(37.,59.,dist));
    }
  `,
    '(toGrip*modelMatrix*vec4(position,1.)).xyz',
    'deckShade(contactPoint)',
  );
  return (a, b, lit) => {
    ready.value = lit ? 1 : 0;
    // Feet and deck share skater coordinates. The shoe shader also runs
    // in the reflection pass and uses modelMatrix to select the correct foot.
    a.updateMatrix();
    b.updateMatrix();
    // The horizontal lens mirrors the grip mesh locally to keep the ink
    // readable. Transform its vertices back into the deck before mapping
    // to either shoe, or toe shadows appear on the opposite edge.
    gripToSkater.multiplyMatrices(deck.matrix, grip.matrix);
    left.copy(a.matrix).invert().multiply(gripToSkater);
    right.copy(b.matrix).invert().multiply(gripToSkater);
    toGrip.copy(deck.matrixWorld).invert();
  };
}
