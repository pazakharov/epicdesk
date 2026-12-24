import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateSprintDto {
  @IsString()
  @MinLength(1, { message: 'Название спринта обязательно' })
  @MaxLength(200)
  name: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Дата должна быть в формате YYYY-MM-DD' })
  startDate: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Дата должна быть в формате YYYY-MM-DD' })
  endDate: string;
}

export class UpdateSprintDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название спринта не может быть пустым' })
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Дата должна быть в формате YYYY-MM-DD' })
  startDate?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Дата должна быть в формате YYYY-MM-DD' })
  endDate?: string;
}
