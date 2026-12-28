#!/bin/bash
# Corre a app num simulador de iPhone e tira fotografias aos ecrãs (em ios/build/ecras). Precisa de um Mac com Xcode.
set -euo pipefail
cd "$(dirname "$0")/.."
APP=build/sim/FishIO.app
mkdir -p "$APP" build/ecras

xcrun --sdk iphonesimulator clang -target "$(uname -m)-apple-ios15.0-simulator" -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
  -fobjc-arc -Wall -framework Foundation -framework UIKit -framework WebKit main.m FishViewController.m -o "$APP/FishIO"
cp Info.plist "$APP/"
codesign --force --sign - "$APP"

SIM=$(xcrun simctl list devices available -j | python3 -c 'import json,sys
d = json.load(sys.stdin)["devices"]
print(next(x["udid"] for r in sorted(d, reverse=True) if ".iOS-" in r for x in d[r] if x["name"].startswith("iPhone")))')
xcrun simctl boot "$SIM"
xcrun simctl bootstatus "$SIM" -b >/dev/null
xcrun simctl install "$SIM" "$APP"

echo "1) servidor de teste que só acorda ao fim de 40 s"
python3 teste/servidor_falso.py 8765 40 > build/ecras/servidor.log 2>&1 &
SERVIDOR=$!
xcrun simctl launch "$SIM" io.fish.privado -endereco http://127.0.0.1:8765/
sleep 20; xcrun simctl io "$SIM" screenshot build/ecras/1-a-acordar.png
sleep 40; xcrun simctl io "$SIM" screenshot build/ecras/2-acordado.png
kill "$SERVIDOR"

echo "2) o jogo verdadeiro"
xcrun simctl terminate "$SIM" io.fish.privado
xcrun simctl launch "$SIM" io.fish.privado
sleep 75; xcrun simctl io "$SIM" screenshot build/ecras/3-jogo.png
