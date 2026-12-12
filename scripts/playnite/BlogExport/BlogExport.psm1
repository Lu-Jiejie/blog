# Playnite → 博客：把本地库（模拟器、本地收录的游戏等）的游玩时长导成
# <blog>\data\local\playnite.json。封面不落盘，只记 SteamGridDB 的 CDN 外链。
# 封面从哪来：游戏右键「抓取横向封面」把地址写进该游戏「链接」里名为 BlogCover 的一条，
# 导出时原样读走 —— 所以导出全程不弹窗，也不存在「一款一款问」的流程。
# 非 Steam 游戏的商店链接不猜，交给 blog 侧的 data/manual/steam.ts。
# 安装：scripts\playnite\install.ps1，或把本目录整个拷进 <Playnite>\Extensions\。

$script:BlogRoot = if ($env:BLOG_ROOT) { $env:BLOG_ROOT } else { 'D:\CODE\mine\blog' }
# 每次退出游戏后自动导出（读 Playnite 刚写完的时长）；不需要就保持 $false，手动用菜单导出
$script:ExportOnGameStop = $false
# 导出前先把 Steam / Eden 的时长补进 Playnite
$script:SyncPlaytimeOnExport = $true

# 时长来源：Steam 的 localconfig.vdf（Playtime 是分钟）与 Eden 的 playtime.bin（秒）
$script:SteamRoots = @(
    $env:BLOG_STEAM_ROOT
    'D:\Steam'
    'C:\Program Files (x86)\Steam'
) | Where-Object { $_ }
$script:EdenPlayTimeFile = if ($env:BLOG_EDEN_PLAY_TIME) {
    $env:BLOG_EDEN_PLAY_TIME
}
else {
    'D:\Scoop\persist\eden\user\play_time\playtime.bin'
}

$script:JsonPath = Join-Path $script:BlogRoot 'data\local\playnite.json'
$script:SnapshotPath = Join-Path $script:BlogRoot 'data\snapshots\steam.json'

# 本地游戏的列表行封面用 SteamGridDB 的 920x430 网格图：和正版商店头图 460x215 同比例，只是分辨率翻倍
# 只记 CDN 地址不下载：cdn2 不防盗链且带一年缓存头，比往仓库里塞二进制划算
# key 不用另配，直接读 Playnite「SteamGridDB Metadata Provider」插件 config.json 里已经填好的那个
$script:SteamGridDbApiKey = $env:BLOG_SGDB_API_KEY
$script:SteamGridDbDimensions = '920x430'
$script:PlayniteExtensionsData = if ($env:BLOG_PLAYNITE_EXTENSIONS_DATA) {
    $env:BLOG_PLAYNITE_EXTENSIONS_DATA
}
else {
    'D:\Scoop\persist\playnite\ExtensionsData'
}
$script:SteamGridDbCachePath = Join-Path $script:PlayniteExtensionsData 'BlogExport\sgdb.json'
$script:SteamGridDbCache = $null
# 选图弹窗要的是本地文件：网络缩略图先下到临时目录再给对话框
$script:ThumbDir = Join-Path ([System.IO.Path]::GetTempPath()) 'BlogExport\thumbs'

# 本地游戏清单：Steam ROM Manager 那种「直接指向一个 exe」的 PC 移植 / 解包游戏
# （时之笛的 longshot.exe、王国之泪的 totk.exe），没有商店 appid、也不经过任何启动器。
# 加进 Playnite 之后由 Playnite 自己按进程记时长，博客侧照常读 playnite.json
$script:LocalGamesPath = if ($env:BLOG_LOCAL_GAMES) {
    $env:BLOG_LOCAL_GAMES
}
else {
    Join-Path $script:BlogRoot 'scripts\playnite\localgames.json'
}
# 启动 Playnite 时把清单里有、库里没有的游戏补上（按 exe 路径判断，重复执行无副作用）
$script:ImportLocalGamesOnStart = $true

# 横版封面的唯一真源是游戏自己的「链接」：右键「抓取横向封面」把 SteamGridDB 的
# CDN 地址写进名为 BlogCover 的那条链接，导出时原样读走。导出过程因此完全不弹窗。
$script:BlogCoverLinkName = 'BlogCover'

# 早先版本把人工挑选结果记在这个文件里；现在只作为次优先的历史兜底，不再新增
$script:CoverChoicesPath = Join-Path $script:PlayniteExtensionsData 'BlogExport\covers.json'
$script:CoverChoices = $null

# SteamGridDB 全站走 TLS 1.2，老 .NET 默认不启用
try {
    [System.Net.ServicePointManager]::SecurityProtocol =
        [System.Net.ServicePointManager]::SecurityProtocol -bor [System.Net.SecurityProtocolType]::Tls12
}
catch { }

function Get-BlogNameKey {
    param([string]$Name)

    if (-not $Name) { return '' }
    return ($Name.ToLowerInvariant() -replace '[^0-9a-z\u4e00-\u9fa5]', '')
}

function Get-BlogSteamGridDbKey {
    if ($script:SteamGridDbApiKey) { return $script:SteamGridDbApiKey }
    if (-not (Test-Path -LiteralPath $script:PlayniteExtensionsData)) { return $null }

    # SGDB 插件的配置里就存着 key：{ "ApiKey": "...", "CoverDimension": "600x900", ... }
    #
    # 注意别抓到别家的 ApiKey：ExtensionsData 下每个插件一个目录，Metadata AI 那个 config.json
    # 也有 ApiKey 字段，但值是 DPAPI 密文（"metadata-ai-dpapi-v1:AQAAANCM..."），
    # 拿它去请求 SGDB 只会 401 —— 而且异常被上层吞掉，表现成「封面莫名全走兜底背景图」。
    # 所以这里只认 SGDB 那种纯 32 位十六进制的 key，并优先选带 CoverDimension 的那份配置。
    $fallback = $null
    foreach ($dir in Get-ChildItem -LiteralPath $script:PlayniteExtensionsData -Directory) {
        $config = Join-Path $dir.FullName 'config.json'
        if (-not (Test-Path -LiteralPath $config)) { continue }
        try { $json = ConvertFrom-Json ([System.IO.File]::ReadAllText($config)) }
        catch { continue }
        if (-not $json -or -not $json.PSObject.Properties['ApiKey'] -or -not $json.ApiKey) { continue }

        $key = [string]$json.ApiKey
        if ($key -notmatch '^[0-9a-f]{32}$') { continue }

        if ($json.PSObject.Properties['CoverDimension']) {
            $script:SteamGridDbApiKey = $key
            return $key
        }
        if (-not $fallback) { $fallback = $key }
    }

    if ($fallback) {
        $script:SteamGridDbApiKey = $fallback
        return $fallback
    }
    return $null
}

function Read-BlogSteamGridDbCache {
    if ($script:SteamGridDbCache) { return $script:SteamGridDbCache }

    $cache = @{}
    if (Test-Path -LiteralPath $script:SteamGridDbCachePath) {
        try {
            $json = ConvertFrom-Json ([System.IO.File]::ReadAllText($script:SteamGridDbCachePath))
            if ($json) {
                foreach ($property in $json.PSObject.Properties) { $cache[$property.Name] = $property.Value }
            }
        }
        catch { }
    }

    $script:SteamGridDbCache = $cache
    return $cache
}

