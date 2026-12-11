import { createRoute } from "honox/factory";
import { disableSSG } from "hono/ssg";
import { renderToReadableStream } from "hono/jsx/streaming";
import { LabDeclarativeSlot, LabPage } from "@/components/lab/LabPage";
import { getRecentPosts, LabSlotBody } from "@/components/lab/LabSlotBody";
import { LAB_SLOTS, splitAtBodyEnd, streamOutOfOrder } from "@/lib/lab-streaming";
import type { LabSlot, PostSummary, StreamPart } from "@/types";

/** 枠の中身を HTML 文字列にする。`delayMs` だけ待ってから解決する */
const renderPart = async (
  slot: LabSlot,
  startedAt: number,
  recentPosts: readonly PostSummary[],
): Promise<StreamPart> => {
  const stream = renderToReadableStream(
    <LabSlotBody slot={slot} startedAt={startedAt} recentPosts={recentPosts} />,
  );
  return { name: slot.name, html: await new Response(stream).text() };
};

/**
 * 宣言型の out-of-order streaming（`<?start>` / `<?end>` と `<template for>`）。
 *
 * 1. 記事を読み、枠の中身を作り始める（待ち時間はリクエストを受けた時から数える）
 * 2. 共通のレイアウトで枠だけのページを描き、`</body>` の直前で分ける
 * 3. 前半を先に送り、中身は終わった順に `<template for>` として送り、最後に `</body></html>`
 *
 * SSG にすると中身まで揃った静的 HTML になり、待つものが無くなる。だから Worker で描く。
 */
export default createRoute(disableSSG(), async (c) => {
  const startedAt = Date.now();
  const recentPosts = await getRecentPosts();
  const parts = LAB_SLOTS.map((slot) => renderPart(slot, startedAt, recentPosts));

  const shell = await c.render(
    <LabPage mode="declarative">
      {LAB_SLOTS.map((slot) => (
        <LabDeclarativeSlot key={slot.name} slot={slot} />
      ))}
    </LabPage>,
    {
      title: "Out-of-order streaming の実験（宣言型）",
      description:
        "<?start> と <template for> で、遅い部分を JavaScript なしで後から差し込む実験ページ",
    },
  );
  const { head, tail } = splitAtBodyEnd(await shell.text());

  return new Response(streamOutOfOrder({ head, parts, tail }), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=UTF-8",
      // 毎回 Worker で描いて待ち時間を見せる。途中のキャッシュに残させない
      "Cache-Control": "no-store",
    },
  });
});
