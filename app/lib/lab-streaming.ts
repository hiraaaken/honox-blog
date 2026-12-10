import type {
  ElapsedMs,
  LabSlot,
  SplitAtBodyEnd,
  StartMarker,
  StreamOutOfOrder,
  TemplateFor,
} from "@/types";

/**
 * 後から埋める枠。文書内の並び（上から）と終わる順をわざと逆にしている。
 * 上の枠ほど遅いので、届いた順に下から埋まっていくのが見える。
 */
export const LAB_SLOTS = [
  { name: "views", title: "閲覧数", delayMs: 2400 },
  { name: "clock", title: "サーバーの時刻", delayMs: 1600 },
  { name: "recent", title: "最近の記事", delayMs: 800 },
] as const satisfies readonly LabSlot[];

/** 処理命令の属性値として、引用符もエスケープも要らない名前だけを通す */
const MARKER_NAME = /^[a-z][a-z0-9-]*$/;

const assertMarkerName = (name: string) => {
  if (!MARKER_NAME.test(name)) {
    throw new Error(`差し込み先の名前に使えない文字が含まれています: ${JSON.stringify(name)}`);
  }
};

/** 仮表示の終わり。`<?start>` との間が `<template for>` の中身で置き換わる */
export const END_MARKER = "<?end>";

export const startMarker: StartMarker = (name) => {
  assertMarkerName(name);
  return `<?start name="${name}">`;
};

export const templateFor: TemplateFor = ({ name, html }) => {
  assertMarkerName(name);
  return `<template for="${name}">${html}</template>`;
};

/**
 * `<template for>` は親要素の中にある目印しか置き換えない。`</body>` の直前（body 直下）に
 * 足せば文書全体が対象になり、しかも `<main>` を閉じた後なので最初の描画を止めない
 * （`_renderer.tsx` の `rel="expect"` は `#main-content` を読み終えるまで描画を待つ）。
 */
export const splitAtBodyEnd: SplitAtBodyEnd = (html) => {
  const index = html.lastIndexOf("</body>");
  if (index === -1) {
    throw new Error("</body> が見つかりません");
  }
  return { head: html.slice(0, index), tail: html.slice(index) };
};

/**
 * hono の `renderToReadableStream` と同じく、start の中で待ちながら enqueue する。
 * enqueue した分はその場で読み手に渡るので、head は中身を待たずに届く。
 */
export const streamOutOfOrder: StreamOutOfOrder = ({ head, parts, tail }) => {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode(head));
      await Promise.all(
        parts.map(async (pending) => {
          try {
            controller.enqueue(encoder.encode(templateFor(await pending)));
          } catch (error) {
            // 送らなければ仮表示が残るだけ。ページ全体は止めない
            console.error("差し込みの中身を作れませんでした", error);
          }
        }),
      );
      controller.enqueue(encoder.encode(tail));
      controller.close();
    },
  });
};

export const elapsedMs: ElapsedMs = (startedAt, now) => Math.max(0, now - startedAt);

/** 疑似的な遅延。実際のデータ取得（KV や外部 API）の代わりに待つだけ */
export const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
