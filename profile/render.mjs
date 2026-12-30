import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { PIXEL_FONT_5X7, renderIcon } from './icons.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const FONT_DIR = path.join(
  ROOT,
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files'
);

const FONT_REGULAR = await fs.readFile(
  path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')
);
const FONT_BOLD = await fs.readFile(
  path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')
);

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function formatNumber(n) {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateRange(start, end, { withYear = false } = {}) {
  if (!start || !end) return '—';
  const fmt = (iso) => {
    const d = new Date(`${iso}T00:00:00Z`);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      ...(withYear ? { year: 'numeric' } : { day: 'numeric' }),
      timeZone: 'UTC',
    });
  };
  if (start === end) return fmt(start);
  return `${fmt(start)} – ${fmt(end)}`;
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  let wi = 0;

  while (wi < words.length && lines.length < maxLines) {
    const w = words[wi];
    const candidate = line ? `${line} ${w}` : w;
    if (candidate.length <= maxChars) {
      line = candidate;
      wi += 1;
    } else if (!line) {
      lines.push(w.slice(0, maxChars));
      wi += 1;
    } else {
      lines.push(line);
      line = '';
    }
  }
  if (line && lines.length < maxLines) {
    lines.push(line);
  }
  if (wi < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    if (last.length > maxChars - 1) last = last.slice(0, maxChars - 1);
    lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, '')}…`;
  }
  return lines;
}

async function buildFontCss(usedText) {
  const uniqueChars = [...new Set((' ' + usedText).split(''))].join('');
  const [subReg, subBold] = await Promise.all([
    subsetFont(FONT_REGULAR, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(FONT_BOLD, uniqueChars, { targetFormat: 'woff2' }),
  ]);
  return `
    @font-face {
      font-family: 'JBMono';
      font-style: normal;
      font-weight: 400;
      src: url(data:font/woff2;base64,${subReg.toString('base64')}) format('woff2');
    }
    @font-face {
      font-family: 'JBMono';
      font-style: normal;
      font-weight: 700;
      src: url(data:font/woff2;base64,${subBold.toString('base64')}) format('woff2');
    }
  `;
}

function wrapSvg({ width, height, title, css, body, textForFont }) {
  return buildFontCss(textForFont).then((fontCss) => {
    const reducedMotion = `
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
        }
      }
    `;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">`,
      `<title>${escapeXml(title)}</title>`,
      `<style>`,
      fontCss.trim(),
      `text { font-family: 'JBMono', ui-monospace, SFMono-Regular, Menlo, monospace; }`,
      css.trim(),
      reducedMotion.trim(),
      `</style>`,
      body.trim(),
      `</svg>\n`,
    ].join('\n');
  });
}

function buildSampleData(username) {
  const rand = seededRandom(20261230);
  const weeks = [];
  const end = new Date('2026-12-30T00:00:00Z');
  const totalDays = 52 * 7 + (end.getUTCDay() + 1);
  const start = new Date(end.getTime() - (totalDays - 1) * 86400000);

  let currentWeek = null;
  let totalContributions = 0;
  const streakStartIdx = totalDays - 140;
  const streakLen = 19;
  const longestDates = [];

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const weekday = d.getUTCDay();
    if (weekday === 0 || !currentWeek) {
      currentWeek = { firstDay: iso, days: [] };
      weeks.push(currentWeek);
    }

    let count = 0;
    if (i >= streakStartIdx && i < streakStartIdx + streakLen) {
      count = 3 + Math.floor(rand() * 9);
      longestDates.push(iso);
    } else if (i >= totalDays - 6) {
      count = 2 + Math.floor(rand() * 6);
    } else {
      const r = rand();
      if (r > 0.34) {
        count = r > 0.88 ? 10 : r > 0.72 ? 6 : r > 0.52 ? 3 : 1;
      }
    }

    const level =
      count === 0 ? 0 : count >= 9 ? 4 : count >= 6 ? 3 : count >= 3 ? 2 : 1;
    totalContributions += count;
    currentWeek.days.push({ date: iso, count, level, weekday });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 418,
      prs: 24,
      issues: 19,
      stars: 36,
      repos: 9,
      followers: 18,
    },
    languages: [
      { name: 'C++', percent: 38.4 },
      { name: 'C#', percent: 24.1 },
      { name: 'JavaScript', percent: 17.6 },
      { name: 'Python', percent: 12.3 },
      { name: 'Shell', percent: 7.6 },
    ],
    calendar: {
      totalContributions,
      startDate: weeks[0].days[0].date,
      endDate: weeks[weeks.length - 1].days.at(-1).date,
      weeks,
      currentStreak: {
        length: 6,
        start: weeks.at(-1).days[0]?.date ?? '2026-12-25',
        end: '2026-12-30',
      },
      longestStreak: {
        length: streakLen,
        start: longestDates[0],
        end: longestDates.at(-1),
        dates: longestDates,
      },
    },
  };
}

