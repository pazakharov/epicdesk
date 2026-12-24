import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

const normalizeEmailInput = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class RegisterDto {
  @Transform(normalizeEmailInput)
  @IsEmail({}, { message: 'Укажите корректный адрес электронной почты' })
  @MaxLength(320)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Пароль должен содержать не менее 8 символов' })
  @MaxLength(200)
  password: string;

  @IsString()
  passwordConfirm: string;
}

export class LoginDto {
  @Transform(normalizeEmailInput)
  @IsEmail({}, { message: 'Укажите корректный адрес электронной почты' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Введите пароль' })
  password: string;
}

export class VerifyEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'Не указан токен подтверждения' })
  token: string;
}

export class EmailRequestDto {
  @Transform(normalizeEmailInput)
  @IsEmail({}, { message: 'Укажите корректный адрес электронной почты' })
  @MaxLength(320)
  email: string;
}

export class PasswordResetConfirmDto {
  @IsString()
  @IsNotEmpty({ message: 'Не указан токен сброса пароля' })
  token: string;

  @IsString()
  @MinLength(8, { message: 'Пароль должен содержать не менее 8 символов' })
  @MaxLength(200)
  password: string;

  @IsString()
  passwordConfirm: string;
}
