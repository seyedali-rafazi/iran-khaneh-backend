import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser } from './current-user.decorator';
import {
  LoginDto,
  RegisterDto,
  ResendVerificationDto,
  UpdateProfileDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

const COOKIE_NAME = 'access_token';
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function setAuthCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private getAllowedOrigins(): string[] {
    const raw = this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    return raw
      .split(',')
      .map((u) => u.trim().replace(/\/+$/, ''))
      .filter(Boolean);
  }

  private resolveFrontendOrigin(requested?: string): string {
    const allowed = this.getAllowedOrigins();
    const cleaned = requested?.trim().replace(/\/+$/, '');
    if (cleaned && allowed.includes(cleaned)) {
      return cleaned;
    }
    return allowed[0] || 'http://localhost:3000';
  }

  private resolveCallbackUrl(req: Request): string {
    const configured = this.config.get<string>('GOOGLE_CALLBACK_URL')?.trim();
    if (configured) {
      return configured;
    }
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : protoHeader?.split(',')[0]?.trim() || req.protocol || 'http';
    const hostHeader = req.headers['x-forwarded-host'];
    const host = Array.isArray(hostHeader)
      ? hostHeader[0]
      : hostHeader?.split(',')[0]?.trim() || req.get('host');
    return `${proto}://${host}/api/auth/google/callback`;
  }

  @Get('google')
  googleAuth(
    @Req() req: Request,
    @Res() res: Response,
    @Query('origin') requestedOrigin?: string,
  ) {
    const frontendOrigin = this.resolveFrontendOrigin(requestedOrigin);
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();

    if (!clientId || !clientSecret) {
      return res.redirect(
        `${frontendOrigin}/login?error=google_not_configured`,
      );
    }

    const callbackUrl = this.resolveCallbackUrl(req);
    const state = this.authService.signOAuthState({
      origin: frontendOrigin,
      callbackUrl,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'online',
      prompt: 'select_account',
    });

    return res.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    );
  }

  @Get('google/callback')
  async googleCallback(
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') oauthError?: string,
  ) {
    const fallbackOrigin = this.resolveFrontendOrigin();

    if (!state) {
      return res.redirect(`${fallbackOrigin}/login?error=google_invalid_state`);
    }

    let verifiedState: { origin: string; callbackUrl: string };
    try {
      verifiedState = this.authService.verifyOAuthState(state);
    } catch {
      return res.redirect(`${fallbackOrigin}/login?error=google_invalid_state`);
    }

    const frontendOrigin = this.resolveFrontendOrigin(verifiedState.origin);

    if (oauthError) {
      return res.redirect(`${frontendOrigin}/login?error=google_cancelled`);
    }

    if (!code) {
      return res.redirect(`${frontendOrigin}/login?error=google_missing_code`);
    }

    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();

    if (!clientId || !clientSecret) {
      return res.redirect(
        `${frontendOrigin}/login?error=google_not_configured`,
      );
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: verifiedState.callbackUrl,
          grant_type: 'authorization_code',
        }),
      });

      const tokenData = (await tokenRes.json().catch(() => null)) as {
        access_token?: string;
        error?: string;
      } | null;

      if (!tokenRes.ok || !tokenData?.access_token) {
        return res.redirect(`${frontendOrigin}/login?error=google_token_failed`);
      }

      const profileRes = await fetch(
        'https://openidconnect.googleapis.com/v1/userinfo',
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        },
      );

      const profile = (await profileRes.json().catch(() => null)) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      } | null;

      if (!profileRes.ok || !profile?.email || profile.email_verified === false) {
        return res.redirect(
          `${frontendOrigin}/login?error=google_email_unverified`,
        );
      }

      const result = await this.authService.loginWithGoogle({
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture,
      });

      setAuthCookie(res, result.accessToken);
      return res.redirect(
        `${frontendOrigin}/auth/callback#token=${encodeURIComponent(
          result.accessToken,
        )}`,
      );
    } catch {
      return res.redirect(`${frontendOrigin}/login?error=google_auth_failed`);
    }
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
  ) {
    const requestedOrigin =
      (req.headers.origin as string | undefined) || undefined;
    const frontendOrigin = this.resolveFrontendOrigin(requestedOrigin);
    return this.authService.register(dto, frontendOrigin);
  }

  @Post('verify-email')
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyEmail(dto.token);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('resend-verification')
  async resendVerification(
    @Body() dto: ResendVerificationDto,
    @Req() req: Request,
  ) {
    const requestedOrigin =
      (req.headers.origin as string | undefined) || undefined;
    const frontendOrigin = this.resolveFrontendOrigin(requestedOrigin);
    return this.authService.resendVerification(dto.email, frontendOrigin);
  }

  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);
    setAuthCookie(res, result.accessToken);
    return result;
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
    return { message: 'با موفقیت خارج شدید' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@CurrentUser('id') userId: string) {
    return this.authService.getMe(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(userId, dto);
  }
}
