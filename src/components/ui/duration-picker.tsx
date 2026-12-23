"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useSpring,
  useTransform,
} from "framer-motion";
import { Minus, Plus, Timer, X } from "lucide-react";
import {
  DURATION_UNIT_CONFIG,
  ESTIMATED_DURATION_UNITS,
  clampDurationForUnit,
  formatDurationPreset,
} from "@/lib/duration";
import type { EstimatedDurationUnit, Locale } from "@/types/console";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const DRUM_SPRING = {
  stiffness: 220,
  damping: 26,
  mass: 0.78,
};

const SLIDER_SPRING = {
  stiffness: 340,
  damping: 32,
  mass: 0.55,
};

function DrumDigit({
  digit,
  spring,
  digitHeight,
}: {
  digit: number;
  spring: ReturnType<typeof useSpring>;
  digitHeight: number;
}) {
  const y = useTransform(spring, (latest) => {
    const placeDigit = ((latest % 10) + 10) % 10;
    let offset = digit - placeDigit;
    if (offset > 5) offset -= 10;
    if (offset < -5) offset += 10;
    return offset * digitHeight;
  });

  const opacity = useTransform(spring, (latest) => {
    const placeDigit = ((latest % 10) + 10) % 10;
    let offset = digit - placeDigit;
    if (offset > 5) offset -= 10;
    if (offset < -5) offset += 10;
    const dist = Math.abs(offset);
    if (dist > 1.35) return 0;
    return Math.max(0, 1 - dist * 0.62);
  });

  const scale = useTransform(spring, (latest) => {
    const placeDigit = ((latest % 10) + 10) % 10;
    let offset = digit - placeDigit;
    if (offset > 5) offset -= 10;
    if (offset < -5) offset += 10;
    const dist = Math.abs(offset);
    return Math.max(0.84, 1 - dist * 0.12);
  });

  return (
    <motion.span
      style={{ y, opacity, scale, height: digitHeight, lineHeight: `${digitHeight}px` }}
      className="absolute inset-x-0 top-1/2 -mt-[var(--half-h)] flex items-center justify-center will-change-transform select-none"
      aria-hidden="true"
    >
      {digit}
    </motion.span>
  );
}

