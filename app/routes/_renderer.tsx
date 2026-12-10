import { jsxRenderer } from "hono/jsx-renderer";
import { Link, Script } from "honox/server";
import { Header } from "../components/Header";
import RssIcon from "@/components/ui/RssIcon";
import { css, Style } from "hono/css";
import { raw } from "hono/html";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { POST_TRANSITION_SCRIPT, RENDER_BLOCKING_EXPECT } from "@/lib/view-transition";
import {
  DEFAULT_DESCRIPTION,
  SITE_NAME,
  absoluteUrl,
  buildJsonLd,
  getSiteUrl,
  resolveOgImage,
  serializeJsonLd,
} from "@/lib/site";

const FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Jost:ital,wght@0,100..900;1,100..900&family=Noto+Sans+JP:wght@100..900&display=swap";

/**
 * 同一オリジンのページだけ。フィードやサイトマップは描く物が無い。
 * /lab/ は Worker が毎回描く実験ページ。先に裏で描くと、見せたい待ち時間が消える
 */
const SPECULATION_RULES = {
  prerender: [
    {
      where: {
        and: [
          { href_matches: "/*" },
          { not: { href_matches: "/*.xml" } },
          { not: { href_matches: "/lab/*" } },
        ],
      },
      eagerness: "moderate",
    },
  ],
};

const mainClass = css`
  display: grid;
  container-type: inline-size;
  gap: var(--spacing-lg);
`;

const footerClass = css`
  text-align: center;
  border-top: 2px solid var(--color-border);
  padding: var(--spacing-base);
  margin-top: auto;
  font-size: var(--text-body-sm);
  color: var(--color-muted);
  display: flex;
  justify-content: center;
  align-items: center;
  gap: var(--spacing-sm);
`;

const footerLinkClass = css`
  display: inline-flex;
  color: inherit;
  opacity: 0.6;
  transition: opacity var(--duration-base) var(--ease-standard);

  @media (hover: hover) {
    &:hover {
      opacity: 1;
    }
  }
`;

/** jsxRenderer に渡せるオプションのうち、ここで使うもの */
interface DocumentRendererOptions {
  /** Suspense を使うページ用。true にすると後から届く部分をストリーミングで送る */
  stream?: boolean;
}

/**
 * 全ページ共通の HTML。既定（このファイルの default）はストリーミングしない。
 * Suspense を使うページはルート側で `createDocumentRenderer({ stream: true })` を挟んで上書きする
 */
export const createDocumentRenderer = (options?: DocumentRendererOptions) =>
  jsxRenderer(({ children, title, description, path, type, image, publishedAt, updatedAt }, c) => {
    const currentPath = c.req.path;

    const pageTitle = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    const pageDescription = description || DEFAULT_DESCRIPTION;
    const canonicalUrl = absoluteUrl(c, path || currentPath);
    const ogType = type || "website";
    const ogImage = resolveOgImage(c, image);

    const jsonLd = buildJsonLd({
      type: ogType,
      path: path || currentPath,
      title,
      description: pageDescription,
      canonicalUrl,
      image: ogImage,
      siteUrl: getSiteUrl(c),
      publishedAt,
      updatedAt,
    });

    return (
      <html lang="ja">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          {/* data-theme を描画前に確定させる。同期でなければちらつく */}
          <script>{raw(THEME_INIT_SCRIPT)}</script>
          {/* 遷移の両端の記事にだけ view-transition-name を付ける。pagereveal に間に合うよう同期で */}
          <script>{raw(POST_TRANSITION_SCRIPT)}</script>
          {/* main を読み終えるまで最初の描画を待つ。JSX で書くと blocking が捨てられる */}
          {raw(RENDER_BLOCKING_EXPECT)}
          <link rel="icon" href="/icon.png" type="image/png" />
          <title>{pageTitle}</title>
          <meta name="description" content={pageDescription} />
          <link rel="canonical" href={canonicalUrl} />
          <link
            rel="alternate"
            type="application/rss+xml"
            title={`${SITE_NAME} RSS`}
            href={absoluteUrl(c, "/feed.xml")}
          />

          <meta property="og:site_name" content={SITE_NAME} />
          <meta property="og:title" content={pageTitle} />
          <meta property="og:description" content={pageDescription} />
          <meta property="og:type" content={ogType} />
          <meta property="og:url" content={canonicalUrl} />
          <meta property="og:image" content={ogImage} />
          <meta property="og:locale" content="ja_JP" />
          {publishedAt && <meta property="article:published_time" content={publishedAt} />}
          {updatedAt && <meta property="article:modified_time" content={updatedAt} />}

          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={pageTitle} />
          <meta name="twitter:description" content={pageDescription} />
          <meta name="twitter:image" content={ogImage} />
          {jsonLd && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
            />
          )}
          {/* CSS 内の @import だと index.css → Google の CSS → woff2 と直列になる。
              head に並べて index.css と並行に取りに行く */}
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
          <link rel="stylesheet" href={FONT_STYLESHEET} />
          <Link href="/app/styles/index.css" rel="stylesheet" />
          {/* リンクにホバー（タッチは押下）した時点で遷移先を裏で描いておく。
              遷移は描き終えたページへの切り替えだけになり、View Transition も待たない */}
          <script
            type="speculationrules"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(SPECULATION_RULES) }}
          />
          <Script src="/app/client.ts" async />
          <Style />
        </head>
        <body>
          <a href="#main-content" class="skip-link visually-hidden">
            本文へ移動
          </a>
          <Header currentPath={currentPath} />

          <main id="main-content" class={mainClass}>
            {children}
          </main>

          <footer class={footerClass}>
            <p>&copy; {new Date().getFullYear()} hiraaaken All rights reserved.</p>
            <a href="/feed.xml" class={footerLinkClass} aria-label="RSSフィード">
              <RssIcon size={18} />
            </a>
          </footer>
        </body>
      </html>
    );
  }, options);

export default createDocumentRenderer();
