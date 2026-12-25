import {StyleSheet} from 'react-native';

// Pieces of the printer registration form (ui-common#285 prototype): transport chips, radio cards,
// skeleton, banners and the saved state. Brand colors come from the theme at render time.
const styles = StyleSheet.create({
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
    borderColor: '#CBD5E1',
    backgroundColor: '#fff',
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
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
    borderColor: '#E2E8F0',
    backgroundColor: '#fff',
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
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  optionCopy: {
    flex: 1,
    gap: 4,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  optionSubtitle: {
    fontSize: 12,
    color: '#475569',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  linkButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700',
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#E8EEF4',
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#0F172A',
  },
  skeletonCard: {
    height: 64,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#991B1B',
    fontWeight: '600',
  },
  savedCard: {
    alignItems: 'center',
    gap: 12,
    padding: 24,
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  savedIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  savedText: {
    fontSize: 14,
    color: '#475569',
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
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerHelp: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
});

export default styles;
