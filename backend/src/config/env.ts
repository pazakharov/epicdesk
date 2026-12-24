import { z } from 'zod';

const boolFromString = (defaultValue: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((value) => value === 'true');

const optionalBoolFromString = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

export const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1).default('postgres://vkr:vkr@localhost:5432/vkr'),
    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must contain at least 16 characters'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_SESSION_TTL: z.string().default('24h'),
    APP_PUBLIC_URL: z.url().default('http://localhost:5173'),
    MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(2525),
    SMTP_SECURE: optionalBoolFromString,
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string().min(1).default('noreply@epicdesk.ru'),
    SWAGGER_ENABLED: boolFromString('true'),
    COOKIE_SECURE: boolFromString('false'),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT !== 'smtp') return;
    for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'] as const) {
      if (!env[key]?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when MAIL_TRANSPORT=smtp`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
