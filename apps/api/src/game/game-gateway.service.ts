import { Injectable } from "@nestjs/common";
import { prisma } from "@repo/database";
import {
  acknowledgeRematchExpiry,
  assertGameMember,
  castGiveUpYes,
  castRematchYes,
  GameServiceError,
  gameActionSchema,
  getGiveUpVoteStatusForGame,
  getRematchVoteStatusForGame,
  loadGameById,
  performGameAction,
  reconcileGameIfNeeded,
  serializePublicGame,
  startGiveUpVote,
  startRematchVote,
} from "@repo/game-server";
import type { GameAction } from "@repo/types";

@Injectable()
export class GameGatewayService {
  async joinGame(gameId: string, userId: string) {
    let game = await loadGameById(prisma, gameId);
    assertGameMember(game, userId);
    game = await reconcileGameIfNeeded(prisma, game);
    const [giveUp, rematch] = await Promise.all([
      getGiveUpVoteStatusForGame(prisma, gameId, userId),
      getRematchVoteStatusForGame(prisma, gameId, userId),
    ]);
    return {
      game: serializePublicGame(game),
      giveUp,
      rematch,
    };
  }

  async handleAction(gameId: string, userId: string, action: GameAction) {
    const parsed = gameActionSchema.safeParse(action);

    if (!parsed.success) {
      throw new GameServiceError("BAD_REQUEST", "Invalid action");
    }

    const { broadcast } = await performGameAction(
      prisma,
      gameId,
      userId,
      parsed.data,
    );

    return broadcast;
  }

  async startGiveUp(gameId: string, userId: string) {
    return startGiveUpVote(prisma, gameId, userId);
  }

  async voteGiveUpYes(gameId: string, userId: string) {
    return castGiveUpYes(prisma, gameId, userId);
  }

  async startRematch(gameId: string, userId: string) {
    return startRematchVote(prisma, gameId, userId);
  }

  async voteRematchYes(gameId: string, userId: string) {
    return castRematchYes(prisma, gameId, userId);
  }

  async expireRematch(gameId: string, userId: string) {
    return acknowledgeRematchExpiry(prisma, gameId, userId);
  }
}
