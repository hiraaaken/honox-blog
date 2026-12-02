import { describe, expect, test } from "vite-plus/test";
import { NEW_LABEL_ATTRIBUTE, isNewPost, newUntil, revealNewLabels } from "./new-post";

const at = (iso: string) => new Date(iso).getTime();

describe("isNewPost", () => {
  const published = "2026-08-17T00:00:00+09:00";

  test("公開の瞬間から NEW", () => {
    expect(isNewPost(published, at(published))).toBe(true);
  });

  test("3日後の直前まで NEW", () => {
    expect(isNewPost(published, at("2026-08-19T23:59:59+09:00"))).toBe(true);
  });

  test("3日後ちょうどで NEW でなくなる", () => {
    expect(isNewPost(published, at("2026-08-20T00:00:00+09:00"))).toBe(false);
  });

  test("公開前は NEW ではない", () => {
    expect(isNewPost(published, at("2026-08-16T23:59:59+09:00"))).toBe(false);
  });

  test("壊れた日付は NEW ではない", () => {
    expect(isNewPost("", at(published))).toBe(false);
  });
});

describe("newUntil", () => {
  test("公開から3日後", () => {
    expect(newUntil("2026-08-17T00:00:00Z")).toBe(at("2026-08-20T00:00:00Z"));
  });
});

describe("revealNewLabels", () => {
  const label = (publishedAt: string) => ({
    hidden: true,
    getAttribute: (name: string) => (name === NEW_LABEL_ATTRIBUTE ? publishedAt : null),
  });

  test("閲覧時刻で出し分ける", () => {
    const fresh = label("2026-08-17T00:00:00Z");
    const stale = { ...label("2026-08-01T00:00:00Z"), hidden: false };
    const root = {
      querySelectorAll: (selector: string) => {
        expect(selector).toBe(`[${NEW_LABEL_ATTRIBUTE}]`);
        return [fresh, stale];
      },
    } as unknown as Pick<ParentNode, "querySelectorAll">;

    revealNewLabels(root, at("2026-08-18T00:00:00Z"));

    expect(fresh.hidden).toBe(false);
    expect(stale.hidden).toBe(true);
  });
});
