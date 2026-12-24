import 'reflect-metadata';
import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { ProblemDetailsFilter } from './common/problem-details.filter.js';
import { validationExceptionFactory } from './common/validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  // За nginx: используем X-Forwarded-Proto/Host для OriginGuard и редиректов.
  app.set('trust proxy', 1);

  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'mcp', method: RequestMethod.ALL },
      { path: 'mcp/*path', method: RequestMethod.ALL },
    ],
  });
  app.enableShutdownHooks();

  if (config.get<boolean>('SWAGGER_ENABLED')) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Система постановки задач - API')
      .setDescription(
        'REST API `/api/v1` для веб-интерфейса и программных агентов. ' +
          'Пользователь передаёт access JWT (`userJwt`), агент - токен `agt_...` (`agentToken`). ' +
          'Машиночитаемая спецификация: [OpenAPI JSON](/api/openapi.json).',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access JWT пользователя (Authorization: Bearer <jwt>)',
        },
        'userJwt',
      )
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'agt_...',
          description: 'Токен программного агента (Authorization: Bearer agt_...)',
        },
        'agentToken',
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: '/api/openapi.json',
      customSiteTitle: 'Task Board API',
      swaggerOptions: { persistAuthorization: true },
    });
  }

  const port = config.get<number>('PORT') ?? 3000;
  await app.listen(port);
  logger.log(`REST API: http://localhost:${port}/api/v1`);
  if (config.get<boolean>('SWAGGER_ENABLED')) {
    logger.log(`Swagger UI: http://localhost:${port}/api/docs`);
    logger.log(`OpenAPI JSON: http://localhost:${port}/api/openapi.json`);
  }
  logger.log(`MCP (Streamable HTTP, stateless): http://localhost:${port}/mcp`);
}

void bootstrap();
