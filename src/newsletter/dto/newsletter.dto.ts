import { IsEmail, IsNotEmpty } from 'class-validator';

export class SubscribeNewsletterDto {
  @IsEmail({}, { message: 'لطفاً یک آدرس ایمیل معتبر وارد کنید' })
  @IsNotEmpty({ message: 'لطفاً آدرس ایمیل خود را وارد کنید' })
  email: string;
}
