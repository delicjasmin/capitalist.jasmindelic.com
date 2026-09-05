import {
  getRedisClient,
  isRedisEnabled,
  withRedisTimeout,
} from "@repo/redis";
import type { VotePublic } from "@repo/types";
import { GameServiceError } from "./game-service";

export interface VoteStored {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
}

export function toPublicVote(stored: VoteStored, neededYes: number): VotePublic {
  return {
    initiatorId: stored.initiatorId,
    startedAtMs: stored.startedAtMs,
    expiresAtMs: stored.expiresAtMs,
    yesVoterIds: [...stored.yesVoterIds],
    neededYes,
  };
}

export async function getStoredVote(
  redisKey: string,
  label: string,
): Promise<VoteStored | null> {
  const redis = await getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    const raw = await withRedisTimeout(redis.get(redisKey), {
      label: `${label}.get`,
    });
    return raw ? (JSON.parse(raw) as VoteStored) : null;
  } catch (error) {
    console.error(`Redis ${label} get failed`, error);
    return null;
  }
}

export async function setStoredVote(
  redisKey: string,
  label: string,
  vote: VoteStored,
): Promise<void> {
  const redis = await getRedisClient();
  if (!redis) {
    throw new GameServiceError("BAD_REQUEST", "Live sync requires Redis");
  }

  const ttlSeconds = Math.max(
    1,
    Math.ceil((vote.expiresAtMs - Date.now()) / 1000) + 5,
  );

  await withRedisTimeout(
    redis.set(redisKey, JSON.stringify(vote), {
      EX: ttlSeconds,
    }),
    { label: `${label}.set` },
  );
}

export async function clearStoredVote(
  redisKey: string,
  label: string,
): Promise<void> {
  const redis = await getRedisClient();
  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(redis.del([redisKey]), {
      label: `${label}.clear`,
    });
  } catch (error) {
    console.error(`Redis ${label} clear failed`, error);
  }
}

export function castYesOnVote(
  stored: VoteStored,
  userId: string,
  neededYes: number,
): { alreadyVoted: boolean; passed: boolean; next: VoteStored } {
  if (stored.yesVoterIds.includes(userId)) {
    return { alreadyVoted: true, passed: false, next: stored };
  }

  const next: VoteStored = {
    ...stored,
    yesVoterIds: [...stored.yesVoterIds, userId],
  };

  return {
    alreadyVoted: false,
    passed: next.yesVoterIds.length >= neededYes,
    next,
  };
}

export function requireRedisVotes(featureLabel: string) {
  if (!isRedisEnabled()) {
    throw new GameServiceError(
      "BAD_REQUEST",
      `${featureLabel} require Redis live sync`,
    );
  }
}
