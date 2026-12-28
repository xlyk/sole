import { createLens } from './lens.js';
import { rollingFootprint } from './support.js';
import { pierLight } from './pier-light.js';
import { contactLight } from './contact.js';
import * as T from 'three';
import { createCourse } from './course.js';
import { streetFX } from './street-fx.js';
import { createFilm } from './film.js';
import { createRider } from './rider.js';
import { createDeck } from './deck.js';
import { world, shadowBody } from './world.js';
import { tricks, pose, smooth, clamp, mix, catchReady } from './motion.js';
const PI = Math.PI,
  V = T.Vector3;
export function createView(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(35, 1, 0.038, 650);
  const skater = new T.Group(),
    deck = createDeck(),
    rider = createRider(),
    front = new T.Object3D(),
    back = new T.Object3D();
  const footprint = rollingFootprint();
  const updateWorld = world(scene, renderer, footprint);
  const film = createFilm(renderer);
  const lens = createLens();
  let fisheye = false;
  const course = createCourse(scene, footprint),
    streetFx = streetFX(scene);
  const bankQ = new T.Quaternion(),
    lateral = new V(0, 0, 1),
    longitudinal = new V(1, 0, 0),
    pivot = new V();
  const depth = new T.Matrix4(),
    focusBand = new V();
  function setFocus(gaze, zoom) {
    // Bound the actual objects in eye space so tilt, flip, spin and
    // raised toes can't throw the board or either shoe out of focus.
    let near = Infinity,
      far = 0;
    function interval(m, x, y, z) {
      const e = depth.multiplyMatrices(camera.matrixWorldInverse, m).elements;
      const dz = Math.abs(e[2]) * x + Math.abs(e[6]) * y + Math.abs(e[10]) * z;
      near = Math.min(near, -e[14] - dz);
      far = Math.max(far, -e[14] + dz);
    }
    interval(deck.matrixWorld, 0.414, 0.093, 0.107);
    for (const foot of [front, back]) {
      foot.updateMatrix();
      foot.matrixWorld.multiplyMatrices(skater.matrixWorld, foot.matrix);
      interval(foot.matrixWorld, 0.064, 0.131, 0.158);
    }
    return focusBand.set(
      Math.max(0.25, far - 0.055),
      Math.max(0.17, near - 0.07),
      0.0118 * zoom * zoom * (1 - smooth(gaze, 0, 0.33)),
    );
  }
  const body = shadowBody(skater, rider.shirt),
    contact = contactLight(deck, rider.shoeMaterial);
  const updatePierLight = pierLight(deck, rider);
  skater.add(deck, rider.group, camera);
  scene.add(skater);
  const target = new V(),
    up = new V(),
    ahead = new V(),
    down = new V(),
    projected = new V(),
    orientation = new T.Matrix4();
  let frame = 0, sec = 0, steady = 0, change = 0;
  let ratio = 1, ceiling = 1, quality = 0, fpsLimit = 60;

  // Require sustained pressure, then restore detail more slowly than we
  // reduce it. Only resize between tricks, never inside a catch or balance.
  function adapt(dt, between, fps = 60) {
    if (fps !== fpsLimit) {
      fpsLimit = fps;
      frame = sec = steady = change = 0;
    }
    if (dt <= 0 || dt >= 0.2) return;
    sec += dt;
    frame++;
    if (sec >= 1.8) {
      const hz = frame / sec;
      // A deliberate 30 FPS cap is healthy. A 120 cap can still run on a 60 Hz screen.
      const scale = Math.min(fpsLimit, 60) / 60;
      frame = sec = 0;
      steady = hz >= 58 * scale ? steady + 1 : 0;
      change = hz < 35 * scale ? 0.86 : hz < 49 * scale ? 0.92 : steady >= 5 ? 1.08 : 0;
    }
    if (!between || !change) return;
    const next = Math.min(ceiling, Math.max(0.85, ratio * change));
    change = steady = 0;
    if (next === ratio) return;
    frame = sec = 0;
    ratio = next;
    renderer.setPixelRatio(ratio);
  }
  function resize() {
    let w = innerWidth,
      h = innerHeight;
    const pixels = [2800000, 4800000, 1536000][quality];
    const limit = [Math.max(1.2, devicePixelRatio), Math.max(1.65, devicePixelRatio), 1][quality];
    ceiling = ratio = Math.min(Math.sqrt(pixels / (w * h)), Math.min(2.5, limit));
    frame = sec = steady = change = 0;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);
  function draw(s, dt = 0, probe = false) {
    const { t, idx, goofy, push, settle, miss, dist, heading, x, z, steer, idle, look, yaw, zoom } = s;
    if ((s.quality ?? 0) !== quality) {
      quality = s.quality ?? 0;
      resize();
    }
    const frontSign = goofy ? -1 : 1;
    fisheye = !!s.fisheye && !s.line?.feetOnly;
    const line = s.line;
    if (!probe && !s.photo && quality === 0)
      adapt(dt, !push && (t === 0 || t >= 1.2) && !line?.balancing && !line?.grind && !line?.manual, s.fps);
    skater.position.set(x, (line?.height || 0) + (line?.popLift || 0), z);
    skater.rotation.y = heading + (goofy ? PI : 0);
    const pushing = s.settle === 1 && s.push > 0;
    const live = pushing ? null : s.flight;
    const a = pose(tricks[idx], pushing ? 0 : t, deck, front, back, {
      flight: live,
      goofy,
      nollie: s.nollie,
      caughtAt: s.caughtAt,
      flick: s.flick,
      plants: s.replayPlants ?? s.plants,
      placement: s.placement,
      push,
      settle: s.push ? 0 : settle,
      miss: s.push ? false : miss,
    });
    const { arc, dip, impact, lean, hipY, stepOut } = a;
    // The truck hangers roll about the center of the round rail. Keep
    // feet and deck in a single rigid frame as the rider shifts weight.
    const shift = line?.lean || 0;
    const railTilt = line?.tilt && line.route?.[line.gate]?.kind === 'rail' ? line.tilt : 0;
    if (line?.manual || railTilt) {
      if (railTilt) {
        pivot.set(0, 0.014 - line.route[line.gate].width * 0.5, 0);
        bankQ.setFromAxisAngle(longitudinal, -frontSign * 0.155 * railTilt);
      } else {
        pivot.set(0.18 * frontSign, 0.027, 0);
        bankQ.setFromAxisAngle(lateral, -0.143 * line.manual * frontSign);
      }
      for (const obj of [deck, front, back]) {
        obj.position.sub(pivot).applyQuaternion(bankQ).add(pivot);
        obj.quaternion.premultiply(bankQ);
      }
    }
    const swapped = s.flight ? !!(s.flight.caughtSpin % 2) : tricks[idx].spin === 1;
    if (s.reverse !== (pushing && swapped)) deck.rotateY(Math.PI);
    const breathing = 0.003 * Math.sin(idle * 1.67);
    if (!probe) {
      deck.userData.setArt(s.art || 0);

      rider.update(goofy ? back : front, goofy ? front : back, hipY + breathing, lean + shift * 0.052);
      deck.userData.roll(dist);
      body(a);
    }
    let gaze = smooth(look);
    let rise = hipY + 0.657 + breathing - 0.081 * dip - 0.029 * impact;
    let eyeX = lean - 0.054 * frontSign + Math.sin(idle * 1.24) * 0.004;
    let eyeZ = -0.188 - 0.05 * dip - 0.01 * arc + 0.136 * stepOut + steer * 0.035 * frontSign;
    if (line) {
      rise -= 0.046 * line.impact;
      eyeZ += frontSign * 0.089 * line.tilt;
      eyeX += 0.039 * shift - frontSign * 0.058 * line.manual;
    }
    camera.position.set(eyeX, rise, eyeZ);
    const move = live?.input ?? tricks[idx];
    const heelMove = move.roll < 0 ? smooth(t, 0.325, 0.534) * (1 - smooth(t, 0.612, 0.856)) : 0;
    // A nose-pop kickflip flicks toward the near corner. Follow the
    // trailing shoe through extension, easing back before the catch.
    const noseKick = s.nollie && !move.spin && move.roll > 0
      ? smooth(move.roll, 0, 0.6) * smooth(t, 0.345, 0.53) * (1 - smooth(t, 0.612, 0.855)) : 0;
    // Keep the full width of the rotating board clear of the controls.
    const spinMove = move.spin ? smooth(t, live ? 0.305 : 0.12, 0.463) * (1 - smooth(t, 0.718, 1.012)) : 0;
    target.set(-0.016 * frontSign, 0.09 + 0.32 * arc, 0.058 + stepOut * 0.177 - 0.084 * heelMove + 0.05 * noseKick);
    const roll = 0.011 * Math.sin(idle * 1.34) + 0.032 * steer + 0.017 * arc +
      (line ? 0.086 * line.tilt + 0.009 * line.impact * Math.sin(line.clock * 59) : 0);
    if (fisheye) {
      // Leave toe and heel room during the widest part of a live flick.
      const room = live ? smooth(t, 0.392, 0.51) * (1 - smooth(t, 0.701, 0.906)) : 0;
      const pad = 0.19 * noseKick + Math.max(room, noseKick) * (0.059 * spinMove + 0.125 * smooth(camera.aspect, 2.06, 2.45));
      lens.focus(camera, target, frontSign, yaw, zoom / (1 + pad), line ? 0 : gaze, roll, spinMove, heelMove);
    } else {
      const angle =
        (line
          ? 0.43 + 0.19 * smooth(gaze, 0.01, 0.67) + 0.952 * smooth(gaze, 0.12, 0.96) - 0.118 * heelMove
          : 0.413 + gaze * 1.14 - 0.118 * heelMove) *
          frontSign +
        yaw;
      up.set(-Math.sin(angle), 0, -Math.cos(angle));
      down.subVectors(target, camera.position).normalize();
      ahead.copy(up).multiplyScalar(Math.sin(gaze * 1.467));
      ahead.y -= Math.cos(gaze * 1.467);
      down.lerp(ahead, clamp(gaze * 3)).normalize();
      // A single eye point through the whole range, from the deck to the horizon.
      orientation.lookAt(camera.position, target.addVectors(camera.position, down), up);
      camera.quaternion.setFromRotationMatrix(orientation);
      camera.rotateZ(roll);
      const width = Math.max(camera.aspect * (0.934 + 0.239 * heelMove + 0.326 * spinMove + 0.19 * noseKick), 1.205);
      const focus =
        (2 *
          Math.atan((width * 0.5 + 0.09 * arc) / (Math.max(0.76, rise - 0.09 - 0.34 * arc) * camera.aspect)) *
          180) /
        PI;
      camera.fov = mix(focus / zoom, Math.max(66, Math.min(96, 72 / camera.aspect)), gaze);
      if (line) camera.fov += gaze * (line.boost || 0);
      camera.updateProjectionMatrix();
    }
    if (probe) {
      // Trace samples 123 poses. Only the eye and its ancestors are
      // needed to project a local shoe point for each sample.
      camera.updateWorldMatrix(true, false);
      const tr = move;
      const rear = tr.spin && tr.roll ? s.traceFoot === 'back' : !!tr.spin !== !!s.nollie;
      function point(backFoot) {
        const foot = backFoot ? back : front;
        const popFoot = backFoot !== !!s.nollie;
        const p = new V(0, 0.061, popFoot ? -0.08 : tr.roll < 0 ? 0.094 : -0.105)
          .applyQuaternion(foot.quaternion)
          .add(foot.position);
        const [x, y] = project(p.toArray());
        return { x, y };
      }
      return { ...point(rear), other: point(!rear), roll: (Math.abs(a.roll) * 180) / PI, spin: (live?.spin ?? (tr.spin || 0) * a.spin) * 180 };
    }
    skater.updateMatrixWorld(true);
    const lit = !s.miss && (live ? live.ready : s.caughtAt === Infinity && catchReady(tricks[idx], t, s.flick));
    contact(goofy ? back : front, goofy ? front : back, lit && !s.photo);
    updatePierLight(skater.position, s.style);
    const dynamicLow = s.quality === 2 && !s.photo;
    footprint.update(deck);
    course(line?.route || null, line?.gate || 0, idle, s.style >= 2 ? 1 : 0);
    streetFx(s);
    const field = fisheye ? 0.38 : gaze;
    const rig = updateWorld(skater, deck, field, idle, camera, s.style || 0, dynamicLow);
    rig.focusBand = setFocus(field, zoom);
    film(scene, camera, rig, dynamicLow, fisheye ? lens : null);
  }
  function project(p) {
    const v = projected.fromArray(p).applyMatrix4(skater.matrixWorld).project(camera);
    if (fisheye) lens.screen(v);
    return [(1 + v.x) * innerWidth * 0.5, (1 - v.y) * innerHeight * 0.5];
  }
  // Render again from the same pose and eye point. Grab the drawing buffer
  // synchronously before the browser composites, without the DOM overlays.
  function photo(s) {
    const scale = Math.min(3840, renderer.capabilities.maxTextureSize) / Math.max(innerWidth, innerHeight);
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false);
      draw({ ...s, photo: true });
      return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    } finally {
      renderer.setSize(innerWidth, innerHeight, false);
      renderer.setPixelRatio(ratio);
      draw(s);
    }
  }
  function screen(x, y, z) {
    const q = projected.set(x, y, z).project(camera);
    if (fisheye) lens.screen(q);
    return [(1 + q.x) * innerWidth * 0.5, (1 - q.y) * innerHeight * 0.5, q.z < 1 && q.z > 0];
  }
  return { draw, photo, project, screen, renderer, deck, skater, front, back };
}
