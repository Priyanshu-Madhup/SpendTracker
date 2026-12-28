#!/bin/sh
# Builds SpendTracker.apk (reads bank SMS) and SpendTracker-share-only.apk (no permission).
# Needs: openjdk, aapt, dalvik-exchange, zipalign, apksigner, android-sdk-platform-23.
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf out && mkdir -p out/classes out/test out/gen
VERSION=${VERSION:-22}
NATIVE=22 # raise to the new VERSION whenever src/ or the manifest changes: those need a new APK
node test/logic.test.js
javac --release 8 -d out/test src/com/priyanshu/spend/Ledger.java test/LedgerTest.java
java -cp out/test LedgerTest
# the screens bundle that installed apps pick up by themselves
mkdir -p out/web && cp assets/* out/web/ && echo "$VERSION" > out/web/version.txt && echo "$NATIVE" > out/web/native.txt
# installed apps refuse any one file of 1 MiB or more
for f in out/web/*; do [ "$(wc -c < "$f")" -lt 1048576 ] || { echo "$f is too large"; exit 1; }; done
(cd out/web && zip -q ../web.zip *)
aapt package -f -m -M AndroidManifest.xml -S res -I "$JAR" -J out/gen
javac --release 8 -classpath "$JAR" -d out/classes src/com/priyanshu/spend/*.java out/gen/com/priyanshu/spend/R.java
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/classes
KS=${KEYSTORE:-debug.keystore}
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias debug -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Spend Tracker"
mkdir -p out/lite && grep -vE '(READ|RECEIVE)_SMS' AndroidManifest.xml > out/lite/AndroidManifest.xml
for v in SpendTracker SpendTracker-share-only; do
  M=AndroidManifest.xml
  [ "$v" = SpendTracker-share-only ] && M=out/lite/AndroidManifest.xml
  aapt package -f -M "$M" -A assets -S res --version-code "$VERSION" --version-name "$VERSION.0" --replace-version -I "$JAR" -F out/$v.unaligned
  (cd out && aapt add $v.unaligned classes.dex >/dev/null)
  zipalign -f 4 out/$v.unaligned out/$v.apk
  apksigner sign --ks "$KS" --ks-pass pass:android out/$v.apk
  apksigner verify out/$v.apk
done
keytool -importkeystore -noprompt -srckeystore "$KS" -srcstorepass android -destkeystore out/key.p12 -deststoretype pkcs12 -deststorepass android 2>/dev/null
openssl pkcs12 -in out/key.p12 -nocerts -nodes -passin pass:android -out out/key.pem
openssl dgst -sha256 -sign out/key.pem -out out/web.zip.sig out/web.zip
rm out/key.p12 out/key.pem
javac --release 8 -d out/test src/com/priyanshu/spend/Update.java test/UpdateTest.java
java -cp out/test com.priyanshu.spend.UpdateTest "$KS" "$VERSION"
ls -l out/*.apk
