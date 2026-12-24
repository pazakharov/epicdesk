import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  AuthResponseDto,
  MessageDto,
  RegisterResponseDto,
} from '../common/models.dto.js';
import { Public } from '../access/public.decorator.js';
import {
  EmailRequestDto,
  LoginDto,
  PasswordResetConfirmDto,
  RegisterDto,
  VerifyEmailDto,
} from './auth.dto.js';
import { AuthService, type AuthTokens } from './auth.service.js';

export const REFRESH_COOKIE = 'refresh_token';

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  private secureCookies(): boolean {
    return this.config.get<boolean>('COOKIE_SECURE') === true;
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.secureCookies(),
      path: '/api/v1/auth',
    };
  }

  private setRefreshCookie(res: Response, tokens: AuthTokens): void {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.cookieOptions(),
      maxAge: Math.max(0, tokens.refreshExpiresAt.getTime() - Date.now()),
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  private refreshFromRequest(req: Request): string | undefined {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    return cookies?.[REFRESH_COOKIE];
  }

  private responseTokens(tokens: AuthTokens) {
    return {
      accessToken: tokens.accessToken,
      user: {
        id: tokens.user.id,
        email: tokens.user.email,
        emailVerifiedAt: tokens.user.emailVerifiedAt,
        createdAt: tokens.user.createdAt,
      },
    };
  }

  @Post('register')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ operationId: 'register', summary: 'Регистрация по почте и паролю' })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('verify-email')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ operationId: 'verifyEmail', summary: 'Подтверждение электронной почты' })
  @ApiOkResponse({ type: MessageDto })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 300_000 } })
  @ApiOperation({ operationId: 'resendVerification', summary: 'Повторная отправка письма подтверждения' })
  @ApiAcceptedResponse({ type: MessageDto })
  resendVerification(@Body() dto: EmailRequestDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ operationId: 'login', summary: 'Вход по почте и паролю' })
  @ApiOkResponse({ type: AuthResponseDto })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const tokens = await this.auth.login(dto);
    this.setRefreshCookie(res, tokens);
    return this.responseTokens(tokens);
  }

  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ operationId: 'refresh', summary: 'Обновление access-токена по refresh-cookie' })
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const tokens = await this.auth.refresh(this.refreshFromRequest(req));
      this.setRefreshCookie(res, tokens);
      return this.responseTokens(tokens);
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ operationId: 'logout', summary: 'Выход из системы' })
  @ApiNoContentResponse()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      await this.auth.logout(this.refreshFromRequest(req));
    } finally {
      this.clearRefreshCookie(res);
    }
  }

  @Post('password-reset/request')
  @HttpCode(202)
  @Throttle({ default: { limit: 10, ttl: 900_000 } })
  @ApiOperation({ operationId: 'requestPasswordReset', summary: 'Запрос сброса пароля' })
  @ApiAcceptedResponse({ type: MessageDto })
  requestPasswordReset(@Body() dto: EmailRequestDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @Post('password-reset/confirm')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 900_000 } })
  @ApiOperation({ operationId: 'confirmPasswordReset', summary: 'Установка нового пароля по ссылке' })
  @ApiOkResponse({ type: MessageDto })
  confirmPasswordReset(@Body() dto: PasswordResetConfirmDto) {
    return this.auth.confirmPasswordReset(dto);
  }
}
