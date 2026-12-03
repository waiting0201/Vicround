import { lazy, Suspense, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Badge,
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Select,
  Switch,
  Textarea,
  cx,
} from '@/ui';
import { CULTURES } from '@/lib/enums';
import {
  containerOf,
  createPendingMedia,
  isPendingMedia,
  releasePendingMedia,
  type PendingMedia,
} from '@/lib/pending-media';
import { addYouTubeMedia, ApiError } from '@/lib/api';
import { keys, useItem, useList } from '@/lib/queries';
import { resourceOf, type FieldDef } from '@/lib/resources';
import { formatBytes, isValidSlug, rowTitle, toSlug } from '@/lib/format';
import { describeImageSpec, prepareImage } from '@/lib/image';

// TipTap 連同 ProseMirror 有數百 KB，只有編輯頁的 HTML 欄位用得到——拆成獨立 chunk，
// 清單頁與登入頁不必先下載它。
const RichTextEditor = lazy(() => import('./RichTextEditor'));

/**
 * 把一條欄位定義（`lib/resources.ts` 的 `FieldDef`）畫成一個輸入控制項。
 *
 * <p>
 * 27 個畫面共用一支渲染器的理由不是「省程式碼」，是**一致性**：slug 的即時驗證、
 * 字數上限的提示、必填星號、關聯選單的載入中狀態，只要在這裡做對一次，
 * 27 個畫面就都是對的。反過來說，某個欄位需要特別處理時，處理的是「型別」而不是
 * 「某一頁的某一格」。
 * </p>
 */

export type FieldControlProps = {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  disabled?: boolean;
  /** 同一筆表單的其他欄位值。`media` 欄位用它決定上傳容器（下載項目看存取層級）。 */
  values?: Record<string, unknown>;
  /** 改同一筆表單的**另一個**欄位。目前只有帶 `heroField` 的 `mediaList` 用：清單第一格會寫進主視覺欄位。 */
  onFieldChange?: (name: string, value: unknown) => void;
};

export function FieldControl({ field, value, onChange, error, disabled, values, onFieldChange }: FieldControlProps) {
  const id = useId();
  const readOnly = disabled || field.readOnly;
  const text = value === null || value === undefined ? '' : String(value);

  const hint = buildHint(field, text);

  return (
    <Field
      label={field.label}
      htmlFor={id}
      hint={hint}
      error={error}
      required={field.required}
      className={field.wide ? 'md:col-span-2' : undefined}
    >
      {renderControl({ id, field, value, text, onChange, error: Boolean(error), readOnly, values, onFieldChange })}
    </Field>
  );
}

/** 字數上限這種資訊，只有快接近上限時才有用 —— 一直顯示會變成雜訊。 */
function buildHint(field: FieldDef, text: string): string | undefined {
  if (field.maxLength && text.length > field.maxLength * 0.8) {
    return `${text.length} / ${field.maxLength} 字`;
  }
  if (field.image) {
    return [field.hint, describeImageSpec(field.image)].filter(Boolean).join(' ');
  }
  if (field.type === 'json' && !field.hint) {
    return '進階設定，用大括號包起來的格式（JSON）填寫；不確定怎麼寫的話請先洽工程團隊，格式錯了會存不進去。';
  }
  return field.hint;
}

type ControlArgs = {
  id: string;
  field: FieldDef;
  value: unknown;
  text: string;
  onChange: (value: unknown) => void;
  error: boolean;
  readOnly?: boolean;
  values?: Record<string, unknown>;
  onFieldChange?: (name: string, value: unknown) => void;
};

