import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoRoot, wallpaperDirectory } from './wallpaper-paths.mjs';

const allowedExtensions = new Set([
  '.html', '.css', '.js', '.mjs', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif',
  '.woff', '.woff2', '.ttf', '.otf', '.mp4', '.webm', '.mp3', '.ogg', '.wav', '.json',
]);

function checkMember(project, name) {
  if (typeof name !== 'string' || /[\\:<>"|?*\x00-\x1f]/u.test(name)) {
    throw new Error(`无效的运行文件路径：${name}`);
  }
  const parts = name.split('/');
  if (parts.some(part => !part || part.startsWith('.') || /[ .]$/.test(part))
      || !allowedExtensions.has(path.extname(name).toLowerCase()) || name.toLowerCase() === 'wallpaper.json') {
    throw new Error(`无效的运行文件路径：${name}`);
  }
  const source = path.join(project, ...parts);
  if (source !== fs.realpathSync(source) || !fs.statSync(source).isFile()) {
    throw new Error(`需要项目内的普通文件：${name}`);
  }
  return source;
}

function writeArchive(staging, slug, zipFile) {
  if (process.platform === 'win32') {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      'Add-Type -AssemblyName System.IO.Compression,System.IO.Compression.FileSystem',
      '$root = $env:CODEX_WALLPAPER_STAGING',
      '$archive = [IO.Compression.ZipFile]::Open($env:CODEX_WALLPAPER_OUTPUT, [IO.Compression.ZipArchiveMode]::Create)',
      'try { foreach ($file in [IO.Directory]::EnumerateFiles($root, "*", [IO.SearchOption]::AllDirectories)) {',
      '$entry = $file.Substring($root.Length + 1).Replace([char]92,[char]47)',
      '[IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file,$entry) | Out-Null',
      '} } finally { $archive.Dispose() }',
    ].join('\n');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      env: { ...process.env, CODEX_WALLPAPER_STAGING: staging, CODEX_WALLPAPER_OUTPUT: zipFile },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  } else {
    execFileSync('python3', ['-m', 'zipfile', '-c', zipFile, slug], { cwd: staging });
  }
}

function build(slug) {
  const project = wallpaperDirectory(slug);
  if (fs.realpathSync(project) !== project) throw new Error('项目目录不能是链接。');
  const manifest = JSON.parse(fs.readFileSync(checkMember(project, 'project.json'), 'utf8'));
  const metadataPath = path.join(project, 'wallpaper.json');
  if (fs.realpathSync(metadataPath) !== metadataPath) throw new Error('wallpaper.json 不能是链接。');
  const { runtimeFiles: files } = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  if (manifest.type !== 'web' || !Array.isArray(files) || !files.length) {
    throw new Error('项目需要 Web 类型的 project.json，以及 wallpaper.json 中的 runtimeFiles 清单。');
  }
  for (const required of ['project.json', manifest.file, manifest.preview]) {
    if (!files.includes(required)) throw new Error(`runtimeFiles 缺少入口、清单或封面：${required}`);
  }
  const sources = files.map(name => checkMember(project, name));
  if (new Set(files.map(name => name.toLowerCase())).size !== files.length) {
    throw new Error('runtimeFiles 中有重复文件名。');
  }
  const dist = path.join(repoRoot, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  if (fs.realpathSync(dist) !== dist) throw new Error('dist 目录不能是链接。');
  const target = path.join(dist, `${slug}.zip`);
  if (fs.existsSync(target)) throw new Error(`已存在 dist/${slug}.zip，请先移动旧包。`);
  const temp = fs.mkdtempSync(path.join(dist, '.package-'));
  const staging = path.join(temp, 'payload');
  try {
    for (const [i, name] of files.entries()) {
      const destination = path.join(staging, slug, name);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(sources[i], destination);
    }
    const zipFile = path.join(temp, 'result.zip');
    writeArchive(staging, slug, zipFile);
    fs.copyFileSync(zipFile, target, fs.constants.COPYFILE_EXCL);
    console.log(`已打包 ${files.length} 个运行文件到 dist/${slug}.zip。`);
  } finally {
    if (path.dirname(fs.realpathSync(temp)) === dist && path.basename(temp).startsWith('.package-')) {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
}

const usage = 'node tools/package-wallpaper.mjs <slug>';
if (['--help', '-h'].includes(process.argv[2])) console.log(usage);
else {
  try {
    if (process.argv.length !== 3) throw new Error(usage);
    build(process.argv[2]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
