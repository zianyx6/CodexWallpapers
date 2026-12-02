# CodexWallpapers 本地采集器

这个采集器为 CodexWallpapers 系列壁纸提供当前 Windows 用户的 Codex 用量。只需安装一次，同一台电脑上的兼容壁纸共用这份服务。登录 Windows 后服务待命，选用壁纸时按页面请求读取数据。

1. [下载采集器 ZIP](DragonDesk-Companion.zip?raw=true)，在 Windows 上解压。如果已经解压，请从下一步开始。
2. 双击 `Install-Companion.cmd`，然后在 Wallpaper Engine 里应用喜欢的 CodexWallpapers 壁纸。需要 Codex 桌面运行时中的 Node.js，或已安装在 PATH 中的 Node.js 22 及以上版本。
3. 在桌面 Codex 中登录使用的账号。壁纸每 5 秒刷新一次本机快照。使用壁纸期间，采集器最多每分钟通过 Codex 的只读账户接口查询一次额度，空闲时也能读到最新余额。只有每周窗口的账号，五小时栏显示「—」。

**从旧版更新**　重新下载上面的 ZIP，完整解压并双击 `Install-Companion.cmd`。安装程序会更新并重启现有采集器，已应用的壁纸会在后续刷新时接收新读数。

**临时运行**　如果已安装 Node.js 22 或更新版本，在解压后的采集器目录打开终端，输入 `node server.mjs` 即可试用。克隆整个仓库时则从仓库根目录运行 `node wallpaper-companion/server.mjs`。保持终端打开，按 Ctrl+C 结束。临时运行不会添加登录启动项。如果已安装的服务正在运行，可直接使用它。

采集器调用已安装 Codex 的 `account/rateLimits/read`，由 Codex 使用当前登录状态查询账户额度。接口不可用时，采集器比较上次账户读数和会话日志的时间，保留可用读数。壁纸页脚显示额度来源及读取时间。会话统计来自 `CODEX_HOME/sessions` 或当前用户的 `.codex/sessions`，最近调用的输入量用于估算上下文占用，缓存命中率按缓存输入占输入总量计算。服务仅监听 `127.0.0.1:47831`，本机其他程序也可能访问该端口。[接口与依赖说明](API.md) · [Codex 账户接口](https://developers.openai.com/codex/app-server/)

**卸载**　在解压目录打开 PowerShell，运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-Companion.ps1` 即可移除采集器和登录启动项。壁纸可以在 Wallpaper Engine 中单独切换。

下载包附有可阅读的源代码。可使用 `Get-FileHash .\DragonDesk-Companion.zip -Algorithm SHA256` 与仓库中的 [SHA256SUMS.txt](SHA256SUMS.txt) 核对文件。
