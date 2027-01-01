# SOLE for iPhone and iPad

The app bundles [SOLE.html](../outputs/SOLE.html) with its game assets and credits. It uses WebKit, requires iOS or iPadOS 16.4 or later, and runs offline. Portrait orientation pauses skating and displays the rotation prompt.

## Run locally

Open `ios/SOLE.xcodeproj` in Xcode and run the **SOLE** scheme. The checked-in game is ready to use. After editing the web game, rebuild it from `work/` with Node 22.

```sh
npm ci
npm run build
npm test
```

Run `./ios/testflight.sh --check` from the repository root to create an unsigned Release archive under `ios/build/`. It checks the device families, executable, assets, bundle ID, version and build number, and compares the embedded HTML byte for byte with the standalone game. If you change project settings in `ios/project.yml`, regenerate the project with `xcodegen generate --spec ios/project.yml`.

Select an iPhone or iPad simulator in Xcode and choose **Product → Test** to check portrait launch, Practice mode, rotation and return to the menu. The [iOS build workflow](../.github/workflows/ios.yml) runs those checks on both device families and builds the unsigned device target. It has read-only repository access and uses no Apple credentials.

## TestFlight

Use [a supported version of Xcode](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) with the iOS SDK. Sign in under **Xcode → Settings → Accounts** with access to the Apple Developer team. Confirm the app's [App Store Connect record](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/) and registered bundle ID. The project defaults to `com.xlyk.sole` for development. The release command requires the actual ID and team explicitly.

From the repository root, set `TEAM_ID`, `BUNDLE_ID`, an unused positive integer `BUILD_NUMBER`, and optionally `VERSION` (defaults to `1.0`). For API key authentication, set `ASC_KEY_PATH`, `ASC_KEY_ID` and `ASC_ISSUER_ID` in the local shell. Keep the private key outside the repository.

- `./ios/testflight.sh --archive` creates and verifies a signed archive in `ios/build/`.
- `./ios/testflight.sh --upload` creates a fresh verified archive and uploads it to App Store Connect. It does not submit the app for public release or change tester groups.

Check processing under **App Store Connect → Apps → SOLE → TestFlight**. Check [tester group assignment](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) after processing.

## Device checks

1. Start offline in portrait, rotate to landscape and enter Practice. Try both thumbs in Free skate and First ollie.
2. Enable haptics on a supported iPhone and land a trick. Change stance, switch apps and return. Check that settings persist after relaunch.
3. Open the sun menu and save a 4K photo. Verify that the share sheet opens on both iPhone and iPad, including when dismissed without saving.
4. Rotate during a Street run and resume. Finish a five-trick Challenge and retry it.