async function loadData(config) {
  try {
    const raw = await fs.readFile(DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    return buildSampleData(config.username);
  }
}

// Convert portrait photo into 40x40 grid with smart background segmentation + 7-shade quantization
async function buildAvatarMatrix(config) {
  const avatarPath = path.join(ROOT, config.avatar.file);
  const grid = config.avatar.grid ?? 40;
  const img = sharp(avatarPath);
  const meta = await img.metadata();

  const crop = config.avatar.crop ?? { left: 0.15, top: 0.05, width: 0.7, height: 0.7 };
  const left = Math.max(0, Math.round(meta.width * crop.left));
  const top = Math.max(0, Math.round(meta.height * crop.top));
  const width = Math.min(meta.width - left, Math.round(meta.width * crop.width));
  const height = Math.min(meta.height - top, Math.round(meta.height * crop.height));

  const { data } = await sharp(avatarPath)
    .extract({ left, top, width, height })
    .resize(grid, grid, { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.85, m1: 0.6, m2: 1.2 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const lum = new Float32Array(grid * grid);
  for (let i = 0; i < grid * grid; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // Estimate border background luminance (median of top + upper left/right border pixels)
  const borderSamples = [];
  for (let x = 0; x < grid; x++) borderSamples.push(lum[x]);
  for (let y = 0; y < Math.floor(grid * 0.68); y++) {
    borderSamples.push(lum[y * grid]);
    borderSamples.push(lum[y * grid + (grid - 1)]);
  }
  borderSamples.sort((a, b) => a - b);
  const bgLum = borderSamples[Math.floor(borderSamples.length * 0.5)];
  const isDarkBg = bgLum < 128;

  // Flood-fill background from top and side edges so plain/dark background becomes empty (0)
  const isBg = new Uint8Array(grid * grid);
  const queue = [];
  const bgThreshold = isDarkBg ? Math.max(44, bgLum + 32) : Math.min(225, bgLum - 22);

  const tryPush = (x, y) => {
    const idx = y * grid + x;
    if (isBg[idx]) return;
    const match = isDarkBg ? lum[idx] <= bgThreshold : lum[idx] >= bgThreshold;
    if (match) {
      isBg[idx] = 1;
      queue.push(idx);
    }
  };

  for (let x = 0; x < grid; x++) tryPush(x, 0);
  for (let y = 0; y < grid; y++) {
    tryPush(0, y);
    tryPush(grid - 1, y);
  }

  while (queue.length > 0) {
    const idx = queue.pop();
    const x = idx % grid;
    const y = (idx - x) / grid;
    if (x > 0) tryPush(x - 1, y);
    if (x < grid - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < grid - 1) tryPush(x, y + 1);
  }

  // Keep only the largest connected foreground component (removes stray city lights / corner artifacts)
  const visited = new Uint8Array(grid * grid);
  let bestComp = [];
  for (let i = 0; i < grid * grid; i++) {
    if (isBg[i] || visited[i]) continue;
    const comp = [];
    const stack = [i];
    visited[i] = 1;
    while (stack.length > 0) {
      const cur = stack.pop();
      comp.push(cur);
      const x = cur % grid;
      const y = (cur - x) / grid;
      const neighbors = [];
      if (x > 0) neighbors.push(cur - 1);
      if (x < grid - 1) neighbors.push(cur + 1);
      if (y > 0) neighbors.push(cur - grid);
      if (y < grid - 1) neighbors.push(cur + grid);
      for (const n of neighbors) {
        if (!isBg[n] && !visited[n]) {
          visited[n] = 1;
          stack.push(n);
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }
  const keepMask = new Uint8Array(grid * grid);
  for (const idx of bestComp) keepMask[idx] = 1;
  for (let i = 0; i < grid * grid; i++) {
    if (!keepMask[i]) isBg[i] = 1;
  }

  // Gather foreground luminance percentiles for crisp 7-shade dynamic range
  const fgVals = [];
  for (let i = 0; i < grid * grid; i++) {
    if (!isBg[i]) fgVals.push(lum[i]);
  }
  fgVals.sort((a, b) => a - b);
  const pLow = fgVals[Math.floor(fgVals.length * 0.03)] ?? 20;
  const pHigh = fgVals[Math.floor(fgVals.length * 0.97)] ?? 235;
  const span = Math.max(1, pHigh - pLow);

  const darkGrid = new Uint8Array(grid * grid);
  const lightGrid = new Uint8Array(grid * grid);

  for (let i = 0; i < grid * grid; i++) {
    if (isBg[i]) {
      darkGrid[i] = 0;
      lightGrid[i] = 0;
      continue;
    }
    let norm = (lum[i] - pLow) / span;
    norm = Math.max(0, Math.min(1, norm));
    // Gentle S-curve to sharpen eyes, brows, hair strands, and facial planes
    const curved = Math.pow(norm, 0.95);

    // Dark mode: bright skin/hair = higher luminous cyan (up to 7); shadows/eyes = deep cyan (1..3)
    const dShade = 1 + Math.min(6, Math.floor(curved * 7));
    // Light mode: flip so eyes/hair contours/shadows = deepest ink (6..7), skin highlights = soft cyan (1..3)
    const lShade = 1 + Math.min(6, Math.floor((1 - curved) * 7));

    darkGrid[i] = dShade;
    lightGrid[i] = lShade;
  }

  return { grid, darkGrid, lightGrid };
}

function cardFrame(width, height, theme) {
  return `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="14" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>`;
}

function cardHeader(label, cmd, theme, { isSample = false, width = 1280 } = {}) {
  const sampleBadge = isSample
    ? `<text x="${width - 28}" y="35" text-anchor="end" font-size="11" font-weight="400" fill="${theme.muted}" opacity="0.85">Sample data</text>`
    : '';
  return `
    <rect x="28" y="24" width="10" height="10" rx="2" fill="${theme.accent}"/>
    <text x="48" y="34" font-size="14" font-weight="700" fill="${theme.text}">${escapeXml(label)}</text>
    <text x="${48 + label.length * 9.5 + 12}" y="34" font-size="12" font-weight="400" fill="${theme.muted}">${escapeXml(cmd)}</text>
    ${sampleBadge}
  `;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeaderCard(config, avatar, mode) {
  const W = 1280;
  const H = 420;
  const theme = config.theme[mode];
  const grid = avatar.grid;
  const shades = mode === 'dark' ? avatar.darkGrid : avatar.lightGrid;

  // Left: 40x40 portrait block
  const pX = 36;
  const pY = 30;
  const pCell = 7.4;
  const pGap = 1.6;
  const pStep = pCell + pGap; // 9px * 40 = 360px square

  const portraitRects = [];
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const idx = y * grid + x;
      const shade = shades[idx];
      const fill = theme.portraitShades[shade];
      const rx = (pX + x * pStep).toFixed(1);
      const ry = (pY + y * pStep).toFixed(1);
      if (shade === 0) {
        portraitRects.push(
          `<rect x="${rx}" y="${ry}" width="${pCell}" height="${pCell}" rx="1.4" fill="${fill}"/>`
        );
      } else {
        // Bucket animation delay into 24 diagonal waves so CSS stays compact and silky smooth
        const wave = Math.floor(((x + y) / (grid * 2 - 2)) * 23);
        portraitRects.push(
          `<rect class="ps pw${wave}" x="${rx}" y="${ry}" width="${pCell}" height="${pCell}" rx="1.4" fill="${fill}"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel font name on contribution grid
  const rawName = (config.headerName || config.username).toUpperCase().slice(0, 8);
  const glyphs = rawName.split('').map((ch) => PIXEL_FONT_5X7[ch] || PIXEL_FONT_5X7[' ']);
  const textCols = glyphs.reduce((sum, g, i) => sum + g[0].length + (i > 0 ? 1 : 0), 0);
  const padCols = 2;
  const nameCols = Math.max(39, textCols + padCols * 2);
  const nameRows = 11; // 2 top + 7 glyph + 2 bottom

  const offsetCol = Math.floor((nameCols - textCols) / 2);
  const offsetRow = 2;

  const litSet = new Set();
  let curCol = offsetCol;
  for (let gi = 0; gi < glyphs.length; gi++) {
    const g = glyphs[gi];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < g[r].length; c++) {
        if (g[r][c] === '1') {
          litSet.add(`${curCol + c},${offsetRow + r}`);
        }
      }
    }
    curCol += g[0].length + 1;
  }

  const gridAreaX = 434;
  const gridAreaY = 34;
  const gridAreaW = 810;
  const nStep = gridAreaW / nameCols;
  const nGap = Math.max(2.5, nStep * 0.16);
  const nCell = nStep - nGap;

  const rand = seededRandom(9001);
  const nameBgRects = [];
  const nameNoiseRects = [];
  const nameLitRects = [];
  const nameSweepRects = [];

  for (let r = 0; r < nameRows; r++) {
    for (let c = 0; c < nameCols; c++) {
      const rx = (gridAreaX + c * nStep).toFixed(1);
      const ry = (gridAreaY + r * nStep).toFixed(1);
      const cellStr = `x="${rx}" y="${ry}" width="${nCell.toFixed(1)}" height="${nCell.toFixed(1)}" rx="3"`;

      // Base empty square
      nameBgRects.push(`<rect ${cellStr} fill="${theme.squares[0]}"/>`);

      // Subtle initial contribution-graph noise that fades away as the name lights up
      const rn = rand();
      if (rn > 0.56) {
        const noiseLevel = rn > 0.88 ? 3 : rn > 0.72 ? 2 : 1;
        nameNoiseRects.push(
          `<rect class="nn" ${cellStr} fill="${theme.squares[noiseLevel]}"/>`
        );
      }

      if (litSet.has(`${c},${r}`)) {
        const colBucket = Math.min(25, Math.floor((c / nameCols) * 26));
        nameLitRects.push(
          `<rect class="nl nc${colBucket}" ${cellStr} fill="${theme.accent}"/>`
        );
        nameSweepRects.push(
          `<rect class="ns ns${colBucket}" ${cellStr} fill="${theme.accentBright}"/>`
        );
      }
    }
  }

  const infoY = Math.round(gridAreaY + nameRows * nStep + 48);
  const locY = infoY + 32;

  const waveCss = Array.from({ length: 24 }, (_, i) => {
    const delay = (i * 0.055).toFixed(3);
    return `.pw${i} { animation-delay: ${delay}s; }`;
  }).join('\n');

  const colCss = Array.from({ length: 26 }, (_, i) => {
    const dLit = (0.35 + i * 0.055).toFixed(3);
    const dSweep = (0.35 + i * 0.042).toFixed(3);
    return `.nc${i} { animation-delay: ${dLit}s; } .ns${i} { animation-delay: ${dSweep}s; }`;
  }).join('\n');

  const css = `
    .ps {
      transform-box: fill-box;
      transform-origin: center;
      animation: popSquare 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes popSquare {
      0% { opacity: 0; transform: scale(0.35); }
      7%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
    .nn {
      opacity: 0;
      animation: noiseFade 12s ease-in-out infinite both;
    }
    @keyframes noiseFade {
      0%, 2% { opacity: 0.72; }
      14%, 87% { opacity: 0; }
      95%, 100% { opacity: 0.72; }
    }
    .nl {
      transform-box: fill-box;
      transform-origin: center;
      animation: nameLit 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes nameLit {
      0%, 2% { opacity: 0; transform: scale(0.45); }
      8%, 84% { opacity: 1; transform: scale(1); }
      91%, 100% { opacity: 0; transform: scale(0.45); }
    }
    .ns {
      opacity: 0;
      animation: nameSweep 12s ease-in-out infinite both;
    }
    @keyframes nameSweep {
      0%, 34% { opacity: 0; }
      40% { opacity: 0.9; }
      47%, 100% { opacity: 0; }
    }
    .meta {
      animation: metaIn 12s ease-out infinite both;
    }
    @keyframes metaIn {
      0%, 7% { opacity: 0; transform: translateY(6px); }
      15%, 86% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(4px); }
    }
    ${waveCss}
    ${colCss}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <rect x="${pX - 6}" y="${pY - 6}" width="${Math.round(grid * pStep + 10)}" height="${Math.round(grid * pStep + 10)}" rx="8" fill="${theme.tile}" stroke="${theme.tileBorder}" stroke-width="1"/>
    <g>${portraitRects.join('')}</g>
    <g>${nameBgRects.join('')}</g>
    <g>${nameNoiseRects.join('')}</g>
    <g>${nameLitRects.join('')}</g>
    <g>${nameSweepRects.join('')}</g>
    <g class="meta">
      <text x="${gridAreaX}" y="${infoY}" font-size="22" font-weight="700" fill="${theme.text}">${escapeXml(config.role)}</text>
      <rect x="${gridAreaX}" y="${locY - 11}" width="10" height="10" rx="2" fill="${theme.accent}"/>
      <text x="${gridAreaX + 19}" y="${locY}" font-size="15" font-weight="400" fill="${theme.muted}">${escapeXml(config.location)}</text>
      <text x="${W - 36}" y="${locY}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.muted}">@${escapeXml(config.username)}</text>
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${config.headerName} — ${config.role}`,
    css,
    body,
    textForFont: `${config.role}${config.location}@${config.username}`,
  });
}

// 2. ABOUT CARD (1280 wide — git log --graph)
async function renderAboutCard(config, mode) {
  const W = 1280;
  const rows = config.about;
  const rowH = 44;
  const topY = 86;
  const H = topY + rows.length * rowH + 22;
  const theme = config.theme[mode];

  const lineStartY = topY;
  const lineEndY = topY + (rows.length - 1) * rowH;
  const lineLen = Math.max(1, lineEndY - lineStartY);

  const rowParts = [];
  const allText = ['about', 'git log --graph'];

  rows.forEach((entry, i) => {
    const y = topY + i * rowH;
    const hash = shortHash(entry.message);
    const isHead = Boolean(entry.head || i === 0);
    allText.push(hash, entry.message, entry.date);
    if (isHead) allText.push('(HEAD -> main)');

    const msgX = isHead ? 268 : 136;
    const headSpan = isHead
      ? `<text x="136" y="${y + 5}" font-size="14" font-weight="700" fill="${theme.accent}">(HEAD -&gt; main)</text>`
      : '';

    rowParts.push(`
      <g class="cr cr${i}">
        <rect x="37" y="${y - 6}" width="12" height="12" rx="3" fill="${isHead ? theme.accent : theme.squares[3]}" stroke="${theme.card}" stroke-width="2"/>
        <text x="64" y="${y + 5}" font-size="14" font-weight="400" fill="${theme.muted}">${hash}</text>
        ${headSpan}
        <text x="${msgX}" y="${y + 5}" font-size="15" font-weight="${isHead ? '700' : '400'}" fill="${theme.text}">${escapeXml(entry.message)}</text>
        <text x="${W - 32}" y="${y + 5}" text-anchor="end" font-size="13" font-weight="400" fill="${theme.muted}">${escapeXml(entry.date)}</text>
      </g>
    `);
  });

  const rowDelays = rows
    .map((_, i) => `.cr${i} { animation-delay: ${(0.22 + i * 0.24).toFixed(2)}s; }`)
    .join('\n');

  const css = `
    .branch {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes drawBranch {
      0% { stroke-dashoffset: ${lineLen}; }
      16%, 86% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${lineLen}; }
    }
    .cr {
      animation: commitIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes commitIn {
      0% { opacity: 0; transform: translateX(-10px); }
      7%, 84% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(-6px); }
    }
    ${rowDelays}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('about', 'git log --graph', theme, { width: W })}
    <line class="branch" x1="43" y1="${lineStartY}" x2="43" y2="${lineEndY}" stroke="${theme.accent}" stroke-width="2.5" stroke-linecap="round"/>
    ${rowParts.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'About — git log',
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 3. STACK CARD (1280 wide — 8 square tiles per row)
async function renderStackCard(config, mode) {
  const W = 1280;
  const cols = 8;
  const items = config.stack.slice(0, 16);
  const numRows = Math.ceil(items.length / cols);
  const padX = 28;
  const gap = 14;
  const tileW = (W - padX * 2 - gap * (cols - 1)) / cols; // 140.75px
  const tileH = 114;
  const startY = 64;
  const H = startY + numRows * tileH + (numRows - 1) * gap + 28;
  const theme = config.theme[mode];

  const allText = ['stack', `ls ~/stack | wc -l  ${items.length}`];
  const tiles = [];

  items.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (tileW + gap);
    const y = startY + row * (tileH + gap);
    const iconSize = 36;
    const iconX = x + (tileW - iconSize) / 2;
    const iconY = y + 22;
    allText.push(item.name);

    tiles.push(`
      <g class="st st${i}">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${tileW.toFixed(1)}" height="${tileH}" rx="10" fill="${theme.tile}" stroke="${theme.tileBorder}" stroke-width="1"/>
        ${renderIcon(item.icon, { x: iconX.toFixed(1), y: iconY.toFixed(1), size: iconSize, mode, theme })}
        <text x="${(x + tileW / 2).toFixed(1)}" y="${(y + 88).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="400" fill="${theme.text}">${escapeXml(item.name)}</text>
      </g>
    `);
  });

  const delays = items
    .map((_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const d = ((col + row * 2) * 0.095).toFixed(3);
      return `.st${i} { animation-delay: ${d}s; }`;
    })
    .join('\n');

  const css = `
    .st {
      transform-box: fill-box;
      transform-origin: center;
      animation: flipTile 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes flipTile {
      0% { opacity: 0; transform: scaleY(0.15) translateY(8px); }
      7%, 84% { opacity: 1; transform: scaleY(1) translateY(0); }
      92%, 100% { opacity: 0; transform: scaleY(0.15) translateY(6px); }
    }
    ${delays}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('stack', `ls ~/stack | wc -l  ${items.length}`, theme, { width: W })}
    ${tiles.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Tech Stack',
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 4. STATS CARD (630 x 350, half width — log-scaled stacked block towers)
async function renderStatsCard(config, data, mode) {
  const W = 630;
  const H = 350;
  const theme = config.theme[mode];

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos },
  ];

  const maxLog = Math.max(
    1,
    ...metrics.map((m) => Math.log10((m.value || 0) + 1))
  );
  const maxBlocks = 10;
  const blockW = 64;
  const blockH = 14;
  const blockGap = 4;
  const baseY = 294;
  const startX = 47;
  const colStep = 118;

  const allText = ['stats', 'github --summary'];
  if (data.isSample) allText.push('Sample data');

  const elements = [];
  const delayRules = [];
  let animIdx = 0;

  metrics.forEach((m, ci) => {
    const val = Math.max(0, m.value || 0);
    const blocks =
      val === 0
        ? 0
        : Math.max(
            2,
            Math.min(
              maxBlocks,
              Math.round((Math.log10(val + 1) / maxLog) * (maxBlocks - 1)) + 1
            )
          );

    const cx = startX + ci * colStep;
    const valText = formatNumber(val);
    allText.push(m.label, valText);

    // Subtle empty guide slots behind each tower
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      elements.push(
        `<rect x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[0]}" opacity="0.55"/>`
      );
    }

    // Stacked falling blocks
    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(
        4,
        1 + Math.floor((b / Math.max(1, blocks - 1)) * 3.2)
      );
      const fill = theme.squares[shadeIdx];
      const cls = `sb${animIdx++}`;
      const delay = (ci * 0.14 + b * 0.065).toFixed(3);
      delayRules.push(`.${cls} { animation-delay: ${delay}s; }`);
      elements.push(
        `<rect class="sb ${cls}" x="${cx}" y="${by}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}"/>`
      );
    }

    // Number on top of tower
    const topBlockY =
      blocks > 0
        ? baseY - blocks * (blockH + blockGap) - 10
        : baseY - 12;
    const numDelay = (ci * 0.14 + blocks * 0.065 + 0.08).toFixed(3);
    delayRules.push(`.sn${ci} { animation-delay: ${numDelay}s; }`);
    elements.push(
      `<text class="sn sn${ci}" x="${cx + blockW / 2}" y="${topBlockY}" text-anchor="middle" font-size="16" font-weight="700" fill="${val === 0 ? theme.muted : theme.text}">${valText}</text>`
    );

    // Metric label underneath
    elements.push(
      `<text x="${cx + blockW / 2}" y="${baseY + 24}" text-anchor="middle" font-size="13" font-weight="400" fill="${theme.muted}">${escapeXml(m.label)}</text>`
    );
  });

  const css = `
    .sb {
      animation: dropBlock 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes dropBlock {
      0% { opacity: 0; transform: translateY(-22px); }
      7%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(10px); }
    }
    .sn {
      animation: fadeNum 12s ease-out infinite both;
    }
    @keyframes fadeNum {
      0% { opacity: 0; transform: translateY(-6px); }
      6%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; }
    }
    ${delayRules.join('\n')}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('stats', 'github --summary', theme, { isSample: data.isSample, width: W })}
    <line x1="36" y1="${baseY + 2}" x2="${W - 36}" y2="${baseY + 2}" stroke="${theme.border}" stroke-width="1"/>
    ${elements.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'GitHub Stats',
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 5. LANGUAGES CARD (630 x 350, half width — 10x10 waffle grid = 100%)
async function renderLanguagesCard(config, data, mode) {
  const W = 630;
  const H = 350;
  const theme = config.theme[mode];

  const rawLangs = (data.languages || []).filter((l) => l.percent > 0);
  const top = rawLangs.slice(0, 5);
  const restPct = rawLangs.slice(5).reduce((s, l) => s + l.percent, 0);
  const items = [...top.map((l) => ({ name: l.name, percent: l.percent }))];
  if (restPct >= 0.5) {
    items.push({ name: 'Other', percent: restPct });
  }
  const sumPct = items.reduce((s, l) => s + l.percent, 0) || 100;
  items.forEach((l) => {
    l.norm = (l.percent / sumPct) * 100;
    l.exactSquares = l.norm;
    l.squares = Math.floor(l.exactSquares);
    l.rem = l.exactSquares - l.squares;
  });

  // Largest-remainder rounding so squares sum to EXACTLY 100
  let assigned = items.reduce((s, l) => s + l.squares, 0);
  const byRem = [...items].sort((a, b) => b.rem - a.rem);
  for (let i = 0; assigned < 100 && i < byRem.length; i++) {
    byRem[i].squares += 1;
    assigned += 1;
  }

  const cells = [];
  items.forEach((lang, li) => {
    const color = theme.langColors[li % theme.langColors.length];
    lang.color = color;
    for (let k = 0; k < lang.squares; k++) {
      cells.push(color);
    }
  });
  while (cells.length < 100) cells.push(theme.squares[0]);

  const gridX = 36;
  const gridY = 74;
  const cellSize = 19;
  const cellGap = 4;
  const step = cellSize + cellGap; // 230px total

  const bgCells = [];
  const fgCells = [];
  const delayRules = [];

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * step;
    const y = gridY + r * step;
    bgCells.push(
      `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${theme.squares[0]}"/>`
    );
    const bucket = Math.floor(i / 4); // 25 wave steps across 100 squares
    fgCells.push(
      `<rect class="lc lb${bucket}" x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${cells[i]}"/>`
    );
  }

  for (let b = 0; b < 25; b++) {
    delayRules.push(`.lb${b} { animation-delay: ${(b * 0.065).toFixed(3)}s; }`);
  }

  const legendX = 304;
  const legendStartY = 92;
  const legendStep = 38;
  const allText = ['languages', '10x10 grid (1 sq = 1%)'];
  if (data.isSample) allText.push('Sample data');

  const legendRows = items.map((lang, i) => {
    const y = legendStartY + i * legendStep;
    const pctStr = `${lang.norm.toFixed(1)}%`;
    allText.push(lang.name, pctStr);
    delayRules.push(`.ll${i} { animation-delay: ${(0.25 + i * 0.14).toFixed(2)}s; }`);
    return `
      <g class="ll ll${i}">
        <rect x="${legendX}" y="${y - 12}" width="14" height="14" rx="3" fill="${lang.color}"/>
        <text x="${legendX + 24}" y="${y}" font-size="15" font-weight="700" fill="${theme.text}">${escapeXml(lang.name)}</text>
        <text x="${W - 36}" y="${y}" text-anchor="end" font-size="14" font-weight="400" fill="${theme.muted}">${pctStr}</text>
      </g>
    `;
  });

  const css = `
    .lc {
      transform-box: fill-box;
      transform-origin: center;
      animation: langPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes langPop {
      0% { opacity: 0; transform: scale(0.25); }
      7%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.25); }
    }
    .ll {
      animation: legIn 12s ease-out infinite both;
    }
    @keyframes legIn {
      0% { opacity: 0; transform: translateX(8px); }
      8%, 84% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; }
    }
    ${delayRules.join('\n')}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('languages', '10x10 grid (1 sq = 1%)', theme, { isSample: data.isSample, width: W })}
    <g>${bgCells.join('')}</g>
    <g>${fgCells.join('')}</g>
    ${legendRows.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Languages Breakdown',
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 6. STREAK CARD (1280 x 308 — full year calendar + animated longest streak + right stats)
async function renderStreakCard(config, data, mode) {
  const W = 1280;
  const H = 308;
  const theme = config.theme[mode];
  const cal = data.calendar;
  const weeks = cal.weeks.slice(-53);

  const longestOrder = new Map();
  (cal.longestStreak?.dates || []).forEach((d, idx) => longestOrder.set(d, idx));

  const calX = 64;
  const calY = 104;
  const cell = 13;
  const gap = 3.2;
  const step = cell + gap;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const allText = ['streak', 'contributions --year', 'Mon', 'Wed', 'Fri', 'Less', 'More', 'Longest streak'];
  if (data.isSample) allText.push('Sample data');

  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((w, wi) => {
    const first = w.days[0]?.date;
    if (!first) return;
    const m = parseInt(first.slice(5, 7), 10) - 1;
    if (m !== lastMonth && wi > 0) {
      const label = months[m];
      allText.push(label);
      monthLabels.push(
        `<text x="${(calX + wi * step).toFixed(1)}" y="${calY - 12}" font-size="11" font-weight="400" fill="${theme.muted}">${label}</text>`
      );
      lastMonth = m;
    } else if (wi === 0) {
      lastMonth = m;
    }
  });

  const baseSquares = [];
  const activeSquares = [];
  const streakSquares = [];
  const delayRules = [];

  for (let b = 0; b < 27; b++) {
    delayRules.push(`.wk${b} { animation-delay: ${(b * 0.055).toFixed(3)}s; }`);
  }

  const streakCount = longestOrder.size;
  const streakStepDelay = streakCount > 0 ? Math.min(0.11, 1.5 / streakCount) : 0.08;

  weeks.forEach((w, wi) => {
    const wkBucket = Math.min(26, Math.floor((wi / Math.max(1, weeks.length)) * 27));
    for (const day of w.days) {
      const x = (calX + wi * step).toFixed(1);
      const y = (calY + day.weekday * step).toFixed(1);
      baseSquares.push(
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[0]}"/>`
      );
      if (day.level > 0) {
        activeSquares.push(
          `<rect class="cs wk${wkBucket}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[day.level]}"/>`
        );
      }
      if (longestOrder.has(day.date)) {
        const sIdx = longestOrder.get(day.date);
        const sDelay = (1.75 + sIdx * streakStepDelay).toFixed(3);
        delayRules.push(`.ls${sIdx} { animation-delay: ${sDelay}s; }`);
        streakSquares.push(
          `<rect class="ls ls${sIdx}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.streakHighlight}"/>`
        );
      }
    }
  });

  // Right stats column
  const statsX = 970;
  const totalStr = formatNumber(cal.totalContributions || 0);
  const totalRange = formatDateRange(cal.startDate, cal.endDate, { withYear: true });
  const curLen = cal.currentStreak?.length || 0;
  const curStr = `${curLen} ${curLen === 1 ? 'day' : 'days'}`;
  const curRange = formatDateRange(cal.currentStreak?.start, cal.currentStreak?.end);
  const longLen = cal.longestStreak?.length || 0;
  const longStr = `${longLen} ${longLen === 1 ? 'day' : 'days'}`;
  const longRange = formatDateRange(cal.longestStreak?.start, cal.longestStreak?.end);

  const statItems = [
    { label: 'Total contributions', value: totalStr, sub: totalRange, accent: theme.text },
    { label: 'Current streak', value: curStr, sub: curRange, accent: theme.accent },
    { label: 'Longest streak', value: longStr, sub: longRange, accent: theme.streakHighlight },
  ];

  statItems.forEach((s) => allText.push(s.label, s.value, s.sub));

  const legendY = calY + 7 * step + 28;
  const legendSwatches = theme.squares
    .map(
      (c, i) =>
        `<rect x="${calX + 40 + i * 17}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${c}"/>`
    )
    .join('');

  const css = `
    .cs {
      transform-box: fill-box;
      transform-origin: center;
      animation: calPop 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes calPop {
      0% { opacity: 0; transform: scale(0.3); }
      6%, 85% { opacity: 1; transform: scale(1); }
      93%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .ls {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakIgnite 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes streakIgnite {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      7% { opacity: 1; transform: scale(1.16); }
      11%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    .sk {
      animation: statIn 13s ease-out infinite both;
    }
    @keyframes statIn {
      0% { opacity: 0; transform: translateX(8px); }
      8%, 85% { opacity: 1; transform: translateX(0); }
      93%, 100% { opacity: 0; }
    }
    ${delayRules.join('\n')}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('streak', 'contributions --year', theme, { isSample: data.isSample, width: W })}
    ${monthLabels.join('\n')}
    <text x="${calX - 10}" y="${(calY + 1 * step + 10).toFixed(1)}" text-anchor="end" font-size="10" fill="${theme.muted}">Mon</text>
    <text x="${calX - 10}" y="${(calY + 3 * step + 10).toFixed(1)}" text-anchor="end" font-size="10" fill="${theme.muted}">Wed</text>
    <text x="${calX - 10}" y="${(calY + 5 * step + 10).toFixed(1)}" text-anchor="end" font-size="10" fill="${theme.muted}">Fri</text>
    <g>${baseSquares.join('')}</g>
    <g>${activeSquares.join('')}</g>
    <g>${streakSquares.join('')}</g>
    <text x="${calX}" y="${legendY}" font-size="11" fill="${theme.muted}">Less</text>
    ${legendSwatches}
    <text x="${calX + 132}" y="${legendY}" font-size="11" fill="${theme.muted}">More</text>
    <rect x="${calX + 186}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${theme.streakHighlight}"/>
    <text x="${calX + 205}" y="${legendY}" font-size="11" fill="${theme.muted}">Longest streak</text>
    <line x1="944" y1="68" x2="944" y2="${H - 30}" stroke="${theme.border}" stroke-width="1"/>
    ${statItems
      .map((s, i) => {
        const sy = 92 + i * 74;
        return `
          <g class="sk" style="animation-delay: ${(0.4 + i * 0.2).toFixed(2)}s">
            <text x="${statsX}" y="${sy}" font-size="12" font-weight="400" fill="${theme.muted}">${escapeXml(s.label)}</text>
            <text x="${statsX}" y="${sy + 27}" font-size="24" font-weight="700" fill="${s.accent}">${escapeXml(s.value)}</text>
            <text x="${statsX}" y="${sy + 46}" font-size="11" font-weight="400" fill="${theme.muted}">${escapeXml(s.sub)}</text>
          </g>
        `;
      })
      .join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Contribution Streak',
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 7a. PROJECTS HEADING CARD (1280 x 62)
async function renderProjectsHeaderCard(config, mode) {
  const W = 1280;
  const H = 62;
  const theme = config.theme[mode];

  const sqs = [1, 2, 3, 4].map((lvl, i) => {
    const x = W - 28 - (4 - i) * 16;
    return `<rect class="ph ph${i}" x="${x}" y="25" width="11" height="11" rx="2.5" fill="${theme.squares[lvl]}"/>`;
  });

  const css = `
    .ph {
      transform-box: fill-box;
      transform-origin: center;
      animation: phPop 11s ease-out infinite both;
    }
    @keyframes phPop {
      0% { opacity: 0; transform: scale(0.3); }
      8%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .ph0 { animation-delay: 0.05s; }
    .ph1 { animation-delay: 0.16s; }
    .ph2 { animation-delay: 0.27s; }
    .ph3 { animation-delay: 0.38s; }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    ${cardHeader('projects', 'ls ~/repos --featured', theme, { width: W })}
    ${sqs.join('\n')}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: 'Featured Projects',
    css,
    body,
    textForFont: 'projects ls ~/repos --featured',
  });
}

