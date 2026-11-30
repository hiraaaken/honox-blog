import { describe, expect, it } from "vite-plus/test";
import {
  BLINK_DURATION,
  BLINK_PERIOD,
  BREATH_PERIOD,
  LOOK_KEYS,
  LOOK_PERIOD,
  EYES,
  HEAD,
  HOLE,
  RIM_HANDS,
  MASCOT_VIEWBOX,
  blink,
  breath,
  clipBelow,
  ellipsePoints,
  fitViewBox,
  lookAround,
} from "./mascot";

describe("lookAround", () => {
  it("周期の前半は正面を見ている", () => {
    for (const t of [0, 1, 2, 3, 3.5]) expect(lookAround(t)).toBe(0);
  });

  it("左を見て、右を見て、正面に戻る", () => {
    expect(lookAround(4.5)).toBe(-1);
    expect(lookAround(6.3)).toBe(1);
    expect(lookAround(7.7)).toBe(0);
  });

  it("首を振る途中は区切りの値の間にあり、飛ばない", () => {
    // 一番速いのは左 → 右（0.7 秒で 2）。easeInOut の最大の傾きは 2 / 0.7 × 2 ≒ 5.7 /秒
    const step = 0.02;
    for (let t = 0; t < LOOK_PERIOD; t += step) {
      const v = lookAround(t);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(lookAround(t + step) - v)).toBeLessThan(5.8 * step);
    }
  });

  it("周期で繰り返し、負の時刻でも同じ形になる", () => {
    expect(lookAround(4.5 + LOOK_PERIOD * 3)).toBe(-1);
    expect(lookAround(4.5 - LOOK_PERIOD)).toBe(-1);
  });

  it("区切りは時刻の順に並び、周期の端で正面を向く", () => {
    const ats = LOOK_KEYS.map((k) => k.at);
    expect(ats).toEqual([...ats].sort((a, b) => a - b));
    expect(LOOK_KEYS[0]).toEqual({ at: 0, look: 0 });
    expect(LOOK_KEYS.at(-1)).toEqual({ at: LOOK_PERIOD, look: 0 });
  });
});

describe("blink", () => {
  it("ほとんどの時間は開いている", () => {
    expect(blink(0)).toBe(1);
    expect(blink(BLINK_PERIOD - BLINK_DURATION - 0.01)).toBe(1);
  });

  it("周期の終わりの一瞬だけ、CSS と同じ 0.1 まで閉じる", () => {
    expect(blink(BLINK_PERIOD - BLINK_DURATION / 2)).toBeCloseTo(0.1);
  });
});

describe("breath", () => {
  it("周期の始まりは素の大きさ", () => {
    const [x, y] = breath(0);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(1);
  });

  it("半周期で CSS の mascot-breath（1.02 0.975）になる", () => {
    const [x, y] = breath(BREATH_PERIOD / 2);
    expect(x).toBeCloseTo(1.02);
    expect(y).toBeCloseTo(0.975);
  });
});

describe("fitViewBox", () => {
  it("縦長の箱では幅に合わせ、縦の余りを上下に振り分ける", () => {
    const fit = fitViewBox({ left: 10, top: 20, width: 203, height: 300 }, MASCOT_VIEWBOX);
    expect(fit.scale).toBeCloseTo(1);
    expect(fit.x0).toBeCloseTo(10);
    expect(fit.y0).toBeCloseTo(20 + 50);
  });

  it("横長の箱では高さに合わせ、横の余りを左右に振り分ける（MascotIcon の 203x150）", () => {
    const fit = fitViewBox({ left: 0, top: 0, width: 203, height: 150 }, MASCOT_VIEWBOX);
    expect(fit.scale).toBeCloseTo(0.75);
    expect(fit.x0).toBeCloseTo((203 - 203 * 0.75) / 2);
    expect(fit.y0).toBeCloseTo(0);
  });
});

