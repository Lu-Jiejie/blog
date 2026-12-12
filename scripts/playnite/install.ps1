# 把 BlogExport 扩展装进 Playnite。默认建目录联接，改仓库里的 psm1 即时生效；
# 加 -Copy 则复制一份（改完要重跑）。
param(
    [string]$PlayniteExtensions = 'D:\Scoop\persist\playnite\Extensions',
    [switch]$Copy
)

$source = Join-Path $PSScriptRoot 'BlogExport'
$target = Join-Path $PlayniteExtensions 'BlogExport'

if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "找不到扩展目录：$source"
}
if (-not (Test-Path -LiteralPath $PlayniteExtensions -PathType Container)) {
    throw "找不到 Playnite 扩展目录：$PlayniteExtensions"
}

if (Test-Path -LiteralPath $target) {
    Remove-Item -LiteralPath $target -Recurse -Force
}

if ($Copy) {
    Copy-Item -LiteralPath $source -Destination $target -Recurse -Force
    "已复制到 $target"
}
else {
    New-Item -ItemType Junction -Path $target -Target $source | Out-Null
    "已联接 $target → $source"
}

'重启 Playnite 后，扩展菜单里会出现「导出本地游戏库到博客」。'
