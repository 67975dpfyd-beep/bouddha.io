import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd().endsWith('public_html')
  ? process.cwd()
  : path.join(process.cwd(), 'public_html');

async function readText(filePath) {
  return fs.readFile(filePath, 'utf8');
}

function toProjectPath(ref = '', baseDir = ROOT) {
  const raw = String(ref || '').trim();
  if (!raw) return null;
  if (/^https?:|^data:|^mailto:|^tel:/.test(raw)) return null;
  if (/^file:/.test(raw)) return null;

  const withoutQuery = raw.split('?')[0].split('#')[0];
  if (!withoutQuery) return null;

  if (withoutQuery.includes('/Users/')) {
    return null;
  }

  if (/^\/(?:Users|home|private|var|tmp|mnt|usr|opt|Applications)\//i.test(withoutQuery)) {
    return null;
  }

  if (withoutQuery.startsWith('/')) {
    return path.join(ROOT, withoutQuery.slice(1));
  }

  return path.join(baseDir, withoutQuery);
}

function collectRefsFromHtml(html = '', baseDir = ROOT) {
  const refs = [];
  const attrRegex = /\b(?:src|href|poster|data-src|data-srcset|srcset)=("([^"]+)"|'([^']+)'|([^\s>"']+))/g;
  let match = null;
  while ((match = attrRegex.exec(html))) {
    const value = match[2] || match[3] || match[4] || '';
    const entries = [];

    if (match[0].toLowerCase().startsWith('srcset') || match[0].toLowerCase().startsWith('data-srcset')) {
      value.split(',').forEach((entry) => {
        const candidate = entry.trim().split(/\s+/)[0];
        if (candidate) entries.push(candidate);
      });
    } else {
      entries.push(value);
    }

    for (const candidate of entries) {
      const filePath = toProjectPath(candidate, baseDir);
      if (filePath) refs.push(filePath);
    }
  }
  return refs;
}

function collectRefsFromCss(css = '', baseDir = ROOT) {
  const refs = [];
  const urlRegex = /url\(([^)]+)\)/g;
  let match = null;
  while ((match = urlRegex.exec(css))) {
    const raw = match[1].trim().replace(/^["']|["']$/g, '');
    const filePath = toProjectPath(raw, baseDir);
    if (filePath) refs.push(filePath);
  }
  return refs;
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const collectFiles = async (currentDir, matcher) => {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    const results = [];
    for (const entry of entries) {
      const nextPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'uploads') continue;
        results.push(...await collectFiles(nextPath, matcher));
        continue;
      }
      if (entry.isFile() && matcher(entry.name)) {
        results.push(nextPath);
      }
    }
    return results;
  };

  const htmlFiles = await collectFiles(ROOT, (name) => name.endsWith('.html'));
  const cssFiles = await collectFiles(ROOT, (name) => name.endsWith('.css'));

  const targets = [
    ...htmlFiles.map((path) => ({ path, collect: collectRefsFromHtml })),
    ...cssFiles.map((path) => ({ path, collect: collectRefsFromCss })),
  ];

  const missing = [];
  const seen = new Set();

  for (const target of targets) {
    const content = await readText(target.path);
    const refs = target.collect(content, path.dirname(target.path));
    for (const filePath of refs) {
      const normalized = path.normalize(filePath);
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      if (!(await exists(normalized))) {
        missing.push({ from: target.path, file: normalized });
      }
    }
  }

  if (!missing.length) {
    process.stdout.write('Audit assets OK: no missing local references.\n');
    return;
  }

  process.stderr.write('Audit assets KO: missing references detected:\n');
  missing.forEach((item) => {
    process.stderr.write(` - ${item.from} -> ${path.relative(ROOT, item.file)}\n`);
  });
  process.exitCode = 1;
}

main().catch((error) => {
  process.stderr.write(`Audit failed: ${error?.message || 'unknown error'}\n`);
  process.exit(1);
});
