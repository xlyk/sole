import { flickSensitivity, sweepSensitivity } from './controls.config.js';
import { setSensitivity } from './gesture.js';

// Only installed in builds with live tuning. The settings dialog already
// pauses the session, so changing a gain never rewrites a launched trick.
export function installTuning(panel) {
  // Keep fractional gains in storage for compatibility with earlier builds.
  const points = gain => Math.round(gain * 100);
  const axes = [
    { id: 'flickSensitivity', name: 'Flick', thumb: 'Front', initial: points(flickSensitivity) },
    { id: 'sweepSensitivity', name: 'Sweep', thumb: 'Rear', initial: points(sweepSensitivity) },
  ];
  const find = id => panel.querySelector('#' + id);
  const title = find('settingsTitle');
  title.insertAdjacentHTML('beforebegin',
    '<button id="tuningBack" aria-label="Back to settings" hidden><i data-icon="prev"></i></button>');
  title.insertAdjacentHTML('afterend',
    '<button id="sensitivityTab" aria-controls="sensitivityPanel">Sensitivity<i data-icon="next"></i></button>');
  panel.insertAdjacentHTML('beforeend', `
    <div id="sensitivityPanel" hidden>
      ${axes.map(({ id, name, thumb }) => `
        <div class="tuneAxis">
          <label for="${id}"><span>${thumb} thumb</span>${name}</label>
          <output id="${id}Value" for="${id}"></output>
          <div class="tuneSteps">
            <button aria-label="Decrease ${name.toLowerCase()} sensitivity">−</button>
            <input id="${id}" type="range" min="0" max="100" step="1">
            <button aria-label="Increase ${name.toLowerCase()} sensitivity">+</button>
          </div>
        </div>`).join('')}
      <div class="tuneFooter">
        <p>Lower values reduce rotation. Set to 0 to turn it off.</p>
        <button id="resetSensitivity"><i data-icon="replay"></i>Reset both</button>
      </div>
    </div>`);
  const tab = find('sensitivityTab'), back = find('tuningBack');
  const sliders = find('sensitivityPanel'), reset = find('resetSensitivity');
  function page(tuning) {
    if (tuning) {
      const nollie = find('nollie').getAttribute('aria-pressed') === 'true';
      find('sensitivityPanel').querySelectorAll('.tuneAxis label span').forEach((label, i) => {
        label.textContent = (nollie !== Boolean(i) ? 'Rear' : 'Front') + ' thumb';
      });
    }
    panel.classList.toggle('tuning', tuning);
    sliders.hidden = back.hidden = !tuning;
    tab.hidden = tuning;
    title.textContent = tuning ? 'Sensitivity' : 'Settings';
    if (panel.open) (tuning ? back : tab).focus({ preventScroll: true });
  }
  tab.onclick = () => page(true);
  back.onclick = () => page(false);
  panel.addEventListener('close', () => page(false));

  const inputs = axes.map(({ id, initial }) => {
    const input = find(id);
    input.value = initial;
    const key = 'sole-pier07-' + id;
    try {
      const saved = localStorage.getItem(key);
      if (saved?.trim() && +saved >= 0 && +saved <= 1) input.value = points(+saved);
    } catch {}
    function save() {
      try {
        if (input.valueAsNumber === initial) localStorage.removeItem(key);
        else localStorage.setItem(key, String(input.valueAsNumber / 100));
      } catch {} // Storage can be disabled for offline files.
    }
    input.oninput = apply;
    input.onchange = save;
    input.previousElementSibling.onclick = () => { input.stepDown(); apply(); save(); };
    input.nextElementSibling.onclick = () => { input.stepUp(); apply(); save(); };
    return { input, initial, save };
  });
  function apply() {
    setSensitivity(inputs[0].input.valueAsNumber / 100, inputs[1].input.valueAsNumber / 100);
    for (const { input } of inputs) {
      const value = input.valueAsNumber;
      input.style.setProperty('--fill', value + '%');
      find(input.id + 'Value').value = value;
      input.previousElementSibling.disabled = value <= +input.min;
      input.nextElementSibling.disabled = value >= +input.max;
    }
    reset.disabled = inputs.every(({ input, initial }) => input.valueAsNumber === initial);
  }
  reset.onclick = () => {
    for (const { input, initial, save } of inputs) {
      input.value = initial;
      save();
    }
    apply();
  };
  apply();
}
