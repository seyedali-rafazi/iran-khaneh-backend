import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TicketStatus, TicketType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ROLE_LABELS, UserRole } from '../auth/roles';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      totalUsers,
      superAdminCount,
      adminCount,
      regularUserCount,
      emailUsersCount,
      totalTickets,
      chatTicketsCount,
      supportMessagesCount,
      openTickets,
      inProgressTickets,
      answeredTickets,
      closedTickets,
      totalFavorites,
      recentUsers,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: UserRole.SUPER_ADMIN } }),
      this.prisma.user.count({ where: { role: UserRole.ADMIN } }),
      this.prisma.user.count({ where: { role: UserRole.USER } }),
      this.prisma.user.count({ where: { email: { not: null } } }),
      this.prisma.ticket.count(),
      this.prisma.ticket.count({ where: { type: TicketType.CHAT_TICKET } }),
      this.prisma.ticket.count({ where: { type: TicketType.SUPPORT_MESSAGE } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.OPEN } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.IN_PROGRESS } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.ANSWERED } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.CLOSED } }),
      this.prisma.favorite.count(),
      this.prisma.user.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          role: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      stats: {
        totalUsers,
        emailUsersCount,
        superAdminCount,
        adminCount,
        regularUserCount,
        totalTickets,
        chatTicketsCount,
        supportMessagesCount,
        openTickets,
        inProgressTickets,
        answeredTickets,
        closedTickets,
        totalFavorites,
      },
      roleDistribution: [
        { role: UserRole.SUPER_ADMIN, label: ROLE_LABELS[UserRole.SUPER_ADMIN], count: superAdminCount },
        { role: UserRole.ADMIN, label: ROLE_LABELS[UserRole.ADMIN], count: adminCount },
        { role: UserRole.USER, label: ROLE_LABELS[UserRole.USER], count: regularUserCount },
      ],
      ticketDistribution: [
        { status: TicketStatus.OPEN, label: 'باز / در انتظار', count: openTickets },
        { status: TicketStatus.IN_PROGRESS, label: 'در حال بررسی', count: inProgressTickets },
        { status: TicketStatus.ANSWERED, label: 'پاسخ داده شده', count: answeredTickets },
        { status: TicketStatus.CLOSED, label: 'بسته شده', count: closedTickets },
      ],
      recentUsers: recentUsers.map((u) => ({
        ...u,
        roleLabel: ROLE_LABELS[u.role] ?? 'کاربر عادی',
      })),
    };
  }

  async listUsers(params: { search?: string; role?: string }) {
    const where: any = {};

    if (params.role !== undefined && params.role !== '') {
      const roleNum = Number(params.role);
      if ([UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN].includes(roleNum as any)) {
        where.role = roleNum;
      }
    }

    const q = params.search?.trim();
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phoneNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: [{ role: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        address: true,
        role: true,
        createdAt: true,
        _count: {
          select: {
            tickets: true,
            favorites: true,
          },
        },
      },
    });

    return {
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email ?? '',
        phoneNumber: u.phoneNumber ?? '',
        address: u.address,
        role: u.role,
        roleLabel: ROLE_LABELS[u.role] ?? 'کاربر عادی',
        createdAt: u.createdAt,
        ticketsCount: u._count.tickets,
        favoritesCount: u._count.favorites,
      })),
    };
  }

  async listAdmins() {
    const admins = await this.prisma.user.findMany({
      where: {
        role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] },
      },
      orderBy: [{ role: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        role: true,
        createdAt: true,
      },
    });

    return {
      admins: admins.map((a) => ({
        ...a,
        email: a.email ?? '',
        phoneNumber: a.phoneNumber ?? '',
        roleLabel: ROLE_LABELS[a.role] ?? 'ادمین',
      })),
    };
  }

  async updateUserRole(
    actorId: string,
    actorRole: number,
    targetUserId: string,
    newRole: number,
  ) {
    if (actorRole !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'فقط سوپر ادمین می‌تواند سطح دسترسی کاربران را تغییر دهد',
      );
    }

    if (actorId === targetUserId) {
      throw new BadRequestException('نمی‌توانید نقش حساب خودتان را تغییر دهید');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!target) {
      throw new NotFoundException('کاربر مورد نظر یافت نشد');
    }

    if (target.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException(
        'امکان تغییر نقش سوپر ادمین از طریق پنل وجود ندارد',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { role: newRole },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        role: true,
        createdAt: true,
      },
    });

    return {
      message:
        newRole === UserRole.ADMIN
          ? `${updated.name || updated.email} با موفقیت به ادمین ارتقا یافت`
          : `نقش ${updated.name || updated.email} به کاربر عادی تغییر یافت`,
      user: {
        ...updated,
        roleLabel: ROLE_LABELS[updated.role] ?? 'کاربر عادی',
      },
    };
  }
}
