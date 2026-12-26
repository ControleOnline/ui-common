import {StyleSheet} from 'react-native';
import {withOpacity} from '@controleonline/ui-layout/src/styles/branding';
import {resolveCssColor} from '@controleonline/ui-common/src/react/utils/readableColor';

// Pieces of the printer registration form (ui-common#285 prototype): transport chips, radio cards,
// skeleton, banners and the saved state. Every color comes from the theme palette
// (`resolveThemePalette`): no fixed hex here, so the form follows the company theme (QA review).

/** Theme tokens used by the form pieces, read from the palette given by the page. */
export const getPrinterFormTokens = (palette = {}) => ({
  primary: palette.primary,
  text: palette.text,
  muted: palette.textSecondary,
  // Not every tenant defines `border` (dev has no --border, so RNW kept its black default): prefer
  // the semantic tokens of the theme, as in the prototype (cards #E2E8F0, controls #CBD5E1).
  border: palette.cardBorder || palette.containerBorder || palette.border,
  controlBorder: palette.inputBorder || palette.cardBorder || palette.border,
  background: palette.background,
  // Card surface: company token when the theme has one, otherwise the palette white.
  surface: palette.cardBg || palette.surface || palette.white,
  error: palette.error || palette.negative,
});

// On web the theme gives `var(--co-theme-*)`: resolve it from :root before applying the opacity, and
// fall back to another theme token when it cannot be read (withOpacity would return the solid color).
export const tint = (color, opacity, fallback) => {
  const value = withOpacity(resolveCssColor(color), opacity);
  return String(value).startsWith('rgba(') ? value : fallback;
};

export const createPrinterFormPartsStyles = palette => {
  const t = getPrinterFormTokens(palette);
  return StyleSheet.create({
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.controlBorder,
      backgroundColor: t.surface,
    },
    chipText: {
      fontSize: 14,
      fontWeight: '700',
      color: t.text,
    },
    optionList: {
      gap: 8,
    },
    optionCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      backgroundColor: t.surface,
    },
    optionCardDisabled: {
      opacity: 0.5,
    },
    radio: {
      width: 20,
      height: 20,
      marginTop: 2,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: t.muted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: t.primary,
    },
    optionCopy: {
      flex: 1,
      gap: 4,
    },
    optionTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: t.text,
    },
    optionSubtitle: {
      fontSize: 12,
      color: t.muted,
    },
    badge: {
      alignSelf: 'flex-start',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
      backgroundColor: tint(t.primary, 0.14, t.background),
    },
    badgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: t.primary,
    },
    linkButton: {
      alignSelf: 'flex-start',
      paddingVertical: 8,
    },
    linkText: {
      fontSize: 14,
      fontWeight: '700',
      color: t.primary,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 12,
      backgroundColor: tint(t.primary, 0.06, t.background),
    },
    noteText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 20,
      color: t.text,
    },
    skeletonCard: {
      height: 64,
      borderRadius: 12,
      backgroundColor: t.border,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      padding: 12,
      borderRadius: 12,
      backgroundColor: tint(t.error, 0.12, t.background),
    },
    errorText: {
      flex: 1,
      fontSize: 13,
      lineHeight: 20,
      color: t.error,
      fontWeight: '600',
    },
    savedCard: {
      alignItems: 'center',
      gap: 12,
      padding: 24,
      borderRadius: 18,
      backgroundColor: t.surface,
    },
    savedIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tint(t.primary, 0.14, t.background),
    },
    savedTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: t.text,
    },
    savedText: {
      fontSize: 14,
      color: t.muted,
      textAlign: 'center',
    },
    savedActions: {
      alignSelf: 'stretch',
      gap: 8,
    },
    secondaryButton: {
      minHeight: 44,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.controlBorder,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    secondaryButtonText: {
      fontSize: 14,
      fontWeight: '700',
      color: t.text,
    },
    headerHelp: {
      width: 40,
      height: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.controlBorder,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 8,
    },
  });
};
