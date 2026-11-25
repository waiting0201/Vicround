/**
 * 富文字欄位的 HTML 前後處理 —— 編輯器（TipTap）與資料庫之間的那一層。
 *
 * <p>
 * 三件事：
 * 1. **進編輯器前先檢查**：TipTap 只保留它認得的節點，不認得的（隱私權頁的 `section id`、
 *    文章的 `aside.callout`、`figure`、`dl`、舊站匯入的 `div`/`span`）在存檔時會被默默丟掉。
 *    `inspectHtml` 把這些找出來，編輯器據此改用原始碼模式，而不是吃掉內容。
 * 2. **純文字轉段落**：沒有任何標籤的內文（直接貼進來的文字）逐行轉成 `<p>`，
 *    否則換行在 HTML 裡會全部黏成一段。
 * 3. **存檔前整理**：把 TipTap 的輸出收斂成現有內容的寫法，前台 `.vr-prose` 的樣式才對得上
 *    ——清單與表格儲存格不多包一層 `<p>`、表格標題列回到 `thead`、拿掉 `colgroup` 與
 *    inline 寬度，並替沒有 `id` 的 `h2` 補上錨點（文章側欄目錄靠它，見 web 的 `tableOfContents`）。
 * </p>
 */

/** 編輯器能原樣保留的標籤。`b`/`i` 會被轉成 `strong`/`em`，意思不變所以算支援。 */
const SUPPORTED_TAGS = new Set([
  'p', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'a', 'br',
  'ul', 'ol', 'li', 'blockquote', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col',
]);

/** 會影響前台的屬性：錨點與樣式 class。只有標題的 `id` 編輯器保得住。 */
function lostAttributes(element: Element): string[] {
  const lost: string[] = [];
  const tag = element.tagName.toLowerCase();
  if (element.hasAttribute('id') && tag !== 'h2' && tag !== 'h3') lost.push(`${tag}#${element.id}`);
  if (element.hasAttribute('class')) lost.push(`${tag}.${element.getAttribute('class')}`);
  return lost;
}

export type HtmlInspection = {
  /** 編輯器保不住的結構，例如 `section`、`aside.callout`、`div#anchor`。空陣列表示可以安全進視覺模式。 */
  unsupported: string[];
};

export function inspectHtml(html: string): HtmlInspection {
  if (!html.trim() || !looksLikeHtml(html)) return { unsupported: [] };

  const body = parse(html);
  const found = new Set<string>();

  for (const element of Array.from(body.querySelectorAll('*'))) {
    const tag = element.tagName.toLowerCase();
    // 整個標籤都保不住時只列標籤；標籤保得住、屬性保不住時才列屬性（例如 p.lead）。
    if (!SUPPORTED_TAGS.has(tag)) found.add(tag);
    else for (const attribute of lostAttributes(element)) found.add(attribute);
  }

  return { unsupported: Array.from(found) };
}

export function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][a-z0-9]*[\s>/]/i.test(value);
}

/** 有沒有段落層級的結構。只有行內標籤（`<strong>`、`<a>`）的內容仍要靠換行分段。 */
function hasBlocks(value: string): boolean {
  return /<(p|h[1-6]|ul|ol|li|table|blockquote|div|section|aside|figure|dl|br|img)\b/i.test(value);
}

/**
 * 交給編輯器的初始內容。沒有段落結構的（直接貼進來的文字，可能夾著幾個 `<strong>`）逐行轉成 `<p>`；
 * 純文字的 `<`、`&` 要先跳脫，夾著行內標籤的則原樣保留標籤。已經有段落結構的 HTML 原樣交出。
 */
export function toEditorHtml(value: string): string {
  if (!value.trim() || hasBlocks(value)) return value;

  const plain = !looksLikeHtml(value);

  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${plain ? escapeHtml(line) : line}</p>`)
    .join('');
}

/** TipTap 的 `getHTML()` → 要存進資料庫的 HTML。 */
export function cleanEditorHtml(html: string): string {
  const body = parse(html);

  for (const table of Array.from(body.querySelectorAll('table'))) {
    tidyTable(table);
  }

  // 只有一段文字的清單項目與儲存格，不留那層 <p>：前台 `.vr-prose p` 的字級比 li／td 大，
  // 多包一層會讓清單和表格的字變大、表格失去等寬字。
  for (const cell of Array.from(body.querySelectorAll('li, th, td'))) {
    const only = cell.children.length === 1 ? cell.firstElementChild : null;
    if (only?.tagName === 'P' && cell.childNodes.length === 1) {
      only.replaceWith(...Array.from(only.childNodes));
    }
  }

  // 空段落：編輯器在表格後面自動補的那一行、或連按兩次 Enter 留下的。前台 `.vr-prose`
  // 每個區塊之間已經有固定間距，空的 <p> 只會多出一段莫名的空白。
  for (const paragraph of Array.from(body.children)) {
    if (paragraph.tagName === 'P' && paragraph.childNodes.length === 0) paragraph.remove();
  }

  assignHeadingIds(body);

  return body.innerHTML;
}

function tidyTable(table: HTMLTableElement) {
  table.removeAttribute('style');
  table.querySelectorAll('colgroup').forEach((group) => group.remove());

  for (const cell of Array.from(table.querySelectorAll('th, td'))) {
    cell.removeAttribute('style');
    cell.removeAttribute('colwidth');
    if (cell.getAttribute('colspan') === '1') cell.removeAttribute('colspan');
    if (cell.getAttribute('rowspan') === '1') cell.removeAttribute('rowspan');
  }

  // TipTap 把所有列都放進 tbody。開頭整列都是 th 的列移回 thead，
  // 前台的斑馬紋（tbody tr:nth-child(even)）才不會把標題列算進去。
  if (table.tHead) return;
  const tbody = table.tBodies[0];
  if (!tbody) return;

  const headerRows: HTMLTableRowElement[] = [];
  for (const row of Array.from(tbody.rows)) {
    const cells = Array.from(row.cells);
    if (cells.length > 0 && cells.every((cell) => cell.tagName === 'TH')) headerRows.push(row);
    else break;
  }

  if (headerRows.length > 0 && headerRows.length < tbody.rows.length) {
    const thead = table.createTHead();
    headerRows.forEach((row) => thead.appendChild(row));
  }
}

/**
 * 文章側欄目錄只收 `<h2 id="…">`。編輯者不會去想錨點，所以沒有 id 的 h2 在這裡補上：
 * 英文標題轉成 slug，中文標題用 `section-N`。已經有的 id 一律不動——改了就是讓別人
 * 分享出去的 `#錨點` 連結失效。
 */
function assignHeadingIds(body: HTMLElement) {
  const taken = new Set(Array.from(body.querySelectorAll('[id]')).map((element) => element.id));
  const headings = Array.from(body.querySelectorAll('h2'));

  headings.forEach((heading, index) => {
    if (heading.id) return;

    const base = slugify(heading.textContent ?? '') || `section-${index + 1}`;
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;

    heading.id = id;
    taken.add(id);
  });
}

function slugify(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^\s*\d+[.)、]\s*/, '') // 「1. Two mechanisms」的編號不進錨點
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 6)
    .join('-');

  // 中文標題去掉非 ASCII 之後只剩零星英數（例如「第 2 章」→ 2），太短的不當作有意義的 slug；
  // 「EUDR 管的是什麼」→ eudr 則照用。
  return slug.length >= 3 ? slug : '';
}

function parse(html: string): HTMLElement {
  return new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html').body;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
