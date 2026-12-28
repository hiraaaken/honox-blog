import { createRoute } from "honox/factory";
import { ssgParams } from "hono/ssg";
import { getPosts } from "../../lib/post";
import { getPostBySlug, getAdjacentPosts } from "../../lib/post";
import { Tag } from "../../components/Tag";
import { TableOfContents, MobileTOC } from "../../components/TableOfContents";
import { PostDate } from "../../components/PostDate";
import { CodePen } from "@/components/CodePen";
import { css } from "hono/css";
import { withPhraseBreaks } from "@/lib/phrase-break";
import { POST_TRANSITION_ATTRIBUTE } from "@/lib/view-transition";

/** 記事の MDX で import 無しに使えるコンポーネント */
const mdxComponents = { CodePen };

const postLayout = css`
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 8rem var(--spacing-lg) 2rem;
  box-sizing: border-box;
  width: 100%;

  @media (max-width: 768px) {
    padding: 6rem var(--spacing-sm) 2rem;
    max-width: 100vw;
    overflow-x: clip;
  }
`;

const contentArea = css`
  &:has(nav[aria-label="Table of Contents"]) {
    display: grid;
    grid-template-columns: 1fr 220px;
    gap: var(--spacing-lg);

    @media (max-width: 1024px) {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }
`;

const postArticle = css`
  min-width: 0;
  box-sizing: border-box;
`;

const postHeader = css`
  margin-bottom: var(--spacing-xl);

  > .title {
    font-size: var(--text-responsive-title);
    font-weight: var(--font-bold);
    color: var(--post-title-color);
    margin-bottom: var(--spacing-sm);
    line-height: 1.2;
    /* 折ってよい場所は withPhraseBreaks が決める。1行に収まらない語だけ途中で折る */
    word-break: keep-all;
    overflow-wrap: anywhere;
    /* 行頭の「 が字下げに見えないよう、約物の余白を詰める */
    font-feature-settings: "palt";
    text-shadow: var(--text-outline);

    @media (max-width: 768px) {
      font-size: var(--text-responsive-title-mobile);
      line-height: 1.4;
    }
  }

  > .description {
    font-size: var(--text-body);
    color: var(--color-muted);
    margin-bottom: var(--spacing-md);
    line-height: 1.6;
  }

  .meta {
    font-size: var(--text-sm);
    color: var(--color-muted-light);
    margin-bottom: var(--spacing-base);
  }

  .tags {
    margin-top: var(--spacing-md);
    display: flex;
    flex-wrap: wrap;
    gap: var(--spacing-sm);
  }
`;

