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

const GHOST_WORDS = ["WRITE", "THINK", "SHIP"];

/** 2560px 幅の画面でも1周が帯（画面幅の 120%）より長くなるよう、帯ごとの字の大きさから逆算した */
const GHOST_MIN_LENGTH = 40;
const TAGS_MIN_LENGTH = 110;
const TITLES_MIN_LENGTH = 130;

// ─── スタイル ────────────────────────────────────────────────────────────────

/** 帯とマスコットを同じ重なりの文脈で互い違いに並べる。hidden はスクロールコンテナを作るので clip */
const stageClass = css`
  position: relative;
  isolation: isolate;
  overflow: clip;
  /* MotionToggle が帯に重ならない余白 */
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

/** 墨の帯の手前、ライムの帯の奥 */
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

/** animation は components.css の .kinetic-band__track が持つ（hono/css に書くと一時停止に勝つ） */
const trackClass = css`
  display: flex;
  width: max-content;
`;

// ─── コンポーネント ──────────────────────────────────────────────────────────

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
      {/* 帯の中身はページ下にリンクとして全部あるので装飾として隠す */}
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
