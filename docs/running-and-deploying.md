# تشغيل Lunaris ونشرها

## المتطلبات

- Node.js 22
- مشروع Supabase
- مشروع Vercel مرتبط بمستودع GitHub

## الإعداد

1. فعّل Anonymous Sign-Ins من إعدادات Supabase Auth حتى يتمكن الضيوف من الدخول.
2. أضف في إعدادات Vercel متغيري البيئة:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
3. تأكد من نشر Edge Function باسم `lunaris-game` ومن وجود ملفاتها في `supabase/functions/lunaris-game`.
4. لا تضع مفتاح `service_role` في ملفات الواجهة أو في المستودع.\n5. مصدر محرك اللعبة الوحيد هو `supabase/functions/_shared/engine.js`؛ يُنسخ تلقائياً إلى ملفات الواجهة أثناء إعداد بناء Vercel.

## الفحص محلياً

```sh
npm install
npm run build
npm run prepare:vercel
```

يُنشأ مجلد `public` تلقائياً للنشر، وهو ناتج بناء لا يُحفظ في Git.

## النشر

ادفع التغييرات إلى فرع `main`. يتحقق GitHub Actions من صياغة JavaScript وTypeScript، ثم يتولى Vercel بناء ونشر الواجهة وواجهات API.

## البنية الحالية

اللعب الجماعي يُدار عبر Supabase Edge Function وRealtime. لم يعد خادم Socket.IO القديم أو واجهة `/play` المنفصلة جزءاً من التطبيق النشط.
