using System.IO.Compression;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using VicRound.Api.Common;
using VicRound.Api.Data;
using VicRound.Api.Models.Entities;
using VicRound.Api.Services;
using Xunit;

namespace VicRound.Api.Tests;

/// <summary>
/// 資料備份的判斷規則。這些錯了不會當場壞掉：逾時判斷錯會讓「建立備份」永遠被擋，
/// 保留份數錯會把正在跑的那份刪掉，權限錯會讓 Editor 拿到全站個資。
/// </summary>
public class BackupServiceTests
{
    private static readonly DateTime Now = new(2026, 12, 18, 8, 0, 0, DateTimeKind.Utc);

    private static BackupJob Job(string status, TimeSpan age, string? id = null) => new()
    {
        Id = id ?? Guid.NewGuid().ToString("N"),
        Status = status,
        CreatedAt = Now - age,
    };

    [Theory]
    [InlineData("0123456789abcdef0123456789abcdef", true)]
    [InlineData("0123456789ABCDEF0123456789ABCDEF", false)]   // 大寫：Guid "N" 不會產生
    [InlineData("0123456789abcdef0123456789abcde", false)]    // 31 位
    [InlineData("0123456789abcdef0123456789abcdeg", false)]   // 非 hex
    [InlineData("../jobs/0123456789abcdef0123456789", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void Id_must_be_32_lowercase_hex(string? id, bool valid) =>
        Assert.Equal(valid, BackupService.IsValidId(id));

    [Theory]
    [InlineData(BackupStatus.Queued)]
    [InlineData(BackupStatus.Running)]
    public void Active_job_older_than_two_hours_shows_as_failed(string status)
    {
        var job = BackupService.MarkStale(Job(status, TimeSpan.FromHours(2) + TimeSpan.FromMinutes(1)), Now);

        Assert.Equal(BackupStatus.Failed, job.Status);
        Assert.NotNull(job.Error);
    }

    [Fact]
    public void Active_job_within_two_hours_is_left_alone()
    {
        var job = BackupService.MarkStale(Job(BackupStatus.Running, TimeSpan.FromMinutes(90)), Now);

        Assert.Equal(BackupStatus.Running, job.Status);
        Assert.Null(job.Error);
    }

    [Fact]
    public void Old_finished_job_keeps_its_own_status()
    {
        var job = BackupService.MarkStale(Job(BackupStatus.Done, TimeSpan.FromDays(10)), Now);

        Assert.Equal(BackupStatus.Done, job.Status);
    }

    [Fact]
    public void Prune_keeps_the_newest_five_finished_and_never_touches_active()
    {
        var finished = Enumerable.Range(1, 7)
            .Select(i => Job(i % 2 == 0 ? BackupStatus.Failed : BackupStatus.Done, TimeSpan.FromHours(i), $"job{i}"))
            .ToList();
        var running = Job(BackupStatus.Running, TimeSpan.FromMinutes(1), "running");

        var pruned = BackupService.SelectPrunable([running, .. finished]).Select(j => j.Id).ToList();

        Assert.Equal(["job6", "job7"], pruned);
    }

    [Theory]
    [InlineData("products/hero.jpg", "image/jpeg", CompressionLevel.NoCompression)]
    [InlineData("docs/spec.pdf", "application/pdf", CompressionLevel.NoCompression)]
    [InlineData("video/intro.mp4", null, CompressionLevel.NoCompression)]
    [InlineData("icons/logo.svg", "image/svg+xml", CompressionLevel.Optimal)]
    [InlineData("data/export.json", null, CompressionLevel.Optimal)]
    [InlineData("readme", "text/plain; charset=utf-8", CompressionLevel.Optimal)]
    public void Only_text_is_compressed(string name, string? contentType, CompressionLevel expected) =>
        Assert.Equal(expected, BackupService.CompressionLevelFor(name, contentType));

    [Fact]
    public void Table_list_comes_from_the_model_plus_migration_history()
    {
        var options = new DbContextOptionsBuilder<VicRoundDbContext>()
            .UseSqlServer("Server=design-time;Database=VicRound;Trusted_Connection=True")
            .Options;
        using var context = new VicRoundDbContext(options);
        var model = context.GetService<IDesignTimeModel>().Model;

        var tables = BackupService.TableNames(model);

        Assert.Contains(("dbo", "__EFMigrationsHistory"), tables);
        Assert.Contains(tables, t => t.Table == "Members");
        Assert.Contains(tables, t => t.Table == "Users");
        Assert.Equal(tables.Count, tables.Distinct().Count());

        var modelTables = model.GetEntityTypes()
            .Where(t => t.GetTableName() is not null && t.GetViewName() is null)
            .Select(t => t.GetTableName())
            .Distinct()
            .Count();
        Assert.Equal(modelTables + 1, tables.Count);
    }

    [Theory]
    [InlineData(PermissionCodes.SettingsView)]
    [InlineData(PermissionCodes.SettingsEdit)]
    public void Settings_are_admin_only(string code)
    {
        Assert.True(AdminPermissions.Allows([RoleNames.Admin], code));
        Assert.False(AdminPermissions.Allows([RoleNames.Editor], code));
        Assert.False(AdminPermissions.Allows([], code));
    }

    [Fact]
    public void Download_name_uses_taipei_time()
    {
        var taipei = Clock.ToTaipei(new DateTime(2026, 12, 18, 17, 30, 0, DateTimeKind.Utc));

        Assert.Equal(new DateTime(2026, 12, 19, 1, 30, 0), taipei);
    }
}
