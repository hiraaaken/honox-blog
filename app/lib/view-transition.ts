/**
 * 一覧のカードの見出しと記事ページの h1 を、遷移で同じ形としてつなぐ。
 *
 * 名前は CSS の識別子なので、識別子に使えない文字は "_" に置き換える。
 * 先頭に "post-" を付けるので、数字で始まる slug でも識別子として成り立つ。
 */
export type PostTransitionName = (slug: string) => string;

/** 記事ページの h1 に付ける。1ページに1つしか無いので静的に名前を持たせてよい */
export type PostTransitionStyle = (slug: string) => string;

/** 識別子に使えない文字。`POST_TRANSITION_SCRIPT` も同じ正規表現を使う */
const INVALID = /[^\p{L}\p{N}_-]/gu;

/** カードや前後の記事に付ける属性。名前は遷移の瞬間にスクリプトが付ける */
export const POST_TRANSITION_ATTRIBUTE = "data-post-transition";

export const postTransitionName: PostTransitionName = (slug) =>
  `post-${slug.replace(INVALID, "_")}`;

export const postTransitionStyle: PostTransitionStyle = (slug) =>
  `view-transition-name: ${postTransitionName(slug)}; view-transition-class: post-title`;

/**
 * `<head>` に同期スクリプトとして置く（pagereveal は最初の描画の前に来るので、
 * async の client.ts では間に合わない）。
 *
 * カードに静的に名前を付けると、クリックしていないカードの見出しまで遷移先に
 * 「出ていく要素」として残り、新しいページの上に重なって薄れていく。
 * だから名前は、遷移の両端で行き先・来た元の記事を指す要素にだけ付ける。
 *
 * - pageswap（離れる側）: 行き先の記事を指す要素に名前を付ける
 * - pagereveal（入る側）: 来た元の記事を指す要素に名前を付ける（記事 → 一覧へ戻るとき）
 *
 * bfcache から戻ったページには前回付けた名前が残っているので、pagereveal で先に外す。
 */
export const POST_TRANSITION_SCRIPT = `{
  const ATTR = ${JSON.stringify(POST_TRANSITION_ATTRIBUTE)};
  const INVALID = new RegExp(${JSON.stringify(INVALID.source)}, ${JSON.stringify(INVALID.flags)});
  const slugOf = (url) => {
    try {
      const m = /^\\/posts\\/([^/]+)$/.exec(new URL(url, location.href).pathname);
      return m ? decodeURIComponent(m[1]) : null;
    } catch { return null; }
  };
  const marked = () => document.querySelectorAll("[" + ATTR + "][style]");
  const clear = () => {
    for (const el of marked()) {
      el.style.viewTransitionName = "";
      el.style.viewTransitionClass = "";
    }
  };
  const mark = (slug) => {
    if (!slug) return;
    for (const el of document.querySelectorAll("[" + ATTR + "]")) {
      if (el.getAttribute(ATTR) !== slug) continue;
      el.style.viewTransitionName = "post-" + slug.replace(INVALID, "_");
      el.style.viewTransitionClass = "post-title";
      return; // 同じ名前が2つあると遷移ごと飛ばされる
    }
  };

  window.addEventListener("pageswap", (e) => {
    if (e.viewTransition) mark(slugOf(e.activation?.entry?.url));
  });
  window.addEventListener("pagereveal", (e) => {
    clear();
    if (!e.viewTransition) return;
    mark(slugOf(window.navigation?.activation?.from?.url));
    e.viewTransition.finished.finally(clear);
  });
}`;
