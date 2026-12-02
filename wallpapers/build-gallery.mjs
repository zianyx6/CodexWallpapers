import { copyFile, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const ownerRepo = process.env.GITHUB_REPOSITORY || 'zianyx6/CodexWallpapers';
if (!/^[a-z\d-]+\/[a-z\d_.-]+$/i.test(ownerRepo)) throw new Error('Invalid GitHub repository name');
const repository = 'https://github.com/' + ownerRepo;
const siteArgument = process.argv.indexOf('--site');
const destination = siteArgument === -1 ? null : process.argv[siteArgument + 1];
if (siteArgument !== -1 && (!destination || destination.startsWith('--'))) throw new Error('--site needs an output directory');
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);

async function requireLocalAsset(folder, filename) {
  if (typeof filename !== 'string') throw new Error(folder + ' needs a local asset path');
  const parts = filename.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || /[:\\]/.test(part))) {
    throw new Error('Invalid asset path: ' + filename);
  }
  let current = path.join(directory, folder);
  for (const part of parts) {
    current = path.join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error('Linked assets cannot be published: ' + filename);
  }
  if (!(await lstat(current)).isFile()) throw new Error('Expected a file: ' + filename);
}

async function findWallpapers() {
  const entries = [];
  for (const folder of await readdir(directory, { withFileTypes: true })) {
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue;
    const files = await readdir(path.join(directory, folder.name), {withFileTypes: true});
    const names = files.filter(file => file.isFile()).map(file => file.name);
    if (!names.includes('project.json')) throw new Error(folder.name + ' needs project.json');
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(folder.name)) throw new Error('Invalid wallpaper slug: ' + folder.name);
    const project = JSON.parse(await readFile(path.join(directory, folder.name, 'project.json'), 'utf8'));
    const archives = names.filter(name => name.toLowerCase().endsWith('.zip'));
    if (archives.length !== 1) throw new Error(folder.name + ' needs exactly one downloadable ZIP.');
    if (!names.includes('README.md')) throw new Error(folder.name + ' needs README.md');
    if (project.type !== 'web' || typeof project.title !== 'string' || !project.title.trim()) throw new Error(folder.name + ' needs a named Web wallpaper.');
    await requireLocalAsset(folder.name, project.file);
    await requireLocalAsset(folder.name, project.preview);
    const image = ['example.jpg', 'example.png', 'example.webp'].find(name => names.includes(name)) || project.preview;
    if (!/\.(?:jpe?g|png|webp|gif)$/i.test(image)) throw new Error('Unsupported preview image: ' + image);
    const local = name => './' + folder.name + '/' + name.split('/').map(encodeURIComponent).join('/');
    entries.push({
      slug: folder.name, title: project.title,
      description: String(project.description || '').split(/\n\s*\n/)[0].trim(),
      preview: local(image), archive: local(archives[0]),
    });
  }
  return entries.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));
}

const entries = await findWallpapers();
const title = '壁纸目录';
const subtitle = '适用于 Windows 上的 Wallpaper Engine，可选配本机 Codex 用量数据。';
const repoPath = pathname => repository + '/tree/main/' + pathname;
const details = ({slug}) => repoPath('wallpapers/' + slug);
const companion = repoPath('wallpaper-companion');
function card(item) {
  const name = escape(item.title);
  return `<article class="piece">
    <a class="art" href="${escape(item.preview)}" aria-label="查看${name}的大图"><img src="${escape(item.preview)}" alt="${name}，壁纸效果预览" width="1600" height="900"></a>
    <div class="piece-body"><h2>${name}</h2>
      <p>${escape(item.description)}</p>
      <div class="actions"><a class="button" href="${escape(item.archive)}" download>下载壁纸 ZIP</a><a class="link" href="${escape(details(item))}">安装说明与源码 <span aria-hidden="true">↗</span></a></div>
    </div>
  </article>`;
}
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark"><title>${title} · CodexWallpapers</title><link rel="stylesheet" href="gallery.css"></head>
<body><div class="shell">
<header><a class="brand" href="${repository}">CodexWallpapers</a><nav aria-label="主要导航"><a href="${repoPath('.agents/skills/create-codex-wallpaper')}">用 AI 制作</a><a href="${companion}">采集器</a><a href="submit.html">提交壁纸 <span aria-hidden="true">↗</span></a></nav></header>
<main><section class="intro"><h1>${title}</h1><p>${subtitle}</p></section>
<div class="pieces">${entries.map(card).join('\n') || '<p>暂时没有可下载的壁纸。</p>'}</div></main>
<footer><a href="${repository}">GitHub 仓库</a><a href="${companion}">下载与安装采集器</a></footer>
</div></body></html>
`;

console.log('Verified ' + entries.length + ' wallpaper project(s).');

// Only public gallery assets are needed on the static host.
if (destination) {
  const output = path.resolve(destination);
  if (output === directory || output.startsWith(directory + path.sep)) throw new Error('Choose a separate output directory');
  await mkdir(output, {recursive: true});
  await writeFile(path.join(output, 'index.html'), html, 'utf8');
  const submitPage = await readFile(path.join(directory, 'submit.html'), 'utf8');
  await writeFile(path.join(output, 'submit.html'), submitPage.replaceAll('zianyx6/CodexWallpapers', ownerRepo), 'utf8');
  for (const filename of ['submit.js', 'gallery.css']) await copyFile(path.join(directory, filename), path.join(output, filename));
  for (const entry of entries) {
    await mkdir(path.join(output, entry.slug), {recursive: true});
    for (const resource of [entry.preview, entry.archive]) {
      const local = decodeURIComponent(resource);
      const destinationFile = path.join(output, local);
      await mkdir(path.dirname(destinationFile), { recursive: true });
      await copyFile(path.join(directory, local), destinationFile);
    }
  }
}
