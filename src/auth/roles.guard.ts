import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRoleValue } from './roles';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRoleValue[]) =>
  SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRoleValue[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as { role?: number } | undefined;

    if (!user || typeof user.role !== 'number') {
      throw new ForbiddenException('دسترسی غیرمجاز');
    }

    if (!requiredRoles.includes(user.role as UserRoleValue)) {
      throw new ForbiddenException('شما مجوز دسترسی به این بخش را ندارید');
    }

    return true;
  }
}
