# CodexWallpapers 本地采集器

这个采集器为 CodexWallpapers 系列壁纸提供当前 Windows 用户的 Codex 用量。只需安装一次，同一台电脑上的兼容壁纸共用这份服务。登录 Windows 后服务待命，选用壁纸时按页面请求读取数据。

1. [下载采集器 ZIP](DragonDesk-Companion.zip?raw=true)，在 Windows 上解压。如果已经解压，请从下一步开始。
2. 双击 `Install-Companion.cmd`，然后在 Wallpaper Engine 里应用喜欢的 CodexWallpapers 壁纸。需要 Codex 桌面运行时中的 Node.js，或已安装在 PATH 中的 Node.js 22 及以上版本。
3. 在 Codex 中使用一次会话。壁纸每 5 秒请求一次本机读数，可用额度窗口和重置时间取决于最近的日志。

**临时运行**　如果已安装 Node.js 22 或更新版本，在解压后的采集器目录打开终端，输入 `node server.mjs` 即可试用。克隆整个仓库时则从仓库根目录运行 `node wallpaper-companion/server.mjs`。保持终端打开，按 Ctrl+C 结束。临时运行不会添加登录启动项。如果已安装的服务正在运行，可直接使用它。

采集器读取 `CODEX_HOME/sessions` 或当前用户的 `.codex/sessions`，在 `127.0.0.1:47831` 提供项目名、会话标识、活动类别和用量。最近调用的输入量用于估算上下文占用，缓存命中率按缓存输入占输入总量计算。服务的连接范围是本机；使用这台机器的其他程序也可能访问该端口。[接口与依赖说明](API.md)

**卸载**　在解压目录打开 PowerShell，运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-Companion.ps1` 即可移除采集器和登录启动项。壁纸可以在 Wallpaper Engine 中单独切换。

下载包附有可阅读的源代码。可使用 `Get-FileHash .\DragonDesk-Companion.zip -Algorithm SHA256` 与仓库中的 [SHA256SUMS.txt](SHA256SUMS.txt) 核对文件。
