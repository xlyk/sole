import { createFlight, updateImpulse, advanceFlight, checkFoot, releaseFoot, secureFlight, missFlight } from './flight.js';
import { recognize, missAdvice, rotationText, trickName } from './recognition.js';
import { createChallenge } from './challenge.js';
import { correction, cleanerCatch, landingFeedback, nollieTip } from './coach.js';
import { installTuning } from './tuning.js';
import { boardControls, catchAdvice, touchDevice, moveHint } from './thumbs.js';
import { flickReach, scoopReach } from './gesture.js';
import { fullscreenControls, landscapeFullscreen, requireLandscape } from './orientation.js';
import { artPreview } from './deck.js';
import { tracer } from './trace.js';
import { streetController } from './street.js';
import * as T from 'three';
import { createView } from './view.js';
import {
  tricks,
  times,
  END,
  pose,
  clamp,
  smooth,
  mix,
  demoContacts,
  catchGrade,
  catchEnd,
} from './motion.js';
import { icon } from './icons.js';
import { enable, sound, rolling, orientSound } from './audio.js';
const $ = (id) => document.getElementById(id),
  el = (id, tag) => $(id).querySelector(tag);
const show = (id, y = true) => $(id).toggleAttribute('hidden', !y);
const set = (id, txt) => {
  if ($(id).textContent !== String(txt)) $(id).textContent = txt;
};
const press = (id, y) => $(id).setAttribute('aria-pressed', y);
const keys = new Set(),
  fpsLimits = [30, 60, 120],
  rates = [0.1, 0.25, 0.5, 1];
const state = {
  idx: 0,
  flight: null,
  free: true,
  traceFoot: 'back',
  style: 0,
  quality: 0,
  fps: 60,
  fisheye: false,
  t: 0,
  goofy: false,
  push: 0,
  settle: 0,
  miss: false,
  dist: 0,
  heading: 0,
  x: 8,
  z: 0,
  steer: 0,
  idle: 0,
  look: 0,
  yaw: 0,
  zoom: 1,
  reverse: false,
};
const s = state;
// The current pose can be a recorded trick. Keep the player's preference
// separate so a replay or a change mid-line never switches the loaded foot.
const nollieKey = 'sole-pier07-nollie';
let useNollie = false;
try { useNollie = localStorage.getItem(nollieKey) === '1'; } catch {}
s.nollie = useNollie;
s.traceFoot = useNollie ? 'front' : 'back';
const nosePop = () => useNollie;
document.body.classList.toggle('touch', touchDevice);
// The chosen drill remains independent of the measured rotation throughout
// the attempt. idx is also the demo to study when free skating.
let freePractice = true, landed = null, pendingPoints = 0;
let called = null,
  study = false;
function watch(enabled) {
  study = enabled;
  title();
  document.body.classList.toggle('study', enabled);
  show('rideAgain', enabled && touchDevice);
}
let view,
  rate = touchDevice ? 0.5 : 0.25,
  playing = false,
  loop = false,
  challenge = false,
  guides = false,
  fx = true;
let score = 0,
  line = 0,
  record = 0,
  grade = '',
  result = '',
  roundDone = false;
let look = 0,
  turn = 0,
  zoom = 1,
  v = 0,
  wait = 0,
  phase = -1,
  callout,
  drag;
let prevTime = 0,
  nextFrame = 0,
  lastPath = '';
let pathData = [],
  stroke = null,
  swipe = null;
const pad = (n) => ('0' + n).slice(-2);
const active = () => tricks[s.idx];
const label = (id, text) => {
  let node = el(id, 'span');
  if (node.textContent !== text) node.textContent = text;
};
function say(text, duration = 1500) {
  clearTimeout(callout);
  set('toast', text);
  show('toast');
  callout = setTimeout(() => show('toast', false), duration);
}
const popTriggers = { visuals: 'graphics', trickList: 'choose' };
function closePops() {
  for (const [id, trigger] of Object.entries(popTriggers)) {
    show(id, false);
    $(trigger).setAttribute('aria-expanded', 'false');
  }
}
function menu(id) {
  const open = $(id).hidden;
  closePops();
  if (open) {
    show(id);
    $(id).scrollTop = 0;
    $(popTriggers[id]).setAttribute('aria-expanded', 'true');
  }
}
function command(id, fn) {
  $(id).addEventListener('click', (e) => {
    e.currentTarget.blur();
    fn();
  });
}
function playButton(title, glyph) {
  if ($('play').dataset.what === title) return;
  $('play').dataset.what = title;
  $('play').setAttribute('aria-label', title === 'Watch' && touchDevice ? 'Watch demo' : title);
  label('play', title);
  icon(el('play', 'i'), glyph);
}
if (__LIVE_TUNING__) installTuning($('settingsPanel'));
const icons = document.querySelectorAll('[data-icon]');
for (const node of icons) icon(node, node.dataset.icon);
fullscreenControls(icon);
function makeMenu(id, items, onSelect) {
  items.forEach((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    const key = document.createElement('kbd');
    key.textContent = i;
    if (id === 'trickList' && i) b.append(key);
    b.onclick = () => {
      onSelect(i);
      closePops();
    };
    $(id).append(b);
  });
}
function markSelected(id, index) {
  [...$(id).children].forEach((b, i) => {
    b.classList.toggle('active', i === index);
    b.setAttribute('aria-pressed', i === index);
  });
}
makeMenu(
  'trickList',
  ['Free skate', ...tricks.map((tr) => trickName(tr.name, useNollie))],
  (i) => select(i - 1, i === 0),
);
makeMenu(
  'rates',
  rates.map((x) => x + '×'),
  (i) => speed(rates[i]),
);
const fpsKey = 'sole-pier07-fps';
try {
  const saved = Number(localStorage.getItem(fpsKey));
  if (fpsLimits.includes(saved)) s.fps = saved;
} catch {}
makeMenu('fpsLimit', fpsLimits, (i) => {
  s.fps = fpsLimits[i];
  markSelected('fpsLimit', i);
  try { localStorage.setItem(fpsKey, String(s.fps)); } catch {}
});
markSelected('fpsLimit', fpsLimits.indexOf(s.fps));
const prints = ['Original', 'Breakwater', 'Wild Lot', 'Free Flight'];
for (const [i, name] of prints.entries()) {
  const b = document.createElement('button');
  b.title = name;
  b.setAttribute('aria-label', name);
  b.append(artPreview(i));
  $('prints').append(b);
}
function visualSetting(id, index) {
  if (id === 'prints') set('printName', 'Deck  /  ' + prints[index]);
  const key = id === 'prints' ? 'art' : id === 'skies' ? 'style' : 'quality';
  s[key] = index;
  markSelected(id, index);
  try {
    localStorage.setItem('sole-pier07-' + key, String(index));
  } catch {}
}
for (const id of ['skies', 'detail', 'prints']) {
  const key = id === 'prints' ? 'art' : id === 'skies' ? 'style' : 'quality';
  let selected = id === 'prints' ? 1 : 0;
  try {
    const n = Number(localStorage.getItem('sole-pier07-' + key) ?? selected);
    if (Number.isInteger(n) && n >= 0 && n < $(id).children.length) selected = n;
  } catch {}
  visualSetting(id, selected);
  [...$(id).children].forEach((b, i) => {
    b.onclick = () => {
      visualSetting(id, i);
      b.blur();
    };
  });
}
let inRun = false,
  practiceSnapshot = null,
  drawMode = false,
  pencil;
