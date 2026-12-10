import { css } from "hono/css";
import { raw } from "hono/html";
import type { PropsWithChildren } from "hono/jsx";
import type { LabSlot } from "@/types";
import { END_MARKER, startMarker, templateFor } from "@/lib/lab-streaming";

/** 宣言型（JS なし）か、Hono の Suspense（JS あり）か */
export type LabMode = "declarative" | "suspense";

const MODES: { mode: LabMode; href: string; label: string }[] = [
  { mode: "declarative", href: "/lab/streaming", label: "宣言型（JS なし）" },
  { mode: "suspense", href: "/lab/streaming/suspense", label: "Hono の Suspense（JS あり）" },
];

/** 和文の途中で JSX の改行が空白にならないよう、1つの文字列で持つ */
const INTRO =
  "枠を先に送り、遅い部分は終わった順に後から送って埋める実験です。上の枠ほど遅くしてあるので、届いた順に下から埋まります。このページはビルド時に静的化せず、Worker がリクエストのたびに描いています。";

// ─── Layout ───────────────────────────────────────────────────────────────────

const sectionClass = css`
  margin: 0 auto;
  padding: 6rem 1rem 2rem;
  max-width: var(--content-max-width);
  display: grid;
  gap: var(--spacing-lg);
`;

const introClass = css`
  display: grid;
  gap: var(--spacing-sm);

  p {
    max-width: 65ch;
    color: var(--color-muted);
  }
`;

const eyebrowClass = css`
  justify-self: start;
  padding: 0.125rem 0.75rem;
  border: var(--tag-border);
  border-radius: var(--round-pill);
  box-shadow: var(--tag-shadow);
  background-color: var(--color-tag-background);
  color: var(--color-tag-foreground);
  font-size: var(--text-label);
  font-weight: var(--font-bold);
  letter-spacing: 0.1em;
`;

const modeNavClass = css`
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-sm);
    list-style: none;
    padding: 0;
  }

  a {
    display: inline-block;
    padding: var(--spacing-xs) var(--spacing-md);
    border: var(--card-border);
    border-radius: var(--round-pill);
    background-color: var(--color-card-background);
    color: var(--color-foreground);
    text-decoration: none;
    font-size: var(--text-body-sm);
    font-weight: var(--font-semibold);
  }

  /* ライムは線にすると地に沈むので、面として塗って輪郭で形を取る */
  a[aria-current] {
    background-color: var(--color-tag-background);
    color: var(--color-tag-foreground);
    box-shadow: var(--tag-shadow);
  }
`;

const supportClass = css`
  justify-self: start;
  padding: var(--spacing-sm) var(--spacing-md);
  border: var(--card-border);
  border-radius: var(--round-lg);
  background-color: var(--color-card-background);
  font-size: var(--text-body-sm);
`;

const slotsClass = css`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--spacing-md);
`;

const notesClass = css`
  display: grid;
  gap: var(--spacing-sm);
  padding-top: var(--spacing-md);
  border-top: 1px solid var(--rule);
  font-size: var(--text-body-sm);
  color: var(--color-muted);

  ul {
    display: grid;
    gap: var(--spacing-xs);
    padding-left: 1.25em;
  }

  code {
    padding: var(--code-inline-padding);
    border-radius: var(--round-sm);
    background-color: var(--color-code-inline-bg);
    color: var(--color-code-inline-fg);
    font-size: var(--text-code);
  }
`;

// ─── Slot ─────────────────────────────────────────────────────────────────────

const slotCardClass = css`
  display: grid;
  grid-template-rows: auto 1fr;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
  border: var(--card-border);
  border-radius: var(--round-xl);
  box-shadow: var(--card-shadow);
  background-color: var(--color-card-background);
  color: var(--color-card-foreground);

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--spacing-xs) var(--spacing-sm);
    padding-bottom: var(--spacing-xs);
    border-bottom: 1px solid var(--rule);
  }

  h2 {
    font-size: var(--text-heading-sm);
    font-weight: var(--font-bold);
  }

  header span {
    font-size: var(--text-label);
    color: var(--color-muted);
    font-variant-numeric: tabular-nums;
  }
`;

/**
 * 後から届く中身の見た目もここで当てる（`LabSlotBody` は hono/css を使えない）。
 * 仮表示と中身で高さが変わらないよう、本体に最小の高さを取っておく。
 */
