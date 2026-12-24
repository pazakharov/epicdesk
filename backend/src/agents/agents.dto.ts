import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AgentNameDto {
  @IsString()
  @MinLength(1, { message: 'Имя агента обязательно' })
  @MaxLength(120)
  name: string;
}

export class IssueAgentTokenDto {
  @IsString()
  @MinLength(1, { message: 'Название токена обязательно' })
  @MaxLength(160)
  title: string;

  @IsUUID('all', { message: 'Выберите агента' })
  agentId: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'Выберите хотя бы один проект' })
  @IsUUID('all', { each: true, message: 'Некорректный идентификатор проекта' })
  projectIds: string[];

  @IsBoolean()
  hasExtraPermission: boolean;
}
