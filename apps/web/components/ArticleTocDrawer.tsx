'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/**
 * 窄螢幕（< 1024px）的文章目錄 —— 側欄目錄在窄螢幕會蓋住內文，所以收成畫面右側中間的
 * 浮動圓鈕，點開從右側滑出；點選章節後照常跳到錨點，抽屜自動收合。
 *
 * <p>
 * 寬螢幕不顯示（`.vr-toc-mobile`，見 globals.css），那裡有側欄目錄。錨點與側欄共用
 * `tableOfContents()` 的結果，兩邊不會各算一套。
 * </p>
 */
export function ArticleTocDrawer({
  items,
  label,
  closeLabel,
}: {
  items: { id: string; text: string }[];
  label: string;
  closeLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setOpen(false);
      };
      window.addEventListener('keydown', onKey);
      wasOpen.current = true;
      return () => window.removeEventListener('keydown', onKey);
    }
    // 收合後把焦點還給浮動鈕；點章節收合時焦點本來就會跟著錨點走，不必搶回來
    if (wasOpen.current && document.activeElement === document.body) fabRef.current?.focus();
    wasOpen.current = false;
  }, [open]);

  return (
    <div className="vr-toc-mobile">
      <button
        ref={fabRef}
        type="button"
        className="vr-toc-fab"
        aria-label={label}
        aria-expanded={open}
        aria-controls="vr-toc-drawer"
        onClick={() => setOpen(true)}
      >
        <Icon name="list" size={22} />
      </button>

      <div className="vr-toc-backdrop" data-open={open} aria-hidden="true" onClick={() => setOpen(false)} />

      <nav id="vr-toc-drawer" className="vr-toc-drawer" data-open={open} aria-label={label} inert={!open}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px 12px 24px' }}>
          <p
            style={{
              margin: 0,
              font: "500 11px/1.4 'IBM Plex Mono', monospace",
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--page-faint)',
            }}
          >
            {label}
          </p>
          <button ref={closeRef} type="button" className="vr-toc-close" aria-label={closeLabel} onClick={() => setOpen(false)}>
            <Icon name="x" size={20} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginLeft: 6, borderLeft: '1px solid var(--page-border)' }}>
          {items.map((item) => (
            <a key={item.id} href={`#${item.id}`} className="vr-toc-link" onClick={() => setOpen(false)}>
              {item.text}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}
