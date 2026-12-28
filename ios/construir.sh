#!/bin/bash
# Constrói ios/build/fish-io.ipa. Precisa de um Mac com Xcode. Não leva assinatura de programador:
# a ferramenta de instalação (ex.: Sideloadly) assina com o teu Apple ID.
set -euo pipefail
cd "$(dirname "$0")"
APP=build/Payload/FishIO.app
rm -rf build && mkdir -p "$APP"

xcrun --sdk iphoneos clang -arch arm64 -miphoneos-version-min=15.0 -isysroot "$(xcrun --sdk iphoneos --show-sdk-path)" \
  -fobjc-arc -Wall -framework Foundation -framework UIKit -framework WebKit -framework AuthenticationServices main.m FishViewController.m -o "$APP/FishIO"

cp Info.plist "$APP/"
plutil -lint "$APP/Info.plist"
for par in "60x60@2x:120" "60x60@3x:180" "76x76@2x~ipad:152" "83.5x83.5@2x~ipad:167"; do
  sips -z "${par##*:}" "${par##*:}" ../public/icon-512.png --out "$APP/AppIcon${par%%:*}.png" >/dev/null
done
codesign --force --sign - "$APP" # assinatura local (ad hoc)
(cd build && zip -qry fish-io.ipa Payload)
echo "Feito: ios/build/fish-io.ipa"
