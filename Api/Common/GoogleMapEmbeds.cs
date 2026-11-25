using System.Net;
using System.Text.RegularExpressions;

namespace VicRound.Api.Common;

/// <summary>
/// 把編輯者貼進來的 Google 地圖嵌入碼收斂成 iframe 的 <c>src</c>。
///
/// <para>
/// Google 地圖「分享 → 嵌入地圖」給的是整段 <c>&lt;iframe src="…"&gt;</c> HTML，編輯者多半整段貼上；
/// 只貼網址也接受。HTML 裡的 <c>&amp;amp;</c> 會還原成 <c>&amp;</c>。
/// </para>
///
/// <para>
/// 這個值會原封不動變成公開頁面上的 iframe，所以只收 Google 地圖的兩種嵌入路徑：
/// 一般地點／路線的 <c>/maps/embed</c>，以及可放多個標記的 My Maps <c>/maps/d/embed</c>。
/// 其他網域、其他路徑一律不收——不讓後台變成在前台嵌任意網頁的入口。
/// </para>
/// </summary>
public static partial class GoogleMapEmbeds
{
    [GeneratedRegex("""src\s*=\s*["']([^"']+)["']""", RegexOptions.IgnoreCase)]
    private static partial Regex IframeSrc();

    /// <summary>My Maps 登入狀態下複製的網址會多一段 <c>/u/0</c>。</summary>
    [GeneratedRegex("^/maps(/d(/u/\\d+)?)?/embed$")]
    private static partial Regex EmbedPath();

    private static readonly string[] Hosts = ["www.google.com", "google.com", "maps.google.com"];

    /// <summary>空字串回 <c>null</c>（清空欄位）；看不出是 Google 地圖嵌入時丟 400。</summary>
    public static string? Require(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return null;
        }

        return Parse(input) ?? throw AppException.BadRequest(
            ErrorCodes.ValidationFormat,
            "看不出這是 Google 地圖的嵌入碼。請在 Google 地圖按「分享 → 嵌入地圖 → 複製 HTML」，整段貼上即可。");
    }

    /// <summary>解析不出合法的嵌入網址時回 <c>null</c>。</summary>
    public static string? Parse(string? input)
    {
        var value = input?.Trim();
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        if (value.StartsWith('<'))
        {
            var match = IframeSrc().Match(value);
            if (!match.Success)
            {
                return null;
            }

            value = match.Groups[1].Value.Trim();
        }

        value = WebUtility.HtmlDecode(value);

        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps
            || !Hosts.Contains(uri.Host.ToLowerInvariant())
            || !EmbedPath().IsMatch(uri.AbsolutePath)
            || uri.Query.Length <= 1)
        {
            return null;
        }

        var normalized = $"https://www.google.com{uri.AbsolutePath}{uri.Query}";
        return normalized.Length <= MaxLength ? normalized : null;
    }

    /// <summary>與 <c>Locations.MapEmbedUrl</c> 的欄位長度一致。</summary>
    public const int MaxLength = 2048;
}
