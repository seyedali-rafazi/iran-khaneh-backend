import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  TicketSenderRole,
  TicketStatus,
  TicketType,
} from '@prisma/client';
import { isAdminRole } from '../auth/roles';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AddTicketMessageDto,
  CreateChatTicketDto,
  CreateTicketDto,
  ReplyTicketDto,
} from './dto/ticket.dto';

const TICKET_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      phoneNumber: true,
      email: true,
    },
  },
  messages: {
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      ticketId: true,
      senderId: true,
      senderRole: true,
      body: true,
      createdAt: true,
      sender: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
  },
};

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Support message submitted from the public /call-us form.
   * Admin replies to these via email (Resend).
   */
  async create(dto: CreateTicketDto, userId: string | null) {
    const ticket = await this.prisma.ticket.create({
      data: {
        userId,
        type: TicketType.SUPPORT_MESSAGE,
        fullName: dto.fullName.trim(),
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        subject: dto.subject.trim(),
        message: dto.message.trim(),
      },
    });

    return {
      message: 'پیام پشتیبانی شما با موفقیت ثبت شد. پاسخ به ایمیل شما ارسال می‌شود.',
      ticket,
    };
  }

  /**
   * In-app chat ticket created by an authenticated user in their dashboard.
   */
  async createChatTicket(dto: CreateChatTicketDto, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phoneNumber: true },
    });
    if (!user) {
      throw new NotFoundException('کاربر یافت نشد');
    }

    const body = dto.message.trim();
    const ticket = await this.prisma.ticket.create({
      data: {
        userId: user.id,
        type: TicketType.CHAT_TICKET,
        fullName: user.name?.trim() || user.email || 'کاربر',
        email: user.email,
        phone: user.phoneNumber,
        subject: dto.subject.trim(),
        message: body,
        status: TicketStatus.OPEN,
        messages: {
          create: {
            senderId: user.id,
            senderRole: TicketSenderRole.USER,
            body,
          },
        },
      },
      include: TICKET_INCLUDE,
    });

    return {
      message: 'تیکت جدید با موفقیت ایجاد شد',
      ticket,
    };
  }

  async findMyTickets(userId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        userId,
        type: TicketType.CHAT_TICKET,
      },
      orderBy: { updatedAt: 'desc' },
      include: TICKET_INCLUDE,
    });

    return { tickets };
  }

  async findAll(role: number, typeParam?: string) {
    if (!isAdminRole(role)) {
      throw new ForbiddenException('دسترسی غیرمجاز');
    }

    const where: { type?: TicketType } = {};
    if (
      typeParam === TicketType.SUPPORT_MESSAGE ||
      typeParam === TicketType.CHAT_TICKET
    ) {
      where.type = typeParam;
    }

    const tickets = await this.prisma.ticket.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: TICKET_INCLUDE,
    });

    return { tickets };
  }

  async findOne(id: string, userId: string, role: number) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: TICKET_INCLUDE,
    });

    if (!ticket) {
      throw new NotFoundException('تیکت یافت نشد');
    }

    if (!isAdminRole(role) && ticket.userId !== userId) {
      throw new ForbiddenException('شما اجازه مشاهده این تیکت را ندارید');
    }

    return { ticket };
  }

  /**
   * Reply to a support message (/call-us). Sends email via Resend if email exists.
   */
  async reply(id: string, dto: ReplyTicketDto, role: number) {
    if (!isAdminRole(role)) {
      throw new ForbiddenException(
        'فقط ادمین یا سوپر ادمین می‌تواند به پیام پاسخ دهد',
      );
    }

    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('پیام یافت نشد');
    }

    const replyText = dto.reply.trim();
    let emailSent = false;

    if (existing.type === TicketType.SUPPORT_MESSAGE && existing.email) {
      await this.mailService.sendSupportReplyEmail({
        to: existing.email,
        fullName: existing.fullName,
        subject: existing.subject,
        originalMessage: existing.message,
        reply: replyText,
      });
      emailSent = true;
    }

    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        reply: replyText,
        repliedAt: new Date(),
        status: dto.status ?? TicketStatus.ANSWERED,
        ...(dto.status === TicketStatus.CLOSED ? { closedAt: new Date() } : {}),
      },
      include: TICKET_INCLUDE,
    });

    return {
      message: emailSent
        ? 'پاسخ ثبت شد و به ایمیل کاربر ارسال شد'
        : 'پاسخ با موفقیت ثبت شد',
      emailSent,
      ticket,
    };
  }

  /**
   * Add a chat message inside a CHAT_TICKET thread (by user or admin).
   */
  async addMessage(
    id: string,
    dto: AddTicketMessageDto,
    userId: string,
    role: number,
  ) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('تیکت یافت نشد');
    }

    if (existing.type !== TicketType.CHAT_TICKET) {
      throw new BadRequestException(
        'این مورد یک پیام پشتیبانی ایمیلی است و قابلیت چت ندارد',
      );
    }

    const isAdmin = isAdminRole(role);
    if (!isAdmin && existing.userId !== userId) {
      throw new ForbiddenException('شما اجازه ارسال پیام در این تیکت را ندارید');
    }

    if (existing.status === TicketStatus.CLOSED) {
      throw new BadRequestException(
        'این تیکت توسط پشتیبانی بسته شده است و امکان ارسال پیام جدید وجود ندارد',
      );
    }

    const body = dto.body.trim();
    if (!body) {
      throw new BadRequestException('متن پیام نمی‌تواند خالی باشد');
    }

    const senderRole = isAdmin
      ? TicketSenderRole.ADMIN
      : TicketSenderRole.USER;

    const [createdMessage, ticket] = await this.prisma.$transaction([
      this.prisma.ticketMessage.create({
        data: {
          ticketId: existing.id,
          senderId: userId,
          senderRole,
          body,
        },
        select: {
          id: true,
          ticketId: true,
          senderId: true,
          senderRole: true,
          body: true,
          createdAt: true,
          sender: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.ticket.update({
        where: { id: existing.id },
        data: {
          status: isAdmin ? TicketStatus.ANSWERED : TicketStatus.OPEN,
          ...(isAdmin ? { reply: body, repliedAt: new Date() } : {}),
        },
        include: TICKET_INCLUDE,
      }),
    ]);

    return {
      message: 'پیام ارسال شد',
      chatMessage: createdMessage,
      ticket,
    };
  }

  /**
   * Close a ticket (admin only).
   */
  async closeTicket(id: string, role: number) {
    if (!isAdminRole(role)) {
      throw new ForbiddenException('فقط ادمین می‌تواند تیکت را ببندد');
    }

    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('تیکت یافت نشد');
    }

    const ticket = await this.prisma.ticket.update({
      where: { id },
      data: {
        status: TicketStatus.CLOSED,
        closedAt: new Date(),
      },
      include: TICKET_INCLUDE,
    });

    return {
      message: 'تیکت با موفقیت بسته شد',
      ticket,
    };
  }
}
