// /lab/streaming（out-of-order streaming の実験ページ）の型定義

/** 後から埋める枠の1つ。宣言型版と Suspense 版で同じものを使う */
export interface LabSlot {
  /** `<?start name>` と `<template for>` を結ぶ名前 */
  name: string;
  /** 枠の見出し */
  title: string;
  /** 疑似的に待たせる時間（ミリ秒）。setTimeout で待つだけで、実際の取得はしない */
  delayMs: number;
}

/** 後から送る中身。`name` は差し込み先の枠の名前 */
export interface StreamPart {
  name: string;
  html: string;
}

/** HTML 文書を `</body>` の直前で分けたもの */
export interface SplitDocument {
  /** `</body>` より前。最初にまとめて送る */
  head: string;
  /** `</body>` 以降。差し込みを全部送った後に送る */
  tail: string;
}

/** `<?start name="…">`。名前が処理命令の属性として成り立たなければ例外 */
export type StartMarker = (name: string) => string;

/** `<template for="…">…</template>`。中身はエスケープ済みの HTML を渡す */
export type TemplateFor = (part: StreamPart) => string;

export type SplitAtBodyEnd = (html: string) => SplitDocument;

export interface StreamOutOfOrderInput extends SplitDocument {
  /** 終わった順に `<template for>` として送る。失敗したものは送らない（仮表示が残る） */
  parts: Promise<StreamPart>[];
}

/** head → 終わった順の `<template for>` → tail の順に流す */
export type StreamOutOfOrder = (input: StreamOutOfOrderInput) => ReadableStream<Uint8Array>;

/** リクエストを受けてから経過したミリ秒 */
export type ElapsedMs = (startedAt: number, now: number) => number;
