import { Injectable } from "@nestjs/common";
import { prisma } from "@repo/database";
import {
  loadGameById,
  serializePublicGame,
  type PublicGameUpdate,
} from "@repo/game-server";
import type {
  GiveUpVoteStatus,
  RematchReadyPayload,
  RematchVoteStatus,
} from "@repo/types";
import type { Server } from "socket.io";

@Injectable()
export class GameBroadcastService {
  private server: Server | null = null;

  setServer(server: Server) {
    this.server = server;
  }

  async loadPublicUpdate(gameId: string): Promise<PublicGameUpdate> {
    const game = await loadGameById(prisma, gameId);
    return serializePublicGame(game);
  }

  async broadcastGameUpdate(
    gameId: string,
    update?: PublicGameUpdate,
  ): Promise<PublicGameUpdate> {
    const payload = update ?? (await this.loadPublicUpdate(gameId));
    this.server?.to(gameId).emit("game:update", payload);
    return payload;
  }

  broadcastGiveUpUpdate(gameId: string, status: GiveUpVoteStatus) {
    this.server?.to(gameId).emit("game:give_up:update", status);
  }

  broadcastRematchUpdate(gameId: string, status: RematchVoteStatus) {
    this.server?.to(gameId).emit("game:rematch:update", status);
  }

  broadcastRematchReady(gameId: string, rematch: RematchReadyPayload) {
    this.server?.to(gameId).emit("game:rematch:ready", rematch);
  }
}
