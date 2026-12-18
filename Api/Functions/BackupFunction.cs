using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;
using VicRound.Api.Services;

namespace VicRound.Api.Functions;

/// <summary>
/// 資料備份的背景工作（2026-12-18）：每分鐘看一次有沒有 queued 的備份，有就交給
/// <see cref="BackupService.RunPendingAsync"/>。<see cref="RouterFunction"/> 之外唯一的 Function。
/// <para>
/// <b>為什麼是 Timer 而不是 QueueTrigger</b>：佇列擴充套件會把需要 .NET 10
/// <c>Microsoft.Extensions.Options</c> 的 Azure SDK 拉進 host 端，整個 Function App 起不來
/// （NTI 2026-12-18 以 Core Tools 4.8.0 實測 5.4.0～5.5.6 全數失敗）。Timer 是<b>單例</b>——
/// 多個執行個體也只有一個在跑、上一次沒跑完不會再觸發——同時只產生一份備份，正好是要的行為。
/// 代價是按下按鈕後最多約一分鐘才開始。
/// </para>
/// <para>
/// 排程寫死、不走 <c>%Setting%</c>：設定漏設時 host 會在啟動時就失敗，為一顆備份按鈕賭整個 API 不划算。
/// 空跑一次只是列一次 <c>backups/jobs/</c>。執行時間不受 HTTP 的 230 秒限制，上限是
/// <c>host.json</c> 的 <c>functionTimeout</c>（1 小時）。
/// </para>
/// </summary>
public sealed class BackupFunction(BackupService backups, ILogger<BackupFunction> logger)
{
    [Function(nameof(BackupFunction))]
    public async Task RunAsync([TimerTrigger("0 */1 * * * *")] TimerInfo timer, CancellationToken ct)
    {
        if (timer.IsPastDue)
        {
            logger.LogInformation("BackupFunction 觸發延遲（前一份備份跑得比較久），照常檢查。");
        }

        await backups.RunPendingAsync(ct);
    }
}
