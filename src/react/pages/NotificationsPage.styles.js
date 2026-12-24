import {StyleSheet} from 'react-native';
import {colors} from '@controleonline/ui-layout/src/styles/colors';

// On web the app maps this module to ThemeColors (var(--co-theme-<token>)), and a
// tenant theme may leave a token unset (dev has no --co-theme-white), which makes
// the color invalid and the text falls back to black (ui-common#280). Every theme
// color here carries a hex fallback; native gets the hex because tokens are undefined.
export const themeColor = (token, fallback) => {
  const value = colors?.[token];
  if (typeof value !== 'string' || !value.trim()) return fallback;
  if (value.startsWith('var(') && !value.includes(',')) {
    return `${value.slice(0, -1)}, ${fallback})`;
  }
  return value;
};

// Background/text pairs always come from the same theme group so they keep contrast.
export const notificationColors = {
  screen: themeColor('screenBackground', '#F8FAFC'),
  heroBackground: themeColor('homeMetricPrimaryBackground', '#FFFFFF'),
  heroBorder: themeColor('homeMetricPrimaryBorder', '#E2E8F0'),
  heroEyebrow: themeColor('primary', '#28B34B'),
  heroTitle: themeColor('homeMetricPrimaryText', '#0F172A'),
  heroDescription: themeColor('homeMetricPrimarySecondaryText', '#526477'),
  cardBackground: themeColor('cardBackground', '#FFFFFF'),
  secondaryText: themeColor('textSecondary', '#64748B'),
  saveBackground: themeColor('buttonBackground', '#0F172A'),
  saveText: themeColor('buttonText', '#FFFFFF'),
};

// Same visual language as ManagerOrderNotificationsPage (profile screens).
export default StyleSheet.create({
  screen: {flex: 1, backgroundColor: notificationColors.screen},
  content: {padding: 20, paddingBottom: 40, gap: 18},
  heroCard: {
    backgroundColor: notificationColors.heroBackground,
    borderWidth: 1,
    borderColor: notificationColors.heroBorder,
    borderRadius: 24,
    padding: 22,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 4,
  },
  heroEyebrow: {
    color: notificationColors.heroEyebrow,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  heroTitle: {
    color: notificationColors.heroTitle,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 8,
  },
  heroDescription: {color: notificationColors.heroDescription, fontSize: 14, lineHeight: 20},
  section: {gap: 12},
  sectionHeader: {flexDirection: 'row', gap: 12, alignItems: 'flex-start'},
  sectionIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderCopy: {flex: 1},
  sectionTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  sectionDescription: {color: '#475569', fontSize: 14, lineHeight: 20},
  card: {
    backgroundColor: notificationColors.cardBackground,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  toggleCopy: {flex: 1},
  toggleLabel: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  toggleHint: {color: '#64748B', fontSize: 13, lineHeight: 18},
  channelBlock: {gap: 10},
  choiceLabel: {color: '#0F172A', fontSize: 14, fontWeight: '700'},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  choiceChip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: '#F8FAFC',
  },
  choiceChipActive: {
    borderColor: colors.primary,
    backgroundColor: '#DBEAFE',
  },
  choiceChipText: {color: '#334155', fontSize: 14, fontWeight: '600'},
  choiceChipTextActive: {color: '#1D4ED8', fontWeight: '800'},
  // Missing contact is an empty state, not an error: secondary text, no warning tone.
  emptyRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8},
  emptyHint: {color: notificationColors.secondaryText, fontSize: 13, lineHeight: 18},
  emptyLink: {
    color: colors.primary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  testRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: notificationColors.cardBackground,
  },
  testButtonDisabled: {opacity: 0.55},
  testButtonText: {color: colors.primary, fontSize: 14, fontWeight: '800'},
  saveButton: {
    marginTop: 8,
    backgroundColor: notificationColors.saveBackground,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 3,
  },
  saveButtonDisabled: {opacity: 0.65},
  saveIcon: {marginRight: 8},
  saveButtonText: {color: notificationColors.saveText, fontSize: 16, fontWeight: '800'},
});
