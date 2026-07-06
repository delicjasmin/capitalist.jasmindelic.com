import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import type { PublicGameUpdate } from "@repo/game-server";
import { GameBroadcastService } from "./game-broadcast.service";

@Controller("internal/games")
export class GameBroadcastController {
  constructor(
    @Inject(GameBroadcastService)
    private readonly broadcastService: GameBroadcastService,
  ) {}

  @Post(":gameId/broadcast")
  @HttpCode(200)
  async broadcast(
    @Param("gameId") gameId: string,
    @Headers("x-internal-secret") secret: string | undefined,
    @Body() update?: PublicGameUpdate,
  ) {
    const expected = process.env.INTERNAL_API_SECRET;

    if (!expected || secret !== expected) {
      throw new UnauthorizedException();
    }

    await this.broadcastService.broadcastGameUpdate(gameId, update);
    return { ok: true as const };
  }
}
