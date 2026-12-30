const icons = {
  go: '<path d="M3 12h17M13 4.5l7.5 7.5-7.5 7.5" stroke-width="2.4"/>',
  swipe: '<path d="m3 13 8-9m-7 .5L11 4l.2 7M20 7c3 8-1 13-10 13m4-5-4 5 5 3"/>',
  gear: '<path d="m10 2-.65 2.6-2.05 1.19-2.6-.74-2.1 3.64 1.93 1.9v2.82l-1.93 1.9 2.1 3.64 2.6-.74 2.05 1.19.65 2.6h4l.65-2.6 2.05-1.19 2.6.74 2.1-3.64-1.93-1.9v-2.82l1.93-1.9-2.1-3.64-2.6.74-2.05-1.19L14 2z"/><circle cx="12" cy="12" r="3.35"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  help: '<circle cx="12" cy="12" r="9.4"/><path d="M9.2 9a2.85 2.85 0 0 1 5.7 0c0 2.4-2.9 2.4-2.9 4.6M12 17h.01"/>',
  trace:
    '<circle cx="12" cy="12" r="7.8"/><path d="M2 12h4m12 0h4M12 2v4m0 12v4"/><circle cx="12" cy="12" r="2"/>',
  street: '<path d="m3 19 5-15m13 15L16 4m-4 2V3m0 10v-3m0 11v-4"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 4v16m12 0V4M2 9h4m12 0h4M2 15h4m12 0h4m-12-6 5 3-5 3Z"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 1v2.6M12 20.4V23M1 12h2.6m16.8 0H23M4.2 4.2 6 6m12 12 1.8 1.8M4.2 19.8 6 18M18 6l1.8-1.8"/>',
  camera:
    '<path d="M4 6.5h3L9 4h6l2 2.5h3a2 2 0 012 2V18a2 2 0 01-2 2H4a2 2 0 01-2-2V8.5a2 2 0 012-2Z"/><circle cx="12" cy="13" r="4"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0116 0Z"/><circle cx="12" cy="10" r="2.6"/>',
  eye: '<path d="M1.8 12S5 5.3 12 5.3 22.2 12 22.2 12 19 18.7 12 18.7 1.8 12 1.8 12Z"/><circle cx="12" cy="12" r="3.1"/>',
  path: '<circle cx="5" cy="18" r="2"/><path d="M7 18h8.5a3.2 3.2 0 000-6.4h-7a3.2 3.2 0 010-6.4H20m-3.3-3.1L20 5.2l-3.3 3.1"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5-10-5Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
  target:
    '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.4"/><circle cx="12" cy="12" r="1.2"/>',
  keys: '<rect x="1.5" y="5" width="21" height="14" rx="2.3"/><path d="M5 9h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M5 12h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1m3.4 0h.1M8 15.4h8"/>',
  sound: '<path d="M11 4 6 9H2v6h4l5 5V4Zm4.5 4a6 6 0 010 8m3-11a10 10 0 010 14"/>',
  muted: '<path d="M11 4 6 9H2v6h4l5 5V4Zm5 5 6 6m0-6-6 6"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  collapse: '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  prev: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  up: '<path d="M5 15 12 8l7 7"/>',
  loop: '<path d="M5 18a4 4 0 01-2-3v-5a4 4 0 014-4h12m-3-3 3 3-3 3m3-3a4 4 0 012 3v5a4 4 0 01-4 4H5m3 3-3-3 3-3"/>',
  play: '<path d="M5 3.3v17.4a1 1 0 001.5.9l14-8.7a1 1 0 000-1.8l-14-8.7a1 1 0 00-1.5.9Z" fill="currentColor"/>',
  pause: '<path d="M5 4h4v16H5zm10 0h4v16h-4z" fill="currentColor"/>',
  replay: '<path d="M4 10a8.5 8.5 0 118 10.5A8.4 8.4 0 014.4 16M4 4v6h6" stroke-width="2.7"/>',
  close: '<path d="M5 5 19 19M19 5 5 19"/>',
  swap: '<path d="M3 8h17l-4-4m5 12H4l4 4"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.4"/>',
};
export function icon(el, id) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    icons[id] +
    '</svg>';
}