function Save-BlogSteamGridDbCache {
    param($Cache)

    try {
        $dir = Split-Path -Parent $script:SteamGridDbCachePath
        if (-not (Test-Path -LiteralPath $dir)) { $null = New-Item -ItemType Directory -Path $dir -Force }
        [System.IO.File]::WriteAllText(
            $script:SteamGridDbCachePath,
            (ConvertTo-Json -InputObject $Cache -Depth 5),
            (New-Object System.Text.UTF8Encoding($false)))
    }
    catch { }
}

function Invoke-BlogSteamGridDbRequest {
    param([string]$Path, [string]$Key)

    $headers = @{ Authorization = "Bearer $Key" }
    return Invoke-RestMethod -Uri "https://www.steamgriddb.com/api/v2/$Path" -Headers $headers -Method Get -TimeoutSec 20
}

# 按游戏名去 SteamGridDB 取 920x430 网格图，只把 CDN 地址写进 JSON、不落盘：
# cdn2.steamgriddb.com 不防盗链、带一年 Cache-Control，前端 imgProxy 走 weserv 能缩到 24KB，
# 比往仓库里塞 80KB 二进制（还要进 git 历史）划算得多。取不到返回 $null，由前端退回背景图/商店头图
# 顺带在缓存里记 exact：名字完全对上才算猜得准，只对上近似名（重制版/地区版）的留给人工校对
function Get-BlogSteamGridCover {
    param([string]$Name)

    $key = Get-BlogNameKey -Name $Name
    if (-not $key) { return $null }

    $cache = Read-BlogSteamGridDbCache
    $entry = $cache[$key]
    if ($entry -and $entry.url) { return [string]$entry.url }

    $apiKey = Get-BlogSteamGridDbKey
    if (-not $apiKey) { return $null }

    $gameId = 0
    if ($entry -and [int]$entry.id -gt 0) { $gameId = [int]$entry.id }

    try {
        $exact = if ($entry) { [bool]$entry.exact } else { $false }
        if ($gameId -le 0) {
            $search = Invoke-BlogSteamGridDbRequest -Key $apiKey -Path ('search/autocomplete/' + [uri]::EscapeDataString($Name))
            $hit = $null
            if ($search -and $search.success -and $search.data) {
                foreach ($item in @($search.data)) {
                    if ((Get-BlogNameKey -Name $item.name) -eq $key) { $hit = $item; $exact = $true; break }
                }
                if (-not $hit) { $hit = @($search.data)[0] }
            }
            if (-not $hit) {
                $cache[$key] = @{ id = 0; exact = $false }
                Save-BlogSteamGridDbCache -Cache $cache
                return $null
            }
            $gameId = [int]$hit.id
            # 先记下 id：下一轮导出就不用再搜索，最多只会重查一次网格图
            $cache[$key] = @{ id = $gameId; exact = $exact }
            Save-BlogSteamGridDbCache -Cache $cache
            Start-Sleep -Milliseconds 250
        }

        $url = $null
        foreach ($dimension in @($script:SteamGridDbDimensions, '460x215')) {
            if ($url) { break }
            $query = "grids/game/$gameId" + "?dimensions=$dimension&types=static&nsfw=false&humor=false&limit=10"
            $grids = Invoke-BlogSteamGridDbRequest -Key $apiKey -Path $query
            if ($grids -and $grids.success -and $grids.data) { $url = [string](@($grids.data)[0].url) }
            if (-not $url) { Start-Sleep -Milliseconds 250 }
        }

        if (-not $url) {
            $cache[$key] = @{ id = $gameId; exact = $exact }
            Save-BlogSteamGridDbCache -Cache $cache
            return $null
        }

        $cache[$key] = @{ id = $gameId; url = $url; exact = $exact }
        Save-BlogSteamGridDbCache -Cache $cache
        return $url
    }
    catch {
        return $null
    }
}

function Get-BlogSourceName {
    param($Game)

    if (-not $Game.SourceId) { return '' }
    try {
        $source = $PlayniteApi.Database.Sources.Get($Game.SourceId)
        if ($source) { return [string]$source.Name }
    }
    catch { }
    return ''
}

# 只有真 Steam 商店游戏才认 GameId 当 appid：GOG / Epic / Xbox 的 GameId 也是数字，
# 照旧拼 store/app/<id> 会指到别人的商店页，所以还要看来源
function Get-BlogSteamAppId {
    param($Game)

    $gameId = [string]$Game.GameId
    if ($gameId -notmatch '^\d+$' -or [long]$gameId -ge 2147483648) { return $null }
    $sourceName = Get-BlogSourceName -Game $Game
    if ($sourceName -and $sourceName -notmatch '^Steam$') { return $null }
    return [long]$gameId
}

function Read-BlogCoverChoices {
    if ($script:CoverChoices) { return $script:CoverChoices }

    $cache = @{}
    if (Test-Path -LiteralPath $script:CoverChoicesPath) {
        try {
            $json = ConvertFrom-Json ([System.IO.File]::ReadAllText($script:CoverChoicesPath))
            if ($json) {
                foreach ($property in $json.PSObject.Properties) { $cache[$property.Name] = $property.Value }
            }
        }
        catch { }
    }

    $script:CoverChoices = $cache
    return $cache
}

# SGDB 的候选游戏：名字完全对上的排前面，其余是近似名（重制版、地区版之类）
function Get-BlogSteamGridDbCandidates {
    param([string]$Name, [int]$Limit = 5)

    $apiKey = Get-BlogSteamGridDbKey
    if (-not $apiKey -or -not $Name) { return @() }

    try {
        $search = Invoke-BlogSteamGridDbRequest -Key $apiKey -Path ('search/autocomplete/' + [uri]::EscapeDataString($Name))
        if (-not $search -or -not $search.success -or -not $search.data) { return @() }
        $key = Get-BlogNameKey -Name $Name
        $items = @($search.data)
        $exact = @($items | Where-Object { (Get-BlogNameKey -Name $_.name) -eq $key })
        $others = @($items | Where-Object { (Get-BlogNameKey -Name $_.name) -ne $key })
        return @(@($exact) + @($others) | Select-Object -First $Limit)
    }
    catch { return @() }
}