// 7b. SINGLE PROJECT CARD (630 x 214, half width)
async function renderProjectCard(config, project, index, mode) {
  const W = 630;
  const H = 214;
  const theme = config.theme[mode];

  const lines = wrapText(project.description, 60, 2);
  const allText = [project.name, ...lines, project.language, ...(project.tags || [])];

  // Crisp rectangular tags aligned right on bottom row
  let tagCursor = W - 28;
  const tagNodes = [];
  for (const tag of [...(project.tags || [])].reverse()) {
    const tw = Math.round(tag.length * 7.6 + 20);
    tagCursor -= tw;
    tagNodes.push(`
      <rect x="${tagCursor}" y="160" width="${tw}" height="26" rx="5" fill="${theme.tile}" stroke="${theme.tileBorder}" stroke-width="1"/>
      <text x="${tagCursor + tw / 2}" y="177" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.muted}">${escapeXml(tag)}</text>
    `);
    tagCursor -= 8;
  }

  // Clean 4-square contribution ripple aligned next to the top-right arrow
  const accentSqs = [1, 2, 3, 4].map((lvl, i) => {
    const x = W - 114 + i * 14;
    return `<rect class="pq pq${i}" x="${x}" y="35" width="9" height="9" rx="2" fill="${theme.squares[lvl]}"/>`;
  });

  const sqDelays = Array.from(
    { length: 4 },
    (_, i) => `.pq${i} { animation-delay: ${(index * 0.16 + i * 0.08).toFixed(3)}s; }`
  ).join('\n');

  const css = `
    .pq {
      transform-box: fill-box;
      transform-origin: center;
      animation: pqIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes pqIn {
      0% { opacity: 0; transform: scale(0.25); }
      7%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.25); }
    }
    .pc {
      animation: pcIn 12s ease-out infinite both;
      animation-delay: ${(index * 0.15).toFixed(2)}s;
    }
    @keyframes pcIn {
      0% { opacity: 0; transform: translateY(7px); }
      8%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(4px); }
    }
    ${sqDelays}
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <g>${accentSqs.join('')}</g>
    <g class="pc">
      <rect x="28" y="34" width="11" height="11" rx="2.5" fill="${theme.accent}"/>
      <text x="49" y="45" font-size="19" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>
      <path d="M${W - 42} 34h10v10M${W - 32} 34l-11 11" fill="none" stroke="${theme.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="28" y="88" font-size="13.5" font-weight="400" fill="${theme.muted}">${escapeXml(lines[0] || '')}</text>
      ${lines[1] ? `<text x="28" y="111" font-size="13.5" font-weight="400" fill="${theme.muted}">${escapeXml(lines[1])}</text>` : ''}
      <line x1="28" y1="141" x2="${W - 28}" y2="141" stroke="${theme.border}" stroke-width="1"/>
      <circle cx="35" cy="173" r="5" fill="${project.languageColor || theme.accent}"/>
      <text x="48" y="177" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(project.language)}</text>
      ${tagNodes.join('\n')}
    </g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${project.name} — ${project.description}`,
    css,
    body,
    textForFont: allText.join(''),
  });
}

