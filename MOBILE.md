# v2.0.1: separate founder dashboard

Founder administration has moved to the standalone `/admin.html` entry on the website. It is not linked in the merchant app and its code is not included in the Android merchant-only build. Google OAuth returns to that exact page. The server still checks the immutable founder UUID before returning merchant lists/stats or allowing subscription/access changes. A guessed URL is not authorization. Non-founders see an access-denied page without admin data. No new financial or ledger access is granted by this move.

Dashboard: merchant search and access/Pro filters, aggregate counters, manual refresh timestamp, subscription controls and suspend/restore controls. Existing transactionally tested server guards remain unchanged. All control changes require a review form and reason. No automatic refresh or continuous monitoring is claimed.

Local dashboard tests cover signed-out/non-founder/founder views, no admin fetch for rejected users, filters, cancel and 320/390px widths. APK build excludes admin HTML/JS. Older notes describing an in-app founder panel are superseded by this update.

# Android v2 Google pilot update

The current APK adds external-browser Google sign-in with exact `app.waad.ledger://auth/callback` return, app-held PKCE code exchange, strict callback scheme/host/path matching, and warm/cold launch handlers. Supabase allows this exact redirect. App backups are disabled in the generated Android manifest. No token from a deep link is accepted. Browser and App plugins are installed from the lockfile.

Built with JDK21/SDK36, using the same Android debug certificate as the previous pilot. This is not a Play Store release or a production signing key. Actual installed-device Google completion remains unverified. Test it before relying on the APK for real onboarding. Email/password auth is disabled on the server and removed from current login UI.

The older notes below are historical. Their missing-native-auth statements are superseded by the implementation above, but the installed-device acceptance is still outstanding.

# v2 update, November 21, 2026

The older sections below describe the delivered v1.4 baseline. See LIVE-BACKEND.md for the current hosted schema, auth limits, real staff access, subscription administration and remaining release checks. No zero-vulnerability guarantee is made.

# وعد على الموبايل | الإصدار 1.3.0

## PWA

نفس تطبيق React + Vite، دون Next.js. الهوية وعد بأصول SVG الأصلية، وأيقونات PNG فعلية 192 و512. ملف `public/manifest.webmanifest` يطلب عرض standalone ولغة عربية وRTL.

```sh
npm ci
npm run build
npm run preview
```

للتثبيت على موبايل حقيقي: انشر مجلد `dist` على نطاق HTTPS عند جذر الموقع `/`، ثم افتح الرابط في Chrome على Android واختر «تثبيت وعد» أو تثبيت التطبيق من قائمة المتصفح. على iPhone استخدم مشاركة ثم إضافة للشاشة الرئيسية. رابط GitHub أو ZIP على Drive ليس رابط تشغيل. لا يوجد نطاق حي منشور لهذه النسخة بعد.

يُسجل Service Worker في production فقط. يُخزن ملفات الواجهة الثابتة والخط والأيقونات، ولا يخزن استجابات Supabase أو بيانات العملاء أو طلبات التحصيل. أول فتح يحتاج إنترنت. دون إنترنت تفتح الواجهة فقط؛ لا تسجيل دخول حي أو تحصيل أو طابور عمليات مؤجلة. تسجيل الدخول التجريبي محلي وليس دليلاً على عمل Supabase.

التحديث الجديد ينتظر. يظهر زر تطبيق التحديث مع تنبيه لحفظ الإدخال المفتوح قبل إعادة التحميل. لا يتم استبدال الشاشة المفتوحة قسراً. يجب تقديم `sw.js` و`index.html` بسياسة عدم التخزين الطويل على الاستضافة؛ ملفات assets ذات الأسماء المرقمة يمكن تخزينها طويلاً.

### التحقق

`npm run test:pwa` بعد البناء. لتشغيل Chrome المثبت بدلاً من متصفح Playwright اضبط `CHROME_BIN`. اختبار نافذة التطبيق يحتاج جلسة رسومية؛ على Linux دون شاشة يمكن استخدام `HEADED=1 xvfb-run -a npm run test:pwa`.

تم التحقق محلياً من manifest وكل الأيقونات، تسجيل وتحكم Service Worker، عدم وجود أخطاء قابلية تثبيت في Chrome، تثبيت فعلي بملف متصفح نظيف، ثم اختيار عرض التطبيق كنافذة مستقلة وإطلاقه والتحقق من display-mode standalone دون محاكاة CSS. صورة `waad-installed-standalone-390.png` من هذه النافذة بحجم موبايل. هذا اختبار Desktop Chrome بحجم موبايل، وليس اختبار هاتف Android أو إضافة فعلية إلى شاشته الرئيسية. تم التحقق من إعادة تحميل الواجهة دون شبكة وفحص محتوى الكاش الثابت.

