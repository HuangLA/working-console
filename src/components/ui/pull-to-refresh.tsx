"use client";

import React, { type RefObject, useEffect, useRef, useState } from "react";
import { Check, RefreshCw } from "lucide-react";
import type { CopyBundle } from "@/lib/i18n";

export type PullToRefreshState =
  | "idle"
  | "pulling"
  | "ready"
  | "refreshing"
  | "done";

export interface UsePullToRefreshOptions {
  containerRef: RefObject<HTMLElement | null>;
  disabled?: boolean;
  onRefresh: () => Promise<boolean | void>;
  threshold?: number;
  maxPull?: number;
}

export interface UsePullToRefreshResult {
  pullDistance: number;
  status: PullToRefreshState;
  isDragging: boolean;
  progress: number;
}

const ACTIVATION_SLOP = 8;

function getWindowScrollTop(): number {
  if (typeof window === "undefined") return 0;
  return (
    window.scrollY ||
    document.documentElement.scrollTop ||
    document.body.scrollTop ||
    0
  );
}

function isAtTop(container: HTMLElement | null): boolean {
  return getWindowScrollTop() <= 0 && (container?.scrollTop ?? 0) <= 0;
}

function hasScrolledAncestor(
  target: EventTarget | null,
  boundary: HTMLElement
): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== boundary) {
    if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) {
      const overflowY = window.getComputedStyle(el).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

function shouldIgnoreTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  return (
    target.closest(
      '[data-ptr-ignore="true"], .touch-none, input, textarea, select, [contenteditable="true"]'
    ) !== null
  );
}

export function usePullToRefresh({
  containerRef,
  disabled = false,
  onRefresh,
  threshold = 64,
  maxPull = 104,
}: UsePullToRefreshOptions): UsePullToRefreshResult {
  const [pullDistance, setPullDistance] = useState(0);
  const [status, setStatus] = useState<PullToRefreshState>("idle");
  const [isDragging, setIsDragging] = useState(false);

  const statusRef = useRef<PullToRefreshState>("idle");
  const pullDistanceRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  const disabledRef = useRef(disabled);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const trackingRef = useRef(false);
  const pullingRef = useRef(false);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const clearDoneTimer = () => {
      if (doneTimerRef.current) {
        clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };

    const setStatusSynced = (next: PullToRefreshState) => {
      statusRef.current = next;
      setStatus(next);
    };

    const setPullSynced = (next: number) => {
      pullDistanceRef.current = next;
      setPullDistance(next);
    };

    const resetGesture = () => {
      trackingRef.current = false;
      pullingRef.current = false;
      setIsDragging(false);
      setPullSynced(0);
      setStatusSynced("idle");
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        disabledRef.current ||
        statusRef.current === "refreshing" ||
        e.touches.length !== 1 ||
        shouldIgnoreTarget(e.target) ||
        !isAtTop(container) ||
        hasScrolledAncestor(e.target, container)
      ) {
        return;
      }

      clearDoneTimer();
      startXRef.current = e.touches[0].clientX;
      startYRef.current = e.touches[0].clientY;
      trackingRef.current = true;
      pullingRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!trackingRef.current) return;
      if (e.touches.length !== 1) {
        if (pullingRef.current) {
          resetGesture();
        } else {
          trackingRef.current = false;
        }
        return;
      }

      const dx = e.touches[0].clientX - startXRef.current;
      const dy = e.touches[0].clientY - startYRef.current;

      if (!pullingRef.current) {
        if (Math.hypot(dx, dy) < ACTIVATION_SLOP) {
          return;
        }
        if (
          dy <= 0 ||
          dy < Math.abs(dx) * 1.3 ||
          !isAtTop(container)
        ) {
          trackingRef.current = false;
          return;
        }
        pullingRef.current = true;
        setIsDragging(true);
      }

      if (dy <= 0) {
        setPullSynced(0);
        setStatusSynced("idle");
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const effective = Math.max(0, dy - ACTIVATION_SLOP);
      const nextPull = Math.round(maxPull * (1 - Math.exp(-effective / 170)));
      setPullSynced(nextPull);
      setStatusSynced(nextPull >= threshold ? "ready" : "pulling");
    };

    const onTouchEndOrCancel = async () => {
      if (!trackingRef.current) return;
      const wasPulling = pullingRef.current;
      const currentPull = pullDistanceRef.current;

      trackingRef.current = false;
      pullingRef.current = false;
      setIsDragging(false);

      if (wasPulling && currentPull >= threshold) {
        setStatusSynced("refreshing");
        setPullSynced(44);

        const [ok] = await Promise.all([
          Promise.resolve(onRefreshRef.current()).catch(() => false),
          new Promise<void>((resolve) => setTimeout(resolve, 380)),
        ]);

        if (ok === false) {
          setStatusSynced("idle");
          setPullSynced(0);
          return;
        }

        setStatusSynced("done");
        setPullSynced(38);
        doneTimerRef.current = setTimeout(() => {
          setStatusSynced("idle");
          setPullSynced(0);
          doneTimerRef.current = null;
        }, 480);
      } else {
        setStatusSynced("idle");
        setPullSynced(0);
      }
    };

    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: false });
    container.addEventListener("touchend", onTouchEndOrCancel, {
      passive: true,
    });
    container.addEventListener("touchcancel", onTouchEndOrCancel, {
      passive: true,
    });

    return () => {
      clearDoneTimer();
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", onTouchEndOrCancel);
      container.removeEventListener("touchcancel", onTouchEndOrCancel);
    };
  }, [containerRef, maxPull, threshold]);

  return {
    pullDistance,
    status,
    isDragging,
    progress: Math.min(1, pullDistance / threshold),
  };
}

export function PullToRefreshIndicator({
  pullDistance,
  status,
  isDragging,
  progress,
  copy,
}: UsePullToRefreshResult & { copy: CopyBundle }) {
  const opacity =
    status === "idle" && pullDistance === 0
      ? 0
      : Math.min(1, pullDistance / 28);

  return (
    <div
      aria-live="polite"
      className="flex items-center justify-center overflow-hidden"
      style={{
        height: `${pullDistance}px`,
        opacity,
        transition: isDragging
          ? "none"
          : "height 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      }}
    >
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] shadow-sm">
        {status === "done" ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span>{copy.common.refreshed}</span>
          </>
        ) : status === "refreshing" ? (
          <>
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--text-primary)]" />
            <span>{copy.common.refreshing}</span>
          </>
        ) : status === "ready" ? (
          <>
            <RefreshCw
              className="h-3.5 w-3.5 text-[var(--text-primary)]"
              style={{
                transform: "rotate(180deg)",
                transition: "transform 140ms ease",
              }}
            />
            <span>{copy.common.releaseToRefresh}</span>
          </>
        ) : (
          <>
            <RefreshCw
              className="h-3.5 w-3.5 text-[var(--text-muted)]"
              style={{
                transform: `rotate(${Math.round(progress * 180)}deg)`,
              }}
            />
            <span>{copy.common.pullToRefresh}</span>
          </>
        )}
      </div>
    </div>
  );
}
