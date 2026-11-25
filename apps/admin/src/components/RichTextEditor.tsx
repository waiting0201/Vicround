import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Button, Checkbox, Dialog, Field, Icon, Input, Textarea, cx, useToast, type IconName } from '@/ui';
import { uploadMedia, ApiError } from '@/lib/api';
import { IMAGE_SPECS, prepareImage } from '@/lib/image';
import { cleanEditorHtml, inspectHtml, toEditorHtml } from '@/lib/rich-html';

/**
 * 富文字欄位（`FieldDef.type === 'html'`）的所見即所得編輯器，存的仍是 HTML（docs/cms.md「Rich text」）。
 *
 * <p>
 * 工具列只放前台 `.vr-prose` 有樣式的東西：H2／H3、粗體、斜體、連結、清單、引言、圖片、表格。
 * 多給一個前台不會排版的按鈕，只是讓編輯者做出前台看起來壞掉的內容。
 * </p>
 *
 * <p>
 * <b>不吃掉內容</b>：編輯器保不住的結構（隱私權頁的 `section`、文章的重點提示框、圖說、
 * 舊站匯入的 `div`…）一出現就改用原始碼模式，並列出會被移除的東西；要切回視覺模式得再按一次
 * 寫明後果的按鈕。HTML 前後處理見 `lib/rich-html.ts`。
 * </p>
 */
export type RichTextEditorProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: boolean;
  placeholder?: string;
};

type Mode = 'visual' | 'source';

const NOTHING_LOST = { unsupported: [] as string[] };

const HeadingId = Extension.create({
  name: 'headingId',
  addGlobalAttributes() {
    return [
      {
        types: ['heading'],
        attributes: {
          // 文章側欄目錄靠 h2 的 id；沒有這條，載入再存檔就把所有錨點洗掉了。
          id: {
            default: null,
            parseHTML: (element) => element.getAttribute('id'),
            renderHTML: (attributes) => (attributes.id ? { id: attributes.id } : {}),
          },
        },
      },
    ];
  },
});

