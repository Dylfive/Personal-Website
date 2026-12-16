import type { BinTheme } from '../types/wallStudio';

export interface PixelRun {
  x: number;
  y: number;
  w: number;
  color: string;
}

export class PixelGrid {
  readonly width: number;
  readonly height: number;
  private buf: (string | null)[];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.buf = new Array<string | null>(width * height).fill(null);
  }

  set(x: number, y: number, color: string): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return;
    this.buf[iy * this.width + ix] = color;
  }

  rect(x: number, y: number, w: number, h: number, color: string): void {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.set(x0 + dx, y0 + dy, color);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, color: string): void {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;

    while (true) {
      this.set(ix0, iy0, color);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  fillPoly(points: [number, number][], color: string, ditherColor?: string): void {
    if (points.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, py] of points) {
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.height - 1, Math.ceil(maxY));

    for (let y = yStart; y <= yEnd; y++) {
      const scanY = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [x1, y1] = points[i];
        const [x2, y2] = points[(i + 1) % points.length];
        if ((y1 <= scanY && y2 > scanY) || (y2 <= scanY && y1 > scanY)) {
          const t = (scanY - y1) / (y2 - y1);
          xs.push(x1 + t * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = Math.max(0, Math.ceil(xs[i] - 0.5));
        const x1 = Math.min(this.width - 1, Math.floor(xs[i + 1] - 0.5));
        for (let x = x0; x <= x1; x++) {
          if (ditherColor && (x + y) % 2 === 0) {
            this.set(x, y, ditherColor);
          } else {
            this.set(x, y, color);
          }
        }
      }
    }
  }

  outlinePoly(points: [number, number][], color: string): void {
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[(i + 1) % points.length];
      this.line(x0, y0, x1, y1, color);
    }
  }

  toRuns(): PixelRun[] {
    const runs: PixelRun[] = [];
    for (let y = 0; y < this.height; y++) {
      let x = 0;
      while (x < this.width) {
        const c = this.buf[y * this.width + x];
        if (!c) {
          x++;
          continue;
        }
        let w = 1;
        while (x + w < this.width && this.buf[y * this.width + x + w] === c) {
          w++;
        }
        runs.push({ x, y, w, color: c });
        x += w;
      }
    }
    return runs;
  }
}

export interface StudioPixelPalette {
  outline: string;
  caseLight: string;
  caseMain: string;
  caseShade: string;
  lidInner: string;
  lidDither: string;
  deck: string;
  deckHighlight: string;
  metal: string;
  metalShade: string;
  grill: string;
  accent: string;
  accentLight: string;
  crateFront: string;
  crateSide: string;
  crateInner: string;
  crateLip: string;
}

