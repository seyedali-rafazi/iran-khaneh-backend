import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'وارد کردن نام و نام خانوادگی الزامی است' })
  name: string;

  @IsEmail({}, { message: 'لطفاً یک ایمیل معتبر وارد کنید' })
  @IsNotEmpty({ message: 'وارد کردن ایمیل برای ثبت‌نام و تایید حساب الزامی است' })
  email: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsString()
  @MinLength(6, { message: 'رمز عبور باید حداقل ۶ کاراکتر باشد' })
  password: string;
}

export class LoginDto {
  @IsOptional()
  @IsEmail({}, { message: 'لطفاً یک ایمیل معتبر وارد کنید' })
  email?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsString()
  @IsNotEmpty({ message: 'وارد کردن رمز عبور الزامی است' })
  password: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail({}, { message: 'لطفاً یک ایمیل معتبر وارد کنید' })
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

export class VerifyEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'توکن تایید ایمیل ارسال نشده است' })
  token: string;
}

export class ResendVerificationDto {
  @IsEmail({}, { message: 'لطفاً یک ایمیل معتبر وارد کنید' })
  @IsNotEmpty({ message: 'وارد کردن ایمیل الزامی است' })
  email: string;
}
