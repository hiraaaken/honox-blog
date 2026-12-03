# デザインシステム

トークンは `app/styles/layers/` で管理する。

| ファイル | レイヤー | 役割 |
|---|---|---|
| `tokens.css` | `tokens` | Primitive / Semantic / Foundation |
| `base.css` | `base` | リセットと要素の既定 |
| `components.css` | `components` | Component トークンと出し分け |
| `utilities.css` | `utilities` | ユーティリティ |

---

## テーマ

### 3状態ある

閲覧者の状態は2つではなく3つ。**`data-theme` が付かない「システム設定に従う」状態が最も多い。**

```css
:root                     { color-scheme: light dark; }  /* ① 未指定 = システムに従う */
:root[data-theme="light"] { color-scheme: light; }       /* ② 明示的にライト */
:root[data-theme="dark"]  { color-scheme: dark; }        /* ③ 明示的にダーク */
```

`light-dark()` は `color-scheme` の計算値を見るので、**トークンは `light-dark()` で1回書くだけで3状態が解決する**。テーマごとにトークン集合を再定義してはいけない。同じ集合を2箇所で持つと片方だけ古い値が残る。

②の行は必須。無いと「OS はダークだが明示的にライトを選んだ人」が `light dark` の解決でダークに落ちる。

> **`.dark` のようなクラスでテーマを持たせない。**
> クラスでは「システム設定に従う」を表現できない（`:root:not(.dark)` に相当する書き方が無い）。

### 切り替え

**正は `localStorage` ただ一つ。サーバは `data-theme` を決めない。**

cookie で持ってはいけない。`vite.config.ts` の `@hono/vite-ssg` が全ページを静的 HTML として `dist/` に吐き、`wrangler.jsonc` の `assets` 設定により Workers Assets が Worker より先に応答する（`run_worker_first` の既定は false）。**Worker が起動しないので、サーバは cookie を読めない。** 実際それで切り替えが効かなくなっていた（#78）。

```
GET /                     → dist/index.html（Worker は起動しない）
GET /posts/:slug          → dist/posts/:slug.html（同上）
GET /posts/存在しない     → Worker が起動して 404
```

ほぼ全部がサーバを通らない以上、cookie は権威を持てない。どのページでも同じに読める場所は `localStorage` しかない。

| 置き場所 | 役割 |
|---|---|
| `app/lib/theme.ts` | 3状態の定義と、`<head>` に入る初期化スクリプト |
| `app/components/ThemeToggle.tsx` | 3分割セグメント。マークアップだけを持つ |
| `components.css` | どのセグメントが選択中かの出し分け |

`_renderer.tsx` は `<head>` に**同期スクリプトを1つ**置く。役割は5つ。

1. 描画前に `data-theme` を確定させる
2. クリックを `document` で委譲して受ける
3. 矢印キーで選択とフォーカスを動かす（radiogroup のキーボード規約）
4. `aria-checked` と `tabindex` を選択状態に合わせる
5. 別タブでの変更に `storage` イベントで追従する

切り替えにサーバ往復は無い＝**画面は再読み込みされない**。

> **`type="module"` にはできない。**
> モジュールは**常に defer される**ので描画前に走らず、ちらつきを防げない。
> ここだけは今でもクラシックスクリプト一択で、`client.ts`（`async`）でも間に合わない。
>
> ```
> クラシックスクリプト実行時に body が存在したか: false   ← 描画前
> module がクラシックより後に走ったか:            true   ← 手遅れ
> ```

> **`matchMedia` で OS 設定を監視しない。**
> `system` を選んでいる閲覧者の配色は、`color-scheme: light dark` と `light-dark()` が
> **CSS だけで** OS 設定の変化に追従する。JS で張るリスナーは丸ごと無駄になる。

### `var` を使わない

