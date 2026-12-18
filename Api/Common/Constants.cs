namespace VicRound.Api.Common;

/// <summary>
/// JWT audience。兩套身分完全隔離，一方的 token 打另一方一律 401
/// （docs/database.md §14.1）。
/// </summary>
public static class TokenAudiences
{
    public const string Admin = "vicround-admin-api";
    public const string Member = "vicround-public-api";
}

public static class TokenIssuers
{
    public const string Admin = "vicround-admin";
    public const string Member = "vicround-account";
}

public static class Clock
{
    public static DateTime UtcNow => DateTime.UtcNow;

    /// <summary>台北時間（UTC+8，無日光節約）。IANA 名稱在 Linux／macOS 與 .NET 6+ 的 Windows 都認得。</summary>
    private static readonly TimeZoneInfo Taipei = TimeZoneInfo.FindSystemTimeZoneById("Asia/Taipei");

    /// <summary>UTC → 台北時間。只用在給人看的字串（檔名等），資料庫一律存 UTC。</summary>
    public static DateTime ToTaipei(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Taipei);
}
