import { createTheme, MantineColorsTuple, MantineThemeOverride } from '@mantine/core';
import { ThemeStore, ThemeTokens } from '../types';

export const DEFAULT_LIGHT_TOKENS: Required<ThemeTokens> = {
  primary: '#7047EB',
  accent: '#8B65F5',
  pageBg: '#F6F7FB',
  sectionBg: '#EEF0F7',
  cardBg: '#FFFFFF',
  headingText: '#14121F',
  bodyText: '#2D2A3E',
  mutedText: '#625E75',
  borderColor: '#E2E4EE',
  buttonBg: '#7047EB',
  buttonText: '#FFFFFF',
  headerBg: '#FFFFFF',
  footerBg: '#14121F',
  radiusMd: '14px',
  fontHeading: 'Onest',
  fontBody: 'Onest',
  animationsEnabled: true,
  animationDurationMs: 200,
  autoContrastGuard: false,
};

export const DEFAULT_DARK_TOKENS: Required<ThemeTokens> = {
  primary: '#7047EB',
  accent: '#9B7BFF',
  pageBg: '#090710',
  sectionBg: '#100C1B',
  cardBg: '#161124',
  headingText: '#FFFFFF',
  bodyText: '#E7E2F7',
  mutedText: '#9B93B4',
  borderColor: '#2A2242',
  buttonBg: '#7047EB',
  buttonText: '#FFFFFF',
  headerBg: '#090710',
  footerBg: '#06050B',
  radiusMd: '14px',
  fontHeading: 'Onest',
  fontBody: 'Onest',
  animationsEnabled: true,
  animationDurationMs: 200,
  autoContrastGuard: false,
};

export const THEME_PRESETS: Array<{
  id: string;
  name: string;
  description: string;
  light: ThemeTokens;
  dark: ThemeTokens;
}> = [
  {
    id: 'restavo-violet',
    name: 'RESTAVO Фирменный',
    description: 'Стартовая айдентика: фиолетовый #7047EB, светлая лаванда и глубокий графит.',
    light: { ...DEFAULT_LIGHT_TOKENS },
    dark: { ...DEFAULT_DARK_TOKENS },
  },
  {
    id: 'obsidian-cobalt',
    name: 'Строгий Кобальт',
    description: 'Деловая B2B-палитра с холодным сланцем и насыщенным синим акцентом.',
    light: {
      ...DEFAULT_LIGHT_TOKENS,
      primary: '#2563EB',
      accent: '#60A5FA',
      sectionBg: '#F1F5F9',
      headingText: '#0F172A',
      bodyText: '#334155',
      mutedText: '#64748B',
      borderColor: '#E2E8F0',
      buttonBg: '#2563EB',
      footerBg: '#0F172A',
    },
    dark: {
      ...DEFAULT_DARK_TOKENS,
      primary: '#3B82F6',
      accent: '#60A5FA',
      pageBg: '#0B1120',
      sectionBg: '#111827',
      cardBg: '#162033',
      borderColor: '#25324B',
      buttonBg: '#2563EB',
    },
  },
  {
    id: 'emerald-kitchen',
    name: 'Изумруд и Графит',
    description: 'Свежий гастрономический акцент с высокой читаемостью в обеих темах.',
    light: {
      ...DEFAULT_LIGHT_TOKENS,
      primary: '#059669',
      accent: '#34D399',
      sectionBg: '#ECFDF5',
      headingText: '#111827',
      bodyText: '#374151',
      mutedText: '#6B7280',
      borderColor: '#D1FAE5',
      buttonBg: '#059669',
      footerBg: '#064E3B',
    },
    dark: {
      ...DEFAULT_DARK_TOKENS,
      primary: '#10B981',
      accent: '#34D399',
      pageBg: '#0B1613',
      sectionBg: '#11211D',
      cardBg: '#152A24',
      borderColor: '#214037',
      buttonBg: '#059669',
    },
  },
  {
    id: 'terracotta-bistro',
    name: 'Бистро и Графит',
    description: 'Тёплый ресторанный акцент с контрастной тёмной типографикой.',
    light: {
      ...DEFAULT_LIGHT_TOKENS,
      primary: '#C2410C',
      accent: '#FB923C',
      sectionBg: '#FFF7ED',
      headingText: '#1C1917',
      bodyText: '#44403C',
      mutedText: '#78716C',
      borderColor: '#FED7AA',
      buttonBg: '#C2410C',
      footerBg: '#1C1917',
    },
    dark: {
      ...DEFAULT_DARK_TOKENS,
      primary: '#EA580C',
      accent: '#FB923C',
      pageBg: '#141210',
      sectionBg: '#1C1917',
      cardBg: '#26221F',
      borderColor: '#3B342F',
      buttonBg: '#C2410C',
    },
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#7047EB').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [112, 71, 235];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function mixHex(baseHex: string, mixWithHex: string, weight: number): string {
  const [r1, g1, b1] = hexToRgb(baseHex);
  const [r2, g2, b2] = hexToRgb(mixWithHex);
  return rgbToHex(r1 + (r2 - r1) * weight, g1 + (g2 - g1) * weight, b1 + (b2 - b1) * weight);
}

export function generateMantineScale(hex: string): MantineColorsTuple {
  return [
    mixHex(hex, '#FFFFFF', 0.92),
    mixHex(hex, '#FFFFFF', 0.82),
    mixHex(hex, '#FFFFFF', 0.68),
    mixHex(hex, '#FFFFFF', 0.50),
    mixHex(hex, '#FFFFFF', 0.28),
    mixHex(hex, '#FFFFFF', 0.12),
    hex,
    mixHex(hex, '#000000', 0.14),
    mixHex(hex, '#000000', 0.28),
    mixHex(hex, '#000000', 0.42),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function resolveCascadeTokens(
  store: ThemeStore,
  mode: 'light' | 'dark',
  zone: 'landing' | 'blog' | 'portal' | 'admin',
  sectionKey?: string
): Required<ThemeTokens> {
  const base = mode === 'dark' ? DEFAULT_DARK_TOKENS : DEFAULT_LIGHT_TOKENS;
  const globalTokens = store.global?.[mode] || {};
  const zoneKey = zone === 'blog' ? 'landing' : zone;
  const zoneTokens = store[zoneKey]?.[mode] || {};
  const sectionTokens = sectionKey ? store[`section:${sectionKey}`]?.[mode] || {} : {};
  const merged = {
    ...base,
    ...stripUndefined(globalTokens),
    ...stripUndefined(zoneTokens),
    ...stripUndefined(sectionTokens),
  } as Required<ThemeTokens>;

  if (merged.autoContrastGuard) {
    const ratio = getContrastRatio(merged.buttonText, merged.buttonBg);
    if (ratio < 4.5) {
      merged.buttonText = getContrastRatio('#FFFFFF', merged.buttonBg) >= getContrastRatio('#141021', merged.buttonBg)
        ? '#FFFFFF'
        : '#141021';
    }
  }
  return merged;
}

function stripUndefined(obj: ThemeTokens): Partial<ThemeTokens> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined && v !== null && v !== '') out[k] = v;
  }
  return out;
}

