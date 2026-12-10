# CLAUDE.md

## プロジェクト概要
Honox を用いた個人技術ブログ。

## 技術スタック:
- フレームワーク: HonoX（Hono 4.x ベース）
- ランタイム: Cloudflare Workers
- ツールチェーン: [Vite+](https://viteplus.dev/)（`vp`。Vite 8 / Oxlint / Oxfmt / Vitest を束ねる）
- コンテンツ: MDX（Markdown + JSX）
- スタイリング: CSS-in-JS（hono/css）+ CSS Custom Properties
- デプロイ: Cloudflare Workers（Wrangler）

## 開発コマンド

Node と pnpm のバージョンは `vp` が `package.json` の `devEngines.runtime` / `packageManager` から決める。mise や corepack は使わない。

- `vp install` - 依存関係インストール
- `vp run dev` - 開発サーバー起動（0.0.0.0でホストバインド）
- `vp run build` - 本番ビルド（クライアント→サーバーの順で実行）
- `vp run preview` - Wranglerでプレビュー
- `vp run deploy` - ビルド後Cloudflare Workersにデプロイ
- `vp run check` - 整形・lint・型（`vp check`）+ 単体テスト + コントラスト + テーマ切り替え
- `vp run test` - 単体テストのみ（`vp test run`。`vp test` 単体は watch しない）
- `vp run check:build` - ビルド成果物の検査（island の包み漏れ・id の重複）。`vp run build` の後に実行する
- `vp check --fix` - 整形と lint の自動修正

`vp check`（組み込み）と `vp run check`（package.json のスクリプト）は別物。後者が前者を含む。

開発環境は `.devcontainer/`（Neovim + devcontainers.nvim 想定）。

### 依存の固定

- `hono` は `4.11.7` に固定している。4.11.8 以降は jsx の `Context.Provider` が非同期の子の描画が終わるまで値を戻さなくなり、honox が `hono/css` を使う island の後ろに並ぶ island を `<honox-island>` で包まなくなる（`/about` の `TechStackTag` がハイドレートされない）。上げるときは `vp run build && vp run check:build` が通るか確認する（CI でも走る）
- `shiki` / `@shikijs/rehype` は 3 系に留めている。4 系ではネストした CSS のコード例のハイライトが崩れる

### 全ページ SSG

`@hono/vite-ssg` が全ページを `dist/` に静的 HTML として吐き、Workers Assets が Worker より先に返す。Worker が動くのは静的に無いパス（404）だけ。

- 動的ルート（`[slug]` など）には `ssgParams` を付ける。付け忘れても Worker に落ちて動くので気づけない（`check:build` が検出する）
- **クエリで出し分けない。** `/posts?year=…` は `dist/posts.html` が返り、クエリは Worker に届かない。パスにする（例: `/archive/2026/08`）
- **描画時の `new Date()` はビルド時刻になる。** 閲覧時刻で決めたいもの（NEW ラベルなど）はクライアントで決める（`app/lib/new-post.ts` → `app/client.ts`）
- **例外は `/lab/streaming` 配下だけ。** out-of-order streaming の実験ページで、`disableSSG()` で静的化から外し、Worker がリクエストのたびに描く（`check:build` が静的化されていないことを見る）。Speculation Rules の先読みからも外している（先に描くと待ち時間が見えない）

### 整形の対象外

`*.md` / `*.mdx` は Oxfmt の対象外（`vite.config.ts` の `fmt.ignorePatterns`）。埋め込みコードまで整形され、記事のコード例が書き換わるため。

### ディレクトリ構成
- `app/server.ts` - Honoアプリインスタンス作成
- `app/client.ts` - クライアントサイドハイドレーション
- `app/routes/` - ファイルベースルーティング
- `app/routes/_renderer.tsx` - グローバルJSXレンダラー（HTMLレイアウト）
- `app/islands/` - インタラクティブコンポーネント（`useState`, `useEffect`使用）
- `app/components/` - サーバーレンダリング専用コンポーネント

## テスト

- 単体テストは対象の隣に `*.test.ts` で置く。import は `vite-plus/test`（lint が `vitest` 直参照を禁じている）
- `app/lib/post.ts` は純粋関数（`sortPostsByDate` など）と `import.meta.glob` を読む `get*` に分けてある。ロジックは前者に足し、前者をテストする
- `app/posts/posts.test.ts` は実在の記事を検査する（frontmatter の形式、slug の重複、本文に h1 が無いこと）。記事を足して落ちたら記事側を直す
- 日付は `Asia/Tokyo` で解釈する。実行環境の TZ（Workers・CI は UTC）に依存させない
- `app/posts/posts.test.ts` は記事の置き場所が `app/posts/YYYY/YYYYMM/` で `publishedAt` と一致することも見る。公開日を変えたらファイルも移す
- CI は `check` → `build` → `check:build`。main 以外への push は `ci.yml`、main は `deploy.yml` が同じ検証の後にデプロイする

## 設計方針
- CSS-in-JS（`hono/css`）とCSS Custom Propertiesでスタイリング
- MDXでブログ記事を作成（Markdown + JSX）
- オブジェクト・関数は型定義を先行させ、実装を後に書く（Type-First）
- 関数は可能な限り純粋関数として設計し、副作用を最小限に抑える

## 記事執筆ルール
- 記事タイトル（`# 見出し`相当）はfrontmatterの`title`のみで管理する。本文中に`# 見出し`（h1）を書かない
  - 記事詳細ページ（`app/routes/posts/[slug].tsx`）が`title`を`<h1>`として描画するため、本文にh1を書くと見出しが重複する
  - 本文の見出しは`## 見出し`（h2）から開始する

## 詳細ドキュメント

- コーディング規約: ./.claude/rules/coding-standards.md
- デザインシステム: ./.claude/rules/design-system.md

