"""Package current SOLE sources and verify an offline rebuild before updating the ZIP."""
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

base = Path(__file__).resolve().parent
output = base.parent / 'outputs'
sources = """
controls.config.js tuning.js tuning.css gesture.js flight.js flight-test.mjs recognition.js recognition-test.mjs
coach.js challenge.js challenge.css challenge.html challenge-test.mjs gesture-test.mjs
orientation.html orientation.css orientation.js sole-qr.svg
README.md menus.css poster-practice.webp poster-street.webp poster-challenge.webp game.html game.css audio.js deck.js game.js icons.js contact.js motion.js park.js rider.js view.js world.js
film.js lens.js light.js pier-light.js lamp-shadows.js support.js pavement.js scatter.js weather.js trace.js street.js street-fx.js street.html street.css
line.js course.js build.mjs clearance.mjs verify.mjs graphics-check.mjs trace-test.mjs street-test.mjs
menu-test.mjs line-test.mjs touch-test.mjs catch-test.mjs thumbs.js package.json package-lock.json Credits.txt park-brick.jpg park-cement.jpg park-iron.jpg
grit.webp sky.hdr worn-n.jpg worn-r.jpg worn.jpg sky-sunset.webp sky-day.webp sky-dusk.webp
harbor-crown.webp harbor-crown-mask.webp harbor-trunk.webp event0.webp event1.webp event2.webp package-release.py
""".split()

with tempfile.TemporaryDirectory(dir=base, prefix='verify-source-') as d:
    root = Path(d)
    archive = root / 'SOLE-source.zip'
    with ZipFile(archive, 'w', compression=ZIP_DEFLATED, compresslevel=7) as z:
        for file in sources:
            z.write(base / file, 'SOLE/' + file)
    with ZipFile(archive) as z:
        if z.testzip() is not None:
            raise RuntimeError('ZIP integrity check failed')
        z.extractall(root)
    subprocess.run(['npm', 'ci', '--offline', '--no-audit', '--no-fund'], cwd=root/'SOLE', check=True)
    subprocess.run(['npm', 'run', 'build'], cwd=root/'SOLE', check=True)
    html = (output / 'SOLE.html').read_bytes()
    if (root / 'outputs' / 'SOLE.html').read_bytes() != html:
        raise RuntimeError('Source rebuild differs from the game. Existing ZIP preserved.')
    archive.replace(output / archive.name)
    print(f'Offline reconstruction matched all {len(html):,} bytes. Packaged {len(sources)} files.')
