import { css, cx } from "hono/css";
import { Fragment, type Child } from "hono/jsx";

// ─── Types ───────────────────────────────────────────────────────────────────

export type DemoSplitTab = "html" | "css" | "js";

type Props = {
  /** ページ内で一意な名前。タブ（ラジオボタン）のグループ名に使う */
  id: string;
  /** 枠の左上に出す、デモの名前 */
  title: string;
  /** 最初に開いておくタブ */
  defaultTab?: DemoSplitTab;
  /** ```html / ```css / ```js のコードブロックと、デモの island。並び順は問わない */
  children?: Child;
};

// ─── 定数 ────────────────────────────────────────────────────────────────────

const TABS: readonly { tab: DemoSplitTab; label: string; file: string }[] = [
  { tab: "html", label: "HTML", file: "index.html" },
  { tab: "css", label: "CSS", file: "style.css" },
  { tab: "js", label: "JS", file: "script.js" },
];

// ─── ヘルパー ────────────────────────────────────────────────────────────────

type ElementLike = { tag: unknown; children: unknown[] };

const isElementLike = (child: unknown): child is ElementLike =>
  typeof child === "object" && child !== null && "tag" in child && "children" in child;

/** コードブロックか。@shikijs/rehype は <pre> を Fragment で包んで渡してくる */
const isCodeBlock = (child: unknown): boolean =>
  isElementLike(child) &&
  (child.tag === "pre" || (child.tag === Fragment && child.children.some(isCodeBlock)));

// ─── Styles ──────────────────────────────────────────────────────────────────

