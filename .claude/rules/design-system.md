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

cookie で持ってはいけない。`vite.config.ts` の `@hono/vite-ssg` が `/` `/posts` `/tags` `/about` を静的 HTML として `dist/` に吐き、`wrangler.jsonc` の `assets` 設定により Workers Assets が Worker より先に応答する（`run_worker_first` の既定は false）。**これらのパスでは Worker が起動しないので、サーバは cookie を読めない。** 実際それで切り替えが効かなくなっていた（#78）。

```
GET /                     → dist/index.html（Worker は起動しない）
GET /posts/:slug          → Worker が起動する
```

サイトの半分がサーバを通らない以上、cookie は権威を持てない。静的・動的どちらのページでも同じに読める場所は `localStorage` しかない。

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
Safari 18）。非対応なら即座に切り替わるだけで、壊れない。

`prefers-reduced-motion: reduce` は**二重に**尊重する。JS 側で `startViewTransition` を
呼ばず、CSS 側でも `::view-transition-*` のアニメーションを止める（`base.css`）。

> **View Transition を挟むと `data-theme` の反映が1フレーム遅れる。**
> callback は次フレームに回るので、状態変数は callback の外で**同期に**確定させること。
> でないと連打したとき2回目が古い値から計算して巻き戻る。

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

## ヒーローの舞台（漫画の奥行き）

ホームのヒーローは奥から順に3層を重ねる。

| 層 | 実装 | JS |
|---|---|---|
| コマ割り | `app/components/HeroPanels.tsx`（サーバで描く SVG） | 不要 |
| 3D の飾り | `app/islands/HeroScene.tsx` → `app/lib/hero-scene/scene.ts`（three.js の WebGPU 版） | 要 |
| 穴から顔を出すマスコット | 3D: `app/lib/hero-scene/mascot-model.ts`。描けないときは `Hero.tsx` の SVG を CSS の穴に収める | 3D は要 |
| 吹き出し | `Hero.tsx` | 不要 |

コマ割りはスクロール駆動アニメーションで手前より遅く流し、奥にあるように見せる。
GPU が無くても、JS を切っていても、コマ割りと SVG のマスコットは残る。

### コマ割りは輪郭が形を定義する

コマの面（`--hero-panel-plain / accent / pop`）は地とほぼ同じ明度で、色味だけを差す。
面の差では形が立たないので、枠線（`--hero-panel-edge` = `--edge`）が形を定義する。コマの間（ノド）は地がそのまま見える。

- SVG は `preserveAspectRatio="none"` で舞台いっぱいに引き伸ばす。枠線は `vector-effect="non-scaling-stroke"` で太さを保つ
- 横長と縦長（`@container (max-width: 720px)`）で割り方を変える。両方を描いて CSS で出し分ける

> **面の色は `oklab` で混ぜる。`oklch` で混ぜない。**
> `oklch` の `color-mix()` は色相を近回りで補間する。ダークの面（色相 285）とライム（125）を混ぜると
> 間の青を通り、ライムを差したはずのコマが青灰色になった。ライトの面（色相 90）と紫（293）では桃色になった。
> `oklab` は色相を持たないので、混ぜた2色の間の色しか出ない。

### three.js は「来た人だけ」読み込む

- `scene.ts` は island から**動的 import** する。three.js は別チャンク（約 232 kB gzip）になり、ホームでしか読まれない
  - WebGPU 版（`three/webgpu`）は通常版（約 141 kB）より 9 割ほど重い。これを払うのは GPU が使える閲覧者だけ
- `import.meta.env.SSR` で import() ごと落とし、Worker のバンドルに three.js を入れない
- WebGPU のアダプタが取れず WebGL2 も無い・Save-Data のときは読み込まない（`resolveSceneMode` が `"off"` を返す）
  - `navigator.gpu` があってもアダプタが取れないことがある。存在だけで判断すると、描けないのに three.js を落としてくる

### WebGPU で描き、無ければ WebGL2 に落ちる

