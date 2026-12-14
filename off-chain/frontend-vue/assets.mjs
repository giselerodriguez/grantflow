import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_DIST = fileURLToPath(new URL('./dist/', import.meta.url));
const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };

// Rutas exactas desde el build, nunca desde un nombre suministrado por HTTP.
export function loadBuiltAssets(dir = DEFAULT_DIST) {
  let total = 0;
  const files = new Map();
  const read = (file, route, type) => {
    const s = lstatSync(file);
    if (!s.isFile() || s.size > 8 * 1024 * 1024) throw Error('build_asset_invalid');
    total += s.size;
    if (total > 16 * 1024 * 1024) throw Error('build_size');
    files.set(route, { type, bytes: readFileSync(file) });
  };
  if (!lstatSync(dir).isDirectory()) throw Error('build_dir_invalid');
  read(join(dir, 'index.html'), '/', 'text/html; charset=utf-8');
  const assets = join(dir, 'assets');
  if (!lstatSync(assets).isDirectory()) throw Error('build_assets_invalid');
  const names = readdirSync(assets);
  if (names.length > 64) throw Error('build_asset_count');
  for (const name of names) {
    const m = /^[A-Za-z0-9_-]+\.(js|css)$/.exec(name);
    if (!m) throw Error('build_asset_name');
    read(join(assets, name), `/assets/${name}`, TYPES[m[1]]);
  }
  const html = files.get('/').bytes.toString('utf8');
  // El HTML generado debe referenciar únicamente recursos compilados locales.
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  if (!scripts.length || /<style\b|\b(?:style|on\w+)\s*=/i.test(html)) throw Error('build_inline');
  for (const [, attrs, body] of scripts) {
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    if (!src || body.trim() || !files.get(src)?.type.startsWith('text/javascript')) throw Error('build_script');
  }
  let styles = 0;
  for (const [, attrs] of html.matchAll(/<link\b([^>]*)>/gi)) {
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
    if (!href || !files.has(href)) throw Error('build_link');
    if (files.get(href).type.startsWith('text/css')) styles++;
  }
  if (!styles) throw Error('build_stylesheet');
  return files;
}
