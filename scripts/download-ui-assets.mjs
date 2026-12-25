import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const assetsDir = join(root, '..', 'public', 'assets');
const fontsDir = join(assetsDir, 'fonts');
const USER_AGENT = 'Mozilla/5.0 (compatible; JOJO-Haxball-AssetBuilder/1.0)';
const REQUEST_TIMEOUT_MS = 6500;

async function fetchBytes(url, timeoutMs = REQUEST_TIMEOUT_MS) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8' },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'follow'
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error('empty response');
  return { bytes, contentType: response.headers.get('content-type') || '' };
}

const fieldFallback = '/assets/stadium-futsal-fallback.svg';
const flagFallbacks = {
  br: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#009b3a"/><path d="M30 4 55 20 30 36 5 20Z" fill="#ffdf00"/><circle cx="30" cy="20" r="9" fill="#002776"/><path d="M22 18q8-5 16 1" fill="none" stroke="#fff" stroke-width="1.5"/></svg>',
  us: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#fff"/><path d="M0 0h60v4H0zm0 8h60v4H0zm0 8h60v4H0zm0 8h60v4H0zm0 8h60v4H0z" fill="#b22234"/><rect width="26" height="22" fill="#3c3b6e"/></svg>',
  tr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#e30a17"/><circle cx="25" cy="20" r="10" fill="#fff"/><circle cx="29" cy="18" r="8" fill="#e30a17"/><path d="m38 13 2 5 5 .2-4 3.2 1.5 5-4.5-3-4.5 3 1.5-5-4-3.2 5-.2z" fill="#fff"/></svg>',
  es: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#aa151b"/><rect y="10" width="60" height="20" fill="#f1bf00"/></svg>'
};
const paypalFallback = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 64"><rect width="220" height="64" rx="8" fill="#fff"/><path d="M55 14h25c13 0 19 8 16 20-3 11-11 17-24 17H61l-3 9H45l8-46zm10 12-3 15h9c7 0 11-3 12-8 1-5-1-7-8-7z" fill="#003087"/><path d="M72 10h24c13 0 19 8 16 20-3 11-11 17-24 17h-9l-3 9H62l10-46z" fill="#009cde" opacity=".9"/><text x="120" y="42" font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#003087">PayPal</text></svg>';

await mkdir(fontsDir, { recursive: true });

const imageAssets = [
  ['stadium-futsal.png', 'https://i.imgur.com/UiOK7Gr.png'],
  ['stadium-bigeasy.png', 'https://i.imgur.com/rMetuYd.png'],
  ['stadium-4x4.png', 'https://i.imgur.com/dZgIa0e.png'],
  ['stadium-7x7.png', 'https://i.imgur.com/n56z593.png'],
  ['stadium-11x11.png', 'https://i.imgur.com/TMJUugB.png'],
  ['stadium-soccer.png', 'https://i.imgur.com/VJ0hQX5.png'],
  ['paypal-logo.png', 'https://upload.wikimedia.org/wikipedia/commons/a/a4/Paypal_2014_logo.png']
];
const flags = ['br', 'us', 'tr', 'es'];

const tasks = [
  ...imageAssets.map(async ([name, url]) => {
    const target = join(assetsDir, name);
    try {
      const { bytes } = await fetchBytes(url);
      await writeFile(target, bytes);
      console.log('[assets] downloaded ' + name + ' (' + bytes.length + ' bytes)');
    } catch (error) {
      console.warn('[assets] fallback for ' + name + ': ' + error.message);
      if (name === 'paypal-logo.png') return;
      // The CSS/renderer also has a local SVG fallback below the PNG layer.
    }
  }),
  ...flags.map(async code => {
    const target = join(assetsDir, 'flags', code + '.svg');
    await mkdir(dirname(target), { recursive: true });
    try {
      const { bytes } = await fetchBytes('https://flagcdn.com/' + code + '.svg');
      await writeFile(target, bytes);
      console.log('[assets] downloaded flag ' + code);
    } catch (error) {
      await writeFile(target, flagFallbacks[code], 'utf8');
      console.warn('[assets] local fallback flag ' + code + ': ' + error.message);
    }
  })
];
await Promise.all(tasks);

try {
  await writeFile(join(assetsDir, 'paypal-logo.svg'), paypalFallback, 'utf8');
} catch (_) {}

const fontStylesheets = [
  'https://fonts.googleapis.com/css2?family=Chivo+Mono:wght@400;500;600;700&family=Commissioner:wght@400;500;600;700&family=Hubot+Sans:wght@500;600;700&display=swap',
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block'
];
const fontCssParts = [];
const fontWrites = [];
for (const url of fontStylesheets) {
  try {
    const { bytes } = await fetchBytes(url, 5000);
    let css = bytes.toString('utf8');
    const urls = [...new Set([...css.matchAll(/url\\((https?:\\/\\/[^)]+)\\)/g)].map(match => match[1].replace(/["']/g, '')))];
    if (!urls.length) throw new Error('stylesheet contained no downloadable font files');
    const downloaded = await Promise.all(urls.map(async fontUrl => {
      const { bytes: fontBytes } = await fetchBytes(fontUrl, 5000);
      const hash = createHash('sha256').update(fontUrl).digest('hex').slice(0, 16);
      const fileName = 'font-' + hash + '.woff2';
      return { fontUrl, fileName, bytes: fontBytes };
    }));
    for (const font of downloaded) {
      fontWrites.push(writeFile(join(fontsDir, font.fileName), font.bytes));
      css = css.split(font.fontUrl).join('/assets/fonts/' + font.fileName);
    }
    fontCssParts.push(css);
  } catch (error) {
    console.warn('[assets] optional remote font stylesheet skipped: ' + error.message);
  }
}
await Promise.all(fontWrites);
await writeFile(join(assetsDir, 'fonts.css'), fontCssParts.join('\n'), 'utf8');
console.log('[assets] ready: local images, flags and optional self-hosted fonts');
