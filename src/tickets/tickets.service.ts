import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TicketStatus } from '@prisma/client';
import { isAdminRole } from '../auth/roles';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTicketDto, ReplyTicketDto } from './dto/ticket.dto';

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateTicketDto, userId: string | null) {
    const ticket = await this.prisma.ticket.create({
      data: {
        userId,
        fullName: dto.fullName.trim(),
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        subject: dto.subject.trim(),
        message: dto.message.trim(),
      },
    });

    return {
      message: 'تیکت شما با موفقیت ثبت شد. به‌زودی با شما تماس می‌گیریم.',
      ticket,
    };
  }

  async findMyTickets(userId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return { tickets };
  }

  async findAll(role: number) {
    if (!isAdminRole(role)) {
      throw new ForbiddenException('دسترسی غیرمجاز');
    }

    const tickets = await this.prisma.ticket.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            email: true,
          },
        },
      },
    });

    return { tickets };
  }

  async findOne(id: string, userId: string, role: number) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id } });

    if (!ticket) {
      throw new NotFoundException('تیکت یافت نشد');
    }

    if (!isAdminRole(role) && ticket.userId !== userId) {
      throw new ForbiddenException('شما اجازه مشاهده این تیکت را ندارید');
    }

    return { ticket };
  }

  async reply(id: string, dto: ReplyTicketDto, role: number) {
    if (!isAdminRole(role)) {
      throw new ForbiddenException('فقط ادمین یا سوپر ادمین می‌تواند به تیکت پاسخ دهد');
    }

    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('تیکت یافت نشد');
    }

    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        reply: dto.reply.trim(),
        status: dto.status ?? TicketStatus.ANSWERED,
      },
    });

    return {
      message: 'پاسخ تیکت با موفقیت ثبت شد',
      ticket,
    };
  }
}
