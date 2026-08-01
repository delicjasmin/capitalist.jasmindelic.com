import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { quitRedisClients } from "@repo/redis";

@Injectable()
export class RedisShutdownService implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await quitRedisClients();
  }
}
