# وعد على الموبايل | الإصدار 1.2.0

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

تم `cap add android` و`cap sync android` بنجاح. محاولة assembleDebug توقفت فعلياً لأن البيئة بها Java 11 بينما Android Gradle يطلب 17 على الأقل؛ ملفات Capacitor الحالية تضبط الترجمة على Java 21. ANDROID_HOME غير مضبوط ولم يُعثر على SDK في المسارات المفحوصة. لم ينتج APK، ولم يُختبر تثبيت Android أو الأداء أو زر الرجوع أو التنزيل والطباعة على جهاز. يلزم أيضاً إعداد واختبار روابط Supabase لتأكيد البريد واسترجاع كلمة المرور داخل التطبيق الأصلي قبل قبول استخدام حقيقي. لا توجد مزاعم نجاح Auth حي أو API أو بريد.

الأيقونات وشاشة البداية تستخدم ملفات وعد، لكن عرض splash والأيقونة التكيفية يحتاج مراجعة على جهاز بعد اكتمال البناء. هذه تهيئة Android وليست نسخة Play Store جاهزة. يلزم توقيع إصدار release واختبار قبول مستقل قبل التوزيع.
