export type CodePenTab = "result" | "html" | "css" | "js";

export interface CodePenEmbedOptions {
  /** Pen の URL `codepen.io/{user}/pen/{id}` の user */
  user: string;
  /** Pen の URL `codepen.io/{user}/pen/{id}` の id */
  id: string;
  /** 最初に開くタブ */
  defaultTab?: CodePenTab;
}

/**
 * 埋め込み（iframe）の URL を組み立てる。
 * 配色はダーク固定。閲覧者のテーマは localStorage にしか無く、SSG の時点では決められないため。
 */
export const codePenEmbedUrl = ({
  user,
  id,
  defaultTab = "result",
}: CodePenEmbedOptions): string => {
  const params = new URLSearchParams({ "default-tab": defaultTab, "theme-id": "dark" });
  return `https://codepen.io/${encodeURIComponent(user)}/embed/${encodeURIComponent(id)}?${params}`;
};