# 某款 SGDB 游戏的横图候选：thumb 是给对话框预览用的小图（加载快），url 才是写进链接的原图
function Get-BlogSteamGridDbGridOptions {
    param([int]$GameId, [int]$Limit = 8)

    $apiKey = Get-BlogSteamGridDbKey
    if (-not $apiKey -or $GameId -le 0) { return @() }

    $items = New-Object System.Collections.ArrayList
    foreach ($dimension in @($script:SteamGridDbDimensions, '460x215')) {
        try {
            $query = "grids/game/$GameId" + "?dimensions=$dimension&types=static&nsfw=false&humor=false&limit=$Limit"
            $grids = Invoke-BlogSteamGridDbRequest -Key $apiKey -Path $query
            if ($grids -and $grids.success -and $grids.data) {
                foreach ($grid in @($grids.data)) {
                    $url = [string]$grid.url
                    if (-not $url) { continue }
                    if (@($items | Where-Object { $_.url -eq $url }).Count -gt 0) { continue }
                    $thumb = if ($grid.thumb) { [string]$grid.thumb } else { $url }
                    $null = $items.Add(@{ url = $url; thumb = $thumb })
                }
            }
        }
        catch { }
        if ($items.Count -ge $Limit) { break }
    }
    return @($items | Select-Object -First $Limit)
}

# 博客封面就存在游戏自己的「链接」里，条目名叫 BlogCover，值是 SteamGridDB 的 CDN 外链。
# 好处：封面跟着游戏走，Playnite 库备份/迁移时一起带走；导出时直接读，不用再调接口。
function Get-BlogLinkedCover {
    param($Game)

    if (-not $Game -or -not $Game.Links) { return $null }
    foreach ($link in $Game.Links) {
        if (-not $link -or -not $link.Url) { continue }
        if ($link.Name -eq $script:BlogCoverLinkName) { return [string]$link.Url }
    }
    return $null
}

# 写回链接：同名条目只留一条，重复执行不会堆出一串重复项；Url 传空即删掉这条链接
function Set-BlogLinkedCover {
    param($Game, [string]$Url)

    $links = New-Object 'System.Collections.ObjectModel.ObservableCollection[Playnite.SDK.Models.Link]'
    if ($Game.Links) {
        foreach ($link in $Game.Links) {
            if (-not $link) { continue }
            if ($link.Name -eq $script:BlogCoverLinkName) { continue }
            $links.Add($link)
        }
    }
    if ($Url) {
        $links.Add((New-Object Playnite.SDK.Models.Link($script:BlogCoverLinkName, $Url)))
    }
    $Game.Links = $links
    $PlayniteApi.Database.Games.Update($Game)
}

# 取封面，全程不弹窗也不写文件：先看游戏链接，再看老版本留下的 covers.json，
# 最后按名字查一次 SteamGridDB（查到了就顺手写回链接，下次直接从链接读）。
function Get-BlogCover {
    param([string]$Name, $Game)

    $linked = Get-BlogLinkedCover -Game $Game
    if ($linked) { return $linked }

    $key = Get-BlogNameKey -Name $Name
    if (-not $key) { return $null }

    # 老版本把人工挑选结果记在 covers.json；读到就顺手迁进链接，
    # 以后只认链接，那个文件可以一直不用管了
    $choice = (Read-BlogCoverChoices)[$key]
    if ($choice -and -not $choice.skipped -and $choice.url) {
        $historic = [string]$choice.url
        try { Set-BlogLinkedCover -Game $Game -Url $historic } catch { }
        return $historic
    }

    $url = Get-BlogSteamGridCover -Name $Name
    if (-not $url) { return $null }

    # 名字完全对上的才自动写回链接；只是近似名的留给人右键确认，别把错图钉死在库里
    $entry = (Read-BlogSteamGridDbCache)[$key]
    if ($entry -and $entry.exact) {
        try { Set-BlogLinkedCover -Game $Game -Url $url } catch { }
    }
    return [string]$url
}

# 候选游戏的预览图：每款只取第一张网格图，拿 thumb 当缩略图（加载快），大图留给第二级
function Get-BlogSteamGridDbPreviewUrl {
    param([int]$GameId)

    $apiKey = Get-BlogSteamGridDbKey
    if (-not $apiKey -or $GameId -le 0) { return $null }

    foreach ($dimension in @($script:SteamGridDbDimensions, '460x215')) {
        try {
            $query = "grids/game/$GameId" + "?dimensions=$dimension&types=static&nsfw=false&humor=false&limit=1"
            $grids = Invoke-BlogSteamGridDbRequest -Key $apiKey -Path $query
            if ($grids -and $grids.success -and $grids.data) {
                $grid = @($grids.data)[0]
                $thumb = if ($grid.thumb) { [string]$grid.thumb } else { [string]$grid.url }
                if ($thumb) { return $thumb }
            }
        }
        catch { }
    }
    return $null
}

# ChooseImageFile 里的缩略图是被 WPF 的 BitmapImage 加载的，直接喂 http 地址会卡在异步下载上，
# 表现成整片空白。所以先落到临时目录，对话框拿本地路径；选中的那条再按路径换回 CDN 原图。
function Get-BlogLocalThumb {
    param([string]$Url)

    if (-not $Url) { return $null }

    $md5 = [System.Security.Cryptography.MD5]::Create()
    try {
        $hash = [System.BitConverter]::ToString(
            $md5.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Url))
        ).Replace('-', '').ToLowerInvariant()
    }
    finally { $md5.Dispose() }

    if (-not (Test-Path -LiteralPath $script:ThumbDir)) {
        $null = New-Item -ItemType Directory -Path $script:ThumbDir -Force
    }

    $file = Join-Path $script:ThumbDir ($hash + '.jpg')
    if ((Test-Path -LiteralPath $file) -and (Get-Item -LiteralPath $file).Length -gt 0) { return $file }

    try {
        Invoke-WebRequest -Uri $Url -OutFile $file -UseBasicParsing -TimeoutSec 15
        if ((Get-Item -LiteralPath $file).Length -gt 0) { return $file }
    }
    catch { }
    return $null
}

# ChooseItemWithSearch 的搜索回调被 Playnite 丢到后台线程执行，PowerShell 的 scriptblock
# 委托在那个线程上拿不到 runspace，异常又被 Playnite 自己吞掉 —— 界面就只剩一个空列表。
# 用 Add-Type 把搜索编成 C# 静态方法，委托是编译期产物，任何线程都能调。
$script:SgdbSearchType = $null

