import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import { UserRole } from './roles';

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
        createdAt: user.createdAt,
        favoriteProduct,
        cart: { products: [] },
      },
      cart: { productDetail: [] },
      payments: [],
    };
  }

  async register(dto: RegisterDto) {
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

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        phoneNumber,
        passwordHash,
        role: UserRole.USER,
      },
      select: { id: true, role: true },
    });

    const accessToken = this.signToken(user.id, user.role);
    const profile = await this.buildUserResponse(user.id);

    return {
      message: 'ثبت نام با موفقیت انجام شد',
      accessToken,
      ...profile,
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
        },
      });
    } else if ((!user.avatarUrl && avatarUrl) || (!user.name && displayName)) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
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
