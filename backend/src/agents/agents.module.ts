import { Module } from '@nestjs/common';
import { AgentTokensController, AgentsController } from './agents.controller.js';
import { AgentsService } from './agents.service.js';

@Module({
  controllers: [AgentsController, AgentTokensController],
  providers: [AgentsService],
})
export class AgentsModule {}
