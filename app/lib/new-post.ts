/**
 * 「NEW」ラベルを出すかどうか。
 *
 * 一覧も記事も SSG なので、サーバで `new Date()` を見るとビルドした時刻で固まる。
 * 次にデプロイするまで、3日を過ぎても NEW が付いたままになる。
 * だからサーバは「ビルド時点でまだ期限内のもの」を hidden で描くだけにして、
 * 出すかどうかは閲覧時刻でクライアントが決める（app/client.ts）。
 */

export const NEW_POST_DAYS = 3;

/** ラベルに付ける属性。値は公開日（frontmatter の publishedAt そのまま） */
export const NEW_LABEL_ATTRIBUTE = "data-new-label";

/** NEW でなくなる時刻（ミリ秒） */
export type NewUntil = (publishedAt: string) => number;

/** その時刻に NEW か。公開前（予約投稿）は NEW ではない */
export type IsNewPost = (publishedAt: string, now: number) => boolean;

/** NEW_LABEL_ATTRIBUTE を持つ要素の hidden を閲覧時刻に合わせる */
export type RevealNewLabels = (root: Pick<ParentNode, "querySelectorAll">, now: number) => void;

const DAY_MS = 24 * 60 * 60 * 1000;

export const newUntil: NewUntil = (publishedAt) =>
  new Date(publishedAt).getTime() + NEW_POST_DAYS * DAY_MS;

export const isNewPost: IsNewPost = (publishedAt, now) =>
  now >= new Date(publishedAt).getTime() && now < newUntil(publishedAt);

export const revealNewLabels: RevealNewLabels = (root, now) => {
  for (const el of root.querySelectorAll<HTMLElement>(`[${NEW_LABEL_ATTRIBUTE}]`)) {
    el.hidden = !isNewPost(el.getAttribute(NEW_LABEL_ATTRIBUTE) ?? "", now);
  }
};
