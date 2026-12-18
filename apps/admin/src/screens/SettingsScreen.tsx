import { EmptyState, PageHeader } from '@/ui';
import { BackupCard } from '@/components/BackupCard';
import { useCurrentUser } from '@/lib/queries';

/**
 * 網站設定（`/settings`）。目前只有資料備份。
 *
 * <p>
 * 這一頁**不是** `SiteSettings` 那張表的編輯畫面——那組設定在 2026-10-23 拿掉了
 * （docs/admin-ui.md §5.7）。這裡放的是「整個網站層級、只有系統管理員能做」的操作，
 * 不在 `lib/resources.ts` 的 CRUD 單元裡。
 * </p>
 *
 * <p>
 * 側欄已經對 Editor 藏起來，但網址仍打得開；後端的 `settings.*` 權限只給 Admin，
 * 這裡先擋一層，Editor 才不會看到一張只會顯示 403 的卡片。
 * </p>
 */
export function SettingsScreen() {
  const me = useCurrentUser();
  const isAdmin = me.data?.roles?.includes('Admin') ?? false;

  return (
    <>
      <PageHeader title="網站設定" description="只有系統管理員看得到這一頁。" />
      {me.isLoading ? null : isAdmin ? (
        <BackupCard />
      ) : (
        <EmptyState title="權限不足" description="網站設定只開放給系統管理員（Admin）。" />
      )}
    </>
  );
}
