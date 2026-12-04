# التشغيل والبناء والنشر

## المتطلبات

- Node.js 22.
- مشروع Supabase عند تشغيل وظائف الحسابات والغرف والأصول.
- قيمتا الإعداد العامتان: `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY`.

## الفحص محلياً

```sh
npm install
npm run build
npm run prepare:static
```

ينشئ `prepare:static` مجلد `public/` من ملفات المصدر. هذا المجلد ناتج بناء ولا يُحفظ في Git.

## تجهيز GitHub Pages

على Linux/macOS أو بيئة shell:

```sh
SUPABASE_URL="https://YOUR_PROJECT.supabase.co" \
SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY" \
npm run prepare:github-pages
```

ينسخ سكربت التجهيز ملف `Lunaris-forest.html` مع بقية الأصول، ويحوّل المسارات المحلية إلى مسارات نسبية مناسبة لمشروع GitHub Pages، ثم ينشئ `public/config.json`.

## النشر إلى GitHub Pages

1. خزّن `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` في GitHub Actions Secrets.
2. ادفع التغييرات إلى `main`.
3. شغّل workflow الفحوصات ثم workflow النشر.
4. تحقق من نجاح مرحلتي build وdeploy في Actions قبل اعتبار التغيير منشوراً.

## Vercel

يحتفظ المستودع بملف `vercel.json` وواجهة `api/config.ts`. يستخدم Vercel مجلد `public/` كمجلد إخراج. لا تغيّر هذا المسار دون مراجعة سكربت `prepare:vercel` وإعدادات المشروع.

## Supabase

- ملفات `supabase/migrations/` سجل تغييرات قاعدة البيانات؛ لا تحذف ترحيلاً سبق تطبيقه.
- وظيفة `supabase/functions/lunaris-game/` معطّلة حالياً وتعيد HTTP 410، وليست محرك Multiplayer.
- لا تضع مفتاح `service_role` في كود المتصفح أو ملفات Git.
- نشر GitHub Pages لا يطبّق ترحيلات Supabase تلقائياً.

## قواعد السلامة

- لا ترفع `.env` أو مفاتيح خاصة إلى Git.
- لا تحذف ملفات أو تنقلها قبل تحديث كل المراجع واختبار build والنشر.
- لا تعدّ نجاح build دليلاً على نجاح deploy؛ تحقق من حالة كل job.
