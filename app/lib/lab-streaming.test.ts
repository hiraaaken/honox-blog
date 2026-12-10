import { describe, expect, test } from "vite-plus/test";
import {
  END_MARKER,
  LAB_SLOTS,
  elapsedMs,
  splitAtBodyEnd,
  startMarker,
  streamOutOfOrder,
  templateFor,
} from "./lab-streaming";
import type { StreamPart } from "@/types";

/** 外から好きな順に解決できる Promise */
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const decoder = new TextDecoder();

const readChunk = async (reader: ReadableStreamDefaultReader<Uint8Array>) => {
  const { value, done } = await reader.read();
  return done ? null : decoder.decode(value);
};

describe("startMarker / templateFor", () => {
  test("同じ名前で目印と中身を結ぶ", () => {
    expect(startMarker("views")).toBe('<?start name="views">');
    expect(templateFor({ name: "views", html: "<b>1</b>" })).toBe(
      '<template for="views"><b>1</b></template>',
    );
    expect(END_MARKER).toBe("<?end>");
  });

  test("属性値を壊す名前は通さない", () => {
    expect(() => startMarker('a" onclick="x')).toThrow();
    expect(() => templateFor({ name: "A B", html: "" })).toThrow();
    expect(() => startMarker("")).toThrow();
  });

  test("枠の名前はすべて目印に使える", () => {
    for (const slot of LAB_SLOTS) {
      expect(() => startMarker(slot.name)).not.toThrow();
    }
  });
});

describe("LAB_SLOTS", () => {
  test("上の枠ほど遅い（下から埋まる）", () => {
    const delays = LAB_SLOTS.map((slot) => slot.delayMs);
    expect(delays).toEqual([...delays].sort((a, b) => b - a));
  });

  test("名前が重複しない", () => {
    const names = LAB_SLOTS.map((slot) => slot.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("splitAtBodyEnd", () => {
  test("最後の </body> の直前で分ける", () => {
    expect(splitAtBodyEnd("<html><body><p>a</p></body></html>")).toEqual({
      head: "<html><body><p>a</p>",
      tail: "</body></html>",
    });
  });

  test("</body> が無ければ例外", () => {
    expect(() => splitAtBodyEnd("<p>a</p>")).toThrow();
  });
});

describe("streamOutOfOrder", () => {
  test("head は中身を待たずに届き、中身は終わった順に届く", async () => {
    const slow = deferred<StreamPart>();
    const fast = deferred<StreamPart>();
    const reader = streamOutOfOrder({
      head: "HEAD",
      parts: [slow.promise, fast.promise],
      tail: "TAIL",
    }).getReader();

    expect(await readChunk(reader)).toBe("HEAD");

    fast.resolve({ name: "fast", html: "F" });
    expect(await readChunk(reader)).toBe('<template for="fast">F</template>');

    slow.resolve({ name: "slow", html: "S" });
    expect(await readChunk(reader)).toBe('<template for="slow">S</template>');

    expect(await readChunk(reader)).toBe("TAIL");
    expect(await readChunk(reader)).toBeNull();
  });

  test("失敗した中身は送らず、残りと tail は届く", async () => {
    const failing = deferred<StreamPart>();
    const ok = deferred<StreamPart>();
    const stream = streamOutOfOrder({
      head: "HEAD",
      parts: [failing.promise, ok.promise],
      tail: "TAIL",
    });

    failing.reject(new Error("boom"));
    ok.resolve({ name: "ok", html: "O" });

    expect(await new Response(stream).text()).toBe('HEAD<template for="ok">O</template>TAIL');
  });
});

describe("elapsedMs", () => {
  test("経過時間。時計が戻っても負にしない", () => {
    expect(elapsedMs(1000, 1800)).toBe(800);
    expect(elapsedMs(1000, 900)).toBe(0);
  });
});
