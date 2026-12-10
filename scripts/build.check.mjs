/**
 * ビルド成果物（dist/）を検証する。`vp run build` の後に走らせる。
 *
 *   node scripts/build.check.mjs
 *
 * ここで見るのは「エラーも警告も出ずに壊れる」もののうち、HTML を見れば分かるもの。
 *
 * 1. island がすべて <honox-island> で包まれているか
 *    hono 4.11.8 以降では、hono/css を使う island の後ろに並ぶ island が包まれなくなり、
 *    ハイドレートされない（CLAUDE.md「依存の固定」）。描画はされるので見た目では気づけない。
 *    以前は「about.html の <honox-island> が 17 個か」を手で数えていたが、技術スタックを
 *    1つ足すだけで 17 は嘘になる。だから「描画された数」と「包まれた数」を突き合わせる。
 *
 * 2. 1ページ内で id が重複していないか
 *    ツールチップは id で popover を引く。TechStackTag は名前から id を作るので
 *    （記号を _ に置換）、"C#" と "C_" のような名前が並ぶと黙って別のツールチップが開く。
 *
 * 3. 1ページ内で view-transition-name が重複していないか
 *    同じ名前が2つあると、そのページへの View Transition は丸ごと飛ばされる。
 *    遷移が普通の画面切り替えに戻るだけで、エラーはコンソールにしか出ない。
 *
 *    あわせて、rel="expect" blocking="render" で main を待っているか。待たないと pagereveal の
 *    時点でヘッダーや h1 が無く、名前を付けられずに形がつながらない。hono/jsx は blocking を
 *    黙って捨てるので、ソースではなく出力を見る。
 *
 * 4. 描画を止める読み込みが直列になっていないか / ハッシュ付き資産がキャッシュされるか
 *    CSS 内の外部 @import は index.css を読み終えるまで始まらない。
 *    /static/ に immutable が付かないと、遷移のたびに CSS の再検証で1往復待つ。
 *
 * 5. 公開記事がすべて静的 HTML になっているか / 内部リンクの行き先が静的に在るか
 *    ssgParams の漏れは、そのページだけ Worker に落ちて動くので気づけない。
 *    逆に静的ページが Worker 前提のリンク（?year= など）を持つと、クエリは Worker に届かない。
 *
 * 6. Worker で描くページが静的化されていないか
 *    /lab/streaming は待ち時間を見せる実験ページ。disableSSG() が効かないと、中身まで揃った
 *    静的 HTML が Worker より先に返り、ストリーミングが起きない。見た目は普通に表示されるので気づけない。
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");

let failed = 0;
const check = (ok, label, detail) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "✓" : "✗"} ${label.padEnd(40)}${detail}`);
};
const heading = (text) => {
  console.log(`\n  ${text}`);
  console.log("  " + "─".repeat(64));
};

if (!existsSync(DIST)) {
  console.error("  dist/ がありません。先に `vp run build` を実行してください。");
  process.exit(1);
}

const pages = readdirSync(DIST, { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".html"))
  .sort()
  .map((name) => ({ name, html: readFileSync(join(DIST, name), "utf8") }));

const count = (html, pattern) => html.match(pattern)?.length ?? 0;

// ─── 1. island ───────────────────────────────────────────────────────────────

/**
 * island ごとに「1インスタンスにつき必ず1つ描かれる印」を決めておく。
 * 新しい island を足したらここにも足す（足し忘れは下の「未登録の island」で落ちる）。
 */
const ISLANDS = {
  TechStackTag: /\bid="tooltip-/g,
  InfoTooltip: /\bid="info-tooltip-/g,
  MotionToggle: /\bid="motion-toggle"/g,
};

const islandFiles = readdirSync(join(ROOT, "app/islands"))
  .filter((name) => name.endsWith(".tsx"))
  .map((name) => name.replace(/\.tsx$/, ""));

heading("island が <honox-island> で包まれているか");

for (const name of islandFiles) {
  check(name in ISLANDS, `登録済み: ${name}`, "scripts/build.check.mjs の ISLANDS");
}

let anyIsland = false;
for (const { name: page, html } of pages) {
  for (const [island, marker] of Object.entries(ISLANDS)) {
    const rendered = count(html, marker);
    if (rendered === 0) continue;
    anyIsland = true;
    const wrapped = count(
      html,
      new RegExp(`<honox-island component-name="/app/islands/${island}\\.tsx"`, "g"),
    );
    check(wrapped === rendered, `${page}: ${island}`, `描画 ${rendered} / 包まれた ${wrapped}`);
  }
}
// 印の正規表現が腐って 0 件になると、上は何も検査せずに通ってしまう
check(anyIsland, "island を1つ以上検出した", "印の正規表現が描画結果と合っているか");

// ─── 2. id の重複 ────────────────────────────────────────────────────────────

