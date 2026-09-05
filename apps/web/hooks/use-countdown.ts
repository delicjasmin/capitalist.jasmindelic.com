"use client";

import { useEffect, useRef, useState } from "react";

export function useCountdown(deadlineMs: number | null) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!deadlineMs) {
      return;
    }

    const timeout = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(id);
    };
  }, [deadlineMs]);

  return deadlineMs ? Math.max(0, deadlineMs - nowMs) : 0;
}

export function formatSeconds(ms: number) {
  return Math.ceil(ms / 1000);
}

export function useVoteExpiry(
  expiresAtMs: number,
  startedAtMs: number,
  remainingMs: number,
  onExpired: () => void,
) {
  const expiredRef = useRef(false);

  useEffect(() => {
    expiredRef.current = false;
  }, [expiresAtMs, startedAtMs]);

  useEffect(() => {
    if (remainingMs > 0 || expiredRef.current) {
      return;
    }
    expiredRef.current = true;
    onExpired();
  }, [remainingMs, onExpired]);
}
