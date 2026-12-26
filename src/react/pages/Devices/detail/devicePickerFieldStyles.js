// ui-common#292: colours of the device detail select (DevicePickerField).
// Pure module (no runtime imports) so node:test can import it directly.

const FALLBACK_BORDER = '#E2E8F0';
const FALLBACK_BACKGROUND = '#F8FAFC';
const FALLBACK_TEXT = '#0F172A';
const FALLBACK_MUTED = '#64748B';

const firstColor = (...values) =>
  values.find(value => typeof value === 'string' && value.trim() !== '');

/**
 * Resolves the wrapper/select/arrow colours from the theme tokens (Design/UX spec on #292):
 * border = inputBorder, focus = inputFocusBorder plus a 3px halo of the same token at ~22%.
 * Tokens may arrive as `var(--co-theme-*)` on web, so the halo uses CSS color-mix instead of
 * colour math. On native only the border colour changes on focus (no boxShadow support).
 */
export const getDevicePickerFieldColors = ({
  themeColors = {},
  mutedColor,
  focused = false,
  isWeb = false,
  disabled = false,
} = {}) => {
  const border = firstColor(themeColors.inputBorder, themeColors.border, FALLBACK_BORDER);
  const focusBorder = firstColor(
    themeColors.inputFocusBorder,
    themeColors.buttonFocusBorder,
    themeColors.primary,
    border,
  );
  const background = firstColor(
    themeColors.inputBackground,
    themeColors.surface,
    FALLBACK_BACKGROUND,
  );
  const text = firstColor(themeColors.inputText, themeColors.textPrimary, themeColors.text, FALLBACK_TEXT);
  const muted = firstColor(mutedColor, themeColors.textSecondary, themeColors.textMuted, FALLBACK_MUTED);

  const wrap = {
    borderColor: focused ? focusBorder : border,
    backgroundColor: background,
  };
  if (focused && isWeb) {
    wrap.boxShadow = `0 0 0 3px color-mix(in srgb, ${focusBorder} 22%, transparent)`;
  }
  if (disabled) {
    wrap.opacity = 0.6;
  }

  return {wrap, picker: {color: text, backgroundColor: 'transparent'}, label: muted, arrow: muted};
};

export default getDevicePickerFieldColors;
