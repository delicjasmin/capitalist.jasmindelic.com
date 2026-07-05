"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Skull,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";


export type NotificationType =
  | "success"
  | "trade_offer"
  | "robbery"
  | "warning"
  | "error";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  durationMs?: number;
}

interface GameNotificationsProps {
  notifications: Notification[];
  onDismiss: (id: string) => void;
}

const TYPE_STYLES: Record<
  NotificationType,
  { bg: string; border: string; icon: React.ReactNode; titleColor: string }
> = {
  success: {
    bg: "rgba(20,83,45,0.95)",
    border: "#22c55e",
    icon: <CheckCircle2 className="h-5 w-5 text-green-400" />,
    titleColor: "#86efac",
  },
  trade_offer: {
    bg: "rgba(30,58,138,0.95)",
    border: "#60a5fa",
    icon: <ArrowRightLeft className="h-5 w-5 text-blue-400" />,
    titleColor: "#93c5fd",
  },
  robbery: {
    bg: "rgba(127,29,29,0.95)",
    border: "#f87171",
    icon: <Skull className="h-5 w-5 text-red-400" />,
    titleColor: "#fca5a5",
  },
  warning: {
    bg: "rgba(120,53,15,0.95)",
    border: "#fb923c",
    icon: <AlertTriangle className="h-5 w-5 text-orange-400" />,
    titleColor: "#fdba74",
  },
  error: {
    bg: "rgba(127,29,29,0.95)",
    border: "#f87171",
    icon: <XCircle className="h-5 w-5 text-red-400" />,
    titleColor: "#fca5a5",
  },
};

function NotificationCard({
  notification,
  onDismiss,
}: {
  notification: Notification;
  onDismiss: () => void;
}) {
  const style = TYPE_STYLES[notification.type];
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const ms = notification.durationMs ?? 4000;
    timerRef.current = setTimeout(onDismiss, ms);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [notification.durationMs, onDismiss]);

  return (
    <div
      className="flex w-72 cursor-pointer items-start gap-3 rounded-xl p-4 shadow-2xl backdrop-blur-sm"
      style={{
        background: style.bg,
        border: `1.5px solid ${style.border}40`,
        boxShadow: `0 4px 24px rgba(0,0,0,0.5), 0 0 0 1px ${style.border}20`,
      }}
      onClick={onDismiss}
    >
      <div className="mt-0.5 shrink-0">{style.icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold" style={{ color: style.titleColor }}>
          {notification.title}
        </p>
        {notification.message ? (
          <p className="mt-0.5 text-xs text-white/60">{notification.message}</p>
        ) : null}
      </div>
      {/* Progress bar */}
      <div className="absolute bottom-0 left-0 h-0.5 w-full overflow-hidden rounded-b-xl">
        <motion.div
          className="h-full"
          style={{ backgroundColor: style.border }}
          initial={{ width: "100%" }}
          animate={{ width: "0%" }}
          transition={{ duration: (notification.durationMs ?? 4000) / 1000, ease: "linear" }}
        />
      </div>
    </div>
  );
}

export function GameNotifications({ notifications, onDismiss }: GameNotificationsProps) {
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-50 flex flex-col items-end gap-2">
      <AnimatePresence mode="popLayout">
        {notifications.map((n) => (
          <motion.div
            key={n.id}
            layout
            initial={{ opacity: 0, x: 80, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 80, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            className="pointer-events-auto relative"
          >
            <NotificationCard
              notification={n}
              onDismiss={() => onDismiss(n.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Hook to manage a notification queue */
export function useNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const counterRef = useRef(0);

  const push = (n: Omit<Notification, "id">) => {
    const id = `notif-${++counterRef.current}`;
    setNotifications((prev) => [...prev, { ...n, id }]);
    return id;
  };

  const dismiss = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  return { notifications, push, dismiss };
}
