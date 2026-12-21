import { PrismaClient } from '@prisma/client';
import { UserRole } from '../src/auth/roles';

const prisma = new PrismaClient();

function resolveEmail(): string | null {
  const args = process.argv.slice(2);

  for (const arg of args) {
    if (arg.startsWith('--email=')) {
      return arg.slice('--email='.length).trim().toLowerCase();
    }
  }

  const firstPositional = args.find((arg) => !arg.startsWith('-'));
  if (firstPositional) {
    return firstPositional.trim().toLowerCase();
  }

  if (process.env.SUPER_ADMIN_EMAIL) {
    return process.env.SUPER_ADMIN_EMAIL.trim().toLowerCase();
  }

  return null;
}

async function main() {
  const email = resolveEmail();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('❌ لطفاً یک ایمیل معتبر وارد کنید.');
    console.error('نحوه استفاده:');
    console.error('  npm run promote:super-admin -- user@example.com');
    console.error('  یا:');
    console.error('  npm run promote:super-admin -- --email=user@example.com');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
    },
  });

  if (!user) {
    console.error(`❌ کاربری با ایمیل "${email}" در دیتابیس پیدا نشد.`);
    console.error('ابتدا با این ایمیل در سایت ثبت‌نام کنید و سپس دوباره این اسکریپت را اجرا کنید.');
    process.exit(1);
  }

  if (user.role === UserRole.SUPER_ADMIN) {
    console.log(`ℹ️ کاربر "${user.name || user.email}" از قبل سوپر ادمین (2) است.`);
    return;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { role: UserRole.SUPER_ADMIN },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
      role: true,
    },
  });

  console.log('✅ ارتقا به سوپر ادمین با موفقیت انجام شد!');
  console.log('---------------------------------------');
  console.log(`ID:    ${updated.id}`);
  console.log(`Name:  ${updated.name || '-'}`);
  console.log(`Email: ${updated.email}`);
  console.log(`Phone: ${updated.phoneNumber || '-'}`);
  console.log(`Role:  ${updated.role} (سوپر ادمین)`);
  console.log('---------------------------------------');
}

main()
  .catch((err) => {
    console.error('❌ خطا در اجرای اسکریپت:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
