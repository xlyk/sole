# SOLE · Pier 07

A first-person skateboarding game for two thumbs. Snap the tail, flick the deck, then watch for the grip tape to come back around. Catch it with one thumb on each half of the board.

**[Play SOLE](https://xlyk.github.io/sole/)** on a multitouch phone or tablet in landscape. Open the link on a computer to scan a QR code with your phone. To play offline, [download SOLE.html](https://github.com/xlyk/sole/raw/refs/heads/main/outputs/SOLE.html) and open the file. It includes all textures, fonts and audio.

![Mode selection, a kickflip in Practice and the speed controls](outputs/SOLE-modes.jpg)

- **Practice** lets you slow down eight tricks, follow each shoe and try the catch yourself.
- **Street** takes you across three routes. Keep your thumbs on the board to balance grinds and manuals.
- **Challenge** calls five tricks in a row and scores your catches.

Turning your device upright pauses the game. Turn it sideways to resume. If you were balancing, put both thumbs back on the board to continue.

Choose regular or goofy stance. For a view of your feet and the next obstacle together, turn on [Fisheye view](outputs/SOLE-comparison.jpg) in the sun menu.

## Build and test

Use Node.js 22 and npm. Run these commands from the repository root.

```sh
cd work
npm ci
npm run build
node catch-test.mjs
node line-test.mjs
```

The build writes `outputs/SOLE.html` at the repository root. With Chrome installed, run `npm test` and `node touch-test.mjs --quick` from `work/` to exercise the game offline.

See the [controls, trick guide and test instructions](work/README.md) and [asset credits](work/Credits.txt). The packed skies are included. The optional `work/pack-sky.mjs` converter needs local `sunset.hdr`, `day.hdr` and `dusk.hdr` files in `work/`, plus FFmpeg and cwebp.

## Publish to GitHub Pages

GitHub Pages builds and deploys the repository root on each push to `main`. The root `index.html` opens the committed `outputs/SOLE.html`. When you change the game, run `npm run build` in `work/` and commit the updated HTML alongside the source. You can follow the [Pages deployment in Actions](https://github.com/xlyk/sole/actions).
