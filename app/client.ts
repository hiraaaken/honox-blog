import { createClient } from "honox/client";
import { setupDemoSplit } from "@/lib/demo-split";
import { revealNewLabels } from "@/lib/new-post";

// SSG のページはビルド時刻で描かれている。NEW かどうかは閲覧時刻で決め直す
revealNewLabels(document, Date.now());

// 記事のデモの、プレビューとコードの切り替え
setupDemoSplit(document);

// 失敗しても SSR の描画は残るので、黙らせずにコンソールへ出すだけにする
createClient().catch((error: unknown) => {
  console.error("island のハイドレーションに失敗しました", error);
});