このサイトの下限は `light-dark()` が決めている（Baseline low / 2024-05-13、Chrome 123・
Firefox 120・Safari 17.5）。無いとトークンが全部無効値になって配色が崩壊するので、
**そこで `const` / `let` が動かないことはあり得ない。** `<head>` 直書きのテーマスクリプトに
`var` と IIFE が付いている定型は IE 対応の化石で、ブロックスコープで足りる。

### 相互排他なので radiogroup にする

3つのセグメントは「3つの独立したトグル」ではなく「3つのうち1つ」。
`role="group"` + `aria-pressed` で書くと、支援技術にはその情報が落ちる。

```
役割:     role="radiogroup" / role="radio" / aria-checked
キー操作: 矢印キーで選択とフォーカスが同時に動く（端で回り込む）
タブ:     グループ全体で1つのタブストップ（roving tabindex）
```

`tabindex` はサーバが既定（`system`）を `0`、残りを `-1` で描き、
保存値が違う閲覧者の分はスクリプトが読み込み時に直す。

### 切り替えは View Transition でクロスフェードする

`document.startViewTransition()`（Baseline low / 2025-10-14、Chrome 111・Firefox 144・
Safari 18）。非対応なら即座に切り替わるだけで、壊れない。通信は発生しない。

`prefers-reduced-motion: reduce` は**二重に**尊重する。JS 側で `startViewTransition` を
呼ばず、CSS 側でも `::view-transition-*` のアニメーションを止める（`base.css`）。

塗り替えの瞬間だけ `:root[data-theme-switching]` で全要素の `transition` を止める（`base.css`）。
止めないと、新しい画面の body・カード・タグがそれぞれの `transition` で色を追いかけ、
クロスフェードが終わった後もばらばらに色が動く。

> **View Transition を挟むと `data-theme` の反映が1フレーム遅れる。**
> callback は次フレームに回るので、状態変数は callback の外で**同期に**確定させること。
> でないと連打したとき2回目が古い値から計算して巻き戻る。

> **`view-transition-name` を静的に付けない。**
> 名前付きの要素は、開いたサイドメニュー（top layer。root の画像に含まれる）より上に描かれる。
> ヘッダーに付けっぱなしにしていたときは、モバイルでメニューを開いたままテーマを変えると、
> ヘッダーが一瞬メニューの上に浮いた。ページ遷移の名前は遷移の瞬間にだけ付ける（「ページ遷移」）。

> **切り替えを island にしない。**
> hono 4.11.8 以降の jsx は、`Context.Provider` の子の描画が非同期だと、値を戻すのを
> 描画の完了まで遅らせる。honox は「既に island の中か」を `IslandContext` で判定するので、
> `hono/css` を使う island の**後ろに並ぶ island が `<honox-island>` で包まれなくなる**
> （＝ハイドレートされない）。ヘッダーの切り替えを island にすると常にそれが先頭になり、
> `/about` の `TechStackTag` などが巻き添えで死ぬ。ハンバーガー内に置いたもう一つの
> 切り替えも、後ろに並ぶのでハイドレートされない。
>
> ```
> hono 4.11.7   $ grep -o '<honox-island' dist/about.html | wc -l   → 17
> hono 4.11.8+  $ grep -o '<honox-island' dist/about.html | wc -l   → 1
> ```
>
> 今は hono を 4.11.7 に固定して避けている（CLAUDE.md「依存の固定」）。
> 固定を外したときの退行は `scripts/build.check.mjs` が「描画された数 ≠ 包まれた数」として検出する
> （4.11.8 で実測: TechStackTag 描画 16 / 包まれた 0）。
> それでも切り替えは `document` でクリックを委譲する。ハイドレーションに一切依存しないので、
> 固定が外れても全部が動く。

> **選択中の「見た目」をサーバでも JS の状態でも描かない。**
> サーバは閲覧者の選択を知り得ない。どのセグメントが光るかは `:root[data-theme]` から
> CSS で引く。そうすれば初回描画の時点で既に正しい
> （`aria-checked` と `tabindex` は CSS から書けないのでスクリプトが付ける）。
>
> ```css
> :root:not([data-theme]) [data-theme-option="system"],
> :root[data-theme="light"] [data-theme-option="light"],
> :root[data-theme="dark"]  [data-theme-option="dark"] { /* 選択中 */ }
> ```
>
> ここで `prefers-color-scheme` を見てはいけない。システムが今どちらに解決されて
> いようと、選択されているのは「システム」というセグメントだから。

