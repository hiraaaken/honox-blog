import { describe, expect, test } from "vite-plus/test";
import {
  CONVERSION_CASES,
  conversionCode,
  formatError,
  formatKeywordValue,
  formatUnitValue,
} from "./typed-om-demo";

describe("formatUnitValue", () => {
  test("値と単位を CSSUnitValue の形で書く", () => {
    expect(formatUnitValue({ value: 3, unit: "em" })).toBe('CSSUnitValue { value: 3, unit: "em" }');
  });
});

describe("formatKeywordValue", () => {
  test("キーワードを CSSKeywordValue の形で書く", () => {
    expect(formatKeywordValue("auto")).toBe('CSSKeywordValue { value: "auto" }');
  });
});

describe("formatError", () => {
  test("Error は名前とメッセージを並べる", () => {
    expect(formatError(new TypeError("Cannot convert to px"))).toBe(
      "TypeError: Cannot convert to px",
    );
  });

  test("Error でなければ文字列にする", () => {
    expect(formatError("oops")).toBe("oops");
  });
});

describe("conversionCode", () => {
  test("ファクトリ関数と to() の呼び出しを書く", () => {
    expect(conversionCode({ factory: "em", value: 2, unit: "px" })).toBe("CSS.em(2).to('px')");
  });

  test("表に出すコードが重複しない", () => {
    const codes = CONVERSION_CASES.map(conversionCode);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
