# التشغيل والبناء والنشر

## المتطلبات

- Node.js 22.
- مشروع Supabase لتشغيل المصادقة والغرف وRealtime ووظيفة اللعبة.
- قيمتا العميل: `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY`.

## الفحص محلياً

```sh
npm install
npm run build
npm run prepare:static
```

ينشئ `prepare:static` مجلد `public/` من ملفات المصدر. هذا المجلد ناتج بناء ولا يُحفظ في Git.

## تجهيز GitHub Pages

```sh
SUPABASE_URL="https://YOUR_PROJECT.supabase.co" \
SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY" \
npm run prepare:github-pages
```

ينسخ سكربت التجهيز ملفات التطبيق والخريطة والأصول إلى `public/`، ويحوّل المسارات المحلية إلى مسارات نسبية مناسبة لمشروع GitHub Pages، ثم ينشئ `public/config.json`.

## النشر إلى GitHub Pages

1. خزّن `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` في GitHub Actions Secrets.
2. ادفع التغييرات إلى `main` أو شغّل workflow يدوياً.
3. راجع workflow **Lunaris checks** للتأكد من نجاح الفحوصات.
4. راجع workflow **Deploy Lunaris to GitHub Pages** وتأكد من نجاح مرحلتي البناء والنشر.
5. نجاح النشر يعني نشر الملفات الثابتة؛ لا يثبت أن كل تدفقات اللعب تعمل ميدانياً.

## Vercel

يحتفظ المستودع بملف `vercel.json` وواجهة `api/config.ts`. يستخدم إعداد Vercel مجلد `public/` كمجلد إخراج. لا تغيّر هذا المسار دون مراجعة سكربتات التجهيز وإعدادات المشروع.

## Supabase

- ملفات `supabase/migrations/` سجل تغييرات قاعدة البيانات؛ لا تحذف ترحيلاً سبق تطبيقه.
- وظيفة `supabase/functions/lunaris-game/index.ts` هي مصدر وظيفة اللعبة المنشورة.
- يتطلب النشر الآلي للوظيفة عبر `.github/workflows/deploy-supabase-game.yml` السر `SUPABASE_ACCESS_TOKEN`. إذا لم يكن موجوداً، يتخطى workflow النشر ويصدر تحذيراً.
- يمكن نشر الوظيفة من لوحة Supabase أو CLI عند الحاجة، مع إبقاء `verify_jwt` مفعلاً.
- لا تضع مفتاح `service_role` في كود المتصفح أو ملفات Git؛ يجب أن يبقى في أسرار بيئة الخادم.
- نشر GitHub Pages لا يطبق ترحيلات Supabase تلقائياً.

## تنظيم الملفات

- ملفات المصدر في الجذر و`js/` و`assets/` و`supabase/`.
- ملفات التوثيق في `docs/`.
- أدوات الفحص والتجهيز في `scripts/`.
- إعدادات CI والنشر في `.github/workflows/`.
- `public/` مجلد مؤقت يولّده البناء، ولا يُرفع إلى Git.

## قواعد السلامة

- لا ترفع `.env` أو مفاتيح خاصة إلى Git.
- لا تحذف أو تنقل ملفات قبل تحديث جميع المراجع وتشغيل الفحوصات.
- لا تحذف ملفات migrations بعد تطبيقها.
- لا تعتبر نجاح build دليلاً على نجاح deploy، ولا تعتبر نجاح deploy دليلاً على نجاح اختبار المباراة.