function DigitColumn({
  value,
  place,
  digitHeight,
  digitWidth,
}: {
  value: number;
  place: number;
  digitHeight: number;
  digitWidth: number;
}) {
  const stepCount = Math.floor(Math.max(0, value) / Math.pow(10, place));
  const spring = useSpring(stepCount, DRUM_SPRING);

  useEffect(() => {
    spring.set(stepCount);
  }, [stepCount, spring]);

  return (
    <motion.span
      layout
      initial={{ width: 0, opacity: 0, scale: 0.9 }}
      animate={{ width: digitWidth, opacity: 1, scale: 1 }}
      exit={{ width: 0, opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      style={
        {
          height: digitHeight + 8,
          ["--half-h" as string]: `${digitHeight / 2}px`,
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
        } as React.CSSProperties
      }
      className="relative inline-block overflow-hidden align-middle"
    >
      {DIGITS.map((d) => (
        <DrumDigit
          key={d}
          digit={d}
          spring={spring}
          digitHeight={digitHeight}
        />
      ))}
    </motion.span>
  );
}

export function RollingNumber({
  value,
  compact = false,
  className = "",
}: {
  value: number;
  compact?: boolean;
  className?: string;
}) {
  const safeVal = Math.max(0, Math.round(value));
  const digitCount = String(safeVal).length;
  // Ordered highest place -> ones place, keyed by place value so place=0 never remounts
  const places: number[] = [];
  for (let p = digitCount - 1; p >= 0; p--) {
    places.push(p);
  }

  const digitHeight = compact ? 30 : 38;
  const digitWidth = compact ? 18 : 23;

  return (
    <span
      className={`font-mono-meta inline-flex items-center justify-center font-semibold tracking-tight tabular-nums ${
        compact ? "text-2xl" : "text-[32px]"
      } ${className}`}
      aria-live="polite"
      aria-label={String(safeVal)}
    >
      <AnimatePresence initial={false}>
        {places.map((place) => (
          <DigitColumn
            key={place}
            place={place}
            value={safeVal}
            digitHeight={digitHeight}
            digitWidth={digitWidth}
          />
        ))}
      </AnimatePresence>
    </span>
  );
}

function SmoothDurationSlider({
  min,
  max,
  value,
  presets,
  onPreview,
  onCommit,
  ariaLabel,
}: {
  min: number;
  max: number;
  value: number;
  presets: readonly number[];
  onPreview: (v: number) => void;
  onCommit: (v: number) => void;
  ariaLabel: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);

  const ratio = max > min ? (value - min) / (max - min) : 0;
  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const springRatio = useSpring(clampedRatio, SLIDER_SPRING);

  useEffect(() => {
    if (draggingRef.current) {
      // Tighter direct response while actively dragging
      springRatio.set(clampedRatio);
    } else {
      springRatio.set(clampedRatio);
    }
  }, [clampedRatio, springRatio]);

  const fillWidth = useTransform(springRatio, (r) => `${r * 100}%`);
  const thumbLeft = useTransform(springRatio, (r) => `${r * 100}%`);

  const resolveValueFromClientX = useCallback(
    (clientX: number): number => {
      const el = trackRef.current;
      if (!el) return value;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return value;
      const rawRatio = Math.max(
        0,
        Math.min(1, (clientX - rect.left) / rect.width)
      );
      return Math.round(min + rawRatio * (max - min));
    },
    [min, max, value]
  );

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    const next = resolveValueFromClientX(e.clientX);
    onPreview(next);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    e.stopPropagation();
    const next = resolveValueFromClientX(e.clientX);
    if (next !== value) {
      onPreview(next);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    const next = resolveValueFromClientX(e.clientX);
    onPreview(next);
    onCommit(next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 5 : 1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      next = Math.min(max, value + step);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      next = Math.max(min, value - step);
    } else if (e.key === "Home") {
      next = min;
    } else if (e.key === "End") {
      next = max;
    }
    if (next !== null) {
      e.preventDefault();
      onPreview(next);
      onCommit(next);
    }
  }

  return (
    <div
      data-ptr-ignore="true"
      className="relative px-2 py-2.5 select-none"
    >
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="group relative flex h-6 cursor-pointer touch-none items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)]"
      >
        {/* Recessed Track */}
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-active)] ring-1 ring-inset ring-[var(--border-hairline)]">
          {/* Active Fill */}
          <motion.div
            style={{ width: fillWidth }}
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-sky-500/80 via-indigo-500 to-zinc-900 dark:from-sky-400 dark:via-indigo-400 dark:to-white"
          />

          {/* Subtle Preset Ticks */}
          {presets.map((p) => {
            if (p <= min || p >= max) return null;
            const pct = ((p - min) / (max - min)) * 100;
            return (
              <span
                key={p}
                style={{ left: `${pct}%` }}
                className="pointer-events-none absolute top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/60 mix-blend-overlay dark:bg-black/40"
              />
            );
          })}
        </div>

        {/* Sliding Thumb */}
        <motion.div
          style={{ left: thumbLeft }}
          animate={{
            scale: isDragging ? 1.18 : 1,
            boxShadow: isDragging
              ? "0 0 0 6px rgba(99, 102, 241, 0.18), 0 4px 12px rgba(0, 0, 0, 0.2)"
              : "0 2px 6px rgba(0, 0, 0, 0.14)",
          }}
          transition={{ type: "spring", stiffness: 460, damping: 28 }}
          className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--btn-primary-bg)] bg-[var(--bg-elevated)]"
        >
          <span
            className={`absolute inset-[4px] rounded-full transition-colors ${
              isDragging
                ? "bg-indigo-500 dark:bg-indigo-400"
                : "bg-[var(--btn-primary-bg)] opacity-20 group-hover:opacity-45"
            }`}
          />
        </motion.div>
      </div>

      {/* Min / Max micro labels */}
      <div className="font-mono-meta mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

interface DurationPickerProps {
  locale: Locale;
  value: number | null;
  unit: EstimatedDurationUnit | null;
  onCommit: (
    value: number | null,
    unit: EstimatedDurationUnit | null
  ) => void;
  layoutIdPrefix: string;
  compact?: boolean;
}

