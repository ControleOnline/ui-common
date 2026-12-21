/*
 * Notificações → "Este aparelho" (ui-common#243, ui-common#267): whether this device gets push in the
 * person's name and, when it doesn't, why and what to do:
 * - askable / unregistered: "Ativar notificações" shows the system prompt (when it can) and saves
 *   the token at once (PUT /notifications/push-token), without reopening the app;
 * - blocked: Android gets "Abrir ajustes" (the app's notification screen); web gets the path of the
 *   detected system/browser;
 * - needs-install: iPhone outside the Home Screen app gets the install steps;
 * - unsupported: says so.
 * Coming back to the app (AppState active, also after the system settings) checks again and
 * registers when the permission was turned on. Uses the styles of NotificationsPage.
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, Platform, Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {loadDevicePushStatus} from '@controleonline/ui-common/src/react/utils/notificationTest';
import {
  activateThisDevicePush,
  openNotificationSettings,
  readDevicePushEnvironment,
  readDevicePushState,
} from '@controleonline/ui-common/src/react/utils/devicePushActivation';
import {PUSH_STATE_REASONS, registerPushNow} from '@controleonline/ui-common/src/react/utils/pushPermissionFlow';
import {pwaText, translateText} from '@controleonline/ui-common/src/react/utils/pwaTexts';
import IosInstallSteps from '@controleonline/ui-common/src/react/components/IosInstallSteps';

const STATE_TEXT = {
  ...PUSH_STATE_REASONS,
  unknown: 'Não foi possível conferir o registro de push deste aparelho.',
  loading: 'Conferindo o registro de push deste aparelho…',
};

const NEEDS_ACTIVATION = ['askable', 'unregistered'];

/** Local permission state + server registration → what the block shows. */
const displayStateOf = (localState, serverState) => {
  if (localState !== 'registered' && localState !== 'unregistered') return localState;
  if (serverState === 'registered') return 'registered';
  return serverState === 'unknown' ? 'unknown' : 'unregistered';
};

export default function DevicePushSection({
  device,
  styles,
  colors,
  refreshKey = 0,
  testing = false,
  testDisabled = false,
  onTest,
  children,
}) {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [environment] = useState(() => readDevicePushEnvironment());
  const stateRef = useRef(state);
  stateRef.current = state;

  const refresh = useCallback(async () => {
    const server = await loadDevicePushStatus(device);
    const local = await readDevicePushState({registered: server.state === 'registered'});
    setState(displayStateOf(local, server.state));
    return local;
  }, [device]);

  useEffect(() => {
    refresh();
  }, [refresh, refreshKey]);

  // Back from the system settings (or another tab on the web): a permission turned on there is
  // registered right away and the block follows.
  useEffect(() => {
    if (typeof AppState?.addEventListener !== 'function') return undefined;
    const subscription = AppState.addEventListener('change', async nextState => {
      if (nextState !== 'active') return;
      const before = stateRef.current;
      const local = await readDevicePushState();
      if (local === 'unregistered' && before !== 'registered') await registerPushNow();
      refresh();
    });
    return () => subscription?.remove?.();
  }, [refresh]);

  const activate = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await activateThisDevicePush();
      if (result === 'registered' || result === 'unregistered') await refresh();
      else setState(result);
    } finally {
      setBusy(false);
    }
  }, [busy, refresh]);

  const button = (label, onPress, icon, {disabled = false, loading = false} = {}) => (
    <TouchableOpacity
      style={[styles.testButton, disabled && styles.testButtonDisabled]}
      onPress={onPress}
      activeOpacity={0.85}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}>
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Icon name={icon} size={16} color={colors.primary} />
      )}
      <Text style={styles.testButtonText}>{label}</Text>
    </TouchableOpacity>
  );

  const nativeBlocked = state === 'blocked' && Platform.OS !== 'web';
  const webBlocked = state === 'blocked' && Platform.OS === 'web';

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionIconWrap}>
          <Icon
            name={state === 'blocked' ? 'notifications-off' : 'smartphone'}
            size={20}
            color={colors.primary}
          />
        </View>
        <View style={styles.sectionHeaderCopy}>
          <Text style={styles.sectionTitle}>Este aparelho</Text>
          <Text style={styles.sectionDescription}>{translateText(STATE_TEXT[state] || STATE_TEXT.unknown)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        {webBlocked && (
          <View>
            {environment.steps.map(step => (
              <Text key={step} style={styles.toggleHint}>{translateText(step)}</Text>
            ))}
          </View>
        )}
        {state === 'needs-install' && (
          environment.iosNonSafari ? (
            <Text style={styles.toggleHint}>{pwaText('ios_open_in_safari')}</Text>
          ) : (
            <IosInstallSteps textStyle={styles.toggleHint} iconColor={colors.primary} withOpenStep />
          )
        )}

        <View style={styles.testRow}>
          {NEEDS_ACTIVATION.includes(state) &&
            button('Ativar notificações', activate, 'notifications-active', {disabled: busy, loading: busy})}
          {nativeBlocked && button('Abrir ajustes', () => openNotificationSettings(), 'settings')}
          {webBlocked && button('Conferir de novo', refresh, 'refresh')}
          {button('Testar neste aparelho', onTest, 'notifications-active', {
            disabled: testDisabled,
            loading: testing,
          })}
          {children}
        </View>
      </View>
    </View>
  );
}
