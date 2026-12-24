import { Global, Module } from '@nestjs/common';
import { AccessPolicy } from './access-policy.service.js';
import { ActorService } from './actor.service.js';
import { AuthGuard } from './auth.guard.js';

@Global()
@Module({
  providers: [ActorService, AccessPolicy, AuthGuard],
  exports: [ActorService, AccessPolicy, AuthGuard],
})
export class AccessModule {}