// 本文の pre や .typed-om-demo の指定を打ち消すので、ここは hono/css（非レイヤー）で、
// 本文の指定（.postContent pre）より詳細度を高くして書く。
// どのコードを見せるかはラジオボタンから :has() で、開いているかは data-open から引く
// （付けるのは app/lib/demo-split.ts）
const frameClass = css`
  container-type: inline-size;
  margin: var(--spacing-xl) 0;
  overflow: clip;
  border: 1px solid var(--color-card-border);
  border-radius: var(--round-md);
  background: var(--color-card-background);
  box-shadow: 4px 4px 0 var(--color-card-shadow);

  @media (max-width: 480px) {
    margin: var(--spacing-lg) 0;
  }

  /* --- 上のバー --- */
  & .demo-split__bar {
    display: flex;
    align-items: center;
    height: 3rem;
    padding-right: var(--spacing-sm);
    border-bottom: 1px solid var(--color-card-border);
    transition:
      background-color var(--duration-hover),
      border-color var(--duration-hover);
  }

  /* デモの名前とタブを同じ場所に重ね、入れ替える */
  & .demo-split__lead {
    position: relative;
    flex: 1;
    align-self: stretch;
    min-width: 0;
  }

  & .demo-split__title,
  & .demo-split__tabs {
    position: absolute;
    inset: 0;
    transition:
      opacity var(--duration-base),
      visibility var(--duration-base);
  }

  & .demo-split__title {
    padding: 0 var(--spacing-md);
    overflow: hidden;
    font-size: var(--text-sm);
    font-weight: var(--font-bold);
    line-height: 3rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  & .demo-split__tabs {
    display: flex;
    margin: 0;
    padding: 0;
    border: 0;
    opacity: 0;
    visibility: hidden;
  }

  & .demo-split__tab {
    position: relative;
    display: flex;
    align-items: center;
    padding: 0 var(--spacing-md);
    color: var(--color-editor-muted);
    font-family: "JetBrains Mono", "Fira Code", Consolas, monospace;
    font-size: var(--text-sm);
    cursor: pointer;

    &:has(:checked) {
      background: var(--color-editor-background);
      color: var(--color-editor-foreground);
    }

    &:has(:checked)::before {
      content: "";
      position: absolute;
      inset: 0 0 auto;
      border-top: 3px solid var(--accent);
    }

    &:has(:focus-visible) {
      outline: var(--focus-ring);
      outline-offset: -2px;
    }
  }

  & .demo-split__tab-short {
    display: none;
  }

  @container (max-width: 30rem) {
    & .demo-split__tab-short {
      display: inline;
    }

    & .demo-split__tab-file {
      display: none;
    }
  }

  /* ラジオボタンはタブ全面に透明で重ね、クリックとフォーカスを受けさせる（MotionToggle と同じ）。
     .visually-hidden はフォーカス中に姿を現す作りなので使わない */
  & .demo-split__radio {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  & .demo-split__toggle {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--spacing-xs);
    height: 2.125rem;
    padding: 0 var(--spacing-base);
    border: 1px solid var(--color-card-border);
    border-radius: var(--round-sm);
    background: transparent;
    color: var(--color-card-foreground);
    font: inherit;
    font-size: var(--text-button);
    font-weight: var(--font-bold);
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color var(--duration-fast),
      color var(--duration-fast);

    /* 押せる高さをバーいっぱいに広げる */
    &::after {
      content: "";
      position: absolute;
      inset: -6px 0;
    }

    &:focus-visible {
      outline: var(--focus-ring);
      outline-offset: 2px;
      box-shadow: 0 0 0 2px var(--on-accent);
    }
  }

  & .demo-split__icon {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  &:not([data-open]) .demo-split__to-preview,
  &[data-open] .demo-split__to-code {
    display: none;
  }

  @media (hover: hover) {
    &:hover .demo-split__toggle {
      background: var(--accent);
      color: var(--on-accent);
    }
  }

  /* --- 中身。プレビューとコードを同じマスに重ねる。
     高さはプレビューだけで決め、切り替えても本文が動かないようにする --- */
  & .demo-split__stage {
    display: grid;
    min-height: 21rem;
  }

  & .demo-split__preview,
  & .demo-split__code {
    grid-area: 1 / 1;
    min-width: 0;
  }

  & .demo-split__preview {
    cursor: pointer;
  }

  /* island は <honox-island> に包まれるので、直下ではなく子孫で引く */
  & .demo-split__preview .typed-om-demo {
    margin: 0;
    border: 0;
    border-radius: 0;
  }

  & .demo-split__code {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    contain: size;
    background: var(--color-editor-background);
    color: var(--color-editor-foreground);
    clip-path: circle(0% at var(--reveal-x, 100%) var(--reveal-y, 0%));
    visibility: hidden;
    transition:
      clip-path 0.4s var(--ease-standard),
      visibility 0.4s;
  }

  & .demo-split__code pre {
    display: none;
    margin: 0;
    padding: var(--spacing-base) 0;
    border: 0;
    border-radius: 0;
    line-height: 1.7;
    counter-reset: line;
  }

  & .demo-split__code pre:focus-visible {
    outline: var(--focus-ring);
    outline-offset: -2px;
  }

  &:has([value="html"]:checked) pre:has(> code.language-html),
  &:has([value="css"]:checked) pre:has(> code.language-css),
  &:has([value="js"]:checked) pre:has(> code.language-js) {
    display: block;
  }

  /* 横にスクロールしても行番号の下にコードが潜るよう、行はコードの幅まで広げる */
  & .demo-split__code pre code {
    display: block;
    width: max-content;
    min-width: 100%;
    padding-right: var(--spacing-lg);
  }

  /* 行番号。::before なので選択にもコピーにも入らない */
  & .demo-split__code .line::before {
    content: counter(line);
    counter-increment: line;
    position: sticky;
    left: 0;
    display: inline-block;
    width: 3.25rem;
    padding-right: var(--spacing-md);
    background: var(--color-editor-background);
    color: var(--color-editor-muted);
    text-align: right;
  }

  & .demo-split__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-left: var(--spacing-md);
    border-top: 1px solid var(--color-editor-border);
    background: var(--color-editor-bar);
    color: var(--color-editor-muted);
    font-size: var(--text-sm);
  }

  & .demo-split__copy {
    min-height: 44px;
    padding: 0 var(--spacing-md);
    border: 0;
    background: none;
    color: var(--color-editor-foreground);
    font: inherit;
    cursor: pointer;

    &:focus-visible {
      outline: var(--focus-ring);
      outline-offset: -2px;
    }

    @media (hover: hover) {
      &:hover {
        color: var(--accent);
      }
    }
  }

  /* --- コードを開いているとき --- */
  &[data-open] .demo-split__bar {
    border-color: var(--color-editor-border);
    background: var(--color-editor-bar);
  }

  &[data-open] .demo-split__title {
    opacity: 0;
    visibility: hidden;
  }

  &[data-open] .demo-split__tabs {
    opacity: 1;
    visibility: visible;
  }

  &[data-open] .demo-split__toggle {
    background: var(--accent);
    color: var(--on-accent);
  }

  &[data-open] .demo-split__code {
    clip-path: circle(150% at var(--reveal-x, 100%) var(--reveal-y, 0%));
    visibility: visible;
  }

  /* 覆われきってから隠す。Tab で裏のデモに入らないようにする */
  &[data-open] .demo-split__preview {
    visibility: hidden;
    transition: visibility 0s 0.4s;
  }

  @media (prefers-reduced-motion: reduce) {
    & .demo-split__bar,
    & .demo-split__title,
    & .demo-split__tabs,
    & .demo-split__toggle,
    & .demo-split__code,
    &[data-open] .demo-split__preview {
      transition: none;
    }
  }

  /* JS が無いと切り替えられないので、プレビューの下にコードを並べる */
  @media (scripting: none) {
    & .demo-split__toggle,
    & .demo-split__copy {
      display: none;
    }

    & .demo-split__title {
      position: static;
    }

    & .demo-split__bar {
      height: auto;
      padding-right: 0;
    }

    & .demo-split__tabs {
      position: static;
      height: 3rem;
      background: var(--color-editor-bar);
      opacity: 1;
      visibility: visible;
    }

    & .demo-split__code {
      grid-area: 2 / 1;
      contain: none;
      clip-path: none;
      visibility: visible;
    }
  }
`;

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * 記事のデモ。ふだんは動く結果だけを見せ、余白か「コードを見る」を押すと、同じ枠が
 * ソース（HTML / CSS / JS のタブ）に切り替わる。コードは読むだけで、書き換えはできない。
 * 記事の MDX から import 無しで使う。コードブロックの前後には空行が要る（無いとコードブロックにならない）。
 *
 * ```mdx
 * <DemoSplit id="font-size" title="font-size を 1.5 倍にする" defaultTab="js">
 *
 * ```html
 * …
 * ```
 *
 * <TypedOmFontSize />
 *
 * </DemoSplit>
 * ```
 */
