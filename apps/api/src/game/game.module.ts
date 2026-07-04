import { Module } from "@nestjs/common";
import { GameBroadcastController } from "./game-broadcast.controller";
import { GameBroadcastService } from "./game-broadcast.service";
import { GameGateway } from "./game.gateway";
import { GameGatewayService } from "./game-gateway.service";

@Module({
  controllers: [GameBroadcastController],
  providers: [GameGateway, GameGatewayService, GameBroadcastService],
  exports: [GameBroadcastService],
})
export class GameModule {}
