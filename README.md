# CodexWallpapers

在 Windows 桌面上看 Codex 的剩余额度和会话用量。选一张现成的 Wallpaper Engine 壁纸，也可以拉取仓库，让 AI 根据你想要的场景制作一张。

**[浏览壁纸](https://zianyx6.github.io/CodexWallpapers/wallpapers/)** · **[提交壁纸](https://zianyx6.github.io/CodexWallpapers/wallpapers/submit.html)** · **[用 AI 制作](.agents/skills/create-codex-wallpaper/)**

[![GPT 龙娘在桌前写字，全息屏显示虚构的会话示例。点击查看壁纸。](wallpapers/dragon-desk/example.jpg)](wallpapers/dragon-desk/)

**GPT 龙娘 · 工作概览** 在全息屏上显示五小时与每周剩余额度、重置时间、项目动态、累计 Token、上下文占用和缓存命中率。可用额度窗口由当前 Codex 账户决定。[下载壁纸 ZIP](wallpapers/dragon-desk/DragonDesk-Wallpaper.zip?raw=true) · [安装与作品说明](wallpapers/dragon-desk/)

[![花信来时，玉树樱站在樱花树下，河畔木牌显示示例用量](wallpapers/tamaki-sakura-spring/example.jpg)](wallpapers/tamaki-sakura-spring/)

**花信来时 · Tamaki Sakura** 默认是一张樱花河岸插画。在壁纸属性中打开「显示 Codex 用量」，就能从河边的木牌上查看自己的额度和会话。[下载壁纸 ZIP](wallpapers/tamaki-sakura-spring/tamaki-sakura-spring.zip?raw=true) · [安装与作品说明](wallpapers/tamaki-sakura-spring/)

## 想显示自己的数据？

下载壁纸后，把解压目录中的 `index.html` 拖到小红车编辑器的「创建壁纸」上并应用。壁纸和实时数据采集器分别分发。只看画面可以直接使用；要看实时用量，在本机安装一次共享采集器，之后所有兼容壁纸都能自动读取。已安装过的用户可以直接换壁纸。[下载采集器](wallpaper-companion/DragonDesk-Companion.zip?raw=true) · [安装、免安装试用与卸载](wallpaper-companion/) · [接口说明](wallpaper-companion/API.md)

## 做一张自己的

克隆仓库，在仓库根目录打开 Codex，调用 `$create-codex-wallpaper` 并描述场景。例如：

> 用 $create-codex-wallpaper 做一张雨夜电车壁纸，车窗在左，右侧站牌显示剩余额度和会话用量。画面用暖黄色车灯和深蓝色雨幕，数字要清晰。请生成可导入小红车的 ZIP。

使用其他代码助手时，可以复制[通用提示词](.agents/skills/create-codex-wallpaper/references/prompt.md)。作品默认生成在你的仓库副本里。要分享时，从[壁纸投稿页](https://zianyx6.github.io/CodexWallpapers/wallpapers/submit.html)上传作品目录并发起 Pull Request。每张作品独立打包，共用同一份采集器。[投稿文件清单](wallpapers/SUBMIT.md)

旧版客户端内嵌插件已停止维护。需要查旧版本或卸载时，见 [QuotaCorner 归档](legacy/QuotaCorner/)。
