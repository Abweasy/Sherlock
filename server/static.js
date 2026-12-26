import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOUNTS = { shared: path.join(ROOT, 'shared') };
const PUBLIC = path.join(ROOT, 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const SQUASHABLE = new Set(['.html', '.css', '.js', '.svg', '.txt']);
const squash = promisify(gzip);
const squashed = new Map(); // file -> { tag, data }, kept because there are only a few dozen

/** Map a URL to a file inside public/ or shared/, or null. */
export function resolvePath(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const [, first, ...rest] = pathname.split('/');
  const base = Object.hasOwn(MOUNTS, first) ? MOUNTS[first] : PUBLIC;
  const relative = base === PUBLIC ? pathname.slice(1) || 'index.html' : rest.join('/');
  const file = path.resolve(base, relative);
  return file.startsWith(base + path.sep) ? file : null;
}

/** A promise of the file's contents, gzipped. */
function gzipped(file, tag) {
  let entry = squashed.get(file);
  if (entry?.tag !== tag) {
    entry = { tag, data: readFile(file).then((raw) => squash(raw, { level: 9 })) };
    entry.data.catch(() => squashed.delete(file));
    squashed.set(file, entry);
  }
  return entry.data;
}

export async function serveStatic(req, res) {
  const fail = (code, text) => {
    res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(text);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Method not allowed');
  const file = resolvePath(req.url);
  const extension = file && path.extname(file);
  const type = file && TYPES[extension];
  const info = type && (await stat(file).catch(() => null));
  if (!info?.isFile()) return fail(404, 'Not found');

  const zip = SQUASHABLE.has(extension) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  const tag = `${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}`;
  const etag = `"${tag}${zip ? '-gz' : ''}"`;
  const headers = {
    'content-type': type,
    'cache-control': 'no-cache',
    etag,
    vary: 'accept-encoding',
    'x-content-type-options': 'nosniff',
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  if (zip) {
    const data = await gzipped(file, tag);
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': data.length });
    return res.end(req.method === 'HEAD' ? undefined : data);
  }
  res.writeHead(200, { ...headers, 'content-length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
