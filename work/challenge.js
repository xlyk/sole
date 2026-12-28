import { trickName } from './recognition.js';

// A set is an ordered draw without replacement. Explicit retries keep the
// entire order, including the opener. The daily draw uses the same UTC day
// everywhere and requires neither a network request nor an account.
export function dailyFive(count, date) {
  const pool = Array.from({ length: count }, (_, i) => i);
  // Unrank one of the 8 × 7 × 6 × 5 × 4 possible orders. A stride coprime
  // to all five factors visits every order before the cycle starts again.
  let rank = Math.floor(date.getTime() / 86400000) * 1453;
  return Array.from({ length: 5 }, () => {
    const index = rank % pool.length;
    rank = Math.floor(rank / pool.length);
    return pool.splice(index, 1)[0];
  });
}

const key = 'sole-pier07-five-v1';
const validScore = (value) => Number.isSafeInteger(value) && value >= 0;

// The points record lives in the skating HUD. Only finished sets qualify
// for this separate best. A miss still counts as a try on the same sequence.
export function challengeBook(count, storage, random = Math.random) {
  let saved;
  try {
    saved = JSON.parse(storage.getItem(key));
  } catch {}
  const history = {
    last: saved?.last && typeof saved.last === 'object' && !Array.isArray(saved.last) ? saved.last : {},
    best: validScore(saved?.best) ? saved.best : 0,
    clean: Array.from({ length: count }, (_, i) => saved?.clean?.[i] === true),
  };
  function save() {
    try {
      storage.setItem(key, JSON.stringify(history));
    } catch {} // The session also works with storage disabled or full.
  }
  let order = [], rows = [], day = '', previous, score, finished, record;
  function retry() {
    rows = [];
    previous = history.last[order.join('-')];
    score = 0;
    finished = record = false;
    return order[0];
  }
  function shuffle(opener) {
    const pool = Array.from({ length: count }, (_, i) => i);
    const pick = (choices) => choices[Math.floor(random() * choices.length)];
    const recent = [order[0], order[rows.length - 1], order[rows.length]];
    const first = opener ?? pick(pool.filter((i) => !recent.includes(i)));
    order = [first];
    day = '';
    pool.splice(pool.indexOf(first), 1);
    while (order.length < 5) order.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return retry();
  }
  function daily(date = new Date()) {
    day = date.toISOString().slice(0, 10);
    order = dailyFive(count, date);
    return retry();
  }
  function advance(attempt) {
    if (finished) return null;
    const { success, grade } = attempt;
    const trick = order[rows.length];
    rows.push({ ...attempt, points: attempt.score - score });
    score = attempt.score;
    const clean = success && (grade === 'Perfect' || grade === 'Clean') && !history.clean[trick];
    if (clean) history.clean[trick] = true;
    finished = !success || rows.length === 5;
    if (finished) {
      history.last[order.join('-')] = score;
      if (success && score > history.best) {
        history.best = score;
        record = true;
      }
    }
    if (clean || finished) save();
    return finished ? null : order[rows.length];
  }
  return {
    shuffle, daily, retry, advance,
    get next() { return order[rows.length + 1]; },
    get day() { return day; },
    get finished() { return finished; },
    get summary() {
      return {
        order, rows, day, score, record, finished,
        landed: rows.filter((r) => r.success).length,
        previous: validScore(previous) ? previous : null,
        best: history.best,
        clean: history.clean,
      };
    },
  };
}

const number = new Intl.NumberFormat('en-US');
const format = (n) => number.format(n);
export function resultText(summary, tricks) {
  const { order, rows, day, landed, score } = summary;
  const title = day ? 'Daily five · ' + day + ' UTC' : 'Challenge';
  const speeds = [...new Set(rows.map((r) => r.rate + '×'))].join(' / ');
  const stance = rows[0].goofy ? 'Goofy' : 'Regular';
  const calls = order.map((id, i) => trickName(tricks[id].name, rows[i]?.nollie ?? rows.at(-1)?.nollie)).join(' → ');
  const marks = rows.map((r) => !r.success ? '×' : r.grade === 'Perfect' ? '★' : '✓').join(' ');
  return [
    'SOLE · ' + title,
    landed + '/5 · ' + format(score) + ' pts · ' + stance + ' · ' + speeds,
    calls,
    marks,
  ].join('\n');
}

