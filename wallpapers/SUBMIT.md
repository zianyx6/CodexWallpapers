# 提交一张壁纸

每张壁纸都放在独立目录下。投稿通过 GitHub Pull Request 进入本仓库的壁纸目录。你可以只上传新的作品目录，其他壁纸和采集器由各自的维护者更新。

## 准备目录

目录名使用小写英文字母、数字或短横线，例如 `wallpapers/moon-lab/`。选择仓库中尚未使用的名字。

| 文件 | 用途 |
| --- | --- |
| `project.json`、页面入口、样式、脚本、素材 | 在小红车中能独立打开的 Web 壁纸源码。项目名称和简介来自清单中的 `title` 和 `description`。 |
| `wallpaper.json` | 生成器会写入 `runtimeFiles` 运行文件清单以及可选的实时数据依赖。手工创作时可参考[龙娘壁纸的声明](dragon-desk/wallpaper.json)。 |
| `preview.jpg` 或清单指定的本地封面 | 小红车的项目缩略图。 |
| `example.jpg`、`example.png` 或 `example.webp` | 图库宽屏预览，建议使用带虚构数据的效果图。缺少宽屏图时图库会使用项目封面。 |
| 一份 `.zip` | 可直接下载导入的壁纸包，包含入口和运行所需素材。 |
| `README.md` | 作品介绍、导入方法、数据依赖和插画来源。 |

想用 AI 起稿，请从仓库中的[壁纸制作技能](../.agents/skills/create-codex-wallpaper/SKILL.md)开始。现有目录可作为文件组织的参考。[龙娘壁纸源码](./dragon-desk/)

运行 `node tools/package-wallpaper.mjs <slug>`，将生成的 `dist/<slug>.zip` 复制到作品目录后再上传。页面、素材和 ZIP 内容要一致，采集器单独分发。

## 网页投稿

1. [创建 GitHub Fork](https://github.com/zianyx6/CodexWallpapers/fork)，在你的副本中打开 `wallpapers/` 目录。
2. 选择 **Add file → Upload files**，把准备好的整个作品文件夹拖入，确认上传后的路径形如 `wallpapers/moon-lab/project.json`，将改动保存至副本。
3. 点击 **Contribute → Open pull request**，目标仓库选 `zianyx6/CodexWallpapers`，目标分支选 `main`。附上作品名称、预览图、素材来源，以及本机小红车的验证情况。

在本地使用 Git 投稿时，也可以直接提交该作品目录。合并后在线图库会从作品目录生成标题、简介、预览和下载按钮。可在仓库根目录运行 `node wallpapers/build-gallery.mjs --check` 核对文件，或运行 `node wallpapers/build-gallery.mjs --site dist-pages/wallpapers` 生成本地预览页。
