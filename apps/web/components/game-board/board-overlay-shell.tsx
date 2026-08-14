"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

export type OverlayTone = "paper" | "emerald" | "sky" | "amber";
export type OverlayInteraction = "blocking" | "passThrough";

export interface OverlayEntry {
  key: string;
  title?: string;
  subtitle?: string;
  tone?: OverlayTone;
  /** passThrough keeps board tiles clickable (debt / trade / inspect). */
  interaction?: OverlayInteraction;
  className?: string;
  body?: ReactNode;
  footer?: ReactNode;
}

interface BoardOverlayShellProps {
  open: boolean;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer?: ReactNode;
  tone?: OverlayTone;
  className?: string;
  /**
   * `default` — absolute centered panel over the board column.
   * `band` — fills the turn+dice block inline.
   */
  size?: "default" | "band";
  interaction?: OverlayInteraction;
}

const TONE_CLASSES: Record<OverlayTone, string> = {
  paper: "border-ink bg-[#FFFCF3] text-ink",
  emerald: "border-emerald-700/40 bg-emerald-100 text-emerald-950",
  sky: "border-sky-700/40 bg-sky-100 text-sky-950",
  amber: "border-amber-700/40 bg-amber-100 text-amber-950",
};

function PanelChrome({
  title,
  subtitle,
  children,
  footer,
  compact,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** Tighter type for the inline band. */
  compact?: boolean;
}) {
  const titleStyle = compact
    ? { fontSize: "clamp(0.65rem, 1.6vw, 0.85rem)" }
    : { fontSize: "clamp(0.7rem, 1.8vw, 0.95rem)" };
  const subStyle = compact
    ? { fontSize: "clamp(0.5rem, 1.1vw, 0.65rem)" }
    : { fontSize: "clamp(0.55rem, 1.2vw, 0.7rem)" };

  return (
    <>
      {title ? (
        <div className="min-w-0">
          <h3
            className="font-display font-black tracking-wide uppercase"
            style={titleStyle}
          >
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-1 opacity-75" style={subStyle}>
              {subtitle}
            </p>
          ) : null}
        </div>
      ) : null}
      {children ? (
        <div className={compact ? "mt-3" : undefined}>{children}</div>
      ) : null}
      {footer ? (
        <div className="mt-3 flex flex-wrap gap-2">{footer}</div>
      ) : null}
    </>
  );
}

/**
 * Shared overlay chrome: default (centered over board) or band (inline turn+dice).
 */
export function BoardOverlayShell({
  open,
  title,
  subtitle,
  children,
  footer,
  tone = "paper",
  className = "",
  size = "default",
  interaction = "blocking",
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
            <PanelChrome
              title={title}
              subtitle={subtitle}
              compact
              footer={footer}
            >
              {children}
            </PanelChrome>
          </motion.div>
        ) : null}
      </AnimatePresence>
    );
  }

  const passThrough = interaction === "passThrough";

  return (
    <AnimatePresence mode="wait">
      {open ? (
        <motion.div
          key={title}
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {!passThrough ? (
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              className="bg-ink/20 md:bg-ink/10 pointer-events-auto absolute inset-0"
            />
          ) : null}
          <motion.div
            role="dialog"
            aria-modal={!passThrough}
            aria-label={title}
            className={`pointer-events-auto relative z-10 flex max-h-[min(85%,36rem)] w-full max-w-[min(100%,22rem)] flex-col ${panelClass} ${className}`}
            initial={{ scale: 0.96, y: 8, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.98, y: 6, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
          >
            <PanelChrome title={title} subtitle={subtitle} footer={footer}>
              {children}
            </PanelChrome>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Renders a single resolved overlay entry in the shared host shell. */
export function GameActionHost({ entry }: { entry: OverlayEntry | null }) {
  return (
    <BoardOverlayShell
      key={entry?.key ?? "closed"}
      open={!!entry}
      title={entry?.title ?? ""}
      subtitle={entry?.subtitle}
      tone={entry?.tone ?? "paper"}
      className={entry?.className ?? ""}
      interaction={entry?.interaction ?? "blocking"}
      footer={entry?.footer}
    >
      {entry?.body}
    </BoardOverlayShell>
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
  variant?: "primary" | "secondary" | "neutral" | "danger";
  icon?: ReactNode;
}) {
  const className =
    variant === "primary"
      ? "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-semibold text-white transition hover:bg-ink/90 disabled:opacity-50 sm:text-sm"
      : variant === "secondary"
        ? "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border-2 border-ink/20 bg-white px-3 py-2 text-xs font-medium text-ink transition hover:bg-white/90 disabled:opacity-50 sm:text-sm"
        : variant === "neutral"
          ? "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-600/90 disabled:opacity-50 sm:text-sm"
          : "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-crimson px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50 sm:text-sm";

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
