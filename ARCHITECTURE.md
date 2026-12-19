# ARCHITECTURE — معمارية المشروع

## 1. الفكرة

موقع ثابت يتولّد من Astro، يخدم محتوى عربي RTL، ويفصل بين:

1. **المحتوى** (JSON في `src/data`).
2. **التصميم** (مكوّنات Astro + Tailwind).
3. **السلوك** (سكربتات خفيفة: قائمة جوال، وضع داكن، تصفية، معرض).
4. **التحقق** (سجل مصادر وتقارير).

لا يوجد خادم ديناميكي، ولا قاعدة بيانات، ولا نماذج تُرسل بيانات. هذا يقلل سطح الهجوم ويحافظ على الاستضافة المجانية.

## 2. تدفق البناء

```
src/styles/global.css (tokens + components)
        │
        ├─ tailwindcss CLI (content: src/**) ──► src/styles/site.css (compiled)
        │
Astro pages ──► HTML/CSS/JS static ──► dist/ ──► GitHub Pages ──► HTTPS
```

`npm run build` ينفذ `build:css` ثم `astro build`. هذا يضمن أن كل utilities المطلوبة موجودة في CSS المُصدَّر.

## 3. طبقات المحتوى

- `person.json`: هوية وصفة ووظائف وفجوات.
- `sources.json`: مصدر، ناشر، نوع، رابط، تاريخ نشر، تاريخ تحقق، معلومات مستخرجة، ملاحظات، درجة ثقة.
- `timeline.json`: أحداث بتاريخ ونوع ومصدر.
- `interventions.json`: تصريحات/متابعات منشورة مع تحفظ.
- `news.json`: بنداء إعلامي مع تصنيف وحالة تحقق.
- `services.json`: بطاقات خدمات مع حالة (متاح/قيد مراجعة/قيد اعتماد) وهل هناك نموذج.
- `gallery.json` / `videos.json`: بنود بمعرّفات وصور/فيديوهات عند الرفع.
- `updates.json`: سجل تغييرات.
- `site.json`: بيانات الموقع والهوية والتواصل.

كل بند يحمل `sourceId` أو رابطًا، وتُترجم هذه المعرفات إلى رابط مصدر عبر `SourceLink.astro`.

## 4. التصميم

- اتجاه RTL بالكامل (`dir="rtl"`، `lang="ar"`).
- خط Cairo محلي (woff2 variable) بترخيص OFL، مع fallbacks.
- لوحة ألوان: navy #0A1731، gold #B89A58، ivory #F8F5EF، أبيض.
- وضع داكن عبر كلاس `dark` على `<html>` ومتغيرات CSS مُدارة.
- تأثيرات خفيفة: hover، reveal بـ IntersectionObserver، وكلها تُعطَّل مع `prefers-reduced-motion`.
- لا مكتبات أنیمیشن خارجية؛ السلوك بـ CSS/JS مضمّن.

## 5. السلوك والوصول

- قائمة جوال: زر بـ aria-expanded/aria-controls، إغلاق بـ Escape واختيار رابط.
- الوضع الداكن: يُحفظ في localStorage (اختيار فقط) ويُقرأ من prefers-color-scheme.
- التصفية: input + select يظهران/يخفون عناصر بـ data-filter-item، مع شريط حالة live-region.
- المعرض: `<dialog>` مع prev/next وإغلاق بالضغط خارج المحتوى.
- كل الصفحات: رابط تجاوز، تركيز مرئي، تسميات ARIA، وصور بديلة.

## 6. SEO والبيانات المنظمة

- canonical، Open Graph، Twitter Card، meta description، robots.
- JSON-LD: `Person` (بالبيانات المؤكدة فقط) + `WebSite` على الرئيسية.
- sitemap-index (مع استثناء صفحات قانونية noindex) وrobots.txt.
- الصفحات القانونية noindex لتثبيت الحدود.

## 7. الأمن والخصوصية

- لا مفاتيح أو أسرار في المستودع.
- لا جمع بيانات مستخدمين، لا نماذج، لا أدوات تتبع.
- localStorage للتخطيط فقط.
- روابط خارجية بـ rel="noopener noreferrer nofollow".
- لا ربط بـ POMS أو بيانات مواطنين.
- GitHub Pages يوفّر HTTPS.

## 8. الاختبار والجودة

- Playwright: Chromium/Firefox، سطح/هاتف/لوحة، فحص 404، تفاعلات، تصفية، معرض، مود.
- axe: لا مخالفات critical/serious.
- Lighthouse: أهداف ≥90 في الأداء/الوصول/أفضل الممارسات/SEO.
- فحص روابط داخلية عبر `page.request`.

## 9. القرارات الكامنة

- **لا استخدام شعارات غير مؤكدة**: شعارات المجلس/الحزب تُضاف فقط بملف معتمد وصلاحية واضحة.
- **لا تعميم**: ما لم يتحقق يُكتب كغياب/قيد تحقق.
- **لا نماذج**: تُفتح بعد مراجعة الخصوصية والأمن.
- **صور المعرض/الفيديو**: بنود جاهزة لكنها «قيد الرفع» حتى وصول الملفات المعتمدة.
