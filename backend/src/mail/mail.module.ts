import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailModule as NestMailModule } from '@nestjs/mail';
import { LogMailAdapter } from './log-mail.adapter.js';
import { createMailOptions } from './mail-transport.factory.js';
import { MAIL_PORT } from './mail.port.js';
import { SmtpMailAdapter } from './smtp-mail.adapter.js';

@Global()
@Module({
  imports: [
    NestMailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: createMailOptions,
    }),
  ],
  providers: [
    LogMailAdapter,
    SmtpMailAdapter,
    {
      provide: MAIL_PORT,
      inject: [ConfigService, LogMailAdapter, SmtpMailAdapter],
      useFactory: (config: ConfigService, log: LogMailAdapter, smtp: SmtpMailAdapter) =>
        config.get<string>('MAIL_TRANSPORT') === 'smtp' ? smtp : log,
    },
  ],
  exports: [MAIL_PORT],
})
export class MailModule {}
