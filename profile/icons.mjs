import * as si from 'simple-icons';

// 5x7 crisp bitmap pixel font for header name (uppercase A-Z, 0-9, symbols)
export const PIXEL_FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '_': ['00000', '00000', '00000', '00000', '00000', '00000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function hexLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Custom crisp vector icons (24x24 viewBox) for tools/brands not in simple-icons
function renderCustomIcon(name, mode, theme) {
  const fg = theme.text;
  const accent = theme.accent;
  const lime = theme.streakHighlight;

  switch (name) {
    case 'csharp':
      // Hexagon C# badge + crisp geometric C & # strokes
      return {
        body: `
          <path d="M12 1.8L21 7v10l-9 5.2L3 17V7l9-5.2z" fill="none" stroke="#9B4F96" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M12.6 8.6a3.9 3.9 0 1 0 0 6.8" fill="none" stroke="${mode === 'dark' ? '#C778C2' : '#7A3576'}" stroke-width="2" stroke-linecap="round"/>
          <path d="M15.4 9.6v4.8M17.8 9.6v4.8M14.2 11h4.8M14.2 13h4.8" fill="none" stroke="${mode === 'dark' ? '#E4A8E0' : '#9B4F96'}" stroke-width="1.35" stroke-linecap="round"/>
        `,
      };
    case 'ghidra':
      // Clean geometric dragon/binary-disassembly emblem in Ghidra red/coral
      return {
        body: `
          <path d="M12 2.4c-4.5 0-8.2 3.3-8.2 7.8 0 2.7 1.3 5 3.3 6.5l-.9 3.7 3.8-1.5c.6.1 1.3.2 2 .2 4.5 0 8.2-3.3 8.2-7.8S16.5 2.4 12 2.4z" fill="none" stroke="${mode === 'dark' ? '#F87171' : '#DC2626'}" stroke-width="1.75" stroke-linejoin="round"/>
          <circle cx="9.2" cy="9.6" r="1.3" fill="${mode === 'dark' ? '#F87171' : '#DC2626'}"/>
          <circle cx="14.8" cy="9.6" r="1.3" fill="${mode === 'dark' ? '#F87171' : '#DC2626'}"/>
          <path d="M8.5 14h7M10 16.4h4M12 5.4v2" stroke="${mode === 'dark' ? '#FCA5A5' : '#B91C1C'}" stroke-width="1.5" stroke-linecap="round"/>
        `,
      };
    case 'mail':
      return {
        body: `
          <rect x="2.5" y="4.5" width="19" height="15" rx="2.2" fill="none" stroke="${accent}" stroke-width="1.8"/>
          <path d="M3.5 6l8.5 6.8L20.5 6" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        `,
      };
    case 'hypers':
      // Authentic HYPERS rounded cyan/lime lightning bolt silhouette (from hypers_bolt_4x.png)
      return {
        body: `
          <path d="M13.6 2.2c.9 0 1.4.8 1.2 1.8l-1.9 6.6h6.4c1.3 0 2 1.4 1.2 2.6l-8.4 8.9c-.8.9-2.2.2-1.9-1l1.8-6.6H5.6c-1.3 0-2-1.4-1.2-2.6l7.8-9c.4-.5.9-.7 1.4-.7z" fill="${accent}"/>
          <path d="M12.9 10.6h6.4c.5 0 .9.2 1.1.5l-4.2 3.1-3.3-3.6z" fill="${lime}" opacity="0.88"/>
        `,
      };
    default:
      return {
        body: `<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="${fg}" stroke-width="1.8"/>`,
      };
  }
}

export function renderIcon(iconKey, { x, y, size, mode, theme }) {
  const scale = size / 24;
  if (iconKey.startsWith('custom:')) {
    const custom = renderCustomIcon(iconKey.slice(7), mode, theme);
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${custom.body}</g>`;
  }

  const icon = si[iconKey];
  if (!icon) {
    const fallback = renderCustomIcon('fallback', mode, theme);
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${fallback.body}</g>`;
  }

  let fill = `#${icon.hex}`;
  const lum = hexLuminance(fill);
  if (mode === 'dark' && lum < 0.12) {
    fill = '#F1F5F9';
  } else if (mode === 'light' && lum > 0.85) {
    fill = '#0F172A';
  }

  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${fill}"/></g>`;
}