const postContent = css`
  color: var(--color-foreground);
  font-family: var(--font-article);
  font-size: var(--text-article-body);
  line-height: 1.6;
  text-autospace: normal;
  /* body の auto-phrase は文節でしか折らず、本文では行末が大きく空く。見出しだけ戻す */
  word-break: normal;
  word-wrap: break-word;
  overflow-wrap: break-word;
  box-sizing: border-box;
  background-color: var(--color-card-background);
  border: var(--card-border);
  border-radius: var(--round-md);
  padding: var(--spacing-xl);

  @media (max-width: 768px) {
    padding: var(--spacing-lg) var(--spacing-md);
  }

  @media (max-width: 480px) {
    border: var(--card-border);
    border-radius: var(--round-md);
    padding: var(--spacing-sm);
  }

  h1,
  h2,
  h3,
  h4,
  h5,
  h6 {
    margin-top: var(--spacing-xl);
    margin-bottom: var(--spacing-md);
    font-weight: var(--font-bold);
    color: var(--color-foreground);
    line-height: 1.3;
    word-wrap: break-word;
    word-break: auto-phrase;
    scroll-margin-top: 6rem;

    &:first-child {
      margin-top: 0;
    }

    @media (max-width: 768px) {
      margin-top: var(--spacing-lg);
      margin-bottom: var(--spacing-base);
      scroll-margin-top: 5rem;
    }
  }

  :is(h1, h2, h3, h4, h5, h6) .heading-link {
    color: inherit;
    text-decoration: none;
    border: none;
    border-bottom: none;
    transition: color var(--duration-base);
    position: relative;

    @media (hover: hover) {
      &:hover {
        text-decoration: underline;

        &::before,
        &::after {
          position: absolute;
          font-weight: normal;
          color: inherit;
        }

        /* 768px以上の場合：左に表示 */
        @container style(--inline-size-md: var(--window-md)) {
          &::before {
            content: "#";
            left: -0.8em;
          }
          &::after {
            content: none;
          }
        }

        /* 768px未満の場合：右に表示 */
        @container style(--inline-size-md: 100vi) {
          &::before {
            content: none;
          }
          &::after {
            content: "#";
            right: -0.8em;
          }
        }
      }
    }
  }

  h1 {
    font-size: var(--text-article-h1);
  }
  h2 {
    font-size: var(--text-article-h2);
    padding-bottom: var(--heading-h2-padding-bottom);
    border-bottom: var(--heading-border-width) solid var(--color-heading-border);
  }
  h3 {
    font-size: var(--text-article-h3);
  }
  h4 {
    font-size: var(--text-article-h4);
  }

  p {
    margin-bottom: var(--spacing-lg);
  }

  a {
    color: var(--link);
    text-decoration: underline;
    transition: color var(--duration-base);

    @media (hover: hover) {
      &:hover {
        text-decoration: none;
      }
    }
  }

  ul,
  ol {
    margin-bottom: var(--spacing-lg);
    padding-left: var(--spacing-lg);

    @media (max-width: 480px) {
      padding-left: var(--spacing-md-lg);
    }
  }

  blockquote {
    border-left: 4px solid var(--color-primary);
    padding: var(--blockquote-padding-y) var(--blockquote-padding-y) var(--blockquote-padding-y)
      var(--blockquote-padding-x);
    margin: var(--spacing-xl) 0;
    font-style: italic;
    background: var(--color-blockquote-bg);
    border-radius: 0 var(--round-md) var(--round-md) 0;
    color: var(--color-blockquote-fg);

    @media (max-width: 480px) {
      padding-left: var(--blockquote-padding-x-mobile);
      margin: var(--spacing-lg) 0;
    }
  }

  code {
    background: var(--color-code-inline-bg);
    color: var(--color-code-inline-fg);
    padding: var(--code-inline-padding);
    border-radius: 0.25em;
    font-size: 0.85em;
    font-family: "JetBrains Mono", "Fira Code", Consolas, monospace;
    text-autospace: no-autospace;
  }

  pre {
    background: var(--color-code-block-bg);
    padding: var(--code-block-padding);
    border-radius: var(--round-md);
    overflow-x: auto;
    margin: var(--spacing-xl) 0;
    border: 1px solid var(--color-border);
    line-height: 1.6;
    font-size: var(--text-code);
    max-width: 100%;
    box-sizing: border-box;

    @media (max-width: 480px) {
      padding: var(--code-block-padding-mobile);
      margin: var(--spacing-lg) 0;
      border-radius: var(--round-sm);
    }
  }

  pre code {
    background: transparent !important;
    padding: 0;
    border: none;
    color: inherit;
    font-family: "JetBrains Mono", "Fira Code", Consolas, monospace;
    font-size: inherit;
    line-height: inherit;
  }

  img {
    max-width: 100%;
    height: auto;
    border-radius: var(--round-md);
    margin: var(--spacing-lg) 0;
    box-shadow: 0 4px 12px light-dark(var(--color-shadow-light), var(--color-shadow-dark));
  }

  .table-wrapper {
    overflow-x: auto;
    margin: var(--spacing-lg) 0;
    border-radius: var(--round-md);
    border: 1px solid var(--color-table-border);

    @media (max-width: 768px) {
      margin: var(--spacing-md) 0;
    }
  }

  .table-wrapper table {
    display: table;
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9em;
    margin: 0;

    @media (max-width: 768px) {
      font-size: 0.85em;
    }
  }

  th,
  td {
    border: 1px solid var(--color-table-border);
    padding: var(--table-cell-padding);
    text-align: left;
    word-break: break-word;
  }

  th {
    background: var(--color-table-header-bg);
    font-weight: var(--font-semibold);
    white-space: nowrap;
  }

  hr {
    border: none;
    height: 2px;
    background: linear-gradient(to right, transparent, var(--color-primary), transparent);
    margin: var(--spacing-xl) 0;
  }
`;

