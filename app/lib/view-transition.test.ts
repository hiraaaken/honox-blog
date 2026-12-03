import { describe, expect, it } from "vite-plus/test";
import {
  POST_TRANSITION_ATTRIBUTE,
  POST_TRANSITION_SCRIPT,
  postTransitionName,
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

type Options = {
  at?: string;
  from?: string;
  popoverOpen?: boolean;
  session?: Map<string, string>;
};

/** 実物のスクリプトを偽の DOM で走らせる */
const mount = (
  slugs: string[],
  { at = "/posts", from, popoverOpen = false, session = new Map() }: Options = {},
) => {
  const element = (slug: string | null) => ({
    slug,
    style: { viewTransitionName: "", viewTransitionClass: "" },
    getAttribute: (name: string) => (name === POST_TRANSITION_ATTRIBUTE ? slug : null),
  });
  const header = element(null);
  const els = slugs.map(element);
  const listeners: Record<string, (e: unknown) => void> = {};
  const document = {
    querySelectorAll: () => els,
    querySelector: (selector: string) => {
      if (selector === ":popover-open") return popoverOpen ? {} : null;
      if (selector === "body > header") return header;
      return null;
    },
  };
  const window = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] = fn),
    navigation: { activation: { from: from ? { url: `https://example.com${from}` } : null } },
    sessionStorage: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => session.set(k, v),
      removeItem: (k: string) => session.delete(k),
    },
  };
  const location = { href: `https://example.com${at}` };
  // 実物のスクリプト文字列をそのまま走らせるのがこの検査の目的
  // oxlint-disable-next-line typescript/no-implied-eval
  new Function("document", "window", "location", POST_TRANSITION_SCRIPT)(
    document,
    window,
    location,
  );
  const named = () =>
    [header, ...els].map((el) => el.style.viewTransitionName).filter((name) => name);
  const swapTo = (to: string) =>
    listeners.pageswap({
      viewTransition: transition(),
      activation: { entry: { url: `https://example.com${to}` } },
    });
  const reveal = (viewTransition: unknown = transition()) =>
    listeners.pagereveal({ viewTransition });
  return { named, swapTo, reveal };
};

const transition = () => ({ finished: new Promise(() => {}) });

describe("POST_TRANSITION_SCRIPT", () => {
  it("一覧から離れるときは、ヘッダーと行き先の記事だけに名前を付ける", () => {
    const dom = mount(["a", "b", "c"]);
    dom.swapTo("/posts/b");
    expect(dom.named()).toEqual(["site-header", "post-b"]);
  });

  it("記事以外へ離れるときは、ヘッダーだけ", () => {
    const dom = mount(["a", "b"]);
    dom.swapTo("/tags");
    expect(dom.named()).toEqual(["site-header"]);
  });

  it("記事ページからは、このページの h1 と行き先の両方に付ける", () => {
    // h1 → 前後の記事の順に並ぶ。名前は重複しない
    const dom = mount(["a", "b"], { at: "/posts/a" });
    dom.swapTo("/posts/b");
    expect(dom.named()).toEqual(["site-header", "post-a", "post-b"]);
  });

  it("入るときは、来た元の記事を指す要素に付ける", () => {
    const dom = mount(["a", "b"], { from: "/posts/a" });
    dom.reveal();
    expect(dom.named()).toEqual(["site-header", "post-a"]);
  });

  it("サイドメニューが開いているときは、離れる側も入る側も何も切り出さない", () => {
    // 名前付きの要素は、top layer のメニューを含む root の画像より上に描かれる
    const session = new Map<string, string>();
    const before = mount(["a", "b"], { popoverOpen: true, session });
    before.swapTo("/posts/b");
    expect(before.named()).toEqual([]);

    const after = mount(["a", "b"], { at: "/posts/b", from: "/posts", session });
    after.reveal();
    expect(after.named()).toEqual([]);
  });

  it("メニューを閉じて遷移した次の回は、また切り出す", () => {
    const session = new Map([["view-transition-plain", "1"]]);
    const first = mount(["a"], { session });
    first.reveal();
    const second = mount(["a"], { from: "/posts/a", session });
    second.reveal();
    expect(second.named()).toEqual(["site-header", "post-a"]);
  });

  it("bfcache に残った名前は外す", () => {
    const dom = mount(["a", "b"]);
    dom.swapTo("/posts/b");
    dom.reveal(null);
    expect(dom.named()).toEqual([]);
  });

  it("slug は URL デコードしてから比べる", () => {
    const dom = mount(["型", "b"]);
    dom.swapTo("/posts/%E5%9E%8B");
    expect(dom.named()).toEqual(["site-header", "post-型"]);
  });
});
