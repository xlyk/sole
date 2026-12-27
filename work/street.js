import coast from './event0.webp';
import yard from './event1.webp';
import night from './event2.webp';
import { Line, runs, names, pathAt, frameAt } from './line.js';
import { tricks, clamp, mix } from './motion.js';
import { touchDevice, moveHint } from './thumbs.js';
import { sound, rolling } from './audio.js';
import { icon } from './icons.js';
const fmt = (n) => n.toLocaleString('en-US'),
  pad = (n) => String(n).padStart(2, '0');
const memory = (id) => 'sole-street-v1-' + id;
const $ = (id) => document.getElementById(id);
const show = (id, b) => {
  if ($(id).hidden === !!b) $(id).hidden = !b;
};
const set = (id, v) => {
  const e = typeof id === 'string' ? $(id) : id;
  if (e.textContent !== v) e.textContent = v;
};
const press = (id, f) =>
  ($(id).onclick = (e) => {
    e.currentTarget.blur();
    f();
  });
const bests = runs.map((run, i) => {
  try {
    const saved = JSON.parse(localStorage.getItem(memory(i)));
    if (
      saved?.id === i &&
      saved.results?.length === 5 &&
      saved.frames?.length &&
      saved.cues?.length &&
      saved.score > 0
    )
      return saved;
  } catch {}
  return null;
});
const targetName = (o) => (o.kind === 'rail' ? '50-50 grind' : o.kind === 'box' ? 'Manual' : names[o.kind]);
const timing = (n) => (Math.abs(n) < 1 ? 'centered' : n < 0 ? 'early' : 'late');
const percent = (n) => Math.round(n * 100) + '%';
const catchText = (g) => g.label + ' catch ' + percent(g.quality);
const feedback = (r) =>
  (r.pop ? Math.abs(r.pop) + ' cm ' + timing(r.pop) : 'centered') +
  '  ·  ' +
  (r.catchGrade ? catchText(r.catchGrade) + ', ' : 'Catch ') +
  (r.catch ? Math.abs(r.catch) + ' ms ' + timing(r.catch) : 'centered');