> **`ThemeToggle` 側で `background-color` / `color` を宣言しない。**
> `hono/css` は**非レイヤー**で注入され、特異度に関係なくレイヤー付きの指定に**常に勝つ**。
> `components.css` は `@layer components` の中にあるので、ボタン側が色を宣言した瞬間に
> 上の出し分けが効かなくなり、**選択中のセグメントが光らなくなる**。
>
> ```
> dist/static/index-*.css   @layer tokens / base / components / utilities
> dist/index.html           @layer の出現回数: 0     ← hono/css はここ
> ```
>
> エラーも警告も出ず、ただ光らなくなるだけなので気づきにくい。ホバーの背景を
> 足したくなったときが危ない。色は `components.css` に置く。
> `transition` に `background-color` を並べるのは問題ない（値を決めていないため）。

JS を切っている閲覧者はテーマを選べず、①（システム設定に従う）で固定される。個人ブログとして許容している。

---

## Foundation — 地・面・インク・影の4層

配色はすべてこの4層から引く。

| トークン | 役割 | 制約 |
|---|---|---|
| `--ground` | 地。ページ全体の背景 | — |
| `--surface` | 面。カードなど | **常に地より明るい** |
| `--ink` | 本文のインク | 純黒にせず微かに青紫を帯びさせる |
| `--ink-muted` | 補助的な文字 | 地・面の両方に 4.5:1 |
| `--edge` | モノの輪郭 | 全周均一。面に 3:1 |
| `--rule` | 区切り線 | `--edge` より弱く引く |
| `--shadow` | 影 | **常に地より暗い** |
| `--accent` / `--on-accent` | アクセント（ライム） | テーマで反転させない |
| `--inverse` / `--on-inverse` | 反転面（ツールチップ） | ライムは乗らない |
| `--link` | 本文中のリンク | 地・面の両方に 4.5:1 |

### 貫いている原理

> **塗りが地に沈むなら、輪郭が形を定義する。**

ライムは白地に対して 1.18 しかない。**面として使うか、輪郭を回すか**のどちらかが必須で、線・下線・縁取りに単独で使うと消える。

影は「版ズレ」ではなく「影」として扱う。見た目は同じでも意味が正反対で、**影は必ず地より暗い**（テーマで反転させてはいけない）。

### 一つの要素に二つの仕事をさせない

カードの枠は全周均一にして輪郭の定義だけを担わせ、立体は面の明度差と影に任せる。リムライト（上/左だけ明るく）は枠が立体も担う二重構造になるため使わない。

---

## Component トークン

Foundation を参照し、特定の UI に割り当てる。**Primitive を直接参照しない。**

```css
--color-card-background: var(--surface);
--color-card-border: var(--edge);
--color-card-shadow: var(--shadow);
--color-header-background: light-dark(var(--inverse), oklch(0.39 0.014 285));
--color-tag-foreground: var(--on-accent);
```

既存のセマンティックトークン（`--color-primary` など）も Foundation へのエイリアスになっている。呼び名は保ったまま配色だけ差し替えられる。

> **`.tsx` から Primitive（`--color-neutral-*` など）を直接参照しない。**
> 地や面の値を動かしたときに追従せず、静かにズレる。検証スクリプトはトークン同士の
> 組み合わせしか見ないので、ここだけは機械的に検出できない。
>
> ```
> grep -rn 'var(--color-neutral-\|var(--color-lime-\|var(--color-violet-' app --include='*.tsx'
> ```

### ツールチップは反転面に置く

一時的に浮く要素（ツールチップ）は `--inverse` / `--on-inverse` を使う。両テーマで地から 12:1 以上離れるので、出た瞬間に読み取れる。

