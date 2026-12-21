import { IsIn, IsInt } from 'class-validator';
import { UserRole } from '../../auth/roles';

export class UpdateUserRoleDto {
  @IsInt({ message: 'نقش کاربر باید عدد صحیح باشد (0، 1 یا 2)' })
  @IsIn([UserRole.USER, UserRole.ADMIN], {
    message: 'از طریق پنل فقط می‌توانید نقش را بین کاربر عادی (0) و ادمین (1) تغییر دهید',
  })
  role: number;
}
