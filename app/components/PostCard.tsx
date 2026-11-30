import { css } from "hono/css";
import { PostSummary } from "@/types";
import { Tag } from "@/components/Tag";
import { NewLabel } from "@/components/ui/NewLabel";
import { PostDate } from "@/components/PostDate";

const isNewPost = (publishedAt: string, withinDays = 3): boolean => {
  const published = new Date(publishedAt);
  const now = new Date();
  const diffMs = now.getTime() - published.getTime();
  return diffMs >= 0 && diffMs < withinDays * 24 * 60 * 60 * 1000;
};

const postCardClass = css`
  display: grid;
  grid-template-rows: subgrid;
  grid-row: span 3;
  gap: var(--spacing-xs);
  padding: var(--spacing-md);
  background-color: var(--color-card-background);
  border: var(--card-border);
  border-radius: 1rem;
  box-shadow: var(--card-shadow);
  position: relative;
  overflow: visible;
  transform: translateY(0);
  transition:
    transform var(--duration-hover) var(--ease-bounce),
    box-shadow var(--duration-hover) var(--ease-bounce),
    background-color var(--duration-hover) var(--ease-bounce),
    filter var(--duration-hover) var(--ease-bounce);

  @media (hover: hover) {
    &:hover {
      transform: translateY(2px);
      background-color: var(--color-card-background-hover);
      box-shadow: var(--card-shadow-hover);
    }
  }

  &:active {
    transform: translateY(4px);
    filter: brightness(0.98);
    box-shadow: var(--card-shadow-active);
    transition:
      transform var(--duration-snap) var(--ease-out),
      box-shadow var(--duration-snap) var(--ease-out),
      background-color var(--duration-snap) var(--ease-out),
      filter var(--duration-snap) var(--ease-out);
  }

  & > a {
    display: inline-block;
    flex: 1;
  }

  /* コマが入ってくるように、画面に入るときだけ一度ポンと出る。
     スクロールに連動するので自動では動かず、戻せば戻る */
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view()) {
      animation: panel-pop linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 40%;
    }
  }
`;

const postCardTitleClass = css`
  display: inline;
  color: var(--color-tag-foreground);
  font-size: var(--card-title-font-size);
  padding: 0 0.5rem;
  text-wrap: balance;
  font-weight: var(--font-bold);
  text-shadow: var(--text-outline);
`;

const postCardDescriptionClass = css`
  margin-bottom: 1rem;
  font-size: var(--text-body-sm);
`;

const footerClass = css`
  display: flex;
  flex-direction: column;
  margin-top: auto;
  position: relative;

  & > section {
    display: flex;
    flex-wrap: wrap;
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }

  & a {
    position: relative;
    z-index: 2;
  }

  & [data-post-date] {
    align-self: flex-end;
    font-size: var(--text-xs);
    color: var(--color-muted);
  }
`;

const cardLinkClass = css`
  color: inherit;
  text-decoration: none;
  text-wrap: balance;

  &::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 1;
  }
`;

export const PostCard = ({ slug, title, tags, description, publishedAt }: PostSummary) => {
  return (
    <article class={postCardClass}>
      {isNewPost(publishedAt) && <NewLabel />}
      <header>
        <h2 class={postCardTitleClass}>
          <a href={`/posts/${slug}`} class={cardLinkClass}>
            {title}
          </a>
        </h2>
      </header>
      <p class={postCardDescriptionClass}>{description}</p>
      <div class={footerClass}>
        <section>
          {tags.map((tag) => (
            <Tag tag={tag} size="sm" />
          ))}
        </section>
        <PostDate publishedAt={publishedAt} />
      </div>
    </article>
  );
};
