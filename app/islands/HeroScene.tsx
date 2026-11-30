import { useEffect, useRef } from "hono/jsx";
import { resolveSceneMode } from "@/lib/hero-scene/layout";
import type { HeroSceneHandle } from "@/lib/hero-scene/scene";

// ─── 型 ──────────────────────────────────────────────────────────────────────

type NavigatorWithConnection = Navigator & { connection?: { saveData?: boolean } };

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** 「動きを止める」の保存先。値は "paused" のときだけ置く */
const STORAGE_KEY = "hero-motion";

/**
 * CSS の `:root:has(#hero-motion-toggle:checked)` がこの id を見て、マスコットなどの
 * CSS アニメーションを止める。ハイドレーション前（JS が無くても）チェックボックスは効く
 */
const TOGGLE_ID = "hero-motion-toggle";

// ─── ヘルパー ────────────────────────────────────────────────────────────────

/**
 * three.js はブラウザでしか使わない。SSR のビルドで import() を残すと、
 * Worker のバンドルにも three.js が丸ごと入るので、定数で落とさせる
 */
const loadScene = import.meta.env.SSR ? null : () => import("@/lib/hero-scene/scene");

type NavigatorWithGpu = Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };

const hasWebGL2 = (): boolean => {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
};

/**
 * WebGPURenderer は WebGPU が無ければ WebGL2 で描くので、どちらかがあれば読み込む。
 * navigator.gpu があってもアダプタが取れないことがある（GPU が無効・ブロックリスト入り）。
 * そこで WebGL2 も無いなら描けないので、three.js を読みに行く前にアダプタまで確かめる
 */
const detectGpu = async (): Promise<boolean> => {
  const { gpu } = navigator as NavigatorWithGpu;
  if (gpu) {
    try {
      if (await gpu.requestAdapter()) return true;
    } catch {
      // 取れなければ WebGL2 を見る
    }
  }
  return hasWebGL2();
};

const readPaused = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "paused";
  } catch {
    return false;
  }
};

const writePaused = (paused: boolean) => {
  try {
    if (paused) localStorage.setItem(STORAGE_KEY, "paused");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ストレージが使えなくても、このページ内では止まる
  }
};

// ─── コンポーネント ──────────────────────────────────────────────────────────

/**
 * ヒーローの 3D（背後の飾りとマスコット）と、動きを止めるスイッチ。
 *
 * 飾りは純粋に装飾なので aria-hidden にし、フォーカスも受けない。
 * マスコットも 3D で描き、描けたら SVG を見た目だけ隠す（読み上げの名前は SVG が持ち続ける）。
 * three.js は動的 import で別チャンクにしてあり、WebGPU も WebGL2 も無い・Save-Data のときは
 * 読み込まない（サーバで描くコマ割りと SVG のマスコットが残る）。
 *
 * 5 秒を超えて自動で動き続けるので、止める手段を必ず置く（WCAG 2.2.2）。
 * スタイルは hono/css ではなく components.css に置く（CLAUDE.md「依存の固定」の理由で、
 * island に hono/css を持たせると後ろの island が包まれなくなる）。
 */
export const HeroScene = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toggleRef = useRef<HTMLInputElement>(null);
  const handleRef = useRef<HeroSceneHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const toggle = toggleRef.current;
    if (!canvas || !toggle) return;

    // ハイドレーション前に押されていたら、その意思を優先する
    toggle.checked = toggle.checked || readPaused();

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    // 差し替えるマスコットの穴。同じ舞台（.hero-stage）の中から探し、位置と大きさを採る
    const mascot = canvas.closest(".hero-stage")?.querySelector(".hero-mascot__hole") ?? null;

    let disposed = false;
    detectGpu()
      .then((gpu) => {
        const mode = resolveSceneMode({
          gpu,
          saveData: (navigator as NavigatorWithConnection).connection?.saveData === true,
          reducedMotion: reduce.matches,
        });
        if (disposed || mode === "off" || !loadScene) return null;
        return loadScene().then(({ mountHeroScene }) =>
          mountHeroScene(canvas, { mode, paused: toggle.checked, mascot }),
        );
      })
      .then((handle) => {
        if (!handle) return;
        if (disposed) {
          handle.dispose();
          return;
        }
        handleRef.current = handle;
        canvas.dataset.backend = handle.backend;
        // CSS がこれを見て SVG のマスコットを隠す（components.css）
        if (handle.hasMascot) canvas.dataset.mascot = "";
        canvas.dataset.ready = "";
      })
      .catch((error: unknown) => {
        // 3D が出ないだけで、ページは読める（コマ割りと SVG のマスコットが残る）
        console.error("ヒーローの 3D を表示できませんでした", error);
      });

    // 途中で「動きを減らす」に切り替えた人にも従う
    const onReduceChange = () => handleRef.current?.setPaused(toggle.checked || reduce.matches);
    reduce.addEventListener("change", onReduceChange);

    return () => {
      disposed = true;
      reduce.removeEventListener("change", onReduceChange);
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, []);

  const onChange = (event: Event) => {
    const paused = (event.currentTarget as HTMLInputElement).checked;
    writePaused(paused);
    handleRef.current?.setPaused(paused);
  };

  return (
    <div class="hero-scene-island">
      <div class="hero-scene" aria-hidden="true">
        <canvas ref={canvasRef} class="hero-scene__canvas" />
      </div>
      {/* 見た目はアイコンだけ。名前は aria-label で渡し、title でポインタにも示す
          （隠したテキストを中に置くと、名前とは別にもう一度読み上げられる）。
          押すと一時停止 ⇄ 再生のアイコンが入れ替わる（components.css） */}
      <div class="hero-motion">
        <label class="hero-motion__label" title="動きを止める">
          <input
            ref={toggleRef}
            id={TOGGLE_ID}
            type="checkbox"
            class="hero-motion__input visually-hidden"
            aria-label="動きを止める"
            onChange={onChange}
          />
          <svg class="hero-motion__icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <g class="hero-motion__pause">
              <rect x="3.5" y="3" width="3" height="10" rx="0.75" />
              <rect x="9.5" y="3" width="3" height="10" rx="0.75" />
            </g>
            <path
              class="hero-motion__play"
              d="M5 2.8v10.4a.6.6 0 0 0 .9.5l8-5.2a.6.6 0 0 0 0-1L5.9 2.3a.6.6 0 0 0-.9.5z"
            />
          </svg>
        </label>
      </div>
    </div>
  );
};