export const DemoSplit = ({ id, title, defaultTab = "js", children }: Props) => {
  const parts: Child[] = Array.isArray(children) ? children : [children];
  const codeBlocks = parts.filter(isCodeBlock);
  const preview = parts.filter((part) => !isCodeBlock(part));
  // 振り分けに失敗するとコードがプレビュー側に出るだけで気づきにくいので、ビルドを止める
  if (codeBlocks.length === 0) throw new Error(`DemoSplit "${id}" にコードブロックがありません`);

  return (
    <figure class={cx("demo-split", frameClass)}>
      <div class="demo-split__bar">
        <div class="demo-split__lead">
          <figcaption class="demo-split__title">{title}</figcaption>
          <fieldset class="demo-split__tabs">
            <legend class="visually-hidden">表示するソース</legend>
            {TABS.map(({ tab, label, file }) => (
              <label class="demo-split__tab" key={tab}>
                <input
                  class="demo-split__radio"
                  type="radio"
                  name={`demo-split-${id}`}
                  value={tab}
                  checked={tab === defaultTab}
                />
                <span class="demo-split__tab-file">{file}</span>
                <span class="demo-split__tab-short">{label}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <button type="button" class="demo-split__toggle">
          <svg class="demo-split__icon demo-split__to-code" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
          </svg>
          <span class="demo-split__to-code">コードを見る</span>
          <svg
            class="demo-split__icon demo-split__to-preview"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M7 4v16l13-8z" />
          </svg>
          <span class="demo-split__to-preview">プレビュー</span>
        </button>
      </div>
      <div class="demo-split__stage">
        <div class="demo-split__preview">{preview}</div>
        <div class="demo-split__code">
          {codeBlocks}
          <div class="demo-split__foot">
            <span>読み取り専用</span>
            <button type="button" class="demo-split__copy">
              <span class="demo-split__copy-label" aria-live="polite">
                コピー
              </span>
            </button>
          </div>
        </div>
      </div>
    </figure>
  );
};
