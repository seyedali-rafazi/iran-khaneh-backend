import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'وارد کردن نام و نام خانوادگی الزامی است' })
  name: string;

  @IsString()
  @IsNotEmpty({ message: 'شماره موبایل یا ایمیل الزامی است' })
  phoneNumber: string;

  @IsString()
  @MinLength(6, { message: 'رمز عبور باید حداقل ۶ کاراکتر باشد' })
  password: string;
}

export class LoginDto {
  @IsString()
  @IsNotEmpty({ message: 'شماره موبایل یا ایمیل الزامی است' })
  phoneNumber: string;

  @IsString()
  @IsNotEmpty({ message: 'وارد کردن رمز عبور الزامی است' })
  password: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}
