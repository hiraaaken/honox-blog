import { css } from "hono/css";
import { codePenEmbedUrl, type CodePenEmbedOptions } from "@/lib/codepen";

interface CodePenProps extends CodePenEmbedOptions {
  /** iframe の読み上げ名 */
  title: string;
  /** 高さ（px） */
  height?: number;
}

// 本文のコードブロック（pre）と揃える
const codePenClass = css`
  display: block;
  width: 100%;
  margin: var(--spacing-xl) 0;
  border: 1px solid var(--color-border);
  border-radius: var(--round-md);

  @media (max-width: 480px) {
    margin: var(--spacing-lg) 0;
    border-radius: var(--round-sm);
  }
`;

/**
 * CodePen の埋め込み。記事の MDX から import 無しで `<CodePen user="…" id="…" title="…" />` と書く。
 * 公式の埋め込みスクリプトは使わず iframe を直接置く（JS 不要・遅延読み込みが効く）。
 */
export const CodePen = ({ user, id, title, height = 400, defaultTab }: CodePenProps) => (
  <iframe
    class={codePenClass}
    src={codePenEmbedUrl({ user, id, defaultTab })}
    title={title}
    height={height}
    loading="lazy"
    allowfullscreen
  />
);
