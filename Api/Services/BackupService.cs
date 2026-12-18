using System.Data;
using System.Globalization;
using System.IO.Compression;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using VicRound.Api.Common;
using VicRound.Api.Data;

namespace VicRound.Api.Services;

/// <summary>
/// 一次備份工作的狀態，存成 <c>backups/jobs/{Id}.json</c>。<b>不進資料庫</b>：備份本身就在讀整個資料庫，
/// 狀態另放才不會互相影響，也不必為一顆按鈕加 migration。
/// </summary>
public sealed class BackupJob
{
    public required string Id { get; init; }

    /// <summary><see cref="BackupStatus"/> 的值。</summary>
    public string Status { get; set; } = BackupStatus.Queued;

    public DateTime CreatedAt { get; init; }
    public DateTime? StartedAt { get; set; }
    public DateTime? FinishedAt { get; set; }

    public Guid? CreatedById { get; init; }
    public string? CreatedByName { get; init; }

    /// <summary>zip 在 <c>backups</c> 容器裡的路徑；開始執行前為 null。</summary>
    public string? FilePath { get; set; }

    public long? SizeBytes { get; set; }
    public int? TableCount { get; set; }
    public long? RowCount { get; set; }
    public int? FileCount { get; set; }
    public string? Error { get; set; }
}

public static class BackupStatus
{
    public const string Queued = "queued";
    public const string Running = "running";
    public const string Done = "done";
    public const string Failed = "failed";
}

