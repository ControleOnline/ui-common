/**
 * Colors of the screen error notice (ui-common#334). Pure, so it is testable without React Native.
 *
 * On web the app bridges `resolveThemePalette` to a plain copy of the theme store colors (no merge
 * with the base colors), so a token absent from the store (e.g. `text`) came back `undefined` and
 * the title rendered without any color: black on the dark card (QA ui-common#334). Every role here
 * walks theme palette → base colors → hex fallback, and a bare `var(--co-theme-x)` gets the hex as
 * CSS fallback because a tenant may leave the variable unset (ui-common#280).
 */
export const NOTICE_FALLBACK_HEX = {
  background: '#F8FAFC',
  card: '#FFFFFF',
  cardBorder: '#E2E8F0',
  title: '#0F172A',
  message: '#64748B',
  icon: '#E67E22',
  primary: '#28B34B',
  onPrimary: '#FFFFFF',
};

export const withHexFallback = (value, fallbackHex) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (trimmed.startsWith('var(') && !trimmed.includes(',')) return `${trimmed.slice(0, -1)}, ${fallbackHex})`;
  return trimmed;
};

const pickColor = (sources, keys, fallbackHex) => {
  for (const source of sources) {
    for (const key of keys) {
      const value = withHexFallback(source?.[key], fallbackHex);
      if (value) return value;
    }
  }
  return fallbackHex;
};

/** Every color of the notice except `onPrimary` (that one needs the contrast helper). */
export const pickNoticeColors = (palette = {}, baseColors = {}) => {
  const sources = [palette || {}, baseColors || {}];
  const primary = pickColor(sources, ['primary'], NOTICE_FALLBACK_HEX.primary);
  return {
    background: pickColor(sources, ['background', 'screenBackground'], NOTICE_FALLBACK_HEX.background),
    card: pickColor(sources, ['cardBg', 'surface', 'cardBackground'], NOTICE_FALLBACK_HEX.card),
    cardBorder: pickColor(sources, ['cardBorder', 'border'], NOTICE_FALLBACK_HEX.cardBorder),
    title: pickColor(sources, ['text', 'textPrimary'], NOTICE_FALLBACK_HEX.title),
    message: pickColor(sources, ['textSecondary', 'textMuted', 'text', 'textPrimary'], NOTICE_FALLBACK_HEX.message),
    icon: pickColor(sources, ['warning'], NOTICE_FALLBACK_HEX.icon),
    primary,
    link: primary,
  };
};