export function createChallenge({ tricks, start, pause, resume, exit, sound, canOpen, nosePop }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('fivePanel');
  const opener = $('setOpener');
  let storage;
  try { storage = localStorage; } catch {}
  const book = challengeBook(tricks.length, storage);
  const show = (id, visible) => { $(id).hidden = !visible; };
  const text = (id, value) => { $(id).textContent = value; };
  const name = (i, nollie = nosePop()) => trickName(tricks[i].name, nollie);
  let sharing = 0;

  function render() {
    const { day, order, score, rows, landed, finished, previous, best, record, clean } = book.summary;
    const won = landed === 5;
    const miss = finished && !won;
    const last = rows.at(-1);
    panel.dataset.state = miss ? 'miss' : won ? 'win' : 'preview';
    text('fiveLabel', day ? 'Daily five  /  ' + day + ' UTC' : 'Challenge');
    text('fiveTitle', won ? 'Five landed' : miss ? 'Line broken' : 'Your five');
    text('fiveScore', format(score));
    text('fiveLanded', landed + ' / 5 landed');
    text('fiveBest', best ? format(best) : '—');
    text('fiveBestLabel', record ? 'New line best' : 'Best full line');
    text('fivePrevious', previous === null ? '—' : format(previous));
    const delta = score - previous;
    text('fiveDelta', finished && previous !== null ? (delta > 0 ? '+' : '') + format(delta) : '');
    const mastered = clean.filter(Boolean).length;
    text('fiveMastered', mastered + ' / ' + clean.length);
    // Lead with a target the rider can actually pursue in this set.
    const goalOrder = finished ? order : order.slice(landed);
    const next = goalOrder.find((id) => !clean[id]) ?? clean.indexOf(false);
    const goal = next < 0 ? 'All eight tricks landed Clean or Perfect.' : 'Next clean catch · ' + name(next);
    text('fiveHint', miss ? last.hint : goal);
    $('fiveCalls').replaceChildren(...order.map((id, i) => {
      const row = document.createElement('li');
      const attempt = rows[i];
      const up = !finished && i === landed;
      if (up) row.setAttribute('aria-current', 'step');
      if (attempt) row.className = attempt.success ? 'made' : 'miss';
      const call = document.createElement('b');
      call.textContent = name(id, attempt?.nollie);
      const grade = document.createElement('span');
      grade.textContent = attempt ? (attempt.success ? attempt.grade : attempt.result) : up ? 'Up next' : '';
      const points = document.createElement('strong');
      points.textContent = attempt?.success ? '+' + format(attempt.points) : '';
      row.append(call, grade, points);
      return row;
    }));
    show('fiveCopy', finished);
    show('fiveResume', !finished);
    show('fiveRetry', finished || landed > 0);
    show('fiveDaily', day !== new Date().toISOString().slice(0, 10));
    text('fiveRetry', finished ? 'Retry same five' : 'Restart');
    text('fiveCopy', 'Copy result');
    show('fiveFallback', false);
    pause();
    panel.showModal();
    panel.scrollTop = 0;
    $(finished ? 'fiveRetry' : 'fiveResume').focus({ preventScroll: true });
  }

  function close() {
    sharing++;
    if (panel.open) panel.close();
  }
  function play(index) {
    close();
    start(call(index));
  }
  function back() {
    close();
    if (book.finished) start(book.retry());
    exit();
  }
  function continueSet() {
    close();
    resume();
  }
  function action(id, fn) {
    $(id).onclick = () => { sound('button'); fn(); };
  }
  action('setOpener', () => {
    if (canOpen() && !panel.open) render();
  });
  action('fiveResume', continueSet);
  action('fiveModes', back);
  action('fiveRetry', () => play(book.retry()));
  action('fiveDaily', () => play(book.daily()));
  action('fiveNew', () => play(book.shuffle()));
  action('fiveCopy', async () => {
    const message = resultText(book.summary, tricks);
    const requested = ++sharing;
    try {
      await navigator.clipboard.writeText(message);
      if (requested === sharing) text('fiveCopy', 'Copied');
    } catch {
      if (requested !== sharing) return;
      // Some offline browsers disallow the clipboard API. Leave the result
      // selectable without asking the skater to grant any permissions.
      show('fiveFallback', true);
      $('fiveText').value = message;
      $('fiveText').focus();
      $('fiveText').select();
    }
  });
  panel.oncancel = (event) => {
    event.preventDefault();
    if (book.finished) back();
    else continueSet();
  };
  function call(index) {
    opener.textContent = book.day ? 'Daily five' : 'View five';
    return index;
  }
  return {
    enter: (idx) => call(book.shuffle(idx)),
    retry: () => call(book.retry()),
    leave: close,
    nextName: () => book.next == null ? '' : name(book.next),
    advance(attempt) {
      const next = book.advance(attempt);
      if (next == null && !panel.open) render();
      return next;
    },
    get open() { return panel.open; },
  };
}
