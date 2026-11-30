import { describe, expect, it } from "vite-plus/test";
import {
  SCENE_ITEMS,
  approach,
  popIn,
  resolveSceneMode,
  selectItems,
  toWorld,
  type SceneItem,
} from "./layout";

describe("resolveSceneMode", () => {
  const base = { gpu: true, saveData: false, reducedMotion: false };

  it("既定では動かす", () => {
    expect(resolveSceneMode(base)).toBe("animate");
  });

  it("動きを減らす設定なら 1 枚だけ描く", () => {
    expect(resolveSceneMode({ ...base, reducedMotion: true })).toBe("static");
  });

  it("WebGPU も WebGL2 も無い・通信を節約したいなら読み込まない", () => {
    expect(resolveSceneMode({ ...base, gpu: false })).toBe("off");
    expect(resolveSceneMode({ ...base, saveData: true, reducedMotion: true })).toBe("off");
  });
});

describe("toWorld", () => {
  const view = { aspect: 2, fov: 90, cameraZ: 10 };

  it("端の正規化座標は、その奥行きでの視錐台の端に来る", () => {
    // fov 90 なので半分の高さ = 距離
    const p = toWorld({ nx: 1, ny: 1, z: 0 }, view);
    expect(p.x).toBeCloseTo(20);
    expect(p.y).toBeCloseTo(10);
    expect(p.z).toBe(0);
  });

  it("奥にあるほど同じ正規化座標でも広く散る", () => {
    const near = toWorld({ nx: 1, ny: 0, z: 0 }, view);
    const far = toWorld({ nx: 1, ny: 0, z: -5 }, view);
    expect(far.x).toBeGreaterThan(near.x);
  });
});

describe("selectItems", () => {
  const item = (minAspect?: number): SceneItem => ({
    shape: "dot",
    tone: "accent",
    nx: 0,
    ny: 0,
    z: 0,
    size: 1,
    spin: 0,
    bob: 0,
    phase: 0,
    minAspect,
  });

  it("縦長の画面では minAspect 未満のものを間引く", () => {
    expect(selectItems([item(), item(1)], 0.6)).toHaveLength(1);
    expect(selectItems([item(), item(1)], 1.6)).toHaveLength(2);
  });

  it("狭い画面でも何かは残る", () => {
    expect(selectItems(SCENE_ITEMS, 0.5).length).toBeGreaterThan(0);
  });
});

describe("popIn", () => {
  it("0 で始まり 1 で終わる", () => {
    expect(popIn(0)).toBeCloseTo(0);
    expect(popIn(1)).toBeCloseTo(1);
  });

  it("途中で少し行き過ぎる", () => {
    expect(Math.max(...[0.6, 0.7, 0.8].map(popIn))).toBeGreaterThan(1);
  });

  it("範囲外は端に丸める", () => {
    expect(popIn(-1)).toBeCloseTo(0);
    expect(popIn(2)).toBeCloseTo(1);
  });
});

describe("approach", () => {
  it("目標へ近づくが行き過ぎない", () => {
    const next = approach(0, 1, 5, 0.016);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThan(1);
  });

  it("フレームを分けても同じ所に着く", () => {
    const once = approach(0, 1, 5, 0.032);
    const twice = approach(approach(0, 1, 5, 0.016), 1, 5, 0.016);
    expect(twice).toBeCloseTo(once);
  });
});
