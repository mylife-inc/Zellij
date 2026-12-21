import { FONT_STACKS } from './font-stacks';
import type { ThemeName } from '../config/schema';

export interface Palette {
  bg: string;
  fg: string;
  muted: string;
  surface: string;
  border: string;
  accent: string;
  accentFg: string;
  invertedBg: string;
  invertedFg: string;
}

export interface ThemeTokens {
  label: string;
  /** One-line personality summary, used in the README and theme gallery. */
  description: string;
  fonts: { heading: string; body: string; mono: string };
  geometry: {
    /** Base corner radius for cards and panels. */
    radius: string;
    /** Buttons and pills — Apple-style themes go fully round. */
    radiusButton: string;
    /** Imagery and large surfaces. */
    radiusMedia: string;
    container: string;
    /** Vertical rhythm between sections. */
    sectionGap: string;
    navHeight: string;
  };
  type: {
    /** Headline letter-spacing: tight geometry vs. airy editorial. */
    tracking: string;
    headingWeight: string;
    /** Multiplier on the hero/section headline scale. */
    displayScale: string;
  };
  shadow: {
    card: string;
    float: string;
  };
  motion: {
    duration: string;
    ease: string;
    distance: string;
    stagger: string;
  };
  light: Palette;
  dark: Palette;
}

const NEUTRAL_INVERT = { invertedBg: '#14161a', invertedFg: '#f7f8fa' };

