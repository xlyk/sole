#!/bin/bash
# Expand the engine shipped with the native release. No network or account required.
set -euo pipefail
cd "$(dirname "$0")"
shasum -a 256 -c native.sha256
if [[ ! -d SOLE.xcframework ]]; then
  ditto -x -k SOLE.xcframework.zip .
fi
shasum -a 256 -c engine.sha256
plutil -lint SOLE/SOLE-Info.plist SOLE/SOLE.entitlements PrivacyInfo.xcprivacy \
  SOLE.xcodeproj/project.pbxproj SOLE.xcframework/Info.plist MoltenVK.xcframework/Info.plist
for library in SOLE.xcframework/ios-arm64/libgodot.a MoltenVK.xcframework/ios-arm64/libMoltenVK.a; do
  lipo "$library" -verify_arch arm64
done
