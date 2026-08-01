"use client";

import type { PublicGameUpdate } from "@repo/game-server";
import type {
  GameAction,
  GiveUpVoteStatus,
  RematchReadyPayload,
  RematchVoteStatus,
} from "@repo/types";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useTRPC } from "@/trpc/client";

function getSocketUrl() {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
}

interface GameJoinResponse {
  ok: boolean;
  error?: string;
  game?: PublicGameUpdate;
  giveUp?: GiveUpVoteStatus;
  rematch?: RematchVoteStatus;
}

interface GameActionResponse {
  ok: boolean;
  error?: string;
  game?: PublicGameUpdate;
}

interface GiveUpResponse {
  ok: boolean;
  error?: string;
  giveUp?: GiveUpVoteStatus;
  game?: PublicGameUpdate;
}

interface RematchResponse {
  ok: boolean;
  error?: string;
  rematch?: RematchVoteStatus;
  game?: PublicGameUpdate;
  ready?: RematchReadyPayload;
}

const MAX_JOIN_ATTEMPTS = 5;

type GameGetInput = { gameId: string } | { code: string };

export function useGameSocket(
  gameId: string,
  enabled: boolean,
  gameGetInput: GameGetInput,
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [roomJoined, setRoomJoined] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [giveUpStatus, setGiveUpStatus] = useState<GiveUpVoteStatus>({
    vote: null,
    cooldownUntilMs: null,
  });
  const [rematchStatus, setRematchStatus] = useState<RematchVoteStatus>({
    vote: null,
    eligible: false,
  });
  const onRematchReadyRef = useRef<((payload: RematchReadyPayload) => void) | null>(
    null,
  );

  const mergeGameUpdate = useCallback(
    (update: PublicGameUpdate) => {
      const queryKey = trpc.game.get.queryKey(gameGetInput);

      queryClient.setQueryData(queryKey, (current) => {
        if (!current) {
          void queryClient.invalidateQueries({ queryKey });
          return current;
        }

        return {
          ...current,
          id: update.id,
          code: update.code,
          status: update.status,
          hostId: update.hostId,
          players: update.players,
          state: update.state,
          finishedAt: update.finishedAt,
          rematchConsumedAt: update.rematchConsumedAt,
        };
      });
    },
    [gameGetInput, queryClient, trpc.game.get],
  );

  const mergeGameUpdateRef = useRef(mergeGameUpdate);
  mergeGameUpdateRef.current = mergeGameUpdate;

  const joinGameRoom = useCallback(
    (socket: Socket, attempt = 0) => {
      socket.emit("game:join", { gameId }, (response: GameJoinResponse) => {
        if (response.ok && response.game) {
          setRoomJoined(true);
          mergeGameUpdateRef.current(response.game);
          if (response.giveUp) {
            setGiveUpStatus(response.giveUp);
          }
          if (response.rematch) {
            setRematchStatus(response.rematch);
          }
          return;
        }

        if (attempt < MAX_JOIN_ATTEMPTS) {
          window.setTimeout(
            () => joinGameRoomRef.current(socket, attempt + 1),
            250 * (attempt + 1),
          );
          return;
        }

        setRoomJoined(false);
        void queryClient.invalidateQueries({
          queryKey: trpc.game.get.queryKey(gameGetInput),
        });
      });
    },
    [gameGetInput, gameId, queryClient, trpc.game.get],
  );

  const joinGameRoomRef = useRef(joinGameRoom);
  joinGameRoomRef.current = joinGameRoom;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      setRoomJoined(false);
      setGiveUpStatus({ vote: null, cooldownUntilMs: null });
      setRematchStatus({ vote: null, eligible: false });
      return;
    }

    const socket = io(getSocketUrl(), {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
      setRoomJoined(false);
    };

    const handleReady = () => {
      setConnected(true);
      joinGameRoomRef.current(socket);
    };

    const handleDisconnect = () => {
      setConnected(false);
      setRoomJoined(false);
    };

    const handleGameUpdate = (update: PublicGameUpdate) => {
      mergeGameUpdateRef.current(update);
    };

    const handleGiveUpUpdate = (status: GiveUpVoteStatus) => {
      setGiveUpStatus(status);
    };

    const handleRematchUpdate = (status: RematchVoteStatus) => {
      setRematchStatus(status);
    };

    const handleRematchReady = (payload: RematchReadyPayload) => {
      onRematchReadyRef.current?.(payload);
    };

    socket.on("connect", handleConnect);
    socket.on("socket:ready", handleReady);
    socket.on("disconnect", handleDisconnect);
    socket.on("game:update", handleGameUpdate);
    socket.on("game:give_up:update", handleGiveUpUpdate);
    socket.on("game:rematch:update", handleRematchUpdate);
    socket.on("game:rematch:ready", handleRematchReady);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("socket:ready", handleReady);
      socket.off("disconnect", handleDisconnect);
      socket.off("game:update", handleGameUpdate);
      socket.off("game:give_up:update", handleGiveUpUpdate);
      socket.off("game:rematch:update", handleRematchUpdate);
      socket.off("game:rematch:ready", handleRematchReady);
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setRoomJoined(false);
      setGiveUpStatus({ vote: null, cooldownUntilMs: null });
      setRematchStatus({ vote: null, eligible: false });
    };
  }, [enabled, gameId, gameGetInput]);

  const emitAction = useCallback(
    (action: GameAction) => {
      const socket = socketRef.current;

      if (!socket?.connected) {
        return Promise.reject(new Error("Socket is not connected"));
      }

      if (!roomJoined) {
        return Promise.reject(new Error("Live sync is not ready yet"));
      }

      setActionPending(true);

      return new Promise<void>((resolve, reject) => {
        socket.emit(
          "game:action",
          { gameId, action },
          (response: GameActionResponse) => {
            setActionPending(false);

            if (!response.ok) {
              reject(new Error(response.error ?? "Action failed"));
              return;
            }

            if (response.game) {
              mergeGameUpdateRef.current(response.game);
            }

            resolve();
          },
        );
      });
    },
    [gameId, roomJoined],
  );

  const emitGiveUp = useCallback(
    (event: "game:give_up:start" | "game:give_up:vote") => {
      const socket = socketRef.current;

      if (!socket?.connected) {
        return Promise.reject(new Error("Socket is not connected"));
      }

      if (!roomJoined) {
        return Promise.reject(new Error("Live sync is not ready yet"));
      }

      return new Promise<void>((resolve, reject) => {
        socket.emit(event, { gameId }, (response: GiveUpResponse) => {
          if (!response.ok) {
            reject(new Error(response.error ?? "Give-up vote failed"));
            return;
          }

          if (response.giveUp) {
            setGiveUpStatus(response.giveUp);
          }

          if (response.game) {
            mergeGameUpdateRef.current(response.game);
          }

          resolve();
        });
      });
    },
    [gameId, roomJoined],
  );

  const emitRematch = useCallback(
    (
      event:
        | "game:rematch:start"
        | "game:rematch:vote"
        | "game:rematch:expire",
    ) => {
      const socket = socketRef.current;

      if (!socket?.connected) {
        return Promise.reject(new Error("Socket is not connected"));
      }

      if (!roomJoined) {
        return Promise.reject(new Error("Live sync is not ready yet"));
      }

      return new Promise<RematchReadyPayload | null>((resolve, reject) => {
        socket.emit(event, { gameId }, (response: RematchResponse) => {
          if (!response.ok) {
            reject(new Error(response.error ?? "Rematch vote failed"));
            return;
          }

          if (response.rematch) {
            setRematchStatus(response.rematch);
          }

          if (response.game) {
            mergeGameUpdateRef.current(response.game);
          }

          resolve(response.ready ?? null);
        });
      });
    },
    [gameId, roomJoined],
  );

  const startGiveUpVote = useCallback(
    () => emitGiveUp("game:give_up:start"),
    [emitGiveUp],
  );

  const voteGiveUpYes = useCallback(
    () => emitGiveUp("game:give_up:vote"),
    [emitGiveUp],
  );

  const startRematchVote = useCallback(
    () => emitRematch("game:rematch:start"),
    [emitRematch],
  );

  const voteRematchYes = useCallback(
    () => emitRematch("game:rematch:vote"),
    [emitRematch],
  );

  const expireRematchVote = useCallback(
    () => emitRematch("game:rematch:expire"),
    [emitRematch],
  );

  const setOnRematchReady = useCallback(
    (handler: ((payload: RematchReadyPayload) => void) | null) => {
      onRematchReadyRef.current = handler;
    },
    [],
  );

  return {
    connected,
    roomJoined,
    actionPending,
    emitAction,
    giveUpStatus,
    setGiveUpStatus,
    startGiveUpVote,
    voteGiveUpYes,
    rematchStatus,
    setRematchStatus,
    startRematchVote,
    voteRematchYes,
    expireRematchVote,
    setOnRematchReady,
  };
}
