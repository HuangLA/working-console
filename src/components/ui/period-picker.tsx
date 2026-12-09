"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { getLocalTodayStr } from "@/lib/utils";
import type { Locale } from "@/types/console";

const EN_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function getYearPageStart(
  year: number,
  minYear: number,
  maxYear: number
): number {
  const raw = Math.floor((year - 2020) / 12) * 12 + 2020;
  const maxStart = Math.max(minYear, maxYear - 11);
  return Math.min(Math.max(raw, minYear), maxStart);
}

function getMonthLabels(locale: Locale): string[] {
  if (locale === "zh") {
    return Array.from({ length: 12 }, (_, idx) => `${idx + 1}月`);
  }
  return EN_MONTHS_SHORT;
}

function parseMonthValue(
  value: string,
  fallbackMonth: string
): { year: number; month: number } {
  const safe = /^\d{4}-\d{2}$/.test(value) ? value : fallbackMonth;
  const [yStr, mStr] = safe.split("-");
  const year = Number(yStr) || Number(fallbackMonth.slice(0, 4));
  const rawMonth = Number(mStr);
  const month =
    rawMonth >= 1 && rawMonth <= 12
      ? rawMonth
      : Number(fallbackMonth.slice(5, 7));
  return { year, month };
}

interface YearGridPanelProps {
  pageStart: number;
  selectedYear: number;
  currentYear: number;
  minYear: number;
  maxYear: number;
  locale: Locale;
  footerLabel: string;
  onPageChange: (nextStart: number) => void;
  onSelectYear: (year: number) => void;
  onFooterAction: () => void;
}

