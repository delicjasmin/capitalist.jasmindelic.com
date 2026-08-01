import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { GameModule } from "./game/game.module";
import { RedisShutdownService } from "./redis-shutdown.service";

@Module({
  imports: [GameModule],
  controllers: [AppController],
  providers: [AppService, RedisShutdownService],
})
export class AppModule {}
