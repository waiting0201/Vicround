import type { ContentBlock } from '@/lib/content-api';

/** 「Optical Film | Textile & Foam」→ 各自一段；編輯者用半形或全形直線分隔都可以。 */
export const segments = (value: string | null | undefined) =>
  (value ?? '').split(/[|｜]/).map((part) => part.trim()).filter(Boolean);

/**
 * 首頁主視覺圖帶 —— **底圖與標語可以分開**：圖是後台「主視覺背景圖」，標語是疊在上面的
 * HTML，來自 `hero-slogan` 版塊，所以可以翻譯、可以在後台改，手機上也不會跟著圖縮小。
 *
 * <p>
 * 標語欄位對應（後台說明見 `apps/admin/src/lib/page-layouts.ts`）：`title` 第一行、`subtitle`
 * 第二行白字、`body` 第二行紫字、`eyebrow` 產品線小字、`footNote` 底部小字（最後一段紫色）。
 * 版塊留空（圖裡已經畫了標語）就只顯示圖。標語是 `<p>`：首頁的 H1 是圖帶下方的大標。
 * </p>
 */
export function HomeHero({
  image,
  imageAlt,
  slogan,
}: {
  image: string;
  imageAlt: string;
  slogan: ContentBlock | null;
}) {
  const lines = segments(slogan?.eyebrow);
  const steps = segments(slogan?.footNote);
  const hasCopy = Boolean(
    slogan?.title || slogan?.subtitle || slogan?.body || lines.length || steps.length,
  );

  return (
    <div className="vr-hero" data-copy={hasCopy}>
      <div className="vr-hero-art">
        {/* eslint-disable-next-line @next/next/no-img-element -- 圖片優化已關閉，見 next.config.ts */}
        <img src={image} alt={hasCopy ? '' : imageAlt} fetchPriority="high" />
        {/* 品牌 V mark 以 5% 透明度平鋪成紋理（mockup 的 heroPattern） */}
        <div className="vr-hero-pattern" aria-hidden="true" />
      </div>

      {hasCopy && (
        <div className="vr-hero-copy">
          <p className="vr-hero-slogan">
            {slogan?.title && <span className="vr-hero-line">{slogan.title}</span>}{' '}
            {(slogan?.subtitle || slogan?.body) && (
              <span className="vr-hero-line">
                {slogan.subtitle} <span className="vr-hero-accent">{slogan.body}</span>
              </span>
            )}
          </p>
          {lines.length > 0 && (
            <p className="vr-hero-tags vr-hero-accent">
              {lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
          )}
          {steps.length > 0 && (
            <p className="vr-hero-tags vr-hero-steps">
              {steps.map((step, index) => (
                <span key={step} className={index === steps.length - 1 ? 'vr-hero-accent' : undefined}>
                  {step}
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
