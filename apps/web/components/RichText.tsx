import type React from 'react';
import { isHtml, localizeHtml } from '@/lib/html';
import type { Locale } from '@/lib/locale';

/**
 * 後台 `type: 'html'` 欄位的前台渲染（產品說明、FAQ 答案…）。
 *
 * <p>
 * 這類欄位同時存在兩種資料：匯入的舊資料是**純文字**、以換行分段；在後台編輯器（TipTap）
 * 存過的就是 **HTML**。直接把字串丟進 JSX 會讓 HTML 的 `<p>` 原樣出現在頁面上，
 * 所以這裡兩種都認：HTML 走 `dangerouslySetInnerHTML`（寫入端由後台負責，與 ArticleBody 同一套
 * 信任邊界），純文字拆成一段一個 `<p>`。
 * </p>
 *
 * <p>
 * 字型與顏色由 `style` 給、段落間距由 `gap` 給，兩種資料在畫面上長得一樣。
 * 沒有 hook，server 與 client 元件都能用。
 * </p>
 */
export function RichText({
  value,
  locale,
  style,
  gap = '1em',
}: {
  value: string | null | undefined;
  /** 給了才會替站內連結補語系前綴（見 `localizeHtml`）。 */
  locale?: Locale;
  style?: React.CSSProperties;
  gap?: string | number;
}) {
  if (!value?.trim()) return null;

  const gapValue = typeof gap === 'number' ? `${gap}px` : gap;
  const rootStyle = { ...style, '--vr-richtext-gap': gapValue } as React.CSSProperties;

  if (isHtml(value)) {
    const html = locale ? localizeHtml(locale, value)! : value;
    return <div className="vr-richtext" style={rootStyle} dangerouslySetInnerHTML={{ __html: html }} />;
  }

  return (
    <div className="vr-richtext" style={rootStyle}>
      {value
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </div>
  );
}
