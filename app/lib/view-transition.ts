/**
 * 一覧のカードの見出しと記事ページの h1 を、遷移で同じ形としてつなぐ。
 *
 * 名前は CSS の識別子なので、識別子に使えない文字は "_" に置き換える。
 * 先頭に "post-" を付けるので、数字で始まる slug でも識別子として成り立つ。
 */
export type PostTransitionName = (slug: string) => string;

/** 識別子に使えない文字。`POST_TRANSITION_SCRIPT` も同じ正規表現を使う */
const INVALID = /[^\p{L}\p{N}_-]/gu;

/** 記事の h1・カード・前後の記事に付ける属性。名前は遷移の瞬間にスクリプトが付ける */
export const POST_TRANSITION_ATTRIBUTE = "data-post-transition";

/**
 * main を読み終えるまで最初の描画を待たせる。`POST_TRANSITION_SCRIPT` が pagereveal で名前を付ける
 * ヘッダーと記事は、これで必ず DOM にある。無いと先読みしていない遷移で見つからず、形がつながらない。
 *
 * hono/jsx は `<link>` の `blocking` を捨てる（React 19 互換）。JSX で書くと `blocking` の無い
 * `rel="expect"` が出て何も待たないので、文字列のまま出す。id は `_renderer.tsx` の `<main>` と揃える。
 */
export const RENDER_BLOCKING_EXPECT = '<link rel="expect" href="#main-content" blocking="render">';

export const postTransitionName: PostTransitionName = (slug) =>
  `post-${slug.replace(INVALID, "_")}`;

/**
 * `<head>` に同期スクリプトとして置く（pagereveal は最初の描画の前に来るので、
 * async の client.ts では間に合わない）。
 *
 * view-transition-name は遷移の瞬間にだけ付ける。静的に付けると次の2つが起きる。
 *
 * - クリックしていないカードの見出しまで「出ていく要素」として遷移先に残り、
 *   新しいページの上に重なって薄れていく
 * - 名前付きの要素は、開いたサイドメニュー（top layer。root の画像に含まれる）より
 *   上に描かれる。ヘッダーや記事の h1 がメニューの上に一瞬浮く
 *
 * - pageswap（離れる側）: ヘッダー・このページの記事・行き先の記事に付ける
 * - pagereveal（入る側）: ヘッダー・このページの記事・来た元の記事に付ける
 *
 * サイドメニューが開いているときは、離れる側も入る側も何も切り出さない（ページ全体のクロスフェードだけ）。
 * 開いていたかは離れる側しか知らないので、sessionStorage で入る側に渡す。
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

  let marked = [];
  const name = (el, value, cls) => {
    el.style.viewTransitionName = value;
    el.style.viewTransitionClass = cls;
    marked.push(el);
  };
  const clear = () => {
    for (const el of marked) {
      el.style.viewTransitionName = "";
      el.style.viewTransitionClass = "";
    }
    marked = [];
  };
  const markPost = (slug) => {
    if (!slug) return;
    for (const el of document.querySelectorAll("[" + ATTR + "]")) {
      if (el.getAttribute(ATTR) !== slug) continue;
      if (!el.style.viewTransitionName) name(el, "post-" + slug.replace(INVALID, "_"), "post-title");
      return; // 同じ名前が2つあると遷移ごと飛ばされる
    }
  };
  const markAll = (other) => {
    const header = document.querySelector("body > header");
    if (header) name(header, "site-header", "");
    markPost(slugOf(location.href));
    markPost(other);
  };

  // メニューが開いていたかは離れる側しか知らない。入る側にだけ名前が付くと、
  // 新しいヘッダーが古いメニューの上に浮くので、両側とも切り出さない
  const PLAIN = "view-transition-plain";
  const store = (fn) => { try { return fn(window.sessionStorage); } catch { return null; } };

  window.addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    if (document.querySelector(":popover-open")) {
      store((s) => s.setItem(PLAIN, "1"));
      return;
    }
    store((s) => s.removeItem(PLAIN));
    markAll(slugOf(e.activation?.entry?.url));
  });
  window.addEventListener("pagereveal", (e) => {
    clear();
    const plain = store((s) => s.getItem(PLAIN)) === "1";
    store((s) => s.removeItem(PLAIN));
    if (!e.viewTransition || plain) return;
    markAll(slugOf(window.navigation?.activation?.from?.url));
    e.viewTransition.finished.finally(clear);
  });
}`;
