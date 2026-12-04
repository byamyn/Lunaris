# التشغيل والبناء والنشر

## المتطلبات

- Node.js 22
- مشروع Supabase
- قيمتا الإعداد العامتان: `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY`

## الفحص محلياً

```sh
npm install
npm run build
npm run prepare:static
```

ينشئ الأمر مجلد `public/` محلياً. هذا المجلد ناتج بناء ولا يُحفظ في Git.

## النشر إلى GitHub Pages

1. احفظ القيمتين `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` في GitHub Actions Secrets.
2. ادفع التغييرات إلى فرع `main`.
3. يشغّل GitHub Actions فحوصات المشروع، ثم يجهز ملفات Pages وينشرها.
4. تابع النتيجة من تبويب Actions. لا يُعد التعديل منشوراً حتى ينجح بناء Pages والنشر.

## Vercel وSupabase

إعداد Vercel وواجهة `api/config.ts` محفوظان للتوافق مع النشر الحالي على Vercel. لا تستخدم مفتاح `service_role`؛ الواجهة تحتاج فقط المفتاح العام publishable.

توفّر Supabase المصادقة وقاعدة البيانات وRealtime ووظيفة `lunaris-game`. يجب نشر وظيفة Supabase وترحيلاتها بشكل منفصل عن GitHub Pages.

## ملاحظات

- لا ترفع `.env` أو أسرار الاتصال إلى Git.
- لا تحذف ملفات الترحيلات التي سبق تطبيقها.
- محرك اللعبة المشترك موجود في `supabase/functions/_shared/engine.js`.
