import { flickSensitivity, sweepSensitivity } from './controls.config.js';
import { setSensitivity } from './gesture.js';

// Only installed in builds with live tuning. The settings dialog already
// pauses the session, so changing a gain never rewrites a launched trick.
export function installTuning(panel) {
  // At the lower stops even the double and 360 guides fit landscape
  // phones. At 1×, short scoops still clear the pop threshold.
  const axes = [
    { id: 'flickSensitivity', name: 'Flick', thumb: 'Front', initial: flickSensitivity, min: 0.50 },
    { id: 'sweepSensitivity', name: 'Sweep', thumb: 'Rear', initial: sweepSensitivity, min: 0.55 },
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
            <input id="${id}" type="range" step="0.01">
            <button aria-label="Increase ${name.toLowerCase()} sensitivity">+</button>
          </div>
        </div>`).join('')}
      <div class="tuneFooter">
        <p>Lower values give you less rotation for the same swipe.</p>
        <button id="resetSensitivity"><i data-icon="replay"></i>Reset both</button>
      </div>
    </div>`);
  const tab = find('sensitivityTab'), back = find('tuningBack');
  const sliders = find('sensitivityPanel'), reset = find('resetSensitivity');
  function page(tuning) {
    panel.classList.toggle('tuning', tuning);
    sliders.hidden = back.hidden = !tuning;
    tab.hidden = tuning;
    title.textContent = tuning ? 'Sensitivity' : 'Settings';
    if (panel.open) (tuning ? back : tab).focus({ preventScroll: true });
  }
  tab.onclick = () => page(true);
  back.onclick = () => page(false);
  panel.addEventListener('close', () => page(false));

  const inputs = axes.map(({ id, min, initial }) => {
    const input = find(id);
    input.min = Math.min(min, initial);
    input.max = Math.max(1, initial);
    input.value = initial;
    const key = 'sole-pier07-' + id;
    try {
      const saved = Number(localStorage.getItem(key));
      if (saved >= +input.min && saved <= +input.max) input.value = saved;
    } catch {}
    function save() {
      try {
        if (input.valueAsNumber === initial) localStorage.removeItem(key);
        else localStorage.setItem(key, input.value);
      } catch {} // Storage can be disabled for offline files.
    }
    input.oninput = apply;
    input.onchange = save;
    input.previousElementSibling.onclick = () => { input.stepDown(); apply(); save(); };
    input.nextElementSibling.onclick = () => { input.stepUp(); apply(); save(); };
    return { input, initial, save };
  });
  function apply() {
    setSensitivity(inputs[0].input.valueAsNumber, inputs[1].input.valueAsNumber);
    for (const { input } of inputs) {
      const value = input.valueAsNumber;
      input.style.setProperty('--fill', (100 * (value - input.min) / (input.max - input.min)) + '%');
      find(input.id + 'Value').value = value.toFixed(2) + '×';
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
