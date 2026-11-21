# v2 update, November 21, 2026

The older sections below describe the delivered v1.4 baseline. See LIVE-BACKEND.md for the current hosted schema, auth limits, real staff access, subscription administration and remaining release checks. No zero-vulnerability guarantee is made.

# نتائج التحقق | الإصدار 1.1.0

تاريخ الفحص: 21 نوفمبر 2026. Node.js 22.23.5، Vite 6.4.6، Chrome محلي. النتائج محلية، وليست قبولاً لـ Supabase المستضاف.

## النتائج الفعلية

- `npm test`: **13 مجموعة ناجحة، صفر فشل**.
- `npm run test:ui` مع `CHROME_BIN`: نجح ملفا تفاعل الواجهة القديم والإضافات، دون أخطاء JavaScript غير معالجة.
- `npm run build`: نجح. ملف JavaScript نحو 449 KB قبل الضغط و128.5 KB gzip، بجانب CSS والخطوط المحلية.
- `npm audit --audit-level=moderate`: صفر ثغرات معلنة وقت الفحص. ليس ضماناً أمنياً دائماً.
- إعادة تثبيت الحزم والاختبارات والبناء من مجلد تسليم نظيف جزء من فحص الحزمة النهائية.

## الحسابات والأمان المحلي

الاختبارات الأصلية تغطي القروش ونهاية الأشهر والسنة الكبيسة وحالات الأقساط والمؤشرات والقوالب والأرقام المصرية وتوقيت القاهرة. SQL الفعلي يعمل في PGlite مع Auth محاكى، مع حذف سطر تحميل pgcrypto فقط. يغطي إنشاء التاجر، RLS، تقييد ترقية الباقة، حد active، منع العلاقات العابرة للتجار، rollback، السداد الجزئي والكامل، التكرار والتجاوز وإكمال العقد.

الإضافات المختبرة:

- إيصال مقدم وإيصالات أقساط وعكس بأرقام متسلسلة؛ إعادة الطلب لا تكرر الإيصال أو الحركة.
- عكس الدفعة يعيد المستحق ويحفظ الأصل، ويرفض العكس المكرر وعكس دفعة من جدول سابق.
- تاريخ وطريقة المقدم، ورفض تاريخ مستقبلي وتفاصيل مختلفة عند إعادة نفس الطلب، دون عميل أو عقد يتيم.
- متابعة ووعد سداد، ورفض الوعد دون تاريخ أو المتابعة لعميل تاجر آخر.
- إعادة جدولة عقد جزئي: الصفوف القديمة لا تتغير، والرصيد الحالي يظل 65 في حالة الاختبار، دون عد مزدوج. منع التحصيل على الجدول المستبدل.
- تعليم التعثر وإعادة التفعيل بسجل مستقل، ومنع عمليات تاجر آخر.
- CSV مع خلايا مقتبسة وأسطر داخل الخلية، هاتف عربي، تكرار داخلي، وتحييد الصيغ في التصدير. دفعة استيراد فيها تكرار تُلغى كلها، وإعادة نفس الطلب الصحيح لا تضيف نسخة ثانية.
- بقاء `collectedThisMonth` من payments فقط، وعرض المقدمات والعكس وصافي النقد بصورة منفصلة.
- فحص checksum وتلف JSON، وتصدير snapshot من استعلام واحد.
- استعادة كاملة باستخدام الكود الإداري نفسه إلى قاعدة محلية ثانية: مقارنة كل صف في الجداول العشرة، رفض هدف غير فارغ، ثم تحصيل تجريبي يتابع رقم الإيصال التالي.
- ترقية schema v1 على بيانات قديمة، مع بقاء الدفعة والرصيد وإصدار إيصال للمقدم والدفعة.

**الأقفال مكتوبة لكن الاختبارات المحلية متسلسلة. لا اختبار حمل متزامن متعدد الاتصالات.**

## تفاعل الواجهة والمقاسات

- التدفقات الأصلية: المعاينة، سداد جزئي بطريقة InstaPay، تحديث التحصيل، عقد لعميل موجود وآخر جديد، كشف الحساب، طباعة PDF، الإعدادات والخروج.
- وضع نسيان كلمة المرور يعرض البريد دون حقل كلمة مرور قديمة. لم تُرسل رسالة حقيقية.
- حفظ متابعة، عكس دفعة، عرض سند العكس وطباعة PDF، إعادة جدولة، تعثر وإعادة تفعيل.
- رفض CSV مكرر، معاينة ملف صحيح، تأكيد الاستيراد، تنزيل JSON وقراءة محتواه ثم فحصه في الواجهة.
- حساب تجريبي فارغ: يظهر إرشاد أول عقد، ثم يختفي بعد إنشاء العقد.
- لا تمرير أفقي للصفحة عند 320 و390 و1440 CSS px. النوافذ الطويلة تمرر رأسياً ويمكن الوصول لزر الحفظ.
- فحص فعلي للصور: أدوات البيانات، نموذج إعادة الجدولة أعلى وأسفل النافذة، الإيصال على الهاتف، إرشاد أول عقد، وPDF سند العكس. الملفات في `verification/`.

## ما لم يثبت بعد