export function getStudioPixelPalette(
  theme: BinTheme,
  darkMode: boolean
): StudioPixelPalette {
  const outline = darkMode ? '#09090d' : '#1e1b24';
  const metal = '#d4d4d8';
  const metalShade = '#8b8b97';
  const grill = '#13131a';

  switch (theme) {
    case 'cupid-pink':
      return {
        outline,
        caseLight: '#f4a4c0',
        caseMain: '#d96b93',
        caseShade: '#9e3e63',
        lidInner: darkMode ? '#2b1a24' : '#c6dce6',
        lidDither: darkMode ? '#3a2230' : '#a8c6d4',
        deck: darkMode ? '#1e131b' : '#b7d4e2',
        deckHighlight: darkMode ? '#33202d' : '#d8ebf4',
        metal,
        metalShade,
        grill,
        accent: '#ff4d79',
        accentLight: '#ff8fab',
        crateFront: '#9e3e63',
        crateSide: '#722845',
        crateInner: '#1a0c14',
        crateLip: '#d96b93',
      };
    case 'sky-blue':
      return {
        outline,
        caseLight: '#93c5fd',
        caseMain: '#3b82f6',
        caseShade: '#1d4ed8',
        lidInner: darkMode ? '#132036' : '#dbeafe',
        lidDither: darkMode ? '#1b2e4d' : '#bfdbfe',
        deck: darkMode ? '#0f172a' : '#eff6ff',
        deckHighlight: darkMode ? '#1e293b' : '#ffffff',
        metal,
        metalShade,
        grill,
        accent: '#38bdf8',
        accentLight: '#7dd3fc',
        crateFront: '#2563eb',
        crateSide: '#1e40af',
        crateInner: '#0a1222',
        crateLip: '#60a5fa',
      };
    case 'cream-arcade':
      return {
        outline,
        caseLight: '#e9c46a',
        caseMain: '#c98627',
        caseShade: '#8a5514',
        lidInner: darkMode ? '#261c14' : '#fef3c7',
        lidDither: darkMode ? '#36271c' : '#fde68a',
        deck: darkMode ? '#1c1510' : '#fffbeb',
        deckHighlight: darkMode ? '#2b2018' : '#ffffff',
        metal,
        metalShade,
        grill,
        accent: '#f59e0b',
        accentLight: '#fcd34d',
        crateFront: '#9a6220',
        crateSide: '#6d4313',
        crateInner: '#17100b',
        crateLip: '#d49a42',
      };
    case 'gameboy-mint':
      return {
        outline,
        caseLight: '#88c070',
        caseMain: '#4d8c6a',
        caseShade: '#2c5944',
        lidInner: darkMode ? '#12261e' : '#d8f3dc',
        lidDither: darkMode ? '#1b382c' : '#b7e4c7',
        deck: darkMode ? '#0d1b15' : '#e8f8ed',
        deckHighlight: darkMode ? '#183026' : '#ffffff',
        metal,
        metalShade,
        grill,
        accent: '#4ade80',
        accentLight: '#86efac',
        crateFront: '#346856',
        crateSide: '#1f4438',
        crateInner: '#081510',
        crateLip: '#52997f',
      };
    case 'neon-cyber':
      return {
        outline,
        caseLight: '#c084fc',
        caseMain: '#7e22ce',
        caseShade: '#4c1d95',
        lidInner: '#1a0c2e',
        lidDither: '#281345',
        deck: '#110820',
        deckHighlight: '#241242',
        metal: '#5eead4',
        metalShade: '#14b8a6',
        grill,
        accent: '#f43f5e',
        accentLight: '#fb7185',
        crateFront: '#5b21b6',
        crateSide: '#3b0764',
        crateInner: '#090314',
        crateLip: '#9333ea',
      };
    case 'sunset-peach':
      return {
        outline,
        caseLight: '#fdba74',
        caseMain: '#ea580c',
        caseShade: '#9a3412',
        lidInner: darkMode ? '#291512' : '#ffedd5',
        lidDither: darkMode ? '#3b1f1a' : '#fed7aa',
        deck: darkMode ? '#1c0f0d' : '#fff7ed',
        deckHighlight: darkMode ? '#2e1815' : '#ffffff',
        metal,
        metalShade,
        grill,
        accent: '#fb923c',
        accentLight: '#fed7aa',
        crateFront: '#b45309',
        crateSide: '#78350f',
        crateInner: '#180c08',
        crateLip: '#f97316',
      };
    case 'dark-lofi':
      return {
        outline,
        caseLight: '#a78bfa',
        caseMain: '#5b4b8a',
        caseShade: '#392e5c',
        lidInner: '#1a162b',
        lidDither: '#25203d',
        deck: '#12101f',
        deckHighlight: '#201c36',
        metal,
        metalShade,
        grill,
        accent: '#a855f7',
        accentLight: '#c084fc',
        crateFront: '#4c3f73',
        crateSide: '#32294d',
        crateInner: '#0e0c18',
        crateLip: '#7c69b5',
      };
    case 'site-theme':
    default:
      return {
        outline,
        caseLight: '#525266',
        caseMain: '#323240',
        caseShade: '#1f1f29',
        lidInner: '#191922',
        lidDither: '#232330',
        deck: '#15151d',
        deckHighlight: '#242432',
        metal: '#d4d4d8',
        metalShade: '#71717a',
        grill: '#0d0d12',
        accent: 'var(--accent-primary)',
        accentLight: 'var(--accent-secondary)',
        crateFront: '#38302a',
        crateSide: '#241e1a',
        crateInner: '#100e0d',
        crateLip: '#57483e',
      };
  }
}