describe("ellipsePoints", () => {
  it("傾けなければ、半径どおりの幅と高さになる", () => {
    const pts = ellipsePoints({ center: [10, 20], radius: [3, 5], tilt: 0 }, 64);
    const xs = pts.map(([x]) => x);
    const ys = pts.map(([, y]) => y);
    expect(Math.min(...xs)).toBeCloseTo(7);
    expect(Math.max(...xs)).toBeCloseTo(13);
    expect(Math.min(...ys)).toBeCloseTo(15, 1);
    expect(Math.max(...ys)).toBeCloseTo(25, 1);
  });

  it("正の傾きで上端が右へ倒れる", () => {
    const pts = ellipsePoints({ center: [0, 0], radius: [1, 10], tilt: 0.3 }, 64);
    const top = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
    expect(top[0]).toBeGreaterThan(0);
  });
});

describe("clipBelow", () => {
  const square = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ] as const;

  it("水平な線で切ると、線より下だけが残る", () => {
    const out = clipBelow(square, [
      [0, 4],
      [10, 4],
    ]);
    expect(Math.min(...out.map(([, y]) => y))).toBeCloseTo(4);
    expect(Math.max(...out.map(([, y]) => y))).toBeCloseTo(10);
    expect(out).toHaveLength(4);
  });

  it("線より上に全部あれば何も残らない", () => {
    expect(
      clipBelow(square, [
        [0, 20],
        [10, 20],
      ]),
    ).toEqual([]);
  });
});

describe("EYES", () => {
  it("まぶたで切った目は、上が欠けて下が残る（SVG の眠そうな目）", () => {
    for (const eye of EYES) {
      const full = ellipsePoints(eye, 48);
      const cut = clipBelow(full, eye.lid);
      const top = (pts: readonly (readonly [number, number])[]) =>
        Math.min(...pts.map(([, y]) => y));
      const bottom = (pts: readonly (readonly [number, number])[]) =>
        Math.max(...pts.map(([, y]) => y));
      expect(cut.length).toBeGreaterThan(3);
      expect(top(cut)).toBeGreaterThan(top(full) + 5);
      expect(bottom(cut)).toBeCloseTo(bottom(full));
    }
  });

  it("目は頭の球の正面に収まっている", () => {
    const [hx, hy] = HEAD.center;
    for (const {
      center: [x, y],
      radius: [, ry],
    } of EYES) {
      expect(Math.hypot(x - hx, y - hy) + ry).toBeLessThan(HEAD.radius);
    }
  });
});

describe("HOLE", () => {
  it("正方形の箱に収めた viewBox の内接円と一致する", () => {
    const side = 240;
    const fit = fitViewBox({ left: 0, top: 0, width: side, height: side }, MASCOT_VIEWBOX);
    const [cx, cy] = HOLE.center;
    expect(fit.x0 + cx * fit.scale).toBeCloseTo(side / 2);
    expect(fit.y0 + cy * fit.scale).toBeCloseTo(side / 2);
    expect(HOLE.radius * fit.scale).toBeCloseTo(side / 2);
  });

  it("頭はまるごと穴の中にあり、胴の裾は穴で切れる（About のアイコンの構図）", () => {
    const [hx, hy] = HOLE.center;
    const dist = ([x, y]: readonly [number, number]) => Math.hypot(x - hx, y - hy);
    expect(dist(HEAD.center) + HEAD.radius).toBeLessThan(HOLE.radius);
    // 胴の裾の両端（viewBox の (9, 200) と (201, 200)）は穴の外
    expect(dist([9, 200])).toBeGreaterThan(HOLE.radius);
    expect(dist([201, 200])).toBeGreaterThan(HOLE.radius);
  });

  it("両手は穴の縁の上に掛かっている", () => {
    for (const p of [RIM_HANDS.elbow, RIM_HANDS.grip]) {
      const [x, y] = p;
      expect(Math.hypot(x - HOLE.center[0], y - HOLE.center[1])).toBeCloseTo(HOLE.radius, -1);
      expect(y).toBeGreaterThan(HOLE.center[1]);
    }
  });
});
