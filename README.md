# Lunaris

لعبة ذئب مستذئب أونلاين، بواجهة عربية RTL وتجربة مصممة للهواتف.

## النسخة المعتمدة: الخريطة

تمت إعادة الفرع الرئيسي `main` إلى نسخة **الخريطة** بتاريخ **4 ديسمبر 2026، 06:42:32 صباحاً بتوقيت الجزائر**.

- كوميت الأساس: [الخريطة](https://github.com/byamyn/Lunaris/commit/93c29e8547210e056abc886090a079e736fe8d82)
- SHA: `93c29e8547210e056abc886090a079e736fe8d82`
- هذه هي نقطة الأساس المعتمدة لملفات اللعبة. أي تحديث لاحق لملف README لا يغيّر ملفات اللعبة الموجودة في كوميت الأساس.

## ابدأ من هنا

- الواجهة: `index.html`
- التنسيقات: `styles.css` (ملف واحد لواجهة اللعبة)
- أصول اللعبة: `assets/`
- منطق الواجهة: `js/`
- منطق المباراة على الخادم: `supabase/functions/lunaris-game/`
- محرك القواعد المشترك: `supabase/functions/_shared/engine.js`
- قاعدة البيانات: `supabase/migrations/`

## أوامر المشروع

```sh
npm install
npm run build
npm test
npm run prepare:static
```

لنشر GitHub Pages، أضف GitHub Actions Secrets التالية ثم ادفع إلى `main`:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

## التوثيق

- [بنية المشروع](docs/architecture.md)
- [التشغيل والنشر](docs/running-and-deploying.md)
- [قواعد اللعبة](docs/game-rules.md)

## تنبيه أمني

لا تضع مفتاح Supabase `service_role` في ملفات الواجهة أو GitHub. استخدم المفتاح العام publishable فقط.
