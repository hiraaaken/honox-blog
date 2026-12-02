import { createRoute } from "honox/factory";
import { ssgParams } from "hono/ssg";
import { archivePath, getArchives, getPostsByYearMonth } from "@/lib/post";
import { PostCard } from "@/components/PostCard";
import { css } from "hono/css";

const archiveSection = css`
  margin: 0 auto;
  padding: 6rem 1rem 2rem;
  max-width: var(--content-max-width);
  display: grid;
  gap: var(--spacing-base);
`;

const archiveHeader = css`
  display: flex;
  align-items: baseline;
  gap: 1rem;
`;

const postsGrid = css`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1rem;

  @media (min-width: 1200px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

export default createRoute(
  ssgParams(async () =>
    (await getArchives()).map(({ yearMonth }) => {
      const [year, month] = yearMonth.split("-");
      return { year, month };
    }),
  ),
  async (c) => {
    const yearMonth = `${c.req.param("year")}-${c.req.param("month")}`;
    const archive = (await getArchives()).find((a) => a.yearMonth === yearMonth);
    // 記事の無い月は存在しないページ。"8" のような0埋め無しも別の URL なので受けない
    if (!archive) return c.notFound();

    const posts = await getPostsByYearMonth(yearMonth);
    const pageTitle = `${archive.year}年${archive.month}月の記事`;

    return c.render(
      <section class={archiveSection}>
        <header class={archiveHeader}>
          <h1>{pageTitle}</h1>
          <span>
            {posts.length} {posts.length === 1 ? "post" : "posts"}
          </span>
        </header>

        <div class={postsGrid}>
          {posts.map((post) => (
            <PostCard key={post.slug} {...post} />
          ))}
        </div>
      </section>,
      {
        title: pageTitle,
        description: `${pageTitle}の一覧です。`,
        path: archivePath(archive),
      },
    );
  },
);
