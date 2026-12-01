import { useEffect, useRef } from "hono/jsx";

// ─── 定数 ────────────────────────────────────────────────────────────────────

/** 一時停止の保存先。値は "paused" のときだけ置く */
const STORAGE_KEY = "motion";

/**
 * components.css の `:root:has(#motion-toggle:checked)` がこの id を見て、
 * 帯とマスコットのアニメーションを止める。CSS だけで効くので、ハイドレーション前でも
 * JS が無くても止められる。この island が足すのは「次に来たときも止まっている」だけ
 */
const TOGGLE_ID = "motion-toggle";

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
 * 見た目は小さな一時停止ボタン（⏸ / 押すと ▶）。中身はチェックボックスなので、
 * JS が無くても CSS の :has() で止まる。
 *
 * スタイルは hono/css ではなく components.css の `.motion-toggle*` に置く。
 * island に hono/css を持たせると、hono を上げたときに後ろの island が
 * `<honox-island>` で包まれなくなる（CLAUDE.md「依存の固定」）。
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
