import type { EstimatedDurationUnit, Locale } from "@/types/console";

export const ESTIMATED_DURATION_UNITS: readonly EstimatedDurationUnit[] = [
  "minute",
  "hour",
  "day",
  "week",
  "month",
];

export interface DurationUnitConfig {
  min: number;
  max: number;
  defaultValue: number;
  presets: readonly number[];
  zhLabel: string;
  zhShort: string;
  enLabel: string;
  enShort: string;
}

export const DURATION_UNIT_CONFIG: Record<
  EstimatedDurationUnit,
  DurationUnitConfig
> = {
  minute: {
    min: 1,
    max: 120,
    defaultValue: 30,
    presets: [15, 30, 45, 60, 90],
    zhLabel: "分钟",
    zhShort: "分钟",
    enLabel: "min",
    enShort: "m",
  },
  hour: {
    min: 1,
    max: 48,
    defaultValue: 2,
    presets: [1, 2, 4, 8, 24],
    zhLabel: "小时",
    zhShort: "小时",
    enLabel: "hr",
    enShort: "h",
  },
  day: {
    min: 1,
    max: 31,
    defaultValue: 2,
    presets: [1, 3, 5, 7, 14],
    zhLabel: "天",
    zhShort: "天",
    enLabel: "day",
    enShort: "d",
  },
  week: {
    min: 1,
    max: 12,
    defaultValue: 1,
    presets: [1, 2, 4, 8],
    zhLabel: "周",
    zhShort: "周",
    enLabel: "wk",
    enShort: "w",
  },
  month: {
    min: 1,
    max: 12,
    defaultValue: 1,
    presets: [1, 2, 3, 6],
    zhLabel: "个月",
    zhShort: "个月",
    enLabel: "mo",
    enShort: "mo",
  },
};

export function clampDurationForUnit(
  value: number,
  unit: EstimatedDurationUnit
): number {
  const cfg = DURATION_UNIT_CONFIG[unit];
  return Math.max(cfg.min, Math.min(cfg.max, Math.round(value)));
}

export function formatEstimatedDuration(
  value: number | null | undefined,
  unit: EstimatedDurationUnit | null | undefined,
  locale: Locale = "zh"
): string | null {
  if (value == null || !unit || value <= 0) return null;
  const cfg = DURATION_UNIT_CONFIG[unit];
  if (!cfg) return null;
  const rounded = Math.round(value);
  if (locale === "zh") {
    return `${rounded}${cfg.zhShort}`;
  }
  return `${rounded}${cfg.enShort}`;
}

export function formatDurationPreset(
  value: number,
  unit: EstimatedDurationUnit,
  locale: Locale
): string {
  const cfg = DURATION_UNIT_CONFIG[unit];
  if (locale === "zh") {
    if (unit === "minute") return `${value}分`;
    if (unit === "hour") return `${value}小时`;
    if (unit === "month") return `${value}月`;
    return `${value}${cfg.zhShort}`;
  }
  return `${value}${cfg.enShort}`;
}
