# GPT 龙娘工作壁纸 · 本地采集器

这个可选组件让 Wallpaper Engine 的“GPT 龙娘 · 工作概览”显示当前 Windows 用户的 Codex 用量。首次安装后，登录 Windows 时会启动本地服务，选用壁纸时由页面请求刷新。

1. [下载采集器 ZIP](https://github.com/zianyx6/QuotaCorner/raw/refs/heads/main/wallpaper-companion/DragonDesk-Companion.zip)，在 Windows 上解压。
2. 双击 `Install-Companion.cmd`，然后在 Wallpaper Engine 里应用龙娘壁纸。需要 Codex 桌面运行时中的 Node.js，或已安装在 PATH 中的 Node.js 22 及以上版本。
3. 在 Codex 中使用一次会话。壁纸每 5 秒请求一次本机读数，可用额度窗口和重置时间取决于最近的日志。

采集器读取 `CODEX_HOME/sessions` 或当前用户的 `.codex/sessions`，在 `127.0.0.1:47831` 提供项目名、会话标识、活动类别和用量。最近调用的输入量用于估算上下文占用，缓存命中率按缓存输入占输入总量计算。服务的连接范围是本机；使用这台机器的其他程序也可能访问该端口。

**卸载**　在解压目录打开 PowerShell，运行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\Uninstall-Companion.ps1` 即可移除采集器和登录启动项。壁纸可在 Wallpaper Engine 的订阅列表单独移除。

下载包附有可阅读的源代码。可使用 `Get-FileHash .\DragonDesk-Companion.zip -Algorithm SHA256` 与 [SHA256SUMS.txt](https://github.com/zianyx6/QuotaCorner/blob/main/wallpaper-companion/SHA256SUMS.txt) 核对文件。
