import { describe, expect, test } from "vite-plus/test";
import { buildMarquee, marqueeDuration } from "./hero-marquee";

describe("buildMarquee", () => {
  test("項目の後ろに毎回区切りを付ける（末尾にも付けて2周目へつなぐ）", () => {
    expect(buildMarquee(["A", "B"], { separator: " / ", minLength: 0 })).toBe("A / B / ");
  });

  test("最低文字数に届くまで1周を繰り返す", () => {
    const text = buildMarquee(["TS"], { separator: " / ", minLength: 12 });
    expect(text).toBe("TS / TS / TS / ");
    expect(text.length).toBeGreaterThanOrEqual(12);
  });

  test("既に足りていれば繰り返さない", () => {
    expect(buildMarquee(["TypeScript"], { separator: " — ", minLength: 5 })).toBe("TypeScript — ");
  });

  test("空の項目と前後の空白を落とす", () => {
    expect(buildMarquee([" CSS ", "", "  "], { separator: "/", minLength: 0 })).toBe("CSS/");
  });

  test("項目が無ければ空文字（無限に繰り返さない）", () => {
    expect(buildMarquee([], { separator: " / ", minLength: 100 })).toBe("");
    expect(buildMarquee(["", " "], { separator: " / ", minLength: 100 })).toBe("");
  });
});

describe("marqueeDuration", () => {
  test("文字数に比例する", () => {
    expect(marqueeDuration("a".repeat(120), 4)).toBe(30);
    expect(marqueeDuration("a".repeat(240), 4)).toBe(60);
  });

  test("サロゲートペアを1文字として数える", () => {
    expect(marqueeDuration("𠮷".repeat(80), 2)).toBe(40);
  });

  test("短くても下限より速くしない", () => {
    expect(marqueeDuration("abc", 4)).toBe(8);
  });
});
