import { createRoute } from "honox/factory";
import { disableSSG } from "hono/ssg";
import { Suspense } from "hono/jsx/streaming";
import { LabPage, LabSlotCard, LabSlotFallback } from "@/components/lab/LabPage";
import { getRecentPosts, LabSlotBody } from "@/components/lab/LabSlotBody";
import { LAB_SLOTS } from "@/lib/lab-streaming";
import { createDocumentRenderer } from "@/routes/_renderer";

/**
 * 比較用。同じ枠を Hono の Suspense で後から送る。
 *
 * 仮表示の位置には `<template id="H:0">` が入り、中身は文書の後ろに
 * インラインの `<script>` と一緒に届いて、そのスクリプトが差し替える。
 * 共通のレンダラーはストリーミングしないので、このページだけ stream: true で上書きする。
 */
export default createRoute(disableSSG(), createDocumentRenderer({ stream: true }), async (c) => {
  const startedAt = Date.now();
  const recentPosts = await getRecentPosts();
  c.header("Cache-Control", "no-store");

  return c.render(
    <LabPage mode="suspense">
      {LAB_SLOTS.map((slot) => (
        <LabSlotCard key={slot.name} slot={slot}>
          <Suspense fallback={<LabSlotFallback />}>
            <LabSlotBody slot={slot} startedAt={startedAt} recentPosts={recentPosts} />
          </Suspense>
        </LabSlotCard>
      ))}
    </LabPage>,
    {
      title: "Out-of-order streaming の実験（Suspense）",
      description: "同じ枠を Hono の Suspense で後から差し込む比較用ページ",
    },
  );
});
