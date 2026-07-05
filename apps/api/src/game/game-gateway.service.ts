import { Injectable } from "@nestjs/common";
import { prisma } from "@repo/database";
import {
  assertGameMember,
  GameServiceError,
  gameActionSchema,
  loadGameById,
  performGameAction,
  reconcileStaleGoRace,
  reconcileUnpayableDebt,
  serializePublicGame,
} from "@repo/game-server";
import type { GameAction } from "@repo/types";

@Injectable()
export class GameGatewayService {
  async joinGame(gameId: string, userId: string) {
    let game = await loadGameById(prisma, gameId);
    assertGameMember(game, userId);
    game = await reconcileStaleGoRace(prisma, game);
    game = await reconcileUnpayableDebt(prisma, game);
    return serializePublicGame(game);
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
}