// 8. SINGLE LINK BUTTON CARD (300 x 88, 23% width)
async function renderLinkCard(config, link, index, mode) {
  const W = 300;
  const H = 88;
  const theme = config.theme[mode];

  // Compact 2x2 animated square glyph on the right edge
  const miniCoords = [
    [W - 42, 31, 1],
    [W - 28, 31, 3],
    [W - 42, 45, 2],
    [W - 28, 45, 4],
  ];

  const miniRects = miniCoords
    .map(
      ([x, y, lvl], i) =>
        `<rect class="lm lm${i}" x="${x}" y="${y}" width="10" height="10" rx="2.2" fill="${theme.squares[lvl]}"/>`
    )
    .join('\n');

  const css = `
    .lb {
      animation: lbIn 11s ease-out infinite both;
      animation-delay: ${(index * 0.14).toFixed(2)}s;
    }
    @keyframes lbIn {
      0% { opacity: 0; transform: translateY(6px); }
      9%, 84% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(4px); }
    }
    .lm {
      transform-box: fill-box;
      transform-origin: center;
      animation: lmPop 11s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes lmPop {
      0% { opacity: 0; transform: scale(0.3); }
      9%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.3); }
    }
    .lm0 { animation-delay: ${(index * 0.14 + 0.08).toFixed(2)}s; }
    .lm1 { animation-delay: ${(index * 0.14 + 0.16).toFixed(2)}s; }
    .lm2 { animation-delay: ${(index * 0.14 + 0.24).toFixed(2)}s; }
    .lm3 { animation-delay: ${(index * 0.14 + 0.32).toFixed(2)}s; }
  `;

  const body = `
    ${cardFrame(W, H, theme)}
    <g class="lb">
      <rect x="18" y="21" width="46" height="46" rx="9" fill="${theme.tile}" stroke="${theme.tileBorder}" stroke-width="1"/>
      ${renderIcon(link.icon, { x: 28, y: 31, size: 26, mode, theme })}
      <text x="78" y="42" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(link.label)}</text>
      <text x="78" y="61" font-size="12" font-weight="400" fill="${theme.muted}">${escapeXml(link.handle)}</text>
    </g>
    ${miniRects}
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${link.label} (${link.handle})`,
    css,
    body,
    textForFont: `${link.label}${link.handle}`,
  });
}

