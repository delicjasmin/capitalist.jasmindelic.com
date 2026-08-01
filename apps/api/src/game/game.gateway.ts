import { Inject, Logger } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { GameServiceError } from "@repo/game-server";
import type { GameAction } from "@repo/types";
import type { Server, Socket } from "socket.io";
import { GameBroadcastService } from "./game-broadcast.service";
import { GameGatewayService } from "./game-gateway.service";
import { getSocketSession } from "./socket-session";

interface AuthenticatedSocket extends Socket {
  data: {
    userId?: string;
  };
}

@WebSocketGateway({
  cors: {
    origin: process.env.WEB_URL ?? "http://localhost:3000",
    credentials: true,
  },
})
export class GameGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(GameGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    @Inject(GameGatewayService)
    private readonly gameGatewayService: GameGatewayService,
    @Inject(GameBroadcastService)
    private readonly broadcastService: GameBroadcastService,
  ) {}

  afterInit(server: Server) {
    this.server = server;
    this.broadcastService.setServer(server);
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const cookie = client.handshake.headers.cookie;

      if (!cookie) {
        client.disconnect(true);
        return;
      }

      const session = await getSocketSession(cookie);

      if (!session?.user) {
        client.disconnect(true);
        return;
      }

      client.data.userId = session.user.id;
      client.emit("socket:ready");
    } catch (error) {
      this.logger.error("Failed to authenticate socket connection", error);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    this.logger.debug(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage("game:join")
  async handleJoin(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const snapshot = await this.gameGatewayService.joinGame(
        body.gameId,
        userId,
      );
      await client.join(body.gameId);
      return {
        ok: true as const,
        game: snapshot.game,
        giveUp: snapshot.giveUp,
        rematch: snapshot.rematch,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:action")
  async handleAction(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string; action?: GameAction },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId || !body.action) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const update = await this.gameGatewayService.handleAction(
        body.gameId,
        userId,
        body.action,
      );

      await this.broadcastService.broadcastGameUpdate(body.gameId, update);

      return { ok: true as const, game: update };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:give_up:start")
  async handleGiveUpStart(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const result = await this.gameGatewayService.startGiveUp(
        body.gameId,
        userId,
      );

      this.broadcastService.broadcastGiveUpUpdate(body.gameId, result.status);

      if (result.game) {
        await this.broadcastService.broadcastGameUpdate(
          body.gameId,
          result.game,
        );
      }

      return {
        ok: true as const,
        giveUp: result.status,
        game: result.game ?? undefined,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:give_up:vote")
  async handleGiveUpVote(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const result = await this.gameGatewayService.voteGiveUpYes(
        body.gameId,
        userId,
      );

      this.broadcastService.broadcastGiveUpUpdate(body.gameId, result.status);

      if (result.game) {
        await this.broadcastService.broadcastGameUpdate(
          body.gameId,
          result.game,
        );
      }

      return {
        ok: true as const,
        giveUp: result.status,
        game: result.game ?? undefined,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:rematch:start")
  async handleRematchStart(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const result = await this.gameGatewayService.startRematch(
        body.gameId,
        userId,
      );

      this.broadcastService.broadcastRematchUpdate(body.gameId, result.status);

      if (result.game) {
        await this.broadcastService.broadcastGameUpdate(
          body.gameId,
          result.game,
        );
      }

      if (result.rematch) {
        this.broadcastService.broadcastRematchReady(
          body.gameId,
          result.rematch,
        );
      }

      return {
        ok: true as const,
        rematch: result.status,
        game: result.game ?? undefined,
        ready: result.rematch ?? undefined,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:rematch:vote")
  async handleRematchVote(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const result = await this.gameGatewayService.voteRematchYes(
        body.gameId,
        userId,
      );

      this.broadcastService.broadcastRematchUpdate(body.gameId, result.status);

      if (result.game) {
        await this.broadcastService.broadcastGameUpdate(
          body.gameId,
          result.game,
        );
      }

      if (result.rematch) {
        this.broadcastService.broadcastRematchReady(
          body.gameId,
          result.rematch,
        );
      }

      return {
        ok: true as const,
        rematch: result.status,
        game: result.game ?? undefined,
        ready: result.rematch ?? undefined,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  @SubscribeMessage("game:rematch:expire")
  async handleRematchExpire(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() body: { gameId?: string },
  ) {
    const userId = client.data.userId;

    if (!userId || !body?.gameId) {
      return { ok: false as const, error: "Unauthorized" };
    }

    try {
      const result = await this.gameGatewayService.expireRematch(
        body.gameId,
        userId,
      );

      this.broadcastService.broadcastRematchUpdate(body.gameId, result.status);

      if (result.game) {
        await this.broadcastService.broadcastGameUpdate(
          body.gameId,
          result.game,
        );
      }

      return {
        ok: true as const,
        rematch: result.status,
        game: result.game ?? undefined,
      };
    } catch (error) {
      return this.formatError(error);
    }
  }

  private formatError(error: unknown) {
    if (error instanceof GameServiceError) {
      return { ok: false as const, error: error.message };
    }

    const message =
      error instanceof Error ? error.message : "Unexpected server error";
    this.logger.error("Unexpected game gateway error", error);
    return { ok: false as const, error: message };
  }
}