const lensKey = 'sole-pier07-fisheye';
try {
  s.fisheye = localStorage.getItem(lensKey) === '1';
} catch {}
press('fisheye', s.fisheye);
function toggleFisheye() {
  s.fisheye = !s.fisheye;
  press('fisheye', s.fisheye);
  try {
    localStorage.setItem(lensKey, s.fisheye ? '1' : '0');
  } catch {}
  // Trace samples the shoe's screen position in advance. Refresh it for the new lens.
  if (drawMode) pencil.reset();
  else if (s.fisheye) {
    // A raised gaze disables thumb input. Street controls its own gaze.
    const camera = inRun ? practiceSnapshot : s;
    look = turn = camera.look = camera.yaw = 0;
    zoom = camera.zoom = 1;
  }
  if (!inRun && !study && !playing && !drawMode) hud();
}
const vibrate = landingFeedback();
const lessonKey = 'sole-pier07-lesson';
let lesson = '', offer = true, feedback = null;
try { offer = localStorage.getItem(lessonKey) !== '1'; } catch {}

function lessonButtons() {
  const available = touchDevice && !inRun && !challenge && !study && !drawMode;
  document.body.classList.toggle('lesson', !!lesson && available);
  show('lesson', available && (lesson || (offer && !playing && !thumbs.active())));
  set('lesson', lesson ? 'Skip lesson' : s.nollie ? 'First nollie' : 'First ollie');
}
function clearNote() {
  feedback = null;
  document.body.classList.remove('feedback');
}
// Offer the movement once on entry. A replay is a visual hint only,
// so a real touch can take over without a reset or synthetic input.
const swipes = {
  firstVisit: true, start: null, elapsed: -1, limited: false,
  fit(limited) {
    if (limited === this.limited) return;
    this.limited = limited;
    hud();
  },
};
function canShowSwipes() {
  return touchDevice && s.free && !inRun && !challenge && !drawMode && !study && !playing && !thumbs.active();
}
function showSwipes(enabled) {
  if (enabled === (swipes.elapsed >= 0)) return;
  if (enabled) {
    if (!flickReach || !scoopReach) return say('Raise both sliders in Sensitivity to try these moves.');
    clearNote();
    swipes.limited = false;
    guideSpaceDirty = true;
  }
  swipes.start = null;
  swipes.elapsed = enabled ? 0 : -1;
  show('swipeDemo', enabled);
  press('showSwipes', enabled);
  label('showSwipes', enabled ? 'Hide swipes' : 'Show swipes');
  hud();
}
let beforeLesson;
function leaveLesson() {
  if (!lesson) return;
  lesson = '';
  freePractice = beforeLesson.free;
  s.idx = beforeLesson.idx;
}
function startLesson() {
  if (inRun || challenge || called !== null || thumbs.active()) return;
  $('settingsPanel').close();
  if (!$('modeMenu').hidden) chooseMode('practice');
  if (drawMode) drawFoot();
  if (guides) toggleGuides();
  if (loop) toggleLoop();
  reset();
  if (!lesson) beforeLesson = { free: freePractice, idx: s.idx };
  freePractice = false;
  lesson = 'guided';
  offer = false;
  try { localStorage.setItem(lessonKey, '1'); } catch {}
  s.idx = 4;
  look = turn = v = 0;
  zoom = 1;
  refresh();
}
function drawFoot() {
  if (challenge || inRun || !pencil || thumbs.active() || called !== null) return;
  if (!drawMode && guides) toggleGuides();
  if (loop) toggleLoop();
  reset();
  v = 0;
  s.steer = 0;
  keys.clear();
  lesson = '';
  drawMode = !drawMode;
  look = turn = s.yaw = s.look = 0;
  zoom = s.zoom = drawMode ? 0.86 : 1;
  if (drawMode) s.idle = 0;
  document.body.classList.toggle('drawing', drawMode);
  document.body.classList.remove('street');
  label('eye', 'Look up');
  press('drawFoot', drawMode);
  show('trackInstructions', drawMode);
  show('paths', drawMode);
  show('toast', false);
  pencil.reset();
  title();
  hud();
}
const race = streetController({
  s, keys, visualSetting, closePops, trickRate: () => rate, onLand: vibrate, nosePop,
  catchInterrupted: () => thumbs.issue() === 'cancelled',
  catchHint: (flight, full) => {
    const note = diagnoseMiss(flight);
    return full ? note.label + ' · ' + note.tip : note.tip;
  },
});
// Keep guide arrows between the cue and the phone's gesture bar. Read
// layout on changes only. A resize can precede the observer by one frame.
const guideSpace = { top: 0, bottom: Infinity };
let guideSpaceDirty = true;
function measureGuideSpace() {
  const style = getComputedStyle($('hud'));
  guideSpace.top = Math.max($('rideCue').getBoundingClientRect().bottom,
    $('coach').getBoundingClientRect().bottom) + 10;
  guideSpace.bottom = innerHeight - parseFloat(style.paddingBottom) - 6;
  if (swipes.elapsed >= 0) {
    guideSpace.left = parseFloat(style.paddingLeft);
    guideSpace.right = innerWidth - parseFloat(style.paddingRight);
    guideSpace.buttons = ['picker', 'stance', 'play'].map(id => $(id).getBoundingClientRect());
    guideSpace.footer = Math.min(...guideSpace.buttons.map(button => button.top)) - 1;
  }
  guideSpaceDirty = false;
}
const observeSpace = new ResizeObserver(measureGuideSpace);
for (const id of ['hud', 'rideCue', 'coach']) observeSpace.observe($(id));
const thumbs = boardControls(s, {
  guideSpace,
  swipes,
  phase() {
    if (inRun) return race.boardPhase();
    if (drawMode || study || s.push || s.look > 0.14 || (guides && touchDevice)) return '';
    if (playing && s.caughtAt === Infinity && !result) return 'air';
    if (!playing && !roundDone && (s.t === 0 || thumbs.active())) return 'setup';
    return '';
  },
  street: () => inRun,
  assisted: () => lesson === 'guided' && landed?.idx === 4,
  prepare() {
    drag = null;
    show('toast', false);
    if (inRun) return;
    clearNote();
    if (guides) toggleGuides();
    document.body.classList.add('live');
    hud();
  },
  load(amount) {
    if (inRun) return race.load(amount);
    if (playing) return;
    s.t = 0.226 * amount;
    document.body.classList.toggle('live', amount > 0);
    phase = -1;
    hud();
  },
  launch(input) {
    if (inRun) return race.launch(input);
    called = s.idx;
    s.flight = createFlight(input, s.t);
    begin(true);
    hud();
  },
  impulse(input) {
    if (inRun) return race.impulse(input);
    if (s.flight) updateImpulse(s.flight, input);
  },
  plant(foot) {
    if (inRun) return race.plant(foot);
    if (s.flight && checkFoot(s.flight)) {
      sound(foot === 'front' ? 'plantFront' : 'plantBack');
      return true;
    }
    return false;
  },
  unplant() {
    if (inRun) return race.unplant();
    if (s.flight) releaseFoot(s.flight);
  },
  catchBoard(placement) {
    if (inRun) return race.catchBoard(placement);
    return catchNow(placement);
  },
  hint: (msg) => {
    if (!inRun) say(msg, 1200);
  },
});
const sets = createChallenge({
  tricks, sound, exit: openModes, pause: suspend, resume: schedule, nosePop,
  canOpen: () => !thumbs.active() && !playing && called === null,
  start(idx) {
    reset();
    score = line = 0;
    s.idx = idx;
    refresh();
    schedule();
  },
});
function enterStreet() {
  lesson = '';
  if (inRun) return;
  if (drawMode) drawFoot();
  closePops();
  if (challenge) mode(false);
  if (loop) toggleLoop();
  if (guides) toggleGuides();
  reset();
  keys.clear();
  v = 0;
  practiceSnapshot = { ...s };
  inRun = true;
  s.free = false;
  lessonButtons();
  show('studyCues', false);
  document.body.classList.remove('street');
  race.enter();
}
function leaveStreet() {
  if (!inRun) return;
  thumbs.cancel();
  inRun = false;
  race.leave();
  const { style, quality, fps, goofy, art, fisheye } = s;
  Object.assign(s, practiceSnapshot, { style, quality, fps, goofy, art, fisheye, line: null, nollie: useNollie });
  s.traceFoot = useNollie ? 'front' : 'back';
  refresh();
}
let saving = false;
async function photo() {
  if (!view || saving) return;
  saving = true;
  closePops();
  try {
    const filename =
      'SOLE-' + trickName(active().name, s.nollie).replaceAll(' ', '-') + '-' + String(Math.round(s.t * 1000)) + 'ms.png';
    const blob = await view.photo(s);
    if (!blob) throw new Error('Image could not be encoded.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) {
    say('Unable to save photo on this device.');
  } finally {
    saving = false;
  }
}
function speed(n) {
  if ((challenge || called !== null) && playing) return;
  rate = n;
  markSelected('rates', rates.indexOf(n));
}
function stages() {
  const tr = active();
  const names = [
    'Setup',
    'Load',
    'Pop',
    tr.move,
    tr.roll ? 'Flip' : tr.spin ? 'Spin' : 'Level',
    'Catch',
    'Land',
  ];
  const anchors = [0, 0.223, 0.384, 0.481, 0.638, 0.817, 1.014];
  $('markers').replaceChildren();
  $('labels').replaceChildren();
  // Each phase button freezes a representative pose.
  for (let i = 0; i < names.length; i++) {
    const p = (anchors[i] * 100) / END;
    const m = document.createElement('b');
    m.style.left = p + '%';
    $('markers').append(m);
    const btn = document.createElement('button');
    btn.textContent = names[i];
    btn.style.left = p + '%';
    btn.onclick = () => {
      seek(anchors[i]);
      btn.blur();
    };
    $('labels').append(btn);
  }
}
function select(n, free = false) {
  if (challenge || called !== null) return;
  if (drawMode) pencil.reset();
  reset();
  lesson = '';
  freePractice = free;
  if (free && drawMode) drawFoot();
  if (free && guides) toggleGuides();
  s.traceFoot = s.nollie ? 'front' : 'back';
  s.idx = free ? 0 : (n + tricks.length) % tricks.length;
  refresh();
}
function title() {
  const free = s.free && !study && !drawMode;
  placePrompts();
  const name = landed?.name || (free ? 'Free skate' : trickName(active().name, s.nollie));
  set('name', name);
  set('trickCount', free ? '' : challenge ? '/ 05' : '/ 08');
  $('choose').classList.toggle('long', name.length > 12);
  $('hud').classList.toggle('hasGuide', !free);
  set('counter', free ? 'Open' : pad(challenge ? Math.min(line + 1, 5) : s.idx + 1));
  markSelected('trickList', free ? 0 : s.idx + 1);
}
function refresh() {
  thumbs.invalidate();
  guideSpaceDirty = true;
  s.free = freePractice && !challenge && !inRun;
  title();
  phase = -1;
  $('stance').firstChild.nodeValue = s.goofy ? 'Goofy' : 'Regular';
  stages();
  hud();
}
const numberFormat = new Intl.NumberFormat('en-US');
let shownLine = -1, shownRecord = -1, shownScore = -1;
function challengeScore() {
  if (score !== shownScore) {
    set('points', numberFormat.format(score) + ' pts');
    if (score > shownScore && shownScore >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('points').animate([{ transform:'scale(1.16)', color:'#ddff47' }, { transform:'none', color:'white' }],
        { duration: 290, easing:'ease-out' });
    shownScore = score;
  }
  if (shownLine !== line) {
    set('goal', line >= 5 ? 'Line complete' : line + ' of 5 landed');
    shownLine = line;
    [...$('chain').children].forEach((pip, i) => pip.classList.toggle('lit', i < line));
  }
  if (shownRecord !== record) {
    set('streak', '  ·  Best ' + numberFormat.format(record));
    shownRecord = record;
  }
}
function diagnoseMiss(flight = s.flight) {
  const issue = thumbs.issue();
  if (issue === 'late' || !issue) return missAdvice(flight, s.nollie);
  const note = catchAdvice(issue, s.placement);
  if (flight && issue !== 'cancelled') note.angles = rotationText(flight.spin, flight.roll);
  return note;
}
const wrongCall = () => !!landed && !s.free && called !== landed.idx;
function advice() {
  if (s.miss) return feedback?.tip || 'Lift and catch when the grip returns.';
  if (wrongCall()) {
    const hint = correction(tricks[called], landed, s.flight);
    return challenge ? 'Called ' + trickName(tricks[called].name, s.nollie) + '. ' + hint : hint;
  }
  if (lesson === 'guided') return 'Caught. Try again at your own speed without the pause.';
  if (lesson === 'solo') return s.nollie ? 'Nollie landed. Now change just the rear stroke.' : 'Ollie landed. Now change just the front stroke.';
  if (grade === 'Sketchy' || grade === 'Solid') return cleanerCatch(s.placement);
  if (line === 5) return 'Five landed in a row.';
  if (landed && !challenge) return landed.detail;
  if (challenge && roundDone) return 'Next up, ' + sets.nextName().toLowerCase() + '.';
  return 'Feet over the bolts. Soften your knees as you land.';
}
function hud() {
  lessonButtons();
  show('showSwipes', canShowSwipes());
  const i = times.findLastIndex((time) => time <= s.t);
  const tr = active();
  if (i !== phase) {
    phase = i;
    const txt = s.nollie ? nollieTip(tr, i, s.goofy) : tr.tips[i]
      .replaceAll('{front}', s.goofy ? 'right' : 'left')
      .replaceAll('{back}', s.goofy ? 'left' : 'right');
    set('tip', txt);
    set('phase', $('labels').children[i].textContent);
    [...$('labels').children].forEach((e, n) => e.classList.toggle('on', i === n));
    [...$('markers').children].forEach((e, n) => e.classList.toggle('on', n <= i));
  }
  if (!challenge && !drawMode && (!touchDevice || study))
    $('timeline').style.setProperty('--at', (s.t / END) * 100 + '%');
  const milliseconds = Math.round(s.t * 1000);
  if ($('seek').valueAsNumber !== milliseconds) $('seek').value = milliseconds;
  if (challenge) challengeScore();
  // The landing result already includes the trick name.
  $('rideCue').classList.toggle('hasResult', !!result);
  const live = called !== null;
  const measurement = s.miss || !live ? feedback?.angles : '';
  show('measured', !!measurement && !study && !drawMode);
  if (measurement) set('measured', measurement);
  if (challenge || live || (touchDevice && !drawMode && !study)) {
    const failed = s.miss || (challenge && wrongCall());
    if (roundDone || (playing && result)) {
      set('phase', result);
      set('tip', advice());
      playButton(
        roundDone ? (failed ? 'Retry' : line === 5 ? 'New line' : 'Next') : 'Landing',
        roundDone ? 'replay' : 'check',
      );
    } else if (playing) {
      const ready = s.flight?.ready;
      const lift = live && thumbs.launchHeld();
      set('phase', !live ? 'Watch the grip' : lift ? 'Lift both thumbs' : ready ? 'Catch' : 'Watch the grip');
      set('tip', lift ? 'Release the board before you reach for the catch.' :
        s.flight?.checked ? 'Keep contact. Plant the other thumb now.' :
        ready ? (challenge ? 'One thumb on each half.' : 'Catch both halves or wait for another turn.') :
        'Wait for the grip to face up.');
      playButton('Catch', 'target');
    } else {
      set('phase', touchDevice ? (thumbs.active() ? 'Load' : 'Two thumbs') : 'Catch challenge');
      set('tip', touchDevice
        ? moveHint(tr, s.nollie)
        : 'Pop with Space. Tap Space when the grip faces up.');
      if (s.free) {
        set('phase', thumbs.active() ? 'Pop and release' : 'Two thumbs');
        set('tip', s.nollie ? 'Snap the nose. Flick with your rear thumb, lift and catch.' :
          'Snap the tail. Flick off an edge, lift and catch.');
      }
      if (swipes.elapsed >= 0) {
        set('phase', 'Flick + scoop');
        set('tip', swipes.limited ? 'Raise sensitivity to fit both swipes on screen.' :
          'Move both thumbs together. Lift, then catch.');
      } else if (feedback && !thumbs.active()) {
        set('phase', feedback.label);
        set('tip', feedback.tip);
      } else if (lesson) {
        const guided = lesson === 'guided';
        const base = s.nollie ? 'nollie' : 'ollie';
        set('phase', guided ? '1 / 3 · Guided ' + base : lesson === 'solo' ? '2 / 3 · Your ' + base : '3 / 3 · ' + trickName('Kickflip', s.nollie));
        set('tip', guided ? (s.nollie ? 'Snap the nose and slide to the tail.' : 'Snap the tail and slide to the nose.') + ' Lift both thumbs. We’ll pause for the catch.' :
          lesson === 'solo' ? 'Same strokes, no pause. Lift and catch as the grip lights up.' :
          s.nollie ? 'Same nose snap. Flick your rear thumb off the heel edge.' :
          'Same tail snap. Flick your front thumb off the heel edge.');
      }
      const compact = s.fisheye && !s.free;
      playButton(challenge ? 'Pop' : touchDevice && !compact ? 'Watch demo' : 'Watch', 'play');
    }
  } else {
    if (playing) playButton('Pause', 'pause');
    else if (s.t >= END) playButton('Replay', 'replay');
    else playButton(s.t ? 'Resume' : 'Watch', 'play');
  }
}
function reset() {
  showSwipes(false);
  clearNote();
  thumbs.cancel();
  s.flight = landed = null;
  pendingPoints = 0;
  document.body.classList.remove('live');
  called = null;
  watch(false);
  s.caughtAt = null;
  thumbs.clearCatch();
  playing = false;
  s.t = 0;
  s.push = s.settle = wait = 0;
  s.miss = false;
  result = grade = '';
  roundDone = false;
  phase = -1;
}
function home() {
  reset();
  s.x = 8;
  s.z = 0;
  s.heading = 0;
  s.reverse = false;
  s.dist = 0;
  s.steer = 0;
  v = 0;
  look = turn = 0;
  zoom = 1;
  if (challenge) {
    s.idx = sets.retry();
    score = 0;
    line = 0;
  }
  refresh();
  say('Back at Pier 07');
}
function mode(isGame) {
  if (drawMode) drawFoot();
  leaveStreet();
  if (challenge === isGame) return;
  if (loop) toggleLoop();
  if (guides) toggleGuides();
  reset();
  challenge = isGame;
  lesson = '';
  if (challenge) s.idx = sets.enter(s.idx);
  else sets.leave();
  score = line = 0;
  document.body.classList.toggle('challenge', challenge);
  show('readout', challenge);
  $('choose').disabled = challenge;
  $('choose').style.opacity = '1';
  if (challenge && touchDevice) {
    look = turn = 0;
    zoom = 1;
  }
  refresh();
}
function seek(t) {
  if (challenge || called !== null || thumbs.active()) return;
  if (touchDevice) watch(true);
  playing = false;
  wait = s.push = s.settle = 0;
  s.t = clamp(t, 0, END);
  hud();
}
function begin(manual = false) {
  show('impact', false);
  if (manual) document.body.classList.add('live');
  else if (touchDevice && !challenge) watch(true);
  s.caughtAt = challenge || manual ? Infinity : null;
  s.push = 0;
  s.settle = 0;
  s.miss = false;
  phase = -1;
  result = '';
  grade = '';
  roundDone = false;
  // A fast two-thumb flick can arrive before the crouch is complete.
  // Start from the actual pose and move through the remaining compression.
  if (!manual) s.t = 0;
  pendingPoints = 0;
  playing = true;
  wait = 0;
  if (look > 0.05) {
    look = 0;
    turn = 0;
    zoom = 1;
  }
  hud();
}
function catchNow(placement) {
  const f = s.flight;
  if (result || !placement || !f || !secureFlight(f)) return false;
  s.caughtAt = s.t;
  landed = recognize(f, s.nollie);
  const scored = catchGrade(placement.error, 0.805 + 0.085 * f.timing);
  grade = scored.label;
  if (lesson === 'guided' && landed.idx === 4) grade = 'Guided';
  result = grade === 'Guided' ? grade : landed.name + ' · ' + grade;
  if (challenge) {
    if (wrongCall()) result = 'Landed ' + landed.name + ' · ' + grade;
    else pendingPoints = Math.round(mix(60, 250, scored.quality) * (1 + line * 0.25) * (0.5 + rate));
  }
  sound(placement.last === 'front' ? 'catchFront' : 'catchBack');
  title();
  hud();
  return true;
}
function timeoutFlight() {
  feedback = diagnoseMiss();
  result = feedback.label;
  s.miss = 'late';
  missFlight(s.flight);
}
// Confirm only on wheel contact. Keep the board clear throughout the catch.
let stampTimer;
function stampLanding() {
  const stamp = $('impact');
  el('impact', 'span').textContent = landed.detail;
  el('impact', 'small').textContent = landed.name;
  el('impact', 'b').textContent = grade || result.split('  ')[0];
  stamp.classList.toggle('rough', grade === 'Sketchy');
  show('impact');
  clearTimeout(stampTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches)
    stampTimer = setTimeout(() => show('impact', false), 750);
}
$('impact').addEventListener('animationend', e => {
  if (e.target === $('impact')) show('impact', false);
});
function nextAttempt() {
  // An interrupted contact leaves the ordered set, streak, and score untouched.
  if (s.miss && thumbs.issue() === 'cancelled') {
    const interrupted = catchAdvice('cancelled');
    reset();
    feedback = interrupted;
    document.body.classList.add('feedback');
    refresh();
    return;
  }
  if (landed && Math.abs(landed.spin) % 2) s.reverse = !s.reverse;
  const failed = s.miss || wrongCall();
  const note = failed || s.free || grade === 'Sketchy' || grade === 'Solid'
    ? { label: result, tip: advice(), angles: feedback?.angles } : null;
  let next;
  if (challenge) {
    next = sets.advance({ success: !failed, score, grade, result, goofy: s.goofy, nollie: s.nollie, rate, hint: advice() });
    if (next === null) return;
  }
  reset();
  if (challenge) s.idx = next;
  else if (lesson && !failed) {
    if (lesson === 'guided') lesson = 'solo';
    else if (lesson === 'solo') {
      lesson = 'flip';
      s.idx = 0;
    } else {
      leaveLesson();
      say(trickName('Kickflip', s.nollie) + ' landed  /  Lesson complete');
    }
  } else if (note) {
    feedback = note;
    document.body.classList.add('feedback');
  }
  refresh();
}
function play() {
  closePops();
  if (thumbs.active() || called !== null) return;
  if (challenge) {
    return;
  }
  if (playing) {
    playing = false;
    hud();
    return;
  }
  if (s.t === 0 || s.t >= END) begin();
  else {
    playing = true;
    hud();
  }
}
function toggleLoop() {
  if (challenge) return;
  loop = !loop;
  press('loop', loop);
  if (loop && !playing) play();
}
function toggleGuides() {
  if (!guides && (inRun || challenge || called !== null || thumbs.active())) return;
  if (drawMode) drawFoot();
  guides = !guides;
  press('guides', guides);
  if (guides) {
    if (touchDevice && !drawMode) {
      watch(true);
      phase = -1;
      hud();
    }
    look = turn = 0;
    zoom = 1;
    if (!$('settingsPanel').open) say('Lime • Front foot    /    White • Back foot', 2100);
  } else if (touchDevice && !playing && s.t === 0) {
    watch(false);
    phase = -1;
    hud();
  }
  show('paths', guides);
  lastPath = '';
}
function stance() {
  if (thumbs.active() || called !== null || (challenge && playing)) return;
  if (challenge) {
    line = score = 0;
  }
  s.goofy = !s.goofy;
  s.push = 0;
  turn = 0;
  if (challenge) { reset(); s.idx = sets.retry(); }
  clearNote();
  refresh();
}
function toggleEye() {
  const recenter = Math.abs(turn) > 0.05 || Math.abs(zoom - 1) > 0.05;
  look = look > 0.38 || recenter ? 0 : 1;
  turn = 0;
  zoom = 1;
}
function toggleFx() {
  fx = !fx;
  enable(fx);
  for (const id of ['sound', 'menuSound', 'audioSetting']) {
    press(id, fx);
    icon(el(id, 'i'), fx ? 'sound' : 'muted');
  }
}
async function fullscreen() {
  closePops();
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await landscapeFullscreen();
  } catch {
    if (!document.fullscreenElement) say('Use your browser’s full-screen control.');
  }
}
// One frame loop serves all three modes. A covered board has no running
// clock, input, wheel noise or render work. Resume on a fresh timestamp.
let session = '', queued = '', framePending = false;
const gate = $('deviceGate');
let regrip = false;
function covered() {
  return gate.open || sets.open || !session || !$('modeMenu').hidden || $('instructions').open ||
    $('settingsPanel').open || document.hidden;
}
function schedule() {
  if (!framePending && !covered()) {
    framePending = true;
    requestAnimationFrame(tick);
  }
}
function suspend() {
  showSwipes(false);
  prevTime = 0;
  thumbs.cancel();
  keys.clear();
  drag = stroke = null;
  race.release();
  pencil?.up();
  rolling(0, true);
}
function openModes() {
  suspend();
  closePops();
  show('toast', false);
  show('impact', false);
  $('hud').inert = true;
  document.body.classList.add('selecting');
  show('modeMenu');
  if (session) $(session).focus({ preventScroll: true });
}
// Keep the full curved strokes clear of the picker on short phones. Use
// one copy of each control and leave the Practice arrows in the footer.
let promptMode = '';
function placePrompts() {
  if (!touchDevice) return;
  const id = inRun ? 'street' : challenge ? 'challenge' : !drawMode && (!s.free || study) ? 'guide' : '';
  if (promptMode === id) return;
  if (promptMode === 'guide') $('picker').prepend($('choose'));
  if (promptMode === 'challenge') $('trickList').before($('picker'));
  if (promptMode === 'guide' || promptMode === 'challenge') $('trick').after($('coach'));
  if (promptMode === 'street') $('runEnd').before($('railRide'));
  document.body.classList.toggle('guiding', id === 'guide');
  if (id === 'guide') $('rideCue').append($('choose'), $('coach'));
  if (id === 'challenge') $('rideCue').append($('picker'), $('coach'));
  if (id === 'street') $('rideCue').append($('railRide'));
  promptMode = id;
}
function chooseMode(id) {
  if (queued) $(queued).classList.remove('pending');
  if (!$('load').hidden || gate.open) {
    queued = id;
    $(id).classList.add('pending');
    set('status', 'Loading ' + el(id, 'strong').textContent + '…');
    return;
  }
  queued = '';
  if (session !== id) {
    regrip = false;
    if (id === 'street') enterStreet();
    else if (session || id === 'challenge') mode(id === 'challenge');
    placePrompts();
    if (session) $(session).removeAttribute('aria-current');
    session = id;
    $(id).setAttribute('aria-current', 'true');
    label('changeMode', el(id, 'strong').textContent);
    $('changeMode').setAttribute('aria-label', 'Change mode, currently ' + el(id, 'strong').textContent);
  }
  show('modeMenu', false);
  document.body.classList.remove('selecting', 'clean');
  $('hud').inert = false;
  sound('button');
  prevTime = 0;
  schedule();
}
function popSettings() {
  press('nollie', useNollie);
  set('learnOllie', useNollie ? 'First nollie' : 'First ollie');
  set('popHint', $('nollie').disabled ? 'Finish the trick to switch ends.' :
    inRun && document.body.dataset.scene === 'ride' ? 'Applies to your next pop.' :
    useNollie ? 'Front foot pops. Rear foot flicks.' : 'Pop the nose with your front foot.');
}
function switchPop() {
  useNollie = !useNollie;
  try { localStorage.setItem(nollieKey, useNollie ? '1' : '0'); } catch {}
  popSettings();
  tricks.forEach((tr, i) => {
    $('trickList').children[i + 1].firstChild.nodeValue = trickName(tr.name, useNollie);
  });
  if (inRun) return; // Street latches the setting during the approach.
  s.nollie = useNollie;
  s.traceFoot = useNollie ? 'front' : 'back';
  clearNote();
  if (drawMode) pencil.reset();
  refresh();
}
function settings() {
  const replay = inRun && document.body.dataset.scene === 'replay';
  show('nollie', !replay);
  $('nollie').disabled = !inRun && called !== null;
  popSettings();
  const locked = (challenge || called !== null) && playing;
  const speedNow = inRun ? s.line?.speed : v;
  show('rollingSpeed', speedNow > 0.02);
  if (speedNow > 0.02) set('rollingSpeed', (speedNow * 3.6).toFixed(1) + ' km/h');
  show('replaySpeed', replay);
  show('speedSection', !replay);
  show('studySettings', !challenge && !inRun);
  $('learnOllie').disabled = called !== null;
  $('drawFoot').disabled = $('guides').disabled = called !== null;
  for (const b of $('rates').children) b.disabled = locked;
  set('rateHint', locked ? 'Finish this trick to change speed.' :
    inRun ? 'Applies to your next trick. Approach and balance stay the same.' :
    'Slow down the flip for more time to catch.');
  openPanel('settingsPanel');
}
function openPanel(id) {
  closePops();
  suspend();
  $(id).showModal();
  $(id).scrollTop = 0;
}
const topics = $('helpTopics').children;
function helpTopic(id) {
  for (const button of topics) {
    const target = button.getAttribute('aria-controls');
    button.setAttribute('aria-pressed', target === id);
    show(target, target === id);
    if (target === id) {
      el(target, 'div').scrollTop = 0;
      button.scrollIntoView({ block: 'nearest' });
    }
  }
}
for (const button of topics) {
  button.onclick = () => helpTopic(button.getAttribute('aria-controls'));
}
function help() {
  if ($('instructions').open) return $('instructions').close();
  openPanel('instructions');
  const mode = $('modeMenu').hidden ? session : '';
  helpTopic(mode === 'street' ? 'howStreet' : mode === 'challenge' ? 'howChallenge' :
    mode === 'practice' && (study || drawMode) ? 'howPractice' : 'howStart');
}
for (const id of ['settingsPanel', 'instructions']) {
  const panel = $(id);
  panel.addEventListener('close', () => {
    prevTime = 0;
    schedule();
  });
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      panel.close();
  });
}
for (const [id, f] of Object.entries({
  graphics: () => menu('visuals'),
  fisheye: toggleFisheye,
  photo,
  street: () => chooseMode('street'),
  practice: () => chooseMode('practice'),
  challenge: () => chooseMode('challenge'),
  changeMode: openModes,
  settings,
  nollie: switchPop,
  menuSettings: settings,
  settingsDone: () => $('settingsPanel').close(),
  menuSound: toggleFx,
  audioSetting: toggleFx,
  menuHelp: help,
  lesson: () => {
    if (!lesson) return startLesson();
    leaveLesson();
    reset();
    refresh();
  },
  learnOllie: startLesson,
  traceFoot: () => {
    s.traceFoot = s.traceFoot === 'front' ? 'back' : 'front';
    pencil.reset();
  },
  traceExit: drawFoot,
  play,
  rideAgain: () => {
    if (loop) toggleLoop();
    if (guides) toggleGuides();
    reset();
    refresh();
  },
  stance,
  prev: () => select(s.idx - 1),
  next: () => select(s.free && !study && !drawMode ? 0 : s.idx + 1),
  choose: () => menu('trickList'),
  showSwipes: () => showSwipes(swipes.elapsed < 0),
  loop: toggleLoop,
  eye: toggleEye,
  guides: toggleGuides,
  drawFoot,
  traceAgain: () => pencil.reset(),
  full: fullscreen,
  menuFull: fullscreen,
  sound: toggleFx,
  help,
  close: help,
}))
  command(id, f);
