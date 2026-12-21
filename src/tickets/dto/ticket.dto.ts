import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { TicketStatus } from '@prisma/client';

export class CreateTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'نام و نام خانوادگی الزامی است' })
  fullName: string;

  @IsOptional()
  @IsEmail({}, { message: 'آدرس ایمیل معتبر وارد کنید' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @IsNotEmpty({ message: 'موضوع تیکت الزامی است' })
  subject: string;

  @IsString()
  @MinLength(5, { message: 'متن پیام باید حداقل ۵ کاراکتر باشد' })
  message: string;
}

export class ReplyTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'متن پاسخ الزامی است' })
  reply: string;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;
}

export class CreateChatTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'موضوع تیکت الزامی است' })
  subject: string;

  @IsString()
  @MinLength(2, { message: 'متن پیام نمی‌تواند خالی باشد' })
  message: string;
}

export class AddTicketMessageDto {
  @IsString()
  @IsNotEmpty({ message: 'متن پیام نمی‌تواند خالی باشد' })
  body: string;
}
