import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';

/**
 * Error barrier of a screen (ui-common#334). On Android a render error that nobody catches closes
 * the whole app (release build). Around a screen, the error shows a notice with "Voltar" instead and
 * the rest of the app keeps working. Texts in pt-BR through the translation store when available.
 */
const FALLBACK_TEXTS = {
  title: 'Não foi possível abrir esta tela',
  message: 'Algo nos dados deste item impediu a tela de abrir. Volte e tente de novo; se continuar, avise o suporte.',
  back: 'Voltar',
};

const squash = value => String(value ?? '').replace(/[\s_-]+/g, '').toLowerCase();

export const screenErrorText = key => {
  const fallback = FALLBACK_TEXTS[key] || key;
  const value = global.t?.t?.('common', 'screen_error', key);
  if (!value || squash(value) === squash(key)) return fallback;
  return value;
};

export class ScreenErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {error: null};
  }

  static getDerivedStateFromError(error) {
    return {error: error || new Error('screen_error')};
  }

  componentDidCatch(error, info) {
    // Kept in the device log for support; never rethrown.
    console.warn('ScreenErrorBoundary', this.props.name || '', error?.message || error, info?.componentStack || '');
  }

  render() {
    if (!this.state.error) return this.props.children;
    const {onBack} = this.props;
    return (
      <View accessibilityRole="alert" style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12}}>
        <Text style={{fontSize: 18, fontWeight: '700', textAlign: 'center'}}>{screenErrorText('title')}</Text>
        <Text style={{fontSize: 14, textAlign: 'center', maxWidth: 420}}>{screenErrorText('message')}</Text>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            onPress={onBack}
            style={{minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 8, borderWidth: 1}}>
            <Text style={{fontSize: 15, fontWeight: '700'}}>{screenErrorText('back')}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
}

/** Wraps a navigation screen: the notice's "Voltar" goes back in the stack. */
export const withScreenErrorBoundary = (Screen, name = '') => {
  const Wrapped = props => {
    const navigation = useNavigation();
    const onBack = navigation?.canGoBack?.() ? () => navigation.goBack() : null;
    return (
      <ScreenErrorBoundary name={name || Screen.displayName || Screen.name} onBack={onBack}>
        <Screen {...props} />
      </ScreenErrorBoundary>
    );
  };
  Wrapped.displayName = `WithScreenErrorBoundary(${name || Screen.displayName || Screen.name || 'Screen'})`;
  return Wrapped;
};

export default ScreenErrorBoundary;
