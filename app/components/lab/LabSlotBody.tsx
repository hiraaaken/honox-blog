import type { LabSlot, PostSummary } from "@/types";
import { elapsedMs, wait } from "@/lib/lab-streaming";
import { getPosts } from "@/lib/post";

interface LabSlotBodyProps {
  slot: LabSlot;
  /** リクエストを受けた時刻。送るまでの経過時間を出すのに使う */
  startedAt: number;
  /** 「最近の記事」に出す記事。ルートで先に読んでおく（理由は `getRecentPosts` を参照） */
  recentPosts: readonly PostSummary[];
}

const clockFormat = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/**
 * 「最近の記事」の 3 件。ルートの中で await してから応答を返す。
 *
 * ビルド時、`toSSG` は各ルートを一度 SSG ではない通常のリクエストで呼ぶ（`disableSSG` も素通りする）。
 * 中身の側で遅れて記事を読むと、その時点で Vite が閉じていて
 * 「Vite module runner has been closed」がログに出るので、遅らせるのは送信だけにする。
 */
export const getRecentPosts = async (): Promise<PostSummary[]> => (await getPosts()).slice(0, 3);

/** 後から届く中身。ダミーの数字だけは本物のデータではない */
const SlotContent = ({
  name,
  recentPosts,
}: {
  name: string;
  recentPosts: readonly PostSummary[];
}) => {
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
    case "recent":
      return (
        <ul>
          {recentPosts.map((post) => (
            <li key={post.slug}>
              <a href={`/posts/${post.slug}`}>{post.title}</a>
            </li>
          ))}
        </ul>
      );
    default:
      return null;
  }
};

/**
 * 枠の中身。`delayMs` だけ待ってから描く。宣言型版では `<template for>` の中身に、
 * Suspense 版では `<Suspense>` の子になる。
 *
 * 後から届く部分では hono/css を使わない。クラスの CSS は最初に送る `<Style />` に入らないので、
 * 見た目は枠（`LabSlotCard`）の側から `data-lab-*` 属性で当てる。
 */
export const LabSlotBody = async ({ slot, startedAt, recentPosts }: LabSlotBodyProps) => {
  await wait(slot.delayMs);
  return (
    <>
      <SlotContent name={slot.name} recentPosts={recentPosts} />
      <p data-lab-meta>リクエストから {elapsedMs(startedAt, Date.now())} ms 後にサーバーが送信</p>
    </>
  );
};
