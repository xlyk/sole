// Offline challenge progression. Browser input is exercised by touch-test.mjs.
import assert from 'node:assert/strict';
import { challengeBook, dailyFive, resultText } from './challenge.js';
import { tricks } from './motion.js';

const count = tricks.length;
const memory = new Map();
const storage = {
  getItem: (key) => memory.get(key),
  setItem: (key, value) => memory.set(key, value),
};
const fresh = () => challengeBook(count, storage, () => 0.4);
const make = (score, grade = 'Clean') => ({ success: true, score, grade, goofy: true, rate: 0.5 });
const miss = (score) => ({ ...make(score), success: false, result: 'Wrong trick' });
const day = new Date('2026-12-27T00:00:00.000Z');
const mixed = resultText({ order: [4, 0, 2], score: 900, landed: 3,
  rows: [true, false, true].map(nollie => ({ ...make(300), nollie })) }, tricks);
assert.match(mixed, /Nollie → Kickflip → Nollie tre flip/);

// A requested opener is respected. New sets avoid both the last trick skated
// and the previous opener. A five-trick set never contains duplicates.
const book = fresh();
assert.equal(book.next, undefined);
for (let i = 0; i < count; ++i) {
  assert.equal(book.shuffle(i), i);
  const { order } = book.summary;
  assert.equal(new Set(order).size, 5);
  assert.equal(order.length, 5);
  assert.equal(book.next, order[1]);
  for (let j = 0; j < i % 5; j++) assert.equal(book.advance(make(100 + j, 'Solid')), order[j + 1]);
  assert.equal(book.advance(miss(i % 5 ? 100 + (i % 5) - 1 : 0)), null);
  assert.equal(book.summary.best, 0);
  assert.ok(!book.summary.clean.some(Boolean));
  const first = book.shuffle();
  assert.notEqual(first, order[i % 5]);
  assert.notEqual(first, order[0]);
}
for (let i = 0; i < 100; ++i) {
  const midway = challengeBook(count, undefined, () => i / 100);
  midway.shuffle();
  const { order } = midway.summary;
  midway.advance(make(100));
  midway.advance(make(200));
  assert.ok(!order.slice(0, 3).includes(midway.shuffle()));
}
memory.clear();

// Daily order is independent of client, orientation, stance and time zone.
const today = dailyFive(count, day);
assert.deepEqual(today, dailyFive(count, new Date('2026-12-27T15:59:59-08:00')));
assert.notDeepEqual(today, dailyFive(count, new Date('2026-12-27T16:00:00-08:00')));
const orders = new Set();
for (let i = 0; i < 6720; i++) {
  const order = dailyFive(count, new Date(+day + i * 86400000));
  assert.equal(new Set(order).size, 5);
  assert.ok(order.every((idx) => tricks[idx]));
  orders.add(order.join('-'));
}
assert.equal(orders.size, 6720);

const daily = fresh();
daily.daily(day);
assert.deepEqual(daily.summary.order, today);
assert.equal(daily.summary.previous, null);
for (let i = 0; i < 4; i++) {
  assert.equal(daily.advance(make(500 * (i + 1), i === 0 ? 'Perfect' : 'Sketchy')), today[i + 1]);
  assert.equal(daily.summary.best, 0);
  assert.equal(daily.finished, false);
}
assert.equal(daily.advance(miss(2000)), null);
assert.equal(daily.finished, true);
assert.equal(daily.summary.landed, 4);
assert.equal(daily.summary.best, 0);
assert.deepEqual(daily.summary.clean, tricks.map((_, i) => i === today[0]));
assert.equal(daily.retry(), today[0]);
assert.equal(daily.day, '2026-12-27');
assert.deepEqual(daily.summary.order, today);
assert.equal(daily.summary.previous, 2000);
assert.equal(daily.summary.score, 0);
for (let i = 0; i < 5; i++) daily.advance(make(300 * (i + 1)));
assert.equal(daily.summary.best, 1500);
assert.equal(daily.summary.record, true);
assert.equal(daily.summary.previous, 2000);
assert.deepEqual(daily.summary.rows.map((r) => r.points), [300, 300, 300, 300, 300]);
assert.equal(daily.advance(make(3000)), null);
assert.equal(daily.summary.best, 1500);
const shared = resultText(daily.summary, tricks);
assert.match(shared, /Daily five · 2026-12-27 UTC/);
assert.match(shared, /5\/5 · 1,500 pts · Goofy · 0\.5×/);
assert.ok(shared.includes(today.map((i) => tricks[i].name).join(' → ')));
const first = daily.shuffle();
assert.notEqual(first, today[4]);
assert.notEqual(first, today[0]);
assert.equal(daily.day, '');
assert.equal(daily.summary.previous, null);

const restored = fresh();
restored.daily(day);
assert.deepEqual(restored.summary.order, today);
assert.equal(restored.summary.previous, 1500);
assert.equal(restored.summary.best, 1500);
assert.deepEqual(restored.summary.clean, tricks.map((_, i) => today.includes(i)));
for (let i = 0; i < 5; i++) restored.advance(make(200 * (i + 1)));
assert.equal(restored.summary.best, 1500);
assert.equal(restored.summary.record, false);
restored.retry();
for (let i = 0; i < 5; i++) restored.advance(make(400 * (i + 1)));
assert.equal(restored.summary.previous, 1000);
assert.equal(restored.summary.best, 2000);
assert.equal(restored.summary.record, true);
for (const isolated of [
  undefined,
  { getItem() { throw Error('disabled'); }, setItem() { throw Error('full'); } },
  { getItem: () => '{' },
  { getItem: () => '{"clean":[null,false,"true"],"last":"broken","best":"invalid"}' },
]) {
  const local = challengeBook(count, isolated);
  local.daily(day);
  assert.equal(local.summary.best, 0);
  assert.ok(!local.summary.clean.some(Boolean));
  local.advance(miss(0));
  local.retry();
  assert.equal(local.summary.previous, 0);
}
console.log('Challenge passed · 6,720 daily orders, retries, missed and completed records, clean tricks, sharing and storage fallback');
