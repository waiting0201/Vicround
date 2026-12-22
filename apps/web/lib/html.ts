import { LOCALES, type Locale } from './locale';

/**
 * 把 CMS 的 HTML 內文裡的**站內連結補上語系前綴**。
 *
 * <p>
 * 編輯者在後台寫的是 `/sustainability` 這種與語系無關的路徑（slug 掛在實體上，
 * 兩個語系的路徑結構相同，見 database.md §0.5）。渲染時才補前綴，
 * 內容因此不必為每個語系各存一份連結。
 * </p>
 *
 * <p>
 * 只動 `href="/..."`：外部網址、`#` 錨點與已經帶語系的路徑都原樣保留。
 * </p>
 */
export function localizeHtml(locale: Locale, html: string | null): string | null {
  if (!html) return html;

  return html.replace(/href="\/([^"]*)"/g, (match, path: string) => {
    const first = path.split(/[/#?]/)[0];
    if (path.startsWith('/') || LOCALES.includes(first as Locale)) return match;
    return `href="/${locale}/${path}"`;
  });
}

/**
 * 這段文字是不是後台編輯器產出的 HTML。
 *
 * <p>
 * 同一個欄位會同時有兩種資料：匯入進來的是純文字（以換行分段），在後台編輯器存過一次的
 * 就變成 HTML。只認區塊／行內的常見標籤，避免把內文裡的 `a < b` 誤判成 HTML。
 * </p>
 */
export function isHtml(value: string): boolean {
  return /<\/?(p|br|div|ul|ol|li|h[1-6]|strong|b|em|i|u|s|a|blockquote|span|table)\b[^>]*>/i.test(value);
}

/** 拔掉標籤、還原實體 —— 給 JSON-LD 與搜尋摘要這類只吃純文字的地方。 */
export function htmlToText(value: string | null | undefined): string | null {
  if (!value) return value ?? null;
  if (!isHtml(value)) return value;

  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}
