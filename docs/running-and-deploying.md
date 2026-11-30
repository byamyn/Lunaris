# تشغيل Lunaris ونشرها

## محلياً (بدون Supabase)
```sh
npm install
npm test          # اختبارات المحرك والغرف
npm start         # يبني ثم يشغّل الخادم مع LUNARIS_DEV_AUTH=1
```
افتح `http://localhost:3001/play`. لتجربة 6 لاعبين افتح 6 نوافذ تصفح خاصة (لكل نافذة هوية ضيف مستقلة)، أنشئ غرفة في الأولى وادخل بالرمز من البقية.

## بيئة الإنتاج
| المتغير | الوصف |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | للتحقق من رموز الدخول (لا تُكشف للمتصفح أبداً) |
| `WEB_ORIGIN` | أصول CORS مفصولة بفواصل إن كانت الواجهة على نطاق آخر |
| `PORT` | منفذ الخادم |
| `LUNARIS_DEV_AUTH` | **لا تفعّله في الإنتاج** (يقبل ضيوفاً مجهولين) |

الواجهة الحالية تستعمل هوية ضيف؛ لربط Supabase اجعل صفحة الدخول تضع رمز الجلسة في `window.LUNARIS_TOKEN` قبل تحميل `play.js`.

## النشر
الخادم يحتفظ بالغرف في الذاكرة ويحتاج **نسخة واحدة** (لا توسّع أفقي دون Redis adapter ومخزن حالة). `Dockerfile` جاهز:
```sh
docker build -t lunaris . && docker run -p 8080:8080 -e SUPABASE_URL=... -e SUPABASE_SERVICE_ROLE_KEY=... lunaris
```
يعمل على Render / Railway / Fly.io كخدمة ويب (WebSocket مدعوم). ضع HTTPS أمام الخادم.

## غير منجز بعد
حفظ المباريات في Supabase (المخطط جاهز في `supabase/migrations` لكن الخادم لا يكتب فيه)، واستعادة الغرف بعد إعادة تشغيل الخادم، وشاشة تسجيل الدخول الحقيقية.