ライムは反転面のダーク側（0.95）に対して 1.13 しかないので、反転面の上には置けない。

### ヘッダーは常時表示なので反転させない

ライトは反転面（地に対して 16.39）。**ダークは反転させない。** 反転すると地に対して 12.21 になり、
ダークテーマなのに常時表示のヘッダーだけが画面で一番強い面になってしまう。

代わりに明度の段で浮かせる。

```
地 0.29  <  カード面 0.345  <  ヘッダー 0.39
```

塗りの差は小さい（1.47）が、輪郭が地に対して 3.87 で形を定義する。

---

## ヒーロー（キネティック・タイポグラフィ）

ホームのヒーローは、大きな見出しの下を斜めの帯が逆向きに流れる。奥から順に重ねる。

| 層 | 中身 | z-index | 速さ（字/秒） |
|---|---|---|---|
| 輪郭だけの大文字 | `WRITE / THINK / SHIP` | 0 | 0.6（遠いほど遅い） |
| 墨の帯 | タグ（多い順） | 1 | 1.5 |
| マスコット | 足元を帯の舞台へ沈める | 2 | — |
| ライムの帯 | 新着記事のタイトル | 3 | 2（タイトルを読める速さ） |

舞台（`Hero.tsx` の `stageClass`）に `isolation: isolate` を置き、中の箱には z-index を付けない。
そうしないと帯とマスコットが同じ重なりの文脈に並ばず、マスコットを帯のあいだに挟めない。

帯は同じ1周を2つ並べて `translate: -50%` 送る。1周の文字数は `app/lib/hero-marquee.ts` が
最低文字数まで繰り返して作り、秒数も文字数から出すので、タグや記事が増減しても速さは変わらない。

### 帯の色

墨の帯は `--band-ink` / `--band-paper`（`tokens.css`。テーマ不変の色の島）。
ダークでは墨が地に沈む（1.23）ので、上下の縁 `--edge` が形を定義する（3.87）。
ライムの帯はその逆で、ライトで塗りが沈み（1.18）、縁が立つ。どちらも `check-contrast.mjs` の相補構造で検査している。

### 動きと止め方

| 条件 | 帯 | マスコット | 一時停止ボタン |
|---|---|---|---|
| 既定 | 流れる | 呼吸・まばたき | ⏸ を表示 |
| ⏸ を押した後 | その場で止まる | その場で止まる | ▶ を表示 |
| `prefers-reduced-motion: reduce` | 止まったまま描く | 動かない | 非表示（止める物が無い） |

> **自動で5秒を超えて動くものには、止める手段を置く（WCAG 2.2.2）。**
> ヒーロー右下の小さな一時停止ボタン（`app/islands/MotionToggle.tsx`）。中身はネイティブのチェックボックスで、
> ボタン全面に透明で重ねてある。見た目も押せる範囲も 24px 四方で、WCAG 2.5.8 の下限ちょうど。これより小さくしない。
> 読み上げ名は「アニメーションを一時停止」で固定し、止まっているかはチェックの状態が伝える。
> `:root:has(#motion-toggle:checked)` が止めるので、**ハイドレーション前でも JS が無くても効く**。
> island が足すのは `localStorage` の `motion` への保存だけ。

> **流す指定（`animation`）を `hono/css` に書かない。**
> `animation` の一括指定は `animation-play-state: running` まで決める。`hono/css` は非レイヤーなので、
> `components.css` の「止める」規則に**必ず勝ち、スイッチを押しても止まらなくなる**。
> 帯の見た目は `hono/css`、流れは `components.css` の `.kinetic-band__track` に分けてある。

帯の中身はページ下のカードとタグにリンクとして全部あるので、帯は `aria-hidden` の装飾として扱う。

---

## ページ遷移

ページ間は MPA のまま、クロスドキュメントの View Transition（`base.css` の `@view-transition { navigation: auto }`）でつなぐ。
Chrome 126・Safari 18.2 以降。Firefox は普通の画面切り替えになるだけで、壊れない。