$('seek').oninput = (e) => seek(+e.target.value / 1000);
$('seek').onpointerdown = () => seek(s.t);
$('seek').onchange = (e) => e.target.blur();
window.addEventListener('pointerdown', e => {
  if (swipes.elapsed >= 0 && !e.target.closest('#showSwipes')) showSwipes(false);
  if (!gate.open && fx && !e.target.closest('#modeChoices')) enable(true);
}, { capture: true });
// Build the audio graph once the selection is committed. WebKit can cancel
// a tap if the first pointerdown stalls while audio buffers are allocated.
$('modeChoices').addEventListener('click', () => {
  if (!gate.open && fx) enable(true);
}, { capture: true });
window.addEventListener('keydown', () => showSwipes(false));
// Keep the backdrop in place through pointerup. Removing it on touch
// down lets the browser send a click to the button underneath it.
$('hud').addEventListener('click', (e) => {
  if (!e.target.closest('.pop,#choose,#graphics')) closePops();
});
// Short, already synthesized mechanical click for deliberate UI actions.
// Leave board contacts, demo controls and playback cues to the skating mix.
document.addEventListener('click', e => {
  if (fx && e.target.closest?.('#settingsDone,#settings,#menuSettings,#changeMode,#rates button,#fpsLimit button,#guides,#drawFoot,#traceExit,#prev,#next,#stance,#runStance,#courses button'))
    sound('button');
});
const canvas = $('ride');
canvas.onpointerdown = (e) => {
  if (covered()) return;
  document.body.classList.remove('clean');
  if (thumbs.down(e)) {
    if (regrip) schedule();
    return;
  }
  if (called !== null && e.pointerType === 'touch') return;
  if (inRun) return race.pointer(e);
  if (drawMode) {
    canvas.setPointerCapture(e.pointerId);
    return pencil.down(e);
  }
  canvas.setPointerCapture(e.pointerId);
  if (
    e.pointerType !== 'touch' &&
    swipe &&
    guides &&
    s.t === 0 &&
    !playing &&
    Math.hypot(e.clientX - swipe[0], e.clientY - swipe[1]) < Math.min(93, innerWidth * 0.11)
  ) {
    stroke = { start: [e.clientX, e.clientY], end: [e.clientX, e.clientY], line: swipe };
    return;
  }
  drag = [e.clientX, e.clientY, turn, look, e.pointerId];
};
canvas.onpointermove = (e) => {
  if (covered()) return;
  if (thumbs.move(e)) return;
  if (inRun) return race.move(e);
  if (drawMode) return pencil.move(e);
  if (stroke) {
    stroke.end = [e.clientX, e.clientY];
    return;
  }
  if (!drag || drag[4] !== e.pointerId) return;
  turn = clamp(drag[2] + ((e.clientX - drag[0]) * 3) / innerWidth, -1.78, 1.78);
  look = clamp(drag[3] + ((drag[1] - e.clientY) * 1.9) / innerHeight);
};
canvas.onpointerup = (e) => {
  if (covered()) return;
  if (regrip) schedule();
  if (thumbs.up(e)) return;
  if (!stroke) return;
  const [x, y, u, v] = stroke.line;
  const dx = e.clientX - stroke.start[0],
    dy = e.clientY - stroke.start[1],
    length = Math.hypot(dx, dy);
  stroke = null;
  const target = Math.hypot(u - x, v - y),
    alignment = (dx * (u - x) + dy * (v - y)) / (length * target);
  if (length >= Math.min(70, target * 0.48) && alignment > 0.81) {
    show('toast', false);
    begin();
  } else say('Follow the arrow from the ring', 1550);
};
canvas.onpointercancel = (e) => thumbs.up(e, true);
canvas.onlostpointercapture = (e) => {
  if (regrip) schedule();
  if (thumbs.up(e, true)) return;
  if (e.pointerType === 'touch' && !inRun && !drawMode && drag?.[4] !== e.pointerId) return;
  race.release();
  pencil?.up();
  drag = null;
  stroke = null;
};
canvas.ondblclick = (e) => {
  if (e.pointerType === 'touch' || touchDevice) return;
  if (!inRun && !drawMode) toggleEye();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  if (drawMode) return;
  if (inRun) return race.wheel(e.deltaY);
  zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0012), 0.75, 1.44);
};
function movementKey(key) {
  keys.add(key);
  if (key === 'KeyW' && !playing && s.t > 0 && s.t < END && !challenge) {
    reset();
    hud();
  }
  if (key === 'KeyW' && !s.push && !playing && s.t === 0) s.push = 0.001;
}
for (const e of document.querySelectorAll('[data-key]')) {
  e.onpointerdown = (ev) => {
    e.setPointerCapture(ev.pointerId);
    movementKey(e.dataset.key);
  };
  e.onlostpointercapture = () => keys.delete(e.dataset.key);
}
const acts = {
  Space: play,
  KeyQ: () => select(s.idx - 1),
  KeyE: () => select(s.idx + 1),
  KeyX: stance,
  KeyG: toggleGuides,
  KeyJ: drawFoot,
  KeyV: toggleEye,
  KeyB: () => {
    visualSetting('skies', (s.style + 1) % 4);
    say($('skies').children[s.style].textContent, 950);
  },
  KeyP: photo,
  KeyM: toggleFx,
  KeyF: fullscreen,
  Slash: help,
  KeyC: () => chooseMode(challenge ? 'practice' : 'challenge'),
  KeyH: () => document.body.classList.toggle('clean'),
  KeyT: () => speed(rates[(rates.indexOf(rate) + 1) % 4]),
  KeyL: toggleLoop,
  KeyR: () => {
    if (!challenge) begin();
  },
  Home: home,
  ArrowLeft: () => seek(s.t - 1 / 120),
  ArrowRight: () => seek(s.t + 1 / 120),
  ArrowUp: () => {
    look = 1;
    turn = 0;
  },
  ArrowDown: () => {
    look = turn = 0;
    zoom = 1;
  },
  Escape: () => {
    if (!$('visuals').hidden || !$('trickList').hidden) {
      closePops();
      return;
    }
    document.body.classList.remove('clean');
    if (challenge) {
      reset();
      s.idx = sets.retry();
      score = line = 0;
      refresh();
    } else seek(0);
  },
};
window.addEventListener('keydown', (e) => {
  if (gate.open || sets.open || e.metaKey || e.altKey || e.ctrlKey || $('instructions').open || $('settingsPanel').open) return;
  if (!$('modeMenu').hidden) {
    if (session && e.code === 'Escape') chooseMode(session);
    return;
  }
  const k = e.code;
  if (!view || !$('load').hidden) return;
  if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) return;
  if (fx && !e.repeat) enable(true);
  if (inRun) {
    if (['KeyA', 'KeyD', 'ArrowRight', 'ArrowLeft'].includes(k)) keys.add(k);
    if (e.repeat && !['ArrowLeft', 'ArrowRight'].includes(k)) {
      e.preventDefault();
      return;
    }
    if (race.key(k)) {
      if (k !== 'Tab') e.preventDefault();
      return;
    }
  }
  if (drawMode) {
    if (k === 'Escape') {
      e.preventDefault();
      drawFoot();
      return;
    }
    if (['Space', 'KeyR'].includes(k)) {
      e.preventDefault();
      pencil.reset();
      return;
    }
    if (
      [
        'KeyV',
        'Home',
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'KeyL',
      ].includes(k)
    )
      drawFoot();
  }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(k)) {
    if (!e.repeat) movementKey(k);
    e.preventDefault();
    return;
  }
  if (acts[k]) {
    e.preventDefault();
    if (e.repeat && !['ArrowLeft', 'ArrowRight'].includes(k)) return;
    acts[k]();
  } else if (/^Digit[1-8]$/.test(k) && !e.repeat) select(Number(k.at(-1)) - 1);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  if (gate.open) return;
  thumbs.cancel();
  if (inRun) race.blur();
  keys.clear();
  rolling(0, true);
});
window.addEventListener('resize', () => {
  thumbs.cancel();
  thumbs.invalidate();
  guideSpaceDirty = true;
  if (regrip) schedule();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else schedule();
});
function trace() {
  const visible = guides && s.look < 0.13 && !s.push && !document.body.classList.contains('clean');
  swipe = null;
  show('paths', visible);
  if (!visible) return;
  const name = s.idx + '-' + s.goofy + '-' + s.nollie;
  if (lastPath !== name) {
    const d = new T.Object3D(),
      a = new T.Object3D(),
      b = new T.Object3D();
    const front = [],
      back = [];
    // Trace actual points on the shoes, in the moving skater's coordinate frame.
    for (let i = 0; i <= 84; i++) {
      const t = 0.33 + i * 0.00625;
      pose(active(), t, d, a, b, { goofy: s.goofy, nollie: s.nollie });
      const at = (foot, where) =>
        new T.Vector3(0, 0.041, where).applyQuaternion(foot.quaternion).add(foot.position).toArray();
      const brush = active().roll === -1 ? 0.106 : -0.118;
      front.push(at(a, s.nollie ? -0.084 : brush));
      back.push(at(b, s.nollie ? brush : -0.084));
    }
    pathData = [front, back];
    lastPath = name;
  }
  let out = '';
  for (let i = 0; i < 2; i++) {
    const pts = pathData[i].map((pt) => view.project(pt));
    const p = clamp(Math.floor((s.t - 0.33) / 0.00625), 0, 84);
    const color = i ? '#fff' : '#ddff47';
    const u = pts[p],
      end = pts[84];
    if (s.t === 0 && !playing) {
      const focus = i === Number(!!active().spin !== s.nollie);
      if (!focus && (!active().spin || !active().roll)) continue;
      const [x, y] = pts[0],
        [tx, ty] = pts[37];

      if (focus) swipe = [x, y, tx, ty];
      const r = clamp(innerWidth * 0.015, 13, 22);
      // Show the outward stroke separately from the return to the bolts.
      const route = pts
        .slice(0, 38)
        .map((pt) => pt.map((n) => n.toFixed(1)).join(','))
        .join(' ');
      out +=
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline stroke="#10151099" stroke-width="7" points="' +
        route +
        '"/><polyline stroke="' +
        color +
        '" stroke-width="3" points="' +
        route +
        '"/>';
      const dir = Math.atan2(ty - pts[28][1], tx - pts[28][0]);
      out +=
        '<path transform="translate(' +
        tx +
        ',' +
        ty +
        ') rotate(' +
        (dir * 180) / Math.PI +
        ')" d="M-12 -8 L0 0 -12 8" stroke="' +
        color +
        '" stroke-width="4"/>';
      if (focus) {
        out +=
          '<circle id="flickRing" r="' +
          r +
          '" cx="' +
          x +
          '" cy="' +
          y +
          '" fill="#0a0d0a60" stroke="' +
          color +
          '" stroke-width="2.5"/>';
        const text = active().move.toUpperCase();
        const w = 61,
          offY = y - r - 15;
        out +=
          '<g transform="translate(' +
          x +
          ',' +
          offY +
          ')"><rect x="-' +
          w / 2 +
          '" y="-11" width="' +
          w +
          '" height="22" rx="5" fill="' +
          color +
          '"/><text fill="#141813" text-anchor="middle" font-family="DM,sans-serif" font-size="11" font-weight="850" letter-spacing=".9" y="4">' +
          text +
          '</text></g>';
      }
      out += '<circle cx="' + x + '" cy="' + y + '" r="5" fill="' + color + '"/></g>';
      continue;
    }
    const path = (list) => list.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    out +=
      '<g stroke-linecap="round" fill="none"><polyline stroke="#090b0cb0" stroke-width="5" points="' +
      path(pts) +
      '"/><polyline stroke="' +
      color +
      '" stroke-width="2" stroke-dasharray="3 6" points="' +
      path(pts) +
      '"/><polyline stroke="' +
      color +
      '" stroke-width="3" points="' +
      path(pts.slice(0, p + 1)) +
      '"/><circle fill="' +
      color +
      '" stroke="#101310" stroke-width="2" r="6" cx="' +
      u[0] +
      '" cy="' +
      u[1] +
      '"/><circle stroke="' +
      color +
      '" stroke-width="2" r="5" cx="' +
      end[0] +
      '" cy="' +
      end[1] +
      '"/></g>';
  }
  if (stroke)
    out +=
      '<line x1="' +
      stroke.start[0] +
      '" y1="' +
      stroke.start[1] +
      '" x2="' +
      stroke.end[0] +
      '" y2="' +
      stroke.end[1] +
      '" stroke="white" stroke-width="4" stroke-linecap="round"/>';
  $('paths').innerHTML = out;
}
function roll(dt, simRate) {
  const frozen = s.t > 0 && s.t < END && !playing && !thumbs.active();
  let sim = frozen ? 0 : dt * (playing ? simRate : 1);
  const k = keys.has('KeyW'),
    brake = keys.has('KeyS');
  if (k && (s.t === 0 || s.settle === 1) && !s.push && !playing && v < 5.6) s.push = 0.001;
  if (s.push > 0) {
    let last = s.push;
    s.push += sim / 0.83;
    if (s.push >= 0.31 && last < 0.31) sound('push');
    const boost = (smooth(s.push, 0.31, 0.696) - smooth(last, 0.31, 0.696)) * 2.23;
    v = Math.min(6.4, v + boost);
    if (s.push >= 1) s.push = 0;
  }
  let air = s.t > 0.368 && s.t < 0.96;
  if (!air) {
    v = Math.max(0, v - sim * ((brake ? 5.3 : 0.23) + 0.009 * v * v));
    s.steer = mix(s.steer, Number(keys.has('KeyA')) - Number(keys.has('KeyD')), 1 - Math.exp(-sim * 7));
    s.heading += s.steer * sim * (0.87 + 0.12 * v);
  }
  const dx = -Math.cos(s.heading) * sim * v,
    dz = Math.sin(s.heading) * sim * v;
  let nX = s.x + dx,
    nZ = s.z + dz;
  if (Math.abs(nX) > 25 || Math.abs(nZ) > 12.5) {
    v = 0;
    s.push = 0;
    keys.delete('KeyW');
    say('Edge of pier  ·  Turn with A or D, or press Home', 2400);
  }
  s.x = clamp(nX, -25, 25);
  s.z = clamp(nZ, -12.5, 12.5);
  s.dist += Math.hypot(dx, dz);
  if (s.miss && s.t > 0.96 && s.settle < 1) v = 0;
  if (playing || s.t === 0 || s.t === END) s.idle += sim;
  rolling(frozen ? 0 : v, air, {
    x: s.x,
    z: s.z,
    carve: s.steer,
    night: s.style >= 2,
    paused: frozen,
    slow: playing ? simRate : 1,
  });
}
function progress(dt) {
  let simRate = rate;
  if (playing) {
    const t = s.t;
    const f = s.flight;
    if (f) {
      // Pause on a catchable ollie, including small thumb deviations.
      const guided = lesson === 'guided' && f.ready && !Math.round(f.spin) && !Math.round(f.roll);
      if (!guided || result) advanceFlight(f, dt, rate, challenge ? 0.12 : 0.16);
      s.t = Math.min(END, f.t);
      if (dt) simRate = (s.t - t) / dt;
    } else s.t = clamp(t + dt * rate, 0, END);
    if (t < 0.411 && s.t >= 0.411) sound('snap');
    if (t < 0.477 && s.t >= 0.477 && (f ? f.input.roll : active().roll)) sound('flick');
    if (s.caughtAt == null) {
        const times = demoContacts(active(), s.nollie);
      if (t < times.front && s.t >= times.front) sound('catchFront');
      if (t < times.back && s.t >= times.back) sound('catchBack');
    }
    if (f && !result && s.t > catchEnd) timeoutFlight();
    if (t < 0.96 && s.t >= 0.96) {
      if (!(s.miss && thumbs.issue() === 'cancelled')) sound(s.miss ? 'bail' : 'land');
      if (landed && (!challenge || !wrongCall())) {
        if (challenge) {
          score += pendingPoints;
          result += '  +' + pendingPoints;
          pendingPoints = 0;
        }
        stampLanding();
        if (called !== null && grade !== 'Guided') vibrate();
      }
    }
    if (s.t >= END) {
      playing = false;
      wait = 0;
      roundDone = challenge || called !== null;
      if (challenge) {
        if (landed && !wrongCall()) line++;
        record = Math.max(score, record);
        try {
          localStorage.setItem('sole-pier07-best', String(record));
        } catch {}
      }
    }
    hud();
  } else if (s.t === END) {
    wait += dt;
    if (called !== null) {
      s.settle = clamp((wait - 0.15) / 0.52);
      if (s.settle === 1) nextAttempt();
      return simRate;
    }
    if ((loop || v > 0 || keys.has('KeyW') || challenge) && s.settle < 1) {
      s.settle = clamp((wait - 0.2) / 0.57);
      if (s.settle === 1 && !challenge) {
        if (active().spin === 1) s.reverse = !s.reverse;
        reset();
        if (loop) begin();
        else hud();
      }
    }
  }
  return simRate;
}
// The silent demo marks each shoe at the same pose used for its sound.
// The scrubber, slow playback, and Trace all use the simulation clock.
function studyCues() {
  const cues = $('studyCues');
  const replay = s.line?.shoeCues;
  if (!replay && (!(study || drawMode) || inRun || s.t < 0.65 || s.t > 1)) {
    if (!cues.hasAttribute('hidden')) show('studyCues', false);
    return;
  }
  const times = replay || demoContacts(active(), s.nollie);
  const now = replay ? s.line.clock : s.t;
  let visible = false;
  for (const foot of ['front', 'back']) {
    const age = (now - times[foot]) / 0.093;
    const node = $(foot === 'front' ? 'cueFront' : 'cueBack');
    if (age < 0 || age >= 1) {
      node.style.opacity = 0;
      continue;
    }
    visible = true;
    const [x, y] = view.project(view[foot].position.toArray());
    node.setAttribute('cx', x);
    node.setAttribute('cy', y);
    node.style.opacity = 1 - age * age;
  }
  show('studyCues', visible);
}
function tick(now) {
  framePending = false;
  if (covered()) return;
  // Settings can open a lesson or study view before the first ride.
  // Wait for the first playable Free skate frame to offer the hint.
  if (swipes.firstVisit && canShowSwipes() && !s.t && !s.push && s.look <= 0.14) {
    swipes.firstVisit = false;
    if (flickReach && scoopReach) showSwipes(true);
  }
  if (!prevTime || guideSpaceDirty) measureGuideSpace();
  // Turning the phone releases both touches. Reproject the board at its
  // new size, but don't spend the rail's contact grace period on rotation.
  if (regrip) {
    if (race.boardPhase() === 'balance' && !thumbs.balance().engaged) {
      view.draw(s, 0);
      race.pin(view);
      thumbs.draw(view);
      return; // Next finger or resize wakes the loop.
    }
    regrip = false;
  }
  // Keep the catch state and touch targets on the same frame as the board.
  // Carry the deadline across refreshes, allowing for timestamp rounding.
  const interval = 1000 / s.fps;
  if (prevTime && now + 0.5 < nextFrame) {
    // Acknowledge touches on the visible deck without drawing another 3D frame.
    thumbs.draw(view, true);
    schedule();
    return;
  }
  if (!prevTime || now + 0.5 >= nextFrame + interval) nextFrame = now;
  nextFrame += interval;
  // Use elapsed time, including skipped refreshes. A pause resets prevTime.
  const dt = prevTime ? Math.min(0.063, (now - prevTime) * 0.001) : 0;
  prevTime = now;
  if (swipes.elapsed >= 0) {
    swipes.start ??= now;
    swipes.elapsed = (now - swipes.start) / 1000;
    if (swipes.elapsed >= 4) showSwipes(false);
  }
  orientSound(s.goofy);
  thumbs.update(dt);
  if (inRun || drawMode) {
    if (inRun) {
      race.update(dt, thumbs.balance());
      if (s.plants && (s.caughtAt == null || ['replay', 'result', 'ready'].includes(document.body.dataset.scene)))
        thumbs.clearCatch();
    } else {
      pencil.tick(dt);
      rolling(0, true, { x: s.x, z: s.z, night: s.style >= 2 });
    }
  } else {
    const simRate = progress(dt);
    roll(dt, simRate);
    const a = 1 - Math.exp(-dt * 9.6);
    s.look = mix(s.look, look, a);
    s.yaw = mix(s.yaw, turn, a);
    s.zoom = mix(s.zoom, zoom, a);
    label('eye', look > 0.38 ? 'Look down' :
      Math.abs(turn) > 0.05 || Math.abs(zoom - 1) > 0.05 ? 'Recenter' : 'Look up');
    document.body.classList.toggle('street', s.look > 0.45);
  }
  view.draw(s, dt);
  studyCues();
  if (inRun) race.pin(view);
  thumbs.draw(view);
  if (guides) trace();
  schedule();
}
let continueInit;
function waitForLandscape() {
  if (gate.open) return new Promise(resolve => { continueInit = resolve; });
}
async function init() {
  try {
    record = +localStorage.getItem('sole-pier07-best') || 0;
  } catch {}
  const ready = new Promise((resolve) => {
    T.DefaultLoadingManager.onLoad = resolve;
  });
  // Paint mode art before building the skatepark and warming the shaders.
  await document.fonts.ready;
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  await waitForLandscape();
  view = createView(canvas);
  pencil = tracer(s, view, (t) => {
    s.t = t;
    hud();
  });
  speed(rate);
  refresh();
  await Promise.race([ready, new Promise((r) => setTimeout(r, 4500))]);
  await waitForLandscape();
  view.draw(s);
  requestAnimationFrame(() => {
    show('load', false);
    $('menuSettings').disabled = false;
    if (!gate.open && queued) chooseMode(queued);
  });
}
requireLandscape(() => {
  regrip = inRun && race.boardPhase() === 'balance';
  suspend();
}, () => {
  continueInit?.();
  continueInit = null;
  if (queued && $('load').hidden) chooseMode(queued);
  prevTime = 0;
  schedule();
});
init().catch((e) => {
  console.error(e);
  if (queued) $(queued).classList.remove('pending');
  for (const button of $('modeChoices').children) button.disabled = true;
  set('status', 'This game needs WebGL 2. Open it in Chrome or Safari with graphics acceleration enabled.');
});
