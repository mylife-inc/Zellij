import type { SiteConfig, ThemeName } from '../config/schema';
import { THEMES, type Palette, type ThemeTokens } from './tokens';

const RADIUS_SCALE: Record<string, string> = {
  none: '0',
  sm: '0.25rem',
  md: '0.5rem',
  lg: '1rem',
  xl: '1.5rem',
};

/**
 * Rejects anything that is not a plain CSS colour or length. Override values
 * come from a config file rather than a request, but they are interpolated into
 * a stylesheet, so they are validated rather than trusted.
 */
function safeValue(value: string): string | undefined {
  return /^[#a-zA-Z0-9(),.%\s/-]+$/.test(value) && !value.includes('</') ? value.trim() : undefined;
}

function paletteVars(palette: Palette): string[] {
  return [
    `--zellij-bg: ${palette.bg};`,
    `--zellij-fg: ${palette.fg};`,
    `--zellij-muted: ${palette.muted};`,
    `--zellij-surface: ${palette.surface};`,
    `--zellij-border: ${palette.border};`,
    `--zellij-accent: ${palette.accent};`,
    `--zellij-accent-fg: ${palette.accentFg};`,
    `--zellij-inverted-bg: ${palette.invertedBg};`,
    `--zellij-inverted-fg: ${palette.invertedFg};`,
  ];
}

/** Swatches show the built-in palette even when site branding overrides it. */
function previewVars(palette: Palette): string[] {
  return [
    `--zellij-preview-accent: ${palette.accent};`,
    `--zellij-preview-bg: ${palette.bg};`,
    `--zellij-preview-fg: ${palette.fg};`,
  ];
}

function structuralVars(theme: ThemeTokens): string[] {
  return [
    `--zellij-font-heading: ${theme.fonts.heading};`,
    `--zellij-font-body: ${theme.fonts.body};`,
    `--zellij-font-mono: ${theme.fonts.mono};`,
    `--zellij-radius: ${theme.geometry.radius};`,
    `--zellij-radius-button: ${theme.geometry.radiusButton};`,
    `--zellij-radius-media: ${theme.geometry.radiusMedia};`,
    `--zellij-container: ${theme.geometry.container};`,
    `--zellij-section-gap: ${theme.geometry.sectionGap};`,
    `--zellij-nav-height: ${theme.geometry.navHeight};`,
    `--zellij-tracking: ${theme.type.tracking};`,
    `--zellij-heading-weight: ${theme.type.headingWeight};`,
    `--zellij-display-scale: ${theme.type.displayScale};`,
    `--zellij-shadow-card: ${theme.shadow.card};`,
    `--zellij-shadow-float: ${theme.shadow.float};`,
    `--zellij-motion-duration: ${theme.motion.duration};`,
    `--zellij-motion-ease: ${theme.motion.ease};`,
    `--zellij-motion-distance: ${theme.motion.distance};`,
    `--zellij-motion-stagger: ${theme.motion.stagger};`,
  ];
}

/** Product-level token overrides, applied on top of the theme (spec §6). */
function overrideVars(overrides: SiteConfig['overrides']): string[] {
  const vars: string[] = [];

  const accent = overrides.accent ? safeValue(overrides.accent) : undefined;
  if (accent) vars.push(`--zellij-accent: ${accent};`);

  const accentFg = overrides.accentForeground
    ? safeValue(overrides.accentForeground)
    : undefined;
  if (accentFg) vars.push(`--zellij-accent-fg: ${accentFg};`);

  if (overrides.radius) {
    const radius = RADIUS_SCALE[overrides.radius];
    if (radius) {
      vars.push(`--zellij-radius: ${radius};`);
      vars.push(`--zellij-radius-media: ${radius};`);
    }
  }

  const heading = overrides.fontHeading ? safeValue(overrides.fontHeading) : undefined;
  if (heading) vars.push(`--zellij-font-heading: ${heading};`);

  const body = overrides.fontBody ? safeValue(overrides.fontBody) : undefined;
  if (body) vars.push(`--zellij-font-body: ${body};`);

  return vars;
}

// Choose the higher-contrast ink by relative luminance. Keep the two colours
// on the root so switching themes never changes an explicit sidebar palette.
function sidebarCss(style: SiteConfig['sidebarStyle']): string {
  if (typeof style !== 'object') return '';
  const pair = (hex: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error('Invalid sidebar colour');
    const linear = (i: number) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
    const ink = (luminance + 0.05) ** 2 >= 1.05 * 0.05 ? '#000' : '#fff';
    return `--zellij-sidebar-bg: ${hex};--zellij-sidebar-ink: ${ink};`;
  };
  const dark = pair(style.dark);
  return [
    `:root{${pair(style.light)}}`,
    `:root[data-zellij-mode="dark"]{${dark}}`,
    `@media (prefers-color-scheme: dark){:root[data-zellij-mode="system"]{${dark}}}`,
  ].join('');
}

/**
 * Builds the stylesheet for the active theme only, so a site ships one theme's
 * tokens rather than the entire inventory. Dark values are emitted for both the explicit
 * `mode: dark` selector and the `system` + prefers-dark case.
 */
export function emitThemeCss(config: SiteConfig): string {
  const theme = THEMES[config.theme];
  const overrides = overrideVars(config.overrides);

  const root = [...structuralVars(theme), ...paletteVars(theme.light), ...overrides];
  const dark = [...paletteVars(theme.dark), ...overrides];

  const sidebar = sidebarCss(config.sidebarStyle);
  if (config.nav.themeSwitcher) return sidebar + emitAllThemes(config);

  // Selectors are deliberately doubled (`:root:root`) to raise specificity above
  // the fallback tokens in zellij.css. That keeps this correct no matter which
  // order Next emits the stylesheet link and this inline <style>.
  return [
    sidebar,
    `:root:root{${root.join('')}}`,
    `:root[data-zellij-mode="dark"]{${dark.join('')}}`,
    `@media (prefers-color-scheme: dark){:root[data-zellij-mode="system"]{${dark.join('')}}}`,
  ].join('');
}

/** A page owns its content's tokens; shared chrome and stored preferences stay site-wide. */
export function emitPageThemeCss(name: ThemeName, config: SiteConfig): string {
  const theme = THEMES[name];
  const self = `.zellij-layout[data-zellij-theme="${name}"]`;
  const overrides = overrideVars(config.overrides);
  // Anchors must still clear the actual shared header, not this theme's header.
  const structure = structuralVars(theme).filter(value => !value.startsWith('--zellij-nav-height:'));
  const light = [...structure, ...paletteVars(theme.light), ...overrides,
    '--zellij-nav-height: inherit;',
    '--zellij-glow-core: var(--zellij-accent);', '--zellij-glow-strength: 26%;'];
  const dark = [...paletteVars(theme.dark), ...overrides,
    '--zellij-glow-core: color-mix(in srgb, var(--zellij-accent) 62%, white);', '--zellij-glow-strength: 30%;'];
  return [
    `${self}{${light.join('')}background:var(--zellij-bg);color:var(--zellij-fg);font-family:var(--zellij-font-body)}`,
    `:root[data-zellij-mode="dark"] ${self}{${dark.join('')}}`,
    `@media (prefers-color-scheme: dark){:root[data-zellij-mode="system"] ${self}{${dark.join('')}}}`,
  ].join('');
}

/**
 * Every theme's tokens, each scoped to its own name — the stylesheet a runtime
 * switcher needs (`nav.themeSwitcher`).
 *
 * Two selectors per rule, and both earn their place:
 *
 *   `:root[data-zellij-theme="x"]`  styles the page when <html> carries the
 *                                   name, which is what switching changes.
 *   `[data-zellij-theme="x"]`       styles *any* element carrying it, so a
 *                                   swatch in the picker paints itself in the
 *                                   theme it represents with no JavaScript.
 *
 * Nothing here is emitted at `:root:root`. The active theme must not outrank
 * the others, or setting the attribute would have no effect.
 */
function emitAllThemes(config: SiteConfig): string {
  const overrides = overrideVars(config.overrides);
  const blocks: string[] = [];

  for (const [name, theme] of Object.entries(THEMES)) {
    const self = `[data-zellij-theme="${name}"]`;

    // Structural tokens — fonts, geometry, motion — do not vary by colour mode,
    // so they are emitted once. Repeating them in each mode block roughly
    // trebled the stylesheet, and it is inlined in <head> on every page.
    const base = [...structuralVars(theme), ...paletteVars(theme.light), ...overrides, ...previewVars(theme.light)].join('');
    const dark = [...paletteVars(theme.dark), ...overrides, ...previewVars(theme.dark)].join('');

    blocks.push(`:root${self},${self}{${base}}`);
    blocks.push(
      `:root${self}[data-zellij-mode="dark"],[data-zellij-mode="dark"] ${self}{${dark}}`,
    );
    blocks.push(
      `@media (prefers-color-scheme: dark){` +
        `:root${self}[data-zellij-mode="system"],[data-zellij-mode="system"] ${self}{${dark}}}`,
    );
  }

  return blocks.join('');
}

export { THEMES };
export type { ThemeTokens, Palette };
