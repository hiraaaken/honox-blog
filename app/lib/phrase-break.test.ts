import { describe, expect, it } from "vite-plus/test";
import { withPhraseBreaks } from "./phrase-break";

/** 見えない印を読める形にする */
const visible = (text: string) =>
  withPhraseBreaks(text)
    .replaceAll("\u200B", "|")
    .replaceAll("\u2060", "~")
    .replaceAll("\u00A0", "_");

describe("withPhraseBreaks", () => {
  it("単語の途中ではなく、文節の切れ目で折れるようにする", () => {
    expect(visible("値を「文字列」ではなく「オブジェクト」で扱う")).toBe(
      "値を|「文字列」~ではなく|「オブジェクト」~で|扱う",
    );
  });

  it("助詞を行頭に送らない", () => {
    expect(visible("CSS の値")).toBe("CSS_の|値");
  });

  it("英語だけの文字列は変えない", () => {
    expect(withPhraseBreaks("CSS Typed OM")).toBe("CSS Typed OM");
  });
});
