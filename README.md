<div align="center" dir="rtl">

<img src="public/pwa-192x192.png" alt="مكتبتي" width="96" height="96" style="border-radius: 24px;" />

# مكتبتي

**نظام ويب ذكي لإدارة مكاتب الطباعة والاستنساخ الجامعية — سريع، أنيق، ويعمل مباشرة كـ PWA على iPhone وAndroid والكمبيوتر بدون تنزيل تطبيق.**

[![Web App & PWA](https://img.shields.io/badge/Platform-Web%20%2B%20PWA-38BDF8?style=for-the-badge)](https://macro-binder-lvc14.web.app)
[![RTL Arabic](https://img.shields.io/badge/Language-العربية%20RTL-2DD4BF?style=for-the-badge)](#المميزات)
[![Firebase](https://img.shields.io/badge/Backend-Firebase-0EA5E9?style=for-the-badge)](#النشر-على-رابط-مختصر)

</div>

<div dir="rtl">

---

## عن المنصة

تُتيح **مكتبتي** لأصحاب المكاتب الجامعية ومراكز الاستنساخ استقبال طلبات الطباعة من الطلاب مباشرة عبر رمز **QR** بدون تسجيل دخول للزبون، مع تسعير تلقائي لحظي، عدّ صفحات ملفات **PDF** داخل المتصفح، تتبّع حي لحالة الطلب، ودعم كامل للطباعة المباشرة عبر **AirPrint** و**Windows/macOS**.

---

## المميزات

| القسم | أبرز الإمكانيات |
| :--- | :--- |
| **إدارة الطلبات (بالوسط)** | استقبال لحظي مع تنبيه صوتي، بحث وتصفية حسب الحالة، إضافة طلب يدوي، طباعة وصل AirPrint، إشعار واتساب جاهز، حذف طلب واحد أو تصفير القائمة. |
| **الباركود (QR)** | توليد باركود مخصص للمكتبة مع الشعار، نسخ الرابط، **طباعة الملصق مباشرة**، تصدير `PNG` أو `PDF A4`، مشاركة أصلية، ومعاينة صفحة الزبون. |
| **صفحة الزبون المباشرة** | فتح عبر `/?shop=<slug>` بدون حساب، رفع ملفات حتى `50MB` (مع عدّ صفحات PDF تلقائي)، تسعير مباشر، رقم طلب تسلسلي (`#1, #2...`)، وتتبّع حي من 4 مراحل. |
| **الطابعات** | إعداد طابعات الأسود والأبيض والملوّن وملاحظات التشغيل مع اختبار طباعة AirPrint مباشر. |
| **الأسعار والإحصائيات** | مؤشرات اليوم والأسبوع والشهر، تسعير مرن (عادي، وجهين، ملوّن، تجليد)، أوقات الدوام، ومفتاح فتح/إغلاق المكتبة. |
| **الإعدادات والمظهر** | رفع صورة/شعار المكتبة مباشرة، شريط تحكم حي بشفافية الزجاج (`Liquid Glass`)، أصوات تفاعلية واهتزاز، ربط حساب Google أو وضع الضيف، وسياسة الخصوصية. |
| **تثبيت iOS & Android** | تطبيق ويب تقدمي (`PWA`) بملف Manifest وأيقونات Safe-Zone ودعم وضع الشاشة الكاملة على Safari (`Add to Home Screen`). |

---

## النشر على رابط مختصر

المشروع مجهّز بملفات النشر الجاهزة لكل من **Firebase Hosting** و**Vercel** و**Netlify / Cloudflare Pages**:

### Firebase Hosting (الرابط المختصر: `https://macro-binder-lvc14.web.app`)

```bash
npm install
npm run build
firebase deploy --only hosting,firestore:rules,storage
```

> **ملاحظات قبل الإطلاق العام:**
> - فعّل **Firebase Storage** من لوحة تحكم Firebase لتعمل ميزة رفع الملفات من صفحة الزبون (وفي حال عدم تفعيله يظهر تلقائياً زر إرسال الطلب عبر واتساب كبديل فوري).
> - لنشر دالة التنظيف التلقائي للملفات القديمة (بعد 7 أيام): `cd functions && npm install && cd .. && firebase deploy --only functions`.
> - يُنصح بمراجعة قواعد `firestore.rules` و`storage.rules` قبل التوسّع في الاستخدام العام.

---

<div align="center">

### <span style="color:#38BDF8">للتواصل مع المطور</span>

<br />

<a href="https://wa.me/9647746088000" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 10px;text-decoration:none;">
  <img src="https://img.shields.io/badge/WhatsApp-%2B9647746088000-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" alt="WhatsApp" height="44" />
</a>
<a href="https://instagram.com/0nusn" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 10px;text-decoration:none;">
  <img src="https://img.shields.io/badge/Instagram-0nusn-E4405F?style=for-the-badge&logo=instagram&logoColor=white" alt="Instagram" height="44" />
</a>

</div>

</div>
