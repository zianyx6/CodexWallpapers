# GPT 龙娘 · 工作概览

银发龙娘在桌前写字，身后的全息屏每 5 秒刷新一次。屏幕上方显示五小时与每周剩余额度及重置倒计时，下方按会话列出项目、当前操作、累计 Token、上下文占用和最近一次调用的缓存命中率。日志缺少的额度窗口会显示为「—」。

![龙娘与全息控制台，画面中为演示数据](example.jpg)

**使用壁纸**

1. [下载壁纸 ZIP](DragonDesk-Wallpaper.zip?raw=true)，解压得到 `CodexWallpapers-DragonDesk` 文件夹。
2. 在 Steam 库中右键 **Wallpaper Engine → 管理 → 浏览本地文件**。进入 `projects/myprojects`，将解压得到的整个 `CodexWallpapers-DragonDesk` 文件夹放入其中。请确认 `project.json` 直接位于该文件夹下。重新打开 Wallpaper Engine 壁纸浏览器，搜索「GPT 龙娘 · 工作概览」并应用。
3. 首次使用实时数据，在自己的 Windows 电脑上按说明安装一次采集器。[采集器下载与安装](../../wallpaper-companion/)

也可以使用编辑器导入。将解压文件夹中的 `index.html` 拖到壁纸编辑器的「创建壁纸」按钮，编辑器会将同目录的页面和素材一并复制。安装采集器后，切回壁纸即可看到本机读数；之后采集器随 Windows 登录待命，收到壁纸请求时读取会话日志。

**编辑源码**

`index.html` 是页面入口，`app.js` 读取本机快照，`style.css` 控制排版、进度条和屏幕反光。编辑器使用 `project.json` 加载 Web 壁纸，运行资源包括这三个前端文件、`assets/` 和项目封面 `preview.jpg`。无需前端构建步骤。

插画围绕社区 GPT 龙娘形象创作，使用 AI 生成并调整表情。图中的实时界面由网页绘制，预览里的项目和用量均为虚构示例。[角色设计参考](https://github.com/Tests4gptplay/ai-gijinka-art-world/blob/main/characters/gpt.md)
