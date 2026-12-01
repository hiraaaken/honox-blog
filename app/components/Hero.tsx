import { css, cx } from "hono/css";
import { MascotIcon } from "@/components/ui/MascotIcon";
import { MotionToggle } from "@/islands/MotionToggle";
import { buildMarquee, marqueeDuration } from "@/lib/hero-marquee";

// ─── 型 ──────────────────────────────────────────────────────────────────────

export interface HeroProps {
  /** 墨の帯に流すタグ名（多い順） */
  tags: readonly string[];
  /** ライムの帯に流す新着記事のタイトル（新しい順） */
  titles: readonly string[];
}

type BandDirection = "left" | "right";

interface BandProps {
  text: string;
  direction: BandDirection;
  /** 1 秒に流れる文字数。奥の帯ほど遅くして奥行きを出す */
  charsPerSecond: number;
  bandClass: ReturnType<typeof css>;
}

// ─── 定数 ────────────────────────────────────────────────────────────────────

/**
 * 1周の最低文字数。帯は画面幅の 120% あり、2560px 幅の画面でも1周が帯より長くなるよう
 * 帯ごとの字の大きさから逆算してある（短いと2周目の手前で地が見える）
 */
const GHOST_WORDS = ["WRITE", "THINK", "SHIP"];
const GHOST_MIN_LENGTH = 40;
const TAGS_MIN_LENGTH = 110;
const TITLES_MIN_LENGTH = 130;

// ─── スタイル ────────────────────────────────────────────────────────────────

/**
 * ヒーロー全体の舞台。isolation で重なりをここに閉じ込め、帯とマスコットを
 * 同じ重なりの文脈で互い違いに並べる（中の箱には z-index を付けない）。
 * はみ出しは clip で封じる（hidden はスクロールコンテナを作る。design-system.md）
 */
const stageClass = css`
  position: relative;
  isolation: isolate;
  overflow: clip;
  /* 右下の一時停止ボタン（MotionToggle）が帯に重ならない余白 */
  padding-bottom: var(--spacing-lg);
`;

const innerClass = css`
  max-width: var(--content-max-width);
  margin-inline: auto;
  padding: var(--hero-padding-top) clamp(1rem, 5vw, 2rem) 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: var(--spacing-lg);

  @container (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--spacing-sm);
  }
`;

const copyClass = css`
  position: relative;
  z-index: 5;
  align-self: start;
`;

const titleClass = css`
  display: flex;
  flex-direction: column;
  margin: 0;
  font-size: var(--hero-title-font-size);
  font-weight: 900;
  letter-spacing: var(--hero-letter-spacing);
  line-height: var(--hero-line-height);

  em {
    font-weight: 800;
  }
`;

const descriptionClass = css`
  max-width: 32rem;
  margin: var(--spacing-lg) 0 0;
  font-size: var(--hero-description-font-size);
  line-height: 1.6;
  color: var(--ink-muted);
`;

/** マスコットは墨の帯の手前、ライムの帯の奥。足元を帯の舞台へ沈める */
const mascotClass = css`
  position: relative;
  z-index: 2;
  margin-bottom: calc(var(--hero-band-zone) * -0.66);

  > svg {
    display: block;
    width: var(--hero-mascot-size);
    height: auto;
    aspect-ratio: 203 / 150;
  }

  @container (max-width: 720px) {
    justify-self: end;
  }
`;

const bandZoneClass = css`
  position: relative;
  height: var(--hero-band-zone);
  pointer-events: none;
`;

const bandBaseClass = css`
  position: absolute;
  inset-inline: -10%;
  overflow: clip;
  font-weight: 900;
  line-height: 1.1;
  white-space: nowrap;
`;

const ghostBandClass = css`
  ${bandBaseClass}
  z-index: 0;
  top: 0;
  rotate: -1deg;
  font-size: var(--hero-band-text-xl);
  line-height: 1;
  color: transparent;
  -webkit-text-stroke: 1.5px var(--kinetic-band-ghost);
`;

const inkBandClass = css`
  ${bandBaseClass}
  z-index: 1;
  top: 28%;
  rotate: 3deg;
  padding-block: var(--spacing-sm);
  border-block: var(--border-width-thick) solid var(--kinetic-band-border);
  background-color: var(--kinetic-band-ink-bg);
  font-size: var(--hero-band-text-lg);
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: transparent;
  -webkit-text-stroke: 1.5px var(--kinetic-band-ink-fg);
`;

const accentBandClass = css`
  ${bandBaseClass}
  z-index: 3;
  top: 58%;
  rotate: -2.5deg;
  padding-block: var(--spacing-xs);
  border-block: 3px solid var(--kinetic-band-border);
  background-color: var(--kinetic-band-accent-bg);
  color: var(--kinetic-band-accent-fg);
  font-size: var(--hero-band-text-md);
  letter-spacing: 0.03em;
`;

/** 流す指定（animation）は components.css の .kinetic-band__track が持つ。理由はそちら */
const trackClass = css`
  display: flex;
  width: max-content;
`;

// ─── コンポーネント ──────────────────────────────────────────────────────────

/** 同じ1周を2つ並べ、半分送って継ぎ目なく巡回させる */
const Band = ({ text, direction, charsPerSecond, bandClass }: BandProps) => (
  <div class={bandClass}>
    <div
      class={cx("kinetic-band__track", trackClass)}
      data-direction={direction}
      style={`--kinetic-band-duration: ${marqueeDuration(text, charsPerSecond)}s`}
    >
      <span>{text}</span>
      <span>{text}</span>
    </div>
  </div>
);

/**
 * ホームのヒーロー。大きな見出しの下を、斜めの帯が逆向きに流れる。
 *
 * 帯の中身（タグと新着記事）はページの下にリンクとして全部あるので、帯は装飾として
 * aria-hidden にする。流れ続けるので一時停止ボタンを置く（WCAG 2.2.2）。
 * 動きを減らす設定では、帯は止まったまま描かれ、スイッチは出ない。
 */
export const Hero = ({ tags, titles }: HeroProps) => {
  const ghost = buildMarquee(GHOST_WORDS, { separator: " / ", minLength: GHOST_MIN_LENGTH });
  const tagText = buildMarquee(tags, { separator: " / ", minLength: TAGS_MIN_LENGTH });
  const titleText = buildMarquee(titles.length > 0 ? ["NEW POST", ...titles] : [], {
    separator: " — ",
    minLength: TITLES_MIN_LENGTH,
  });

  return (
    <div class={stageClass}>
      <section class={innerClass}>
        <div class={copyClass}>
          <h1 class={titleClass}>
            <span>Hello,</span>
            <span>
              <em>I'm</em> Hiraaaken.
            </span>
          </h1>
          <p class={descriptionClass}>
            I'm a software engineer. <br />
            I write about programming, technology, and my thoughts.
          </p>
        </div>
        <div class={mascotClass}>
          <MascotIcon />
        </div>
      </section>
      <div class={bandZoneClass} aria-hidden="true">
        <Band text={ghost} direction="left" charsPerSecond={0.6} bandClass={ghostBandClass} />
        {tagText && (
          <Band text={tagText} direction="right" charsPerSecond={1.5} bandClass={inkBandClass} />
        )}
        {titleText && (
          <Band text={titleText} direction="left" charsPerSecond={2} bandClass={accentBandClass} />
        )}
      </div>
      <MotionToggle />
    </div>
  );
};
