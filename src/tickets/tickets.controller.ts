import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  AddTicketMessageDto,
  CreateChatTicketDto,
  CreateTicketDto,
  ReplyTicketDto,
} from './dto/ticket.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  /**
   * Public endpoint — support messages submitted from /call-us.
   */
  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  create(
    @Body() dto: CreateTicketDto,
    @CurrentUser('id') userId: string | null,
  ) {
    return this.ticketsService.create(dto, userId);
  }

  /**
   * Authenticated user creates a new in-app chat ticket.
   */
  @UseGuards(JwtAuthGuard)
  @Post('chat')
  createChatTicket(
    @Body() dto: CreateChatTicketDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.createChatTicket(dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my')
  findMyTickets(@CurrentUser('id') userId: string) {
    return this.ticketsService.findMyTickets(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @CurrentUser('role') role: number,
    @Query('type') type?: string,
  ) {
    return this.ticketsService.findAll(role, type);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: number,
  ) {
    return this.ticketsService.findOne(id, userId, role);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/messages')
  addMessage(
    @Param('id') id: string,
    @Body() dto: AddTicketMessageDto,
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: number,
  ) {
    return this.ticketsService.addMessage(id, dto, userId, role);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/reply')
  reply(
    @Param('id') id: string,
    @Body() dto: ReplyTicketDto,
    @CurrentUser('role') role: number,
  ) {
    return this.ticketsService.reply(id, dto, role);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/close')
  closeTicket(
    @Param('id') id: string,
    @CurrentUser('role') role: number,
  ) {
    return this.ticketsService.closeTicket(id, role);
  }
}