// 9. FOOTER CARD (1280 x 108 — git push origin main + square bar + Everything up-to-date)
async function renderFooterCard(config, mode) {
  const W = 1280;
  const H = 108;
  const theme = config.theme[mode];

  const barCount = 46;
  const barX = 28;
  const barY = 64;
  const sqW = 22.6;
  const sqH = 14;
  const sqGap = 4;
  const step = sqW + sqGap;

  const baseBar = [];
  const fillBar = [];
  const delayRules = [];

  for (let i = 0; i < barCount; i++) {
    const x = (barX + i * step).toFixed(1);
    const shadeIdx = i < 10 ? 1 : i < 24 ? 2 : i < 36 ? 3 : 4;
    baseBar.push(
      `<rect x="${x}" y="${barY}" width="${sqW}" height="${sqH}" rx="3" fill="${theme.squares[0]}"/>`
    );
    const bucket = Math.floor((i / barCount) * 23);
    fillBar.push(
      `<rect class="fb fb${bucket}" x="${x}" y="${barY}" width="${sqW}" height="${sqH}" rx="3" fill="${theme.squares[shadeIdx]}"/>`
    );
  }

  for (let b = 0; b < 23; b++) {
    delayRules.push(`.fb${b} { animation-delay: ${(0.25 + b * 0.085).toFixed(3)}s; }`);
  }

  const css = `
    .fb {
      transform-box: fill-box;
      transform-origin: center;
      animation: barFill 11s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
    }
    @keyframes barFill {
      0% { opacity: 0; transform: scale(0.35); }
      7%, 84% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
    .done {
      animation: doneIn 11s ease-out infinite both;
    }
    @keyframes doneIn {
      0%, 21% { opacity: 0; transform: translateX(8px); }
      27%, 84% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; }
    }
    ${delayRules.join('\n')}
  `;

  const cmd = '$ git push origin main';
  const status = 'Everything up-to-date';

  const body = `
    ${cardFrame(W, H, theme)}
    <rect x="28" y="25" width="10" height="10" rx="2" fill="${theme.accent}"/>
    <text x="48" y="35" font-size="14" font-weight="700" fill="${theme.text}">${escapeXml(cmd)}</text>
    <text class="done" x="${W - 28}" y="35" text-anchor="end" font-size="14" font-weight="700" fill="${theme.accent}">${escapeXml(status)}</text>
    <g>${baseBar.join('')}</g>
    <g>${fillBar.join('')}</g>
  `;

  return wrapSvg({
    width: W,
    height: H,
    title: `${cmd} — ${status}`,
    css,
    body,
    textForFont: `${cmd}${status}`,
  });
}

