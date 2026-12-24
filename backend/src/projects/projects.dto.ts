import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const normalizeEmailInput = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class CreateProjectDto {
  @IsString()
  @MinLength(1, { message: 'Название проекта обязательно' })
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Название проекта не может быть пустым' })
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;
}

export class InviteMemberDto {
  @Transform(normalizeEmailInput)
  @IsEmail({}, { message: 'Укажите корректный адрес электронной почты приглашаемого' })
  @MaxLength(320)
  email: string;
}

export class TransferOwnershipDto {
  @IsString()
  @MinLength(1, { message: 'Выберите нового владельца' })
  userId: string;
}
