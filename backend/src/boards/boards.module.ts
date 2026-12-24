import { Module } from '@nestjs/common';
import { BoardsController, StatusesController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';

@Module({
  controllers: [StatusesController, BoardsController],
  providers: [BoardsService],
  exports: [BoardsService],
})
export class BoardsModule {}
