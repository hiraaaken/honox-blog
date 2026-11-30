// ヒーローの 3D 背景のうち、three.js にも DOM にも触れない部分。
// 配置・動き・表示モードの判定はここに置き、単体テストで押さえる。

// ─── 型 ──────────────────────────────────────────────────────────────────────

/** 浮かべるモノの形。漫画の描き文字・効果記号から選んでいる */
export type SceneShape = "star" | "bolt" | "brackets" | "bubble" | "ring" | "gem" | "dot";

/** 塗り。値は components.css の --hero-scene-* が持つ（JS に色を書かない） */
export type SceneTone = "accent" | "paper" | "pop";

export interface SceneItem {
  shape: SceneShape;
  tone: SceneTone;
  /** 画面上の横位置。-1 が左端、1 が右端（その奥行きでの見え方で測る） */
  nx: number;
  /** 画面上の縦位置。-1 が下端、1 が上端 */
  ny: number;
  /** 奥行き。0 が基準面、負が奥 */
  z: number;
  /** 大きさ（ワールド単位） */
  size: number;
  /** 自転の速さ（rad/s） */
  spin: number;
  /** 上下に揺れる幅（ワールド単位） */
  bob: number;
  /** 揺れの位相（rad）。全部が揃って動くと機械的に見える */
  phase: number;
  /** これより縦長の画面では出さない。狭い画面で吹き出しに被るものを間引く */
  minAspect?: number;
}

export interface Viewport {
  /** 幅 / 高さ */
  aspect: number;
  /** 縦の視野角（度） */
  fov: number;
  cameraZ: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/**
 * animate: 動かす / static: 1 枚だけ描いて止める / off: three.js を読み込まない
 */
export type SceneMode = "animate" | "static" | "off";

export interface SceneEnvironment {
  /** WebGPU か WebGL2 が使える（WebGPURenderer はどちらでも描ける） */
  gpu: boolean;
  /** 通信量の節約（Save-Data）を求めている */
  saveData: boolean;
  /** prefers-reduced-motion: reduce */
  reducedMotion: boolean;
}

export type ResolveSceneMode = (env: SceneEnvironment) => SceneMode;
export type ToWorld = (item: Pick<SceneItem, "nx" | "ny" | "z">, view: Viewport) => Vec3;
export type SelectItems = (items: readonly SceneItem[], aspect: number) => SceneItem[];
/** 0→1 の進み具合を、少し行き過ぎて戻る「ポン」に写す */
export type PopIn = (t: number) => number;
/** 現在値を目標へ指数的に寄せる。フレームレートに依存しない */
export type Approach = (current: number, target: number, rate: number, dt: number) => number;

// ─── 実装 ────────────────────────────────────────────────────────────────────

export const resolveSceneMode: ResolveSceneMode = ({ gpu, saveData, reducedMotion }) => {
  if (!gpu || saveData) return "off";
  return reducedMotion ? "static" : "animate";
};

export const toWorld: ToWorld = ({ nx, ny, z }, { aspect, fov, cameraZ }) => {
  const halfHeight = (cameraZ - z) * Math.tan((fov * Math.PI) / 360);
  return { x: nx * halfHeight * aspect, y: ny * halfHeight, z };
};

export const selectItems: SelectItems = (items, aspect) =>
  items.filter((item) => item.minAspect === undefined || aspect >= item.minAspect);

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export const popIn: PopIn = (t) => {
  const p = clamp01(t);
  // easeOutBack。行き過ぎの量は 1.70158 が定番
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
};

export const approach: Approach = (current, target, rate, dt) =>
  target + (current - target) * Math.exp(-rate * dt);

/**
 * 吹き出し（右 2/3）とマスコット（左下）を避けて、左右の端に寄せてある。
 * 上端の 2 割ほどは固定ヘッダーの裏になるので ny は 0.45 まで、右下は
 * 「動きを止める」のスイッチがあるので空けておく。
 * 吹き出しは不透明なので、奥のものが少し隠れるのはむしろ奥行きになる。
 */
export const SCENE_ITEMS: readonly SceneItem[] = [
  {
    shape: "star",
    tone: "accent",
    nx: -0.85,
    ny: 0.35,
    z: -1,
    size: 0.9,
    spin: 0.6,
    bob: 0.18,
    phase: 0,
  },
  {
    shape: "brackets",
    tone: "paper",
    nx: 0.88,
    ny: 0.3,
    z: -0.5,
    size: 0.8,
    spin: 0.35,
    bob: 0.14,
    phase: 1.3,
  },
  {
    shape: "bolt",
    tone: "pop",
    nx: 0.92,
    ny: -0.35,
    z: 0,
    size: 0.75,
    spin: 0.5,
    bob: 0.2,
    phase: 2.1,
  },
  {
    shape: "ring",
    tone: "accent",
    nx: 0.2,
    ny: 0.45,
    z: -3,
    size: 0.8,
    spin: 0.4,
    bob: 0.12,
    phase: 0.7,
    minAspect: 1,
  },
  {
    shape: "bubble",
    tone: "paper",
    nx: -0.4,
    ny: 0.45,
    z: -2,
    size: 0.7,
    spin: 0.25,
    bob: 0.16,
    phase: 3.4,
    minAspect: 1,
  },
  {
    shape: "gem",
    tone: "pop",
    nx: -0.93,
    ny: -0.45,
    z: -2.5,
    size: 0.6,
    spin: 0.7,
    bob: 0.1,
    phase: 4.2,
  },
  {
    shape: "dot",
    tone: "accent",
    nx: 0.25,
    ny: -0.8,
    z: -4,
    size: 0.35,
    spin: 0,
    bob: 0.22,
    phase: 5,
  },
  {
    shape: "dot",
    tone: "pop",
    nx: -0.6,
    ny: 0.2,
    z: -5,
    size: 0.3,
    spin: 0,
    bob: 0.18,
    phase: 2.6,
    minAspect: 1,
  },
  {
    shape: "star",
    tone: "paper",
    nx: 0.62,
    ny: 0.05,
    z: -6,
    size: 0.5,
    spin: -0.5,
    bob: 0.1,
    phase: 1.9,
  },
];
