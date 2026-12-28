import { describe, expect, it } from "vite-plus/test";
import { isPreviewClick } from "./demo-split";

/** 祖先（自分を含む）をセレクタの並びで表した、closest() だけの偽物 */
const within = (...ancestors: string[]): Pick<Element, "closest"> => ({
  closest: (selector: string) =>
    selector.split(",").some((part) => ancestors.includes(part.trim())) ? ({} as Element) : null,
});

describe("isPreviewClick", () => {
  it("プレビューの余白を押したら切り替える", () => {
    expect(isPreviewClick(within(".demo-split__preview"), "")).toBe(true);
  });

  it("デモの部品を押したときは切り替えない", () => {
    expect(isPreviewClick(within("button", ".demo-split__preview"), "")).toBe(false);
    expect(isPreviewClick(within("a", ".demo-split__preview"), "")).toBe(false);
  });

  it("文字を選択しているときは切り替えない", () => {
    expect(isPreviewClick(within(".demo-split__preview"), "CSS.em(2)")).toBe(false);
  });

  it("プレビューの外では切り替えない", () => {
    expect(isPreviewClick(within(".demo-split__code"), "")).toBe(false);
  });
});
