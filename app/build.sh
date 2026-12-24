#!/bin/bash
# 설치 파일 만들기(서명 전): app/build/unsigned.apk. 안드로이드 SDK가 있는 GitHub Actions에서 돌린다.
# URL=주소 를 주면 그 주소를 여는 시험용을 만든다
set -euo pipefail
cd "$(dirname "$0")"
bt=$(ls -d "$ANDROID_HOME"/build-tools/3[5-9]* | sort -V | tail -1)
jar=$ANDROID_HOME/platforms/android-35/android.jar
rm -rf build && mkdir -p build/res/values build/res/drawable-nodpi build/classes
cp ../client/public/icon-512.png build/res/drawable-nodpi/picture.png
echo "<resources><string name=\"url\">${URL:-https://jaehun-213.github.io/island-farm-pvp/}</string></resources>" > build/res/values/url.xml
sed "s|<application|<application ${URL:+android:debuggable=\"true\" android:usesCleartextTraffic=\"true\"}|" AndroidManifest.xml > build/AndroidManifest.xml
"$bt/aapt2" compile --dir res -o build/a.zip
"$bt/aapt2" compile --dir build/res -o build/b.zip
"$bt/aapt2" link -o build/raw.apk -I "$jar" --manifest build/AndroidManifest.xml --java build --min-sdk-version 30 --target-sdk-version 35 build/a.zip build/b.zip
javac --release 11 -cp "$jar" -d build/classes MainActivity.java build/io/github/jaehun213/islandstakes/R.java
"$bt/d8" --release --min-api 30 --lib "$jar" --output build $(find build/classes -name '*.class')
(cd build && zip -q raw.apk classes.dex)
"$bt/zipalign" -f -p 4 build/raw.apk build/unsigned.apk
