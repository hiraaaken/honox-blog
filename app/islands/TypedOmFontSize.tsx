import { useEffect, useRef } from "hono/jsx";
import { formatUnitValue } from "@/lib/typed-om-demo";

// ─── 定数 ────────────────────────────────────────────────────────────────────

const INITIAL_SIZE = "2em";
const FACTOR = 1.5;

// ─── コンポーネント ──────────────────────────────────────────────────────────

/**
 * 記事「CSS Typed OM」のデモ。同じ font-size: 2em を、文字列と Typed OM でそれぞれ 1.5 倍する。
 *
 * デモは el.style と attributeStyleMap を直接書き換える。hono/jsx の状態を持たせると、
 * 再描画で style が書き戻されて結果が消えうるので、表示も ref で直接更新する。
 * スタイルは components.css（island に hono/css を持たせない。MotionToggle と同じ理由）。
 */
export const TypedOmFontSize = () => {
  const unsupportedRef = useRef<HTMLParagraphElement>(null);
  const stringTargetRef = useRef<HTMLDivElement>(null);
  const stringLogRef = useRef<HTMLDivElement>(null);
  const typedTargetRef = useRef<HTMLDivElement>(null);
  const typedLogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!("attributeStyleMap" in HTMLElement.prototype) && unsupportedRef.current) {
      unsupportedRef.current.hidden = false;
    }
  }, []);

  // 文字列の方法: parseFloat で数値だけ取り出し、単位は px と決め打ちして書き戻す
  const growWithString = (target: HTMLElement, log: HTMLElement) => {
    const before = target.style.fontSize;
    const size = parseFloat(before);
    target.style.fontSize = `${size * FACTOR}px`;
    log.textContent =
      `読んだ値: "${before}" → parseFloat: ${size}\n` + `書いた値: "${target.style.fontSize}"`;
  };

  // Typed OM の方法: CSSUnitValue のまま mul() で計算する
  const growWithTypedOM = (target: HTMLElement, log: HTMLElement) => {
    const before = target.attributeStyleMap.get("font-size");
    if (!(before instanceof CSSUnitValue)) return;
    const after = before.mul(FACTOR);
    target.attributeStyleMap.set("font-size", after);
    log.textContent =
      `読んだ値: ${formatUnitValue(before)}\n` +
      `書いた値: ${after instanceof CSSUnitValue ? formatUnitValue(after) : String(after)}`;
  };

  const onGrow = () => {
    const [stringTarget, stringLog] = [stringTargetRef.current, stringLogRef.current];
    const [typedTarget, typedLog] = [typedTargetRef.current, typedLogRef.current];
    if (!stringTarget || !stringLog || !typedTarget || !typedLog) return;
    growWithString(stringTarget, stringLog);
    if ("attributeStyleMap" in typedTarget) growWithTypedOM(typedTarget, typedLog);
  };

  const onReset = () => {
    for (const target of [stringTargetRef.current, typedTargetRef.current]) {
      if (target) target.style.fontSize = INITIAL_SIZE;
    }
    for (const log of [stringLogRef.current, typedLogRef.current]) {
      if (log) log.textContent = "";
    }
  };

  return (
    <div class="typed-om-demo" data-demo="typed-om-font-size">
      <p ref={unsupportedRef} class="typed-om-demo__unsupported" hidden>
        このブラウザは CSS Typed OM に対応していません。
      </p>
      <p class="typed-om-demo__lead">
        どちらも最初は <code>font-size: 2em</code>。ボタンを押すと 1.5 倍にします。
      </p>
      <div class="typed-om-demo__cases">
        <section class="typed-om-demo__case">
          <div class="typed-om-demo__case-title">文字列（el.style）</div>
          <div
            ref={stringTargetRef}
            class="typed-om-demo__target"
            style={`font-size: ${INITIAL_SIZE}`}
          >
            Aa
          </div>
          <div ref={stringLogRef} class="typed-om-demo__log" aria-live="polite"></div>
        </section>
        <section class="typed-om-demo__case">
          <div class="typed-om-demo__case-title">Typed OM（attributeStyleMap）</div>
          <div
            ref={typedTargetRef}
            class="typed-om-demo__target"
            style={`font-size: ${INITIAL_SIZE}`}
          >
            Aa
          </div>
          <div ref={typedLogRef} class="typed-om-demo__log" aria-live="polite"></div>
        </section>
      </div>
      <div class="typed-om-demo__buttons">
        <button type="button" class="typed-om-demo__button" onClick={onGrow}>
          1.5 倍にする
        </button>
        <button type="button" class="typed-om-demo__button" onClick={onReset}>
          2em に戻す
        </button>
      </div>
    </div>
  );
};
