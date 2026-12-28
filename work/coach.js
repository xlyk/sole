// Give one achievable change for the next try. Separate the gesture that
// produced the board rotation from the quality of the landing.
export function correction(target, actual, flight) {
  const spin = target.spin || 0;
  const end = actual.nollie ? 'nose' : 'tail';
  if (spin !== (actual.spin || 0)) {
    if (actual.spin < 0 && spin > 0) return 'Curve the ' + end + ' scoop toward your heels.';
    if (!spin) return actual.nollie ? 'Snap the nose straight forward without scooping.' : 'Snap the tail straight back without scooping.';
    if (spin && actual.spin > spin) return 'Shorten the scoop to reduce the spin.';
    if (spin === 2) return 'Sweep the ' + end + ' in a wider arc for the full spin.';
    return actual.spin ? 'Shorten the scoop for a half turn.' : 'Pull the ' + end + ' out, then curve toward your heels.';
  }
  if (!target.roll) return 'Slide straight to the ' + (actual.nollie ? 'tail' : 'nose') + '. Stay on the grip.';
  if (target.roll === 2) {
    if (actual.roll > 2) return 'Catch the second turn or shorten the heel-side flick.';
    if (actual.roll === 1 && flight?.input.roll >= 1.9)
      return 'Let the first turn pass. Catch the second time the grip lights up.';
    return 'Flick farther off the heel edge for two flips.';
  }
  if (target.roll < 0 && actual.roll < -1) return 'Shorten the toe-side flick for one flip.';
  const thumb = actual.nollie ? 'rear' : 'front';
  if (target.roll < 0) return 'Flick your ' + thumb + ' thumb off the toe edge.';
  return actual.roll > 1 ? 'Shorten the heel-side flick for one flip.' :
    'Flick your ' + thumb + ' thumb off the heel edge.';
}

// Refer to the physical shoes and trucks in the rider's stance, even on a
// nose pop. Each entry describes the matching phase of a guided demo.
export function nollieTip(tr, phase, goofy) {
  const pop = goofy ? 'right' : 'left', slide = goofy ? 'left' : 'right';
  const edge = tr.roll < 0 ? 'toe' : 'heel';
  const flip = tr.roll === 2 ? 'two flips' : 'one flip';
  const spin = tr.spin === 2 ? 'full turn' : 'half turn';
  switch (phase) {
    case 0: return 'Set your ' + pop + ' foot on the nose and your ' + slide + ' foot just inside the rear bolts.';
    case 1: return 'Bend both knees and load the ball of your ' + pop + ' foot over the nose.';
    case 2: return 'Snap the nose down with your ' + pop + ' foot and lift your ' + slide + ' knee as the tail rises.';
    case 3:
      if (tr.spin) return 'Curve your ' + pop + ' foot toward your heels in a ' + (tr.spin === 2 ? 'wide' : 'short') +
        ' arc. ' + (tr.roll ? 'Flick the heel edge with your ' + slide + ' foot.' : 'Keep your ' + slide + ' sole flat.');
      return 'Slide your ' + slide + ' foot toward the tail' + (tr.roll ? ' and flick off the ' + edge + ' edge.' : ' to level the board.');
    case 4:
      if (!tr.spin && !tr.roll) return 'Tuck your ' + pop + ' knee and level the board under both feet.';
      return 'Keep your feet clear through ' + (tr.spin ? 'a ' + spin + (tr.roll ? ' and ' : '') : '') + (tr.roll ? flip : '') + '.';
    case 5: return tr.catch === 'both' ? 'Set both feet over the bolts as the board levels out.' :
      'Stop the returning grip with your ' + (tr.catch === 'front' ? slide : pop) + ' foot first. Bring the other foot down.';
    default: return 'Keep both feet over the bolts and bend your knees on landing.';
  }
}

export function cleanerCatch(placement) {
  if (!placement?.front || !placement?.back) return 'Aim closer to the bolts.';
  const error = ({ x, z }) => Math.hypot((Math.abs(x) - 0.18) / 0.18, z / 0.105);
  const front = error(placement.front) > error(placement.back);
  return 'Bring your ' + (front ? 'front' : 'back') + ' thumb closer to its bolts.';
}

export function landingFeedback() {
  const button = document.getElementById('haptics');
  const key = 'sole-pier07-haptics';
  let enabled = false;
  try { enabled = localStorage.getItem(key) === '1'; } catch {}
  button.hidden = typeof navigator.vibrate !== 'function';
  const sync = () => button.setAttribute('aria-pressed', enabled);
  sync();
  button.onclick = () => {
    enabled = !enabled;
    sync();
    try { localStorage.setItem(key, enabled ? '1' : '0'); } catch {}
  };
  return () => {
    if (!enabled || button.hidden) return;
    try { navigator.vibrate(16); } catch {}
  };
}