function Initialize-BlogSgdbSearch {
    if ($script:SgdbSearchType) { return $script:SgdbSearchType }

    # 模块被重新加载时类型已经在 AppDomain 里，再 Add-Type 会报重名，直接复用
    $existing = 'BlogSgdbSearch' -as [type]
    if ($existing) {
        $script:SgdbSearchType = $existing
        return $existing
    }

    $code = @'
using System;
using System.Collections.Generic;
using System.Net;
using System.Web.Script.Serialization;

public static class BlogSgdbSearch
{
    public static string ApiKey;

    public static List<Playnite.SDK.GenericItemOption> Search(string keyword)
    {
        var list = new List<Playnite.SDK.GenericItemOption>();
        if (string.IsNullOrWhiteSpace(keyword) || string.IsNullOrEmpty(ApiKey)) { return list; }
        try
        {
            var url = "https://www.steamgriddb.com/api/v2/search/autocomplete/" + Uri.EscapeDataString(keyword.Trim());
            using (var client = new WebClient())
            {
                client.Headers.Add("Authorization", "Bearer " + ApiKey);
                client.Headers.Add("User-Agent", "Mozilla/5.0");
                client.Encoding = System.Text.Encoding.UTF8;
                var json = client.DownloadString(url);
                var root = new JavaScriptSerializer().DeserializeObject(json) as Dictionary<string, object>;
                if (root == null || !root.ContainsKey("data")) { return list; }
                var data = root["data"] as object[];
                if (data == null) { return list; }
                foreach (var raw in data)
                {
                    var item = raw as Dictionary<string, object>;
                    if (item == null) { continue; }
                    var name = item.ContainsKey("name") ? Convert.ToString(item["name"]) : null;
                    var id = item.ContainsKey("id") ? Convert.ToString(item["id"]) : null;
                    if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(id)) { continue; }
                    var year = item.ContainsKey("release_date") ? Convert.ToString(item["release_date"]) : null;
                    var description = string.IsNullOrEmpty(year) ? "#" + id : year + "    #" + id;
                    list.Add(new Playnite.SDK.GenericItemOption(name, description));
                }
            }
        }
        catch { }
        return list;
    }
}
'@

    try {
        Add-Type -TypeDefinition $code `
            -ReferencedAssemblies @([Playnite.SDK.GenericItemOption].Assembly.Location, 'System.Web.Extensions') `
            -ErrorAction Stop
    }
    catch {
        return $null
    }

    $script:SgdbSearchType = [BlogSgdbSearch]
    return $script:SgdbSearchType
}

# 第一级：可搜索的候选游戏列表。搜索回调在后台线程跑，理由见上。
# 返回 @{ id = 选中的 SGDB 游戏 id }；id 为 0 表示一个候选都没搜到；用户取消返回 $null
function Select-BlogSteamGridGame {
    param([string]$Name)

    $type = Initialize-BlogSgdbSearch
    if (-not $type) { return Select-BlogSteamGridGameByImage -Name $Name }

    $type.GetField('ApiKey').SetValue($null, [string](Get-BlogSteamGridDbKey))

    $items = New-Object 'System.Collections.Generic.List[Playnite.SDK.GenericItemOption]'
    foreach ($item in @(Get-BlogSteamGridDbCandidates -Name $Name -Limit 8)) {
        if (-not $item -or -not $item.id) { continue }
        $option = New-Object Playnite.SDK.GenericItemOption
        $option.Name = [string]$item.name
        $option.Description = '#' + [string]$item.id
        $items.Add($option)
    }

    $func = [System.Delegate]::CreateDelegate(
        [System.Func[string, System.Collections.Generic.List[Playnite.SDK.GenericItemOption]]],
        $type.GetMethod('Search'))

    $choice = $PlayniteApi.Dialogs.ChooseItemWithSearch($items, $func, $Name, "选择游戏：$Name")
    if (-not $choice) { return $null }

    $id = 0
    if ($choice.Description -match '#(\d+)') { $id = [int]$Matches[1] }
    return @{ id = $id; name = [string]$choice.Name }
}

# 兜底的第一级：把候选游戏连同预览图平铺出来让人挑。
# ChooseImageFile 全程在主线程、不需要回调，纯 PowerShell 可用，是搜索框不可用时的退路。
# 返回 @{ id = 选中的 SGDB 游戏 id }；id 为 0 表示一个候选都没搜到；用户取消返回 $null
function Select-BlogSteamGridGameByImage {
    param([string]$Name)

    $candidates = @(Get-BlogSteamGridDbCandidates -Name $Name -Limit 6)
    if ($candidates.Count -eq 0) { return @{ id = 0 } }

    $list = New-Object 'System.Collections.Generic.List[Playnite.SDK.ImageFileOption]'
    $ids = New-Object System.Collections.ArrayList
    foreach ($item in $candidates) {
        if (-not $item -or -not $item.id) { continue }
        $preview = Get-BlogSteamGridDbPreviewUrl -GameId ([int]$item.id)
        if (-not $preview) { continue }
        # Path 必须是本地文件：http 地址会让 BitmapImage 卡在异步下载，整个窗口一片空白。
        # 下载失败的那条直接不进列表，免得出现点不开的空格子
        $local = Get-BlogLocalThumb -Url $preview
        if (-not $local) { continue }
        $option = New-Object Playnite.SDK.ImageFileOption
        $option.Path = [string]$local
        $option.Name = [string]$item.id
        $option.Description = [string]$item.name
        $list.Add($option)
        $null = $ids.Add([int]$item.id)
    }

    if ($list.Count -eq 0) { return @{ id = 0 } }

    $choice = $PlayniteApi.Dialogs.ChooseImageFile($list, "选择游戏：$Name", 260, 122)
    if (-not $choice) { return $null }

    # 按引用找回选中的那一条：不同游戏可能共用同一张缩略图地址，用 Path 反查会串
    for ($i = 0; $i -lt $list.Count; $i++) {
        if ([object]::ReferenceEquals($list[$i], $choice)) {
            return @{ id = [int]$ids[$i]; name = [string]$choice.Description }
        }
    }
    # 万一拿回来的是副本，退化成按名字找（候选名在同一批里是唯一的）
    for ($i = 0; $i -lt $list.Count; $i++) {
        if ([string]$list[$i].Description -eq [string]$choice.Description) {
            return @{ id = [int]$ids[$i]; name = [string]$choice.Description }
        }
    }
    return $null
}

# 两级弹窗：先选 SteamGridDB 里对得上的那款游戏，再平铺它的横图挑一张。
# 返回 @{ url; sgdbId }，用户放弃时返回 $null
function Select-BlogGridForGame {
    param($Game)

    $name = $Game.Name.Trim()
    $apiKey = Get-BlogSteamGridDbKey
    if (-not $apiKey) {
        $PlayniteApi.Dialogs.ShowErrorMessage('没找到 SteamGridDB API Key，先在插件设置里填好。', 'Playnite → 横向封面')
        return $null
    }

    # 第一级：候选游戏
    $picked = Select-BlogSteamGridGame -Name $name
    $gameId = 0
    $gameName = $null

    if (-not $picked) { return $null }
    if ([int]$picked.id -gt 0) {
        $gameId = [int]$picked.id
        $gameName = [string]$picked.name
    }
    else {
        # 名字搜不到（港台译名、民间汉化名之类）：允许直接贴 SteamGridDB 游戏页地址
        $input = $PlayniteApi.Dialogs.SelectString(
            "SteamGridDB 里没搜到「$name」。可以粘贴它的游戏页地址（如 https://www.steamgriddb.com/game/12345）：",
            "选择横向封面：$name", '')
        if (-not $input -or -not $input.Result -or -not $input.SelectedString) { return $null }
        $match = [regex]::Match([string]$input.SelectedString, '(\d+)')
        if (-not $match.Success) { return $null }
        $gameId = [int]$match.Groups[1].Value
        $gameName = $name
    }

    # 第二级：横图。Path 放缩略图（加载快），选中的缩略图再换回原图地址
    $grids = Get-BlogSteamGridDbGridOptions -GameId $gameId -Limit 8
    if ($grids.Count -eq 0) { return $null }

    $list = New-Object 'System.Collections.Generic.List[Playnite.SDK.ImageFileOption]'
    $pathToUrl = @{}
    foreach ($grid in $grids) {
        $local = Get-BlogLocalThumb -Url ([string]$grid.thumb)
        $option = New-Object Playnite.SDK.ImageFileOption
        $option.Path = [string]$local
        $option.Name = [string]$gameName
        $option.Description = "SteamGridDB #$gameId"
        $list.Add($option)
        if ($local) { $pathToUrl[$local] = [string]$grid.url }
    }

    $choice = $PlayniteApi.Dialogs.ChooseImageFile($list, "选择横向封面：$gameName", 400, 187)
    if (-not $choice -or -not $choice.Path) { return $null }
    $chosen = [string]$choice.Path
    $url = if ($pathToUrl.ContainsKey($chosen)) { $pathToUrl[$chosen] } else { $chosen }
    return @{ sgdbId = $gameId; url = $url }
}

