import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';

/* Единый формат ошибок API: { code, message, details } (BACKEND_PLAN §5). */

export class AppError extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: number = HttpStatus.BAD_REQUEST,
    readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export const Errors = {
  unauthorized: (message = 'Нужно войти') => new AppError('unauthorized', message, 401),
  forbidden: (message = 'Недостаточно прав') => new AppError('forbidden', message, 403),
  /** is_admin есть, а входа через Cloudflare Access нет (CF_ACCESS_TEAM_DOMAIN задан). */
  adminAccessRequired: () => new AppError('admin_access_required', 'Админка открывается только после входа через Cloudflare Access', 403),
  notMember: () => new AppError('not_member', 'Вы не участник этой группы', 403),
  notFound: (what = 'Объект') => new AppError('not_found', `${what} не найден`, 404),
  conflict: (code: string, message: string, details?: unknown) => new AppError(code, message, 409, details),
  invalid: (message: string, details?: unknown) => new AppError('validation_error', message, 422, details),
  blocked: (details?: unknown) => new AppError('blocked', 'Доступ заблокирован', 403, details),
  creditsRequired: (details: { required: number; balance: number }) =>
    new AppError('credits_required', 'Не хватает credits для публикации — купите пакет или запросите бесплатный период', 402, details),
};

const STATUS_CODE: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  402: 'payment_required',
  415: 'unsupported_media_type',
  422: 'validation_error',
  429: 'rate_limited',
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const { status, body } = toResponse(exception);
    if (status >= 500) this.log.error(exception);
    void reply.status(status).send(body);
  }
}

export function toResponse(e: unknown): { status: number; body: { code: string; message: string; details?: unknown } } {
  if (e instanceof AppError) {
    return { status: e.getStatus(), body: { code: e.code, message: e.message, details: e.details } };
  }
  if (e instanceof ZodValidationException) {
    const err = e.getZodError() as ZodError;
    return {
      status: 422,
      body: {
        code: 'validation_error',
        message: 'Проверьте поля',
        details: err.issues.map(i => ({ path: i.path.join('.'), message: i.message })),
      },
    };
  }
  if (e instanceof HttpException) {
    const status = e.getStatus();
    const res = e.getResponse();
    const message = typeof res === 'string' ? res : ((res as { message?: string }).message ?? e.message);
    return { status, body: { code: STATUS_CODE[status] ?? 'error', message: String(message) } };
  }
  return { status: 500, body: { code: 'internal', message: 'Внутренняя ошибка' } };
}
