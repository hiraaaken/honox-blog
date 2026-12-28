/**
 * 見出しを文節で折り返すための、改行位置の指定。
 *
 * CSS の word-break: auto-phrase は Safari と Firefox で効かず、「文字／列」のように
 * 単語の途中で折れる。見えない文字で折ってよい場所を示し、word-break: keep-all と組み合わせて使う。
 */

/** 文節の切れ目に印を入れた文字列を返す。見た目の文字は変わらない */
export type WithPhraseBreaks = (text: string) => string;

/** ここで折ってよい（ZERO WIDTH SPACE） */
const BREAK = "\u200B";
/** ここで折らない（WORD JOINER） */
const JOIN = "\u2060";
const NO_BREAK_SPACE = "\u00A0";

const HIRAGANA = "\\p{Script=Hiragana}";
const CLOSING = "」』）】、。！？";
const OPENING = "「『（【";

/** かな・閉じ括弧の後ろで、次の語（漢字・カタカナ・英数字・開き括弧）が始まるところ */
const PHRASE_START = new RegExp(
  `(?<=[${HIRAGANA}、。！？])(?=[${OPENING}\\p{Script=Han}\\p{Script=Katakana}A-Za-z0-9])`,
  "gu",
);
/** 閉じ括弧とその後ろの助詞の間。keep-all でも折れてしまう */
const AFTER_CLOSING = new RegExp(`(?<=[${CLOSING}])(?=${HIRAGANA})`, "gu");
/** 「CSS の」のような、助詞の前の空白 */
const SPACE_BEFORE_PARTICLE = new RegExp(` (?=${HIRAGANA})`, "gu");

export const withPhraseBreaks: WithPhraseBreaks = (text) =>
  text
    .replace(SPACE_BEFORE_PARTICLE, NO_BREAK_SPACE)
    .replace(AFTER_CLOSING, JOIN)
    .replace(PHRASE_START, BREAK);
