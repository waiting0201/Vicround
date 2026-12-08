import type { Metadata } from 'next';
import Link from 'next/link';
import { cardStyle } from '@/components/blocks';
import { Breadcrumb } from '@/components/Breadcrumb';
import { JsonLd } from '@/components/JsonLd';
import { PageBanner } from '@/components/PageBanner';
import { PageShell } from '@/components/PageShell';
import { Container } from '@/components/sections';
import { block, getArticles, getPage, requirePage, type ArticleType } from '@/lib/content-api';
import { formatDate, isoDate } from '@/lib/format';
import { translator } from '@/lib/i18n';
import type { Locale } from '@/lib/locale';
import { localeHref } from '@/lib/nav';
import { ROUTES } from '@/lib/routes';
import { breadcrumbSchema } from '@/lib/schema';
import { pageMetadata } from '@/lib/seo';

/**
 * 產業洞察（`/insights`）與技術文章（`/blog`）的「看全部文章」列表頁。
 *
 * <p>
 * 確認稿沒有這兩頁，所以版型沿用 `/resources` 洞察區的卡片語彙。標題與說明**借用
 * `/resources` 頁同名版塊**（anchor `insights`／`articles`）的 eyebrow、title、subtitle ——
 * 編輯者在後台改那一區，入口與列表頁會一起變，不必再開一筆 Page。
 * </p>
 */
export type ArticleIndexKind = {
  type: ArticleType;
  /** `/resources` 頁上對應版塊的 anchor。 */
  anchor: 'insights' | 'articles';
  path: string;
};

export const INSIGHTS_INDEX: ArticleIndexKind = { type: 'insight', anchor: 'insights', path: ROUTES.insights };
export const BLOG_INDEX: ArticleIndexKind = { type: 'technicalArticle', anchor: 'articles', path: ROUTES.blog };

/** 列表一次取完（API 上限 100 筆）；文章數超過時再補分頁。 */
const PAGE_SIZE = 100;

async function loadSection(locale: Locale, kind: ArticleIndexKind) {
  const page = requirePage(await getPage(locale, 'resources'), 'resources');
  return block(page, kind.anchor);
}

export async function articleIndexMetadata(locale: Locale, kind: ArticleIndexKind): Promise<Metadata> {
  const t = translator(locale);
  const section = await loadSection(locale, kind);

  return pageMetadata({
    locale,
    path: kind.path,
    title: section?.title ?? t(`news.filters.${kind.type}`),
    description: section?.subtitle ?? section?.body ?? undefined,
  });
}

export async function ArticleIndex({ locale, kind }: { locale: Locale; kind: ArticleIndexKind }) {
  const t = translator(locale);

  const [section, articles] = await Promise.all([
    loadSection(locale, kind),
    getArticles(locale, { type: kind.type, pageSize: PAGE_SIZE }),
  ]);

  const items = articles?.items ?? [];
  const title = section?.title ?? t(`news.filters.${kind.type}`);

  const crumbs = [
    { name: t('nav.resources'), path: ROUTES.resources },
    { name: title, path: kind.path },
  ];

  return (
    <>
      <JsonLd data={breadcrumbSchema(locale, crumbs)} />

      <PageShell tone="light">
        <PageBanner
          tone="light"
          eyebrow={section?.eyebrow ?? t('nav.resources')}
          title={title}
          description={section?.subtitle ?? section?.body ?? undefined}
        />

        <section>
          <Container style={{ padding: 'clamp(48px, 6vw, 80px) clamp(24px, 5vw, 80px)' }}>
            <Breadcrumb locale={locale} items={crumbs} label={t('common.breadcrumb')} />

            {items.length === 0 ? (
              <p style={{ marginTop: 36, color: 'var(--page-muted)' }}>{t('common.emptyList')}</p>
            ) : (
              <div
                className="vr-rwd-grid"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 36 }}
              >
                {items.map((article) => (
                  <Link
                    key={article.slug}
                    href={localeHref(locale, article.path)}
                    className="vr-card-link"
                    style={{ ...cardStyle, borderRadius: 22 }}
                  >
                    {article.publishedAt ? (
                      <time
                        dateTime={isoDate(article.publishedAt)}
                        style={{ font: "400 0.8125rem/1.4 'IBM Plex Mono', monospace", color: 'var(--page-faint)' }}
                      >
                        {formatDate(locale, article.publishedAt)}
                      </time>
                    ) : null}
                    <span
                      style={{
                        font: "600 1.0625rem/1.4 'Geologica', 'GenYoGothic TW', sans-serif",
                        color: 'var(--page-fg)',
                      }}
                    >
                      {article.title}
                    </span>
                    {article.excerpt ? (
                      <p
                        style={{
                          margin: 0,
                          font: "400 0.875rem/1.6 'Geologica', 'GenYoGothic TW', sans-serif",
                          color: 'var(--page-muted)',
                        }}
                      >
                        {article.excerpt}
                      </p>
                    ) : null}
                    <span style={{ font: "600 13px/1.4 'Geologica', sans-serif", color: '#6436ef', marginTop: 'auto' }}>
                      {section?.ctaLabel ?? t('news.readMore')}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Container>
        </section>
      </PageShell>
    </>
  );
}
