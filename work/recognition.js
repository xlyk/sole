// The key describes the board in the rider's frame. A camera switch,
// half-turn from the previous trick or different drill cannot change it.
import { tricks } from './motion.js';

const values = [360, 400, 620, 315, 250, 490, 495, 675];
const signature = (spin, roll) => spin + ':' + roll;
const tutorials = new Map(tricks.map((tr, i) => [signature(tr.spin || 0, tr.roll || 0), i]));
const names = new Map([
  ['-1:0', 'Frontside shove-it'],
  ['-1:1', 'Hardflip'],
  ['-1:-1', 'Varial heelflip'],
  ['1:-1', 'Inward heelflip'],
  ['-2:-1', 'Laser flip'],
  ['2:2', '360 double flip'],
  ['3:1', 'BS 540 flip'],
]);
const direction = spin => spin > 0 ? 'BS' : 'FS';
const flip = roll => roll > 0 ? 'kickflip' : 'heelflip';
function generatedName(spin, roll) {
  const turn = spin ? direction(spin) + ' ' + Math.abs(spin) * 180 : '';
  if (!roll) return turn + ' shove-it';
  const n = Math.abs(roll);
  const multiple = ['', '', 'double ', 'triple '][n] ?? n + '× ';
  const label = multiple + flip(roll);
  return turn ? turn + ' ' + label : label[0].toUpperCase() + label.slice(1);
}
export function rotationText(spin, roll) {
  const degrees = Math.round(Math.abs(spin) * 180);
  const count = Math.round(Math.abs(roll) * 100) / 100;
  const turn = degrees ? direction(spin) + ' ' + degrees + '°' : '';
  const flips = count ? count + ' ' + flip(roll) + (count > 1 ? 's' : '') : '';
  return [turn, flips].filter(Boolean).join(' · ') || 'Level deck';
}
// Spin and flip are measured relative to the end being popped. Keep the
// guide index for matching rotations while distinguishing nose-pop lines.
export function trickName(name, nollie) {
  if (!nollie) return name;
  if (name === 'Ollie') return 'Nollie';
  if (name === 'Pop shove-it') return 'Nollie shove-it';
  return 'Nollie ' + name.replace(/^[A-Z](?![A-Z])/, c => c.toLowerCase());
}
export function recognize(f, nollie = false) {
  if (!f?.caught) return null;
  const { caughtSpin: spin, caughtRoll: roll } = f;
  if (!Number.isSafeInteger(spin) || !Number.isSafeInteger(roll)) return null;
  const key = signature(spin, roll);
  const idx = tutorials.get(key) ?? -1;
  const name = tricks[idx]?.name ?? names.get(key) ?? generatedName(spin, roll);
  // Preserve existing points and taper the incremental value of extra turns.
  const value = values[idx] ?? Math.round(250 + 155 * Math.sqrt(Math.abs(spin)) +
    185 * Math.sqrt(Math.abs(roll)) + (roll < 0 ? 25 : 0));
  const move = { spin, roll, key, name, detail: rotationText(spin, roll), idx, value };
  if (nollie) {
    move.nollie = true;
    move.key = 'n:' + key;
    move.name = trickName(name, true);
  }
  return move;
}

// Only describe a rotation fault when there was no aligned pass to take.
// The measured angles here are the last flying pose, before the bail animation.
export function missAdvice(f, nollie = false) {
  if (!f) return { label: 'Too late', tip: 'Touch both halves as the grip comes around.' };
  const { spin, roll } = f;
  const angles = rotationText(spin, roll);
  const delta = (v, tolerance) => Math.abs(v) <= tolerance ? 0 : Math.abs(v) - Math.max(1, Math.round(Math.abs(v)));
  const yaw = delta(spin, 15 / 180) * 180;
  const flipError = delta(roll, 28 / 360) * 360;
  if (f.hadPass || (Math.abs(yaw) <= 15 && Math.abs(flipError) <= 28))
    return { label: 'Too late', tip: angles + ' · Catch as the grip returns.' };
  const scoop = Math.abs(yaw) / 15 >= Math.abs(flipError) / 28;
  const short = (scoop ? yaw : flipError) < 0;
  const end = nollie ? 'nose' : 'tail';
  const tip = scoop ? short ? 'Curve the ' + end + ' scoop farther.' : 'Shorten the ' + end + ' scoop.' :
    short ? 'Flick farther off the edge.' : 'Shorten the ' + (nollie ? 'rear' : 'front') + ' flick.';
  return { label: short ? 'Under-rotated' : 'Over-rotated', tip: angles + ' · ' + tip };
}
