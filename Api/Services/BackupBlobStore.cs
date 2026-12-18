using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Blobs.Specialized;
using Azure.Storage.Sas;

namespace VicRound.Api.Services;

/// <summary>資料備份用到的容器。</summary>
public static class BackupContainers
{
    /// <summary>私有容器：狀態檔（<c>jobs/{id}.json</c>）與 zip。只能經 15 分鐘的 SAS 下載。</summary>
    public const string Backups = "backups";

    /// <summary>
    /// 要打包的容器：所有存放上傳檔的容器。<c>backups</c> 自己不在內——備份裡包舊備份只會越滾越大。
    /// 新增上傳容器時要加在這裡（<see cref="MediaContainers"/> 是唯一的容器清單）。
    /// </summary>
    public static readonly string[] Sources = [MediaContainers.Public, MediaContainers.MemberDocuments];
}

/// <param name="Name">容器內的相對路徑。</param>
public readonly record struct BackupBlobItem(string Name, string? ContentType, long? Length);

/// <summary>
/// 資料備份對 Blob 的存取。刻意不擴充 <see cref="IMediaStorage"/>：那支只管「上傳媒體、簽會員下載連結」，
/// 備份需要的是列舉、串流讀寫與狀態檔，混進去會讓媒體層多出一堆它用不到的能力。
/// </summary>
public interface IBackupBlobStore
{
    /// <summary>容器不存在時回空清單（例如尚未有人上傳過會員文件）。</summary>
    Task<IReadOnlyList<BackupBlobItem>> ListAsync(string container, string? prefix, CancellationToken ct);

    /// <summary>列出之後被刪掉時回 <c>null</c>，由呼叫端記成「消失的檔案」。</summary>
    Task<Stream?> OpenReadAsync(string container, string path, CancellationToken ct);

    /// <summary>串流寫入；容器不存在時以私有建立。</summary>
    Task<Stream> OpenWriteAsync(string container, string path, string contentType, CancellationToken ct);

    Task<string?> ReadTextAsync(string container, string path, CancellationToken ct);
    Task WriteTextAsync(string container, string path, string text, CancellationToken ct);
    Task DeleteAsync(string container, string path, CancellationToken ct);

    /// <summary>唯讀、短效、以附件形式下載的 SAS 連結。</summary>
    Uri CreateReadLink(string container, string path, TimeSpan lifetime, string downloadFileName, string contentType);
}

public sealed class BackupBlobStore(BlobServiceClient client) : IBackupBlobStore
{
    public async Task<IReadOnlyList<BackupBlobItem>> ListAsync(string container, string? prefix, CancellationToken ct)
    {
        var containerClient = client.GetBlobContainerClient(container);
        if (!await containerClient.ExistsAsync(ct))
        {
            return [];
        }

        var items = new List<BackupBlobItem>();
        await foreach (var blob in containerClient.GetBlobsAsync(prefix: prefix, cancellationToken: ct))
        {
            items.Add(new BackupBlobItem(blob.Name, blob.Properties.ContentType, blob.Properties.ContentLength));
        }

        return items;
    }

    public async Task<Stream?> OpenReadAsync(string container, string path, CancellationToken ct)
    {
        try
        {
            var result = await client.GetBlobContainerClient(container).GetBlobClient(path)
                .DownloadStreamingAsync(cancellationToken: ct);
            return result.Value.Content;
        }
        catch (RequestFailedException e) when (e.Status == 404)
        {
            return null;
        }
    }

    public async Task<Stream> OpenWriteAsync(string container, string path, string contentType, CancellationToken ct)
    {
        var containerClient = await EnsurePrivateAsync(container, ct);

        // 預設 4 MB 一個區塊；Block Blob 上限 50,000 塊，約 195 GB，不必調大多吃記憶體。
        return await containerClient.GetBlockBlobClient(path).OpenWriteAsync(
            overwrite: true,
            new BlockBlobOpenWriteOptions { HttpHeaders = new BlobHttpHeaders { ContentType = contentType } },
            ct);
    }

    public async Task<string?> ReadTextAsync(string container, string path, CancellationToken ct)
    {
        try
        {
            var result = await client.GetBlobContainerClient(container).GetBlobClient(path)
                .DownloadContentAsync(ct);
            return result.Value.Content.ToString();
        }
        catch (RequestFailedException e) when (e.Status == 404)
        {
            return null;
        }
    }

    public async Task WriteTextAsync(string container, string path, string text, CancellationToken ct)
    {
        var containerClient = await EnsurePrivateAsync(container, ct);
        await containerClient.GetBlobClient(path).UploadAsync(
            BinaryData.FromString(text),
            new BlobUploadOptions { HttpHeaders = new BlobHttpHeaders { ContentType = "application/json" } },
            ct);
    }

    public async Task DeleteAsync(string container, string path, CancellationToken ct) =>
        await client.GetBlobContainerClient(container).GetBlobClient(path).DeleteIfExistsAsync(cancellationToken: ct);

    public Uri CreateReadLink(string container, string path, TimeSpan lifetime, string downloadFileName, string contentType)
    {
        var blob = client.GetBlobContainerClient(container).GetBlobClient(path);

        // 受控識別或 SAS 連線字串沒有帳戶金鑰，簽不出 SAS。這裡講清楚原因，
        // 而不是讓 SDK 丟一個看不出來由的 ArgumentNullException。
        if (!blob.CanGenerateSasUri)
        {
            throw new InvalidOperationException(
                "ConnectionStrings:BlobStorage 沒有帳戶金鑰（AccountKey），無法簽發備份下載連結。");
        }

        var builder = new BlobSasBuilder(BlobSasPermissions.Read, DateTimeOffset.UtcNow.Add(lifetime))
        {
            BlobContainerName = container,
            BlobName = path,
            Resource = "b",
            // 時鐘偏差：開始時間往前抓，否則簽完立刻用偶爾會被判「尚未生效」。
            StartsOn = DateTimeOffset.UtcNow.AddMinutes(-5),
            // 正式只允許 https；本機 Azurite 是 http，不放寬的話本機簽出來的連結用不了。
            Protocol = blob.Uri.Scheme == Uri.UriSchemeHttps ? SasProtocol.Https : SasProtocol.HttpsAndHttp,
            ContentDisposition = BlobMediaStorage.ContentDispositionFor(downloadFileName),
            ContentType = contentType,
        };

        return blob.GenerateSasUri(builder);
    }

    private async Task<BlobContainerClient> EnsurePrivateAsync(string container, CancellationToken ct)
    {
        // 每次都確認：備份一天頂多寫幾次狀態檔，多一個請求換來不必在 Singleton 裡維護共享狀態。
        var containerClient = client.GetBlobContainerClient(container);
        await containerClient.CreateIfNotExistsAsync(PublicAccessType.None, cancellationToken: ct);
        return containerClient;
    }
}
