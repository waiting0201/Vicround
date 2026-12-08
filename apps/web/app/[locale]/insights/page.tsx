import type { Metadata } from 'next';
import { ArticleIndex, INSIGHTS_INDEX, articleIndexMetadata } from '@/components/ArticleIndex';
import { requireLocale } from '@/lib/locale';

/** 資源中心「看全部文章」的目的地 —— 見 `components/ArticleIndex.tsx`。 */
type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  return articleIndexMetadata(requireLocale(locale), INSIGHTS_INDEX);
}

export default async function Page({ params }: Params) {
  const { locale } = await params;
  return <ArticleIndex locale={requireLocale(locale)} kind={INSIGHTS_INDEX} />;
}