- Supabase Auth/API المستضاف، بريد التأكيد والاستعادة، روابط الرجوع على نطاق حي، وإعداد RLS الفعلي في مشروع المستخدم.
- صلاحيات الاتصال الإداري وتعطيل user triggers وتهيئة هوية Auth لاستعادة نسخة إلى مشروع Supabase آخر.
- تحميل واقعي أو شبكة تفقد الاستجابة أو عدة اتصالات PostgreSQL متزامنة.
- أجهزة iOS/Android فعلية، قارئ شاشة أو طابعة فعلية.
- تحويل أموال أو ردها، إرسال واتساب أو قراءته، اعتماد ضريبي للإيصال أو تدقيق أمني مستقل.

راجع `ACCEPTANCE.md` قبل البيانات الحقيقية، و`BACKUP.md` قبل أي استعادة. العميل يستورد CSV للعملاء الجدد فقط، ولا يستورد مديونية قديمة آلياً. نشر الكود أو رفع zip ليس نشر التطبيق ولا اختبار Supabase.


## v1.2.0 mobile and brand verification, 2026-11-21

- 13 automated test groups pass. Both browser regression scripts pass at 320, 390 and 1440 pixels.
- Production manifest, all declared icons, service-worker registration/control and offline root-shell reload pass. Static asset matching ignores response Vary headers so offline JS/CSS resolve correctly. No private/API runtime caching.
- Actual Chrome PWA install and launch pass in a clean persistent browser profile. The browser app's user display preference is set to standalone and matchMedia confirms standalone after launch, not CSS display-mode emulation. Screenshot is desktop Chrome at a mobile-sized viewport, not a physical Android home-screen test.
- Complete source read back from GitHub was reconstructed in a separate directory: npm ci, 13 test groups, production build, fresh Android project generation/sync and PWA install/offline test all pass.
- Dependency audit reports zero vulnerabilities.
- First Android build stopped on Java 11. A portable Temurin JDK 21 and Android SDK 36/build-tools 36 were then installed, licenses accepted, and assembleDebug passed with 93 tasks. The 5,034,439-byte debug APK passes apksigner v2 verification; package app.waad.ledger, version 1.2.0/code12, min SDK 24/Android 7.0. SHA-256: 72ea574e826c5e1f437f181af6f82a677f9c7a3d7ad7ea7d812a6f50dbe8d825.
- No live HTTPS hosting or Supabase project is configured. Native auth callback links, physical Android installation, native downloads/printing, launcher/splash appearance and release signing remain unverified. See MOBILE.md.

## v1.3.0

- 16 unit/database groups pass, including durable demo storage and account-bound outbox retry/conflict/isolation tests.
- Existing UI suites pass. New production browser suite passes local customer portal/read-only checks, reminder review/demo-send guard, offline collection persistence across reload, and unstretched login logo at 360x780, 360x800, 412x915 and desktop.
- Native Android launch resources now use a fixed 120dp square vector centered on a solid background, not a full-screen stretched bitmap.
- Native Classic SPP/ESC-POS plugin compiles in a successful assembleDebug. No physical printer output or Android 12 permission acceptance has been tested.
- APK 1.3.0/code20 signature verifies and certificate matches the original 1.2.0 APK.
- Live financial sync, actual shareable customer links, automated WhatsApp, BLE compatibility and physical printer acceptance are not complete. See FEATURES-MOBILE.md.

- All changed GitHub source files were read back. One closing-brace indentation differs in localFirst.js, with no semantic change. Reconstructed returned source passes the 16 tests, production build and Android sync.
- An Android 11 software emulator accepted APK installation, but platform services repeatedly disappeared while booting without hardware acceleration. Launch/splash pixels were not verified, and no native screenshot is represented as verified. Emulator was stopped. A physical-phone check of the updated centered splash is still required.
- APK size 4,897,566 bytes; SHA-256 241da12323e3192293e7be0c3965c7b6a16a5a19ba5202e91a984e8bcd9e85fa. Drive download matches the local APK.

## v1.4.0

- 18 test groups pass, including exact flat-per-deal margin, bounds, rounding and demo role permissions.
- Existing UI tests pass at 320/390/1440. Pricing/staff UI tests pass at mobile/desktop: apply computed price, edit final total, save local quote, hide management/profit tools for collector, and record payments as collector.
- Margin is flat per deal, not APR or reducing-balance interest. Original financial formulas and schema are unchanged. Real RPC receives only its existing parameters; cost/rate metadata persists in demo only.
- Staff views are demo UI/handler guards, not secure multi-user accounts. Production membership/RLS/RPC/actor audit remains unimplemented, not merely untested.
- Android 1.4.0/code30 assembles and uses the same signing certificate as 1.2/1.3. Native phone/printer/splash acceptance remains unverified as described above.

- Read back all 16 v1.4 source changes from GitHub and compared them with the tested source. Reconstructed returned code passes all 18 tests, production build, pricing/staff mobile/desktop UI checks, actual browser PWA install/standalone/offline checks, and zero-vulnerability audit.
- v1.4 APK Drive download SHA-256 matches the original: 82a280fda10216964ca812cdcdb412653cec2cb817cdc0b742535c71499a594a (5,062,427 bytes).
