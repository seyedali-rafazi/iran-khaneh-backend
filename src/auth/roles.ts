export const UserRole = {
  USER: 0,
  ADMIN: 1,
  SUPER_ADMIN: 2,
} as const;

export type UserRoleValue = (typeof UserRole)[keyof typeof UserRole];

export const ROLE_LABELS: Record<number, string> = {
  [UserRole.USER]: 'کاربر عادی',
  [UserRole.ADMIN]: 'ادمین',
  [UserRole.SUPER_ADMIN]: 'سوپر ادمین',
};

export function isAdminRole(role: number | undefined | null): boolean {
  return role === UserRole.ADMIN || role === UserRole.SUPER_ADMIN;
}

export function isSuperAdminRole(role: number | undefined | null): boolean {
  return role === UserRole.SUPER_ADMIN;
}