heading("1ページ内で id が重複していないか");

for (const { name: page, html } of pages) {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  check(dup.length === 0, page, dup.length ? `重複: ${dup.join(", ")}` : `${ids.length} 個`);
}

// ─── 3. view-transition-name の重複 ──────────────────────────────────────────

heading("1ページ内で view-transition-name が重複していないか");

for (const { name: page, html } of pages) {
  // 名前を付けているのは style 属性（app/lib/view-transition.ts）。none は名前ではない
  const names = [...html.matchAll(/view-transition-name:\s*([^;"]+)/g)]
    .map((m) => m[1].trim())
    .filter((n) => n !== "none");
  const dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  check(dup.length === 0, page, dup.length ? `重複: ${dup.join(", ")}` : `${names.length} 個`);
}

heading("pagereveal の前に名前を付ける要素が揃っているか");

// rel="expect" の blocking は hono/jsx が黙って捨てる。ソースではなく出力を見る
for (const { name: page, html } of pages) {
  const expect = html.match(/<link rel="expect" href="#([^"]+)"[^>]*>/);
  const blocking = /blocking="render"/.test(expect?.[0] ?? "");
  const target = expect && new RegExp(`\\bid="${expect[1]}"`).test(html);
  check(
    Boolean(expect && blocking && target),
    page,
    !expect
      ? 'rel="expect" が無い'
      : !blocking
        ? 'blocking="render" が無い'
        : !target
          ? `#${expect[1]} が無い`
          : `#${expect[1]}`,
  );
}

// ─── 4. 読み込み ─────────────────────────────────────────────────────────────

heading("描画を止める読み込み");

const STATIC = join(DIST, "static");
for (const file of readdirSync(STATIC).filter((n) => n.endsWith(".css"))) {
  const chained = /@import\s*(?:url\()?["']?https?:/.test(readFileSync(join(STATIC, file), "utf8"));
  check(!chained, `外部 @import が無い: ${file}`, "head の <link> で並行に読む");
}

const headersPath = join(DIST, "_headers");
const headers = existsSync(headersPath) ? readFileSync(headersPath, "utf8") : "";
check(
  /^\/static\/\*\s*\n\s+Cache-Control:[^\n]*immutable/m.test(headers),
  "/static/* は immutable",
  "public/_headers",
);

// ─── 5. 静的化 ───────────────────────────────────────────────────────────────

heading("公開記事がすべて静的 HTML になっているか");

const postFiles = readdirSync(join(ROOT, "app/posts"), { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".mdx"))
  .filter(
    (name) => !/^draft:\s*true\s*$/m.test(readFileSync(join(ROOT, "app/posts", name), "utf8")),
  );
for (const name of postFiles) {
  const slug = basename(name, ".mdx");
  check(
    existsSync(join(DIST, "posts", `${slug}.html`)),
    `/posts/${slug}`,
    `dist/posts/${slug}.html`,
  );
}
check(postFiles.length > 0, "記事を1つ以上検出した", `${postFiles.length} 本`);

heading("内部リンクの行き先が静的に在るか");

/** Workers Assets の html_handling（auto-trailing-slash）と同じ引き方 */
const resolveStatic = (path) => {
  const file = decodeURIComponent(path).replace(/^\//, "");
  if (file === "") return "index.html";
  return /\.[a-z0-9]+$/i.test(file) ? file : `${file}.html`;
};

for (const { name: page, html } of pages) {
  const hrefs = [...new Set([...html.matchAll(/\shref="(\/[^"#]*)/g)].map((m) => m[1]))]
    // /static/ はクライアントのビルド物。ここでは見ない
    .filter((href) => !href.startsWith("/static/"));
  const broken = hrefs.filter(
    (href) => href.includes("?") || !existsSync(join(DIST, resolveStatic(href))),
  );
  check(
    broken.length === 0,
    page,
    broken.length ? `静的に無い: ${broken.join(", ")}` : `${hrefs.length} 個`,
  );
}

// ─── 6. Worker で描くページ ──────────────────────────────────────────────────

heading("Worker で描くページが静的化されていないか");

/** disableSSG() を付けたページ。Workers Assets の html_handling で引かれうるファイル名をすべて見る */
const WORKER_PAGES = ["/lab/streaming", "/lab/streaming/suspense"];

for (const path of WORKER_PAGES) {
  const files = [resolveStatic(path), `${path.replace(/^\//, "")}/index.html`];
  const found = files.filter((file) => existsSync(join(DIST, file)));
  check(found.length === 0, path, found.length ? `静的に在る: ${found.join(", ")}` : "Worker");
}

console.log();
if (failed) {
  console.log(`  ${failed} 件の不一致\n`);
  process.exit(1);
}
console.log("  ビルド成果物に問題なし\n");
