using VicRound.Api.Common;

namespace VicRound.Api.Tests;

/// <summary>編輯者貼進來的 Google 地圖嵌入碼（整段 iframe 或單純網址）都要收斂成同一個 <c>src</c>。</summary>
public class GoogleMapEmbedsTests
{
    private const string Embed =
        "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3614.5!2d121.52!3d25.05!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1szh-TW!2stw!4v1700000000000";

    [Fact]
    public void Extracts_src_from_the_copied_iframe_html()
    {
        var html =
            $"""<iframe src="{Embed.Replace("&", "&amp;")}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>""";

        Assert.Equal(Embed, GoogleMapEmbeds.Parse(html));
    }

    [Theory]
    [InlineData(Embed)]
    [InlineData("  " + Embed + "  ")]
    [InlineData("https://google.com/maps/embed?pb=!1m18!1m12!1m3!1d3614.5!2d121.52!3d25.05!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!5e0!3m2!1szh-TW!2stw!4v1700000000000")]
    public void Accepts_a_plain_embed_url(string input) =>
        Assert.Equal(Embed, GoogleMapEmbeds.Parse(input));

    [Theory]
    [InlineData("https://www.google.com/maps/d/embed?mid=1AbCdEf&ehbc=2E312F")]
    [InlineData("https://www.google.com/maps/d/u/0/embed?mid=1AbCdEf&ehbc=2E312F")]
    [InlineData("<iframe src='https://www.google.com/maps/d/embed?mid=1AbCdEf&amp;ehbc=2E312F' width='640' height='480'></iframe>")]
    public void Accepts_my_maps(string input) =>
        Assert.StartsWith("https://www.google.com/maps/d/", GoogleMapEmbeds.Parse(input));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("http://www.google.com/maps/embed?pb=!1m18")]           // 不是 https
    [InlineData("https://evil.example/maps/embed?pb=!1m18")]            // 不是 Google 網域
    [InlineData("https://www.google.com.evil.example/maps/embed?pb=1")]
    [InlineData("https://www.google.com/maps/place/Taipei")]            // 分享連結，不是嵌入
    [InlineData("https://maps.app.goo.gl/abcdef")]                      // 短網址，不能嵌
    [InlineData("https://www.google.com/maps/embed")]                   // 沒有參數
    [InlineData("<iframe width='600'></iframe>")]                       // 沒有 src
    [InlineData("<iframe src=\"https://evil.example/\"></iframe>")]
    [InlineData("javascript:alert(1)")]
    public void Rejects_anything_else(string? input) =>
        Assert.Null(GoogleMapEmbeds.Parse(input));

    [Fact]
    public void Require_clears_on_blank_and_throws_on_garbage()
    {
        Assert.Null(GoogleMapEmbeds.Require("   "));
        Assert.Throws<AppException>(() => GoogleMapEmbeds.Require("https://example.com"));
    }
}
