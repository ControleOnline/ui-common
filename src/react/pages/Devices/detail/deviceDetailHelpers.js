import {normalizeEntityId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {isPosCashRegisterOpen} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {confirmAction} from '../../../utils/confirmAction';
import {PAYMENT_ICONS} from './deviceDetailConstants';
import {pickReadableColor} from '../../../utils/readableColor';

export const paymentIcon = label => {
  const l = String(label || '').toLowerCase();
  if (l.includes('pix')) return PAYMENT_ICONS.pix;
  if (l.includes('debit')) return PAYMENT_ICONS.debito;
  if (l.includes('crédit') || l.includes('credit')) return PAYMENT_ICONS.credito;
  if (l.includes('dinh')) return PAYMENT_ICONS.dinheiro;
  return PAYMENT_ICONS.default;
};

export const formatApiError = (error, fallback) => {
  if (typeof error === 'string') {
    return error.trim() || fallback;
  }
  if (Array.isArray(error?.message)) {
    return (
      error.message
        .map(item => item?.message || item?.title || String(item || '').trim())
        .filter(Boolean)
        .join('\n') || fallback
    );
  }
  return error?.message || error?.description || fallback;
};

export const getDisplayLabel = display => {
  const name = String(display?.display || '').trim();
  const type = String(display?.displayType || '').trim().toUpperCase();
  if (name && type) return `${name} (${type})`;
  if (name) return name;
  return `Display #${normalizeEntityId(display) || '--'}`;
};

export const getProductShowcaseLabel = showcase => {
  const name = String(showcase?.name || '').trim();
  const externalCode = String(showcase?.externalStoreCode || '').trim();
  if (name && externalCode) return `${name} (${externalCode})`;
  return name || externalCode || `Showcase #${normalizeEntityId(showcase) || '--'}`;
};

export const getIsOpen = configs => isPosCashRegisterOpen(configs);

export const confirm = confirmAction;

/**
 * Switch colors (ui-common#291). On: primary track (switchOnTrack, else primary) and a thumb readable
 * on it (switchOnThumb, else the on-primary textInverse, else white/black by contrast). React Native
 * Web ignores `thumbColor` while on and paints its default teal `activeThumbColor` (#009688), which
 * was the green-water thumb over the company color, so the "on" colors go to the web props as well.
 */
export const getDeviceSwitchProps = ({disabled = false, palette = {}, value = false}) => {
  const offTrackColor = disabled ? palette.switchDisabledTrack : palette.switchOffTrack;
  const onTrackColor = disabled
    ? palette.switchDisabledTrack
    : palette.switchOnTrack || palette.primary;
  const onThumbColor = disabled
    ? palette.switchDisabledThumb
    : pickReadableColor({
        background: onTrackColor,
        candidates: [palette.switchOnThumb, palette.textInverse],
        minRatio: 3,
      });
  return {
    ios_backgroundColor: offTrackColor,
    thumbColor: disabled
      ? palette.switchDisabledThumb
      : value
        ? onThumbColor
        : palette.switchOffThumb,
    trackColor: {false: offTrackColor, true: onTrackColor},
    activeThumbColor: onThumbColor,
    activeTrackColor: onTrackColor,
  };
};

/**
 * Icon / "?" colors on the device detail filled buttons (ui-common#290, Design/UX spec).
 * The button's own text token comes first (buttonText on the primary button, buttonTextSecondary
 * on the secondary one); buttonIcon is meant for neutral surfaces and equals buttonBackground in
 * the default theme (1:1). 3:1 because these are UI icons and the "?" is large text (19px bold),
 * so white on the default #1C8FBD (3.7:1) stays white instead of flipping to black.
 * `helpAccent` tints the help modal title/close, so it is picked over the modal card background.
 * The card comes from ui-default DefaultTooltip (`styles.card.backgroundColor`), which is a fixed
 * '#FFFFFF' and does not follow the theme, so white is the default; callers that render the help on
 * a themed surface pass that surface as `helpCardBackground`.
 */
export const getDeviceDetailButtonColors = (
  themeColors = {},
  readVariable,
  helpCardBackground = '#FFFFFF',
) => ({
  primary: pickReadableColor({
    background: themeColors.buttonBackground || themeColors.primary,
    candidates: [themeColors.buttonText, themeColors.textInverse, themeColors.buttonIcon],
    minRatio: 3,
    readVariable,
  }),
  secondary: pickReadableColor({
    background: themeColors.buttonBackgroundSecondary,
    candidates: [themeColors.buttonTextSecondary, themeColors.buttonIconSecondary],
    minRatio: 3,
    readVariable,
  }),
  helpAccent: pickReadableColor({
    background: helpCardBackground || '#FFFFFF',
    candidates: [themeColors.buttonIcon, themeColors.buttonBackground, themeColors.primary],
    minRatio: 3,
    readVariable,
  }),
});
