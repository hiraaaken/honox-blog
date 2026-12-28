import { useEffect, useRef, useState } from "hono/jsx";
import { formatError, formatKeywordValue, formatUnitValue } from "@/lib/typed-om-demo";

// ─── Types ───────────────────────────────────────────────────────────────────

type SampleKey = "percent" | "auto" | "em" | "transform";

type Sample = {
  key: SampleKey;
  /** 見本の要素に書く文字（どう指定したか） */
  label: string;
  /** 読むプロパティ */
  property: string;
};

// ─── 定数 ────────────────────────────────────────────────────────────────────

const SAMPLES: readonly Sample[] = [
  { key: "percent", label: "width: 50%", property: "width" },
  { key: "auto", label: "width: auto", property: "width" },
  { key: "em", label: "font-size: 2em", property: "font-size" },
  { key: "transform", label: "transform", property: "transform" },
];

const INITIAL_TRANSFORM = "translate(10px) rotate(45deg)";

// ─── ヘルパー ────────────────────────────────────────────────────────────────

/** Typed OM の値を、クラス名と中身がわかる文字列にする */
const describe = (value: CSSStyleValue | undefined): string => {
  if (value === undefined) return "undefined";
  if (value instanceof CSSUnitValue) return formatUnitValue(value);
  if (value instanceof CSSKeywordValue) return formatKeywordValue(value.value);
  if (value instanceof CSSTransformValue) {
    const items = [...value].map(
      (component) => `${component.constructor.name}(${component.toString()})`,
    );
    return `CSSTransformValue [${items.join(", ")}]`;
  }
  return `${value.constructor.name} "${value.toString()}"`;
};

// ─── コンポーネント ──────────────────────────────────────────────────────────

/**
 * 記事「CSS Typed OM」のデモ。同じ要素を getComputedStyle() と computedStyleMap() で読み比べ、
 * transform の回転だけを添字で差し替える。
 * 見本の style を直接書き換えるので、TypedOmFontSize と同じく状態は持たず ref で更新する。
 */
export const TypedOmComputed = () => {
  const unsupportedRef = useRef<HTMLParagraphElement>(null);
  // 要素の集まりを入れる箱。描画のたびに作り直さないよう、最初の1回だけ作る（再描画はしない）
  const [refs] = useState(() => ({
    samples: {} as Partial<Record<SampleKey, HTMLElement | null>>,
    legacy: {} as Partial<Record<SampleKey, HTMLTableCellElement | null>>,
    typed: {} as Partial<Record<SampleKey, HTMLTableCellElement | null>>,
  }));
  const swapLogRef = useRef<HTMLDivElement>(null);

  const render = () => {
    for (const { key, property } of SAMPLES) {
      const element = refs.samples[key];
      const legacy = refs.legacy[key];
      const typed = refs.typed[key];
      if (!element || !legacy || !typed) continue;
      legacy.textContent = `"${getComputedStyle(element).getPropertyValue(property)}"`;
      typed.textContent = describe(element.computedStyleMap().get(property));
    }
  };

  useEffect(() => {
    if (!("computedStyleMap" in Element.prototype)) {
      if (unsupportedRef.current) unsupportedRef.current.hidden = false;
      return;
    }
    render();
  }, []);

  // transform の回転だけを、添字で差し替える
  const onSwap = () => {
    const element = refs.samples.transform;
    const log = swapLogRef.current;
    if (!element || !log) return;
    try {
      const value = element.attributeStyleMap.get("transform");
      if (!(value instanceof CSSTransformValue))
        throw new TypeError("transform を読めませんでした");
      const before = describe(value);
      value[1] = new CSSRotate(CSS.deg(90));
      element.attributeStyleMap.set("transform", value);
      log.textContent =
        `前: ${before}\n` +
        `後: ${describe(element.attributeStyleMap.get("transform"))}\n` +
        `style 属性: ${element.getAttribute("style")}`;
    } catch (error) {
      log.textContent = formatError(error);
    }
    render();
  };

  const onReset = () => {
    const element = refs.samples.transform;
    if (element) element.style.transform = INITIAL_TRANSFORM;
    if (swapLogRef.current) swapLogRef.current.textContent = "";
    render();
  };

  return (
    <div class="typed-om-demo" data-demo="typed-om-computed">
      <p ref={unsupportedRef} class="typed-om-demo__unsupported" hidden>
        このブラウザは CSS Typed OM に対応していません。
      </p>
      <div class="typed-om-demo__samples">
        {SAMPLES.map(({ key, label }) => (
          <div
            key={key}
            ref={(element: HTMLElement | null) => {
              refs.samples[key] = element;
            }}
            class="typed-om-demo__sample"
            data-sample={key}
            style={key === "transform" ? `transform: ${INITIAL_TRANSFORM}` : undefined}
          >
            {label}
          </div>
        ))}
      </div>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th scope="col">指定</th>
              <th scope="col">getComputedStyle()</th>
              <th scope="col">computedStyleMap()</th>
            </tr>
          </thead>
          <tbody>
            {SAMPLES.map(({ key, label }) => (
              <tr key={key}>
                <th scope="row">
                  <code>{label}</code>
                </th>
                <td
                  ref={(cell: HTMLTableCellElement | null) => {
                    refs.legacy[key] = cell;
                  }}
                >
                  …
                </td>
                <td
                  ref={(cell: HTMLTableCellElement | null) => {
                    refs.typed[key] = cell;
                  }}
                >
                  …
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="typed-om-demo__lead">
        <code>transform: {INITIAL_TRANSFORM}</code> を読み、<code>t[1]</code> に 90deg
        の回転を代入して書き戻します。
      </p>
      <div class="typed-om-demo__buttons">
        <button type="button" class="typed-om-demo__button" onClick={onSwap}>
          回転を 90deg に差し替える
        </button>
        <button type="button" class="typed-om-demo__button" onClick={onReset}>
          元に戻す
        </button>
      </div>
      <div ref={swapLogRef} class="typed-om-demo__log" aria-live="polite"></div>
    </div>
  );
};
