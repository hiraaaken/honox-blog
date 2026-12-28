/**
 * 記事のデモ（app/components/DemoSplit.tsx）の、プレビューとコードの切り替え。
 *
 * 中にデモの island が入るので、DemoSplit 自体は island にせず、document でまとめて受ける。
 * 見た目の出し分けは DemoSplit の CSS が data-open から引く。ここは属性を付け外しするだけ。
 */

/** 開いている（コードを見せている）印。figure に付ける */
export const DEMO_OPEN_ATTRIBUTE = "data-open";

/** プレビューの余白を押したか。デモの部品の操作と、文字の選択では切り替えない */
export type IsPreviewClick = (target: Pick<Element, "closest">, selectedText: string) => boolean;

/** クリックと Esc を受け始める */
export type SetupDemoSplit = (doc: Document) => void;

/** 広がり始める位置（ビューポート座標） */
type Point = { x: number; y: number };

const INTERACTIVE = "button, a, input, select, textarea, label, summary";
const COPY_FEEDBACK_MS = 1600;

export const isPreviewClick: IsPreviewClick = (target, selectedText) =>
  selectedText === "" &&
  target.closest(".demo-split__preview") !== null &&
  target.closest(INTERACTIVE) === null;

const setOpen = (demo: Element, open: boolean, from: Point) => {
  const code = demo.querySelector<HTMLElement>(".demo-split__code");
  if (!code) return;
  const box = code.getBoundingClientRect();
  code.style.setProperty("--reveal-x", `${from.x - box.left}px`);
  code.style.setProperty("--reveal-y", `${Math.max(0, from.y - box.top)}px`);
  demo.toggleAttribute(DEMO_OPEN_ATTRIBUTE, open);
};

const centerOf = (element: Element): Point => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

/** 選択してコピーする昔ながらの方法。使い終えたらフォーカスを元に戻す */
const copyBySelection = (text: string): boolean => {
  const focused = document.activeElement;
  const area = document.createElement("textarea");
  area.value = text;
  area.readOnly = true;
  // 16px 未満だと iOS がフォーカス時に画面を拡大する
  area.style.cssText = "position: fixed; inset: 0 auto auto 0; opacity: 0; font-size: 16px;";
  document.body.appendChild(area);
  area.focus({ preventScroll: true });
  area.select();
  const copied = document.execCommand("copy");
  area.remove();
  if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  return copied;
};

/**
 * navigator.clipboard は https か localhost でしか使えない。
 * 開発サーバーを IP アドレスで開いたときなどは、選択によるコピーに切り替える。
 */
const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyBySelection(text);
  }
};

const copyCode = async (demo: Element, button: Element) => {
  const tab = demo.querySelector<HTMLInputElement>(".demo-split__radio:checked")?.value;
  const code = demo.querySelector(`.demo-split__code code.language-${tab}`)?.textContent;
  const label = button.querySelector(".demo-split__copy-label");
  if (!code || !label) return;
  label.textContent = (await copyText(code)) ? "コピーしました" : "コピーできませんでした";
  setTimeout(() => {
    label.textContent = "コピー";
  }, COPY_FEEDBACK_MS);
};

export const setupDemoSplit: SetupDemoSplit = (doc) => {
  doc.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const demo = event.target.closest(".demo-split");
    if (!demo) return;

    const toggle = demo.querySelector<HTMLElement>(".demo-split__toggle");
    if (!toggle) return;
    if (toggle.contains(event.target)) {
      setOpen(demo, !demo.hasAttribute(DEMO_OPEN_ATTRIBUTE), centerOf(toggle));
      return;
    }

    const copy = event.target.closest(".demo-split__copy");
    if (copy) {
      void copyCode(demo, copy);
      return;
    }

    if (isPreviewClick(event.target, String(doc.getSelection() ?? ""))) {
      setOpen(demo, true, { x: event.clientX, y: event.clientY });
      // 押した場所は隠れるので、フォーカスを戻るボタンに移しておく（Esc も効く）
      toggle.focus({ preventScroll: true });
    }
  });

  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.isComposing || !(event.target instanceof Element)) return;
    const demo = event.target.closest(`.demo-split[${DEMO_OPEN_ATTRIBUTE}]`);
    const toggle = demo?.querySelector<HTMLElement>(".demo-split__toggle");
    if (!demo || !toggle) return;
    setOpen(demo, false, centerOf(toggle));
    toggle.focus({ preventScroll: true });
  });
};
