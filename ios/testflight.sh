#!/bin/bash
# Archive the checked-in standalone game. Upload only with the explicit flag.
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in
  --check|--archive|--upload) mode=$1 ;;
  *) echo "Usage: $0 --check | --archive | --upload" >&2; exit 2 ;;
esac

if [[ -z "${DEVELOPER_DIR:-}" && -d /Applications/Xcode.app/Contents/Developer ]]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi

plutil -lint SOLE/Info.plist SOLE.xcodeproj/project.pbxproj
test -s ../outputs/SOLE.html || { echo "Build SOLE.html from work/ first." >&2; exit 1; }
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
project=(-project SOLE.xcodeproj -scheme SOLE -configuration Release
  -destination 'generic/platform=iOS' -derivedDataPath "$PWD/build/DerivedData")
if [[ "$mode" == --check ]]; then
  label=unsigned
  signing=(CODE_SIGNING_ALLOWED=NO)
else
  : "${TEAM_ID:?Set TEAM_ID to the Apple Developer team ID}"
  : "${BUNDLE_ID:?Set BUNDLE_ID to the registered app identifier}"
  : "${BUILD_NUMBER:?Set BUILD_NUMBER to an unused positive integer}"
  VERSION=${VERSION:-1.0}
  [[ "$TEAM_ID" =~ ^[A-Z0-9]{10}$ && "$BUNDLE_ID" =~ ^[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$ &&
     "$BUILD_NUMBER" =~ ^[1-9][0-9]*$ && "$VERSION" =~ ^[0-9]+([.][0-9]+){0,2}$ ]] ||
    { echo "Invalid team, bundle ID, build number or version." >&2; exit 2; }

  auth=(-allowProvisioningUpdates)
  if [[ -n "${ASC_KEY_PATH:-}${ASC_KEY_ID:-}${ASC_ISSUER_ID:-}" ]]; then
    : "${ASC_KEY_PATH:?Provide the absolute path to the private key outside the repo}"
    : "${ASC_KEY_ID:?Provide the key ID}"
    : "${ASC_ISSUER_ID:?Provide the issuer ID}"
    [[ -f "$ASC_KEY_PATH" && -r "$ASC_KEY_PATH" ]] || { echo "Cannot read the specified key." >&2; exit 2; }
    auth+=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
  fi
  label=$BUILD_NUMBER
  signing=("${auth[@]}" DEVELOPMENT_TEAM="$TEAM_ID" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID"
    CURRENT_PROJECT_VERSION="$BUILD_NUMBER" MARKETING_VERSION="$VERSION")
fi

mkdir -p build
out=$(mktemp -d "$PWD/build/SOLE-$label.XXXXXX")
archive="$out/SOLE.xcarchive"
xcodebuild "${project[@]}" "${signing[@]}" -archivePath "$archive" archive
app="$archive/Products/Applications/SOLE.app"
cmp ../outputs/SOLE.html "$app/SOLE.html"
test -s "$app/SOLE" && test -s "$app/Assets.car" || { echo "Missing executable or assets." >&2; exit 1; }
verify_field() {
  local actual
  actual=$(plutil -extract "$1" raw "$app/Info.plist")
  [[ "$actual" == "$2" ]] || { echo "Expected $1=$2, found $actual." >&2; exit 1; }
}
verify_field CFBundleSupportedPlatforms.0 iPhoneOS
verify_field UIDeviceFamily.0 1
verify_field UIDeviceFamily.1 2
for field in CFBundleIdentifier CFBundleShortVersionString CFBundleVersion; do
  value=$(plutil -extract "ApplicationProperties.$field" raw "$archive/Info.plist")
  verify_field "$field" "$value"
  echo "$field = $value"
done
if [[ "$mode" != --check ]]; then
  verify_field CFBundleIdentifier "$BUNDLE_ID"
  verify_field CFBundleShortVersionString "$VERSION"
  verify_field CFBundleVersion "$BUILD_NUMBER"
  codesign --verify --strict "$app"
fi
echo "Verified $archive"
if [[ "$mode" == --upload ]]; then
  cat > "$out/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
  plutil -lint "$out/ExportOptions.plist"
  xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$out/ExportOptions.plist" \
    -exportPath "$out/export" "${auth[@]}"
  echo "Check build $BUILD_NUMBER in App Store Connect → TestFlight for processing status."
fi