## Android / Capacitor

الإعدادات: `app.waad.ledger`، اسم التطبيق «وعد»، `webDir: dist`، scheme داخلي HTTPS. تحتاج Node 22+ وJDK 21 وAndroid SDK platform 36 وbuild-tools المناسبة لـ Gradle، مع Android Studio موصى به.

```sh
npm ci
npm run android:init
npm run android:sync
npm run android:open
# أو على Linux/macOS بعد ضبط JAVA_HOME وANDROID_HOME:
npm run android:debug
```

`android:init` ينشئ مشروع Android من قالب Capacitor المقفل في package-lock ثم يضع هوية وعد ورقم الإصدار. مجلد `android` مولد وغير متتبع في المستودع، ومرفق في ZIP للتفقد. `android:sync` يعيد بناء الويب ونسخه إلى المشروع. ملف debug المتوقع بعد نجاح البناء: `android/app/build/outputs/apk/debug/app-debug.apk`. لا ترفع مفاتيح التوقيع أو local.properties أو caches إلى GitHub.

تم `cap add android` و`cap sync android` بنجاح. بعد توقف المحاولة الأولى على Java 11، تم تجهيز JDK 21 محمول وAndroid SDK platform/build-tools 36 وقبول التراخيص، ثم نجح `assembleDebug` فعلياً. APK تجريبي موقع باسم `waad-v1.2.0-debug.apk`، حجمه 5,034,439 بايت، ويمر بفحص `apksigner verify` بتوقيع APK v2. الحزمة `app.waad.ledger` والإصدار 1.2.0/code 12، والحد الأدنى Android 7.0/API 24.

لم يُختبر التثبيت أو التشغيل على هاتف حقيقي أو محاكي، ولا زر الرجوع أو التنزيل والطباعة داخل Android. اتصال Supabase غير مضبوط: استخدم «معاينة الواجهة ببيانات تجريبية» للتجربة، وليس بيانات تجارية حقيقية. يلزم إعداد واختبار روابط تأكيد البريد واسترجاع كلمة المرور داخل التطبيق الأصلي قبل قبول استخدام حقيقي. لا توجد مزاعم نجاح Auth حي أو API أو بريد.

للتثبيت: نزّل APK على هاتف Android وافتحه من تطبيق التنزيلات، ثم اسمح لهذا المصدر بالتثبيت إذا طلب Android ذلك. الملف موقع بمفتاح debug مؤقت، وليس مفتاح إصدار إنتاج؛ لا تعتمد عليه لتحديث إنتاج مستقبلي فوق نفس التثبيت. إزالة التطبيق قد تمسح بياناته المحلية. لا توقف فحوص الحماية العامة للهاتف.

SHA-256: `72ea574e826c5e1f437f181af6f82a677f9c7a3d7ad7ea7d812a6f50dbe8d825`.

الأيقونات وشاشة البداية تستخدم ملفات وعد، لكن عرض splash والأيقونة التكيفية يحتاج مراجعة على جهاز بعد اكتمال البناء. هذه تهيئة Android وليست نسخة Play Store جاهزة. يلزم توقيع إصدار release واختبار قبول مستقل قبل التوزيع.

ملفات PNG الأصلية مضمنة دون فقد داخل `scripts/prepare-brand.mjs` وتُكتب كملفات حقيقية قبل كل build وقبل تهيئة Android. النسخة ZIP تتضمن الملفات أيضاً. المستودع يحتفظ بالمصدر النصي للأصول لتسهيل النقل، ولا تحتاج مكتبات صور أو إنترنت لتوليدها.

## تحديث 1.3.0

الإصدار الحالي code 20 موقع بنفس شهادة debug للإصدار السابق. أصلح bitmap شاشة البداية الممدود واستبدله برمز vector مربع ومركزي. تفاصيل الميزات التجريبية وحدود الخادم والطابعات في FEATURES-MOBILE.md. بيانات APK وSHA أعلاه تخص بناء 1.2 السابق، وليست بصمة 1.3.

APK 1.3.0: 4,897,566 بايت. SHA-256: `241da12323e3192293e7be0c3965c7b6a16a5a19ba5202e91a984e8bcd9e85fa`. فحص صورة شاشة البداية على جهاز فعلي ما زال مطلوباً؛ المحاكي غير المسرّع لم يكمل تشغيل خدمات Android باستقرار، فلا توجد لقطة أصلية مؤكدة لشاشة البداية.

## 1.4.0

حاسبة هامش الصفقة ومعاينة الموظفين في PRICING-STAFF.md. code30 بنفس شهادة debug السابقة. لا توجد طبقة صلاحيات موظفين إنتاجية حتى الآن.
