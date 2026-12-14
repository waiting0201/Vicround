import type { ContentBlock } from '@/lib/content-api';
import { segments } from './HomeHero';
import { Icon } from './Icon';

/**
 * 內頁頁首 —— 逐項對照 `mockup/Rounded Design/PageBanner.dc.html`。
 *
 * <p>
 * `image` 有值就鋪滿實圖；**後台沒傳圖就整條圖帶不渲染**，只留眉標／標題／導言——
 * 不拿設計素材或漸層頂替，前台看到什麼就是後台給了什麼。H1 永遠保留（SEO 與無障礙）。
 * **不顯示尺寸提示標籤**——那是設計稿給設計師看的標記，印在客戶的正式頁面上會被當成
 * bug。banner 圖只來自 CMS 的 `MediaAssets`。
 * </p>
 *
 * <p>
 * **底圖與文字可以分開**（2026-12-14，比照首頁的 `HomeHero`）：`slogan` 是後台的「橫幅標語」
 * 版塊（anchor `banner-slogan`），有填就以 HTML 疊在圖上——可翻譯、可在後台改，手機上不會跟著
 * 圖縮成看不見的小字。沒填（圖裡已經畫了字）就只顯示圖，與原本相同。
 * 欄位對應（後台說明見 `apps/admin/src/lib/page-layouts.ts` 的 `BANNER_SLOGAN`）：`title` 第一行
 * 白字、`subtitle`＋`body` 第二行白字＋紫字、`eyebrow` 標語下方一句、`footNote` 一排短句
 * （| 分隔，最後一項紫色）、`items` 右下角的特色（圖示＋文字）。標語是 `<p>`：H1 是圖帶下方的大標。
 * </p>
 */
export function PageBanner({
  eyebrow,
  title,
  description,
  image,
  slogan,
  tone = 'dark',
}: {
  eyebrow: string;
  title: string;
  description?: string;
  image?: string | null;
  slogan?: ContentBlock | null;
  tone?: 'dark' | 'light';
}) {
  const light = tone === 'light';

  const bannerStyle: React.CSSProperties = {
    position: 'relative',
    boxSizing: 'border-box',
    width: '100%',
    aspectRatio: '16 / 3',
    display: 'flex',
    alignItems: 'flex-end',
    padding: '24px 28px',
    overflow: 'hidden',
    background: `#0a0a12 url('${image}') center center / cover no-repeat`,
  };

  return (
    <section
      style={{ fontFamily: "'Geologica', 'GenYoGothic TW', 'Noto Sans TC', system-ui, sans-serif" }}
    >
      {image && (slogan && hasSloganCopy(slogan) ? (
        <BannerWithSlogan image={image} slogan={slogan} />
      ) : (
        <div style={bannerStyle} role="img" aria-label={title} />
      ))}

      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 clamp(24px, 5vw, 80px)' }}>
        <div style={{ padding: 'clamp(32px, 4vw, 48px) 0 clamp(8px, 1vw, 16px)' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              margin: '0 0 16px',
            }}
          >
            <span
              style={{ width: 18, height: 2, background: '#6436ef', display: 'inline-block' }}
            />
            <p
              style={{
                margin: 0,
                font: "600 13px/1.2 'Geologica', sans-serif",
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: light ? '#6436ef' : '#a184f5',
              }}
            >
              {eyebrow}
            </p>
          </div>
          <h1
            style={{
              margin: 0,
              font: "400 clamp(2.25rem, 4vw, 2.75rem)/1.08 'Geologica', 'GenYoGothic TW', sans-serif",
              letterSpacing: '-0.01em',
              color: light ? '#14141f' : '#ffffff',
              textWrap: 'balance',
            }}
          >
            {title}
          </h1>
          {description && (
            <p
              style={{
                margin: '20px 0 0',
                font: "400 1.125rem/1.6 'Geologica', 'GenYoGothic TW', sans-serif",
                color: light ? 'rgba(20,20,31,0.66)' : 'rgba(255,255,255,0.66)',
                textWrap: 'pretty',
              }}
            >
              {description}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function hasSloganCopy(slogan: ContentBlock) {
  return Boolean(
    slogan.title ||
      slogan.subtitle ||
      slogan.body ||
      slogan.eyebrow ||
      segments(slogan.footNote).length ||
      slogan.items.some((item) => item.title),
  );
}

/** 橫幅圖＋疊在上面的標語；版型在 `app/globals.css` 的 `.vr-banner`。 */
function BannerWithSlogan({ image, slogan }: { image: string; slogan: ContentBlock }) {
  const steps = segments(slogan.footNote);
  const features = slogan.items.filter((item) => item.title);

  return (
    <div className="vr-banner">
      {/* 字已經是 HTML，圖只是裝飾，不需要替代文字 */}
      <div className="vr-banner-art" style={{ backgroundImage: `url('${image}')` }} aria-hidden="true" />

      <div className="vr-banner-copy">
        <div className="vr-banner-lead">
          {(slogan.title || slogan.subtitle || slogan.body) && (
            <p className="vr-banner-slogan">
              {slogan.title && <span className="vr-hero-line">{slogan.title}</span>}{' '}
              {(slogan.subtitle || slogan.body) && (
                <span className="vr-hero-line">
                  {slogan.subtitle} <span className="vr-hero-accent">{slogan.body}</span>
                </span>
              )}
            </p>
          )}
          {slogan.eyebrow && <p className="vr-banner-tagline">{slogan.eyebrow}</p>}
          {steps.length > 0 && (
            <p className="vr-banner-steps">
              {steps.map((step, index) => (
                <span key={step} className={index === steps.length - 1 ? 'vr-hero-accent' : undefined}>
                  {step}
                </span>
              ))}
            </p>
          )}
        </div>

        {features.length > 0 && (
          <ul className="vr-banner-features">
            {features.map((item, index) => (
              <li key={`${item.title}-${index}`}>
                {item.iconName && <Icon name={item.iconName} size={40} strokeWidth={1.25} />}
                <span>{item.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
