// Readable foreground colors over theme backgrounds (ui-common#290, #291).
// On web the theme store hands out `var(--co-theme-*)` strings, so every color is resolved from
// :root before any contrast math; on native the tokens are plain hex values.

const HEX_REGEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_REGEX = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i;
const VAR_REGEX = /^var\(\s*(--[^,\s)]+)\s*(?:,\s*([^)]+))?\)$/i;

// Contrast fallback only when no theme token is readable: WCAG reference black/white.
export const CONTRAST_FALLBACK_LIGHT = '#FFFFFF';
export const CONTRAST_FALLBACK_DARK = '#000000';

const readCssVariable = name => {
  try {
    if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') {
      return '';
    }
    return String(
      getComputedStyle(document.documentElement).getPropertyValue(name) || '',
    ).trim();
  } catch {
    return '';
  }
};

/** Literal color of a token: resolves `var(--x, fallback)` (nested too) from :root on web. */
export const resolveCssColor = (value, readVariable = readCssVariable, depth = 0) => {
  const text = String(value || '').trim();
  const match = text.match(VAR_REGEX);
  if (!match || depth > 5) {
    return text;
  }
  const resolved = readVariable(match[1]);
  if (resolved) {
    return resolveCssColor(resolved, readVariable, depth + 1);
  }
  return match[2] ? resolveCssColor(match[2].trim(), readVariable, depth + 1) : '';
};

export const parseRgb = value => {
  const text = String(value || '').trim();
  if (HEX_REGEX.test(text)) {
    let hex = text.slice(1);
    if (hex.length <= 4) {
      hex = hex
        .split('')
        .map(char => char + char)
        .join('');
    }
    const int = parseInt(hex.slice(0, 6), 16);
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  }
  const rgb = text.match(RGB_REGEX);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
};

const channel = value => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const relativeLuminance = rgb =>
  0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);

/** WCAG contrast ratio, or null when one of the colors cannot be read. */
export const contrastRatio = (foreground, background, readVariable) => {
  const fg = parseRgb(resolveCssColor(foreground, readVariable));
  const bg = parseRgb(resolveCssColor(background, readVariable));
  if (!fg || !bg) {
    return null;
  }
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

/**
 * First theme token readable over `background` (ratio >= minRatio). When none is, the black/white
 * with the best contrast. When the background cannot be read (no :root yet), the first token wins,
 * so nothing changes compared to using the token directly.
 */
export const pickReadableColor = ({
  background,
  candidates = [],
  minRatio = 4.5,
  readVariable,
} = {}) => {
  const tokens = candidates.filter(Boolean);
  const bg = parseRgb(resolveCssColor(background, readVariable));
  if (!bg) {
    return tokens[0] || CONTRAST_FALLBACK_LIGHT;
  }
  const readable = tokens.find(token => {
    const ratio = contrastRatio(token, background, readVariable);
    return ratio !== null && ratio >= minRatio;
  });
  if (readable) {
    return readable;
  }
  const light = contrastRatio(CONTRAST_FALLBACK_LIGHT, background, readVariable);
  const dark = contrastRatio(CONTRAST_FALLBACK_DARK, background, readVariable);
  return light >= dark ? CONTRAST_FALLBACK_LIGHT : CONTRAST_FALLBACK_DARK;
};

/**
 * Icon/text color over the primary button (ui-common#290): the button icon token, then the
 * on-primary tokens (textInverse, buttonText), then the theme text tokens. 4.5:1 because the "?"
 * is text.
 *
 * `background` must be the color the button is actually painted with. Screens that paint the
 * button with `primary` must pass it: tenants may set a light `buttonBackground` (dev: #E0F7F6)
 * that makes `buttonText` look readable while it sits at 2.56:1 on the primary (ui-common#285).
 * The dark text tokens close the gap on mid-tone primaries where neither white nor buttonText
 * reaches 4.5:1 (dev #00BAB1).
 */
export const getOnButtonColor = (themeColors = {}, readVariable, background) =>
  pickReadableColor({
    background: background || themeColors.buttonBackground || themeColors.primary,
    candidates: [
      themeColors.buttonIcon,
      themeColors.textInverse,
      themeColors.buttonText,
      themeColors.textPrimary,
      themeColors.text,
    ],
    minRatio: 4.5,
    readVariable,
  });
