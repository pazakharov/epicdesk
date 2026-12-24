import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Actor } from '../access/actor.js';
import { AccessPolicy } from '../access/access-policy.service.js';
import { badRequest, forbidden, notFound } from '../common/exceptions.js';
import type { TaskCardDto } from '../common/models.dto.js';
import { DB, type DbConn } from '../db/db.module.js';
import { comments } from '../db/schema.js';
import { findCommentContext, findTaskContext, loadTaskCard } from '../work-items/work-items.query.js';

function requireBody(body: string): string {
  const value = body.trim();
  if (!value) {
    throw badRequest('VALIDATION_ERROR', 'Текст комментария не может быть пустым', [
      { field: 'body', message: 'Введите текст комментария' },
    ]);
  }
  return value;
}

@Injectable()
export class CommentsService {
  constructor(
    @Inject(DB) private readonly db: DbConn,
    private readonly policy: AccessPolicy,
  ) {}

  async add(actor: Actor, taskId: string, body: string): Promise<TaskCardDto> {
    const ctx = await findTaskContext(this.db, taskId);
    if (!ctx) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    await this.policy.assertWrite(actor, ctx.projectId, 'comment');
    const value = requireBody(body);
    const now = new Date();
    await this.db.insert(comments).values({
      taskId,
      authorUserId: actor.kind === 'user' ? actor.userId : null,
      authorAgentId: actor.kind === 'agent' ? actor.agentId : null,
      body: value,
      createdAt: now,
      updatedAt: now,
    });
    const card = await loadTaskCard(this.db, taskId, actor);
    if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    return card;
  }

  async update(actor: Actor, commentId: string, body: string): Promise<TaskCardDto> {
    const ctx = await findCommentContext(this.db, commentId);
    if (!ctx) throw notFound('COMMENT_NOT_FOUND', 'Комментарий не найден');
    await this.policy.assertWrite(actor, ctx.projectId, 'comment');
    const isAuthor =
      actor.kind === 'user'
        ? Boolean(ctx.comment.authorUserId && ctx.comment.authorUserId === actor.userId)
        : Boolean(ctx.comment.authorAgentId && ctx.comment.authorAgentId === actor.agentId);
    if (!isAuthor) throw forbidden('COMMENT_NOT_AUTHOR', 'Изменять можно только свой комментарий');
    const value = requireBody(body);
    await this.db
      .update(comments)
      .set({ body: value, updatedAt: new Date() })
      .where(eq(comments.id, commentId));
    const card = await loadTaskCard(this.db, ctx.task.id, actor);
    if (!card) throw notFound('TASK_NOT_FOUND', 'Задача не найдена');
    return card;
  }

  async remove(actor: Actor, commentId: string): Promise<void> {
    const ctx = await findCommentContext(this.db, commentId);
    if (!ctx) throw notFound('COMMENT_NOT_FOUND', 'Комментарий не найден');
    await this.policy.assertWrite(actor, ctx.projectId, 'comment');
    const isAuthor =
      actor.kind === 'user'
        ? Boolean(ctx.comment.authorUserId && ctx.comment.authorUserId === actor.userId)
        : Boolean(ctx.comment.authorAgentId && ctx.comment.authorAgentId === actor.agentId);
    if (!isAuthor) throw forbidden('COMMENT_NOT_AUTHOR', 'Удалять можно только свой комментарий');
    await this.db.delete(comments).where(eq(comments.id, commentId));
  }
}
