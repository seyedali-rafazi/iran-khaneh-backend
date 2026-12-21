import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import { UserRole } from './roles';

const EMAIL_VERIFY_EXPIRY_HOURS = 24;
const EMAIL_VERIFY_EXPIRY_MS = EMAIL_VERIFY_EXPIRY_HOURS * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateVerificationToken() {
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + EMAIL_VERIFY_EXPIRY_MS);
  return { rawToken, tokenHash, expiresAt };
}

function normalizeEmail(raw?: string): string | null {
  const trimmed = raw?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizePhone(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/\s+/g, '');
  return trimmed ? trimmed : null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  private signToken(userId: string, role: number): string {
    return this.jwtService.sign({ sub: userId, role });
  }

  private async buildUserResponse(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phoneNumber: true,
        email: true,
        address: true,
        avatarUrl: true,
        role: true,
        isEmailVerified: true,
        createdAt: true,
        favorites: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            productId: true,
            title: true,
            description: true,
            price: true,
            offPrice: true,
            discount: true,
            category: true,
            foodGroup: true,
            imageLink: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('کاربر یافت نشد');
    }

    const favoriteProduct = user.favorites.map((fav) => ({
      _id: fav.productId,
      title: fav.title ?? '',
      description: fav.description ?? '',
      price: fav.price ?? 0,
      offPrice: fav.offPrice ?? fav.price ?? 0,
      discount: fav.discount ?? 0,
      category: fav.category ?? 'mainFood',
      foodGroup: fav.foodGroup ?? 'all',
      imageLink: fav.imageLink ?? '',
    }));

    return {
      user: {
        id: user.id,
        name: user.name,
        phoneNumber: user.phoneNumber ?? '',
        email: user.email ?? '',
        address: user.address,
        avatarUrl: user.avatarUrl ?? undefined,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
        favoriteProduct,
        cart: { products: [] },
      },
      cart: { productDetail: [] },
      payments: [],
    };
  }

  async register(dto: RegisterDto, frontendOrigin: string) {
    const email = normalizeEmail(dto.email);
    const phoneNumber = normalizePhone(dto.phoneNumber);

    if (!email) {
      throw new BadRequestException(
        'وارد کردن ایمیل معتبر برای ثبت‌نام الزامی است',
      );
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingEmail) {
      if (!existingEmail.isEmailVerified) {
        throw new ConflictException({
          message:
            'این ایمیل قبلاً ثبت شده ولی هنوز تایید نشده است. لطفاً ایمیل خود را بررسی کنید یا دوباره لینک تایید بگیرید',
          code: 'EMAIL_NOT_VERIFIED',
          email,
        });
      }
      throw new ConflictException(
        'این ایمیل قبلاً ثبت شده است. لطفاً وارد شوید',
      );
    }

    if (phoneNumber) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phoneNumber },
      });
      if (existingPhone) {
        throw new ConflictException(
          'این شماره همراه قبلاً ثبت شده است',
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const { rawToken, tokenHash, expiresAt } = generateVerificationToken();
    const displayName = dto.name.trim();

    const user = await this.prisma.user.create({
      data: {
        name: displayName,
        email,
        phoneNumber,
        passwordHash,
        role: UserRole.USER,
        isEmailVerified: false,
        emailVerifyTokenHash: tokenHash,
        emailVerifyTokenExpiresAt: expiresAt,
      },
      select: { id: true },
    });

    const baseOrigin = frontendOrigin.replace(/\/+$/, '');
    const verifyUrl = `${baseOrigin}/verify-email?token=${encodeURIComponent(
      rawToken,
    )}`;

    try {
      await this.mailService.sendVerificationEmail({
        to: email,
        name: displayName,
        verifyUrl,
        expiresInHours: EMAIL_VERIFY_EXPIRY_HOURS,
      });
    } catch (err) {
      await this.prisma.user.delete({ where: { id: user.id } }).catch(() => null);
      throw err;
    }

    return {
      message:
        'ثبت‌نام انجام شد. لینک تایید حساب کاربری به ایمیل شما ارسال شد',
      requiresEmailVerification: true,
      email,
    };
  }

  async verifyEmail(token: string) {
    const trimmed = token?.trim();
    if (!trimmed) {
      throw new BadRequestException('توکن تایید ایمیل معتبر نیست');
    }

    const tokenHash = hashToken(trimmed);
    const user = await this.prisma.user.findUnique({
      where: { emailVerifyTokenHash: tokenHash },
      select: {
        id: true,
        role: true,
        emailVerifyTokenExpiresAt: true,
      },
    });

    if (!user) {
      throw new BadRequestException(
        'لینک تایید نامعتبر است یا قبلاً استفاده شده است',
      );
    }

    if (
      !user.emailVerifyTokenExpiresAt ||
      user.emailVerifyTokenExpiresAt.getTime() < Date.now()
    ) {
      throw new BadRequestException(
        'لینک تایید منقضی شده است. لطفاً درخواست ارسال مجدد ایمیل تایید بدهید',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        emailVerifyTokenHash: null,
        emailVerifyTokenExpiresAt: null,
      },
    });

    const accessToken = this.signToken(user.id, user.role);
    const profile = await this.buildUserResponse(user.id);

    return {
      message: 'ایمیل شما با موفقیت تایید شد',
      accessToken,
      ...profile,
    };
  }

  async resendVerification(rawEmail: string, frontendOrigin: string) {
    const email = normalizeEmail(rawEmail);
    if (!email) {
      throw new BadRequestException('لطفاً یک ایمیل معتبر وارد کنید');
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        isEmailVerified: true,
        emailVerifyTokenExpiresAt: true,
      },
    });

    if (!user || user.isEmailVerified) {
      return {
        message:
          'در صورت وجود حساب تاییدنشده با این ایمیل، لینک تایید مجدداً ارسال شد',
      };
    }

    if (user.emailVerifyTokenExpiresAt) {
      const issuedAt =
        user.emailVerifyTokenExpiresAt.getTime() - EMAIL_VERIFY_EXPIRY_MS;
      const elapsed = Date.now() - issuedAt;
      if (elapsed >= 0 && elapsed < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        throw new BadRequestException(
          `لطفاً ${waitSeconds} ثانیه صبر کنید و دوباره تلاش کنید`,
        );
      }
    }

    const { rawToken, tokenHash, expiresAt } = generateVerificationToken();

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerifyTokenHash: tokenHash,
        emailVerifyTokenExpiresAt: expiresAt,
      },
    });

    const baseOrigin = frontendOrigin.replace(/\/+$/, '');
    const verifyUrl = `${baseOrigin}/verify-email?token=${encodeURIComponent(
      rawToken,
    )}`;

    await this.mailService.sendVerificationEmail({
      to: email,
      name: user.name,
      verifyUrl,
      expiresInHours: EMAIL_VERIFY_EXPIRY_HOURS,
    });

    return {
      message: 'لینک تایید جدید به ایمیل شما ارسال شد',
    };
  }

  async login(dto: LoginDto) {
    const email = normalizeEmail(dto.email);
    const phoneNumber = normalizePhone(dto.phoneNumber);

    if (!email && !phoneNumber) {
      throw new BadRequestException(
        'لطفاً ایمیل یا شماره همراه خود را وارد کنید',
      );
    }

    const user = email
      ? await this.prisma.user.findUnique({ where: { email } })
      : await this.prisma.user.findUnique({ where: { phoneNumber: phoneNumber! } });

    if (!user) {
      throw new UnauthorizedException(
        email
          ? 'کاربری با این ایمیل یافت نشد'
          : 'کاربری با این شماره همراه یافت نشد',
      );
    }

    const passwordMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatch) {
      throw new UnauthorizedException('رمز عبور اشتباه است');
    }

    if (!user.isEmailVerified) {
      throw new ForbiddenException({
        message:
          'لطفاً ابتدا ایمیل خود را تایید کنید. لینک تایید به ایمیل شما ارسال شده است',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email ?? '',
      });
    }

    const accessToken = this.signToken(user.id, user.role);
    const profile = await this.buildUserResponse(user.id);

    return {
      message: 'ورود با موفقیت انجام شد',
      accessToken,
      ...profile,
    };
  }

  async loginWithGoogle(input: {
    email: string;
    name?: string;
    avatarUrl?: string;
  }) {
    const email = normalizeEmail(input.email);
    if (!email) {
      throw new BadRequestException('ایمیل حساب گوگل دریافت نشد');
    }

    const displayName = input.name?.trim() || email.split('@')[0];
    const avatarUrl = input.avatarUrl?.trim() || null;

    let user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      const randomPassword = randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 10);

      user = await this.prisma.user.create({
        data: {
          email,
          name: displayName,
          avatarUrl,
          passwordHash,
          role: UserRole.USER,
          isEmailVerified: true,
          emailVerifiedAt: new Date(),
        },
      });
    } else if (
      !user.isEmailVerified ||
      (!user.avatarUrl && avatarUrl) ||
      (!user.name && displayName)
    ) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          ...(user.isEmailVerified
            ? {}
            : {
                isEmailVerified: true,
                emailVerifiedAt: new Date(),
                emailVerifyTokenHash: null,
                emailVerifyTokenExpiresAt: null,
              }),
          ...(user.avatarUrl || !avatarUrl ? {} : { avatarUrl }),
          ...(user.name || !displayName ? {} : { name: displayName }),
        },
      });
    }

    const accessToken = this.signToken(user.id, user.role);
    const profile = await this.buildUserResponse(user.id);

    return {
      message: 'ورود با گوگل با موفقیت انجام شد',
      accessToken,
      ...profile,
    };
  }

  signOAuthState(payload: { origin: string; callbackUrl: string }): string {
    return this.jwtService.sign(
      {
        type: 'google_oauth_state',
        origin: payload.origin,
        callbackUrl: payload.callbackUrl,
        nonce: randomBytes(16).toString('hex'),
      },
      { expiresIn: '10m' },
    );
  }

  verifyOAuthState(state: string): { origin: string; callbackUrl: string } {
    try {
      const decoded = this.jwtService.verify<{
        type?: string;
        origin?: string;
        callbackUrl?: string;
      }>(state);

      if (
        decoded?.type !== 'google_oauth_state' ||
        !decoded.origin ||
        !decoded.callbackUrl
      ) {
        throw new UnauthorizedException('Invalid OAuth state');
      }

      return { origin: decoded.origin, callbackUrl: decoded.callbackUrl };
    } catch {
      throw new UnauthorizedException('نشست ورود با گوگل منقضی یا نامعتبر است');
    }
  }

  async getMe(userId: string) {
    return this.buildUserResponse(userId);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: Record<string, string | null> = {};

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.address !== undefined) data.address = dto.address.trim();
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl.trim() || null;

    if (dto.email !== undefined) {
      const email = normalizeEmail(dto.email);
      if (email) {
        const conflict = await this.prisma.user.findFirst({
          where: { email, NOT: { id: userId } },
        });
        if (conflict) {
          throw new ConflictException(
            'این ایمیل قبلاً توسط کاربر دیگری ثبت شده است',
          );
        }
      }
      data.email = email;
    }

    if (dto.phoneNumber !== undefined) {
      const phone = normalizePhone(dto.phoneNumber);
      if (phone) {
        const conflict = await this.prisma.user.findFirst({
          where: { phoneNumber: phone, NOT: { id: userId } },
        });
        if (conflict) {
          throw new ConflictException(
            'این شماره همراه قبلاً توسط کاربر دیگری ثبت شده است',
          );
        }
      }
      data.phoneNumber = phone;
    }

    await this.prisma.user.update({
      where: { id: userId },
      data,
    });

    const profile = await this.buildUserResponse(userId);
    return {
      message: 'اطلاعات با موفقیت بروزرسانی شد',
      ...profile,
    };
  }
}