function YearGridPanel({
  pageStart,
  selectedYear,
  currentYear,
  minYear,
  maxYear,
  locale,
  footerLabel,
  onPageChange,
  onSelectYear,
  onFooterAction,
}: YearGridPanelProps) {
  const isZh = locale === "zh";
  const pageEnd = Math.min(pageStart + 11, maxYear);
  const years = Array.from({ length: 12 }, (_, idx) => pageStart + idx);
  const canPrev = pageStart > minYear;
  const canNext = pageStart + 11 < maxYear;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageChange(Math.max(minYear, pageStart - 12))}
          className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
          aria-label={isZh ? "上一年代" : "Previous years"}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="font-mono-meta text-xs font-medium text-[var(--text-primary)]">
          {pageStart} – {pageEnd}
        </span>
        <button
          type="button"
          disabled={!canNext}
          onClick={() =>
            onPageChange(Math.min(Math.max(minYear, maxYear - 11), pageStart + 12))
          }
          className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
          aria-label={isZh ? "下一年代" : "Next years"}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1">
        {years.map((yr) => {
          const disabled = yr < minYear || yr > maxYear;
          const isSelected = yr === selectedYear;
          const isCurrent = yr === currentYear;

          return (
            <button
              key={yr}
              type="button"
              disabled={disabled}
              onClick={() => onSelectYear(yr)}
              className={`font-mono-meta rounded-md border py-1.5 text-center text-xs transition disabled:opacity-25 ${
                isSelected
                  ? "border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] font-semibold text-[var(--btn-primary-fg)]"
                  : isCurrent
                    ? "border-[var(--border-strong)] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    : "border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
            >
              {yr}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex justify-end border-t border-[var(--border-hairline)] pt-2">
        <button
          type="button"
          onClick={onFooterAction}
          className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {footerLabel}
        </button>
      </div>
    </div>
  );
}

interface PickerShellProps {
  mode: "inline" | "popover" | "collapsible";
  align: "left" | "right";
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  triggerLabel: string;
  ariaLabel?: string;
  children: React.ReactNode;
}

function PickerShell({
  mode,
  align,
  open,
  onToggleOpen,
  onClose,
  triggerLabel,
  ariaLabel,
  children,
}: PickerShellProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== "popover" || !open) return;

    function handleMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mode, open, onClose]);

  if (mode === "inline") {
    return (
      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
        {children}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={onToggleOpen}
        className={`flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] ${
          mode === "collapsible" ? "w-full" : ""
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <span className="font-mono-meta">{triggerLabel}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && mode === "popover" && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={`absolute top-full z-40 mt-1.5 w-[248px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-lg ${
              align === "right" ? "left-0 sm:right-0 sm:left-auto" : "left-0"
            }`}
          >
            {children}
          </motion.div>
        )}

        {open && mode === "collapsible" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface YearCalendarPickerProps {
  value: number;
  onChange: (year: number) => void;
  locale: Locale;
  mode?: "inline" | "popover" | "collapsible";
  align?: "left" | "right";
  minYear?: number;
  maxYear?: number;
  ariaLabel?: string;
}

export function YearCalendarPicker({
  value,
  onChange,
  locale,
  mode = "inline",
  align = "left",
  minYear = 1970,
  maxYear = 2199,
  ariaLabel,
}: YearCalendarPickerProps) {
  const isZh = locale === "zh";
  const currentYear = Number(getLocalTodayStr().slice(0, 4));
  const safeValue = Number.isFinite(value)
    ? Math.min(Math.max(value, minYear), maxYear)
    : currentYear;

  const [open, setOpen] = useState(false);
  const [pageStart, setPageStart] = useState(() =>
    getYearPageStart(safeValue, minYear, maxYear)
  );

  useEffect(() => {
    setPageStart(getYearPageStart(safeValue, minYear, maxYear));
  }, [safeValue, minYear, maxYear]);

  function handleSelect(yr: number) {
    onChange(yr);
    if (mode !== "inline") setOpen(false);
  }

  function handleJumpCurrentYear() {
    const clamped = Math.min(Math.max(currentYear, minYear), maxYear);
    setPageStart(getYearPageStart(clamped, minYear, maxYear));
    onChange(clamped);
    if (mode !== "inline") setOpen(false);
  }

  return (
    <PickerShell
      mode={mode}
      align={align}
      open={open}
      onToggleOpen={() => setOpen((v) => !v)}
      onClose={() => setOpen(false)}
      triggerLabel={isZh ? `${safeValue} 年` : String(safeValue)}
      ariaLabel={ariaLabel}
    >
      <YearGridPanel
        pageStart={pageStart}
        selectedYear={safeValue}
        currentYear={currentYear}
        minYear={minYear}
        maxYear={maxYear}
        locale={locale}
        footerLabel={isZh ? "今年" : "This Year"}
        onPageChange={setPageStart}
        onSelectYear={handleSelect}
        onFooterAction={handleJumpCurrentYear}
      />
    </PickerShell>
  );
}

export interface MonthCalendarPickerProps {
  value: string;
  onChange: (monthKey: string) => void;
  locale: Locale;
  mode?: "inline" | "popover" | "collapsible";
  align?: "left" | "right";
  minYear?: number;
  maxYear?: number;
  ariaLabel?: string;
}

export function MonthCalendarPicker({
  value,
  onChange,
  locale,
  mode = "inline",
  align = "left",
  minYear = 1970,
  maxYear = 2199,
  ariaLabel,
}: MonthCalendarPickerProps) {
  const isZh = locale === "zh";
  const todayStr = getLocalTodayStr();
  const currentMonthStr = todayStr.slice(0, 7);
  const currentYear = Number(todayStr.slice(0, 4));
  const currentMonth = Number(todayStr.slice(5, 7));

  const parsed = parseMonthValue(value, currentMonthStr);
  const selectedYear = Math.min(Math.max(parsed.year, minYear), maxYear);
  const selectedMonth = parsed.month;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selectedYear);
  const [panelView, setPanelView] = useState<"months" | "years">("months");
  const [yearPageStart, setYearPageStart] = useState(() =>
    getYearPageStart(selectedYear, minYear, maxYear)
  );

  useEffect(() => {
    setViewYear(selectedYear);
    setYearPageStart(getYearPageStart(selectedYear, minYear, maxYear));
  }, [selectedYear, minYear, maxYear]);

  function handleToggleOpen() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setPanelView("months");
        setViewYear(selectedYear);
        setYearPageStart(getYearPageStart(selectedYear, minYear, maxYear));
      }
      return next;
    });
  }

  function handleClose() {
    setOpen(false);
    setPanelView("months");
  }

  function handlePickMonth(monthNum: number) {
    const mm = String(monthNum).padStart(2, "0");
    onChange(`${viewYear}-${mm}`);
    if (mode !== "inline") handleClose();
  }

  function handleJumpCurrentMonth() {
    const clampedYear = Math.min(Math.max(currentYear, minYear), maxYear);
    const mm = String(currentMonth).padStart(2, "0");
    setViewYear(clampedYear);
    setPanelView("months");
    onChange(`${clampedYear}-${mm}`);
    if (mode !== "inline") handleClose();
  }

  const monthLabels = getMonthLabels(locale);
  const triggerLabel = isZh
    ? `${selectedYear} 年 ${selectedMonth} 月`
    : `${EN_MONTHS_SHORT[selectedMonth - 1]} ${selectedYear}`;

  return (
    <PickerShell
      mode={mode}
      align={align}
      open={open}
      onToggleOpen={handleToggleOpen}
      onClose={handleClose}
      triggerLabel={triggerLabel}
      ariaLabel={ariaLabel}
    >
      {panelView === "years" ? (
        <YearGridPanel
          pageStart={yearPageStart}
          selectedYear={viewYear}
          currentYear={currentYear}
          minYear={minYear}
          maxYear={maxYear}
          locale={locale}
          footerLabel={isZh ? "返回月份" : "Back"}
          onPageChange={setYearPageStart}
          onSelectYear={(yr) => {
            setViewYear(yr);
            setPanelView("months");
          }}
          onFooterAction={() => setPanelView("months")}
        />
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2">
            <button
              type="button"
              disabled={viewYear <= minYear}
              onClick={() => setViewYear((y) => Math.max(minYear, y - 1))}
              className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
              aria-label={isZh ? "上一年" : "Previous year"}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setYearPageStart(getYearPageStart(viewYear, minYear, maxYear));
                setPanelView("years");
              }}
              className="font-mono-meta inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)]"
              aria-label={isZh ? "切换年份列表" : "Choose year"}
            >
              <span>{isZh ? `${viewYear} 年` : String(viewYear)}</span>
              <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
            </button>
            <button
              type="button"
              disabled={viewYear >= maxYear}
              onClick={() => setViewYear((y) => Math.min(maxYear, y + 1))}
              className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30"
              aria-label={isZh ? "下一年" : "Next year"}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {monthLabels.map((label, idx) => {
              const mNum = idx + 1;
              const isSelected =
                viewYear === selectedYear && mNum === selectedMonth;
              const isCurrent =
                viewYear === currentYear && mNum === currentMonth;

              return (
                <button
                  key={mNum}
                  type="button"
                  onClick={() => handlePickMonth(mNum)}
                  className={`font-mono-meta rounded-md border py-1.5 text-center text-xs transition ${
                    isSelected
                      ? "border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] font-semibold text-[var(--btn-primary-fg)]"
                      : isCurrent
                        ? "border-[var(--border-strong)] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                        : "border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex justify-end border-t border-[var(--border-hairline)] pt-2">
            <button
              type="button"
              onClick={handleJumpCurrentMonth}
              className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {isZh ? "本月" : "This Month"}
            </button>
          </div>
        </div>
      )}
    </PickerShell>
  );
}
