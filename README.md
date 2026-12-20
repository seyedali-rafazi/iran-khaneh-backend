# بکند ایران‌خانه (NestJS + PostgreSQL / Neon)

این بکند اختصاصی برای پروژه `tarkhineh-front-React` با **NestJS** و **Prisma + PostgreSQL (Neon)** پیاده‌سازی شده و دقیقاً سه قابلیت اصلی را پوشش می‌دهد:

1. **ثبت نام، ورود و مدیریت پروفایل کاربر (JWT + HttpOnly Cookie)**
2. **ذخیره و مدیریت علاقه‌مندی‌ها (Favorites)**
3. **ثبت و پیگیری تیکت‌های پشتیبانی (Tickets)**

---

## راه‌اندازی سریع

### ۱. تنظیم اتصال دیتابیس Neon
در فایل `backend/.env` مقدار `DATABASE_URL` را با آدرس اتصال Neon PostgreSQL خود جایگزین کنید:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
JWT_SECRET="یک-کلید-امن-و-طولانی"
JWT_EXPIRES_IN="7d"
PORT=4000
FRONTEND_URL="http://localhost:3000"
```

### ۲. ساخت کلاینت Prisma و اعمال جداول روی Neon

```bash
cd backend
npm install
npm run prisma:generate
npm run prisma:push
```

### ۳. اجرای سرور

```bash
# حالت توسعه
npm run start:dev

# بیلد و اجرای پروداکشن
npm run build
npm run start:prod
```

سرور روی آدرس `http://localhost:4000/api` بالا می‌آید.

---

## لیست APIها

### سلامت سرور
- `GET /api/health` — بررسی وضعیت اجرا بودن سرور

### احراز هویت (`/api/auth`)
- `POST /api/auth/register` — ثبت نام (`{ name, phoneNumber, password }`)
- `POST /api/auth/login` — ورود با شماره موبایل یا ایمیل (`{ phoneNumber, password }`)
- `POST /api/auth/logout` — خروج و پاک کردن کوکی
- `GET /api/auth/me` — دریافت اطلاعات کاربر لاگین‌شده و علاقه‌مندی‌ها *(نیاز به توکن/کوکی)*
- `PATCH /api/auth/me` — بروزرسانی پروفایل (`{ name?, email?, phoneNumber?, address?, avatarUrl? }`) *(نیاز به توکن/کوکی)*

### علاقه‌مندی‌ها (`/api/favorites`) — *همه نیاز به لاگین دارند*
- `GET /api/favorites` — لیست علاقه‌مندی‌های کاربر
- `POST /api/favorites/toggle` — اضافه/حذف محصول از علاقه‌مندی‌ها (`{ productId, title?, description?, price?, offPrice?, discount?, category?, foodGroup?, imageLink? }`)
- `DELETE /api/favorites/:productId` — حذف یک محصول از علاقه‌مندی‌ها

### تیکت‌های پشتیبانی (`/api/tickets`)
- `POST /api/tickets` — ثبت تیکت جدید (`{ fullName, email?, phone?, subject, message }`) *(برای مهمان و کاربر لاگین‌شده)*
- `GET /api/tickets/my` — لیست تیکت‌های کاربر لاگین‌شده *(نیاز به لاگین)*
- `GET /api/tickets/:id` — مشاهده جزئیات یک تیکت *(صاحب تیکت یا ادمین)*
- `GET /api/tickets` — لیست تمام تیکت‌ها *(فقط ADMIN)*
- `PATCH /api/tickets/:id/reply` — پاسخ به تیکت و تغییر وضعیت *(فقط ADMIN)*

---

## اتصال فرانت‌اند (`tarkhineh-front-React`)
فایل `tarkhineh-front-React/.env.local` ساخته شده است:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

سرویس‌های متصل‌شده:
- `src/services/apiClient.ts`
- `src/services/userAuthService.ts`
- `src/services/foodService.ts` (تابع `getUserFavourit`)
- `src/services/ticketService.ts`
- `src/components/call/CalllLayout.tsx` (فرم تماس با ما → `POST /api/tickets`)
