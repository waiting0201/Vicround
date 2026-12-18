using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using VicRound.Api.Common;
using VicRound.Api.Services;

namespace VicRound.Api.Handlers;

/// <summary>
/// 網站設定 → 資料備份（2026-12-18）。權限碼 <c>settings.*</c> 只有 Admin（超管）有：
/// zip 內含會員個資與密碼雜湊，Editor 連清單都不能看（<see cref="AdminPermissions"/>）。
/// </summary>
public sealed class AdminBackupHandler(BackupService backups, ILogger<AdminBackupHandler> logger)
{
    /// <summary>
    /// 下載連結的有效時間：只要夠瀏覽器開始下載。SAS 只在請求開始時檢查，下載途中過期不會中斷。
    /// </summary>
    private static readonly TimeSpan LinkLifetime = TimeSpan.FromMinutes(15);

    public async Task<IActionResult> ListAsync(HttpRequest req)
    {
        var jobs = await backups.ListJobsAsync(req.HttpContext.RequestAborted);

        CacheControl.NoStore(req.HttpContext.Response);
        return new OkObjectResult(ApiResponse.Ok(jobs.Select(ToDto)));
    }

    public async Task<IActionResult> CreateAsync(HttpRequest req)
    {
        var user = req.HttpContext.User;
        var job = await backups.EnqueueAsync(UserId(user), DisplayName(user), req.HttpContext.RequestAborted)
            ?? throw AppException.Conflict(ErrorCodes.ConflictState, "已有一份備份正在產生，請等它完成。");

        CacheControl.NoStore(req.HttpContext.Response);
        return new OkObjectResult(ApiResponse.Ok(ToDto(job), "備份已排入，約一分鐘內開始產生。"));
    }

    public async Task<IActionResult> LinkAsync(HttpRequest req, string id)
    {
        if (!BackupService.IsValidId(id))
        {
            throw AppException.NotFound("備份");
        }

        var job = await backups.GetJobAsync(id, req.HttpContext.RequestAborted);
        if (job is not { Status: BackupStatus.Done, FilePath: not null })
        {
            throw AppException.NotFound("備份");
        }

        var url = backups.CreateDownloadLink(job, LinkLifetime);

        // 沒有操作紀錄表（CLAUDE.md：No audit tables）；下載含個資的整包資料至少要在 App Insights 查得到。
        logger.LogWarning(
            "資料備份下載連結已簽發：{Id}，操作者 {UserId}，來源 {Ip}",
            job.Id, UserId(req.HttpContext.User), ClientIp.Of(req));

        CacheControl.NoStore(req.HttpContext.Response);
        return new OkObjectResult(ApiResponse.Ok(new
        {
            url = url.ToString(),
            expiresAt = Clock.UtcNow.Add(LinkLifetime),
        }));
    }

    /// <summary>不把 Blob 路徑與操作者 Id 外露給前端，只給畫面要用的欄位。</summary>
    private static object ToDto(BackupJob j) => new
    {
        j.Id,
        j.Status,
        j.CreatedAt,
        j.StartedAt,
        j.FinishedAt,
        j.CreatedByName,
        j.SizeBytes,
        j.TableCount,
        j.RowCount,
        j.FileCount,
        j.Error,
    };

    private static Guid? UserId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirst("sub")?.Value ?? user.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var id)
            ? id
            : null;

    private static string? DisplayName(ClaimsPrincipal user) =>
        user.FindFirst("name")?.Value
        ?? user.FindFirst(ClaimTypes.Name)?.Value
        ?? user.FindFirst("unique_name")?.Value;
}
