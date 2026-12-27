import React, {useMemo} from 'react';
import {Pressable, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import {useStore} from '@store';
import {resolveThemePalette} from '@controleonline/ui-layout/src/styles/branding';
import {colors} from '@controleonline/ui-layout/src/styles/colors';
import {getOnButtonColor} from '../utils/readableColor';

/**
 * Error barrier of a screen (ui-common#334). On Android a render error that nobody catches closes
 * the whole app (release build). Around a screen, the error shows a notice instead and the rest of
 * the app keeps working. Texts in pt-BR through the translation store (`common / screen_error`).
 *
 * Design/UX (ui-common#334, prototype accepted): theme tokens only (readable in the dark theme),
 * alert icon, "Voltar" as the filled primary action, never a dead end (no previous screen →
 * "Ir para Dispositivos"), and "Tentar de novo" that resets the barrier and remounts the screen.
 */
const FALLBACK_TEXTS = {
  title: 'Não foi possível abrir esta tela',
  message: 'Algo nos dados deste item impediu a tela de abrir. Volte e tente de novo; se continuar, avise o suporte.',
  back: 'Voltar',
  go_devices: 'Ir para Dispositivos',
  retry: 'Tentar de novo',
};

const squash = value => String(value ?? '').replace(/[\s_-]+/g, '').toLowerCase();

export const screenErrorText = key => {
  const fallback = FALLBACK_TEXTS[key] || key;
  let value = '';
  try {
    value = global.t?.t?.('common', 'screen_error', key);
  } catch {
    value = '';
  }
  if (!value || squash(value) === squash(key)) return fallback;
  return value;
};

/**
 * Palette of the notice: same resolution as the device screens (theme store + company colors over
 * the base colors). Any failure falls back to the base colors, so the notice itself never throws.
 */
export const resolveNoticePalette = (themeColors = {}, companyColors = {}) => {
  let palette = colors;
  try {
    palette = resolveThemePalette({...(themeColors || {}), ...(companyColors || {})}, colors) || colors;
  } catch {
    palette = colors;
  }
  return {
    background: palette.background,
    card: palette.cardBg || palette.surface || palette.background,
    cardBorder: palette.cardBorder || palette.border,
    title: palette.text,
    message: palette.textSecondary || palette.text,
    icon: palette.warning,
    primary: palette.primary,
    onPrimary: getOnButtonColor(palette, undefined, palette.primary),
    link: palette.primary,
  };
};

const useNoticePalette = () => {
  const themeStore = useStore('theme');
  const peopleStore = useStore('people');
  const themeColors = themeStore?.getters?.colors;
  const currentCompany = peopleStore?.getters?.currentCompany;
  return useMemo(
    () => resolveNoticePalette(themeColors, currentCompany?.theme?.colors),
    [themeColors, currentCompany?.id],
  );
};

/** Notice shown by the barrier. Primary action: back when possible, otherwise the exit route. */
export const ScreenErrorNotice = ({onBack, onExit, exitLabelKey = 'go_devices', onRetry}) => {
  const palette = useNoticePalette();
  const primaryAction = onBack
    ? {label: screenErrorText('back'), onPress: onBack}
    : onExit
      ? {label: screenErrorText(exitLabelKey), onPress: onExit}
      : null;

  return (
    <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: palette.background}}>
      <View
        accessibilityRole="alert"
        style={{
          width: '100%',
          maxWidth: 440,
          alignItems: 'center',
          gap: 12,
          padding: 24,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.cardBorder,
          backgroundColor: palette.card,
        }}>
        <Icon name="alert-triangle" size={36} color={palette.icon} />
        <Text style={{fontSize: 18, fontWeight: '700', textAlign: 'center', color: palette.title}}>
          {screenErrorText('title')}
        </Text>
        <Text style={{fontSize: 14, lineHeight: 20, textAlign: 'center', color: palette.message}}>
          {screenErrorText('message')}
        </Text>
        {primaryAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={primaryAction.onPress}
            style={{
              alignSelf: 'stretch',
              minHeight: 44,
              marginTop: 4,
              paddingHorizontal: 20,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8,
              backgroundColor: palette.primary,
            }}>
            <Text style={{fontSize: 15, fontWeight: '700', color: palette.onPrimary}}>{primaryAction.label}</Text>
          </Pressable>
        ) : null}
        {onRetry ? (
          <Pressable
            accessibilityRole="button"
            onPress={onRetry}
            style={{minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center'}}>
            <Text style={{fontSize: 14, fontWeight: '600', color: palette.link, textDecorationLine: 'underline'}}>
              {screenErrorText('retry')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

export class ScreenErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {error: null};
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return {error: error || new Error('screen_error')};
  }

  componentDidCatch(error, info) {
    // Kept in the device log for support; never rethrown.
    console.warn('ScreenErrorBoundary', this.props.name || '', error?.message || error, info?.componentStack || '');
  }

  // Clearing the error remounts the children: enough for a transient failure (slow API, race).
  retry() {
    this.setState({error: null});
  }

  render() {
    if (!this.state.error) return this.props.children;
    const {onBack, onExit, exitLabelKey} = this.props;
    return <ScreenErrorNotice onBack={onBack} onExit={onExit} exitLabelKey={exitLabelKey} onRetry={this.retry} />;
  }
}

/**
 * Wraps a navigation screen. "Voltar" goes back in the stack; without a previous screen (direct
 * link, browser reload) the notice offers `exitRoute` instead, so it is never a dead end.
 */
export const withScreenErrorBoundary = (Screen, name = '', {exitRoute = 'DevicesIndex', exitLabelKey = 'go_devices'} = {}) => {
  const Wrapped = props => {
    const navigation = useNavigation();
    const onBack = navigation?.canGoBack?.() ? () => navigation.goBack() : null;
    const onExit = exitRoute && navigation?.navigate ? () => navigation.navigate(exitRoute) : null;
    return (
      <ScreenErrorBoundary
        name={name || Screen.displayName || Screen.name}
        onBack={onBack}
        onExit={onExit}
        exitLabelKey={exitLabelKey}>
        <Screen {...props} />
      </ScreenErrorBoundary>
    );
  };
  Wrapped.displayName = `WithScreenErrorBoundary(${name || Screen.displayName || Screen.name || 'Screen'})`;
  return Wrapped;
};

export default ScreenErrorBoundary;
