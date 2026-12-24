import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { forbidden } from './exceptions.js';

/**
 * CSRF-защита для изменяющих запросов с cookie-аутентификацией: браузеры отправляют Origin
 * при межсайтовых POST/PATCH/DELETE. Небраузерные API-клиенты не отправляют Origin и
 * не затрагиваются; они всё равно должны передавать Bearer-токен.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

    // MCP и REST-запросы агентов аутентифицируются явным Bearer-токеном agt_ (никогда не cookie),
    // поэтому они не подвержены CSRF; браузерные MCP-клиенты могут отправлять собственный Origin.
    if (request.path === '/mcp' || request.path.startsWith('/mcp/')) return true;
    if (request.headers.authorization?.startsWith('Bearer agt_')) return true;

    const originHeader = request.headers.origin;
    if (!originHeader) return true;

    const allowed = new Set<string>();
    try {
      allowed.add(new URL(this.config.get<string>('APP_PUBLIC_URL') ?? 'http://localhost:5173').origin);
    } catch {
      // игнорируем некорректный сконфигурированный URL; валидация env обычно это предотвращает
    }
    const host = request.get('host');
    if (host) allowed.add(`${request.protocol}://${host}`);

    let origin: string;
    try {
      origin = new URL(originHeader).origin;
    } catch {
      origin = originHeader;
    }
    if (!allowed.has(origin)) {
      throw forbidden('ORIGIN_FORBIDDEN', 'Запрос с недопустимого источника отклонён');
    }
    return true;
  }
}
