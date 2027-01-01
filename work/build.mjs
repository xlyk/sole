import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { flickSensitivity, sweepSensitivity, liveTuning } from './controls.config.js';

if (typeof liveTuning !== 'boolean') throw new Error('controls.config.js requires a boolean for liveTuning');
for (const [key, value] of Object.entries({ flickSensitivity, sweepSensitivity })) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new Error('controls.config.js requires a number from 0 to 1 for ' + key);
}
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const text = (f) => fs.readFileSync(f, 'utf8');
const font = (path) => 'data:font/woff2;base64,' + fs.readFileSync('node_modules/' + path).toString('base64');
const css = ['game.css', 'street.css', 'menus.css', 'challenge.css', 'orientation.css', ...(liveTuning ? ['tuning.css'] : [])].map(text).join('\n')
  .replace('DMFONT', font('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'))
  .replace('BARLOWFONT', font('@fontsource/barlow-condensed/files/barlow-condensed-latin-900-italic.woff2'));
// esbuild walks parent directories for configuration. Under macOS Documents
// this can stall on a folder outside the checkout. Give it a temporary root
// that exposes only this package and its installed dependencies.
const root = process.platform === 'darwin' ? fs.mkdtempSync(join(tmpdir(), 'sole-')) : null;
const directory = root ? join(root, 'work') : process.cwd();
if (root) fs.symlinkSync(process.cwd(), directory, 'dir');
const js = await build({
  absWorkingDir: root ?? directory,
  preserveSymlinks: !!root,
  entryPoints: [root ? 'work/game.js' : 'game.js'],
  // Drop the entire tuning panel and its saved overrides from fixed builds.
  define: { __LIVE_TUNING__: String(liveTuning) },
  minify: true,
  bundle: true,
  legalComments: 'none',
  write: false,
  target: ['es2022', 'safari16'],
  loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.hdr': 'binary' },
}).finally(() => {
  if (root) {
    fs.unlinkSync(directory);
    fs.rmdirSync(root);
  }
});
const licenses = ['three', '@fontsource-variable/dm-sans', '@fontsource/barlow-condensed']
  .map((n) => n + '\n' + text('node_modules/' + n + '/LICENSE'))
  .join('\n\n');
const assets = [
  'qwantani_late_afternoon_puresky',
  'industrial_sunset_02_puresky',
  'kloofendal_38d_partly_cloudy_puresky',
  'qwantani_dusk_2_puresky',
  'tree_small_02',
  'jacaranda_tree',
  'concrete_floor_worn_001',
  'concrete_floor_03',
  'brick_wall_001',
  'concrete_slab_wall',
  'metal_plate_02',
].map((n) => 'https://polyhaven.com/a/' + n);
const credits = 'Textures and lighting from Poly Haven, CC0 1.0\n' + assets.join('\n') + '\n\n' + licenses;
const html = text('game.html')
  .replace('<!-- DEVICE -->', () => text('orientation.html').replace('<!-- QR -->', () => text('sole-qr.svg')))
  .replace(/(PRACTICE|STREET|CHALLENGE)_COVER/g, (_, mode) =>
    'data:image/webp;base64,' + fs.readFileSync('poster-' + mode.toLowerCase() + '.webp').toString('base64'))
  .replace('<!-- FIVE -->', () => text('challenge.html'))
  .replace('<!-- LINE -->', () => text('street.html'))
  .replace('/* STYLE */', () => css)
  .replace('/* GAME */', () => js.outputFiles[0].text)
  .replace('<!-- LICENSES -->', () => '<\x21--\n' + credits.replaceAll('--', '—') + '\n-->');
fs.mkdirSync('../outputs', { recursive: true });
fs.writeFileSync('../outputs/SOLE.html', html);
fs.writeFileSync('Credits.txt', credits);
console.log('SOLE standalone', Math.round(html.length / 1024) + ' KiB');
