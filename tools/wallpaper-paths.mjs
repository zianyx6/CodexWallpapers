import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = fs.realpathSync(fileURLToPath(new URL('../', import.meta.url)));
export const wallpapersDir = path.join(repoRoot, 'wallpapers');

export function wallpaperDirectory(slug) {
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  if (typeof slug !== 'string' || slug.length > 48
      || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || reserved.test(slug)) {
    throw new Error('目录名应使用小写英文、数字和连字符（最多 48 个字符）。');
  }
  if (fs.realpathSync(wallpapersDir) !== wallpapersDir) {
    throw new Error('wallpapers 目录不能指向仓库外的路径。');
  }
  return path.join(wallpapersDir, slug);
}
