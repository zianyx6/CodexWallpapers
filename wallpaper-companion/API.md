# 壁纸实时数据接口

每张壁纸独立运行。要显示这台电脑的 Codex 用量，连接共享的只读 HTTP 服务即可。地址、协议号和刷新间隔见 [contract.json](contract.json)。依赖声明保存在壁纸源码的 `wallpaper.json` 中，`optional: true` 表示离线也能展示壁纸。

| 请求 | 返回值 | 用途 |
| --- | --- | --- |
| `GET /health` | `{"app":"dragon-desk","protocol":2}` | 检查采集器是否就绪，不读取日志 |
| `GET /snapshot` | `version: 1` 的 JSON 对象 | 请求额度和会话快照，多张壁纸可共享一次读取 |

浏览器端每 5 秒向 `http://127.0.0.1:47831/snapshot` 请求一次，暂停壁纸时停止请求。检查响应的 `version`，再读取下列字段。所有时间戳都是 Unix 毫秒。

| 字段 | 含义 |
| --- | --- |
| `generatedAt` / `quota.observedAt` | 会话快照生成时间 / 当前显示的额度查询成功时间或日志事件时间 |
| `quotaSource` / `source` | 额度来源标识及可显示文字。新版返回 `account`（当前登录的 Codex 账户接口）或 `log`（会话日志），旧采集器可能省略标识 |
| `quota.fiveHour` / `quota.weekly` | 每个窗口是 `null` 或 `{remaining, resetsAt}`。remaining 为剩余百分比，重置时间可能为空 |
| `sessions[].workspace` / `operation` | 项目末级目录名、会话当前动作的简述 |
| `sessions[].totalTokens` | 该会话累计 Token |
| `contextTokens` / `contextWindow` / `contextPercent` | 会话最近调用的输入 Token、上下文窗口和估算占比 |
| `cachePercent` | 该会话最近调用的缓存输入占输入的百分比 |

无读数时返回 `null`，0 是有效值。多个会话的上下文百分比应分别显示。服务断开时标出状态，截图和演示使用虚构项目。其他本地工具也可以实现这个协议，使用另一个实现前先退出占用同端口的服务。

壁纸请求快照时，采集器通过本机 Codex 的标准输入输出接口发起 `account/rateLimits/read`，多张壁纸共用一份查询，每分钟最多一次。服务在等候时先返回日志或已有读数，下一次快照即可取到查询结果。额度取自同一份账户池快照，按 300 或 10080 分钟识别窗口；缺失窗口与已到重置点的旧数值均返回 `null`。可用积分是单独的账户字段。[Codex App Server 文档](https://developers.openai.com/codex/app-server/)

## Wallpaper Engine 和创意工坊

小红车公开的 Web 接口提供用户属性、音频、媒体和设备灯光等功能。公开文档未提供 Codex 账户额度或会话用量接口。Steam 对普通工坊物品的依赖是条目关联，下载到本地也不会替作者启动采集器。工坊曾移除可执行的 Application 类壁纸。[Web 壁纸接口](https://docs.wallpaperengine.io/en/web/overview.html) · [Steamworks 依赖关系](https://partner.steamgames.com/doc/api/ISteamUGC#AddDependency) · [Wallpaper Engine 公告](https://steamcommunity.com/games/431960/announcements/detail/699894448411116925)

一个可对照的工坊项目是 Prism：作者说明订阅后仍需手动启动它的 helper 安装程序。本项目选择独立分发采集器，便于所有壁纸共用、单独更新，也可从仓库临时运行。[Prism 安装说明](https://steamcommunity.com/sharedfiles/filedetails/?id=3841017002)