| 名前 | 付け先 | 動き |
|---|---|---|
| `root` | ページ全体 | クロスフェード |
| `site-header` | `body > header` | 動かない（全ページ同じなので、無いと遷移のたびに瞬く） |
| `post-<slug>`（class `post-title`） | 遷移の両端の記事だけ | 形がつながる |

名前は静的に付けない。記事の h1・カード・前後の記事は `data-post-transition` だけを持ち、
`app/lib/view-transition.ts` の `POST_TRANSITION_SCRIPT` が遷移の瞬間に付ける。

- `pageswap`（離れる側）: ヘッダー・このページの記事・行き先の記事
- `pagereveal`（入る側）: ヘッダー・このページの記事・来た元の記事（記事 → 一覧へ戻るときにつながる）

> **`view-transition-name` を静的に付けない。**
> - カードに付けると、クリックしていないカードの見出しまで「出ていく要素」として残り、
>   新しいページの上に重なって薄れていく（root の 0.2s より `post-title` の 0.3s が長い）
> - 名前付きの要素は、開いたサイドメニュー（top layer。root の画像に含まれる）より上に描かれる。
>   ヘッダーや h1 に付けっぱなしだと、メニューの上に一瞬浮く
>
> 1ページに同じ `view-transition-name` が2つあると、そのページへの遷移は丸ごと飛ばされる。
> スクリプトは1つ付けたら止める。静的に付く分は `scripts/build.check.mjs` が検査している。

> **サイドメニューが開いているときは、離れる側も入る側も何も切り出さない。**
> 開いていたかは離れる側しか知らないので、`sessionStorage` の `view-transition-plain` で入る側に渡す。
> 入る側だけに名前が付くと、新しいヘッダーが古いメニューの上に浮く。

> **`pagereveal` は最初の描画の前に来る。** 受けるスクリプトは `<head>` の同期スクリプトに置く。
> `client.ts`（async の module）では間に合わない。

### 速さ

遷移が滑らかに見えるかは、ほぼ「次のページの描画を止めるものが揃うまでの時間」で決まる。

- **先読み**: `_renderer.tsx` の Speculation Rules（`prerender` / `moderate`）。ホバーで裏に描いておくので、クリック時は切り替えだけになる
- **CSS のキャッシュ**: Workers Assets の既定は `max-age=0, must-revalidate`。`public/_headers` で `/static/*` を `immutable` にしてある。無いと遷移のたびに CSS の再検証で1往復待つ
- **フォント**: Google Fonts は `<head>` の `<link>` で読む。CSS 内の `@import` に戻すと index.css を読み終えるまで始まらず、直列になる

> **先読みされたページは、読み込みから表示まで間が空く。**
> その間にテーマを切り替えると、`storage` イベントが届かず古い配色で出る。
> `THEME_INIT_SCRIPT` が `prerenderingchange`（と bfcache 復帰の `pageshow`）で `localStorage` を読み直している。

---

## 横漏れを封じるときは `clip`。`hidden` を使わない

記事の目次は `scroll-target-group` と `:target-current` で、JS なしにアクティブな見出しを出し分けている。
この選択は**見出しの最近傍スクロールコンテナ**を基準に解決される。

`overflow-x: hidden` は、もう片方の軸にも効く。

```
overflow-x: hidden + overflow-y: visible
  → 仕様により overflow-y が auto に計算される
  → その要素がスクロールコンテナになる
```

記事レイアウト（`app/routes/posts/[slug].tsx` の `postLayout`）がそうなると、見出しの基準スクローラが
`document` ではなくそのレイアウトになる。レイアウト自身は縦に溢れないので
`scrollHeight === clientHeight`、つまり**常にスクロール終端**。`scroll-target-group` は終端では
最後のターゲットを選ぶので、**目次が最後の項目に固定され、スクロールしても一切動かなくなる**。
実際それで ≤768px の目次が「まとめ」から動かなくなっていた。

