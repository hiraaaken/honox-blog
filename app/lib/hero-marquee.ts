// ─── 型 ──────────────────────────────────────────────────────────────────────

export interface MarqueeOptions {
  /** 項目の後ろに毎回付ける区切り（末尾にも付くので、2周目へ切れ目なくつながる） */
  separator: string;
  /** 1周の最低文字数。帯の幅より短いと、2つ並べても途中で地が見える */
  minLength: number;
}

/** 帯に流す「1周ぶん」の文字列を作る。項目が無ければ空文字 */
export type BuildMarquee = (items: readonly string[], options: MarqueeOptions) => string;

/** 1周を流し切る秒数。文字数に比例させ、帯ごとの文字の速さを揃える */
export type MarqueeDuration = (text: string, charsPerSecond: number) => number;

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** 短すぎると目で追えない速さになるので、1周はこれより速くしない */
const MIN_DURATION_SECONDS = 8;

// ─── 実装 ────────────────────────────────────────────────────────────────────

/** 見た目の1文字（書記素）で数える。UTF-16 の長さはサロゲートペアや絵文字で狂う */
const graphemes = new Intl.Segmenter();
const charCount = (text: string): number => [...graphemes.segment(text)].length;

export const buildMarquee: BuildMarquee = (items, { separator, minLength }) => {
  const words = items.map((item) => item.trim()).filter((item) => item.length > 0);
  if (words.length === 0) return "";

  const lap = words.map((word) => `${word}${separator}`).join("");
  const repeat = Math.max(1, Math.ceil(minLength / charCount(lap)));
  return lap.repeat(repeat);
};

export const marqueeDuration: MarqueeDuration = (text, charsPerSecond) =>
  Math.max(MIN_DURATION_SECONDS, Math.round(charCount(text) / charsPerSecond));