# 给一款游戏定封面：已经有了就跳过（除非 -Force），搜不到再弹窗挑。
# 返回 'set' / 'kept' / 'none' / 'aborted'
function Update-BlogGameCover {
    param($Game, [switch]$Force, [switch]$Interactive)

    $existing = Get-BlogLinkedCover -Game $Game
    if ($existing -and -not $Force) { return 'kept' }

    $name = $Game.Name.Trim()
    $url = Get-BlogSteamGridCover -Name $name

    if (-not $url -and $Interactive) {
        $picked = Select-BlogGridForGame -Game $Game
        if (-not $picked) { return 'none' }
        $url = [string]$picked.url
    }
    if (-not $url) { return 'none' }

    Set-BlogLinkedCover -Game $Game -Url $url
    return 'set'
}

# 右键菜单：选中若干款（可多选）一次处理完。先把名字能对上的静默写完 —— 这一步不弹窗，
# 所以勾 30 款也只是跑一小会儿；只有确实没搜到的才凑成一张清单问一次要不要逐款手挑，
# 避免「选一个、弹一次窗、关掉、再弹下一个」那种折磨
function Update-BlogGameCoverAction {
    param($scriptGameMenuItemActionArgs)

    try {
        $games = @($scriptGameMenuItemActionArgs.Games) | Where-Object { $_ -and $_.Name }
        if ($games.Count -eq 0) { return }

        $set = New-Object System.Collections.ArrayList
        $kept = New-Object System.Collections.ArrayList
        $missing = New-Object System.Collections.ArrayList

        # 只选了一款：这就是明确要换封面，直接进两级选择（先挑游戏再挑图），不用先跑静默那轮
        if ($games.Count -eq 1) {
            $game = $games[0]
            $picked = Select-BlogGridForGame -Game $game
            if ($picked) {
                Set-BlogLinkedCover -Game $game -Url ([string]$picked.url)
                $PlayniteApi.Dialogs.ShowMessage("已更新封面：$($game.Name.Trim())", 'Playnite → 横向封面')
            }
            return
        }

        foreach ($game in $games) {
            $result = Update-BlogGameCover -Game $game
            switch ($result) {
                'set' { $null = $set.Add($game.Name.Trim()) }
                'kept' { $null = $kept.Add($game.Name.Trim()) }
                default { $null = $missing.Add($game) }
            }
            Start-Sleep -Milliseconds 150
        }

        # 全自动那轮没搞定的，只在用户主动说「逐款挑选」时才一款一款弹
        if ($missing.Count -gt 0) {
            $names = ($missing | ForEach-Object { "· $($_.Name.Trim())" }) -join "`n"
            $list = New-Object 'System.Collections.Generic.List[Playnite.SDK.MessageBoxOption]'
            $list.Add((New-Object Playnite.SDK.MessageBoxOption('逐款挑选', $false, $false)))
            $list.Add((New-Object Playnite.SDK.MessageBoxOption('先不管', $true, $false)))

            $answer = $PlayniteApi.Dialogs.ShowMessage(
                "这 $($missing.Count) 款按名字没搜到合适的横图：`n`n$names`n`n逐款挑选＝一个个弹图让你选（可选到一半关掉）。",
                'Playnite → 横向封面', [System.Windows.MessageBoxImage]::Question, $list)

            if ($answer -and $answer.Title -eq '逐款挑选') {
                foreach ($game in $missing) {
                    $picked = Select-BlogGridForGame -Game $game
                    if (-not $picked) { continue }
                    Set-BlogLinkedCover -Game $game -Url ([string]$picked.url)
                    $null = $set.Add($game.Name.Trim())
                }
                $missing.Clear()
            }
        }

        $parts = New-Object System.Collections.ArrayList
        if ($set.Count -gt 0) { $null = $parts.Add("已写入 $($set.Count) 款：$($set -join '、')") }
        if ($kept.Count -gt 0) { $null = $parts.Add("本来就有封面，跳过 $($kept.Count) 款") }
        if ($missing.Count -gt 0) { $null = $parts.Add("暂未写入 $($missing.Count) 款") }
        if ($parts.Count -eq 0) { $null = $parts.Add('没有需要处理的游戏。') }

        $PlayniteApi.Dialogs.ShowMessage(($parts -join "`n"), 'Playnite → 横向封面')
    }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 横向封面') }
}

# 右键菜单：把这款游戏的博客封面链接删掉，下次自动抓取会重新查
function Clear-BlogGameCoverAction {
    param($scriptGameMenuItemActionArgs)

    try {
        $games = @($scriptGameMenuItemActionArgs.Games) | Where-Object { $_ -and $_.Name }
        foreach ($game in $games) { Set-BlogLinkedCover -Game $game -Url $null }
        $PlayniteApi.Dialogs.ShowMessage(
            "已清除 $($games.Count) 款游戏的博客封面。", 'Playnite → 横向封面')
    }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 横向封面') }
}

# 主菜单：为全库还没封面的本地游戏批量补图，不弹窗，跑完给一条汇总
function Update-BlogCovers {
    param($scriptMainMenuItemActionArgs)

    try {
        $set = 0
        $missing = New-Object System.Collections.ArrayList
        foreach ($game in @($PlayniteApi.Database.Games)) {
            if ($game.Hidden -or -not $game.Name) { continue }
            if ($game.Playtime -eq 0) { continue }
            if (Get-BlogSteamAppId -Game $game) { continue }

            $result = Update-BlogGameCover -Game $game
            if ($result -eq 'set') { $set++ }
            elseif ($result -eq 'none') { $null = $missing.Add($game.Name.Trim()) }
            Start-Sleep -Milliseconds 100
        }

        $message = "新写入 $set 款封面。"
        if ($missing.Count -gt 0) {
            $message += "`n`n这些没搜到，可在游戏上右键单独挑：`n" + (($missing | Select-Object -First 20) -join '、')
            if ($missing.Count -gt 20) { $message += " 等 $($missing.Count) 款" }
        }
        $PlayniteApi.Dialogs.ShowMessage($message, 'Playnite → 横向封面')
    }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 横向封面') }
}

