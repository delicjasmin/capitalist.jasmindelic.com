import { createClient, type RedisClientType } from "redis";

const globalForRedis = globalThis as typeof globalThis & {
  redisClient?: RedisClientType;
  redisConnectPromise?: Promise<RedisClientType | null>;
};

function getRedisUrl(): string | undefined {
  return process.env.REDIS_URL?.trim() || undefined;
}

export function isRedisEnabled(): boolean {
  return Boolean(getRedisUrl());
}

async function connectRedis(): Promise<RedisClientType | null> {
  const url = getRedisUrl();

  if (!url) {
    return null;
  }

  if (globalForRedis.redisClient?.isOpen) {
    return globalForRedis.redisClient;
  }

  if (!globalForRedis.redisConnectPromise) {
    globalForRedis.redisConnectPromise = (async () => {
      const client = createClient({ url }) as RedisClientType;

      client.on("error", (error) => {
        console.error("Redis client error", error);
      });

      await client.connect();
      globalForRedis.redisClient = client;
      return client;
    })().catch((error) => {
      globalForRedis.redisConnectPromise = undefined;
      console.error("Failed to connect to Redis", error);
      return null;
    });
  }

  return globalForRedis.redisConnectPromise;
}

export async function getRedisClient(): Promise<RedisClientType | null> {
  if (!isRedisEnabled()) {
    return null;
  }

  return connectRedis();
}

export async function createRedisPubSubClients(): Promise<{
  pubClient: RedisClientType;
  subClient: RedisClientType;
} | null> {
  const url = getRedisUrl();

  if (!url) {
    return null;
  }

  const pubClient = createClient({ url }) as RedisClientType;
  const subClient = pubClient.duplicate() as RedisClientType;

  pubClient.on("error", (error) => {
    console.error("Redis pub client error", error);
  });
  subClient.on("error", (error) => {
    console.error("Redis sub client error", error);
  });

  await Promise.all([pubClient.connect(), subClient.connect()]);

  return { pubClient, subClient };
}
