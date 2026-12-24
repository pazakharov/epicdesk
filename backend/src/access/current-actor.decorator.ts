import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { unauthorized } from '../common/exceptions.js';
import type { Actor } from './actor.js';

export interface ActorRequest extends Request {
  actor?: Actor;
}

export function actorFromRequest(request: ActorRequest): Actor {
  if (!request.actor) throw unauthorized('AUTH_REQUIRED', 'Требуется авторизация');
  return request.actor;
}

export const CurrentActor = createParamDecorator((_data: unknown, context: ExecutionContext): Actor => {
  const request = context.switchToHttp().getRequest<ActorRequest>();
  return actorFromRequest(request);
});
