// A hardware lock is optional. Safari and embedded views can reject it
// even when the fullscreen request itself succeeded.
export async function landscapeFullscreen() {
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
  if (screen.orientation?.lock) await screen.orientation.lock('landscape');
}

export function fullscreenControls(update) {
  if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) return;
  const refresh = () => {
    const expanded = !!document.fullscreenElement;
    for (const id of ['menuFull', 'full']) {
      const button = document.getElementById(id);
      button.hidden = false;
      button.title = expanded ? 'Exit full screen' : 'Full screen';
      button.setAttribute('aria-label', button.title);
      const label = button.querySelector('span');
      if (label) label.textContent = expanded ? 'Exit full screen' : 'Full screen';
      update(button.querySelector('i'), expanded ? 'collapse' : 'expand');
    }
  };
  document.addEventListener('fullscreenchange', refresh);
  refresh();
}

export function requireLandscape(pause, resume) {
  const root = document.documentElement;
  const gate = document.getElementById('deviceGate');
  const button = document.getElementById('turnScreen');
  const wide = matchMedia('(orientation: landscape)');
  const touch = matchMedia('(any-pointer: coarse)');
  const canLock = document.fullscreenEnabled && typeof screen.orientation?.lock === 'function';
  button.onclick = async () => {
    button.disabled = true;
    try {
      await landscapeFullscreen();
    } catch {
      button.hidden = true;
    } finally {
      button.disabled = false;
    }
  };
  // Show above Settings or Help without closing the panel behind it.
  gate.addEventListener('cancel', (event) => event.preventDefault());
  function check() {
    const mobile = navigator.maxTouchPoints >= 2 && touch.matches;
    const reason = !mobile ? 'desktop' : !wide.matches ? 'rotate' : '';
    if (reason === root.dataset.gate) return;
    root.dataset.gate = reason;
    button.hidden = reason !== 'rotate' || !canLock;
    if (reason) {
      if (!gate.open) {
        pause();
        gate.showModal();
      }
    } else {
      if (gate.open) gate.close();
      resume();
    }
    root.removeAttribute('data-starting');
  }
  wide.addEventListener('change', check);
  touch.addEventListener('change', check);
  window.addEventListener('resize', check);
  window.addEventListener('pageshow', check);
  check();
}
