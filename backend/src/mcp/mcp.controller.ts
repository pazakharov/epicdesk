import { Body, Controller, Delete, Get, Post, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import type { Request, Response } from 'express';
import { ActorService } from '../access/actor.service.js';
import { Public } from '../access/public.decorator.js';
import { McpService, assertAgentActor } from './mcp.service.js';

@ApiExcludeController()
@Public()
@Controller('mcp')
export class McpController {
  constructor(
    private readonly actors: ActorService,
    private readonly mcp: McpService,
  ) {}

  private async handle(req: Request, res: Response, parsedBody?: unknown): Promise<void> {
    const actor = await this.actors.authenticateHeader(req.headers.authorization);
    assertAgentActor(actor);

    const server = this.mcp.createServer(actor);
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    res.on('close', () => {
      void server.close().catch(() => undefined);
    });
    await transport.handleRequest(req, res, parsedBody);
  }

  @Post()
  async post(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<void> {
    await this.handle(req, res, body);
  }

  @Get()
  async get(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.handle(req, res);
  }

  @Delete()
  async delete(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.handle(req, res);
  }
}
