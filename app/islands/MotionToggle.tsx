import { useEffect, useRef } from "hono/jsx";

// ─── 定数 ────────────────────────────────────────────────────────────────────

const STORAGE_KEY = "motion";
const PAUSED = "paused";

/** components.css の `:root:has(#motion-toggle:checked)` が見る */
const TOGGLE_ID = "motion-toggle";

// ─── ヘルパー ────────────────────────────────────────────────────────────────

const readPaused = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === PAUSED;
  } catch {
    return false;
  }
};

const writePaused = (paused: boolean) => {
  try {
    if (paused) localStorage.setItem(STORAGE_KEY, PAUSED);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ストレージが使えなくても、このページ内では止まる
  }
};

// ─── コンポーネント ──────────────────────────────────────────────────────────

/**
 * 自動で流れ続ける動きを止める手段（WCAG 2.2.2）。止めるのは CSS で、island は保存だけ足す。
 * island に hono/css を持たせると後ろの island が包まれなくなるので、スタイルは components.css。
 */
export const MotionToggle = () => {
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
    <div class="motion-toggle">
      <label class="motion-toggle__button">
        <input
          ref={toggleRef}
          id={TOGGLE_ID}
          type="checkbox"
          class="motion-toggle__input"
          onChange={onChange}
        />
        {/* 止まっているかはチェックの状態が伝える。名前は押したときの動作で固定する */}
        <span class="visually-hidden">アニメーションを一時停止</span>
        <svg
          class="motion-toggle__icon motion-toggle__icon--pause"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path d="M5 3.5v9M11 3.5v9" />
        </svg>
        <svg
          class="motion-toggle__icon motion-toggle__icon--play"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path d="M5.5 3.5 12 8l-6.5 4.5z" />
        </svg>
      </label>
    </div>
  );
};
