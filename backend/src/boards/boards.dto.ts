import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class StatusNameDto {
  @IsString()
  @MinLength(1, { message: 'Название статуса обязательно' })
  @MaxLength(120)
  name: string;
}

export class ReorderStatusesDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Передайте порядок статусов' })
  @IsUUID('all', { each: true, message: 'Некорректный идентификатор статуса' })
  statusIds: string[];
}

export class CreateBoardDto {
  @IsString()
  @MinLength(1, { message: 'Название доски обязательно' })
  @MaxLength(200)
  name: string;

  @IsIn(['all', 'epic', 'sprint'], { message: 'Недопустимый тип фильтра' })
  filterType: 'all' | 'epic' | 'sprint';

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор эпика' })
  filterEpicId?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор спринта' })
  filterSprintId?: string | null;
}

export class UpdateBoardDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название доски не может быть пустым' })
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn(['all', 'epic', 'sprint'], { message: 'Недопустимый тип фильтра' })
  filterType?: 'all' | 'epic' | 'sprint';

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор эпика' })
  filterEpicId?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Некорректный идентификатор спринта' })
  filterSprintId?: string | null;
}
