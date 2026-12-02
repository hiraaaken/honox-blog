/**
 * ページ間で同じ記事を指す要素に付ける view-transition-name。
 * 一覧のカードの見出しと記事ページの h1 が同じ名前を持つと、遷移で形が繋がる。
 *
 * 名前は CSS の識別子なので、識別子に使えない文字は "_" に置き換える。
 * 先頭に "post-" を付けるので、数字で始まる slug でも識別子として成り立つ。
 * 1ページに同じ名前が2つあると View Transition 全体が飛ばされる（scripts/build.check.mjs）。
 */
export type PostTransitionName = (slug: string) => string;

export const postTransitionName: PostTransitionName = (slug) =>
  `post-${slug.replace(/[^\p{L}\p{N}_-]/gu, "_")}`;

/** 記事タイトル同士のモーフ。見た目は base.css の `.post-title` が決める */
export type PostTransitionStyle = (slug: string) => string;

export const postTransitionStyle: PostTransitionStyle = (slug) =>
  `view-transition-name: ${postTransitionName(slug)}; view-transition-class: post-title`;
