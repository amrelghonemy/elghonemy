# الغنيمي — بناء تطبيق الموبايل (Android + iOS)

المشروع ده Capacitor بيغلّف تطبيق الويب اللي في مجلد `www/` (نفس الواجهة والوظائف) في تطبيق أصلي:
`android/` لمشروع Android (Gradle) و`ios/` لمشروع Xcode (Swift Package Manager، من غير CocoaPods).

- اسم التطبيق: **الغنيمي**
- App ID / Bundle ID: `com.elghonemy.app`
- البيانات بتتخزن محلياً في التطبيق (localStorage جوه WebView) — من غير سيرفر.

## المتطلبات على الجهاز اللي هتبني عليه

Android: ‏JDK 17 + Android Studio (مع Android SDK).
iOS: ‏Xcode 15+ على macOS (و fall-back لجهاز حقيقي أو محاكي iOS).

> **تم تجهيز بيئة Android على الجهاز الحالي (MacBook Neo) بتاريخ 19 ديسمبر 2026:**
> JDK 17 (Temurin) في `~/jdk17-current`، وAndroid SDK في `~/Library/Android/sdk`
> (الحزم: `platforms;android-35`، `build-tools;35.0.0`، `platform-tools`).
> للبناء استخدم `./build-android.sh debug` أو `./build-android.sh release` من مجلد المشروع.
> iOS لسه محتاج تثبيت Xcode كامل من App Store (تسجيل دخول Apple ID تفاعلي).

## أي تعديل على تطبيق الويب

1. عدّل الملفات في `www/` فقط (`index.html`، `styles.css`، `app.js`).
2. شغّل المزامنة: `bun run sync` (أو `npx cap sync`).
   ده بيحدّث `android/app/src/main/assets/public` و`ios/App/App/public` تلقائياً.

## بناء Android

```bash
cd android
./gradlew assembleDebug      # APK تجريبي: app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease      # AAB للنشر على Google Play (محتاج توقيع release)
npm run open:android         # فتح المشروع في Android Studio
```

أذونات الموقع (GPS) مضافة أصلاً في `AndroidManifest.xml` وبتتطلب إذن المستخدم عند الضغط على «استخدم موقعي الحالي».

## بناء iOS

```bash
npm run open:ios            # فتح ios/App في Xcode
```

في Xcode: اختر فريق التوقيع (Signing) لحساب Apple Developer بتاعك على Target `App`،
وبعدين Archive للبناء والنشر على TestFlight/App Store. إذن الموقع مكتوب أصلاً في `Info.plist`
برسالة عربية واضحة للمستخدم.

## ملاحظة

المشروع اتجهز واتعملت له مزامنة كاملة على الجهاز ده، لكن بناء APK/IPA فعلي محتاج
JDK+Android SDK وXcode (مش متوفرين هنا) — ابنِ على جهازك بعد تثبيتهم.
