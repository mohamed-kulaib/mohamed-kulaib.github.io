# CHANGELOG — سجل التعديلات

النموذج: [الإصدار] - [التاريخ] - [الملخص]

## V1 Beta — 2026-12-19
- موقع تعريفي/CV عربي RTL (Astro 5 + Tailwind) مع صفحات: الرئيسية، السيرة، العمل النيابي، العمل الحزبي، الإعلامي، دليل الخدمات، التواصل، المصادر، والسياسات/الأهلية/التراخيص.
- هوية كحلية/ذهبية/عاجية وخط Cairo محلي (OFL)، وضع داكن، قائمة جوال، معرض/تكبير، تصفية، خط زمني، احترام تقليل الحركة.
- ربط بوابات الشكاوى والخريجين المباشرة مع ملاحظة خصوصية (Google Apps Script).
- نشر تجريبي على GitHub Pages مع شعار Beta و`noindex` مؤقت.
- CI/CD: CI على كل push/PR، ونشر على `main` بعد نجاح البناء والاختبارات؛ `develop/v2-cms` للتطوير.
- إصلاحات: روابط صفحات/أصول، OG 404، تحديث اختبار الرئيسية بعد إزالة الصورة غير المعتمدة.

## V2 CMS — 2026-12-19 (تحضير على `develop/v2-cms`)
- ترقية Astro إلى 7 واختبار 29/29 على Chromium سطح؛ إصلاح OG إلى `.png`.
- `npm audit`: 47 → 44 (4 منخفضة، 28 متوسطة، 12 عالية)؛ الإنتاج 4 متوسطة عبر svgo (build-time).
- إضافة ARCHITECTURE-V2 وPERMISSIONS-MATRIX وSECURITY وFREE-TIER-LIMITS.
- **لم** يُدمج V2 أو يُنشر؛ يلزم مشروع Supabase/بيانات مصادقة من المالك (انظر KNOWN-ISSUES).

## مستقبلي
- M02: Supabase Auth/RLS/schema؛ M03-M08: لوحة/محتوى/وسائط/هوية/نشر/نسخ؛ M09-M11: إصلاحات/اختبارات/تسليم.

## CMS — publication safety
- Persist a local publication journal before updating the Git ref; confirm deployed content, resume after reload and retain later edits.
- Restore compatible content revisions from Git history into a draft without rewriting Git history or deleting assets.
- Remove the legacy persistent publication key; use a fine-grained key in memory with a 15-minute idle limit and manual lock.
