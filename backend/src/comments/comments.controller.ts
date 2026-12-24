import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Actor } from '../access/actor.js';
import { CurrentActor } from '../access/current-actor.decorator.js';
import { TaskCardDto } from '../common/models.dto.js';
import { CommentBodyDto } from '../work-items/work-items.dto.js';
import { CommentsService } from './comments.service.js';

@ApiTags('comments')
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Post('tasks/:taskId/comments')
  @ApiOperation({ operationId: 'addComment', summary: 'Добавить комментарий к задаче' })
  @ApiCreatedResponse({ type: TaskCardDto })
  addComment(@CurrentActor() actor: Actor, @Param('taskId') taskId: string, @Body() dto: CommentBodyDto) {
    return this.comments.add(actor, taskId, dto.body);
  }

  @Patch('comments/:commentId')
  @ApiOperation({ operationId: 'updateComment', summary: 'Изменить свой комментарий' })
  @ApiOkResponse({ type: TaskCardDto })
  updateComment(
    @CurrentActor() actor: Actor,
    @Param('commentId') commentId: string,
    @Body() dto: CommentBodyDto,
  ) {
    return this.comments.update(actor, commentId, dto.body);
  }

  @Delete('comments/:commentId')
  @HttpCode(204)
  @ApiOperation({ operationId: 'deleteComment', summary: 'Удалить свой комментарий' })
  @ApiNoContentResponse()
  async deleteComment(@CurrentActor() actor: Actor, @Param('commentId') commentId: string) {
    await this.comments.remove(actor, commentId);
  }
}
