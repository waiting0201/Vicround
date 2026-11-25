import type { CSSProperties } from 'react';
import type { Location } from '@/lib/content-api';
import type { Locale } from '@/lib/locale';

/**
 * 據點地圖 —— 對應 mockup About 頁「Factory & Manufacturing Locations」與 contact 頁 Locations 區的地圖版位。
 *
 * <p>
 * 來源依序是：
 * 1. `mapEmbedUrl` —— 客戶在後台貼的 Google 地圖嵌入碼（可以是 My Maps，一張圖標好幾個廠）。
 *    API 端已經驗過只會是 `https://www.google.com/maps/(d/)embed?…`，這裡直接當 iframe src。
 * 2. `latitude` / `longitude` —— 用座標組 `output=embed` 的單點地圖（不需要 API key，
 *    與舊站 www.vicround.com/contact 同一組座標與縮放層級）。
 * 3. 兩者都沒有就回傳 `null`，由呼叫端退回 `ImageSlot` 的虛線佔位框。
 * </p>
 */
const MAP_LOCALE: Record<Locale, string> = { en: 'en', 'zh-Hant': 'zh-TW' };

function hasCoordinates(location: Location) {
  return location.latitude != null && location.longitude != null;
}

/**
 * 一組據點裡該拿哪一筆畫地圖：有嵌入碼的優先（總部優先），其次總部座標，最後任一有座標的據點。
 * About 與 Contact 共用同一條規則，兩頁的地圖才會一致。
 */
export function pickMapLocation(locations: Location[]): Location | undefined {
  const byHeadquartersFirst = [...locations].sort(
    (a, b) => Number(b.type === 'headquarters') - Number(a.type === 'headquarters'),
  );

  return byHeadquartersFirst.find((l) => l.mapEmbedUrl) ?? byHeadquartersFirst.find(hasCoordinates);
}

function embedSrc(locale: Locale, location: Location): string | null {
  if (location.mapEmbedUrl) {
    return location.mapEmbedUrl;
  }

  if (!hasCoordinates(location)) {
    return null;
  }

  const query = `${location.latitude},${location.longitude}`;
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&z=16&hl=${MAP_LOCALE[locale]}&output=embed`;
}

export function LocationMap({
  locale,
  location,
  ratio = '16 / 5',
  style,
}: {
  locale: Locale;
  location: Location;
  ratio?: string;
  style?: CSSProperties;
}) {
  const src = embedSrc(locale, location);
  if (!src) {
    return null;
  }

  const title = [location.name ?? location.city, location.addressLine].filter(Boolean).join(' — ');

  return (
    <div
      style={{
        aspectRatio: ratio,
        borderRadius: 22,
        overflow: 'hidden',
        border: '1px solid var(--page-border)',
        background: 'var(--page-raised)',
        ...style,
      }}
    >
      <iframe
        title={title}
        src={src}
        loading="lazy"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
      />
    </div>
  );
}
