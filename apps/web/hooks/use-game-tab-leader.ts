"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

const HEARTBEAT_MS = 2_000;
const STALE_MS = 4_500;

interface LeaderRecord {
  tabId: string;
  heartbeat: number;
}

function readLeader(storageKey: string): LeaderRecord | null {
  try {
    const raw = localStorage.getItem(storageKey);

    if (!raw) {
      return null;
    }

    return JSON.parse(raw) as LeaderRecord;
  } catch {
    return null;
  }
}

function writeLeader(storageKey: string, tabId: string) {
  const record: LeaderRecord = {
    tabId,
    heartbeat: Date.now(),
  };

  localStorage.setItem(storageKey, JSON.stringify(record));
}

export function useGameTabLeader(gameId: string, enabled: boolean) {
  const reactId = useId();
  const tabIdRef = useRef(`${reactId}-${Math.random().toString(36).slice(2)}`);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const [isLeader, setIsLeader] = useState(enabled);
  const storageKey = `capitalist:game-leader:${gameId}`;

  const refreshLeadership = useCallback(() => {
    const current = readLeader(storageKey);
    const now = Date.now();
    const stale = !current || now - current.heartbeat > STALE_MS;
    const mine = current?.tabId === tabIdRef.current;

    if (stale || mine) {
      writeLeader(storageKey, tabIdRef.current);
      setIsLeader(true);
      return;
    }

    setIsLeader(false);
  }, [storageKey]);

  const takeOver = useCallback(() => {
    writeLeader(storageKey, tabIdRef.current);
    setIsLeader(true);
    channelRef.current?.postMessage({
      type: "takeover",
      tabId: tabIdRef.current,
    });
  }, [storageKey]);

  useEffect(() => {
    if (!enabled) {
      setIsLeader(true);
      return;
    }

    refreshLeadership();

    const channel = new BroadcastChannel(`capitalist:game:${gameId}`);
    channelRef.current = channel;

    const onMessage = () => {
      refreshLeadership();
    };

    channel.addEventListener("message", onMessage);

    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        refreshLeadership();
      }
    };

    window.addEventListener("storage", onStorage);

    const heartbeat = window.setInterval(() => {
      const current = readLeader(storageKey);

      if (current?.tabId === tabIdRef.current) {
        writeLeader(storageKey, tabIdRef.current);
        return;
      }

      refreshLeadership();
    }, HEARTBEAT_MS);

    return () => {
      window.clearInterval(heartbeat);
      channel.removeEventListener("message", onMessage);
      window.removeEventListener("storage", onStorage);

      const current = readLeader(storageKey);

      if (current?.tabId === tabIdRef.current) {
        localStorage.removeItem(storageKey);
        channel.postMessage({ type: "leader-released" });
      }

      channel.close();
      channelRef.current = null;
    };
  }, [enabled, gameId, refreshLeadership, storageKey]);

  return { isLeader, takeOver };
}