function renderControl({ id, field, value, text, onChange, error, readOnly, values, onFieldChange }: ControlArgs) {
  switch (field.type) {
    case 'textarea':
      return (
        <Textarea
          id={id}
          value={text}
          rows={field.rows ?? 3}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          disabled={readOnly}
          error={error}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case 'html':
      return (
        <Suspense fallback={<Textarea id={id} value={text} rows={8} disabled readOnly className="font-mono text-xs" />}>
          <RichTextEditor
            id={id}
            value={text}
            onChange={onChange}
            disabled={readOnly}
            error={error}
            placeholder={field.placeholder}
          />
        </Suspense>
      );

    case 'json':
      return (
        <Textarea
          id={id}
          value={text}
          rows={field.rows ?? 4}
          placeholder={field.placeholder ?? '{ }'}
          disabled={readOnly}
          error={error}
          onChange={(event) => onChange(event.target.value)}
          className="font-mono text-xs"
        />
      );

    case 'select':
      return (
        <Select
          id={id}
          value={text}
          options={field.options ?? []}
          placeholder="請選擇"
          disabled={readOnly}
          error={error}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case 'boolean':
      return (
        <div className="pt-1">
          <Switch id={id} checked={Boolean(value)} disabled={readOnly} onCheckedChange={onChange} />
        </div>
      );

    case 'slug':
      return <SlugControl id={id} value={text} onChange={onChange} error={error} readOnly={readOnly} />;

    case 'color':
      return (
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(text) ? text : '#6436ef'}
            disabled={readOnly}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 w-10 shrink-0 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-transparent"
            aria-label={`${field.label}（色票）`}
          />
          <Input
            id={id}
            value={text}
            placeholder="#6436ef"
            disabled={readOnly}
            error={error}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      );

    case 'media':
      return (
        <MediaControl
          id={id}
          field={field}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
          values={values}
        />
      );

    case 'mediaList':
      return (
        <MediaListControl
          field={field}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
          values={values}
          onFieldChange={onFieldChange}
        />
      );

    case 'reference':
      return (
        <ReferenceControl
          id={id}
          refType={field.refType}
          value={text}
          onChange={onChange}
          error={error}
          readOnly={readOnly}
        />
      );

    case 'multiReference':
      return (
        <MultiReferenceControl
          refType={field.refType}
          options={field.options}
          value={value}
          onChange={onChange}
          readOnly={readOnly}
        />
      );

    case 'icon':
      return (
        <Input
          id={id}
          value={text}
          placeholder="圖示名稱（英文，例：layers）"
          disabled={readOnly}
          error={error}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    default:
      return (
        <Input
          id={id}
          type={inputType(field)}
          value={text}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          disabled={readOnly}
          error={error}
          onChange={(event) =>
            onChange(field.type === 'number' ? numberOrNull(event.target.value) : event.target.value)
          }
        />
      );
  }
}

function inputType(field: FieldDef): string {
  switch (field.type) {
    case 'number':
      return 'number';
    case 'date':
      return 'date';
    case 'datetime':
      return 'datetime-local';
    case 'email':
      return 'email';
    case 'password':
      return 'password';
    case 'url':
      return 'url';
    default:
      return 'text';
  }
}

function numberOrNull(value: string): number | null {
  return value === '' ? null : Number(value);
}

/**
 * slug 欄位。**不自動從標題產生** —— slug 是內容不是衍生值（見 docs/database.md §0.5），
 * 自動同步會讓編輯者改個錯字就默默換掉一個已被索引的網址。想從標題帶一份要按按鈕，
 * 而且只在還沒填時才給按。
 */
function SlugControl({
  id,
  value,
  onChange,
  error,
  readOnly,
}: {
  id: string;
  value: string;
  onChange: (value: unknown) => void;
  error: boolean;
  readOnly?: boolean;
}) {
  const invalid = value.length > 0 && !isValidSlug(value);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <span className="shrink-0 font-mono text-xs text-[var(--fg-3)]">/…/</span>
        <Input
          id={id}
          value={value}
          disabled={readOnly}
          error={error || invalid}
          placeholder="anti-glare-film"
          onChange={(event) => onChange(toSlug(event.target.value))}
          className="font-mono"
        />
      </div>
      {invalid && (
        <p className="flex items-center gap-1 text-xs text-[var(--warning-500)]">
          <Icon name="circle-alert" size={12} />
          只能使用小寫英文、數字與連字號。
        </p>
      )}
    </div>
  );
}

/**
 * 檔案欄位。
 *
 * <p>
 * **沒有媒體庫可以挑**——檔案就在用到它的欄位上直接選，選完立刻綁在這一格。
 * 編輯者不必先去別的畫面把檔案準備好，也不會在挑一張標章圖時看到一整櫃跟手邊
 * 工作無關的檔案。
 * </p>
 *
 * <p>
 * **選檔時不上傳**：值先是一個 `PendingMedia`（檔案＋本機預覽），按下儲存才上傳並換成
 * MediaAsset id（`lib/pending-media.ts`）。選錯、換檔、放棄編輯都不會在 Blob 留下孤兒檔。
 * </p>
 *
 * <p>
 * 容器由欄位定義的 <c>container</c> 決定，<b>不在上傳時才問</b>：下載項目的檔案跟著
 * 存取層級走，其餘一律公開容器。選錯的後果是把客戶的合規文件放上公開 CDN，
 * 這種判斷不該每次上傳都重做一遍。
 * </p>
 */
function MediaControl({
  id,
  field,
  value,
  onChange,
  readOnly,
  values,
}: {
  id: string;
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  readOnly?: boolean;
  values?: Record<string, unknown>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);

  const pending = isPendingMedia(value) ? value : null;
  const assetId = !pending && typeof value === 'string' && value ? value : undefined;

  // 既有值只是一個 id，檔名與縮圖要跟後端要——編輯一筆舊資料時才看得出選的是哪個檔案。
  const { data: asset, isLoading } = useItem('media', assetId);

  const isPrivate = containerOf(field.container, values ?? {}) === 'member-documents';

  const [processing, setProcessing] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    // 清掉 input 的值，否則連續選同一個檔案不會觸發 change。
    if (fileInput.current) fileInput.current.value = '';
    // 只有標了版位規格的圖片欄位才縮圖轉檔——下載中心的檔案欄位要的是原檔。
    setProcessing(true);
    try {
      const prepared = field.image ? await prepareImage(file, field.image) : { file };
      releasePendingMedia(value);
      onChange(createPendingMedia(prepared.file, field.container, prepared.originalSize));
    } finally {
      setProcessing(false);
    }
  }

  function clear() {
    releasePendingMedia(value);
    onChange(null);
  }

  const hasValue = Boolean(pending || assetId);
  const url = pending ? pending.previewUrl : typeof asset?.url === 'string' ? asset.url : undefined;
  const fileName = pending ? pending.file.name : typeof asset?.fileName === 'string' ? asset.fileName : undefined;
  const isYouTube = !pending && String(asset?.type ?? '') === 'youTube';
  // YouTube 資產的 `url` 是影片縮圖，跟圖片一樣直接顯示。
  const isImage = pending ? pending.file.type.startsWith('image/') : isYouTube || String(asset?.type ?? '') === 'image';
  const size = pending
    ? pending.file.size
    : !isYouTube && typeof asset?.fileSizeBytes === 'number'
      ? asset.fileSizeBytes
      : undefined;

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={fileInput}
        type="file"
        id={id}
        accept={field.accept}
        className="sr-only"
        disabled={readOnly}
        onChange={(event) => void pick(event.target.files?.[0])}
      />

      <div className="flex items-center gap-3">
        {hasValue && (
          <span
            className={cx(
              'relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden',
              'rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-card-alt)]',
            )}
          >
            {isImage && url ? (
              <img src={url} alt="" className="h-full w-full object-cover" />
            ) : (
              <Icon name={isImage ? 'image' : 'file-text'} size={18} className="text-[var(--fg-3)]" />
            )}
            {isYouTube && <YouTubeBadge />}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-[var(--fg-1)]">
            {processing
              ? '縮圖與轉檔中…'
              : hasValue
                ? (fileName ?? (isLoading ? '載入中…' : assetId))
                : '尚未選擇檔案'}
          </p>
          {hasValue && !processing && (
            <p className="text-xs text-[var(--fg-3)]">
              {[
                isYouTube ? 'YouTube 影片' : null,
                typeof size === 'number' ? formatBytes(size) : null,
                pending?.originalSize ? `已縮圖轉 WebP，原檔 ${formatBytes(pending.originalSize)}` : null,
                pending && !pending.uploadedId ? '儲存時上傳' : null,
              ]
                .filter(Boolean)
                .join('・')}
            </p>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={readOnly || processing}
          onClick={() => fileInput.current?.click()}
        >
          {hasValue ? '更換檔案' : '選擇檔案'}
        </Button>
        {hasValue && !readOnly && (
          <Button variant="ghost" size="sm" onClick={clear}>
            清除
          </Button>
        )}
      </div>

      {field.youtube && (
        <YouTubeAdder
          disabled={readOnly || processing}
          label={hasValue ? '改用 YouTube 影片' : '改貼 YouTube 連結'}
          onAdded={(mediaId) => {
            releasePendingMedia(value);
            onChange(mediaId);
          }}
        />
      )}

      {isPrivate && (
        <p className="text-xs text-[var(--fg-3)]">
          這個檔案會存進私有容器，公開端只能經 SAS 連結取得。
        </p>
      )}
    </div>
  );
}

/**
 * 多檔案欄位（產品圖庫）。
 *
 * <p>
 * 與 `MediaControl` 同一個原則：直接選，存檔時才上傳。可一次選多個檔案，新選的接在最後；
 * 縮圖可以拖曳排序（滑鼠、觸控、鍵盤都行），清單的順序就是存進 `SortOrder` 的順序。
 * 值是 MediaAsset id 與 `PendingMedia` 混在一起的陣列。
 * </p>
 * <p>
 * 有主視覺欄位（`heroField`）時，**第一格就是主視覺**：拖到第一格就換主視覺，刪掉第一格就由下一張遞補。
 * 不另外放「設為主視覺」的按鈕——編輯者看到的順序就是產品頁的順序，只有一條規則要記。
 * </p>
 */
function MediaListControl({
  field,
  value,
  onChange,
  readOnly,
  values,
  onFieldChange,
}: {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  readOnly?: boolean;
  values?: Record<string, unknown>;
  onFieldChange?: (name: string, value: unknown) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);

  const stored = Array.isArray(value) ? (value as unknown[]) : [];

  // 主視覺一律排第一格。舊資料的主視覺可能不在圖庫裡、或是用星號選了後面某一張——
  // 畫面上照樣把它排到第一格，編輯者一動清單（加、刪、拖曳）就會一併寫回圖庫。
  const heroField = field.heroField && onFieldChange ? field.heroField : undefined;
  const heroValue = heroField ? values?.[heroField] : undefined;
  const hero = isPendingMedia(heroValue) || (typeof heroValue === 'string' && heroValue) ? heroValue : null;
  const entries = dedupe(hero !== null ? [hero, ...stored.filter((entry) => entry !== hero)] : stored);

  const [processing, setProcessing] = useState(false);

  const sensors = useSensors(
    // 移動 5px 才算開始拖曳，單純點一下縮圖不會被吃掉。
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /** 寫回清單；有主視覺欄位時順手把第一格寫進主視覺。 */
  function commit(next: unknown[]) {
    onChange(next);
    if (heroField && (next[0] ?? null) !== hero) onFieldChange?.(heroField, next[0] ?? null);
  }

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    const picked = Array.from(files);
    if (fileInput.current) fileInput.current.value = '';
    setProcessing(true);
    try {
      const added: PendingMedia[] = [];
      for (const file of picked) {
        const prepared = field.image ? await prepareImage(file, field.image) : { file };
        added.push(createPendingMedia(prepared.file, field.container, prepared.originalSize));
      }
      commit([...entries, ...added]);
    } finally {
      setProcessing(false);
    }
  }

  function addYouTube(mediaId: string) {
    // 同一支影片已經在清單裡（後端對同一支影片回同一筆）就不重複加。
    if (entries.includes(mediaId)) return;
    commit([...entries, mediaId]);
  }

  function remove(entry: unknown) {
    releasePendingMedia(entry);
    commit(entries.filter((item) => item !== entry));
  }

  const ids = entries.map(entryKey);

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    commit(arrayMove(entries, from, to));
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={field.accept}
        className="sr-only"
        disabled={readOnly}
        onChange={(event) => void pick(event.target.files)}
      />

      {entries.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={{ announcements: dragAnnouncements(ids), screenReaderInstructions: DRAG_INSTRUCTIONS }}
        >
          <SortableContext items={ids} strategy={rectSortingStrategy} disabled={readOnly}>
            <ul className="flex flex-wrap gap-2">
              {entries.map((entry, index) => (
                <MediaListItem
                  key={ids[index]}
                  id={ids[index]}
                  entry={entry}
                  readOnly={readOnly}
                  sortable={entries.length > 1}
                  onRemove={() => remove(entry)}
                  isHero={heroField ? index === 0 : undefined}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={readOnly || processing}
          onClick={() => fileInput.current?.click()}
        >
          {entries.length ? '再加檔案' : '選擇檔案'}
        </Button>
        {field.youtube && <YouTubeAdder disabled={readOnly || processing} label="加入 YouTube" onAdded={addYouTube} />}
        {processing && <span className="text-xs text-[var(--fg-3)]">縮圖與轉檔中…</span>}
        {!processing && entries.length > 0 && (
          <span className="text-xs text-[var(--fg-3)]">
            {entries.length} 個檔案
            {entries.length > 1 && !readOnly && '・拖曳縮圖可調整順序'}
            {entries.some((entry) => isPendingMedia(entry) && !entry.uploadedId) && '・新選的儲存時上傳'}
          </span>
        )}
      </div>
    </div>
  );
}

/** 拖曳排序要的穩定 key：新選的用本機預覽網址，既有的用 MediaAsset id。 */
function entryKey(entry: unknown): string {
  return isPendingMedia(entry) ? entry.previewUrl : `id:${String(entry)}`;
}

/** 同一筆出現兩次（舊資料）就只留第一次——拖曳排序的 key 必須唯一。 */
function dedupe(entries: unknown[]): unknown[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = entryKey(entry);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const DRAG_INSTRUCTIONS = {
  draggable: '按空白鍵或 Enter 拿起，方向鍵移動，再按一次空白鍵放下；按 Esc 取消。第一格是主視覺。',
};

/** 螢幕報讀的拖曳提示；dnd-kit 預設是英文。 */
function dragAnnouncements(ids: string[]) {
  const position = (id: string | number) => ids.indexOf(String(id)) + 1;
  return {
    onDragStart: ({ active }: DragStartEvent) => `拿起第 ${position(active.id)} 張。`,
    onDragOver: ({ over }: DragOverEvent) => (over ? `移到第 ${position(over.id)} 格。` : '目前不在清單上。'),
    onDragEnd: ({ over }: DragEndEvent) => (over ? `放在第 ${position(over.id)} 格。` : '已放下，順序不變。'),
    onDragCancel: () => '已取消，順序不變。',
  };
}

/**
 * 圖庫裡的一張。既有的只有 id，縮圖要去把網址讀回來，所以獨立成一個元件各自查詢；
 * 剛選的（`PendingMedia`）直接用本機預覽，虛線框標示「還沒上傳」。
 * 拖曳把手是縮圖本身（不是整個 `li`），右上角的移除鈕才不會被當成拖曳起點。
 * 有主視覺欄位時（`isHero` 不是 undefined），第一格加外框與「主視覺」標籤。
 */
function MediaListItem({
  id,
  entry,
  onRemove,
  readOnly,
  sortable,
  isHero,
}: {
  id: string;
  entry: unknown;
  onRemove: () => void;
  readOnly?: boolean;
  sortable: boolean;
  isHero?: boolean;
}) {
  const pending = isPendingMedia(entry) ? entry : null;
  const assetId = !pending && typeof entry === 'string' ? entry : undefined;
  const { data } = useItem('media', assetId);
  const url = pending ? pending.previewUrl : typeof data?.url === 'string' ? data.url : undefined;
  const fileName = pending ? pending.file.name : typeof data?.fileName === 'string' ? data.fileName : (assetId ?? '');
  const isYouTube = !pending && String(data?.type ?? '') === 'youTube';

  const canDrag = sortable && !readOnly;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !canDrag });

  return (
    <li
      ref={setNodeRef}
      className={cx('relative', isDragging && 'z-10')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <span
        {...(canDrag ? { ...attributes, ...listeners } : {})}
        aria-label={canDrag ? `${fileName}${isHero ? '（主視覺）' : ''}，可拖曳調整順序` : undefined}
        className={cx(
          'relative flex h-16 w-16 items-center justify-center overflow-hidden touch-none',
          'rounded-[var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-card-alt)]',
          pending && !pending.uploadedId && 'border-dashed',
          isHero && 'ring-2 ring-[var(--brand)]',
          canDrag && 'cursor-grab focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]',
          isDragging && 'cursor-grabbing opacity-80 shadow-lg',
        )}
        title={pending && !pending.uploadedId ? `${fileName}（儲存時上傳）` : fileName}
      >
        {url ? (
          <img src={url} alt="" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <Icon name="image" size={18} className="text-[var(--fg-3)]" />
        )}
        {isYouTube && <YouTubeBadge />}
        {isHero && (
          <span className="absolute inset-x-0 bottom-0 bg-[var(--brand)] py-px text-center text-[10px] leading-tight text-white">
            主視覺
          </span>
        )}
      </span>
      {!readOnly && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`移除 ${fileName}`}
          className={cx(
            'absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full',
            'border border-[var(--border-1)] bg-[var(--surface-card)] text-[var(--fg-2)]',
            'hover:bg-[var(--surface-card-alt)] hover:text-[var(--fg-1)]',
          )}
        >
          <Icon name="x" size={11} />
        </button>
      )}
    </li>
  );
}

/** 縮圖右下角的播放標記：一眼看出這一格是 YouTube 影片，不是圖片。 */
function YouTubeBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white"
    >
      <Icon name="play" size={8} fill="currentColor" />
    </span>
  );
}

/**
 * 「貼 YouTube 連結」：按下才展開一格輸入框，按「加入」**當下就向後端登記**，回來的是一筆
 * 媒體資產 id，之後跟上傳的圖片一樣放進欄位值。
 *
 * <p>
 * 不比照檔案「存檔時才上傳」：登記影片只是寫一列 metadata，沒有大檔案要等；當下就送，
 * 後端才能馬上告訴編輯者「這支是私人影片／擁有者不允許嵌入」，而不是存檔時整張表單失敗。
 * Enter 要攔下來——輸入框在整張編輯表單裡，否則一按 Enter 就把表單送出了。
 * </p>
 */
function YouTubeAdder({
  label,
  disabled,
  onAdded,
}: {
  label: string;
  disabled?: boolean;
  onAdded: (mediaId: string) => void;
}) {
  const client = useQueryClient();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const row = await addYouTubeMedia(url.trim());
      // 欄位的縮圖會用 id 去查這一筆，直接放進快取就不必再打一次 API。
      client.setQueryData(keys.item('media', row.id), row);
      onAdded(row.id);
      setUrl('');
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加入失敗，請稍後再試。');
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled}
        icon={<Icon name="youtube" size={14} />}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          YouTube 影片網址
        </label>
        <Input
          id={inputId}
          type="url"
          autoFocus
          value={url}
          error={Boolean(error)}
          placeholder="https://www.youtube.com/watch?v=… 或 https://youtu.be/…"
          className="min-w-0 flex-1"
          disabled={busy}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void submit();
            } else if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        <Button variant="secondary" size="sm" loading={busy} disabled={!url.trim()} onClick={() => void submit()}>
          加入
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setUrl('');
            setError(null);
          }}
        >
          取消
        </Button>
      </div>
      {error ? (
        <p className="text-xs text-[var(--danger-500)]" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-[var(--fg-3)]">影片要設成「公開」或「不公開」，並允許嵌入；私人影片放不上去。</p>
      )}
    </div>
  );
}

