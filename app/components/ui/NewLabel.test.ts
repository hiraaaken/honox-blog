import { jsx } from "hono/jsx";
import { describe, expect, test } from "vite-plus/test";
import { NEW_LABEL_ATTRIBUTE } from "@/lib/new-post";
import { NewLabel } from "./NewLabel";

describe("NewLabel", () => {
  test("hidden で描き、公開日を属性に持つ", async () => {
    // css`` のクラス名が非同期に解決されるので、文字列化は await する
    const html = String(await jsx(NewLabel, { publishedAt: "2026-08-17" }).toString());
    expect(html).toMatch(/^<div[^>]*\shidden[\s>=]/);
    expect(html).toContain(`${NEW_LABEL_ATTRIBUTE}="2026-08-17"`);
  });
});
