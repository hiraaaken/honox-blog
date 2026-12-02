import { describe, expect, it } from "vite-plus/test";
import {
  POST_TRANSITION_ATTRIBUTE,
  POST_TRANSITION_SCRIPT,
  postTransitionName,
  postTransitionStyle,
} from "./view-transition";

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
});

describe("postTransitionStyle", () => {
  it("名前とクラスを宣言する", () => {
    expect(postTransitionStyle("x")).toBe(
      "view-transition-name: post-x; view-transition-class: post-title",
    );
  });
});

/** 実物のスクリプトを偽の DOM で走らせる */
const mount = (slugs: string[], from?: string) => {
  const els = slugs.map((slug) => ({
    slug,
    style: { viewTransitionName: "", viewTransitionClass: "" },
    getAttribute: (name: string) => (name === POST_TRANSITION_ATTRIBUTE ? slug : null),
  }));
  const listeners: Record<string, (e: unknown) => void> = {};
  const document = {
    querySelectorAll: (selector: string) =>
      selector.endsWith("[style]") ? els.filter((el) => el.style.viewTransitionName) : els,
  };
  const window = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    navigation: { activation: { from: from ? { url: from } : null } },
  };
  const location = { href: "https://example.com/posts" };
  // oxlint-disable-next-line typescript/no-implied-eval
  new Function("document", "window", "location", POST_TRANSITION_SCRIPT)(
    document,
    window,
    location,
  );
  const named = () =>
    els.filter((el) => el.style.viewTransitionName).map((el) => el.style.viewTransitionName);
  return { listeners, named };
};

const transition = () => ({ finished: new Promise(() => {}) });

describe("POST_TRANSITION_SCRIPT", () => {
  it("離れるときは行き先の記事を指す要素だけに名前を付ける", () => {
    const dom = mount(["a", "b", "c"]);
    dom.listeners.pageswap({
      viewTransition: transition(),
      activation: { entry: { url: "https://example.com/posts/b" } },
    });
    expect(dom.named()).toEqual(["post-b"]);
  });

  it("記事以外へ離れるときは何も付けない", () => {
    const dom = mount(["a", "b"]);
    dom.listeners.pageswap({
      viewTransition: transition(),
      activation: { entry: { url: "https://example.com/tags" } },
    });
    expect(dom.named()).toEqual([]);
  });

  it("入るときは来た元の記事を指す要素に付ける", () => {
    const dom = mount(["a", "b"], "https://example.com/posts/a");
    dom.listeners.pagereveal({ viewTransition: transition() });
    expect(dom.named()).toEqual(["post-a"]);
  });

  it("bfcache に残った名前は外す", () => {
    const dom = mount(["a", "b"]);
    dom.listeners.pageswap({
      viewTransition: transition(),
      activation: { entry: { url: "https://example.com/posts/b" } },
    });
    dom.listeners.pagereveal({ viewTransition: null });
    expect(dom.named()).toEqual([]);
  });

  it("slug は URL デコードしてから比べる", () => {
    const dom = mount(["型", "b"]);
    dom.listeners.pageswap({
      viewTransition: transition(),
      activation: { entry: { url: "https://example.com/posts/%E5%9E%8B" } },
    });
    expect(dom.named()).toEqual(["post-型"]);
  });
});
