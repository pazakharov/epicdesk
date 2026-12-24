import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { sha256Hex } from '../common/crypto.js';
import { forbidden, unauthorized } from '../common/exceptions.js';
import { DB, type DbConn } from '../db/db.module.js';
import { agentTokenProjects, agentTokens, users } from '../db/schema.js';
import type { Actor } from './actor.js';

interface AccessTokenPayload {
  sub: string;
}

@Injectable()
export class ActorService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly jwt: JwtService,
  ) {}

  async authenticateHeader(header: string | undefined): Promise<Actor> {
    if (!header) throw unauthorized('AUTH_REQUIRED', 'Требуется заголовок Authorization: Bearer');
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match) throw unauthorized('INVALID_TOKEN', 'Некорректный формат токена');
    return this.authenticateToken(match[1].trim());
  }

  async authenticateToken(token: string): Promise<Actor> {
    if (!token) throw unauthorized('INVALID_TOKEN', 'Пустой токен');
    if (token.startsWith('agt_')) return this.authenticateAgentToken(token);
    return this.authenticateUserJwt(token);
  }

  private async authenticateAgentToken(rawToken: string): Promise<Actor> {
    const tokenHash = sha256Hex(rawToken);
    const [row] = await this.db
      .select({
        id: agentTokens.id,
        agentId: agentTokens.agentId,
        ownerUserId: agentTokens.ownerUserId,
        hasExtraPermission: agentTokens.hasExtraPermission,
        revokedAt: agentTokens.revokedAt,
      })
      .from(agentTokens)
      .where(eq(agentTokens.tokenHash, tokenHash))
      .limit(1);

    if (!row || row.revokedAt) {
      throw unauthorized('INVALID_AGENT_TOKEN', 'Токен агента недействителен или отозван');
    }

    const [owner] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, row.ownerUserId))
      .limit(1);
    if (!owner) throw unauthorized('INVALID_AGENT_TOKEN', 'Владелец токена не найден');

    const projectRows = await this.db
      .select({ projectId: agentTokenProjects.projectId })
      .from(agentTokenProjects)
      .where(eq(agentTokenProjects.tokenId, row.id));

    return {
      kind: 'agent',
      agentId: row.agentId,
      tokenId: row.id,
      ownerUserId: row.ownerUserId,
      extraPermission: row.hasExtraPermission,
      projectIds: projectRows.map((item) => item.projectId),
    };
  }

  private async authenticateUserJwt(token: string): Promise<Actor> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { algorithms: ['HS256'] });
    } catch {
      throw unauthorized('INVALID_ACCESS_TOKEN', 'Access-токен недействителен или истёк');
    }
    if (!payload?.sub) throw unauthorized('INVALID_ACCESS_TOKEN', 'Access-токен недействителен');

    const [user] = await this.db
      .select({ id: users.id, email: users.email, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);
    if (!user) throw unauthorized('INVALID_ACCESS_TOKEN', 'Пользователь не найден');
    if (!user.emailVerifiedAt) {
      throw forbidden('EMAIL_NOT_VERIFIED', 'Подтвердите электронную почту, чтобы продолжить');
    }
    return { kind: 'user', userId: user.id, email: user.email };
  }
}
