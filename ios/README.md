# SOLE · Pier 07 for iPhone and iPad

This Xcode project packages the [native Godot 4.7.2 export](https://github.com/xlyk/sole/releases/tag/v0.8.0-native.1) from the repository's `v0.8.0-native.1` tag. The game, artwork, sound and lessons are in `SOLE.pck`. It runs offline in landscape on ARM64 iPhones and iPads with iOS 16 or later. The editable Godot scenes and scripts are outside this export. The website in `work/` has a separate build.

## Set up on a Mac

From the repository root, run `./ios/prepare.sh`. It checks the shipped binaries, extracts `SOLE.xcframework.zip` locally, and validates the engine, MoltenVK, privacy manifest and Xcode project. No downloads or Apple account are required for this step.

Open `ios/SOLE.xcodeproj` in Xcode. Choose the **SOLE** scheme and a connected iPhone or iPad. Under **Signing & Capabilities**, select your team. Use a separate development bundle ID for a personal test installation if needed.

The included Godot simulator library contains only x86_64. The [GitHub workflow](../.github/workflows/ios.yml) uses an Intel Mac to run the simulators. It uses the host's Vision framework to check that at least two mode labels are visible and the loading message has cleared. It also checks that the game stays open and saves a screenshot for inspection. A native Apple silicon simulator requires an arm64 simulator export. The physical device library already supports arm64.

## Verify a build

Run `./ios/testflight.sh --check` with full Xcode and the iOS platform installed. This creates an unsigned Release archive in `ios/build/` and verifies the packaged game, native executable, app assets, license files, privacy manifest, device families, version and bundle ID. The GitHub workflow runs this command without access to Apple credentials.

For a new native game version, replace the exported game and matching engine files together, review project settings, and update the checksums in `native.sha256` and `engine.sha256` from the verified release.

## Upload to TestFlight

1. Sign in under **Xcode → Settings → Accounts** with a paid team. Confirm the [registered identifier](https://developer.apple.com/account/resources/identifiers/list) and the [App Store Connect app record](https://appstoreconnect.apple.com/apps). The export proposes `io.github.xlyk.sole`, version `0.8.0`, build `8`. Check the existing builds before choosing a number.
2. In your local shell, export `TEAM_ID`, `BUNDLE_ID`, and an unused positive integer `BUILD_NUMBER`. Set `VERSION` to override `0.8.0`. For a team API key, also set `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID` locally. Keep the private key outside the repository.
3. Run `./ios/testflight.sh --archive` for a signed archive, or `./ios/testflight.sh --upload` to build, verify and upload a fresh archive. Uploading leaves group assignments and public release settings unchanged.
4. Check processing in **App Store Connect → Apps → SOLE → TestFlight**, then confirm the intended tester group.

## Device checks

Start offline and open **Practice → First ollie**. Try a two-thumb catch in both stances. Complete a Street run and a Challenge. In **Explore pier**, take a photo and check **Files → On My iPhone → SOLE → Photos**. Switch apps and resume, then relaunch and check that settings persist.
