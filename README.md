# SOLE · Pier 07

A first-person skateboarding game for two thumbs. Snap the tail, flick the deck, then watch for the grip tape to come back around. Catch it with one thumb on each half of the board.

**[Play SOLE](https://xlyk.github.io/sole/)** on a multitouch phone or tablet in landscape. Open the link on a computer to scan a QR code with your phone. To play offline, [download SOLE.html](https://github.com/xlyk/sole/raw/refs/heads/main/outputs/SOLE.html) and open the file. It includes all textures, fonts and audio.

![Mode selection, the two-thumb swipe hint in Free skate and Settings](outputs/SOLE-modes.jpg)

- **Practice** opens in Free skate. Follow the lime flick and white scoop together. Touch the board to take over or tap **Show swipes** to replay the hint. Tap **Free skate** for eight guides, or try **First ollie** for a guided catch.
- **Street** offers three routes. Follow the calls or choose your own tricks at each spot. Balance rails and manuals with your thumbs, then replay a miss to see where you touched.
- **Challenge** scores a set of five. Retry the same calls, draw a fresh set or compare the daily five with friends.

**Try two tricks with the same flick.** Snap straight back with your rear thumb and make a long heel-side flick with the front thumb. Lift both. Catch the first time the grip lights up for a kickflip. Try again and let the grip come around twice for a double. The board can keep turning as long as it has room in the air.

Turning your device upright pauses the game. Turn it sideways to resume. If you were balancing, put both thumbs back on the board to continue. On supported browsers, you can enter full screen from the mode selector or the sun menu.

Choose regular or goofy stance. For a view of your feet and the next obstacle together, turn on [Fisheye view](outputs/SOLE-comparison.jpg) in the sun menu.

Choose **Settings → FPS limit** to cap the game at **30**, **60** (default) or **120** frames per second. Your browser and display determine the highest rate you can reach.

## Build and test

Use Node.js 22 and npm. Run these commands from the repository root.

```sh
cd work
npm ci
npm run build
npm run test:logic
```

Open **Settings → Sensitivity** to tune front-thumb flicks and rear-thumb sweeps independently. The next trick uses your new settings. See [tuning and build options](work/README.md#tune-the-two-thumbs) to set defaults or disable live tuning.

The build writes `outputs/SOLE.html` at the repository root. With Chrome installed, run `npm test` from `work/` to exercise the game offline. The extended suites are `npm run test:mobile` and `npm run test:street`.

See the [controls, trick guide and test instructions](work/README.md) and [asset credits](work/Credits.txt). The packed skies are included. The optional `work/pack-sky.mjs` converter needs local `sunset.hdr`, `day.hdr` and `dusk.hdr` files in `work/`, plus FFmpeg and cwebp.

## iPhone and iPad

The [native iOS project](ios/) uses the [Godot 4.7.2 export](https://github.com/xlyk/sole/releases/tag/v0.8.0-native.1). On a Mac, run `./ios/prepare.sh` before opening `ios/SOLE.xcodeproj`. See [iOS builds and TestFlight](ios/README.md) for device checks, signing and uploads.

## Publish to GitHub Pages

GitHub Pages builds and deploys the repository root on each push to `main`. The root `index.html` opens the committed `outputs/SOLE.html`. When you change the game, run `npm run build` in `work/` and commit the updated HTML alongside the source. You can follow the [Pages deployment in Actions](https://github.com/xlyk/sole/actions).