const postNavigation = css`
  margin-top: var(--spacing-2xl);
  display: flex;
  justify-content: space-between;
  gap: var(--post-nav-gap);

  @media (max-width: 768px) {
    flex-direction: column;
    gap: var(--post-nav-gap-mobile);
  }

  .nav-link {
    display: flex;
    flex-direction: column;
    text-decoration: none;
    padding: var(--post-nav-link-padding);
    background-color: var(--color-card-background);
    border: var(--card-border);
    border-radius: 1rem;
    box-shadow: var(--card-shadow);
    transform: translateY(0);
    transition:
      transform var(--duration-hover) var(--ease-bounce),
      box-shadow var(--duration-hover) var(--ease-bounce);
    flex: 1;
    color: inherit;

    &.prev {
      text-align: left;
    }

    &.next {
      text-align: right;
    }

    @media (hover: hover) {
      &:hover {
        transform: translateY(2px);
        box-shadow: var(--card-shadow-hover);
      }
    }

    &:active {
      transform: translateY(4px);
      box-shadow: var(--card-shadow-active);
      transition:
        transform var(--duration-snap) var(--ease-out),
        box-shadow var(--duration-snap) var(--ease-out);
    }

    .nav-direction {
      font-size: var(--text-sm);
      color: var(--color-muted);
      margin-bottom: var(--spacing-sm);
      font-weight: var(--font-medium);
    }

    .nav-title {
      font-size: var(--text-base);
      color: var(--color-foreground);
      font-weight: var(--font-semibold);
      line-height: 1.4;

      @media (max-width: 480px) {
        font-size: var(--text-sm);
      }
    }
  }

  .nav-placeholder {
    flex: 1;
  }
`;

export default createRoute(
  ssgParams(async () => (await getPosts()).map(({ slug }) => ({ slug }))),
  async (c) => {
    const slug = c.req.param("slug") || "";
    const post = await getPostBySlug(slug);

    if (!post) {
      return c.notFound();
    }

    const { title, description, publishedAt, updatedAt, tags, Content, headings } = post;

    const { prev, next } = await getAdjacentPosts(slug);

    return c.render(
      <div class={postLayout}>
        <div class={contentArea}>
          <article class={postArticle}>
            <header class={postHeader}>
              <h1 class="title" {...{ [POST_TRANSITION_ATTRIBUTE]: slug }}>
                {withPhraseBreaks(title)}
              </h1>
              <p class="description">{description}</p>
              <div class="meta">
                <PostDate publishedAt={publishedAt} updatedAt={updatedAt} />
              </div>
              <div class="tags">
                {tags.map((tag) => (
                  <Tag tag={tag} size="sm" key={tag} />
                ))}
              </div>
            </header>
            <MobileTOC headings={headings} />
            <section class={postContent}>
              <Content components={mdxComponents} />
            </section>
          </article>
          <TableOfContents headings={headings} />
          <nav class={postNavigation}>
            {prev ? (
              <a href={`/posts/${prev.slug}`} class="nav-link prev">
                <div class="nav-direction">← 前の記事</div>
                <div class="nav-title" {...{ [POST_TRANSITION_ATTRIBUTE]: prev.slug }}>
                  {prev.title}
                </div>
              </a>
            ) : (
              <div class="nav-placeholder"></div>
            )}
            {next ? (
              <a href={`/posts/${next.slug}`} class="nav-link next">
                <div class="nav-direction">次の記事 →</div>
                <div class="nav-title" {...{ [POST_TRANSITION_ATTRIBUTE]: next.slug }}>
                  {next.title}
                </div>
              </a>
            ) : (
              <div class="nav-placeholder"></div>
            )}
          </nav>
        </div>
      </div>,
      {
        title,
        description,
        path: `/posts/${slug}`,
        type: "article",
        image: post.image,
        publishedAt,
        updatedAt,
      },
    );
  },
);