function pictureTag(name, alt, width) {
  return [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">`,
    `  <img alt="${escapeXml(alt)}" src="profile/cards/${name}-dark.svg" width="${width}">`,
    `</picture>`,
  ].join('\n');
}

function linkedPictureTag(url, name, alt, width) {
  return [
    `<a href="${escapeXml(url)}">`,
    pictureTag(name, alt, width)
      .split('\n')
      .map((l) => `  ${l}`)
      .join('\n'),
    `</a>`,
  ].join('\n');
}

function buildReadme(config) {
  const p = config.projects;
  const links = config.links;

  return [
    `<p align="center">`,
    pictureTag('header', `${config.headerName} — ${config.role}`, '100%'),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('about', 'About — git log graph', '100%'),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('stack', 'Technical stack', '100%'),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('stats', 'GitHub stats', '49%'),
    pictureTag('languages', 'GitHub languages breakdown', '49%'),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('streak', 'GitHub contribution graph and streak', '100%'),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('projects-header', 'Featured projects', '100%'),
    `</p>`,
    ``,
    `<p align="center">`,
    linkedPictureTag(p[0].url, 'project-1', `${p[0].name} — ${p[0].description}`, '49%'),
    linkedPictureTag(p[1].url, 'project-2', `${p[1].name} — ${p[1].description}`, '49%'),
    `</p>`,
    ``,
    `<p align="center">`,
    linkedPictureTag(p[2].url, 'project-3', `${p[2].name} — ${p[2].description}`, '49%'),
    linkedPictureTag(p[3].url, 'project-4', `${p[3].name} — ${p[3].description}`, '49%'),
    `</p>`,
    ``,
    `<p align="center">`,
    ...links.map((l, i) =>
      linkedPictureTag(l.url, `link-${i + 1}`, `${l.label} (${l.handle})`, '23%')
    ),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag('footer', 'git push origin main — Everything up-to-date', '100%'),
    `</p>`,
    ``,
  ].join('\n');
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadData(config);
  const avatar = await buildAvatarMatrix(config);

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const jobs = [];
  for (const mode of ['dark', 'light']) {
    jobs.push([`header-${mode}.svg`, renderHeaderCard(config, avatar, mode)]);
    jobs.push([`about-${mode}.svg`, renderAboutCard(config, mode)]);
    jobs.push([`stack-${mode}.svg`, renderStackCard(config, mode)]);
    jobs.push([`stats-${mode}.svg`, renderStatsCard(config, data, mode)]);
    jobs.push([`languages-${mode}.svg`, renderLanguagesCard(config, data, mode)]);
    jobs.push([`streak-${mode}.svg`, renderStreakCard(config, data, mode)]);
    jobs.push([`projects-header-${mode}.svg`, renderProjectsHeaderCard(config, mode)]);
    config.projects.slice(0, 4).forEach((proj, idx) => {
      jobs.push([`project-${idx + 1}-${mode}.svg`, renderProjectCard(config, proj, idx, mode)]);
    });
    config.links.slice(0, 4).forEach((link, idx) => {
      jobs.push([`link-${idx + 1}-${mode}.svg`, renderLinkCard(config, link, idx, mode)]);
    });
    jobs.push([`footer-${mode}.svg`, renderFooterCard(config, mode)]);
  }

  const results = await Promise.all(
    jobs.map(async ([file, promise]) => {
      const svg = await promise;
      await fs.writeFile(path.join(CARDS_DIR, file), svg, 'utf8');
      return { file, bytes: Buffer.byteLength(svg, 'utf8') };
    })
  );

  const readme = buildReadme(config);
  await fs.writeFile(README_PATH, readme, 'utf8');

  const totalKb = (results.reduce((s, r) => s + r.bytes, 0) / 1024).toFixed(1);
  console.log(
    `Rendered ${results.length} SVG cards (${totalKb} KB total, ${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
