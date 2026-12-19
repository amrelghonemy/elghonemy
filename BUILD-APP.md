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
> JDK 17 (Temurin) في `~/jdk17-current`، وAndroid SDK في `~/Library/Android/sdk`.
> ملحوظة: قالب Capacitor 9 الحالي محتاج Java 21 وحزمة `platforms;android-37.0`
> (قناة Preview)، فالبناء المحلي بالـJDK 17 وSDK 35 الحاليين لا يكفي — البناء السحابي
> أدناه هو المسار المعتمد حالياً.
> iOS لسه محتاج تثبيت Xcode كامل من App Store (تسجيل دخول Apple ID تفاعلي).

> **حالة البناء السحابي:** ‏https://github.com/amrelghonemy/elghonemy
> بناء Android نجح (APK ‏15MB + AAB) وتم تنزيل الناتج في مجلد `dist/`،
> وبناء iOS نجح مرة واحدة كـIPA غير موقّع ثم أُوقف بناءً على الطلب.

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

## البناء أونلاين مجاناً (GitHub Actions) — الطريقة المفضلة

المشروع مهيأ بـ GitHub Actions في `.github/workflows/`:
`build-android.yml` (APK + AAB على لينكس سحابي) و`build-ios.yml` (IPA على ماك سحابي).

1. اعمل مستودع جديد على GitHub وارفع المشروع:
   ‏`git remote add origin https://github.com/<username>/elghonemy.git`
   ‏`git push -u origin main`
2. من تبويب **Actions** اختر الـ workflow ودوس **Run workflow** (أو اعمل تاج `v1.0` فيتحرك لوحده).
3. نزّل الناتج من صفحة التشغيل (Artifacts):‏ `elghonemy-debug-apk` و`elghonemy-release-aab-unsigned` و`elghonemy-ios-unsigned-ipa`.

ملاحظات مهمة:

- المستودع **العام (public)** بياخد دقائق GitHub Actions مجاناً بلا حدود (بما فيها ماكات iOS)، أما الخاص فاستهلاكه محدود شهرياً (وماكات iOS بتستهلك أسرع). كود المشروع مفيهوش أسرار، فالعام مناسب هنا.
- الـAPK الـdebug جاهز للتثبيت مباشرة على أي أندرويد. الـAAB الـrelease **من غير توقيع** — قبل رفعه على Google Play لازم توقّعه بمفتاحك (keystore) مرة واحدة وتحتفظ به.
- ملف IPA الناتج **من غير توقيع** — التثبيت على آيفون حقيقي محتاج توقيع Apple (شهادات موقعة تُضاف كـ Secrets في GitHub لاحقاً)، ويصلح حالياً للتجربة/التحقق من البناء فقط.
- بديل آخر مجاني: Codemagic (باقة مجانية محدودة الدقائق) — يصلح لو احتجت بناءً أسرع من غير GitHub.