const slotBodyClass = css`
  display: grid;
  align-content: start;
  gap: var(--spacing-xs);
  min-height: 7.5rem;

  [data-lab-fallback] {
    color: var(--color-muted);
  }

  [data-lab-value] {
    font-size: var(--text-heading-lg);
    font-weight: var(--font-bold);
    font-variant-numeric: tabular-nums;
  }

  [data-lab-note],
  [data-lab-meta] {
    font-size: var(--text-label);
    color: var(--color-muted);
  }

  [data-lab-meta] {
    margin-top: auto;
    font-variant-numeric: tabular-nums;
  }

  ul {
    display: grid;
    gap: var(--spacing-xs);
    padding-left: 1.25em;
  }

  a {
    color: var(--link);
  }
`;

type LabSlotCardProps = PropsWithChildren<{ slot: LabSlot }>;

/** 枠。見出しと待ち時間は最初に届き、本体だけが後から埋まる */
export const LabSlotCard = ({ slot, children }: LabSlotCardProps) => (
  <article class={slotCardClass} aria-labelledby={`lab-slot-${slot.name}`}>
    <header>
      <h2 id={`lab-slot-${slot.name}`}>{slot.title}</h2>
      <span>{(slot.delayMs / 1000).toFixed(1)} 秒待たせる</span>
    </header>
    <div class={slotBodyClass} aria-live="polite">
      {children}
    </div>
  </article>
);

/** 中身が届くまでの仮表示 */
export const LabSlotFallback = () => <p data-lab-fallback>読み込み中…</p>;

/** 宣言型版の枠。`<?start>` と `<?end>` の間が仮表示で、後から届く中身で置き換わる */
export const LabDeclarativeSlot = ({ slot }: { slot: LabSlot }) => (
  <LabSlotCard slot={slot}>
    {raw(startMarker(slot.name))}
    <LabSlotFallback />
    {raw(END_MARKER)}
  </LabSlotCard>
);

/**
 * このブラウザが宣言型の差し込みに対応しているかを、機能そのもので判定する。
 * 対応していればすぐ後ろの `<template for>` で「対応」に置き換わり、
 * 未対応なら処理命令はコメント、`<template>` は表示されないので「未対応」が残る。JS は使わない。
 */
export const LabSupport = () => (
  <div class={supportClass}>
    <p>
      このブラウザ:{" "}
      <strong>
        {raw(startMarker("support"))}
        未対応（枠は「読み込み中…」のまま残ります）
        {raw(END_MARKER)}
      </strong>
    </p>
    {raw(templateFor({ name: "support", html: "対応しています（HTML だけで差し込まれます）" }))}
  </div>
);

type LabPageProps = PropsWithChildren<{ mode: LabMode }>;

export const LabPage = ({ mode, children }: LabPageProps) => (
  <section class={sectionClass}>
    <header class={introClass}>
      <span class={eyebrowClass}>LAB</span>
      <h1>Out-of-order streaming</h1>
      <p>{INTRO}</p>
      <nav class={modeNavClass} aria-label="同じページの別の作り方">
        <ul>
          {MODES.map((item) => (
            <li key={item.mode}>
              <a href={item.href} aria-current={item.mode === mode ? "page" : undefined}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>

    {mode === "declarative" && <LabSupport />}

    <div class={slotsClass}>{children}</div>

    <aside class={notesClass} aria-label="このページの仕組み">
      <ul>
        {mode === "declarative" ? (
          <>
            <li>
              枠には <code>{"<?start>"}</code> と <code>{"<?end>"}</code>{" "}
              で仮表示を置き、中身は終わった順に <code>{'<template for="…">'}</code>{" "}
              として文書の末尾に送っています。差し替えは HTML パーサーが行い、JavaScript
              は使っていません。
            </li>
            <li>
              Chrome / Edge 150 以降で差し込まれます。Firefox と Safari
              は未対応で、仮表示がそのまま残ります。
            </li>
          </>
        ) : (
          <>
            <li>
              Hono の <code>Suspense</code>{" "}
              で同じ枠を後から送っています。差し替えは中身と一緒に届くインラインの{" "}
              <code>{"<script>"}</code> が行うので、どのブラウザでも動きますが JavaScript
              が必要です。
            </li>
            <li>JavaScript を切っていると、仮表示のまま残ります。</li>
          </>
        )}
        <li>
          待ち時間は <code>setTimeout</code>{" "}
          による疑似的なものです。閲覧数は固定のダミーで、最近の記事とサーバーの時刻は本物です。
        </li>
        <li>リロードするともう一度見られます。</li>
      </ul>
    </aside>
  </section>
);
