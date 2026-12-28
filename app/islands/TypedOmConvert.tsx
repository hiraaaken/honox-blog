import { useEffect, useRef, useState } from "hono/jsx";
import {
  CONVERSION_CASES,
  conversionCode,
  formatError,
  formatUnitValue,
  type ConversionCase,
  type ConversionResult,
} from "@/lib/typed-om-demo";

// ─── ヘルパー ────────────────────────────────────────────────────────────────

type Factory = (value: number) => CSSUnitValue;

const convert = ({ factory, value, unit }: ConversionCase): ConversionResult => {
  try {
    const create = (CSS as unknown as Record<string, Factory>)[factory];
    return { ok: true, text: formatUnitValue(create(value).to(unit)) };
  } catch (error) {
    return { ok: false, text: formatError(error) };
  }
};

// ─── コンポーネント ──────────────────────────────────────────────────────────

/**
 * 記事「CSS Typed OM」のデモ。CSSNumericValue.to() で単位を変換し、成功とエラーを並べる。
 * 結果は閲覧者のブラウザで決まるので、サーバではコードの列だけを描き、結果はハイドレーション後に埋める。
 */
export const TypedOmConvert = () => {
  const unsupportedRef = useRef<HTMLParagraphElement>(null);
  // 結果のセルを入れる箱。最初の1回だけ作る（再描画はしない）
  const [resultCells] = useState<(HTMLTableCellElement | null)[]>(() => []);

  useEffect(() => {
    if (typeof CSSNumericValue === "undefined") {
      if (unsupportedRef.current) unsupportedRef.current.hidden = false;
      return;
    }
    CONVERSION_CASES.forEach((item, index) => {
      const cell = resultCells[index];
      if (!cell) return;
      const { ok, text } = convert(item);
      cell.textContent = ok ? text : `エラー: ${text}`;
      cell.dataset.result = ok ? "ok" : "error";
    });
  }, []);

  return (
    <div class="typed-om-demo" data-demo="typed-om-convert">
      <p ref={unsupportedRef} class="typed-om-demo__unsupported" hidden>
        このブラウザは CSS Typed OM に対応していません。
      </p>
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th scope="col">コード</th>
              <th scope="col">このブラウザでの結果</th>
            </tr>
          </thead>
          <tbody>
            {CONVERSION_CASES.map((item, index) => (
              <tr key={conversionCode(item)}>
                <td>
                  <code>{conversionCode(item)}</code>
                </td>
                <td
                  ref={(cell: HTMLTableCellElement | null) => {
                    resultCells[index] = cell;
                  }}
                >
                  …
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
