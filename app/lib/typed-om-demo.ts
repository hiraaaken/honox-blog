/**
 * CSS Typed OM の記事で使うデモ（app/islands/TypedOm*.tsx）の、表示用の整形。
 * ブラウザの API には触らず、値の形だけを受け取る純粋関数にしてある。
 */

// ─── Types ───────────────────────────────────────────────────────────────────

/** CSSUnitValue のうち、表示に使う部分 */
export type UnitValueLike = { value: number; unit: string };

/** to() で変換する1行分。CSS[factory](value).to(unit) を試す */
export type ConversionCase = {
  factory: string;
  value: number;
  unit: string;
};

export type ConversionResult = { ok: true; text: string } | { ok: false; text: string };

// ─── Data ────────────────────────────────────────────────────────────────────

export const CONVERSION_CASES: readonly ConversionCase[] = [
  // 絶対単位どうし（比率が決まっている）
  { factory: "in", value: 1, unit: "px" },
  { factory: "cm", value: 2.54, unit: "in" },
  { factory: "deg", value: 180, unit: "rad" },
  { factory: "turn", value: 0.5, unit: "deg" },
  { factory: "s", value: 0.3, unit: "ms" },
  // 相対単位や割合（文脈がないと決まらない）
  { factory: "em", value: 2, unit: "px" },
  { factory: "rem", value: 1, unit: "px" },
  { factory: "vw", value: 50, unit: "px" },
  { factory: "percent", value: 50, unit: "px" },
  // そもそも種類が違う
  { factory: "px", value: 10, unit: "deg" },
];

// ─── Functions ───────────────────────────────────────────────────────────────

export const formatUnitValue = ({ value, unit }: UnitValueLike): string =>
  `CSSUnitValue { value: ${value}, unit: "${unit}" }`;

export const formatKeywordValue = (value: string): string =>
  `CSSKeywordValue { value: "${value}" }`;

export const formatError = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);

export const conversionCode = ({ factory, value, unit }: ConversionCase): string =>
  `CSS.${factory}(${value}).to('${unit}')`;
