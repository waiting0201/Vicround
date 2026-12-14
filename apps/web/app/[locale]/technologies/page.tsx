import type { Metadata } from 'next';
import Link from 'next/link';
import { BlockHeading, BlockSection, FeatureGridBlock, MediaSlot, StepCards, cardStyle } from '@/components/blocks';
import { JsonLd } from '@/components/JsonLd';
import { PageBanner } from '@/components/PageBanner';
import { PageCTA } from '@/components/PageCTA';
import { PageShell } from '@/components/PageShell';
import { ResourceSection } from '@/components/ResourceSections';
import { block, getPage, getTechnologies, requirePage } from '@/lib/content-api';
import { localizeHtml } from '@/lib/html';
import { translator } from '@/lib/i18n';
import { requireLocale, type Locale } from '@/lib/locale';
import { localeHref } from '@/lib/nav';
import { ROUTES } from '@/lib/routes';
import { breadcrumbSchema } from '@/lib/schema';
import { pageMetadata } from '@/lib/seo';

/**
 * Technologies —— 版型逐區塊對照 `mockup/Rounded Design/technologies.dc.html`。
 *
 * <p>
 * 製程步驟與法規符合都是強型別資料（`ProcessFlows` / `Certifications`），
 * 頁面只提供標題與版面 —— Technologies 與 Sustainability 因此不會各自抄一份認證清單。
 * </p>
 *
 * <p>
 * 「技術文章」版塊（anchor `articles`）確認稿沒有，2026-12-08 應客戶要求加上：
 * 是 `ArticleList` reference block，列出最新幾篇 `TechnicalArticle`，編輯者在後台發布
 * 技術文章就會出現在這裡。版型借用 `/resources` 的技術文章區；還沒有文章時整區不顯示。
 * </p>
 */
type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  const page = requirePage(await getPage(locale, 'technologies'), 'technologies');

  return pageMetadata({
    locale,
    path: ROUTES.technologies,
    title: page.seo?.title ?? page.bannerTitle ?? page.title ?? '',
    description: page.seo?.description ?? page.bannerDescription ?? undefined,
  });
}

