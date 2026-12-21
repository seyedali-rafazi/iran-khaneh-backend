import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateTicketDto, ReplyTicketDto } from './dto/ticket.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  /**
   * Public endpoint — works both for guests (from /call-us)
   * and for authenticated users (automatically attaches userId).
   */
  @UseGuards(OptionalJwtAuthGuard)
  @Post()
  create(
    @Body() dto: CreateTicketDto,
    @CurrentUser('id') userId: string | null,
  ) {
    return this.ticketsService.create(dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('my')
  findMyTickets(@CurrentUser('id') userId: string) {
    return this.ticketsService.findMyTickets(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@CurrentUser('role') role: number) {
    return this.ticketsService.findAll(role);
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
  @Patch(':id/reply')
  reply(
    @Param('id') id: string,
    @Body() dto: ReplyTicketDto,
    @CurrentUser('role') role: number,
  ) {
    return this.ticketsService.reply(id, dto, role);
  }
}