export function generateDarkScale(pageBg: string, cardBg: string, borderColor: string): MantineColorsTuple {
  return [
    '#F3EFFD',
    '#DDD6F3',
    '#B5ACCF',
    '#8E84AB',
    mixHex(borderColor, '#FFFFFF', 0.14),
    borderColor,
    cardBg,
    mixHex(cardBg, pageBg, 0.55),
    pageBg,
    mixHex(pageBg, '#000000', 0.35),
  ];
}

export function buildMantineTheme(tokens: Required<ThemeTokens>): MantineThemeOverride {
  return createTheme({
    primaryColor: 'brand',
    primaryShade: 6,
    fontFamily: `'${tokens.fontBody}', -apple-system, BlinkMacSystemFont, sans-serif`,
    fontFamilyMonospace: `'JetBrains Mono', monospace`,
    headings: {
      fontFamily: `'${tokens.fontHeading}', -apple-system, BlinkMacSystemFont, sans-serif`,
      fontWeight: '700',
    },
    defaultRadius: 'md',
    colors: {
      brand: generateMantineScale(tokens.primary),
      dark: generateDarkScale(
        tokens.pageBg.toLowerCase() === '#ffffff' || tokens.pageBg.toLowerCase() === '#f9f7ff' ? '#090710' : tokens.pageBg,
        tokens.cardBg.toLowerCase() === '#ffffff' ? '#161124' : tokens.cardBg,
        tokens.borderColor.toLowerCase() === '#e6e0f5' ? '#2A2242' : tokens.borderColor
      ),
    },
    components: {
      Button: {
        defaultProps: {
          radius: 'md',
        },
      },
      Card: {
        defaultProps: {
          radius: 'lg',
        },
      },
      TextInput: {
        defaultProps: {
          radius: 'md',
        },
      },
      PasswordInput: {
        defaultProps: {
          radius: 'md',
        },
      },
      Textarea: {
        defaultProps: {
          radius: 'md',
          autosize: true,
          minRows: 4,
          maxRows: 12,
        },
      },
      NumberInput: {
        defaultProps: {
          radius: 'md',
        },
      },
      ColorInput: {
        defaultProps: {
          radius: 'md',
        },
      },
      Select: {
        defaultProps: {
          radius: 'md',
        },
      },
      SegmentedControl: {
        defaultProps: {
          radius: 'md',
        },
      },
      Modal: {
        defaultProps: {
          radius: 'xl',
          overlayProps: { backgroundOpacity: 0.62, blur: 8 },
          transitionProps: { transition: 'pop', duration: 200 },
        },
      },
      Drawer: {
        defaultProps: {
          overlayProps: { backgroundOpacity: 0.58, blur: 8 },
          transitionProps: { duration: 220 },
        },
      },
    },
  });
}

export function tokensToCssVars(tokens: Required<ThemeTokens>): Record<string, string> {
  return {
    '--restavo-primary': tokens.primary,
    '--restavo-accent': tokens.accent,
    '--restavo-page-bg': tokens.pageBg,
    '--restavo-section-bg': tokens.sectionBg,
    '--restavo-card-bg': tokens.cardBg,
    '--restavo-heading': tokens.headingText,
    '--restavo-body': tokens.bodyText,
    '--restavo-muted': tokens.mutedText,
    '--restavo-border': tokens.borderColor,
    '--restavo-btn-bg': tokens.buttonBg,
    '--restavo-btn-text': tokens.buttonText,
    '--restavo-header-bg': tokens.headerBg,
    '--restavo-footer-bg': tokens.footerBg,
    '--restavo-radius': tokens.radiusMd,
    '--restavo-duration': tokens.animationsEnabled ? `${tokens.animationDurationMs}ms` : '0ms',
  };
}
