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
project=(-project SOLE.xcodeproj -scheme SOLE -configuration Release -destination 'generic/platform=iOS')
if [[ "$mode" == --check ]]; then
  xcodebuild "${project[@]}" -derivedDataPath "$PWD/build/DerivedData" CODE_SIGNING_ALLOWED=NO build
  cmp ../outputs/SOLE.html build/DerivedData/Build/Products/Release-iphoneos/SOLE.app/SOLE.html
  exit 0
fi

: "${TEAM_ID:?Set TEAM_ID to the Apple Developer team ID}"
: "${BUNDLE_ID:?Set BUNDLE_ID to the registered app identifier}"
: "${BUILD_NUMBER:?Set BUILD_NUMBER to an unused positive integer}"
[[ "$TEAM_ID" =~ ^[A-Z0-9]{10}$ && "$BUNDLE_ID" =~ ^[a-zA-Z0-9-]+([.][a-zA-Z0-9-]+)+$ && "$BUILD_NUMBER" =~ ^[1-9][0-9]*$ ]] ||
  { echo "Invalid team, bundle ID or build number." >&2; exit 2; }

auth=(-allowProvisioningUpdates)
if [[ -n "${ASC_KEY_PATH:-}${ASC_KEY_ID:-}${ASC_ISSUER_ID:-}" ]]; then
  : "${ASC_KEY_PATH:?Provide the absolute path to the private key outside the repo}"
  : "${ASC_KEY_ID:?Provide the key ID}"
  : "${ASC_ISSUER_ID:?Provide the issuer ID}"
  [[ -r "$ASC_KEY_PATH" ]] || { echo "Cannot read the specified key." >&2; exit 2; }
  auth+=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi

mkdir -p build
out=$(mktemp -d "$PWD/build/SOLE-$BUILD_NUMBER.XXXXXX")
archive="$out/SOLE.xcarchive"
xcodebuild "${project[@]}" "${auth[@]}" -archivePath "$archive" \
  DEVELOPMENT_TEAM="$TEAM_ID" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" MARKETING_VERSION="${VERSION:-1.0}" archive
app="$archive/Products/Applications/SOLE.app"
cmp ../outputs/SOLE.html "$app/SOLE.html"
codesign --verify --strict "$app"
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
