// ヒーローの 3D マスコットのうち、three.js にも DOM にも触れない部分。
// 動き（見回す・まばたき・呼吸）と、SVG の viewBox を画面に重ねる計算をここに置き、
// 単体テストで押さえる。形の寸法は MascotIcon.tsx の SVG から採っている。

// ─── 型 ──────────────────────────────────────────────────────────────────────

/** 見回す動きの区切り。at は周期の中の秒、look は -1（左）〜 1（右） */
export interface LookKey {
  at: number;
  look: number;
}

export type Point = readonly [number, number];

/**
 * 目。SVG では白目の楕円に黒い「まぶた」の四角を重ねて上を隠している。
 * 3D では重ねずに、楕円をまぶたの線で切り落とした形を頭の球に貼る
 */
export interface EyeSpec {
  /** 楕円の中心（viewBox 座標） */
  center: Point;
  /** 横・縦の半径 */
  radius: Point;
  /** 傾き（rad）。正で上端が右へ倒れる */
  tilt: number;
  /** まぶたの下の縁。この線より下（viewBox の y が大きい側）だけが見える */
  lid: readonly [Point, Point];
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** viewBox の座標を画面のピクセルへ写す。px = x0 + scale * x, py = y0 + scale * y */
export interface ViewBoxFit {
  x0: number;
  y0: number;
  scale: number;
}

/** 時刻 t（秒）から -1〜1 の向きを返す。周期で繰り返す */
export type LookAround = (t: number) => number;
/** 時刻 t（秒）から目の縦の倍率を返す。1 で開き、ほぼ 0 で閉じる */
export type Blink = (t: number) => number;
/** 時刻 t（秒）から [横, 縦] の倍率を返す。足元を支点に伸び縮みする */
export type Breath = (t: number) => readonly [number, number];
/**
 * SVG の既定（preserveAspectRatio="xMidYMid meet"）と同じく、viewBox を箱に収めて中央に置く。
 * 箱の座標は canvas の左上を原点にしたもの
 */
export type FitViewBox = (box: Box, viewBox: { width: number; height: number }) => ViewBoxFit;
/** 楕円を多角形にする（viewBox 座標） */
export type EllipsePoints = (
  eye: Pick<EyeSpec, "center" | "radius" | "tilt">,
  steps: number,
) => Point[];
/** 凸多角形を直線で切り、線より下（y が大きい側）を残す */
export type ClipBelow = (polygon: readonly Point[], line: readonly [Point, Point]) => Point[];

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** MascotIcon.tsx の viewBox */
export const MASCOT_VIEWBOX = { width: 203, height: 200 } as const;

/**
 * マスコットが顔を出す丸い穴（About のアイコンと同じ構図）。
 * 正方形の箱に viewBox を収めたときの内接円を、viewBox の座標で表したもの。
 * 横 203 に合わせて縮むので半径は 101.5、縦は 200 なので上下に 1.5 ずつ余り、中心は y = 100。
 * 胴の裾はこの円で切れ、頭と腕は円の面より手前に出る
 */
export const HOLE = { center: [101.5, 100] as Point, radius: 101.5 } as const;

/**
 * 穴の縁に掛けた両手の位置（viewBox 座標）。右は頬杖の肘、左は縁をつかむ手。
 * 肘は右下の縁（中心から 40° 下）に突く。真下に近いと前腕が垂直に立ち、腕ではなく棒に見える
 */
export const RIM_HANDS = {
  elbow: [179, 165] as Point,
  grip: [38, 178] as Point,
} as const;

/** 頭（黒い球）の中心と半径。SVG の楕円（49x50、わずかに傾いている）を球で近似する */
export const HEAD = { center: [107.4, 73.9] as Point, radius: 47 } as const;

/** 左目・右目。MascotIcon.tsx の白目のパスと、まぶたの四角の下の縁から採っている */
export const EYES: readonly EyeSpec[] = [
  {
    center: [101.4, 77.1],
    radius: [7.3, 16.2],
    tilt: 0.1,
    lid: [
      [91.9, 75.3],
      [112, 70.6],
    ],
  },
  {
    center: [132.6, 78.9],
    radius: [5.6, 14.4],
    tilt: 0.28,
    lid: [
      [126.3, 70.2],
      [140.8, 80.5],
    ],
  },
];

/** 見回す周期（秒）。前半はじっと正面を見て、後半で左 → 右 → 正面と首を振る */
export const LOOK_PERIOD = 8;

export const LOOK_KEYS: readonly LookKey[] = [
  { at: 0, look: 0 },
  { at: 3.6, look: 0 },
  { at: 4.1, look: -1 },
  { at: 5.1, look: -1 },
  { at: 5.8, look: 1 },
  { at: 6.8, look: 1 },
  { at: 7.4, look: 0 },
  { at: LOOK_PERIOD, look: 0 },
];

/** まばたきの周期と、閉じている長さ（秒）。CSS の mascot-blink（5 秒の 94%〜100%）に合わせる */
export const BLINK_PERIOD = 5;
export const BLINK_DURATION = 0.3;

/** 呼吸の周期（秒）と振れ幅。CSS の mascot-breath（scale: 1.02 0.975）に合わせる */
export const BREATH_PERIOD = 3.2;
export const BREATH_AMOUNT = { x: 0.02, y: -0.025 } as const;

// ─── 実装 ────────────────────────────────────────────────────────────────────

const wrap = (t: number, period: number) => ((t % period) + period) % period;

const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

export const lookAround: LookAround = (t) => {
  const phase = wrap(t, LOOK_PERIOD);
  const next = LOOK_KEYS.findIndex((key) => key.at > phase);
  if (next <= 0) return LOOK_KEYS[LOOK_KEYS.length - 1]?.look ?? 0;
  const from = LOOK_KEYS[next - 1];
  const to = LOOK_KEYS[next];
  if (!from || !to) return 0;
  const p = (phase - from.at) / (to.at - from.at);
  return from.look + (to.look - from.look) * easeInOut(p);
};

export const blink: Blink = (t) => {
  const phase = wrap(t, BLINK_PERIOD);
  const start = BLINK_PERIOD - BLINK_DURATION;
  if (phase < start) return 1;
  // 閉じて開く山を sin の半周期で作る。一番閉じたときに 0.1（CSS と同じ）
  const p = (phase - start) / BLINK_DURATION;
  return 1 - 0.9 * Math.sin(Math.PI * p);
};

export const breath: Breath = (t) => {
  // CSS は 0% と 100% が素の大きさ、50% で一番伸びる。それと同じ位相にする
  const s = (1 - Math.cos((2 * Math.PI * wrap(t, BREATH_PERIOD)) / BREATH_PERIOD)) / 2;
  return [1 + BREATH_AMOUNT.x * s, 1 + BREATH_AMOUNT.y * s];
};

export const fitViewBox: FitViewBox = (box, viewBox) => {
  const scale = Math.min(box.width / viewBox.width, box.height / viewBox.height);
  return {
    scale,
    x0: box.left + (box.width - viewBox.width * scale) / 2,
    y0: box.top + (box.height - viewBox.height * scale) / 2,
  };
};

export const ellipsePoints: EllipsePoints = (
  { center: [cx, cy], radius: [rx, ry], tilt },
  steps,
) => {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return Array.from({ length: steps }, (_, i): Point => {
    const a = (i / steps) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    // viewBox は y が下向きなので、上端を右へ倒すには (x, y) → (x cos − y sin, …) で回す
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
};

export const clipBelow: ClipBelow = (polygon, [[ax, ay], [bx, by]]) => {
  // 線 A→B に対する符号付きの距離。A が左・B が右なら、下側（y が大きい）で正になる
  const side = ([x, y]: Point) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  const out: Point[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    if (!q) return;
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return out;
};