export default function RichTextEditor({ id, value, onChange, disabled, error, placeholder }: RichTextEditorProps) {
  const [mode, setMode] = useState<Mode>(() => (inspectHtml(value).unsupported.length > 0 ? 'source' : 'visual'));
  // 只有原始碼模式需要知道「哪些保不住」；視覺模式下每個按鍵都解析一次 DOM 是白做工。
  const inspection = useMemo(() => (mode === 'source' ? inspectHtml(value) : NOTHING_LOST), [mode, value]);
  const [confirmingVisual, setConfirmingVisual] = useState(false);

  // 編輯器自己送出去的最後一個值。value 跟它不同，代表是外面改的（還原、換語系分頁）。
  const emitted = useRef(value);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          // 站內連結不開新分頁；外部連結在連結對話框裡勾選。
          HTMLAttributes: { target: null, rel: null },
        },
      }),
      HeadingId,
      Image.configure({ inline: false }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder ?? '開始輸入內文…' }),
    ],
    content: mode === 'visual' ? toEditorHtml(value) : '',
    editable: !disabled,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { id, class: 'rte-content', 'aria-multiline': 'true', role: 'textbox' },
    },
    onUpdate: ({ editor: current }) => {
      const html = current.isEmpty ? '' : cleanEditorHtml(current.getHTML());
      emitted.current = html;
      onChange(html);
    },
  });

  useEffect(() => {
    // 第二個參數 false：setEditable 預設會發一次 update，表單就會在沒動任何東西時亮「有未儲存的變更」。
    if (editor && editor.isEditable === Boolean(disabled)) editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  // 外部改了值（還原、切換語系）：重新載入；新內容有保不住的結構就改用原始碼模式。
  useEffect(() => {
    if (!editor || value === emitted.current) return;
    emitted.current = value;
    setConfirmingVisual(false);

    if (inspectHtml(value).unsupported.length > 0) {
      setMode('source');
      return;
    }
    if (mode === 'visual') {
      editor.commands.setContent(toEditorHtml(value), { emitUpdate: false });
    }
  }, [editor, value, mode]);

  const switchToVisual = (force: boolean) => {
    if (!editor) return;
    if (inspection.unsupported.length > 0 && !force) {
      setConfirmingVisual(true);
      return;
    }
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false });
    setConfirmingVisual(false);
    setMode('visual');

    // 強制切換時立刻送出清理後的 HTML，表單才會顯示「有未儲存的變更」——
    // 被移除的結構是真的變更，不能等到下一次按鍵才浮現。
    if (force) {
      const html = editor.isEmpty ? '' : cleanEditorHtml(editor.getHTML());
      emitted.current = html;
      onChange(html);
    }
  };

  const switchToSource = () => {
    setConfirmingVisual(false);
    setMode('source');
  };

  return (
    <div
      className={cx(
        'overflow-hidden rounded-[var(--radius-sm)] border bg-[var(--surface-card)]',
        error ? 'border-[var(--danger-500)]' : 'border-[var(--border-1)] focus-within:border-[var(--brand)]',
        disabled && 'bg-[var(--surface-card-alt)]',
      )}
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-1)] bg-[var(--surface-card-alt)] px-2 py-1.5">
        {mode === 'visual' && editor ? (
          <Toolbar editor={editor} disabled={disabled} />
        ) : (
          <span className="px-1 text-xs text-[var(--fg-2)]">HTML 原始碼</span>
        )}
        <span className="ml-auto" />
        {mode === 'visual' ? (
          <ToolButton icon="code" label="HTML 原始碼" onClick={switchToSource} disabled={disabled} showLabel />
        ) : (
          <ToolButton icon="pencil" label="視覺編輯" onClick={() => switchToVisual(false)} disabled={disabled} showLabel />
        )}
      </div>

      {mode === 'source' && inspection.unsupported.length > 0 && (
        <div className="border-b border-[var(--border-1)] bg-[var(--warning-50)] px-3 py-2 text-xs leading-relaxed text-[var(--fg-1)]">
          這段內容有視覺編輯器保留不了的結構（
          <code className="font-mono">{inspection.unsupported.join('、')}</code>
          ），所以用 HTML 原始碼模式編輯，避免存檔時被刪掉。
          {confirmingVisual && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span>切換到視覺編輯會移除上面這些結構（文字會保留）。</span>
              <Button size="sm" variant="danger" onClick={() => switchToVisual(true)}>
                移除並切換
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmingVisual(false)}>
                取消
              </Button>
            </div>
          )}
        </div>
      )}

      {mode === 'source' ? (
        <Textarea
          id={id}
          value={value}
          rows={14}
          disabled={disabled}
          onChange={(event) => {
            emitted.current = event.target.value;
            onChange(event.target.value);
          }}
          className="rounded-none border-0 font-mono text-xs focus:border-0"
        />
      ) : (
        <EditorContent editor={editor} />
      )}
    </div>
  );
}

// ── 工具列 ──────────────────────────────────────────────────────────────────