export function streetController({ s, keys, visualSetting, closePops, trickRate }) {
  let id = 0,
    line,
    mode = 'ready',
    idle = 0,
    forced = false,
    record = false;
  let tape,
    playing = false,
    filmTime = 0,
    length = 0,
    rate = 1,
    eye = 0,
    goalEye = 0,
    zoom = 1,
    turn = 0,
    drag = null;
  let returning,
    localStance = false,
    isActive = false,
    missTime = 0;
  $('runHUD').classList.toggle('thumbRide', touchDevice);
  set(
    'streetIntro',
    touchDevice
      ? 'Snap on white, slide on lime. Lift, then catch with one thumb per half. Aim for the bolts. Slide together to balance.'
      : 'Pop at the marker. Press Space or click again when the grip faces up. Balance with A and D.',
  );
  const cards = Array.from($('courses').children);
  cards.forEach((c, i) => c.style.setProperty('--card', 'url("' + [coast, yard, night][i] + '")'));
  const scene = (v) => {
    mode = v;
    document.body.dataset.scene = v;
    for (const [k, yes] of Object.entries({
      lineMenu: v === 'ready',
      runScore: v === 'ride',
      railRide: v === 'ride',
      replayPanel: v === 'replay',
      runEnd: ['result', 'pause', 'miss'].includes(v),
    }))
      show(k, yes);
    show('award', false);
    show('spotPin', false);
    keys.clear();
    drag = null;
  };
  function next(n, light = true) {
    id = (n + 3) % 3;
    const run = runs[id];
    if (light) visualSetting('skies', run.sky);
    line = new Line(id, localStance, sound, touchDevice, trickRate());
    forced = false;
    turn = 0;
    goalEye = 0;
    zoom = 1;
    if (mode !== 'ready') eye = 0;
    scene('ready');
    set('lineName', run.name);
    set('rank', run.skill);
    set('meetNo', 'Line ' + pad(id + 1) + ' / 03   ·   5 spots');
    set($('runStance').firstElementChild, localStance ? 'Goofy' : 'Regular');
    cards.forEach((c, i) => {
      c.setAttribute('aria-pressed', i === id);
      set(c.lastElementChild, bests[i] ? fmt(bests[i].score) + ' pts' : runs[i].skill);
    });
    show('bestFilm', !!bests[id]);
    if (bests[id]) set($('bestFilm').lastElementChild, 'Watch best  ·  ' + fmt(bests[id].score));
  }
  function toggleStance() {
    if (mode !== 'ready') return;
    localStance = !localStance;
    next(id, false);
  }
  function start() {
    closePops();
    record = false;
    line = new Line(id, localStance, sound, touchDevice, trickRate());
    forced = false;
    turn = eye = goalEye = 0;
    zoom = 1;
    scene('ride');
    lineStart();
    sound('go');
  }
  let displayedGate, displayedCount;
  function lineStart() {
    displayedGate = displayedCount = -1;
    set('runTag', runs[id].name);
    $('landings').innerHTML = '<b></b>'.repeat(5);
  }
  function finish(result) {
    const won = result === 'result',
      paused = result === 'pause';
    const caught = line.tape.results.filter((r) => r.catchGrade);
    if (won) {
      turn = goalEye = eye = 0;
      zoom = 1;
    }
    if (paused && line.phase === 'pop') line.load(0);
    missTime = 0;
    scene(result);
    set(
      'endTag',
      won
        ? record
          ? 'New personal best'
          : 'Line complete'
        : paused
          ? 'Paused  /  ' + runs[id].name
          : 'Spot ' + pad(line.gate + 1) + '  ·  ' + names[line.obstacle.kind],
    );
    set('endTitle', won ? fmt(line.score) + ' pts' : paused ? 'Time out' : line.reason);
    set(
      'endCopy',
      won
        ? (line.retries === 0 ? 'No retries' : line.retries + (line.retries === 1 ? ' retry' : ' retries')) +
            '   ·   ' +
            line.topChain +
            ' in a row   ·   ' +
            line.tape.results.filter((r) => r.rating === 'Perfect').length +
            ' perfect' +
            (caught.length
              ? '   ·   Catches ' +
                percent(caught.reduce((sum, r) => sum + r.catchGrade.quality, 0) / caught.length)
              : '')
        : paused
          ? 'Resume this run or choose a different line.'
          : line.hint,
    );
    set($('tryRun').querySelector('span'), won ? 'Ride again' : paused ? 'Resume' : 'Retry spot');
    show('review', won);
    $('splits').replaceChildren();
    if (won)
      line.tape.results.forEach((r, i) => {
        const b = document.createElement('button');
        b.innerHTML =
          '<small>' +
          pad(i + 1) +
          '</small><b>' +
          tricks[r.idx].name +
          '</b><span>' +
          r.rating +
          '</span>+' +
          fmt(r.pts) +
          '<i></i>';
        b.title = r.catchGrade ? catchText(r.catchGrade) + ' · Inspect this trick' : 'Inspect this trick';
        icon(b.lastElementChild, 'play');
        b.onclick = () => review(line.tape, i);
        $('splits').append(b);
      });
  }
  function pause() {
    if (mode === 'ride') finish('pause');
    else if (mode === 'pause') scene('ride');
  }
  function action() {
    closePops();
    if (mode === 'ready' || mode === 'result') return start();
    if (mode === 'pause') return pause();
    if (mode === 'replay') {
      playing = !playing;
      if (filmTime >= length) filmTime = 0;
      return;
    }
    if (mode === 'miss') {
      line.retry();
      scene('ride');
      sound('go');
      return;
    }
    if (!touchDevice) playInput();
  }
  function playInput(input) {
    if (line.phase === 'pop') line.trickRate = trickRate();
    line.press(input);
    if (line.state === 'miss') finish('miss');
    return line.state === 'ride';
  }
  function boardPhase() {
    if (!isActive || mode !== 'ride' || line.state !== 'ride') return '';
    if (line.phase === 'pop' && s.look < 0.15) return 'setup';
    if (line.phase === 'catch') return 'air';
    if (line.needsGrip) return 'balance';
    return '';
  }
  function review(data, slot) {
    if (!data) return;
    if (mode !== 'replay') returning = mode;
    scene('replay');
    tape = data;
    length = tape.frames.at(-1)[0];
    filmTime = 0;
    forced = false;
    playing = true;
    rate = 1;
    set('filmRate', '1×');
    zoom = 1;
    eye = turn = goalEye = 0;
    $('tape').max = length;
    $('instants').replaceChildren();
    set('filmTitle', 'Replay  /  ' + runs[id].name);
    tape.results.forEach((r, i) => {
      const b = document.createElement('button');
      b.textContent = pad(i + 1);
      b.style.left = (100 * r.apex) / length + '%';
      b.title = tricks[r.idx].name + ' · Inspect';
      b.onclick = () => jump(i);
      $('instants').append(b);
    });
    if (slot !== undefined) jump(slot);
  }
  function jump(i) {
    const r = tape.results[i];
    if (!r) return;
    filmTime = r.apex;
    playing = false;
    forced = true;
    goalEye = 1;
    eye = 1;
  }
  function exitReplay() {
    if (returning === 'ready') next(id, false);
    else finish('result');
  }
  function step(delta) {
    filmTime = clamp(filmTime + delta, 0, length);
    playing = false;
  }
  function advanceRate() {
    rate = rate === 1 ? 0.25 : rate === 0.25 ? 0.5 : 1;
    set('filmRate', rate + '×');
  }
  function onReplay(dt) {
    const prev = filmTime;
    if (playing) {
      filmTime = Math.min(length, filmTime + dt * rate);
      for (const [at, c] of tape.cues) if (at > prev && at <= filmTime && c !== 'tick') sound(c);
      if (filmTime >= length) playing = false;
    }
    const f = frameAt(tape, filmTime);
    const r = tape.results[Math.min(4, f.gate)];
    const tr = tricks[f.idx];
    set('filmMove', f.gate >= 5 ? 'Finish' : tr.name);
    set('filmDetail', f.gate >= 5 ? fmt(tape.score) + ' points' : r.rating + '  ·  Pop ' + feedback(r));
    set('stamp', filmTime.toFixed(2) + ' / ' + length.toFixed(1) + ' s');
    if (playing !== $('freezeRun')._isPlaying) {
      icon($('freezeRun').firstElementChild, playing ? 'pause' : 'play');
      $('freezeRun')._isPlaying = playing;
    }
    set($('replayPOV').lastElementChild, forced ? 'Ride view' : 'Feet only');
    $('tape').value = filmTime;
    return f;
  }
  function toggleEye() {
    forced = !forced;
    turn = 0;
    zoom = 1;
    goalEye = forced ? 1 : 0;
  }
  function key(k) {
    const q = ['KeyQ', 'ArrowLeft'].includes(k) ? -1 : ['KeyE', 'ArrowRight'].includes(k) ? 1 : 0;
    const digit = /^Digit[1-8]$/.test(k) ? Number(k.at(-1)) : 0;
    if (['KeyP', 'KeyB', 'KeyM', 'KeyH', 'KeyF', 'KeyC', 'Slash'].includes(k)) return false;
    if (k === 'Escape' && !$('visuals').hidden) {
      closePops();
      return true;
    }
    if (k === 'Space') action();
    if (k === 'Escape') {
      document.body.classList.remove('clean');
      if (mode === 'replay') exitReplay();
      else if (['pause', 'ride'].includes(mode)) pause();
      else next(id, false);
    } else if (k === 'Home') next(id, false);
    else if (k === 'KeyV') toggleEye();
    else if (k === 'KeyR') {
      if (mode === 'result') review(line.tape);
      else if (mode === 'ready' && bests[id]) review(bests[id]);
      else if (mode === 'replay') {
        filmTime = 0;
        playing = true;
      } else start();
    } else if (mode === 'ready') {
      if (q) next(id + q);
      if (digit && digit <= 3) next(digit - 1);
      if (k === 'KeyX') toggleStance();
    } else if (mode === 'ride') {
      if (k === 'KeyQ' || k === 'KeyE') line.select(line.idx + q);
      if (digit) line.select(digit - 1);
    } else if (mode === 'replay') {
      if (q) step(q / 60);
      if (k === 'KeyT') advanceRate();
      if (digit) jump(digit - 1);
    }
    return true;
  }
  for (const [control, f] of Object.entries({
    launch: action,
    hit: action,
    runStance: toggleStance,
    bestFilm: () => review(bests[id]),
    moveL: () => line.select(line.idx - 1),
    moveR: () => line.select(line.idx + 1),
    holdRun: pause,
    tryRun: action,
    review: () => review(line.tape),
    returnHome: () => next(id, false),
    doneFilm: exitReplay,
    replayPOV: toggleEye,
    freezeRun: action,
    filmRate: advanceRate,
  }))
    press(control, f);
  cards.forEach(
    (c, i) =>
      (c.onclick = () => {
        c.blur();
        next(i);
      }),
  );
  $('tape').oninput = (e) => {
    playing = false;
    filmTime = +e.target.value;
  };
  if (!touchDevice) {
    for (const [btn, k] of [
      ['balL', 'KeyA'],
      ['balR', 'KeyD'],
    ]) {
      $(btn).onpointerdown = (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        keys.add(k);
      };
      $(btn).onlostpointercapture = () => keys.delete(k);
    }
  }
  function rideHint(tr, meter) {
    const { phase, obstacle, tilt } = line;
    if (phase === 'pop') {
      if (meter.active) return 'Pop now';
      return touchDevice ? moveHint(tr) : 'Pop at the marker';
    }
    if (phase === 'catch') {
      if (!touchDevice) return 'Catch as the grip faces up';
      return obstacle.isLong
        ? 'Lift, catch both halves and hold'
        : 'Lift, then catch with one thumb per half';
    }
    if (line.needsGrip) {
      if (line.gripLost > 0.05) return 'Put both thumbs back on';
      return phase === 'balance' ? 'Slide both thumbs together' : 'Keep both thumbs down';
    }
    if (phase === 'balance') {
      if (Math.abs(tilt) < 0.3) return 'Hold center';
      return tilt < 0 ? 'Tap D  →' : '←  Tap A';
    }
    if (phase === 'lock')
      return obstacle.isLong ? 'Balance with A / D' : line.catchGrade ? 'Caught' : 'Over the bolts';
    if (phase === 'land') return 'Rolling away';
    return touchDevice ? 'Lift both thumbs' : 'Keep centered';
  }
  function rideHud() {
    const o = line.obstacle,
      phase = line.phase,
      pop = phase === 'pop',
      bal = phase === 'balance';
    const l = line.tape.results.at(-1);
    const flash = line.clock - line.stamp < 0.69;
    if (flash && l) {
      set($('award').firstElementChild, l.rating);
      set($('award').lastElementChild, '+' + fmt(l.pts) + ' pts');
    }
    show('award', flash);
    const count = line.tape.results.length;
    if (line.gate !== displayedGate || count !== displayedCount) {
      displayedGate = line.gate;
      displayedCount = count;
      set('totalPoints', fmt(line.score));
      if (count && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        $('totalPoints').animate([{ transform: 'scale(1.18)', color: '#ddff47' }, { transform: 'none', color: 'white' }],
          { duration: 330, easing: 'ease-out' });
      Array.from($('landings').children).forEach((b, i) => {
        const name = i < count ? 'lit' : i === line.gate ? 'current' : '';
        if (b.className !== name) b.className = name;
      });
    }
    set('combo', line.chain ? '×' + (1 + 0.25 * line.chain).toFixed(2) : '');
    show('actionPad', phase !== 'out');
    show('switchMove', pop && !touchDevice);
    if (!o) {
      set('objective', '5 of 5');
      set('lineTrick', 'Ride out');
      return;
    }
    const cue = tricks[o.call].name,
      tr = tricks[line.idx];
    set('objective', pad(line.gate + 1) + ' / 05    ·    ' + (bal ? tr.name : targetName(o)));
    set('lineTrick', bal ? targetName(o) : tr.name);
    set('callBonus', line.idx === o.call ? 'Called trick  +150' : cue + '  +150');
    show('hit', !touchDevice && !bal);
    show('balKeys', bal && !touchDevice);
    const m = line.meter(),
      air = phase === 'catch',
      live = pop || air;
    if ($('hit').disabled === live) $('hit').disabled = !live;
    $('hit').classList.toggle('hot', pop && m.active);
    const label = pop
      ? 'Pop'
      : phase === 'catch'
        ? 'Catch'
        : phase === 'land'
          ? 'Landed'
          : phase === 'release'
            ? 'Roll out'
            : 'Locked';
    set($('hit').firstElementChild, label);
    showHitKey(live);
    show('gauge', pop || (bal && !touchDevice));
    set('runHint', rideHint(tr, m));
    set(
      'measure',
      bal && !touchDevice
        ? 'Balance'
        : pop
          ? Math.max(0, o.start - line.d).toFixed(1) + ' m'
          : line.catchGrade
            ? catchText(line.catchGrade)
            : phase === 'land'
              ? l.rating
              : '',
    );
    if (!m || !(pop || (bal && !touchDevice))) return;
    const v = $('gauge').style;
    v.setProperty('--at', 100 * m.progress + '%');
    v.setProperty('--from', 100 * (m.center - m.width) + '%');
    v.setProperty('--span', 200 * m.width + '%');
    v.setProperty('--middle', 100 * m.center + '%');
  }
  function showHitKey(b) {
    const hint = $('hit').lastElementChild;
    if (hint.hidden === b) hint.hidden = !b;
  }
  function update(dt, control) {
    if (mode === 'ready') idle += dt;
    if (mode === 'ride') {
      const press = (...ks) => Number(ks.some((k) => keys.has(k)));
      line.advance(
        dt,
        touchDevice ? control : press('KeyD', 'ArrowRight') - press('KeyA', 'ArrowLeft'),
        s.plants,
      );
      if (line.state === 'miss') finish('miss');
      else if (line.state === 'result') {
        line.tape.score = line.score;
        record = !bests[id] || line.score > bests[id].score;
        if (record) {
          bests[id] = line.tape;
          try {
            localStorage.setItem(memory(id), JSON.stringify(line.tape));
          } catch {}
        }
        finish('result');
      } else rideHud();
    }
    const f =
      mode === 'replay'
        ? onReplay(dt)
        : mode === 'result'
          ? frameAt(line.tape, line.tape.results.reduce((a, b) => (a.pts > b.pts ? a : b)).apex)
          : line;
    const route = runs[id].route,
      d = f.d,
      ready = mode === 'ready';
    const x = 23 - d,
      z = pathAt(route, d);
    const deriv = pathAt(route, d + 0.5) - pathAt(route, d - 0.5);
    const smooth = 1 - Math.exp(-dt * 10);
    eye = mix(eye, goalEye, smooth);
    s.goofy = mode === 'replay' ? tape.goofy : localStance;
    const look = (ready ? 0.943 : f.look) * (1 - eye);
    const miss = mode === 'miss' && f.miss;
    if (miss) missTime += dt;
    const saved = f !== line ? (mode === 'replay' ? tape : line.tape).results[f.gate] : null;
    const caughtAt =
      f === line
        ? f.caughtAt
        : saved?.caughtAt == null || f.clock < saved.time
          ? null
          : f.t >= saved.caughtAt
            ? saved.caughtAt
            : Infinity;
    const showRoute = mode !== 'replay' && !document.body.classList.contains('clean');
    // Live positions include the first thumb before the catch is sealed.
    // On tape both destinations are known, with separate plant weights.
    if (f !== line) s.placement = f.placement;
    else if (caughtAt == null) s.placement = null;
    Object.assign(s, {
      x,
      z,
      dist: d,
      idx: f.idx,
      t: miss ? Math.min(1.14, f.t + missTime * 0.72) : f.t,
      caughtAt,
      replayPlants: f === line ? null : f.plants,
      reverse: !!f.reverse,
      settle: 0,
      push: 0,
      miss,
      heading: Math.atan(deriv),
      steer: clamp(deriv * 2, -1, 1),
      idle: idle + f.clock,
      look,
      zoom,
      yaw: turn + (ready ? 0.024 * Math.sin(idle * 0.45) : 0),
      line: {
        route,
        d,
        clock: f.clock,
        gate: f.gate,
        speed: line.speed,
        height: f.height,
        impact: f.impact,
        tilt: f.tilt,
        lean: f.lean,
        balancing: mode === 'ride' && line.phase === 'balance',
        manual: f.manual,
        grind: f.grind,
        popLift: f.popLift,
        visibleMarks: showRoute,
        feetOnly: mode === 'replay' && forced,
        boost: ready ? -7 : 2 + f.scale * 2,
      },
    });
    const moving = mode === 'ride' || (mode === 'replay' && playing);
    rolling(moving ? line.speed : 0, (f.t > 0.41 && f.t < 0.96) || (!f.grind && f.height > 0.05), {
      x,
      z,
      carve: s.steer,
      grind: f.grind === 1 ? 'rail' : f.grind === 2 ? 'box' : false,
      night: s.style >= 2,
      slow: f.scale * (mode === 'replay' ? rate : 1),
      paused: !ready && !moving,
    });
  }
  function pin(view) {
    const o = line.obstacle;
    if (!o || mode !== 'ride' || (s.fisheye ? o.start - line.d < 2.25 : s.look < 0.8) || line.phase !== 'pop') {
      show('spotPin', false);
      return;
    }
    const [x, y, visible] = view.screen(o.x, o.height + 0.06, o.z);
    const inFrame = !s.fisheye || (x > 6 && x < innerWidth - 6);
    show('spotPin', visible && inFrame && y > 100 && y < innerHeight * 0.8);
    $('spotPin').classList.toggle('below', s.fisheye && y < 162 && innerHeight < 500);
    // Move just the caption inward. Its pin stays on the obstacle.
    $('pinLabel').style.transform = s.fisheye
      ? `translateX(clamp(calc(50% - ${x-9}px), 0px, calc(-50% + ${innerWidth-x-9}px)))` : '';
    $('spotPin').style.translate = x + 'px ' + y + 'px';
    set('pinLabel', pad(line.gate + 1) + '  /  ' + names[o.kind]);
  }
  return {
    update,
    pin,
    key,
    pause,
    boardPhase,
    load(amount) {
      if (boardPhase() !== 'setup' && !(amount === 0 && mode === 'ride' && line.phase === 'pop')) return;
      line.load(amount);
      s.t = line.t;
    },
    launch(index) {
      if (boardPhase() !== 'setup' || !Number.isInteger(index) || !tricks[index]) return false;
      return playInput(index);
    },
    catchBoard(placement) {
      return boardPhase() === 'air' && playInput(placement);
    },
    enter() {
      localStance = s.goofy;
      isActive = true;
      show('runHUD', true);
      document.body.classList.add('inRun');
      next(id, false);
      update(0);
    },
    leave() {
      isActive = false;
      show('runHUD', false);
      s.line = null;
      s.caughtAt = null;
      s.replayPlants = null;
      s.placement = null;
      s.miss = false;
      s.goofy = localStance;
      document.body.classList.remove('inRun');
      keys.clear();
    },
    blur() {
      if (isActive && mode === 'ride') pause();
      if (mode === 'replay') playing = false;
    },
    pointer(e) {
      if (mode === 'ride') {
        if (line.phase === 'pop' || line.phase === 'catch') {
          if (!touchDevice && e.pointerType === 'mouse') action();
        } else if (!touchDevice && line.phase === 'balance' && e.pointerType === 'mouse') {
          const k = e.clientX < innerWidth / 2 ? 'KeyA' : 'KeyD';
          keys.add(k);
          e.target.setPointerCapture(e.pointerId);
        }
        return;
      }
      if (mode === 'replay' || mode === 'ready') {
        drag = [e.clientX, e.clientY, turn, goalEye];
        e.target.setPointerCapture(e.pointerId);
      }
    },
    move(e) {
      if (drag && isActive) {
        turn = clamp(drag[2] + ((e.clientX - drag[0]) * 3) / innerWidth, -1.72, 1.72);
        goalEye = clamp(drag[3] + ((e.clientY - drag[1]) * 1.8) / innerHeight);
      }
    },
    release() {
      drag = null;
      keys.delete('KeyA');
      keys.delete('KeyD');
    },
    wheel(d) {
      zoom = clamp(zoom * Math.exp(-d * 0.001), 0.78, 1.42);
    },
  };
}
