import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Inject } from '@nestjs/common';
import { CONFIG, type AppConfig } from '../../config/config';
import { AllowBlocked, CurrentUser, Public, type AuthUser } from './auth.decorators';
import { DevLoginDto, MeResponseDto, SessionResponseDto, WebAppLoginDto, WidgetLoginDto } from './auth.dto';
import { AuthService, SESSION_COOKIE } from './auth.service';
import { MeService } from './me.service';

@ApiTags('auth')
@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly meService: MeService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Mini App: initData → короткоживущий Bearer-токен (Mini App работает без cookie). */
  @Public()
  @Post('auth/telegram/webapp')
  @HttpCode(200)
  @ApiOkResponse({ type: SessionResponseDto })
  async webapp(@Body() dto: WebAppLoginDto, @Req() req: FastifyRequest): Promise<SessionResponseDto> {
    const s = await this.auth.loginWebApp(dto.initData, req.headers['user-agent']);
    return { token: s.token, expiresAt: s.expiresAt.toISOString(), userId: s.user.id };
  }

  /** Веб-кабинет: данные Telegram Login Widget → cookie-сессия. */
  @Public()
  @Post('auth/telegram/widget')
  @HttpCode(200)
  @ApiOkResponse({ type: SessionResponseDto })
  async widget(
    @Body() dto: WidgetLoginDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponseDto> {
    const s = await this.auth.loginWidget(dto as unknown as Record<string, string | number>, req.headers['user-agent']);
    this.setCookie(reply, s.token, s.expiresAt);
    return { token: s.token, expiresAt: s.expiresAt.toISOString(), userId: s.user.id };
  }

  /** Только для локальной разработки (AUTH_DEV_LOGIN=true, не production): вход без Telegram. */
  @Public()
  @Post('auth/dev')
  @HttpCode(200)
  @ApiOkResponse({ type: SessionResponseDto })
  async dev(@Body() dto: DevLoginDto, @Res({ passthrough: true }) reply: FastifyReply): Promise<SessionResponseDto> {
    const s = await this.auth.loginDev(
      { id: dto.tgId, first_name: dto.firstName, last_name: dto.lastName, username: dto.username },
      dto.kind,
    );
    if (dto.kind === 'cookie') this.setCookie(reply, s.token, s.expiresAt);
    return { token: s.token, expiresAt: s.expiresAt.toISOString(), userId: s.user.id };
  }

  @Post('auth/logout')
  @AllowBlocked()
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) reply: FastifyReply) {
    await this.auth.logout(user.sessionId);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  /** Профиль и организации с ролями. Экраны входа no-access / blocked — по полю access. */
  @Get('me')
  @AllowBlocked()
  @ApiOkResponse({ type: MeResponseDto })
  me(@CurrentUser() user: AuthUser) {
    return this.meService.me(user.id);
  }

  private setCookie(reply: FastifyReply, token: string, expires: Date) {
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: this.config.isProd,
      sameSite: 'lax',
      path: '/',
      expires,
    });
  }
}