function Toolbar({ editor, disabled }: { editor: Editor; disabled?: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      link: e.isActive('link'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      table: e.isActive('table'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const [linkOpen, setLinkOpen] = useState(false);
  const chain = () => editor.chain().focus();

  return (
    <>
      <TextButton label="H2" title="大標題（會出現在文章目錄）" active={state.h2} disabled={disabled}
        onClick={() => chain().toggleHeading({ level: 2 }).run()} />
      <TextButton label="H3" title="小標題" active={state.h3} disabled={disabled}
        onClick={() => chain().toggleHeading({ level: 3 }).run()} />
      <Divider />
      <ToolButton icon="bold" label="粗體" active={state.bold} disabled={disabled}
        onClick={() => chain().toggleBold().run()} />
      <ToolButton icon="italic" label="斜體" active={state.italic} disabled={disabled}
        onClick={() => chain().toggleItalic().run()} />
      <ToolButton icon="link" label="連結" active={state.link} disabled={disabled}
        onClick={() => setLinkOpen(true)} />
      <Divider />
      <ToolButton icon="list" label="項目清單" active={state.bullet} disabled={disabled}
        onClick={() => chain().toggleBulletList().run()} />
      <ToolButton icon="list-ordered" label="編號清單" active={state.ordered} disabled={disabled}
        onClick={() => chain().toggleOrderedList().run()} />
      <ToolButton icon="quote" label="引言" active={state.quote} disabled={disabled}
        onClick={() => chain().toggleBlockquote().run()} />
      <Divider />
      <ImageButton editor={editor} disabled={disabled} />
      <TableMenu editor={editor} active={state.table} disabled={disabled} />
      <Divider />
      <ToolButton icon="undo" label="復原" disabled={disabled || !state.canUndo}
        onClick={() => chain().undo().run()} />
      <ToolButton icon="redo" label="重做" disabled={disabled || !state.canRedo}
        onClick={() => chain().redo().run()} />

      <LinkDialog editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-[var(--border-1)]" />;
}

const toolButtonClass = (active?: boolean) =>
  cx(
    'inline-flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-40',
    active
      ? 'bg-[var(--brand-soft)] text-[var(--brand-strong)]'
      : 'text-[var(--fg-2)] hover:bg-[var(--surface-card)] hover:text-[var(--fg-1)]',
  );

function ToolButton({
  icon,
  label,
  onClick,
  active,
  disabled,
  showLabel,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={showLabel ? undefined : label}
      aria-pressed={active ?? undefined}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()} // 不讓按鈕搶走編輯器的選取範圍
      onClick={onClick}
      className={toolButtonClass(active)}
    >
      <Icon name={icon} size={15} />
      {showLabel && label}
    </button>
  );
}

function TextButton({
  label,
  title,
  onClick,
  active,
  disabled,
}: {
  label: ReactNode;
  title: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={toolButtonClass(active)}
    >
      {label}
    </button>
  );
}

// ── 連結 ────────────────────────────────────────────────────────────────────

function isExternal(href: string) {
  return /^https?:\/\//i.test(href);
}

function LinkDialog({ editor, open, onClose }: { editor: Editor; open: boolean; onClose: () => void }) {
  const [href, setHref] = useState('');
  const [newTab, setNewTab] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const existing = open && editor.isActive('link');

  useEffect(() => {
    if (!open) return;
    const attributes = editor.getAttributes('link') as { href?: string; target?: string | null };
    setHref(attributes.href ?? '');
    setNewTab(attributes.target === '_blank');
    setInvalid(false);
  }, [open, editor]);

  const apply = () => {
    const value = href.trim();
    // 站內路徑（/products/…）、錨點、外部網址、mailto／tel 之外一律不收。
    if (!/^(\/|#|https?:\/\/|mailto:|tel:)/i.test(value)) {
      setInvalid(true);
      return;
    }

    const blank = newTab || false;
    const attributes = { href: value, target: blank ? '_blank' : null, rel: blank ? 'noopener noreferrer' : null };
    const chain = editor.chain().focus().extendMarkRange('link');

    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: value, marks: [{ type: 'link', attrs: attributes }] }).run();
    } else {
      chain.setLink(attributes).run();
    }
    onClose();
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={existing ? '編輯連結' : '插入連結'}
      footer={
        <>
          {existing && (
            <Button variant="ghost" icon={<Icon name="unlink" size={15} />} onClick={remove} className="mr-auto">
              移除連結
            </Button>
          )}
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={apply}>
            套用
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field
          label="網址"
          htmlFor="rte-link-href"
          error={invalid ? '請輸入 https:// 開頭的網址，或 / 開頭的站內路徑。' : undefined}
          hint="站內頁面用 / 開頭的路徑即可（例：/products/optical-film），前台會自動加上語系。"
        >
          <Input
            id="rte-link-href"
            value={href}
            autoFocus
            placeholder="https://"
            error={invalid}
            onChange={(event) => {
              const next = event.target.value;
              setHref(next);
              setInvalid(false);
              if (isExternal(next) && !href) setNewTab(true);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                apply();
              }
            }}
          />
        </Field>
        <Checkbox label="在新分頁開啟" checked={newTab} onChange={(event) => setNewTab(event.target.checked)} />
      </div>
    </Dialog>
  );
}

// ── 圖片 ────────────────────────────────────────────────────────────────────

function ImageButton({ editor, disabled }: { editor: Editor; disabled?: boolean }) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<{ src: string; alt: string } | null>(null);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      // 內文圖片跟一般內容圖同一套規格：縮到 1600 寬、轉 WebP（動圖原檔上傳）。
      const prepared = await prepareImage(file, IMAGE_SPECS.content);
      const row = await uploadMedia(prepared.file, 'public-media');
      const src = typeof row.url === 'string' ? row.url : null;
      if (!src) throw new Error('上傳成功但沒有拿到圖片網址。');
      setPending({ src, alt: file.name.replace(/\.[^.]+$/, '') });
    } catch (e) {
      toast({
        title: '圖片上傳失敗',
        description: e instanceof ApiError || e instanceof Error ? e.message : undefined,
        variant: 'danger',
      });
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  const insert = () => {
    if (!pending) return;
    editor.chain().focus().setImage({ src: pending.src, alt: pending.alt.trim() }).run();
    setPending(null);
  };

  return (
    <>
      <button
        type="button"
        title="插入圖片"
        aria-label="插入圖片"
        disabled={disabled || uploading}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => input.current?.click()}
        className={toolButtonClass(false)}
      >
        {uploading ? <span className="text-xs">上傳中…</span> : <Icon name="image" size={15} />}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="插入圖片"
        width="480px"
        footer={
          <>
            <Button onClick={() => setPending(null)}>取消</Button>
            <Button variant="primary" onClick={insert}>
              插入
            </Button>
          </>
        }
      >
        {pending && (
          <div className="flex flex-col gap-3">
            <img src={pending.src} alt="" className="max-h-48 w-full rounded-[var(--radius-sm)] object-contain" />
            <Field
              label="替代文字"
              htmlFor="rte-image-alt"
              hint="描述圖片內容，給看不到圖的讀者與搜尋引擎（例：抗眩光膜與抗反射膜在日光下的對照）。"
            >
              <Input
                id="rte-image-alt"
                value={pending.alt}
                autoFocus
                onChange={(event) => setPending({ ...pending, alt: event.target.value })}
              />
            </Field>
          </div>
        )}
      </Dialog>
    </>
  );
}

// ── 表格 ────────────────────────────────────────────────────────────────────

function TableMenu({ editor, active, disabled }: { editor: Editor; active: boolean; disabled?: boolean }) {
  const chain = () => editor.chain().focus();

  if (!active) {
    return (
      <ToolButton icon="table" label="插入表格" disabled={disabled}
        onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
    );
  }

  // 游標在表格裡時，表格按鈕展開成列／欄操作。
  return (
    <span className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] bg-[var(--brand-soft)] px-1">
      <Icon name="table" size={15} className="mx-1 text-[var(--brand-strong)]" />
      <TextButton label="+列" title="在下方插入一列" disabled={disabled} onClick={() => chain().addRowAfter().run()} />
      <TextButton label="−列" title="刪除這一列" disabled={disabled} onClick={() => chain().deleteRow().run()} />
      <TextButton label="+欄" title="在右側插入一欄" disabled={disabled} onClick={() => chain().addColumnAfter().run()} />
      <TextButton label="−欄" title="刪除這一欄" disabled={disabled} onClick={() => chain().deleteColumn().run()} />
      <TextButton label="刪除表格" title="刪除整個表格" disabled={disabled} onClick={() => chain().deleteTable().run()} />
    </span>
  );
}
