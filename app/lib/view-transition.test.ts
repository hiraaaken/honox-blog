import { describe, expect, it } from "vite-plus/test";
import { postTransitionName, postTransitionStyle } from "./view-transition";

describe("postTransitionName", () => {
  it("slug に post- を前置する", () => {
    expect(postTransitionName("kotlin-class-types")).toBe("post-kotlin-class-types");
  });

  it("下線と数字はそのまま残す", () => {
    expect(postTransitionName("2026_subtype")).toBe("post-2026_subtype");
  });

  it("識別子に使えない文字は _ に置き換える", () => {
    expect(postTransitionName("a.b c/d")).toBe("post-a_b_c_d");
  });

  it("別の slug は別の名前になる", () => {
    expect(postTransitionName("a-b")).not.toBe(postTransitionName("a_b-"));
  });
});

describe("postTransitionStyle", () => {
  it("名前とクラスを宣言する", () => {
    expect(postTransitionStyle("x")).toBe(
      "view-transition-name: post-x; view-transition-class: post-title",
    );
  });
});
