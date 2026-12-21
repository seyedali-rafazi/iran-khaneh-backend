import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscribeNewsletterDto } from './dto/newsletter.dto';

@Injectable()
export class NewsletterService {
  constructor(private readonly prisma: PrismaService) {}

  async subscribe(dto: SubscribeNewsletterDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.newsletterSubscriber.findUnique({
      where: { email },
    });

    if (existing) {
      return {
        message: 'این ایمیل قبلاً در خبرنامه عضو شده است',
        alreadySubscribed: true,
        subscriber: existing,
      };
    }

    const subscriber = await this.prisma.newsletterSubscriber.create({
      data: { email },
    });

    return {
      message: 'عضویت شما در خبرنامه با موفقیت انجام شد',
      alreadySubscribed: false,
      subscriber,
    };
  }

  async findAll(search?: string) {
    const q = search?.trim();
    const subscribers = await this.prisma.newsletterSubscriber.findMany({
      where: q
        ? {
            email: {
              contains: q,
              mode: 'insensitive',
            },
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
    });

    return {
      subscribers,
      total: subscribers.length,
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.newsletterSubscriber.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('ایمیل مورد نظر یافت نشد');
    }

    await this.prisma.newsletterSubscriber.delete({ where: { id } });

    return {
      message: 'ایمیل با موفقیت از خبرنامه حذف شد',
    };
  }
}
