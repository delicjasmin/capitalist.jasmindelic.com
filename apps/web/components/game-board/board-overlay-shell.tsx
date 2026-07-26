"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

interface BoardOverlayShellProps {
  open: boolean;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** Softer backdrop so the board stays readable behind decision UI. */
  tone?: "paper" | "emerald" | "sky" | "amber";
  className?: string;
  /** Hide the default title/subtitle block (still used for aria-label). */
  hideHeader?: boolean;
  /**
   * `default` — centered modal over the whole board center.
   * `band` — fills the turn+dice block (absolute overlay; does not reflow layout).
   */
  size?: "default" | "band";
}

const TONE_CLASSES: Record<
  NonNullable<BoardOverlayShellProps["tone"]>,
  string
> = {
  paper: "border-ink bg-[#FFFCF3] text-ink",
  emerald: "border-emerald-700/40 bg-emerald-100 text-emerald-950",
  sky: "border-sky-700/40 bg-sky-100 text-sky-950",
  amber: "border-amber-700/40 bg-amber-100 text-amber-950",
};

/**
 * Shared center-stage overlay for jail / card / buy / auction / end-turn.
 */
export function BoardOverlayShell({
  open,
  title,
  subtitle,
  children,
  footer,
  tone = "paper",
  className = "",
  hideHeader = false,
  size = "default",
}: BoardOverlayShellProps) {
  const panelClass = `pointer-events-auto overflow-y-auto rounded-xl border-2 p-3 shadow-[4px_4px_0_rgba(28,26,36,0.35)] sm:p-4 ${TONE_CLASSES[tone]}`;

  if (size === "band") {
    return (
      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`${panelClass} flex h-full w-full flex-col justify-center ${className}`}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
          >
            {!hideHeader ? (
              <>
                <h3
                  className="font-display font-black tracking-wide uppercase"
                  style={{ fontSize: "clamp(0.65rem, 1.6vw, 0.85rem)" }}
                >
                  {title}
                </h3>
                {subtitle ? (
                  <p
                    className="mt-1 opacity-75"
                    style={{ fontSize: "clamp(0.5rem, 1.1vw, 0.65rem)" }}
                  >
                    {subtitle}
                  </p>
                ) : null}
              </>
            ) : null}
            {children ? (
              <div className={hideHeader ? undefined : "mt-1.5"}>
                {children}
              </div>
            ) : null}
            {footer ? (
              <div className="mt-2 flex flex-wrap gap-2">{footer}</div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`${panelClass} max-h-[90%] w-full max-w-[min(100%,18rem)] sm:max-w-[20rem] ${className}`}
            initial={{ scale: 0.92, y: 8 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 6, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
          >
            {!hideHeader ? (
              <>
                <h3
                  className="font-display font-black tracking-wide uppercase"
                  style={{ fontSize: "clamp(0.7rem, 1.8vw, 0.95rem)" }}
                >
                  {title}
                </h3>
                {subtitle ? (
                  <p
                    className="mt-1 opacity-75"
                    style={{ fontSize: "clamp(0.55rem, 1.2vw, 0.7rem)" }}
                  >
                    {subtitle}
                  </p>
                ) : null}
              </>
            ) : null}
            {children ? (
              <div className={hideHeader ? undefined : "mt-3"}>{children}</div>
            ) : null}
            {footer ? (
              <div className="mt-3 flex flex-wrap gap-2">{footer}</div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function BoardActionButton({
  label,
  onClick,
  disabled,
  variant = "primary",
  icon,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  icon?: ReactNode;
}) {
  const className =
    variant === "primary"
      ? "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white transition hover:bg-ink/90 disabled:opacity-50 sm:text-sm"
      : variant === "danger"
        ? "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-crimson px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50 sm:text-sm"
        : "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-ink/20 bg-white px-3 py-2 text-xs font-medium text-ink transition hover:bg-white/90 disabled:opacity-50 sm:text-sm";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {icon}
      {label}
    </button>
  );
}