function Read-BlogSteamPlaytime {
    # localconfig.vdf: apps\<appid>\{ "Playtime" 分钟  "LastPlayed" unix }，多个 Steam 账号取最大值
    $result = @{}

    foreach ($root in $script:SteamRoots) {
        $userData = Join-Path $root 'userdata'
        if (-not (Test-Path -LiteralPath $userData)) { continue }

        foreach ($userDir in Get-ChildItem -LiteralPath $userData -Directory) {
            $config = Join-Path $userDir.FullName 'config\localconfig.vdf'
            if (-not (Test-Path -LiteralPath $config)) { continue }

            $stack = New-Object System.Collections.Generic.List[string]
            $pending = $null

            foreach ($line in [System.IO.File]::ReadAllLines($config)) {
                $text = $line.Trim()
                if (-not $text -or $text.StartsWith('//')) { continue }

                if ($text -eq '{') {
                    if ($pending) { $stack.Add($pending) }
                    $pending = $null
                    continue
                }
                if ($text -eq '}') {
                    if ($stack.Count -gt 0) { $stack.RemoveAt($stack.Count - 1) }
                    continue
                }

                if ($text -match '^"((?:[^"\\]|\\.)*)"\s+"((?:[^"\\]|\\.)*)"$') {
                    $key = $Matches[1]
                    $raw = $Matches[2]
                    if ($stack.Count -ge 2 -and ($key -eq 'Playtime' -or $key -eq 'LastPlayed')) {
                        $appId = $stack[$stack.Count - 1]
                        if ($appId -match '^-?\d+$' -and $stack[$stack.Count - 2] -eq 'apps') {
                            $value = 0L
                            if ([long]::TryParse($raw, [ref]$value)) {
                                # 高位 appid（2³¹ 以上的快捷方式）在 vdf 里是 int32 负数
                                $normalized = [long]$appId
                                if ($normalized -lt 0) { $normalized += 4294967296 }
                                $appId = [string]$normalized

                                $entry = $result[$appId]
                                if (-not $entry) {
                                    $entry = @{ minutes = 0L; lastPlayed = 0L }
                                    $result[$appId] = $entry
                                }
                                if ($key -eq 'Playtime') {
                                    if ($value -gt $entry.minutes) { $entry.minutes = $value }
                                }
                                elseif ($value -gt $entry.lastPlayed) {
                                    $entry.lastPlayed = $value
                                }
                            }
                        }
                    }
                    continue
                }

                if ($text -match '^"((?:[^"\\]|\\.)*)"$') { $pending = $Matches[1] }
            }
        }
    }

    return $result
}

function Read-BlogEdenPlaytime {
    # playtime.bin: 连续排列的 { u64 program_id; u64 seconds; }，没有最后游玩时间
    $result = @{}
    if (-not $script:EdenPlayTimeFile -or -not (Test-Path -LiteralPath $script:EdenPlayTimeFile)) {
        return $result
    }

    $bytes = [System.IO.File]::ReadAllBytes($script:EdenPlayTimeFile)
    for ($offset = 0; $offset + 16 -le $bytes.Length; $offset += 16) {
        $programId = [System.BitConverter]::ToUInt64($bytes, $offset)
        $seconds = [System.BitConverter]::ToUInt64($bytes, $offset + 8)
        if ($programId -eq 0 -or $seconds -eq 0) { continue }
        $result[$programId.ToString('X16')] = $seconds
    }

    return $result
}

function Get-BlogProgramIds {
    param($Game)

    $ids = New-Object System.Collections.Generic.List[string]
    if (-not $Game.Roms) { return $ids }

    # Switch rom 文件名和包目录常带 [0100XXXXXXXXXXXX]，拿它跟 Eden 的标题号对
    foreach ($rom in $Game.Roms) {
        if (-not $rom -or -not $rom.Path) { continue }
        foreach ($match in [regex]::Matches($rom.Path, '[0-9A-Fa-f]{16}')) {
            $id = $match.Value.ToUpperInvariant()
            if (-not $ids.Contains($id)) { $ids.Add($id) }
        }
    }

    return $ids
}

# 读 localgames.json：每条形如
#   { "name": "The Legend of Zelda: Ocarina of Time", "exe": "D:\\SZD\\bin\\longshot.exe",
#     "platform": "Nintendo 64", "link": "https://..." }
# exe 写相对路径时相对清单文件所在目录
function Read-BlogLocalGames {
    param([string]$Path)

    if (-not $Path) { $Path = $script:LocalGamesPath }
    $list = New-Object System.Collections.ArrayList
    if (-not $Path -or -not (Test-Path -LiteralPath $Path)) { return $list }

    try { $json = ConvertFrom-Json ([System.IO.File]::ReadAllText($Path)) }
    catch { return $list }

    $base = Split-Path -Parent (Resolve-Path -LiteralPath $Path).Path
    foreach ($item in @($json)) {
        if (-not $item -or -not $item.name -or -not $item.exe) { continue }
        $exe = [string]$item.exe
        if (-not [System.IO.Path]::IsPathRooted($exe)) { $exe = Join-Path $base $exe }
        $workDir = if ($item.workdir) { [string]$item.workdir } else { Split-Path -Parent $exe }
        $null = $list.Add([pscustomobject]@{
                name     = ([string]$item.name).Trim()
                exe      = [System.IO.Path]::GetFullPath($exe)
                workdir  = [System.IO.Path]::GetFullPath($workDir)
                platform = if ($item.platform) { [string]$item.platform } else { $null }
            })
    }

    return $list
}