```
≤768px  見出しの祖先 = overflow-x:hidden / overflow-y:auto (scrollH==clientH) → 「まとめ」固定
>768px  見出しの祖先にスクロールコンテナなし = document              → 正常に追従
```

`clip` はクリップするがスクロールコンテナを作らない。`overflow-y` も `visible` のままになる。
クリップの見た目は `hidden` と同じで、横漏れの封じ込めも同等（実測でページの
`scrollWidth === clientWidth`、コードブロックは `pre` 内部のスクロールを維持）。

> **スクロールコンテナを増やすと、それを基準に動く機能が全部ズレる。**
> `scroll-target-group` だけでなく、`position: sticky` の基準、`IntersectionObserver` の `root`、
> スクロール連動アニメーションも同じ。「はみ出しを隠したいだけ」なら `clip` で足りる。
>
> エラーも警告も出ず、目次が黙って最後の項目で固まるだけなので気づきにくい。

---

## 検証

```
vp run check             # 整形・lint・型 + コントラスト + テーマ切り替え
vp run check:contrast    # コントラストのみ
vp run check:theme       # テーマ切り替えのみ
vp run check:build       # ビルド成果物（island の包み漏れ・id の重複）。build の後に
```

`scripts/check-contrast.mjs` は **`app/styles/` に実際に書かれた値を読んで** OKLCH → OKLab → linear sRGB → 相対輝度 → WCAG 2.x の比を計算する。ハードコードした色ではないので、トークンを書き換えれば結果もそのまま追従する。

検証している内容：

- 本文・補助文字・リンクが両テーマで **4.5:1**（WCAG 1.4.3）
- 輪郭が両テーマで **3:1**（WCAG 1.4.11）
- 面が地より明るい / 影が地より暗い

`scripts/theme.check.mjs` は3状態が `data-theme` へどう写るかを検証する。

> **ロジックの複製をテストしても、そのロジックが呼ばれるかは検証できない。**
> 前身の `theme-route.check.mjs` は `app/routes/theme.ts` の中身を別ファイルへ
> コピーして検証していた。ハンドラは正しかったので検査は緑のままだったが、
> Workers Assets に先取りされてそのハンドラは一度も呼ばれていなかった。
>
> だから現在の検査はロジックを複製せず、`<head>` に入る実物のスクリプトを
> 偽の DOM 上で実行し、さらに「`_renderer.tsx` が実際にそれを出力しているか」
> 「cookie 方式の残骸が `app/` に無いか」まで見る。
>
> **同じ理由で、スクリプトの写像を TypeScript 側に持たせない。**
> 検査のためだけの `themeAttribute()` のような関数は、本番で一度も実行されない
> 複製そのものになる。

> **暗い側では、暗くしても直らない。**
> コントラスト比は `(明るい方の輝度 + 0.05) / (暗い方の輝度 + 0.05)`。この `+0.05` は分母が小さいときに支配的になるため、暗い側では輝度差が比に反映されない。影を 0.09 から 0.05 に落としても 1.17 → 1.18 でしか動かない。**対処は「暗くする」ではなく「地を上げて余地を作る」。**

---

## その他のトークン

### スペーシング

```css
--spacing-xs: var(--size-100);   /* 4px */
--spacing-sm: var(--size-200);   /* 8px */
--spacing-md: var(--size-400);   /* 16px */
--spacing-lg: var(--size-600);   /* 24px */
--spacing-xl: var(--size-800);   /* 32px */
--spacing-2xl: var(--size-1000); /* 40px */
```

### テキスト

```css
--text-heading-xl/lg/md/sm  /* 見出し */
--text-hero                 /* ヒーロー見出し */
--text-body/body-sm/body-lg /* 本文 */
--text-base                 /* 記事の説明文（本文より一段大きい） */
--text-code                 /* コードブロック */
```

### ブレークポイント

```css
--window-xs: 320px;  --window-sm: 480px;  --window-md: 768px;
--window-lg: 1024px; --window-xl: 1280px; --window-2xl: 1536px;
```