export default async function TechnologiesPage({ params }: Params) {
  const { locale: rawLocale } = await params;
  const locale: Locale = requireLocale(rawLocale);
  const t = translator(locale);

  const [pageData, technologies] = await Promise.all([getPage(locale, 'technologies'), getTechnologies(locale)]);
  const page = requirePage(pageData, 'technologies');

  const core = block(page, 'core-processes');
  const qc = block(page, 'qc');
  const innovation = block(page, 'innovation');
  const compliance = block(page, 'compliance');
  const articles = block(page, 'articles');
  const articleItems = articles?.reference?.articles ?? [];

  const coreFlow = core?.reference?.processFlows?.[0];
  const coDevelopment = technologies?.processFlows.find((flow) => flow.kind === 'coDevelopment');
  const certifications = compliance?.reference?.certifications ?? [];

  return (
    <>
      <JsonLd data={breadcrumbSchema(locale, [{ name: t('nav.technologies'), path: ROUTES.technologies }])} />

      <PageShell tone="light">
        <PageBanner
          tone="light"
          eyebrow={page.eyebrow ?? t('nav.technologies')}
          title={page.bannerTitle ?? page.title ?? ''}
          description={page.bannerDescription ?? undefined}
          image={page.bannerImageUrl}
          slogan={page.bannerSlogan}
        />

        {/* ============ 核心製程 ============ */}
        {core ? (
          <BlockSection id="core-processes">
            <BlockHeading block={core} />
            <StepCards steps={coreFlow?.steps ?? []} />

            {/* 線上品管 —— 核心製程底下的一小段 */}
            {qc ? (
              <div
                className="vr-rwd-split"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 'clamp(32px, 5vw, 72px)',
                  alignItems: 'center',
                  marginTop: 'clamp(36px, 4vw, 56px)',
                }}
              >
                <MediaSlot />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <h3
                    style={{
                      margin: 0,
                      font: "600 1.25rem/1.3 'Geologica', 'GenYoGothic TW', sans-serif",
                      color: 'var(--page-fg)',
                    }}
                  >
                    {qc.title}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      font: "400 0.9375rem/1.6 'Geologica', 'GenYoGothic TW', sans-serif",
                      color: 'var(--page-muted)',
                    }}
                  >
                    {qc.body}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {qc.items.map((item) => (
                      <span
                        key={item.title}
                        style={{
                          padding: '6px 12px',
                          border: '1px solid var(--page-border)',
                          borderRadius: 999,
                          font: "400 12px/1.4 'IBM Plex Mono', monospace",
                          color: 'var(--page-muted)',
                        }}
                      >
                        {item.title}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </BlockSection>
        ) : null}

        {/* ============ 研發與材料創新 ============ */}
        {innovation ? (
          <BlockSection id="innovation" raised>
            <FeatureGridBlock block={innovation} columns={3} />

            {coDevelopment ? (
              <div style={{ marginTop: 'clamp(36px, 4vw, 56px)' }}>
                <h3
                  style={{
                    margin: 0,
                    font: "600 1.25rem/1.3 'Geologica', 'GenYoGothic TW', sans-serif",
                    color: 'var(--page-fg)',
                  }}
                >
                  {coDevelopment.title}
                </h3>
                <StepCards steps={coDevelopment.steps} />
              </div>
            ) : null}
          </BlockSection>
        ) : null}

        {/* ============ 產品法規符合 ============ */}
        {compliance ? (
          <BlockSection id="compliance">
            <BlockHeading block={compliance} />
            {compliance.body ? (
              <div
                className="vr-prose"
                style={{ marginTop: 16, maxWidth: 720 }}
                dangerouslySetInnerHTML={{ __html: localizeHtml(locale, compliance.body)! }}
              />
            ) : null}

            <div style={{ marginTop: 40, overflowX: 'auto', border: '1px solid var(--page-border)', borderRadius: 22 }}>
              <table
                style={{
                  width: '100%',
                  minWidth: 640,
                  borderCollapse: 'collapse',
                  font: "400 0.875rem/1.5 'IBM Plex Mono', monospace",
                }}
              >
                <thead>
                  <tr style={{ background: 'var(--page-raised)' }}>
                    {[t('spec.standard'), t('spec.scope'), t('spec.documentation')].map((column) => (
                      <th
                        key={column}
                        style={{
                          textAlign: 'left',
                          padding: '14px 18px',
                          font: "600 12px/1.4 'IBM Plex Mono', monospace",
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          color: 'var(--page-muted)',
                          borderBottom: '1px solid var(--page-border)',
                        }}
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {certifications.map((certification, index) => (
                    <tr
                      key={certification.slug}
                      style={index % 2 === 1 ? { background: 'rgba(20,20,31,0.03)' } : undefined}
                    >
                      <td
                        style={{
                          padding: '14px 18px',
                          color: 'var(--page-fg)',
                          borderBottom: '1px solid rgba(20,20,31,0.08)',
                        }}
                      >
                        {certification.title}
                      </td>
                      <td
                        style={{
                          padding: '14px 18px',
                          color: 'var(--page-muted)',
                          borderBottom: '1px solid rgba(20,20,31,0.08)',
                        }}
                      >
                        {certification.shortNote ?? certification.scopeText}
                      </td>
                      <td
                        style={{
                          padding: '14px 18px',
                          color: 'var(--page-muted)',
                          borderBottom: '1px solid rgba(20,20,31,0.08)',
                        }}
                      >
                        {certification.documentationLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </BlockSection>
        ) : null}

        {/* ============ 技術文章 ============ */}
        {articles && articleItems.length > 0 ? (
          <ResourceSection
            id="articles"
            eyebrow={articles.eyebrow ?? ''}
            title={articles.title ?? ''}
            raised
            cta={
              <Link href={localeHref(locale, ROUTES.blog)} className="vr-inline-link" data-accent="true">
                {t('common.viewAllArticles')} →
              </Link>
            }
          >
            {articles.subtitle ? (
              <p
                style={{
                  margin: '16px 0 0',
                  maxWidth: 720,
                  font: "400 0.9375rem/1.6 'Geologica', 'GenYoGothic TW', sans-serif",
                  color: 'var(--page-muted)',
                }}
              >
                {articles.subtitle}
              </p>
            ) : null}
            <div className="vr-rwd-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginTop: 36 }}>
              {articleItems.map((article) => (
                <Link
                  key={article.slug}
                  href={localeHref(locale, article.path)}
                  className="vr-card-link"
                  style={{ ...cardStyle, borderRadius: 22 }}
                >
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
                    {articles.ctaLabel ?? t('news.readMore')}
                  </span>
                </Link>
              ))}
            </div>
          </ResourceSection>
        ) : null}

        {page.ctaHeadline ? (
          <PageCTA
            locale={locale}
            eyebrow={page.ctaEyebrow ?? ''}
            headline={page.ctaHeadline}
            subcopy={page.ctaSubcopy ?? ''}
          />
        ) : null}
      </PageShell>
    </>
  );
}