/** 指向另一個實體的單選。選項標題取自對方的翻譯列，所以會跟著對方改名。 */
function ReferenceControl({
  id,
  refType,
  value,
  onChange,
  error,
  readOnly,
}: {
  id: string;
  refType?: string;
  value: string;
  onChange: (value: unknown) => void;
  error: boolean;
  readOnly?: boolean;
}) {
  const resource = refType ? resourceOf(refType) : undefined;
  const { data, isLoading } = useList(refType ?? '', { pageSize: 100 }, { enabled: Boolean(refType) });

  const options = (data?.items ?? []).map((row) => ({
    value: row.id,
    label: resource ? rowTitle(row, resource, CULTURES[0].value) : row.id,
  }));

  return (
    <Select
      id={id}
      value={value}
      options={[{ value: '', label: '未指定' }, ...options]}
      disabled={readOnly || isLoading}
      error={error}
      onChange={(event) => onChange(event.target.value || null)}
    />
  );
}

/**
 * 多選關聯（產品 ↔ 產業、文章 ↔ 標籤…）。用可捲動的核取清單而不是 `<select multiple>`：
 * 原生多選在觸控與鍵盤上都難用，而且看不出目前選了幾個。
 */
function MultiReferenceControl({
  refType,
  options: staticOptions,
  value,
  onChange,
  readOnly,
}: {
  refType?: string;
  options?: { value: string; label: string }[];
  value: unknown;
  onChange: (value: unknown) => void;
  readOnly?: boolean;
}) {
  const resource = refType ? resourceOf(refType) : undefined;
  const { data, isLoading } = useList(
    refType ?? '',
    { pageSize: 100 },
    { enabled: Boolean(refType) && !staticOptions },
  );

  const options =
    staticOptions ??
    (data?.items ?? []).map((row) => ({
      value: row.id,
      label: resource ? rowTitle(row, resource, CULTURES[0].value) : row.id,
    }));

  const selected = Array.isArray(value) ? (value as string[]) : [];

  function toggle(id: string, checked: boolean) {
    onChange(checked ? [...selected, id] : selected.filter((item) => item !== id));
  }

  if (isLoading) return <p className="text-xs text-[var(--fg-3)]">載入中…</p>;

  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-40 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border-1)] p-2">
        {options.length === 0 ? (
          <p className="px-1 py-2 text-xs text-[var(--fg-3)]">沒有可選項目。</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {options.map((option) => (
              <Checkbox
                key={option.value}
                id={`${refType}-${option.value}`}
                label={option.label}
                checked={selected.includes(option.value)}
                disabled={readOnly}
                onChange={(event) => toggle(option.value, event.target.checked)}
              />
            ))}
          </div>
        )}
      </div>
      {selected.length > 0 && <Badge tone="brand">已選 {selected.length} 項</Badge>}
    </div>
  );
}