export const THEMES: Record<ThemeName, ThemeTokens> = {
  blueprint: {
    label: 'Blueprint',
    description: 'Cobalt ink, measured grids and square corners for engineering handbooks.',
    fonts: { heading: FONT_STACKS.interTight, body: FONT_STACKS.plexSans, mono: FONT_STACKS.plexMono },
    geometry: { radius: '0.25rem', radiusButton: '0.25rem', radiusMedia: '0.375rem',
      container: '78rem', sectionGap: '4.75rem', navHeight: '3.75rem' },
    type: { tracking: '-0.036em', headingWeight: '650', displayScale: '1.02' },
    shadow: { card: '0 2px 0 rgb(26 67 150 / 0.08)',
      float: '0 18px 40px -16px rgb(17 46 98 / 0.28)' },
    motion: { duration: '320ms', ease: 'cubic-bezier(0.2, 0.8, 0.3, 1)', distance: '6px', stagger: '35ms' },
    light: { bg: '#f9fbff', fg: '#0a2146', muted: '#435a78', surface: '#e9f1ff',
      border: '#c1d1ea', accent: '#154bc0', accentFg: '#ffffff', invertedBg: '#08254f', invertedFg: '#e8f5ff' },
    dark: { bg: '#08172f', fg: '#e2f1ff', muted: '#a6bfdf', surface: '#10274a',
      border: '#26456d', accent: '#74caff', accentFg: '#031b34', invertedBg: '#dceeff', invertedFg: '#092047' },
  },
  orchid: {
    label: 'Orchid',
    description: 'Sculpted serif headings, plum ink and soft washes of pink for long-form essays.',
    fonts: { heading: FONT_STACKS.cormorant, body: FONT_STACKS.outfit, mono: FONT_STACKS.plexMono },
    geometry: { radius: '1.25rem', radiusButton: '999px', radiusMedia: '1.75rem',
      container: '72rem', sectionGap: '6rem', navHeight: '4.25rem' },
    type: { tracking: '-0.025em', headingWeight: '600', displayScale: '1.1' },
    shadow: { card: '0 8px 28px -14px rgb(89 20 72 / 0.15)',
      float: '0 24px 72px -28px rgb(83 13 90 / 0.32)' },
    motion: { duration: '600ms', ease: 'cubic-bezier(0.22, 1, 0.36, 1)', distance: '12px', stagger: '65ms' },
    light: { bg: '#fffafe', fg: '#351c39', muted: '#70506c', surface: '#f8eaf5',
      border: '#e6cfe2', accent: '#932565', accentFg: '#ffffff', invertedBg: '#421941', invertedFg: '#fff0fc' },
    dark: { bg: '#201524', fg: '#fff0fc', muted: '#d0aecc', surface: '#331f38',
      border: '#573957', accent: '#ff9acc', accentFg: '#370c27', invertedBg: '#fbe5f6', invertedFg: '#3c1b3e' },
  },
  lagoon: {
    label: 'Lagoon',
    description: 'Marine teal, rounded surfaces and a light, geometric display face.',
    fonts: { heading: FONT_STACKS.outfit, body: FONT_STACKS.plexSans, mono: FONT_STACKS.plexMono },
    geometry: { radius: '1.125rem', radiusButton: '999px', radiusMedia: '1.75rem',
      container: '76rem', sectionGap: '5.5rem', navHeight: '4rem' },
    type: { tracking: '-0.035em', headingWeight: '600', displayScale: '1.04' },
    shadow: { card: '0 4px 20px -10px rgb(4 64 79 / 0.18)',
      float: '0 28px 64px -20px rgb(4 64 79 / 0.32)' },
    motion: { duration: '550ms', ease: 'cubic-bezier(0.16, 1, 0.3, 1)', distance: '14px', stagger: '60ms' },
    light: { bg: '#f8fdfc', fg: '#082e39', muted: '#41616b', surface: '#e6f5f2',
      border: '#c3dfdc', accent: '#006c69', accentFg: '#ffffff', invertedBg: '#042d39', invertedFg: '#e8fffa' },
    dark: { bg: '#061f28', fg: '#e5fcf6', muted: '#a4c8c8', surface: '#0c313b',
      border: '#25505a', accent: '#55e7cf', accentFg: '#032729', invertedBg: '#ddfaf4', invertedFg: '#092e39' },
  },
  folio: {
    label: 'Folio',
    description: 'Garnet ink, book typography and fine double rules on warm ivory.',
    fonts: { heading: FONT_STACKS.fraunces, body: FONT_STACKS.sourceSerif, mono: FONT_STACKS.mono },
    geometry: { radius: '0.25rem', radiusButton: '0.25rem', radiusMedia: '0.125rem',
      container: '71rem', sectionGap: '5rem', navHeight: '3.75rem' },
    type: { tracking: '-0.028em', headingWeight: '550', displayScale: '0.96' },
    shadow: { card: '0 2px 0 rgb(74 42 25 / 0.06)',
      float: '0 16px 44px -16px rgb(52 24 18 / 0.28)' },
    motion: { duration: '380ms', ease: 'ease-out', distance: '8px', stagger: '40ms' },
    light: { bg: '#fffbf1', fg: '#32221f', muted: '#695853', surface: '#f6eddd',
      border: '#e0cfb7', accent: '#922642', accentFg: '#fff9ed', invertedBg: '#401326', invertedFg: '#fff4e4' },
    dark: { bg: '#21191b', fg: '#fff3dd', muted: '#d2bba9', surface: '#312428',
      border: '#594146', accent: '#ff9fae', accentFg: '#350a1a', invertedBg: '#fff2d8', invertedFg: '#441627' },
  },
  // Measured from kie.ai's public design tokens, 2026-11-17. See the theme spec.
  kie: {
    label: 'Kie',
    description: 'Space Grotesk, blue light, pill buttons and generous API-platform compositions.',
    fonts: { heading: FONT_STACKS.spaceGrotesk, body: FONT_STACKS.spaceGrotesk, mono: FONT_STACKS.mono },
    geometry: { radius: '1.25rem', radiusButton: '999px', radiusMedia: '1.25rem',
      container: '80rem', sectionGap: '5rem', navHeight: '3.75rem' },
    type: { tracking: '-0.032em', headingWeight: '600', displayScale: '1' },
    shadow: { card: '0 1px 0 rgb(15 23 42 / 0.04), 0 8px 24px -12px rgb(15 23 42 / 0.1)',
      float: '0 24px 60px -20px rgb(15 23 42 / 0.2)' },
    motion: { duration: '500ms', ease: 'cubic-bezier(0.22, 1, 0.36, 1)', distance: '16px', stagger: '60ms' },
    light: { bg: '#fafafc', fg: '#0b1220', muted: '#44516b', surface: '#f2f4f8',
      border: '#e3e8f0', accent: '#2d6cff', accentFg: '#ffffff', invertedBg: '#0c111b', invertedFg: '#d6deeb' },
    dark: { bg: '#060814', fg: '#eceff7', muted: '#bfc6d8', surface: '#0b1024',
      border: '#1a2138', accent: '#4d86ff', accentFg: '#060814', invertedBg: '#0a0e1f', invertedFg: '#eceff7' },
  },

  /* ------------------------------------------------------------- midnight */
  midnight: {
    label: 'Midnight',
    description: 'Dark, electric accent, tight geometry — a product-tool aesthetic.',
    fonts: { heading: FONT_STACKS.interTight, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0.5rem',
      radiusButton: '0.5rem',
      radiusMedia: '0.75rem',
      container: '72rem',
      sectionGap: '6rem',
      navHeight: '3.75rem',
    },
    type: { tracking: '-0.03em', headingWeight: '650', displayScale: '1' },
    shadow: {
      card: '0 1px 2px rgb(0 0 0 / 0.18)',
      float: '0 24px 60px -24px rgb(0 0 0 / 0.7)',
    },
    motion: {
      duration: '420ms',
      ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
      distance: '14px',
      stagger: '55ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#14161f',
      muted: '#5b6072',
      surface: '#f6f7fb',
      border: '#e4e6ef',
      accent: '#5b5bd6',
      accentFg: '#ffffff',
      ...NEUTRAL_INVERT,
    },
    dark: {
      bg: '#0c0d12',
      fg: '#e9eaf2',
      muted: '#8d93a8',
      surface: '#14161f',
      border: '#23262f',
      accent: '#7c7cf0',
      accentFg: '#0c0d12',
      invertedBg: '#1a1d29',
      invertedFg: '#e9eaf2',
    },
  },

  /* ---------------------------------------------------------------- paper */
  paper: {
    label: 'Paper',
    description: 'Light, warm, editorial serif headings over a cream page.',
    fonts: { heading: FONT_STACKS.sourceSerif, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0.5rem',
      radiusButton: '0.375rem',
      radiusMedia: '0.5rem',
      container: '70rem',
      sectionGap: '6.5rem',
      navHeight: '4rem',
    },
    type: { tracking: '-0.015em', headingWeight: '600', displayScale: '0.97' },
    shadow: {
      card: '0 1px 2px rgb(28 25 23 / 0.06)',
      float: '0 24px 50px -26px rgb(28 25 23 / 0.32)',
    },
    motion: {
      duration: '520ms',
      ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
      distance: '16px',
      stagger: '70ms',
    },
    light: {
      bg: '#fdfcfa',
      fg: '#1c1917',
      muted: '#6b6560',
      surface: '#f5f3ef',
      border: '#e7e2da',
      accent: '#9a3412',
      accentFg: '#ffffff',
      invertedBg: '#1c1917',
      invertedFg: '#faf8f5',
    },
    dark: {
      bg: '#171513',
      fg: '#f2efe9',
      muted: '#a8a099',
      surface: '#211e1b',
      border: '#302b26',
      accent: '#e07a4d',
      accentFg: '#1c1917',
      invertedBg: '#2a2622',
      invertedFg: '#f2efe9',
    },
  },

  /* ----------------------------------------------------------- terracotta */
  terracotta: {
    label: 'Terracotta',
    description: 'Warm Moroccan palette with generous curves — the Shebka house style.',
    fonts: { heading: FONT_STACKS.fraunces, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1rem',
      radiusButton: '0.875rem',
      radiusMedia: '1.25rem',
      container: '72rem',
      sectionGap: '7rem',
      navHeight: '4.25rem',
    },
    type: { tracking: '-0.02em', headingWeight: '600', displayScale: '1' },
    shadow: {
      card: '0 2px 4px rgb(120 53 15 / 0.06)',
      float: '0 28px 60px -28px rgb(120 53 15 / 0.4)',
    },
    motion: {
      duration: '600ms',
      ease: 'cubic-bezier(0.34, 1.2, 0.44, 1)',
      distance: '20px',
      stagger: '85ms',
    },
    light: {
      bg: '#fff8f3',
      fg: '#2a1d16',
      muted: '#7a6154',
      surface: '#fdefe4',
      border: '#f0dccb',
      accent: '#e86a33',
      accentFg: '#ffffff',
      invertedBg: '#2a1d16',
      invertedFg: '#fdefe4',
    },
    dark: {
      bg: '#1a120d',
      fg: '#f7e9df',
      muted: '#b39684',
      surface: '#241811',
      border: '#3a281d',
      accent: '#f2854f',
      accentFg: '#1a120d',
      invertedBg: '#2f2117',
      invertedFg: '#f7e9df',
    },
  },

  /* ----------------------------------------------------------------- mono */
  mono: {
    label: 'Mono',
    description: 'Austere black and white with a single hot accent and brutalist edges.',
    fonts: { heading: FONT_STACKS.spaceGrotesk, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0',
      radiusButton: '0',
      radiusMedia: '0',
      container: '74rem',
      sectionGap: '5.5rem',
      navHeight: '3.75rem',
    },
    type: { tracking: '-0.04em', headingWeight: '700', displayScale: '1.04' },
    shadow: {
      // Hard offset, no blur — the brutalist signature.
      card: '4px 4px 0 0 #000000',
      float: '10px 10px 0 0 #000000',
    },
    motion: {
      duration: '220ms',
      ease: 'cubic-bezier(0.2, 0, 0, 1)',
      distance: '10px',
      stagger: '35ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#000000',
      muted: '#525252',
      surface: '#f4f4f4',
      border: '#000000',
      accent: '#ff3b00',
      accentFg: '#ffffff',
      invertedBg: '#000000',
      invertedFg: '#ffffff',
    },
    dark: {
      bg: '#000000',
      fg: '#ffffff',
      muted: '#a3a3a3',
      surface: '#111111',
      border: '#ffffff',
      accent: '#ff5c2b',
      accentFg: '#000000',
      invertedBg: '#ffffff',
      invertedFg: '#000000',
    },
  },

  /* --------------------------------------------------------------- aurora */
  aurora: {
    label: 'Aurora',
    description: 'Dark with soft gradient glows and glassy surfaces.',
    fonts: { heading: FONT_STACKS.outfit, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1.25rem',
      radiusButton: '999px',
      radiusMedia: '1.5rem',
      container: '74rem',
      sectionGap: '7.5rem',
      navHeight: '4.25rem',
    },
    type: { tracking: '-0.025em', headingWeight: '600', displayScale: '1.02' },
    shadow: {
      card: '0 1px 0 rgb(255 255 255 / 0.06) inset, 0 2px 10px rgb(0 0 0 / 0.35)',
      float: '0 40px 90px -30px rgb(56 189 248 / 0.35)',
    },
    motion: {
      duration: '760ms',
      ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
      distance: '26px',
      stagger: '110ms',
    },
    light: {
      bg: '#f7f9ff',
      fg: '#111a2e',
      muted: '#5a6683',
      surface: '#ecf1ff',
      border: '#dce4f7',
      accent: '#3b82f6',
      accentFg: '#ffffff',
      invertedBg: '#0b1020',
      invertedFg: '#e8ecf8',
    },
    dark: {
      bg: '#0b1020',
      fg: '#e8ecf8',
      muted: '#95a1c4',
      surface: '#141b31',
      border: '#232c4a',
      accent: '#7dd3fc',
      accentFg: '#0b1020',
      invertedBg: '#141b31',
      invertedFg: '#e8ecf8',
    },
  },

  /* ---------------------------------------------------------------- slate */
  slate: {
    label: 'Slate',
    description: 'Cool corporate blue-grey — enterprise-safe and unfussy.',
    fonts: { heading: FONT_STACKS.plexSans, body: FONT_STACKS.plexSans, mono: FONT_STACKS.plexMono },
    geometry: {
      radius: '0.375rem',
      radiusButton: '0.375rem',
      radiusMedia: '0.5rem',
      container: '72rem',
      sectionGap: '5.5rem',
      navHeight: '4rem',
    },
    type: { tracking: '-0.015em', headingWeight: '600', displayScale: '0.95' },
    shadow: {
      card: '0 1px 2px rgb(15 23 42 / 0.08)',
      float: '0 20px 44px -24px rgb(15 23 42 / 0.35)',
    },
    motion: {
      duration: '400ms',
      ease: 'cubic-bezier(0.4, 0, 0.2, 1)',
      distance: '12px',
      stagger: '50ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#0f172a',
      muted: '#64748b',
      surface: '#f8fafc',
      border: '#e2e8f0',
      accent: '#2563eb',
      accentFg: '#ffffff',
      invertedBg: '#0f172a',
      invertedFg: '#f1f5f9',
    },
    dark: {
      bg: '#0b1220',
      fg: '#e6edf7',
      muted: '#94a3b8',
      surface: '#131c2e',
      border: '#22304a',
      accent: '#60a5fa',
      accentFg: '#0b1220',
      invertedBg: '#131c2e',
      invertedFg: '#e6edf7',
    },
  },

  /* --------------------------------------------------------------- forest */
  forest: {
    label: 'Forest',
    description: 'Deep greens, natural and calm.',
    fonts: { heading: FONT_STACKS.epilogue, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0.875rem',
      radiusButton: '0.75rem',
      radiusMedia: '1rem',
      container: '70rem',
      sectionGap: '6.5rem',
      navHeight: '4rem',
    },
    type: { tracking: '-0.025em', headingWeight: '650', displayScale: '0.98' },
    shadow: {
      card: '0 1px 3px rgb(20 38 28 / 0.07)',
      float: '0 26px 54px -28px rgb(20 38 28 / 0.4)',
    },
    motion: {
      duration: '580ms',
      ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
      distance: '18px',
      stagger: '75ms',
    },
    light: {
      bg: '#fbfdfb',
      fg: '#14261c',
      muted: '#55705f',
      surface: '#eff5f0',
      border: '#dce8df',
      accent: '#157f52',
      accentFg: '#ffffff',
      invertedBg: '#14261c',
      invertedFg: '#eff5f0',
    },
    dark: {
      bg: '#0b1610',
      fg: '#e6f2ea',
      muted: '#8fae9c',
      surface: '#111f18',
      border: '#1e3226',
      accent: '#34d399',
      accentFg: '#0b1610',
      invertedBg: '#111f18',
      invertedFg: '#e6f2ea',
    },
  },

  /* ------------------------------------------------------------- sunburst */
  sunburst: {
    label: 'Sunburst',
    description: 'Light and high-energy, playful radius and a hot warm accent.',
    fonts: { heading: FONT_STACKS.poppins, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1.5rem',
      radiusButton: '999px',
      radiusMedia: '1.75rem',
      container: '72rem',
      sectionGap: '6.5rem',
      navHeight: '4.25rem',
    },
    type: { tracking: '-0.03em', headingWeight: '700', displayScale: '1.02' },
    shadow: {
      card: '0 2px 6px rgb(180 83 9 / 0.08)',
      float: '0 30px 60px -28px rgb(249 115 22 / 0.5)',
    },
    motion: {
      duration: '480ms',
      ease: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      distance: '22px',
      stagger: '65ms',
    },
    light: {
      bg: '#fffdf7',
      fg: '#2b1b00',
      muted: '#7d6440',
      surface: '#fff4e0',
      border: '#ffe2b8',
      accent: '#f97316',
      accentFg: '#ffffff',
      invertedBg: '#2b1b00',
      invertedFg: '#fff4e0',
    },
    dark: {
      bg: '#1a1206',
      fg: '#fdf3e3',
      muted: '#b99b6f',
      surface: '#241a0c',
      border: '#3b2b14',
      accent: '#fb923c',
      accentFg: '#1a1206',
      invertedBg: '#241a0c',
      invertedFg: '#fdf3e3',
    },
  },

  /* --------------------------------------------------------------- carbon */
  carbon: {
    label: 'Carbon',
    description: 'Near-black developer-tool aesthetic with monospace-flavoured headings.',
    fonts: { heading: FONT_STACKS.jetbrains, body: FONT_STACKS.inter, mono: FONT_STACKS.jetbrains },
    geometry: {
      radius: '0.25rem',
      radiusButton: '0.25rem',
      radiusMedia: '0.375rem',
      container: '70rem',
      sectionGap: '5rem',
      navHeight: '3.5rem',
    },
    type: { tracking: '-0.02em', headingWeight: '600', displayScale: '0.9' },
    shadow: {
      card: '0 0 0 1px rgb(255 255 255 / 0.04)',
      float: '0 20px 50px -24px rgb(0 0 0 / 0.8)',
    },
    motion: {
      duration: '260ms',
      ease: 'cubic-bezier(0.3, 0, 0.2, 1)',
      distance: '8px',
      stagger: '40ms',
    },
    light: {
      bg: '#fafafa',
      fg: '#0a0a0a',
      muted: '#525252',
      surface: '#f0f0f0',
      border: '#dcdcdc',
      accent: '#0f766e',
      accentFg: '#ffffff',
      invertedBg: '#0a0a0a',
      invertedFg: '#ededed',
    },
    dark: {
      bg: '#0a0a0a',
      fg: '#ededed',
      muted: '#8a8a8a',
      surface: '#141414',
      border: '#262626',
      accent: '#4ade80',
      accentFg: '#0a0a0a',
      invertedBg: '#141414',
      invertedFg: '#ededed',
    },
  },

  /* ------------------------------------------------------------ porcelain */
  porcelain: {
    label: 'Porcelain',
    description: 'Ultra-minimal light, hairline borders, quiet luxury.',
    fonts: { heading: FONT_STACKS.cormorant, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0.125rem',
      radiusButton: '0.125rem',
      radiusMedia: '0.25rem',
      container: '68rem',
      sectionGap: '8rem',
      navHeight: '4.5rem',
    },
    type: { tracking: '-0.01em', headingWeight: '500', displayScale: '1.15' },
    shadow: {
      card: 'none',
      float: '0 30px 60px -40px rgb(0 0 0 / 0.28)',
    },
    motion: {
      duration: '700ms',
      ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
      distance: '12px',
      stagger: '95ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#111111',
      muted: '#6e6e6e',
      surface: '#fafafa',
      border: '#ececec',
      accent: '#8a7b5c',
      accentFg: '#ffffff',
      invertedBg: '#111111',
      invertedFg: '#fafafa',
    },
    dark: {
      bg: '#0d0d0d',
      fg: '#f2f2f2',
      muted: '#9a9a9a',
      surface: '#141414',
      border: '#232323',
      accent: '#c4b58f',
      accentFg: '#0d0d0d',
      invertedBg: '#1a1a1a',
      invertedFg: '#f2f2f2',
    },
  },

  /* ------------------------------------------------------------ cupertino */
  cupertino: {
    label: 'Cupertino',
    description:
      'Very large tight headlines, centred compositions, and huge breathing room — the Cupertino product-page cadence.',
    fonts: { heading: FONT_STACKS.system, body: FONT_STACKS.system, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1.125rem',
      // Fully rounded pill buttons.
      radiusButton: '980px',
      radiusMedia: '1.375rem',
      container: '69rem',
      // The signature: far more vertical room than a typical SaaS page.
      sectionGap: '8.5rem',
      navHeight: '3rem',
    },
    type: { tracking: '-0.035em', headingWeight: '600', displayScale: '1.18' },
    shadow: {
      card: '0 4px 14px rgb(0 0 0 / 0.06)',
      float: '0 30px 70px -30px rgb(0 0 0 / 0.35)',
    },
    motion: {
      duration: '650ms',
      // Slow-out and very settled, in the Cupertino manner.
      ease: 'cubic-bezier(0.28, 0.11, 0.32, 1)',
      distance: '24px',
      stagger: '90ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#1d1d1f',
      muted: '#6e6e73',
      surface: '#f5f5f7',
      border: '#d2d2d7',
      accent: '#0071e3',
      accentFg: '#ffffff',
      invertedBg: '#000000',
      invertedFg: '#f5f5f7',
    },
    dark: {
      bg: '#000000',
      fg: '#f5f5f7',
      muted: '#86868b',
      surface: '#1d1d1f',
      border: '#424245',
      accent: '#2997ff',
      accentFg: '#ffffff',
      invertedBg: '#1d1d1f',
      invertedFg: '#f5f5f7',
    },
  },
  /* --------------------------------------------------------------- studio */
  /* Source: the "Lighter" creative-agency spec — warm paper, monochrome-first,
     luminous violet accent, very soft geometry. */
  studio: {
    label: 'Studio',
    description: 'Editorial creative studio — warm paper, monochrome type, a luminous violet accent.',
    fonts: { heading: FONT_STACKS.outfit, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1.5rem',
      radiusButton: '999px',
      radiusMedia: '1.75rem',
      container: '75rem',
      sectionGap: '7.5rem',
      navHeight: '4.25rem',
    },
    type: { tracking: '-0.035em', headingWeight: '650', displayScale: '1.08' },
    shadow: {
      card: '0 1px 2px rgb(16 18 20 / 0.05)',
      float: '0 32px 70px -34px rgb(16 18 20 / 0.4)',
    },
    motion: {
      duration: '620ms',
      ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
      distance: '24px',
      stagger: '90ms',
    },
    light: {
      bg: '#f4f1ea',
      fg: '#101214',
      muted: '#5e646b',
      surface: '#ffffff',
      border: '#e3dfd6',
      accent: '#6f6ff6',
      accentFg: '#ffffff',
      invertedBg: '#101214',
      invertedFg: '#f7f4ee',
    },
    dark: {
      bg: '#0f1113',
      fg: '#f2efe9',
      muted: '#9aa0a7',
      surface: '#17191c',
      border: '#262a2e',
      accent: '#9d9dff',
      accentFg: '#0f1113',
      invertedBg: '#17191c',
      invertedFg: '#f7f4ee',
    },
  },

  /* ----------------------------------------------------------------- iris */
  /* Source: the Synthesia spec — bright enterprise SaaS, violet brand, roomy
     rounded surfaces on near-white neutrals. */
  iris: {
    label: 'Iris',
    description: 'Bright enterprise SaaS — near-white neutrals, roomy rounded surfaces, a violet brand.',
    fonts: { heading: FONT_STACKS.inter, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '0.875rem',
      radiusButton: '999px',
      radiusMedia: '1.125rem',
      container: '73rem',
      sectionGap: '6.5rem',
      navHeight: '4rem',
    },
    type: { tracking: '-0.03em', headingWeight: '700', displayScale: '1.02' },
    shadow: {
      card: '0 1px 2px rgb(17 17 17 / 0.06)',
      float: '0 26px 56px -28px rgb(95 53 245 / 0.35)',
    },
    motion: {
      duration: '440ms',
      ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
      distance: '16px',
      stagger: '60ms',
    },
    light: {
      bg: '#ffffff',
      fg: '#111111',
      muted: '#5f5f66',
      surface: '#f7f5f2',
      border: '#e5e1dc',
      accent: '#5f35f5',
      accentFg: '#ffffff',
      invertedBg: '#111111',
      invertedFg: '#f7f5f2',
    },
    dark: {
      bg: '#0e0d14',
      fg: '#f2f1f7',
      muted: '#a09eb0',
      surface: '#17161f',
      border: '#272536',
      accent: '#a78bfa',
      accentFg: '#0e0d14',
      invertedBg: '#17161f',
      invertedFg: '#f2f1f7',
    },
  },

  /* ------------------------------------------------------------- meridian */
  /* Source: the August Health spec — warm cream ground, deep navy ink, and an
     electric blue that carries every call to action. */
  meridian: {
    label: 'Meridian',
    description: 'Warm cream over deep navy ink, with an electric blue — calm, human, trustworthy.',
    fonts: { heading: FONT_STACKS.interTight, body: FONT_STACKS.inter, mono: FONT_STACKS.mono },
    geometry: {
      radius: '1rem',
      radiusButton: '999px',
      radiusMedia: '1.25rem',
      container: '72rem',
      sectionGap: '7rem',
      navHeight: '4.25rem',
    },
    type: { tracking: '-0.03em', headingWeight: '700', displayScale: '1.04' },
    shadow: {
      card: '0 1px 3px rgb(21 17 61 / 0.07)',
      float: '0 28px 60px -30px rgb(21 17 61 / 0.42)',
    },
    motion: {
      duration: '560ms',
      ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
      distance: '18px',
      stagger: '80ms',
    },
    light: {
      bg: '#fbf6ea',
      fg: '#15113d',
      muted: '#5e5a70',
      surface: '#ffffff',
      border: '#e6decf',
      accent: '#4865ff',
      accentFg: '#ffffff',
      invertedBg: '#15113d',
      invertedFg: '#fbf6ea',
    },
    dark: {
      bg: '#12102b',
      fg: '#f2eee2',
      muted: '#a7a2bd',
      surface: '#1a1740',
      border: '#2a2757',
      accent: '#8b9dff',
      accentFg: '#12102b',
      invertedBg: '#1a1740',
      invertedFg: '#f2eee2',
    },
  },
};
