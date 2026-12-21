import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  private getApiKey(): string {
    return this.config.get<string>('RESEND_API_KEY')?.trim() || '';
  }

  private getFromAddress(): string {
    return (
      this.config.get<string>('FROM_EMAIL')?.trim() ||
      this.config.get<string>('EMAIL_FROM')?.trim() ||
      ''
    );
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey() && this.getFromAddress());
  }

  async sendEmail(input: SendEmailInput): Promise<{ id?: string }> {
    const apiKey = this.getApiKey();
    const from = this.getFromAddress();

    if (!apiKey || !from) {
      this.logger.error(
        'Resend is not configured: missing RESEND_API_KEY or FROM_EMAIL/EMAIL_FROM',
      );
      throw new InternalServerErrorException(
        'سرویس ارسال ایمیل روی سرور پیکربندی نشده است',
      );
    }

    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          ...(input.text ? { text: input.text } : {}),
        }),
      });
    } catch (err) {
      this.logger.error(
        `Network error while calling Resend API: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw new InternalServerErrorException(
        'خطا در اتصال به سرویس ارسال ایمیل. لطفاً کمی بعد دوباره تلاش کنید',
      );
    }

    const data = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
      name?: string;
    } | null;

    if (!response.ok) {
      this.logger.error(
        `Resend API error (${response.status}): ${JSON.stringify(data)}`,
      );
      throw new InternalServerErrorException(
        'ارسال ایمیل تایید ناموفق بود. لطفاً کمی بعد دوباره تلاش کنید',
      );
    }

    return { id: data?.id };
  }

  async sendVerificationEmail(input: {
    to: string;
    name?: string;
    verifyUrl: string;
    expiresInHours?: number;
  }): Promise<{ id?: string }> {
    const safeName = (input.name || 'کاربر گرامی')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeUrl = input.verifyUrl.replace(/"/g, '&quot;');
    const hours = input.expiresInHours ?? 24;

    const subject = 'تایید ایمیل حساب کاربری | ایران خانه';

    const text = [
      `سلام ${input.name || 'کاربر گرامی'}،`,
      '',
      'برای تکمیل ثبت‌نام و فعال‌سازی حساب کاربری خود در ایران خانه، لطفاً روی لینک زیر کلیک کنید:',
      input.verifyUrl,
      '',
      `این لینک تا ${hours} ساعت معتبر است.`,
      'اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.',
    ].join('\n');

    const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F5F4EF;font-family:Tahoma,Arial,sans-serif;color:#1E231D;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F4EF;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E6E4DC;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="background-color:#16381C;padding:28px 32px;text-align:center;">
                <h1 style="margin:0;font-size:22px;font-weight:bold;color:#FFFFFF;">ایران خانه</h1>
                <p style="margin:8px 0 0;font-size:13px;color:#D6E4D8;">تایید ایمیل حساب کاربری</p>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;text-align:right;line-height:1.9;font-size:14px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:bold;color:#181C17;">
                  سلام ${safeName} عزیز،
                </p>
                <p style="margin:0 0 24px;color:#4C5248;">
                  از ثبت‌نام شما در <strong>ایران خانه</strong> سپاسگزاریم. برای فعال‌سازی حساب کاربری و تایید ایمیل خود، روی دکمه زیر کلیک کنید:
                </p>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                  <tr>
                    <td align="center">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#16381C;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:bold;padding:14px 32px;border-radius:999px;">
                        تایید حساب کاربری
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-size:12px;color:#60665B;">
                  اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی و باز کنید:
                </p>
                <p style="margin:0 0 20px;padding:12px 14px;background-color:#FAF9F6;border:1px solid #E6E4DC;border-radius:10px;direction:ltr;text-align:left;word-break:break-all;font-size:12px;color:#16381C;">
                  <a href="${safeUrl}" style="color:#16381C;text-decoration:none;">${safeUrl}</a>
                </p>
                <p style="margin:0;font-size:12px;color:#7E8279;">
                  این لینک تا <strong>${hours} ساعت</strong> معتبر است. اگر شما این حساب را ایجاد نکرده‌اید، نیازی به انجام کاری نیست.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#FAF9F6;border-top:1px solid #E6E4DC;text-align:center;font-size:11px;color:#7E8279;">
                © ایران خانه — این ایمیل به صورت خودکار ارسال شده است.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    return this.sendEmail({
      to: input.to,
      subject,
      html,
      text,
    });
  }

  async sendSupportReplyEmail(input: {
    to: string;
    fullName?: string;
    subject: string;
    originalMessage: string;
    reply: string;
  }): Promise<{ id?: string }> {
    const escapeHtml = (val: string) =>
      val
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');

    const safeName = escapeHtml(input.fullName || 'کاربر گرامی');
    const safeSubject = escapeHtml(input.subject);
    const safeOriginal = escapeHtml(input.originalMessage);
    const safeReply = escapeHtml(input.reply);

    const emailSubject = `پاسخ پشتیبانی: ${input.subject} | ایران خانه`;

    const text = [
      `سلام ${input.fullName || 'کاربر گرامی'}،`,
      '',
      `پاسخ تیم پشتیبانی ایران خانه به پیام شما با موضوع «${input.subject}»:`,
      '',
      input.reply,
      '',
      '--- پیام شما ---',
      input.originalMessage,
      '',
      'با احترام،',
      'تیم پشتیبانی ایران خانه',
    ].join('\n');

    const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F5F4EF;font-family:Tahoma,Arial,sans-serif;color:#1E231D;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F4EF;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E6E4DC;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="background-color:#16381C;padding:24px 32px;text-align:center;">
                <h1 style="margin:0;font-size:21px;font-weight:bold;color:#FFFFFF;">ایران خانه</h1>
                <p style="margin:6px 0 0;font-size:13px;color:#D6E4D8;">پاسخ تیم پشتیبانی</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px;text-align:right;line-height:1.9;font-size:14px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:bold;color:#181C17;">
                  سلام ${safeName} عزیز،
                </p>
                <p style="margin:0 0 18px;color:#4C5248;">
                  پاسخ ما به پیام شما با موضوع <strong>«${safeSubject}»</strong>:
                </p>
                <div style="margin:0 0 22px;padding:16px 18px;background-color:#EBF2EC;border:1px solid #C8DACB;border-radius:14px;color:#16381C;font-size:14px;line-height:1.9;">
                  ${safeReply}
                </div>
                <div style="margin:0;padding:14px 16px;background-color:#FAF9F6;border:1px solid #E6E4DC;border-radius:12px;color:#60665B;font-size:12.5px;line-height:1.8;">
                  <div style="font-weight:bold;color:#4C5248;margin-bottom:6px;">پیام ارسالی شما:</div>
                  ${safeOriginal}
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 32px;background-color:#FAF9F6;border-top:1px solid #E6E4DC;text-align:center;font-size:11px;color:#7E8279;">
                © ایران خانه — تیم پشتیبانی
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    return this.sendEmail({
      to: input.to,
      subject: emailSubject,
      html,
      text,
    });
  }
}