`WebGPURenderer` を使う。WebGPU が使えなければ同じコードのまま WebGL2 で描く。
Firefox は WebGPU が標準で無効なので、そこでは WebGL2 になる（[caniuse](https://caniuse.com/webgpu)、
[web-features: Baseline は Firefox で止まっている](https://web-platform-dx.github.io/web-features-explorer/features/webgpu/)）。
どちらで描いているかは canvas の `data-backend`（`webgpu` / `webgl`）に出る。

- 初期化は非同期（`await renderer.init()`）。`mountHeroScene` は Promise を返す
- マスコットの塗りは TSL（`three/tsl`）で書く。同じノードが WGSL にも GLSL にもなる
- 飾りは旧来の `MeshToonMaterial` のまま。`WebGPURenderer` がノードに読み替える

> **この開発環境（ヘッドレスの SwiftShader）では、WebGPU の canvas を画面に出せない。**
> 提示した途端に GPU のインスタンスが落ちる（素の WebGPU でも同じ）。描画先をテクスチャにすれば描けるので、
> マスコットの見た目はテクスチャに描いて読み戻して確かめた。ページ全体の WebGPU 表示は実機のブラウザで見る。

### マスコットは丸い穴から顔を出す

About のアイコンと同じ構図。舞台の面に丸い穴が開いていて、胴は穴の中、頭と頬杖の腕は面より手前に出る。

- 穴の位置と大きさは `.hero-mascot__hole`（正方形の箱）から採る。viewBox をこの箱に収めたときの内接円が穴（`HOLE`）。
  3D の座標は viewBox の値そのままなので、SVG と同じ所に描ける
- 面（z = 0）より奥にあるものは、穴の外では隠す。**色を書かずに深度だけを書くドーナツ**を面に置き、最初に描く。
  canvas は透明なので、隠れた所はページ（コマ割り）がそのまま見える
- ドーナツの内側は縁の外周に合わせる。縁の外側のインクの線は、裏返した殻ではなく面のわずかに手前の平たい輪で描く
  （殻の外側は面の高さにあり、ドーナツに隠れて消える）
- 3D が描けたら CSS の穴と SVG は `opacity: 0` で見た目だけ隠す。読み上げの名前は SVG が持ち続ける

> **黒は線形の色空間で混ぜると一気に明るくなる。** TSL の `mix()` は three.js の作業空間（線形）で混ぜる。
> インクに白を 14% 混ぜただけで sRGB では `#1E1E1E` → `#6C6C6C` のグレーになり、胴が灰色に見えた。比は数 % に留める。

> **回転体（`LatheGeometry`）の輪郭は下から上へ並べる。** 逆に並べると面が裏返り、塗りが裏面として捨てられて
> 白い縁取りの殻だけが見える（胴が白く抜けた）。

### 3D の色はテーマ不変の色の島

`--hero-scene-ink / paper / accent / pop`（`components.css`）。白い紙にインクの輪郭（裏返した殻）を
回すので、ダーク地でも輪郭が形を定義する（マスコットと同じ原理）。
**JS 側に色を書かない。** `scene.ts` が CSS の値を読み、2D キャンバスに一度塗って sRGB に解決させる
（three.js は `oklch()` を解釈できない）。

### 動きと止め方

| 条件 | 3D | マスコット | スイッチ |
|---|---|---|---|
| 既定 | 動く（ポインタに追従・スクロールで奥へ） | 8 秒ごとに左右を見回す・呼吸・まばたき | 一時停止のアイコン |
| 「動きを止める」 | 最後の1枚で止める | 3D はその姿勢で止まる。SVG は `animation-play-state: paused` | 再生のアイコン |
| `prefers-reduced-motion: reduce` | 1枚だけ描く | 正面を向いて止まる | 非表示（止める物が無い） |

見回す・まばたき・呼吸の時刻の関数は `app/lib/hero-scene/mascot.ts`（純粋関数、単体テストあり）。
まばたきと呼吸の周期・振れ幅は CSS の `mascot-blink` / `mascot-breath` に揃えてある。

> **自動で5秒を超えて動くものには、止める手段を置く（WCAG 2.2.2）。**
> スイッチはネイティブのチェックボックス。CSS の `:root:has(#hero-motion-toggle:checked)` が
> マスコットを止めるので、**ハイドレーション前でも JS が無くても効く**。
> 状態は `localStorage` の `hero-motion` に保存する。
>
> 見た目はヒーローの右下に重ねた 32px の丸いアイコンだけにしている（舞台の高さを押し広げない）。
> チェックボックスは `visually-hidden` で隠し、名前は `aria-label` で渡す。
> 中に隠したテキストを置くと、名前とは別にもう一度読み上げられるので置かない。
>
> **スイッチを消して済ませない。** W3C の解説は、ホバーやスクロールのような間接的な操作で
> 始まる動きも「自動で始まる」に数える（[Understanding SC 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)）。
> 「ポインタに追従するだけ」は言い逃れにならない。`prefers-reduced-motion` は OS の設定で、
> ページ上の手段ではない。消すなら、動きを5秒以内に止まるものに作り直すしかない。

3D は `aria-hidden` でフォーカスも受けない（純粋な装飾）。画面外では IntersectionObserver で描画を止める。

> **`HeroScene` に `hono/css` を持たせない。** スタイルは `components.css` の `.hero-scene*` / `.hero-motion*`。
> 「切り替えを island にしない」と同じ理由で、hono を上げたときに後ろの island を巻き込まないため。

### 記事カードはコマとして入ってくる

`panel-pop`（`utilities.css`）を `animation-timeline: view()` で一度だけ。範囲は `entry 0% entry 40%` と短くし、
画面の下端に掛かったカードが薄いまま読まされないようにしている。隠す状態を `from` に置くので、
非対応環境・動きを減らす設定では素の状態で見える。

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
