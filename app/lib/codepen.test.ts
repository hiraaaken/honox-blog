import { describe, expect, test } from "vite-plus/test";
import { codePenEmbedUrl } from "./codepen";

describe("codePenEmbedUrl", () => {
  test("既定では result タブをダークで開く", () => {
    expect(codePenEmbedUrl({ user: "someone", id: "abcDEF" })).toBe(
      "https://codepen.io/someone/embed/abcDEF?default-tab=result&theme-id=dark",
    );
  });

  test("最初に開くタブを選べる", () => {
    const url = new URL(codePenEmbedUrl({ user: "someone", id: "abcDEF", defaultTab: "css" }));
    expect(url.searchParams.get("default-tab")).toBe("css");
    expect(url.searchParams.get("theme-id")).toBe("dark");
  });

  test("user と id はパスの外へ出られない", () => {
    const url = new URL(codePenEmbedUrl({ user: "a/../b", id: "x?y" }));
    expect(url.origin).toBe("https://codepen.io");
    expect(url.pathname).toBe("/a%2F..%2Fb/embed/x%3Fy");
  });
});
