import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

async function buildHtml(initialMode = 'dark') {
  const readme = await fs.readFile(path.join(ROOT, 'README.md'), 'utf8');

  const rewriteForMode = (mode) =>
    readme.replace(/<picture>[\s\S]*?<\/picture>/g, (block) => {
      const altMatch = block.match(/alt="([^"]*)"/);
      const widthMatch = block.match(/width="([^"]*)"/);
      const srcMatch = block.match(/src="profile\/cards\/([^"]+)-(?:dark|light)\.svg"/);
      if (!srcMatch) return block;
      const base = srcMatch[1];
      const alt = altMatch ? altMatch[1] : base;
      const width = widthMatch ? widthMatch[1] : '100%';
      return `<img alt="${alt}" src="/profile/cards/${base}-${mode}.svg" width="${width}">`;
    });

  const darkHtml = rewriteForMode('dark');
  const lightHtml = rewriteForMode('light');

  return `<!doctype html>
<html lang="en" data-theme="${initialMode}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Zodiachz — GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      transition: background 0.15s ease, color 0.15s ease;
    }
    html[data-theme="dark"] body { background: #0d1117; color: #e6edf3; }
    html[data-theme="light"] body { background: #ffffff; color: #1f2328; }

    .bar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 20px;
      border-bottom: 1px solid;
      font-size: 13px;
    }
    html[data-theme="dark"] .bar { background: #010409; border-color: #30363d; }
    html[data-theme="light"] .bar { background: #f6f8fa; border-color: #d0d7de; }

    .btns { display: flex; gap: 8px; }
    button {
      cursor: pointer;
      padding: 5px 12px;
      border-radius: 6px;
      border: 1px solid;
      font: inherit;
      font-weight: 600;
    }
    html[data-theme="dark"] button { background: #161b22; border-color: #30363d; color: #e6edf3; }
    html[data-theme="light"] button { background: #ffffff; border-color: #d0d7de; color: #1f2328; }
    button.active { border-color: #22d3ee !important; color: #22d3ee !important; }

    .wrap {
      max-width: 944px;
      margin: 24px auto 48px;
      padding: 0 24px;
    }
    .gh-box {
      border: 1px solid;
      border-radius: 6px;
      padding: 24px;
    }
    html[data-theme="dark"] .gh-box { background: #0d1117; border-color: #30363d; }
    html[data-theme="light"] .gh-box { background: #ffffff; border-color: #d0d7de; }

    .gh-head {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      margin-bottom: 16px;
      opacity: 0.72;
    }
    .readme p {
      margin: 0 0 10px;
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      flex-wrap: wrap;
      gap: 1.5%;
    }
    .readme p:last-child { margin-bottom: 0; }
    .readme a {
      display: inline-flex;
      text-decoration: none;
    }
    .readme a:has(img[width="49%"]) { width: 49%; }
    .readme a:has(img[width="23%"]) { width: 23.5%; }
    .readme a img { width: 100%; height: auto; display: block; }
    .readme > p > img[width="100%"] { width: 100%; height: auto; display: block; }
    .readme > p > img[width="49%"] { width: 49%; height: auto; display: block; }

    .pane { display: none; }
    html[data-theme="dark"] .pane-dark { display: block; }
    html[data-theme="light"] .pane-light { display: block; }
  </style>
</head>
<body>
  <div class="bar">
    <strong>Zodiachz / README.md — Local Preview (896px GitHub width)</strong>
    <div class="btns">
      <button id="btn-dark" class="${initialMode === 'dark' ? 'active' : ''}" onclick="setTheme('dark')">Dark</button>
      <button id="btn-light" class="${initialMode === 'light' ? 'active' : ''}" onclick="setTheme('light')">Light</button>
    </div>
  </div>
  <div class="wrap">
    <div class="gh-box">
      <div class="gh-head">Zodiachz / README.md</div>
      <div class="readme pane pane-dark">${darkHtml}</div>
      <div class="readme pane pane-light">${lightHtml}</div>
    </div>
  </div>
  <script>
    function setTheme(m) {
      document.documentElement.dataset.theme = m;
      document.getElementById('btn-dark').classList.toggle('active', m === 'dark');
      document.getElementById('btn-light').classList.toggle('active', m === 'light');
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const mode = url.searchParams.get('theme') === 'light' ? 'light' : 'dark';
      const html = await buildHtml(mode);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    if (url.pathname.startsWith('/profile/cards/') && url.pathname.endsWith('.svg')) {
      const safe = path.basename(url.pathname);
      const svg = await fs.readFile(path.join(ROOT, 'profile', 'cards', safe));
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(svg);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview running at http://127.0.0.1:${PORT} (dark) and http://127.0.0.1:${PORT}/?theme=light (light)`);
});
