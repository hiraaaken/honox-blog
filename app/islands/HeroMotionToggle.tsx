import { useEffect, useRef } from "hono/jsx";

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** 「動きを止める」の保存先。値は "paused" のときだけ置く */
const STORAGE_KEY = "hero-motion";

/**
 * components.css の `:root:has(#hero-motion-toggle:checked)` がこの id を見て、
 * 帯とマスコットのアニメーションを止める。CSS だけで効くので、ハイドレーション前でも
 * JS が無くても止められる。この island が足すのは「次に来たときも止まっている」だけ
 */
const TOGGLE_ID = "hero-motion-toggle";

// ─── ヘルパー ────────────────────────────────────────────────────────────────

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
 * ヒーローの帯は 5 秒を超えて自動で流れ続けるので、止める手段を置く（WCAG 2.2.2）。
 *
 * スタイルは hono/css ではなく components.css の `.hero-motion*` に置く。
 * island に hono/css を持たせると、hono を上げたときに後ろの island が
 * `<honox-island>` で包まれなくなる（CLAUDE.md「依存の固定」）。
 */
export const HeroMotionToggle = () => {
  const toggleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const toggle = toggleRef.current;
    // ハイドレーション前に押されていたら、その意思を優先する
    if (toggle) toggle.checked = toggle.checked || readPaused();
  }, []);

  const onChange = (event: Event) => {
    writePaused((event.currentTarget as HTMLInputElement).checked);
  };

  return (
    <div class="hero-motion">
      <label class="hero-motion__label">
        <input
          ref={toggleRef}
          id={TOGGLE_ID}
          type="checkbox"
          class="hero-motion__input"
          onChange={onChange}
        />
        <span>動きを止める</span>
      </label>
    </div>
  );
};
