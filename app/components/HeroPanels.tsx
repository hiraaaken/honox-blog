// ─── 型 ──────────────────────────────────────────────────────────────────────

/** コマ1つ。viewBox (0 0 100 100) 上の多角形と、どの色の面で塗るか */
type Panel = {
  readonly points: string;
  readonly tone: "plain" | "accent" | "pop";
};

/** 画面幅ごとのコマ割り */
type PanelLayout = {
  readonly variant: "wide" | "narrow";
  readonly panels: readonly Panel[];
};

// ─── コマ割り ────────────────────────────────────────────────────────────────

/**
 * 横長：マスコットの縦長のコマと、吹き出しの後ろで斜めに割った2コマ。
 * 縦の割り線は同じ傾き（上 → 下で 6 単位左へ）で揃え、間（ノド）の幅を一定にする
 */
const WIDE: PanelLayout = {
  variant: "wide",
  panels: [
    { points: "1,1.5 34,1.5 28,98.5 1,98.5", tone: "plain" },
    { points: "36.2,1.5 99,1.5 99,45 32.77,57", tone: "accent" },
    { points: "32.52,61 99,49 99,98.5 30.2,98.5", tone: "pop" },
  ],
};

/** 縦長：吹き出しの大きなコマが上、マスコットと空きのコマが下に並ぶ */
const NARROW: PanelLayout = {
  variant: "narrow",
  panels: [
    { points: "2,1.5 98,1.5 98,56 2,64", tone: "accent" },
    { points: "2,67.5 56,63 50,98.5 2,98.5", tone: "plain" },
    { points: "59,62.75 98,59.5 98,98.5 53,98.5", tone: "pop" },
  ],
};

// ─── コンポーネント ──────────────────────────────────────────────────────────

const PanelSvg = ({ layout }: { layout: PanelLayout }) => (
  <svg
    class={`hero-panels__sheet hero-panels__sheet--${layout.variant}`}
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    focusable="false"
  >
    {layout.panels.map((panel) => (
      <polygon
        class={`hero-panels__panel hero-panels__panel--${panel.tone}`}
        points={panel.points}
        vector-effect="non-scaling-stroke"
      />
    ))}
  </svg>
);

/**
 * ヒーローの背景に敷く漫画のコマ割り。サーバで描くだけで JS は持たない。
 *
 * viewBox を舞台いっぱいに引き伸ばす（preserveAspectRatio="none"）ので、
 * 枠線は non-scaling-stroke で太さを保つ。色とどちらの割り方を出すかは components.css。
 * 純粋に装飾なので支援技術からは隠す。
 */
export const HeroPanels = () => (
  <div class="hero-panels" aria-hidden="true">
    <PanelSvg layout={WIDE} />
    <PanelSvg layout={NARROW} />
  </div>
);