# 把清单里还没有的游戏补进 Playnite 库：按「启动动作指向的 exe 路径」判重，
# 所以重复执行只是空跑，不会产生副本。补进去之后时长由 Playnite 自己按进程记录，
# 不需要 Steam ROM Manager，也不用往 Steam 里塞快捷方式
function Import-BlogLocalGames {
    param([switch]$Quiet)

    $entries = Read-BlogLocalGames
    if ($entries.Count -eq 0) {
        $empty = "清单为空或不存在：$($script:LocalGamesPath)"
        if (-not $Quiet) { $PlayniteApi.Dialogs.ShowMessage($empty, 'Playnite → 本地游戏') }
        return 0
    }

    # 已有游戏的启动动作路径索引（统一小写比较，Windows 路径不区分大小写）
    $byExe = @{}
    foreach ($game in $PlayniteApi.Database.Games) {
        if (-not $game.GameActions) { continue }
        foreach ($action in $game.GameActions) {
            if (-not $action -or -not $action.Path) { continue }
            $key = ([string]$action.Path).ToLowerInvariant()
            if (-not $byExe.ContainsKey($key)) { $byExe[$key] = $game }
        }
    }

    $added = New-Object System.Collections.ArrayList
    $skipped = New-Object System.Collections.ArrayList

    foreach ($entry in $entries) {
        $key = $entry.exe.ToLowerInvariant()
        if ($byExe.ContainsKey($key)) {
            $null = $skipped.Add($entry.name)
            continue
        }
        if (-not (Test-Path -LiteralPath $entry.exe)) {
            $null = $skipped.Add("$($entry.name)（找不到 $($entry.exe)）")
            continue
        }

        $game = New-Object Playnite.SDK.Models.Game
        $game.Name = $entry.name
        $game.IsInstalled = $true
        $game.InstallDirectory = $entry.workdir

        if ($entry.platform) {
            $platform = $PlayniteApi.Database.Platforms.Add($entry.platform)
            if ($platform) {
                $platformIds = New-Object 'System.Collections.Generic.List[System.Guid]'
                $platformIds.Add($platform.Id)
                $game.PlatformIds = $platformIds
            }
        }
        # 启动动作直接指向 exe：和 Steam ROM Manager 那个 parser 等价，
        # 但由 Playnite 自己启动，于是进程时长能记到这款游戏名下
        $action = New-Object Playnite.SDK.Models.GameAction
        $action.Name = '启动'
        $action.Type = [Playnite.SDK.Models.GameActionType]::File
        $action.Path = $entry.exe
        $action.WorkingDir = $entry.workdir
        $action.IsPlayAction = $true
        $actions = New-Object 'System.Collections.Generic.List[Playnite.SDK.Models.GameAction]'
        $actions.Add($action)
        $game.GameActions = $actions

        $list = New-Object 'System.Collections.Generic.List[Playnite.SDK.Models.Game]'
        $list.Add($game)
        $null = $PlayniteApi.Database.Games.Add($list)
        $byExe[$key] = $game
        $null = $added.Add($entry.name)
    }

    $message = if ($added.Count -gt 0) {
        "已加入 $($added.Count) 款：$($added -join '、')" +
        $(if ($skipped.Count -gt 0) { "`n跳过 $($skipped.Count) 款：$($skipped -join '、')" } else { '' })
    }
    else {
        "清单里的游戏都已在库中，无需导入。"
    }
    if (-not $Quiet) { $PlayniteApi.Dialogs.ShowMessage($message, 'Playnite → 本地游戏') }
    return $added.Count
}

function Sync-BlogPlaytime {
    param([switch]$Quiet)

    $steam = Read-BlogSteamPlaytime
    $eden = Read-BlogEdenPlaytime
    $steamCount = 0
    $edenCount = 0
    $updated = 0

    foreach ($game in $PlayniteApi.Database.Games) {
        if (-not $game.Name) { continue }

        $playtime = [uint64]$game.Playtime
        $lastPlayed = 0L
        if ($game.LastActivity) { $lastPlayed = ([datetimeoffset]$game.LastActivity).ToUnixTimeSeconds() }
        $source = $null
        $changed = $false

        # Steam 快捷方式：Playnite 走 steam:// 启动，看不到进程，时长只有 Steam 自己知道
        $gameId = [string]$game.GameId
        if ($gameId -match '^\d+$' -and $steam.ContainsKey($gameId)) {
            $source = 'steam'
            $entry = $steam[$gameId]
            $seconds = [uint64]$entry.minutes * 60
            if ($seconds -gt $playtime) { $playtime = $seconds; $changed = $true }
            if ($entry.lastPlayed -gt $lastPlayed) { $lastPlayed = $entry.lastPlayed; $changed = $true }
        }

        # 模拟器：进程是模拟器本身，Playnite 不知道玩了哪款，时长只有 Eden 自己知道
        foreach ($programId in (Get-BlogProgramIds -Game $game)) {
            if (-not $eden.ContainsKey($programId)) { continue }
            if (-not $source) { $source = 'eden' }
            if ($eden[$programId] -gt $playtime) { $playtime = $eden[$programId]; $changed = $true }
            break
        }

        if (-not $source) { continue }
        if ($source -eq 'steam') { $steamCount++ } else { $edenCount++ }
        if (-not $changed) { continue }

        $game.Playtime = $playtime
        if ($lastPlayed -gt 0) {
            $game.LastActivity = [datetimeoffset]::FromUnixTimeSeconds($lastPlayed).LocalDateTime
        }
        $PlayniteApi.Database.Games.Update($game)
        $updated++
    }

    $found = "Steam 记录 $steamCount 款、Eden 模拟器 $edenCount 款"
    $message = if ($updated -gt 0) {
        "已同步：$found，更新 $updated 条。"
    }
    else {
        "游玩时长已是最新：$found，没有需要更新的。"
    }
    if (-not $Quiet) {
        $PlayniteApi.Dialogs.ShowMessage($message, 'Playnite → 时长同步')
    }
    return $message
}

function Sync-BlogPlaytimeAction {
    param($scriptMainMenuItemActionArgs)

    try { Sync-BlogPlaytime | Out-Null }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 时长同步') }
}

function Invoke-BlogExport {
    param([switch]$Quiet)

    # 先补齐时长再导出；同步失败不该挡住导出
    if ($script:SyncPlaytimeOnExport) {
        try { Sync-BlogPlaytime -Quiet | Out-Null } catch { }
    }

    # Steam 官方快照里已有的游戏交给 pnpm snapshot，这里只导本地那部分
    $steamIds = @{}
    if (Test-Path -LiteralPath $script:SnapshotPath) {
        $snapshot = Get-Content -LiteralPath $script:SnapshotPath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($item in $snapshot.games) { $steamIds[[string]$item.id] = $true }
    }

    $games = New-Object System.Collections.ArrayList
    $usedIds = @{}

    # 先拍快照再遍历：导出过程中会往游戏链接里回写封面，直接枚举会边改边读
    foreach ($game in @($PlayniteApi.Database.Games)) {
        if ($game.Hidden -or -not $game.Name) { continue }
        # 没玩过的不导：博客只展示玩过的，也省得往仓库里塞图片
        if ($game.Playtime -eq 0) { continue }

        $gameId = [string]$game.GameId
        if ($gameId -and $steamIds.ContainsKey($gameId)) { continue }

        # 只有 Steam 库来的数字 id 才是真商店 appid。GOG / Epic / Xbox 的 GameId 也是数字
        # （Xbox 是 titleId，GOG 是商品号），照旧拼 store/app/<id> 会指向别人的商店页，
        # 所以还要看来源；来源读不到时保持老行为，免得把 Steam 那批也一起退化
        $steamAppId = Get-BlogSteamAppId -Game $game
        # 有真 appid 的用数字 id（与 manual 里能对上），其余一律拿游戏名当 id
        $storeApp = [bool]$steamAppId
        if ($storeApp) {
            $id = $steamAppId
        }
        else {
            $id = $game.Name.Trim()
        }

        # 同名游戏（不同平台的同一作）在博客里要能分开，撞名就加序号
        $key = [string]$id
        if ($usedIds.ContainsKey($key)) {
            $suffix = 2
            while ($usedIds.ContainsKey("$key ($suffix)")) { $suffix++ }
            $id = "$key ($suffix)"
            $key = [string]$id
        }
        $usedIds[$key] = $true

        $lastPlayed = 0
        if ($game.LastActivity) {
            $lastPlayed = [long]([datetimeoffset]$game.LastActivity).ToUnixTimeSeconds()
        }

        # 行封面是 460x215 的横条：Xbox / GOG / 模拟器这些没有 Steam appid 的，一律用
        # SteamGridDB 的 920x430 网格图外链，一个二进制都不往仓库里塞。
        # 地址优先取游戏「链接」里的 BlogCover（右键菜单点的），没有才按名字现查
        $cover = $null
        if (-not $storeApp) {
            $cover = Get-BlogCover -Name $game.Name.Trim() -Game $game
        }

        $record = [pscustomobject][ordered]@{
            id              = $id
            name            = $game.Name.Trim()
            playtimeForever = [int][math]::Floor($game.Playtime / 60)
            timeLastPlayed  = $lastPlayed
            cover           = $cover
            # 非 Steam 游戏不猜链接：blog 侧在 data/manual/steam.ts 里自己填
            link            = if ($steamAppId) { "https://store.steampowered.com/app/$steamAppId" } else { $null }
        }
        $null = $games.Add($record)
    }

    $payload = [ordered]@{
        exportedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
        games      = @($games | Sort-Object { $_.timeLastPlayed } -Descending)
    }

    [System.IO.File]::WriteAllText(
        $script:JsonPath,
        (ConvertTo-BlogJson -Payload $payload),
        (New-Object System.Text.UTF8Encoding($false)))

    if (-not $Quiet) {
        $PlayniteApi.Dialogs.ShowMessage(
            "已导出 $($games.Count) 款本地游戏到`n$($script:JsonPath)",
            'Playnite → 博客')
    }
    return $games.Count
}

