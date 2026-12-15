This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## رفع صور المنتجات من Google Sheets

1. افتح شيت المنتجات ثم **Extensions → Apps Script**. الصق محتوى [product-images.gs](google-apps-script/product-images.gs) واحفظه. لو عندك دالة `onOpen` موجودة بالفعل، احتفظ بها وأضف داخلها الاستدعاء `rzAddProductImagesMenu_();`، واحذف تعريف `onOpen` من النسخة الجديدة قبل اللصق.
2. في **Apps Script → Project Settings → Script properties**، أضف `CLOUDINARY_API_KEY` و`CLOUDINARY_API_SECRET` من صفحة **API Keys** في Cloudinary. لو بتستخدم حساب Cloudinary مختلف، أضف كمان `CLOUDINARY_CLOUD_NAME`. بيانات Cloudinary بتتحفظ في إعدادات مشروع السكربت، ومحررو الشيت عندهم صلاحية تعديل المشروع المرتبط به.
3. اعمل Refresh للشيت وافتح **📷 صور المنتجات → رفع صورة**. وافق على صلاحيات Google أول مرة. اختار صف المنتج واسحب ملف الصورة، أو اختاره من الجهاز، أو الصق الصورة أو رابطها المباشر داخل اللوحة. الحد الأقصى للملف المرفوع من الجهاز 8 ميجابايت.
4. السكربت يكتب الرابط في عمود `image` وينقل التحديد لأول منتج بعده من غير صورة في نفس التاب. لو فيه صورة بالفعل، اللوحة هتطلب تأكيد الاستبدال. الموقع بيقرأ تحديثات الشيت على دورة تحديث مدتها خمس دقائق تقريبًا.

لو المنتج مكرر في `Sheet1` وتاب الفئة بنفس المعرّف والاسم والمقاس، ارفع الصورة من تاب الفئة لأن الموقع بيعرض نسخة المنتج منه.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
