import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { wallpaperDirectory } from './wallpaper-paths.mjs';

const usage = 'node tools/create-wallpaper.mjs --slug moon-lab --title "月面观测站" --background art.png [--panel left|right] [--preview cover.jpg] [--accent "#94e5cd"] [--secondary "#ccb3fa"]';

function inspectImage(input, label) {
  if (!input) throw new Error(`缺少 ${label} 图片路径。`);
  const file = fs.realpathSync(input);
  if (!fs.statSync(file).isFile()) throw new Error(`${label} 需要一个 PNG 或 JPEG 文件。`);
  const header = Buffer.alloc(8);
  const fd = fs.openSync(file, 'r');
  try { fs.readSync(fd, header, 0, header.length, 0); }
  finally { fs.closeSync(fd); }
  if (header.equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { file, extension: 'png' };
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return { file, extension: 'jpg' };
  throw new Error(`${label} 不是 PNG 或 JPEG 文件。`);
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function create(options) {
  const output = wallpaperDirectory(options.slug);
  const baseline = wallpaperDirectory('dragon-desk');
  const title = options.title?.trim();
  if (!title || title.length > 64 || /[\x00-\x1f]/u.test(title)) {
    throw new Error('标题须为 1 至 64 个字符的单行文字。');
  }
  if (!['left', 'right'].includes(options.panel)) throw new Error('--panel 请选择 left 或 right。');
  for (const color of [options.accent, options.secondary]) {
    if (!/^#[\da-f]{6}$/i.test(color)) throw new Error('配色需采用 #RRGGBB 格式。');
  }
  const art = inspectImage(options.background, '--background');
  const cover = options.preview ? inspectImage(options.preview, '--preview') : null;
  const artPath = `assets/background.${art.extension}`;
  const previewPath = cover ? `preview.${cover.extension}` : artPath;
  const html = fs.readFileSync(new URL('./starter.html', import.meta.url), 'utf8')
    .replaceAll('{{title}}', () => escapeHtml(title));
  const commonFiles = ['app.js', 'style.css'];
  for (const name of commonFiles) fs.accessSync(path.join(baseline, name), fs.constants.R_OK);
  const manifest = {
    title, description: '从本机可选的 CodexWallpapers 采集器显示额度和会话用量。',
    type: 'web', file: 'index.html', preview: previewPath,
  };
  const metadata = {
    dependencies: { liveData: { id: 'codexwallpapers-companion', protocol: 2, snapshotVersion: 1, optional: true } },
    runtimeFiles: [...new Set(['index.html', ...commonFiles, 'theme.css', 'project.json', artPath, previewPath])],
  };
  const theme = `:root {
  --wallpaper-art: url("${artPath}");
  --five-hour-accent: ${options.accent};
  --weekly-accent: ${options.secondary};
}
#stage { background-size: cover; }
#console {
  left: ${options.panel === 'left' ? '3%' : '39%'};
  top: 12%;
  width: 58%;
  height: 65%;
  background: linear-gradient(130deg, #15223eec, #18243bd9);
  border-radius: 12px;
}
h1 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.connection { flex-shrink: 0; }
`;

  try { fs.mkdirSync(output); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`壁纸目录已存在：${output}。请换一个 --slug。`);
    throw error;
  }
  // Only roll back files created by this invocation, leaving other work intact.
  const created = [];
  const assetsDir = path.join(output, 'assets');
  const write = (name, body) => {
    fs.writeFileSync(path.join(output, name), body, { flag: 'wx' });
    created.push(name);
  };
  const copy = (source, name) => {
    fs.copyFileSync(source, path.join(output, name), fs.constants.COPYFILE_EXCL);
    created.push(name);
  };
  try {
    fs.mkdirSync(assetsDir);
    copy(art.file, artPath);
    if (cover) copy(cover.file, previewPath);
    for (const name of commonFiles) copy(path.join(baseline, name), name);
    write('index.html', html);
    write('theme.css', theme);
    write('project.json', JSON.stringify(manifest, null, 2) + '\n');
    write('wallpaper.json', JSON.stringify(metadata, null, 2) + '\n');
  } catch (error) {
    for (const name of created.reverse()) fs.unlinkSync(path.join(output, name));
    for (const dir of [assetsDir, output]) {
      if (fs.existsSync(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
    }
    throw error;
  }
  console.log(`已生成 wallpapers/${options.slug}/。打开 index.html 预览，编辑 theme.css 调整布局和颜色。`);
}

try {
  const { values } = parseArgs({ options: {
    slug: { type: 'string' }, title: { type: 'string' }, background: { type: 'string' },
    preview: { type: 'string' }, panel: { type: 'string', default: 'right' },
    accent: { type: 'string', default: '#94e5cd' }, secondary: { type: 'string', default: '#ccb3fa' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) console.log(usage);
  else create(values);
} catch (error) {
  console.error(error.message);
  console.error(usage);
  process.exitCode = 1;
}
