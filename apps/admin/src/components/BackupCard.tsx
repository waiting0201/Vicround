import { useState } from 'react';
import { Badge, Button, Card, Icon, Table, type BadgeTone, type TableColumn } from '@/ui';
import { useToast } from '@/ui';
import { getBackupLink, type BackupJob, type BackupStatus } from '@/lib/api';
import { describeError } from '@/lib/errors';
import { formatBytes, formatTaipeiDateTime } from '@/lib/format';
import { useBackups, useCreateBackup } from '@/lib/queries';

/**
 * 網站設定 → 資料備份。
 *
 * <p>
 * 按鈕只負責**排隊**：後端每分鐘撿一次，把整個資料庫（JSON）與所有上傳檔打包成 zip，
 * 串流寫進私有的 Blob 容器。所以按下去不會等到檔案好，而是清單多一列「排隊中」，
 * 這一頁每 3 秒重抓一次，直到它變成完成或失敗（`useBackups`）。
 * </p>
 *
 * <p>
 * 下載不經過 API：先拿一條 15 分鐘有效的 SAS 網址，再讓瀏覽器用 `<a href>` 直接從 Blob
 * 下載——幾百 MB 的檔案用 `fetch` 收成 blob 會整包塞進分頁記憶體。
 * </p>
 */

/** 狀態色依 docs/admin-ui.md §7.1：進行中 info、完成 success、失敗 danger、排隊 neutral。 */
const STATUS: Record<BackupStatus, { label: string; tone: BadgeTone }> = {
  queued: { label: '排隊中', tone: 'neutral' },
  running: { label: '產生中', tone: 'info' },
  done: { label: '完成', tone: 'success' },
  failed: { label: '失敗', tone: 'danger' },
};

const count = new Intl.NumberFormat('zh-Hant');

export function BackupCard() {
  const { toast } = useToast();
  const query = useBackups();
  const create = useCreateBackup();
  const [downloading, setDownloading] = useState<string | null>(null);

  const jobs = query.data ?? [];
  const busy = jobs.some((job) => job.status === 'queued' || job.status === 'running');

  async function onCreate() {
    try {
      await create.mutateAsync();
      toast({ title: '備份已排入', description: '約一分鐘內開始產生，完成後可在下方清單下載。', variant: 'success' });
    } catch (error) {
      toast({ ...describeError(error, '沒有建立備份'), variant: 'danger' });
    }
  }

  async function onDownload(job: BackupJob) {
    setDownloading(job.id);
    try {
      const { url } = await getBackupLink(job.id);
      // 檔名由 SAS 的 Content-Disposition 決定；跨網域時 download 屬性會被瀏覽器忽略。
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.rel = 'noopener';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (error) {
      toast({ ...describeError(error, '拿不到下載連結'), variant: 'danger' });
    } finally {
      setDownloading(null);
    }
  }

  const columns: TableColumn<BackupJob>[] = [
    {
      key: 'createdAt',
      header: '建立時間（台北）',
      width: '12rem',
      render: (job) => <span className="tabular-nums text-[var(--fg-1)]">{formatTaipeiDateTime(job.createdAt)}</span>,
    },
    {
      key: 'status',
      header: '狀態',
      width: '7rem',
      render: (job) => (
        <span title={job.error ?? undefined}>
          <Badge tone={STATUS[job.status].tone} dot>
            {STATUS[job.status].label}
          </Badge>
        </span>
      ),
    },
    {
      key: 'content',
      header: '內容',
      render: (job) =>
        job.status === 'done' ? (
          <span className="tabular-nums text-[var(--fg-2)]">
            {count.format(job.tableCount ?? 0)} 張表・{count.format(job.rowCount ?? 0)} 筆・
            {count.format(job.fileCount ?? 0)} 個檔案
          </span>
        ) : job.status === 'failed' ? (
          <span className="line-clamp-2 text-xs text-[var(--danger-500)]">{job.error ?? '原因不明'}</span>
        ) : (
          <span className="text-[var(--fg-3)]">{job.status === 'queued' ? '等待開始…' : '打包中…'}</span>
        ),
    },
    {
      key: 'sizeBytes',
      header: '大小',
      width: '6rem',
      align: 'right',
      render: (job) => <span className="tabular-nums text-[var(--fg-2)]">{formatBytes(job.sizeBytes)}</span>,
    },
    {
      key: 'createdByName',
      header: '建立者',
      width: '11rem',
      render: (job) => <span className="whitespace-nowrap text-[var(--fg-2)]">{job.createdByName ?? '—'}</span>,
    },
    {
      key: 'actions',
      header: '',
      width: '6.5rem',
      align: 'right',
      render: (job) =>
        job.status === 'done' ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="download" size={14} />}
            loading={downloading === job.id}
            onClick={() => onDownload(job)}
          >
            下載
          </Button>
        ) : null,
    },
  ];

  return (
    <Card
      padding={false}
      title="資料備份"
      description="把整個資料庫（每張表一個 JSON）與所有上傳的圖片、文件打包成一個 zip。只保留最近 5 份，更舊的會自動刪除。"
      actions={
        <Button
          variant="primary"
          icon={<Icon name="plus" size={15} />}
          loading={create.isPending}
          disabled={busy || query.isLoading}
          title={busy ? '已有一份備份正在產生，完成後才能再建立。' : undefined}
          onClick={onCreate}
        >
          建立備份
        </Button>
      }
    >
      <div className="flex items-start gap-2 border-b border-[var(--border-1)] bg-[var(--danger-50)] px-5 py-3 text-sm text-[var(--danger-500)]">
        <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0" />
        <p>
          備份檔內含會員與詢問者的<strong className="font-semibold">個人資料</strong>及後台帳號的
          <strong className="font-semibold">密碼雜湊</strong>。請妥善保管，不要轉寄、上傳到雲端硬碟或放在共用電腦上。
        </p>
      </div>
      <Table
        columns={columns}
        rows={jobs}
        rowKey={(job) => job.id}
        loading={query.isLoading}
        skeletonRows={3}
        error={query.error ? (query.error as Error).message : null}
        onRetry={() => query.refetch()}
        emptyTitle="還沒有任何備份"
        emptyDescription="按右上角的「建立備份」產生第一份。"
      />
    </Card>
  );
}
