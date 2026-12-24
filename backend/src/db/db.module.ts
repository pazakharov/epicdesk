import { Global, Inject, Injectable, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export const DB = Symbol('DB');
export type Database = NodePgDatabase<typeof schema>;
/** Дескриптор БД или открытая транзакция; вспомогательные функции принимают оба варианта. */
export type DbConn = Database;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly pool: Pool;
  readonly db: Database;

  constructor(config: ConfigService) {
    this.pool = new Pool({ connectionString: config.getOrThrow<string>('DATABASE_URL') });
    this.db = drizzle(this.pool, { schema });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    DatabaseService,
    {
      provide: DB,
      inject: [DatabaseService],
      useFactory: (service: DatabaseService) => service.db,
    },
  ],
  exports: [DatabaseService, DB],
})
export class DatabaseModule {}

export const InjectDb = () => Inject(DB);
