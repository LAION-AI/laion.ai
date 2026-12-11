import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Manifest {
  routes: string[];
  files: Array<{ legacyPath: string; targetPath: string }>;
  knownMissingAssets: string[];
}

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = join(root, 'dist');
const manifest = JSON.parse(
  readFileSync(join(root, 'tests/fixtures/legacy-manifest.json'), 'utf8'),
) as Manifest;
const failures: string[] = [];

const outputFor = (route: string) =>
  route === '/404'
    ? join(dist, '404.html')
    : route === '/'
      ? join(dist, 'index.html')
      : join(dist, route, 'index.html');

for (const route of manifest.routes) {
  if (!existsSync(outputFor(route))) failures.push(`Missing built route: ${route}`);
}

// Legacy files may be edited freely; they only have to keep existing so old URLs still resolve.
for (const file of manifest.files) {
  if (!existsSync(join(root, file.targetPath)))
    failures.push(`Missing legacy file: ${file.targetPath}`);
}

for (const directory of [
  'src/content/blog',
  'src/content/notes',
  'src/content/blog-de',
  'src/content/pages',
]) {
  for (const name of readdirSync(join(root, directory))) {
    const source = readFileSync(join(root, directory, name), 'utf8');
    for (const match of source.matchAll(
      /(?:src=["']|]\()(?<path>\/(?:images|documents)\/[^)'"\s>]+)/g,
    )) {
      const assetPath = match.groups?.path;
      if (
        assetPath &&
        !existsSync(join(root, 'public', assetPath)) &&
        !manifest.knownMissingAssets.includes(assetPath)
      ) {
        failures.push(`Broken local asset in ${directory}/${name}: ${assetPath}`);
      }
    }
  }
}

const htmlFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
  });
for (const path of htmlFiles(dist)) {
  const html = readFileSync(path, 'utf8');
  const routePath = path.slice(dist.length);
  // Markdown renders raw HTML, so anything executable fails the build. JSON-LD is inert data.
  // Only /donations/index.html loads the dedicated external spam-protection script.
  for (const script of html.matchAll(/<script\b([^>]*)>/gi)) {
    const attrs = script[1];
    if (/\btype="application\/ld\+json"/i.test(attrs)) continue;
    const isDonationsReveal =
      routePath === '/donations/index.html' &&
      /\bsrc="\/scripts\/donation-reveal\.js"/i.test(attrs) &&
      !/\bon[a-z]+\s*=/i.test(attrs);
    if (!isDonationsReveal) failures.push(`Unexpected client JavaScript: ${routePath}`);
  }
  for (const tag of html.matchAll(/<[a-z][^>]*>/gi)) {
    if (/\son[a-z]+\s*=/i.test(tag[0].replace(/"[^"]*"|'[^']*'/g, '""')))
      failures.push(`Inline event handler in ${routePath}: ${tag[0].slice(0, 80)}`);
  }
  if (/\b(?:href|src|action|formaction)\s*=\s*["']?\s*javascript:/i.test(html))
    failures.push(`javascript: URL in ${routePath}`);
  if (/<main\b/i.test(html) && !html.includes('http-equiv="Content-Security-Policy"'))
    failures.push(`Missing Content-Security-Policy in ${routePath}`);
  for (const match of html.matchAll(
    /<(?:a|img|source|video)\b[^>]*(?:href|src|srcset)="(?<url>\/[^"]+)"/gi,
  )) {
    const url = match.groups?.url.split(/[?#]/)[0];
    if (!url || manifest.knownMissingAssets.includes(url)) continue;
    const target = join(dist, decodeURI(url));
    if (
      !existsSync(target) &&
      !existsSync(join(target, 'index.html')) &&
      !existsSync(`${target}.html`)
    ) {
      failures.push(`Broken built URL in ${routePath}: ${url}`);
    }
  }
  if (!path.startsWith(join(dist, 'documents'))) {
    for (const image of html.matchAll(/<img\b[^>]*>/gi)) {
      if (!/\balt="[^"]*"/i.test(image[0])) {
        failures.push(`Image without alt attribute in ${routePath}`);
      }
    }
  }
}

const donationsHtml = readFileSync(outputFor('/donations'), 'utf8');
if (
  !donationsHtml.includes('Leider wird unser Vereinskonto') ||
  !donationsHtml.includes('investment fraud')
) {
  failures.push('Missing bilingual fraud warning on /donations');
}
for (const leaked of [
  'DE96430609671260733601',
  'DE96 4306 0967 1260 7336 01',
  'GENODEM1GLS',
  'GLS Gemeinschaftsbank',
  'laion-gls-donation-account.png',
]) {
  if (donationsHtml.includes(leaked)) {
    failures.push(`Bank detail leaked directly in /donations HTML source: ${leaked}`);
  }
}
const donationsDataPath = join(dist, 'donations-data.json');
if (!existsSync(donationsDataPath)) {
  failures.push('Missing built endpoint: /donations-data.json');
} else {
  const donationsData = readFileSync(donationsDataPath, 'utf8');
  if (donationsData.includes('DE96') || donationsData.includes('GENODEM1GLS')) {
    failures.push('Plaintext bank details leaked in /donations-data.json');
  }
}

const anchorFixtures: Record<string, string[]> = {
  '/blog/laion-5b': ['introduction', 'license', 'dataset-statistics', 'acquisition-pipeline'],
  '/blog/open-flamingo': ['multimodal-c4', 'benchmark', 'model-release'],
};
for (const [route, ids] of Object.entries(anchorFixtures)) {
  const html = readFileSync(outputFor(route), 'utf8');
  for (const id of ids)
    if (!html.includes(`id="${id}"`)) failures.push(`Missing heading #${id} on ${route}`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(
  `Parity verified: ${manifest.routes.length} routes, ${manifest.files.length} legacy files present, no client JavaScript. ${manifest.knownMissingAssets.length} inherited missing assets recorded.`,
);
