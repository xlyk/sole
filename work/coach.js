// Give one achievable change for the next try. Separate the gesture that
// produced the board rotation from the quality of the landing.
export function correction(target, actual) {
  const spin = target.spin || 0;
  if (spin !== (actual.spin || 0)) {
    if (!spin) return 'Snap the tail straight back without scooping.';
    if (spin === 2) return 'Sweep the tail farther for the full spin.';
    return actual.spin ? 'Shorten the scoop for a half turn.' : 'Scoop the tail toward your heels.';
  }
  if (!target.roll) return 'Slide straight to the nose. Stay on the grip.';
  if (target.roll === 2) return 'Flick farther off the heel edge for two flips.';
  if (target.roll < 0) return 'Flick your front thumb off the toe edge.';
  return actual.roll === 2 ? 'Shorten the heel-side flick for one flip.' :
    'Flick your front thumb off the heel edge.';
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
