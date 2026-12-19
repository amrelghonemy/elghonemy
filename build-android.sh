#!/bin/zsh
# بناء تطبيق الغنيمي لأندرويد على هذا الجهاز (MacBook Neo)
# الاستخدام: ./build-android.sh [debug|release]
set -e
export JAVA_HOME="$HOME/jdk17-current"
export ANDROID_SDK_ROOT="$HOME/Library/Android/sdk"
cd "$(dirname "$0")/android"

case "${1:-debug}" in
  debug)   ./gradlew assembleDebug --no-daemon ;;
  release) ./gradlew bundleRelease --no-daemon ;;
  *) echo "الاستخدام: ./build-android.sh debug|release"; exit 1 ;;
esac

echo "--- الناتج ---"
find app/build/outputs -name "*.apk" -o -name "*.aab" | while read -r f; do ls -lh "$f"; done
