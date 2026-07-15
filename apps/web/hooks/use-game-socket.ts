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

    socket.on("connect", handleConnect);
    socket.on("socket:ready", handleReady);
    socket.on("disconnect", handleDisconnect);
    socket.on("game:update", handleGameUpdate);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("socket:ready", handleReady);
      socket.off("disconnect", handleDisconnect);
      socket.off("game:update", handleGameUpdate);
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setRoomJoined(false);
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

  return {
    connected,
    roomJoined,
    actionPending,
    emitAction,
  };
}