function ConvertTo-BlogScalar {
    param($Value)

    # 借 ConvertTo-Json 做字符串转义，其余类型直接写字面量
    if ($null -eq $Value) { return "null" }
    if ($Value -is [string]) { return (ConvertTo-Json -InputObject $Value -Compress) }
    if ($Value -is [bool]) { if ($Value) { return "true" } return "false" }
    return [string]$Value
}

function ConvertTo-BlogJson {
    param($Payload)

    # PowerShell 5.1 的 ConvertTo-Json 缩进是坏的（键值间双空格、嵌套数组漂移），自己拼 2 空格缩进
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("{")
    $lines.Add('  "exportedAt": ' + (ConvertTo-BlogScalar -Value $Payload.exportedAt) + ",")

    $games = @($Payload.games)
    if ($games.Count -eq 0) {
        $lines.Add('  "games": []')
    }
    else {
        $lines.Add('  "games": [')
        for ($i = 0; $i -lt $games.Count; $i++) {
            $properties = @($games[$i].PSObject.Properties)
            $lines.Add("    {")
            for ($j = 0; $j -lt $properties.Count; $j++) {
                $comma = if ($j -lt $properties.Count - 1) { "," } else { "" }
                $line = '      "' + $properties[$j].Name + '": ' + (ConvertTo-BlogScalar -Value $properties[$j].Value) + $comma
                $lines.Add($line)
            }
            $tail = if ($i -lt $games.Count - 1) { "," } else { "" }
            $lines.Add("    }" + $tail)
        }
        $lines.Add("  ]")
    }

    $lines.Add("}")
    return (($lines -join "`r`n") + "`r`n")
}

function Export-BlogLibrary {
    param($scriptMainMenuItemActionArgs)

    Invoke-BlogExport | Out-Null
}

# Playnite 用 AddCommand(FunctionInfo) 调事件函数，此时函数体里的 $script: 落在
# 调用方作用域而不是模块作用域，开关读出来全是 $null。所以事件入口只做转发，
# 真正的逻辑放在模块内部函数里（内部函数再读 $script: 才是对的）。
function OnGameStopped {
    param($eventArgs)

    Invoke-BlogOnGameStopped
}

function Invoke-BlogOnGameStopped {
    if (-not $script:ExportOnGameStop) { return }
    try { Invoke-BlogExport -Quiet | Out-Null }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 博客') }
}

# 开机时补齐清单里的本地游戏；出错只写日志文件，不弹窗打扰
function OnApplicationStarted {
    param($eventArgs)

    Invoke-BlogOnApplicationStarted
}

function Invoke-BlogOnApplicationStarted {
    if (-not $script:ImportLocalGamesOnStart) { return }
    try { Import-BlogLocalGames -Quiet | Out-Null }
    catch {
        try {
            $dir = Split-Path -Parent $script:SteamGridDbCachePath
            if (-not (Test-Path -LiteralPath $dir)) { $null = New-Item -ItemType Directory -Path $dir -Force }
            $stamp = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
            [System.IO.File]::AppendAllText(
                (Join-Path $dir 'import.log'),
                "[$stamp] 导入本地游戏失败 - $($_.Exception.Message)`r`n",
                (New-Object System.Text.UTF8Encoding($false)))
        }
        catch { }
    }
}

function Import-BlogLocalGamesAction {
    param($scriptMainMenuItemActionArgs)

    try { Import-BlogLocalGames | Out-Null }
    catch { $PlayniteApi.Dialogs.ShowErrorMessage($_.Exception.Message, 'Playnite → 本地游戏') }
}

function GetMainMenuItems {
    param($getMainMenuItemsArgs)

    # '@' 表示挂在主菜单的扩展下，后面接子菜单名；和右键菜单共用同一个组名
    $section = '@LuJiejie Blog Tools'

    $export = New-Object Playnite.SDK.Plugins.ScriptMainMenuItem
    $export.Description = '导出到博客'
    $export.FunctionName = 'Export-BlogLibrary'
    $export.MenuSection = $section

    $sync = New-Object Playnite.SDK.Plugins.ScriptMainMenuItem
    $sync.Description = '同步游玩时长'
    $sync.FunctionName = 'Sync-BlogPlaytimeAction'
    $sync.MenuSection = $section

    $import = New-Object Playnite.SDK.Plugins.ScriptMainMenuItem
    $import.Description = '导入清单里的本地游戏'
    $import.FunctionName = 'Import-BlogLocalGamesAction'
    $import.MenuSection = $section

    $covers = New-Object Playnite.SDK.Plugins.ScriptMainMenuItem
    $covers.Description = '为全库本地游戏补横向封面'
    $covers.FunctionName = 'Update-BlogCovers'
    $covers.MenuSection = $section

    return @($export, $sync, $import, $covers)
}

# 游戏右键：选中的若干款一起处理，名字能对上的静默写链接，只有搜不到的才逐款弹窗
function GetGameMenuItems {
    param($getGameMenuItemsArgs)

    $fetch = New-Object Playnite.SDK.Plugins.ScriptGameMenuItem
    $fetch.Description = '抓取横向封面'
    $fetch.FunctionName = 'Update-BlogGameCoverAction'
    $fetch.MenuSection = 'LuJiejie Blog Tools'

    $clear = New-Object Playnite.SDK.Plugins.ScriptGameMenuItem
    $clear.Description = '清除横向封面'
    $clear.FunctionName = 'Clear-BlogGameCoverAction'
    $clear.MenuSection = 'LuJiejie Blog Tools'

    return @($fetch, $clear)
}
