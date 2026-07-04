"use client";

import type { PublicGameUpdate } from "@repo/game-server";
import type { GameAction } from "@repo/types";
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
}

interface GameActionResponse {
  ok: boolean;
  error?: string;
  game?: PublicGameUpdate;
}

export function useGameSocket(gameId: string, enabled: boolean) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [actionPending, setActionPending] = useState(false);

  const mergeGameUpdate = useCallback(
    (update: PublicGameUpdate) => {
      const queryKey = trpc.game.get.queryKey({ gameId });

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
        };
      });
    },
    [gameId, queryClient, trpc.game.get],
  );

  const joinGameRoom = useCallback(
    (socket: Socket) => {
      socket.emit("game:join", { gameId }, (response: GameJoinResponse) => {
        if (response.ok && response.game) {
          mergeGameUpdate(response.game);
          return;
        }

        void queryClient.invalidateQueries({
          queryKey: trpc.game.get.queryKey({ gameId }),
        });
      });
    },
    [gameId, mergeGameUpdate, queryClient, trpc.game.get],
  );

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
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
      joinGameRoom(socket);
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("game:update", (update: PublicGameUpdate) => {
      mergeGameUpdate(update);
    });

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("game:update");
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [enabled, gameId, joinGameRoom, mergeGameUpdate]);

  const emitAction = useCallback(
    (action: GameAction) => {
      const socket = socketRef.current;

      if (!socket?.connected) {
        return Promise.reject(new Error("Socket is not connected"));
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
              mergeGameUpdate(response.game);
            }

            resolve();
          },
        );
      });
    },
    [gameId, mergeGameUpdate],
  );

  return {
    connected,
    actionPending,
    emitAction,
  };
}
