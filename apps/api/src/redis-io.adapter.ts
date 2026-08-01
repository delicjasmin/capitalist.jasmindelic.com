import { IoAdapter } from "@nestjs/platform-socket.io";
import {
  createRedisPubSubClients,
  isRedisEnabled,
  isRedisSocketAdapterEnabled,
} from "@repo/redis";
import { Logger } from "@nestjs/common";
import { createAdapter } from "@socket.io/redis-adapter";
import type { Server, ServerOptions } from "socket.io";

export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;

  async connectToRedis(): Promise<void> {
    if (!isRedisEnabled()) {
      this.logger.warn(
        "REDIS_URL is not set — Socket.IO will run without a Redis adapter",
      );
      return;
    }

    if (!isRedisSocketAdapterEnabled()) {
      this.logger.warn(
        "REDIS_SOCKET_ADAPTER disabled — Socket.IO will run without a Redis adapter (single-process only)",
      );
      return;
    }

    const clients = await createRedisPubSubClients();

    if (!clients) {
      this.logger.warn(
        "Failed to create Redis pub/sub clients — Socket.IO will run without a Redis adapter",
      );
      return;
    }

    this.adapterConstructor = createAdapter(
      clients.pubClient,
      clients.subClient,
    );
    this.logger.log("Socket.IO Redis adapter enabled");
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;

    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }

    return server;
  }
}
