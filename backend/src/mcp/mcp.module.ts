import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module.js';
import { BoardsModule } from '../boards/boards.module.js';
import { CommentsModule } from '../comments/comments.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { WorkItemsModule } from '../work-items/work-items.module.js';
import { McpController } from './mcp.controller.js';
import { McpService } from './mcp.service.js';

@Module({
  imports: [ProjectsModule, WorkItemsModule, BoardsModule, CommentsModule, AgentsModule],
  controllers: [McpController],
  providers: [McpService],
})
export class McpModule {}
