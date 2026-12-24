import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { STORY_POINT_VALUES } from '../common/story-points.js';

const STORY_POINTS_MESSAGE = 'Story points должен быть одним из значений: 1, 2, 3, 5, 8, 13, 21';

export class CreateEpicDto {
  @IsString()
  @MinLength(1, { message: 'Название эпика обязательно' })
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}

export class UpdateEpicDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название эпика не может быть пустым' })
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}

export class CreateStoryDto {
  @IsString()
  @MinLength(1, { message: 'Название истории обязательно' })
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsIn(STORY_POINT_VALUES, { message: STORY_POINTS_MESSAGE })
  storyPoints?: number | null;
}

export class UpdateStoryDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название истории не может быть пустым' })
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор эпика' })
  epicId?: string;

  @IsOptional()
  @IsIn(STORY_POINT_VALUES, { message: STORY_POINTS_MESSAGE })
  storyPoints?: number | null;
}

export class CreateTaskDto {
  @IsString()
  @MinLength(1, { message: 'Название задачи обязательно' })
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор исполнителя' })
  assigneeUserId?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор агента' })
  assigneeAgentId?: string | null;
}

export class UpdateTaskDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название задачи не может быть пустым' })
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор статуса' })
  statusId?: string;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор исполнителя' })
  assigneeUserId?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор агента' })
  assigneeAgentId?: string | null;
}

export class SetTaskAssigneeDto {
  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор исполнителя' })
  assigneeUserId?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор агента' })
  assigneeAgentId?: string | null;
}

export class CreateTaskDependencyDto {
  @IsUUID('all', { message: 'Некорректный идентификатор задачи-предшественника' })
  predecessorTaskId: string;
}

export class CreateStoryDependencyDto {
  @IsUUID('all', { message: 'Некорректный идентификатор истории-предшественника' })
  predecessorStoryId: string;
}

export class TakeTaskDto {
  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор статуса' })
  statusId?: string;
}

export class CommentBodyDto {
  @IsString()
  @IsNotEmpty({ message: 'Текст комментария не может быть пустым' })
  @MaxLength(5000)
  body: string;
}
