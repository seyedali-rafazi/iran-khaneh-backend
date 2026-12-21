import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UserRole } from '../auth/roles';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { AdminService } from './admin.service';
import { UpdateUserRoleDto } from './dto/admin.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  listUsers(@Query('q') q?: string, @Query('role') role?: string) {
    return this.adminService.listUsers({ search: q, role });
  }

  @Get('admins')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  listAdmins() {
    return this.adminService.listAdmins();
  }

  @Patch('users/:id/role')
  @Roles(UserRole.SUPER_ADMIN)
  updateUserRole(
    @Param('id') targetUserId: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser('id') actorId: string,
    @CurrentUser('role') actorRole: number,
  ) {
    return this.adminService.updateUserRole(
      actorId,
      actorRole,
      targetUserId,
      dto.role,
    );
  }
}
