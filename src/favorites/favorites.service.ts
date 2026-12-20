import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ToggleFavoriteDto } from './dto/favorite.dto';

@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string) {
    const favorites = await this.prisma.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      favorites: favorites.map((fav) => ({
        _id: fav.productId,
        id: fav.id,
        title: fav.title ?? '',
        description: fav.description ?? '',
        price: fav.price ?? 0,
        offPrice: fav.offPrice ?? fav.price ?? 0,
        discount: fav.discount ?? 0,
        category: fav.category ?? 'mainFood',
        foodGroup: fav.foodGroup ?? 'all',
        imageLink: fav.imageLink ?? '',
        createdAt: fav.createdAt,
      })),
    };
  }

  async toggle(userId: string, dto: ToggleFavoriteDto) {
    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_productId: {
          userId,
          productId: dto.productId,
        },
      },
    });

    if (existing) {
      await this.prisma.favorite.delete({ where: { id: existing.id } });
      return {
        message: 'از علاقه‌مندی‌ها حذف شد',
        isFavorite: false,
        productId: dto.productId,
      };
    }

    const created = await this.prisma.favorite.create({
      data: {
        userId,
        productId: dto.productId,
        title: dto.title,
        description: dto.description,
        price: dto.price,
        offPrice: dto.offPrice,
        discount: dto.discount,
        category: dto.category,
        foodGroup: dto.foodGroup,
        imageLink: dto.imageLink,
      },
    });

    return {
      message: 'به علاقه‌مندی‌ها اضافه شد',
      isFavorite: true,
      productId: created.productId,
    };
  }

  async remove(userId: string, productId: string) {
    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_productId: {
          userId,
          productId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('این مورد در علاقه‌مندی‌ها یافت نشد');
    }

    await this.prisma.favorite.delete({ where: { id: existing.id } });
    return {
      message: 'از علاقه‌مندی‌ها حذف شد',
      productId,
    };
  }
}