export function DurationPicker({
  locale,
  value,
  unit,
  onCommit,
  layoutIdPrefix,
  compact = false,
}: DurationPickerProps) {
  const isZh = locale === "zh";
  const isActive = Boolean(value && value > 0 && unit);

  const [previewUnit, setPreviewUnit] = useState<EstimatedDurationUnit>(
    unit ?? "minute"
  );
  const [previewValue, setPreviewValue] = useState<number>(
    value && unit ? value : DURATION_UNIT_CONFIG.minute.defaultValue
  );
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (value && value > 0 && unit) {
      setPreviewUnit(unit);
      setPreviewValue(value);
    }
  }, [value, unit]);

  useEffect(() => {
    return () => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
      }
    };
  }, []);

  const scheduleCommit = useCallback(
    (nextVal: number, nextUnit: EstimatedDurationUnit) => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
      }
      commitTimerRef.current = setTimeout(() => {
        onCommit(nextVal, nextUnit);
        commitTimerRef.current = null;
      }, 240);
    },
    [onCommit]
  );

  const immediateCommit = useCallback(
    (nextVal: number | null, nextUnit: EstimatedDurationUnit | null) => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      onCommit(nextVal, nextUnit);
    },
    [onCommit]
  );

  const cfg = DURATION_UNIT_CONFIG[previewUnit];

  function handleSelectUnit(nextUnit: EstimatedDurationUnit) {
    const nextCfg = DURATION_UNIT_CONFIG[nextUnit];
    const nextVal =
      isActive && nextUnit === previewUnit
        ? clampDurationForUnit(previewValue, nextUnit)
        : nextCfg.defaultValue;
    setPreviewUnit(nextUnit);
    setPreviewValue(nextVal);
    immediateCommit(nextVal, nextUnit);
  }

  function handleStep(delta: number) {
    const nextVal = clampDurationForUnit(previewValue + delta, previewUnit);
    if (nextVal === previewValue) return;
    setPreviewValue(nextVal);
    scheduleCommit(nextVal, previewUnit);
  }

  function handlePreset(preset: number) {
    const nextVal = clampDurationForUnit(preset, previewUnit);
    setPreviewValue(nextVal);
    immediateCommit(nextVal, previewUnit);
  }

  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
          <Timer className="h-3.5 w-3.5 shrink-0" />
          {isZh ? "预计时长" : "Estimated Duration"}
        </span>
        {isActive ? (
          <button
            type="button"
            onClick={() => immediateCommit(null, null)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" />
            {isZh ? "清除" : "Clear"}
          </button>
        ) : (
          <span className="text-[10px] text-[var(--text-muted)]">
            {isZh ? "选择单位以启用" : "Pick a unit"}
          </span>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!isActive ? (
          <motion.div
            key="unset"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2.5 flex flex-wrap gap-1.5"
          >
            {ESTIMATED_DURATION_UNITS.map((u) => {
              const ucfg = DURATION_UNIT_CONFIG[u];
              return (
                <button
                  key={u}
                  type="button"
                  onClick={() => handleSelectUnit(u)}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  {isZh ? ucfg.zhLabel : ucfg.enLabel}
                </button>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="active"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className={compact ? "mt-2.5 space-y-2.5" : "mt-3 space-y-3"}>
              {/* Hero Rolling Odometer Readout */}
              <div
                className={`flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] ${
                  compact ? "px-3 py-2" : "px-4 py-3"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  disabled={previewValue <= cfg.min}
                  aria-label={isZh ? "减少时长" : "Decrease duration"}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-35"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                <div className="flex items-center justify-center gap-2">
                  <RollingNumber
                    value={previewValue}
                    compact={compact}
                    className="text-[var(--text-primary)]"
                  />
                  <span
                    className={`inline-flex items-center leading-none ${
                      compact ? "translate-y-[2.5px]" : "translate-y-[4px]"
                    }`}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={previewUnit}
                        initial={{ opacity: 0, y: 6, filter: "blur(2px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, y: -6, filter: "blur(2px)" }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        className={`inline-block leading-none font-medium text-[var(--text-muted)] ${
                          compact ? "text-xs" : "text-sm"
                        }`}
                      >
                        {isZh ? cfg.zhLabel : cfg.enLabel}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  disabled={previewValue >= cfg.max}
                  aria-label={isZh ? "增加时长" : "Increase duration"}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-sidebar)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* 5-unit Segmented Selector with Spring Pill */}
              <div className="grid grid-cols-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
                {ESTIMATED_DURATION_UNITS.map((u) => {
                  const ucfg = DURATION_UNIT_CONFIG[u];
                  const selected = previewUnit === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      onClick={() => handleSelectUnit(u)}
                      className={`relative rounded-md py-1 text-[11px] font-medium transition ${
                        selected
                          ? "text-[var(--btn-primary-fg)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId={`${layoutIdPrefix}-unit-pill`}
                          transition={{
                            type: "spring",
                            stiffness: 460,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-md bg-[var(--btn-primary-bg)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">
                        {isZh ? ucfg.zhLabel : ucfg.enLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Silky Physics Slider */}
              <SmoothDurationSlider
                min={cfg.min}
                max={cfg.max}
                value={previewValue}
                presets={cfg.presets}
                ariaLabel={isZh ? "预计时长滑块" : "Estimated duration slider"}
                onPreview={(v) => setPreviewValue(v)}
                onCommit={(v) => immediateCommit(v, previewUnit)}
              />

              {/* Context-aware Preset Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {cfg.presets.map((preset) => {
                  const activePreset = previewValue === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePreset(preset)}
                      className={`font-mono-meta rounded-md border px-2 py-0.5 text-[11px] font-medium transition active:scale-95 ${
                        activePreset
                          ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xs"
                          : "border-[var(--border-hairline)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {formatDurationPreset(preset, previewUnit, locale)}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
