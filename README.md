# ARK: Survival Evolved Discord Player Logger

سكريبت Node.js خفيف لمراقبة سيرفر ARK (Fjordur) عبر RCON وإرسال إشعارات دخول وخروج اللاعبين إلى Discord Webhook، مهيأ للنشر المجاني على Render.

## التشغيل المحلي (اختياري)

1. ثبّت المكتبات:
   ```bash
   npm install
   ```
2. انسخ `.env.example` إلى `.env` وأدخل قيم `RCON_PASSWORD` و `WEBHOOK_URL`.
3. شغّل المشروع (يتطلب Node.js 20.6+ لقراءة `.env` مباشرة):
   ```bash
   node --env-file=.env index.js
   ```

## خطوات النشر على Render (مجاني)

1. ارفع ملفات المشروع إلى مستودع (Repository) على GitHub (تأكد من عدم رفع ملف `.env`).
2. في لوحة تحكم **Render**، اختر **New +** ثم **Web Service** واربطه بمستودع GitHub.
3. اضبط الإعدادات كالتالي:
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. من تبويب **Environment** أضف المتغيرات التالية:
   - `RCON_PASSWORD` = كلمة مرور الـ RCON من لوحة Nitrado
   - `WEBHOOK_URL` = رابط الـ Discord Webhook
   - *(اختياري)* `RCON_HOST` و `RCON_PORT` إذا تغيّر عنوان أو منفذ السيرفر لاحقاً.
5. اضغط **Deploy Web Service**.

## منع توقف السيرفر (Keep Alive)

1. بعد اكتمال النشر، انسخ رابط الخدمة من Render (مثل `https://your-service.onrender.com`).
2. أنشئ مهمة مجدولة مجانية على **cron-job.org** لإرسال طلب `GET` إلى الرابط كل **10 دقائق**.
3. عند فتح الرابط ستظهر لك حالة السيرفر بالشكل التالي:
   `ARK Logger Running | Online: 0/16`
