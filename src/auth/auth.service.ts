import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';

function normalizeIdentifier(raw: string): {
  isEmail: boolean;
  value: string;
} {
  const trimmed = raw.trim();
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  return {
    isEmail,
    value: isEmail ? trimmed.toLowerCase() : trimmed.replace(/\s+/g, ''),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private signToken(userId: string, role: string): string {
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
    const { isEmail, value } = normalizeIdentifier(dto.phoneNumber);
    if (!value) {
      throw new BadRequestException('شماره موبایل یا ایمیل معتبر وارد کنید');
    }

    const existing = await this.prisma.user.findFirst({
      where: isEmail ? { email: value } : { phoneNumber: value },
    });

    if (existing) {
      throw new ConflictException(
        'این حساب کاربری قبلاً ثبت شده است. لطفاً وارد شوید',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        phoneNumber: isEmail ? null : value,
        email: isEmail ? value : null,
        passwordHash,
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
    const { isEmail, value } = normalizeIdentifier(dto.phoneNumber);

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ phoneNumber: value }, { email: value.toLowerCase() }],
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        isEmail
          ? 'کاربری با این ایمیل یافت نشد'
          : 'کاربری با این شماره موبایل یافت نشد',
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

  async getMe(userId: string) {
    return this.buildUserResponse(userId);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: Record<string, string | null> = {};

    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.address !== undefined) data.address = dto.address.trim();
    if (dto.avatarUrl !== undefined) data.avatarUrl = dto.avatarUrl.trim() || null;

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase() || null;
      if (email) {
        const conflict = await this.prisma.user.findFirst({
          where: { email, NOT: { id: userId } },
        });
        if (conflict) {
          throw new ConflictException('این ایمیل قبلاً توسط کاربر دیگری ثبت شده است');
        }
      }
      data.email = email;
    }

    if (dto.phoneNumber !== undefined) {
      const phone = dto.phoneNumber.trim().replace(/\s+/g, '') || null;
      if (phone) {
        const conflict = await this.prisma.user.findFirst({
          where: { phoneNumber: phone, NOT: { id: userId } },
        });
        if (conflict) {
          throw new ConflictException(
            'این شماره موبایل قبلاً توسط کاربر دیگری ثبت شده است',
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
