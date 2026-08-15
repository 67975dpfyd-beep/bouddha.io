import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pagePaths = [path.join(root, 'index.html')];
const pages99 = await fs.readdir(path.join(root, '99'));
pagePaths.push(...pages99.filter((name) => name.endsWith('.html')).map((name) => path.join(root, '99', name)));
const errors = [];
let totalIds = 0;

for (const pagePath of pagePaths) {
  const html = await fs.readFile(pagePath, 'utf8');
  const pageName = path.relative(root, pagePath);
  const ids = [...html.matchAll(/\bid=(?:"([^"]+)"|'([^']+)')/g)].map((match) => match[1] || match[2]);
  totalIds += ids.length;
  const counts = new Map();
  ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  for (const [id, count] of counts) {
    if (count > 1) errors.push(`${pageName}: duplicate id ${id} (${count} occurrences)`);
  }

  const idSet = new Set(ids);
  const references = /\b(?:for|aria-controls|aria-labelledby|aria-describedby)=(?:"([^"]+)"|'([^']+)')/g;
  for (const match of html.matchAll(references)) {
    (match[1] || match[2]).trim().split(/\s+/).forEach((id) => {
      if (id && !idSet.has(id)) errors.push(`${pageName}: reference to missing id ${id}`);
    });
  }

  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(match[1]); } catch (error) { errors.push(`${pageName}: invalid JSON-LD: ${error.message}`); }
  }
}

const home = await fs.readFile(path.join(root, 'index.html'), 'utf8');
['main-content', 'chronicle-track', 'story-submission-modal', 'story-reader-modal', 'donation-modal', 'user-profile-modal', 'author-message-bubble'].forEach((id) => {
  if (!new RegExp(`\\bid=["']${id}["']`).test(home)) errors.push(`index.html: missing critical id ${id}`);
});

if (errors.length) {
  process.stderr.write(`Audit DOM KO:\n${errors.map((error) => ` - ${error}`).join('\n')}\n`);
  process.exit(1);
}

process.stdout.write(`Audit DOM OK: ${pagePaths.length} pages, ${totalIds} IDs and valid references.\n`);