/// <summary>
/// 資料備份（網站設定，2026-12-18）：整個資料庫轉 JSON，加上所有上傳檔容器的原檔，打包成一個 zip。
/// <para>
/// <b>為什麼走背景工作</b>：Functions 的 HTTP 請求約 230 秒就會被切斷，而圖片只會越來越多。
/// 所以按鈕只負責寫一個 queued 狀態檔（<see cref="EnqueueAsync"/>）；<see cref="Functions.BackupFunction"/>
/// 每分鐘撿一次，把 zip <b>串流</b>寫進私有的 <c>backups</c> 容器——不在記憶體或暫存檔裡組整包。
/// 完成後後台拿一條 15 分鐘的 SAS 連結，讓瀏覽器直接從 Blob 下載。
/// </para>
/// <para>
/// <b>只做匯出，不做還原。</b><c>manifest.json</c> 記下最新的 MigrationId 與每張表的筆數，
/// 日後要還原時才知道這份資料對應哪一版 schema。
/// </para>
/// </summary>
public sealed class BackupService(
    VicRoundDbContext db,
    IBackupBlobStore blobs,
    ILogger<BackupService> logger)
{
    /// <summary>保留最近幾份；更舊的在下一份結束時連同 zip 一起刪掉。</summary>
    public const int KeepCount = 5;

    /// <summary>
    /// 排隊或執行中超過這麼久就視為已中斷。Function 執行到一半被回收時狀態檔會停在 running，
    /// 不這樣處理的話「已有備份進行中」會永遠擋住下一次。比 <c>functionTimeout</c>（1 小時）寬一倍。
    /// </summary>
    public static readonly TimeSpan StaleAfter = TimeSpan.FromHours(2);

    private const string JobsPrefix = "jobs/";

    internal static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    private static readonly JsonSerializerOptions IndentedJson = new(Json) { WriteIndented = true };

    // ── 狀態檔 ──────────────────────────────────────────────────────────

    /// <summary>新到舊。逾時的工作在回傳前就標成失敗（見 <see cref="MarkStale"/>）。</summary>
    public async Task<IReadOnlyList<BackupJob>> ListJobsAsync(CancellationToken ct = default)
    {
        var entries = await blobs.ListAsync(BackupContainers.Backups, JobsPrefix, ct);
        var jobs = new List<BackupJob>();

        foreach (var entry in entries.Where(e => e.Name.EndsWith(".json", StringComparison.Ordinal)))
        {
            if (await LoadAsync(entry.Name, ct) is { } job)
            {
                jobs.Add(MarkStale(job, Clock.UtcNow));
            }
        }

        return jobs.OrderByDescending(j => j.CreatedAt).ToList();
    }

    public async Task<BackupJob?> GetJobAsync(string id, CancellationToken ct = default) =>
        await LoadAsync(JobPath(id), ct) is { } job ? MarkStale(job, Clock.UtcNow) : null;

    private async Task<BackupJob?> LoadAsync(string path, CancellationToken ct)
    {
        var text = await blobs.ReadTextAsync(BackupContainers.Backups, path, ct);
        if (text is null)
        {
            return null;
        }

        try
        {
            return JsonSerializer.Deserialize<BackupJob>(text, Json);
        }
        catch (JsonException e)
        {
            logger.LogWarning(e, "備份狀態檔讀不懂，略過：{Path}", path);
            return null;
        }
    }

    // 狀態檔一律不吃呼叫端的 CancellationToken：host 關機時也要把 failed 寫回去。
    private Task SaveAsync(BackupJob job) =>
        blobs.WriteTextAsync(BackupContainers.Backups, JobPath(job.Id), JsonSerializer.Serialize(job, Json), CancellationToken.None);

    private static string JobPath(string id) => $"{JobsPrefix}{id}.json";

    /// <summary>只改回傳的物件、不寫回：判斷依據是時間，下次讀到的結果一樣。</summary>
    internal static BackupJob MarkStale(BackupJob job, DateTime utcNow)
    {
        if (IsActive(job) && utcNow - job.CreatedAt > StaleAfter)
        {
            job.Status = BackupStatus.Failed;
            job.Error ??= "逾時未完成（執行中斷），請重新建立。";
        }

        return job;
    }

    private static bool IsActive(BackupJob job) => job.Status is BackupStatus.Queued or BackupStatus.Running;

    /// <summary>Id 是 <c>Guid.ToString("N")</c>：32 位小寫 hex。先驗格式，路徑參數才不會被拼進 Blob 路徑。</summary>
    public static bool IsValidId(string? id) =>
        id is { Length: 32 } && id.All(char.IsAsciiHexDigitLower);

    // ── 排隊 ────────────────────────────────────────────────────────────

    /// <summary>寫一個 queued 狀態檔就回來，等 Timer 撿走。已有排隊或執行中的工作時回 null（呼叫端回 409）。</summary>
    public async Task<BackupJob?> EnqueueAsync(Guid? userId, string? userName, CancellationToken ct = default)
    {
        // 兩個人同時按仍可能各排一份；Timer 是單例、一次只跑一份，第二份會接著跑完，不會壞資料。
        var jobs = await ListJobsAsync(ct);
        if (jobs.Any(IsActive))
        {
            return null;
        }

        var job = new BackupJob
        {
            Id = Guid.NewGuid().ToString("N"),
            CreatedAt = Clock.UtcNow,
            CreatedById = userId,
            CreatedByName = userName,
        };
        await SaveAsync(job);

        logger.LogInformation("資料備份已排隊：{Id}，操作者 {UserId}", job.Id, userId);
        return job;
    }

    // ── 下載連結 ────────────────────────────────────────────────────────

    public Uri CreateDownloadLink(BackupJob job, TimeSpan lifetime) =>
        blobs.CreateReadLink(
            BackupContainers.Backups,
            job.FilePath!,
            lifetime,
            $"vicround-backup-{Clock.ToTaipei(job.CreatedAt):yyyyMMdd-HHmmss}.zip",
            "application/zip");

    // ── 執行（BackupFunction 每分鐘呼叫一次）────────────────────────────

    /// <summary>撿最早一份 queued 的工作來跑；沒有就什麼都不做——絕大多數的呼叫都是這種情況。</summary>
    public async Task RunPendingAsync(CancellationToken ct)
    {
        var next = (await ListJobsAsync(ct))
            .Where(j => j.Status == BackupStatus.Queued)
            .MinBy(j => j.CreatedAt);

        if (next is not null)
        {
            await RunAsync(next, ct);
        }
    }

    private async Task RunAsync(BackupJob job, CancellationToken ct)
    {
        job.Status = BackupStatus.Running;
        job.StartedAt = Clock.UtcNow;
        job.FilePath = $"{Clock.ToTaipei(job.CreatedAt):yyyyMMdd-HHmmss}-{job.Id}.zip";
        job.Error = null;
        await SaveAsync(job);

        try
        {
            var (manifest, size) = await WriteZipAsync(job, ct);

            job.Status = BackupStatus.Done;
            job.FinishedAt = Clock.UtcNow;
            job.SizeBytes = size;
            job.TableCount = manifest.Tables.Count;
            job.RowCount = manifest.Tables.Sum(t => t.Rows);
            job.FileCount = manifest.Containers.Sum(c => c.Files);
            await SaveAsync(job);

            logger.LogInformation(
                "資料備份完成：{Id}，{Tables} 張表 {Rows} 列、{Files} 個檔案、{Bytes} bytes",
                job.Id, job.TableCount, job.RowCount, job.FileCount, job.SizeBytes);
        }
        catch (Exception e)
        {
            // 不往上拋：平台會把失敗的 Function 重試好幾次，而一份失敗的備份重跑只是多花幾倍時間與流量。
            // 原因寫進狀態檔，後台看得到，要不要重來由操作者決定。
            logger.LogError(e, "資料備份失敗：{Id}", job.Id);

            job.Status = BackupStatus.Failed;
            job.FinishedAt = Clock.UtcNow;
            job.Error = e.Message.Length > 300 ? e.Message[..300] : e.Message;
            await SaveAsync(job);

            // 半成品不留：寫入串流關閉時會把已寫的區塊提交出去，不刪就可能被當成完整備份下載。
            await blobs.DeleteAsync(BackupContainers.Backups, job.FilePath, CancellationToken.None);
        }

        await PruneAsync();
    }

    internal sealed record TableManifest(string Name, long Rows);

    internal sealed record ContainerManifest(string Name, int Files, long Bytes, int Missing);

    internal sealed record Manifest(
        string Format,
        DateTime CreatedAtUtc,
        string? CreatedBy,
        string? LatestMigration,
        bool ConsistentSnapshot,
        List<TableManifest> Tables,
        List<ContainerManifest> Containers);

    /// <summary>寫出整份 zip，回傳 manifest 與檔案大小。</summary>
    private async Task<(Manifest Manifest, long Bytes)> WriteZipAsync(BackupJob job, CancellationToken ct)
    {
        Manifest manifest;
        long size;

        await using (var blobStream = await blobs.OpenWriteAsync(BackupContainers.Backups, job.FilePath!, "application/zip", ct))
        await using (var counted = new CountingStream(blobStream))
        {
            // Create 模式可寫進不能 seek 的串流：每個 entry 以 data descriptor 收尾，不必回頭改標頭。
            // 代價是 entry.Length 讀不到，大小一律靠 CountingStream 自己數。
            await using (var zip = await ZipArchive.CreateAsync(counted, ZipArchiveMode.Create, leaveOpen: true, entryNameEncoding: null, ct))
            {
                var (tables, latestMigration, snapshot) = await WriteDatabaseAsync(zip, ct);

                var containers = new List<ContainerManifest>();
                foreach (var container in BackupContainers.Sources)
                {
                    ct.ThrowIfCancellationRequested();
                    containers.Add(await WriteContainerAsync(zip, container, ct));
                }

                manifest = new Manifest(
                    Format: "VicRound backup v1 — db/{schema}.{table}.json：每張表一個 JSON 陣列（欄位照資料庫原名，"
                        + "datetime 不帶時區、varbinary 為 base64）；blobs/{container}/{相對路徑}：Blob 原檔",
                    CreatedAtUtc: job.CreatedAt,
                    CreatedBy: job.CreatedByName,
                    LatestMigration: latestMigration,
                    ConsistentSnapshot: snapshot,
                    Tables: tables,
                    Containers: containers);

                var entry = zip.CreateEntry("manifest.json", CompressionLevel.Optimal);
                await using var es = await entry.OpenAsync(ct);
                await JsonSerializer.SerializeAsync(es, manifest, IndentedJson, ct);
            }

            // 中央目錄在 zip 關閉時才寫出；之後的位元組數才是整份檔案的大小。
            size = counted.BytesWritten;
        }

        return (manifest, size);
    }

    /// <summary>
    /// 每張表一個 <c>db/{schema}.{table}.json</c>。能開 SNAPSHOT 交易就在同一個快照裡讀完所有表
    /// （Azure SQL 預設開啟 ALLOW_SNAPSHOT_ISOLATION），跨表的外鍵才會對得上；本機沒開就退回逐表讀，
    /// 並在 manifest 註明。交易只包資料庫這段——打包 Blob 可能要好幾分鐘，不必一路佔著版本儲存區。
    /// </summary>
    private async Task<(List<TableManifest> Tables, string? LatestMigration, bool Snapshot)> WriteDatabaseAsync(
        ZipArchive zip, CancellationToken ct)
    {
        await using var conn = new SqlConnection(db.Database.GetConnectionString());
        await conn.OpenAsync(ct);

        // 先問資料庫有沒有開，不靠攔例外：快照交易要等到第一次碰資料表才檢查設定，
        // 那時已經寫了半個 zip entry，退不回來。
        await using var probe = new SqlCommand(
            "SELECT snapshot_isolation_state FROM sys.databases WHERE name = DB_NAME()", conn);
        var snapshotAllowed = Convert.ToInt32(await probe.ExecuteScalarAsync(ct), CultureInfo.InvariantCulture) == 1;

        if (!snapshotAllowed)
        {
            logger.LogInformation("資料庫未開啟 ALLOW_SNAPSHOT_ISOLATION，改為逐表讀取。");
        }

        SqlTransaction? tx = snapshotAllowed ? conn.BeginTransaction(IsolationLevel.Snapshot) : null;

        try
        {
            var tables = new List<TableManifest>();
            foreach (var (schema, table) in TableNames())
            {
                ct.ThrowIfCancellationRequested();
                var rows = await WriteTableAsync(zip, conn, tx, schema, table, ct);
                tables.Add(new TableManifest($"{schema}.{table}", rows));
            }

            await using var cmd = new SqlCommand(
                "SELECT TOP 1 MigrationId FROM dbo.__EFMigrationsHistory ORDER BY MigrationId DESC", conn, tx);
            var latest = await cmd.ExecuteScalarAsync(ct) as string;

            if (tx is not null)
            {
                await tx.CommitAsync(ct);
            }

            return (tables, latest, tx is not null);
        }
        finally
        {
            await (tx?.DisposeAsync() ?? ValueTask.CompletedTask);
        }
    }

    /// <summary>
    /// 要匯出的表：從 EF 模型取，新增的表自動納入，不必另外維護清單。
    /// 再補上 <c>__EFMigrationsHistory</c>——它不在模型裡，卻是判斷 schema 版本唯一的依據。
    /// </summary>
    internal IReadOnlyList<(string Schema, string Table)> TableNames() => TableNames(db.Model);

    internal static IReadOnlyList<(string Schema, string Table)> TableNames(Microsoft.EntityFrameworkCore.Metadata.IModel model)
    {
        var names = model.GetEntityTypes()
            .Where(t => t.GetTableName() is not null && t.GetViewName() is null)
            .Select(t => (Schema: t.GetSchema() ?? "dbo", Table: t.GetTableName()!))
            .Distinct()
            .OrderBy(t => t.Schema, StringComparer.Ordinal)
            .ThenBy(t => t.Table, StringComparer.Ordinal)
            .ToList();

        names.Add(("dbo", "__EFMigrationsHistory"));
        return names;
    }

    private static async Task<long> WriteTableAsync(
        ZipArchive zip, SqlConnection conn, SqlTransaction? tx, string schema, string table, CancellationToken ct)
    {
        var entry = zip.CreateEntry($"db/{schema}.{table}.json", CompressionLevel.Optimal);
        await using var es = await entry.OpenAsync(ct);
        await using var writer = new Utf8JsonWriter(es);

        // 名稱來自 EF 模型而不是輸入，仍照 QUOTENAME 的規則跳脫，防的是名稱本身含 ]。
        await using var cmd = new SqlCommand($"SELECT * FROM {Quote(schema)}.{Quote(table)}", conn, tx)
        {
            CommandTimeout = 300,
        };
        await using var reader = await cmd.ExecuteReaderAsync(CommandBehavior.SequentialAccess, ct);

        var columns = Enumerable.Range(0, reader.FieldCount).Select(reader.GetName).ToArray();
        long rows = 0;

        writer.WriteStartArray();
        while (await reader.ReadAsync(ct))
        {
            writer.WriteStartObject();
            for (var i = 0; i < columns.Length; i++)
            {
                writer.WritePropertyName(columns[i]);
                // SequentialAccess：欄位必須照順序讀，先問 null 再取值正好符合。
                WriteValue(writer, await reader.IsDBNullAsync(i, ct) ? null : reader.GetValue(i));
            }

            writer.WriteEndObject();

            // 定期沖出去：大表不會整份堆在 writer 的緩衝裡。
            if (++rows % 200 == 0)
            {
                await writer.FlushAsync(ct);
            }
        }

        writer.WriteEndArray();
        await writer.FlushAsync(ct);

        return rows;
    }

    private static string Quote(string name) => $"[{name.Replace("]", "]]", StringComparison.Ordinal)}]";

    internal static void WriteValue(Utf8JsonWriter w, object? value)
    {
        switch (value)
        {
            case null: w.WriteNullValue(); break;
            case string s: w.WriteStringValue(s); break;
            case bool b: w.WriteBooleanValue(b); break;
            case byte n: w.WriteNumberValue(n); break;
            case short n: w.WriteNumberValue(n); break;
            case int n: w.WriteNumberValue(n); break;
            case long n: w.WriteNumberValue(n); break;
            case decimal n: w.WriteNumberValue(n); break;
            case double n: w.WriteNumberValue(n); break;
            case float n: w.WriteNumberValue(n); break;
            case Guid g: w.WriteStringValue(g); break;
            // datetime2 沒有時區；照原值輸出、不加 Z，免得還原時被當成 UTC 再換算一次。
            case DateTime d: w.WriteStringValue(d.ToString("yyyy-MM-ddTHH:mm:ss.FFFFFFF", CultureInfo.InvariantCulture)); break;
            case DateTimeOffset d: w.WriteStringValue(d); break;
            case TimeSpan t: w.WriteStringValue(t.ToString("c", CultureInfo.InvariantCulture)); break;
            case byte[] bytes: w.WriteBase64StringValue(bytes); break;
            default: w.WriteStringValue(Convert.ToString(value, CultureInfo.InvariantCulture)); break;
        }
    }

    private async Task<ContainerManifest> WriteContainerAsync(ZipArchive zip, string container, CancellationToken ct)
    {
        var items = await blobs.ListAsync(container, prefix: null, ct);
        int files = 0, missing = 0;
        long bytes = 0;

        foreach (var item in items.OrderBy(i => i.Name, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested();

            // 列出之後、下載之前被刪掉（編輯者剛好換圖）就略過並記數，不讓一個檔案拖垮整份備份。
            await using var source = await blobs.OpenReadAsync(container, item.Name, ct);
            if (source is null)
            {
                missing++;
                continue;
            }

            var entry = zip.CreateEntry($"blobs/{container}/{item.Name}", CompressionLevelFor(item.Name, item.ContentType));
            await using (var es = await entry.OpenAsync(ct))
            await using (var counted = new CountingStream(es))
            {
                await source.CopyToAsync(counted, ct);
                bytes += counted.BytesWritten;
            }

            files++;
        }

        return new ContainerManifest(container, files, bytes, missing);
    }

    private static readonly HashSet<string> TextExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".json", ".svg", ".txt", ".csv", ".xml", ".html", ".htm", ".css", ".js", ".md",
    };

    /// <summary>
    /// 只壓文字類（JSON、SVG…）。圖片、PDF、影片、壓縮檔本身已經壓過，再壓只是白花 CPU 與時間。
    /// </summary>
    internal static CompressionLevel CompressionLevelFor(string name, string? contentType)
    {
        var type = contentType?.Split(';')[0].Trim().ToLowerInvariant();
        var isText = TextExtensions.Contains(Path.GetExtension(name))
            || type is not null && (type.StartsWith("text/", StringComparison.Ordinal)
                || type is "application/json" or "image/svg+xml" or "application/xml");

        return isText ? CompressionLevel.Optimal : CompressionLevel.NoCompression;
    }

    // ── 保留份數 ────────────────────────────────────────────────────────

    /// <summary>只留最近 <see cref="KeepCount"/> 份已結束的（不論成敗），更舊的連同 zip 一起刪。</summary>
    private async Task PruneAsync()
    {
        try
        {
            var jobs = await ListJobsAsync();
            foreach (var old in SelectPrunable(jobs))
            {
                if (old.FilePath is not null)
                {
                    await blobs.DeleteAsync(BackupContainers.Backups, old.FilePath, CancellationToken.None);
                }

                await blobs.DeleteAsync(BackupContainers.Backups, JobPath(old.Id), CancellationToken.None);
                logger.LogInformation("已刪除舊備份：{Id}", old.Id);
            }
        }
        catch (Exception e)
        {
            // 清不掉舊備份不影響這一份；Storage 的 lifecycle 規則是第二道防線。
            logger.LogWarning(e, "清除舊備份失敗");
        }
    }

    /// <param name="jobs">已套用 <see cref="MarkStale"/> 的清單。</param>
    internal static IEnumerable<BackupJob> SelectPrunable(IEnumerable<BackupJob> jobs) =>
        jobs.Where(j => !IsActive(j)).OrderByDescending(j => j.CreatedAt).Skip(KeepCount);

    /// <summary>
    /// 計算實際寫出的位元組數（不負責關閉內層串流）。Blob 寫入串流與 Create 模式的 zip entry 都讀不到 Length。
    /// </summary>
    private sealed class CountingStream(Stream inner) : Stream
    {
        public long BytesWritten { get; private set; }

        public override bool CanRead => false;
        public override bool CanSeek => false;
        public override bool CanWrite => true;
        public override long Length => throw new NotSupportedException();

        public override long Position
        {
            get => BytesWritten;
            set => throw new NotSupportedException();
        }

        public override void Write(byte[] buffer, int offset, int count)
        {
            inner.Write(buffer, offset, count);
            BytesWritten += count;
        }

        public override void Write(ReadOnlySpan<byte> buffer)
        {
            inner.Write(buffer);
            BytesWritten += buffer.Length;
        }

        public override async ValueTask WriteAsync(ReadOnlyMemory<byte> buffer, CancellationToken cancellationToken = default)
        {
            await inner.WriteAsync(buffer, cancellationToken);
            BytesWritten += buffer.Length;
        }

        public override Task WriteAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) =>
            WriteAsync(buffer.AsMemory(offset, count), cancellationToken).AsTask();

        public override void Flush() => inner.Flush();

        public override Task FlushAsync(CancellationToken cancellationToken) => inner.FlushAsync(cancellationToken);

        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();

        public override void SetLength(long value) => throw new NotSupportedException();
    }
}
