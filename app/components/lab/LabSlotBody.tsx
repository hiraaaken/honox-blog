import type { LabSlot } from "@/types";
import { getPosts } from "@/lib/post";
import { elapsedMs, wait } from "@/lib/lab-streaming";

interface LabSlotBodyProps {
  slot: LabSlot;
  /** リクエストを受けた時刻。送るまでの経過時間を出すのに使う */
  startedAt: number;
}

const clockFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** 後から届く中身。ダミーの数字だけは本物のデータではない */
const SlotContent = async ({ name }: { name: string }) => {
  switch (name) {
    case "views":
      return (
        <>
          <p data-lab-value>1,234</p>
          <p data-lab-note>数字は固定のダミーです</p>
        </>
      );
    case "clock": {
      const now = new Date();
      return (
        <p data-lab-value>
          <time datetime={now.toISOString()}>{clockFormat.format(now)}</time>
        </p>
      );
    }
    case "recent": {
      const posts = (await getPosts()).slice(0, 3);
      return (
        <ul>
          {posts.map((post) => (
            <li key={post.slug}>
              <a href={`/posts/${post.slug}`}>{post.title}</a>
            </li>
          ))}
        </ul>
      );
    }
    default:
      // async なコンポーネントは null を返すと JSX として使えない（TS2786）
      return <></>;
  }
};

/**
 * 枠の中身。`delayMs` だけ待ってから描く。宣言型版では `<template for>` の中身に、
 * Suspense 版では `<Suspense>` の子になる。
 *
 * 後から届く部分では hono/css を使わない。クラスの CSS は最初に送る `<Style />` に入らないので、
 * 見た目は枠（`LabSlotCard`）の側から `data-lab-*` 属性で当てる。
 */
export const LabSlotBody = async ({ slot, startedAt }: LabSlotBodyProps) => {
  await wait(slot.delayMs);
  return (
    <>
      <SlotContent name={slot.name} />
      <p data-lab-meta>リクエストから {elapsedMs(startedAt, Date.now())} ms 後にサーバーが送信</p>
    </>
  );
};
