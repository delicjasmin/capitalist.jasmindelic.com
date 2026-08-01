import { createClient, type RedisClientType } from "redis";

const CONNECT_TIMEOUT_MS = 5_000;

const globalForRedis = globalThis as typeof globalThis & {
  redisClient?: RedisClientType;
  redisConnectPromise?: Promise<RedisClientType | null>;
  redisPubSubClients?: Array<{
    pubClient: RedisClientType;
    subClient: RedisClientType;
  }>;
};

function getRedisUrl(): string | undefined {
  return process.env.REDIS_URL?.trim() || undefined;
}

export function isRedisEnabled(): boolean {
  return Boolean(getRedisUrl());
}

/** Socket.IO Redis adapter — default on when REDIS_URL is set; set false for single-process localdev. */
export function isRedisSocketAdapterEnabled(): boolean {
  if (!isRedisEnabled()) {
    return false;
  }

  const flag = process.env.REDIS_SOCKET_ADAPTER?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "off") {
    return false;
  }

  return true;
}

function createConfiguredClient(url: string): RedisClientType {
  return createClient({
    url,
    disableOfflineQueue: true,
    commandsQueueMaxLength: 100,
    socket: {
      connectTimeout: CONNECT_TIMEOUT_MS,
      reconnectStrategy(retries) {
        if (retries > 10) {
          return false;
        }

        return Math.min(retries * 100, 2_000);
      },
    },
  }) as RedisClientType;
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
      const client = createConfiguredClient(url);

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
  if (!isRedisSocketAdapterEnabled()) {
    return null;
  }

  const url = getRedisUrl();

  if (!url) {
    return null;
  }

  const pubClient = createConfiguredClient(url);
  const subClient = pubClient.duplicate() as RedisClientType;

  pubClient.on("error", (error) => {
    console.error("Redis pub client error", error);
  });
  subClient.on("error", (error) => {
    console.error("Redis sub client error", error);
  });

  await Promise.all([pubClient.connect(), subClient.connect()]);

  const clients = { pubClient, subClient };
  globalForRedis.redisPubSubClients ??= [];
  globalForRedis.redisPubSubClients.push(clients);

  return clients;
}

async function quitClient(client: RedisClientType | undefined): Promise<void> {
  if (!client?.isOpen) {
    return;
  }

  try {
    await client.quit();
  } catch (error) {
    console.error("Failed to quit Redis client", error);
    try {
      client.destroy();
    } catch {
      // ignore
    }
  }
}

/** Close shared command + Socket.IO pub/sub clients (call on process shutdown). */
export async function quitRedisClients(): Promise<void> {
  const pubSub = globalForRedis.redisPubSubClients ?? [];
  globalForRedis.redisPubSubClients = [];

  await Promise.all(
    pubSub.flatMap(({ pubClient, subClient }) => [
      quitClient(pubClient),
      quitClient(subClient),
    ]),
  );

  const commandClient = globalForRedis.redisClient;
  globalForRedis.redisClient = undefined;
  globalForRedis.redisConnectPromise = undefined;
  await quitClient(commandClient);
}
