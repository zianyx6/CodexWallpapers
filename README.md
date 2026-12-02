# CodexWallpapers

在 Windows 桌面上看 Codex 还剩多少额度，以及各个会话正在做什么。从这里下载壁纸，用 Wallpaper Engine（小红车）打开。实时数字来自自己电脑上的采集器。

## 壁纸目录

### GPT 龙娘 · 工作概览

[![银发龙娘坐在电脑前写字，全息屏显示额度与会话用量。画面使用演示数据。](wallpapers/dragon-desk/example.jpg)](wallpapers/dragon-desk/)

龙娘身后的全息屏用薄荷绿和浅紫色分别显示五小时、每周剩余额度及重置倒计时。下方按会话显示项目名、当前操作、累计 Token、上下文占用和缓存命中率，每 5 秒刷新。可用的额度窗口取决于 Codex 日志，缺少读数时显示「—」。

**[下载龙娘壁纸 ZIP](wallpapers/dragon-desk/DragonDesk-Wallpaper.zip?raw=true)** · [壁纸安装说明与源码](wallpapers/dragon-desk/) · [下载采集器 ZIP](wallpaper-companion/DragonDesk-Companion.zip?raw=true)

**工坊状态（2026-12-02）**　Wallpaper Engine 开发者已将这张壁纸的工坊条目标记为「不兼容」。Steam 通知没有说明具体原因。目前通过本仓库提供本地 Web 壁纸包。

## 第一次使用

1. 下载并解压壁纸 ZIP，把解压后目录里的 `index.html` 拖到 Wallpaper Engine 编辑器的「创建壁纸」按钮上，导入并应用。[图文预览与安装说明](wallpapers/dragon-desk/)
2. 要显示自己的用量，下载并解压采集器，双击 `Install-Companion.cmd`。这一步每台电脑只需做一次。[安装要求与卸载说明](wallpaper-companion/)
3. 使用一次 Codex 会话后查看壁纸。以后采集器随当前用户登录待命，壁纸打开时会自动请求本机读数。

本仓库的壁纸源码按主题放在 [wallpapers/](wallpapers/)，共用 [wallpaper-companion/](wallpaper-companion/) 中的采集器。预览图使用示例项目及用量。

## 旧版插件

曾用于客户端右上角的 **QuotaCorner** 已停止维护。旧版源码、安装与卸载说明、更新记录和第三方许可集中保存在[旧版归档](legacy/QuotaCorner/)。
