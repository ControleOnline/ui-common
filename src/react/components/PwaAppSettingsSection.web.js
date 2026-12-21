/*
 * Notificações → "App e avisos" (app-community#2107, accepted Design/UX prototype). Where the person
 * turns the install and notification offers back on after "Agora não", at any time:
 * - App neste aparelho: Instalado / Não instalado, with "Instalar app" (Chromium prompt) or the
 *   iPhone steps;
 * - Avisos neste aparelho: Ativo / Não ativado / Bloqueado no navegador / Sem suporte / Precisa
 *   instalar (iPhone). "Ativar avisos" opens the system prompt from this tap; a browser block is never
 *   re-asked, only explained ("Como liberar") with the path of the detected system and browser
 *   (ui-common#267). The tap runs the same activation as Notificações → Este aparelho, which saves
 *   the push token right away.
 * Uses the styles of the host page (NotificationsPage) so the section reads like the rest of it.
 */
import React, {useEffect, useState} from 'react';
import {Text, TouchableOpacity, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {app_type} from '@appType';
import {
  pwaInstallMode,
  pwaPushMode,
  resetPwaOffer,
} from '@controleonline/ui-common/src/react/utils/pwaInstall';
import {
  installCapture,
  pushPermission,
  pushSupported,
  pwaEnvironment,
} from '@controleonline/ui-common/src/react/utils/pwaRuntime';
import {pwaText, translateText} from '@controleonline/ui-common/src/react/utils/pwaTexts';
import {
  activateThisDevicePush,
  readDevicePushEnvironment,
} from '@controleonline/ui-common/src/react/utils/devicePushActivation';
import IosInstallSteps from '@controleonline/ui-common/src/react/components/IosInstallSteps';

const PUSH_STATE_TEXT = {
  active: 'state_push_active',
  offer: 'state_push_off',
  blocked: 'state_push_blocked',
  unsupported: 'state_push_unsupported',
  'needs-install': 'state_push_needs_install',
};

const PwaAppSettingsSection = ({styles, colors}) => {
  const [env, setEnv] = useState({ios: false, iosNonSafari: false, standalone: false});
  const [installMode, setInstallMode] = useState('unavailable');
  const [permission, setPermission] = useState('unsupported');
  const [busy, setBusy] = useState(false);
  const [allowSteps, setAllowSteps] = useState([]);
  const [pushError, setPushError] = useState(false);
  const [help, setHelp] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const environment = pwaEnvironment();
    setEnv(environment);
    setPermission(pushPermission());
    setAllowSteps(readDevicePushEnvironment().steps || []);
    const capture = installCapture();
    const sync = state => setInstallMode(
      state?.installed ? 'installed' : pwaInstallMode({...environment, hasDeferredPrompt: !!state?.hasDeferredPrompt}),
    );
    sync(capture?.getState?.());
    return capture?.subscribe?.(sync);
  }, []);

  if (typeof window === 'undefined') return null;
  const scope = {host: window.location.host, appType: String(app_type || '').toUpperCase()};
  const pushMode = pwaPushMode({supported: pushSupported(), permission, ios: env.ios, standalone: env.standalone});
  const installed = installMode === 'installed';

  const install = async () => {
    resetPwaOffer(window.localStorage, 'install', scope);
    if (installMode === 'prompt') {
      const outcome = await installCapture()?.promptInstall?.();
      if (outcome === 'accepted') setInstallMode('installed');
      return;
    }
    setHelp(env.iosNonSafari ? 'ios_open_in_safari' : 'ios');
  };

  const enablePush = async () => {
    resetPwaOffer(window.localStorage, 'push', scope);
    setBusy(true);
    setPushError(false);
    let result = 'error';
    try {
      result = await activateThisDevicePush();
    } catch {
      result = 'error';
    }
    setBusy(false);
    setPermission(pushPermission());
    setPushError(result === 'error');
    if (result === 'blocked') setHelp('allow');
  };

  const action = (label, onPress, icon, disabled = false) => (
    <TouchableOpacity
      style={[styles.testButton, disabled && styles.testButtonDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Icon name={icon} size={16} color={colors.primary} />
      <Text style={styles.testButtonText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionIconWrap}>
          <Icon name="get-app" size={20} color={colors.primary} />
        </View>
        <View style={styles.sectionHeaderCopy}>
          <Text style={styles.sectionTitle}>{pwaText('settings_title')}</Text>
          <Text style={styles.sectionDescription}>{pwaText('settings_description')}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.toggleRow}>
          <View style={styles.toggleCopy}>
            <Text style={styles.toggleLabel}>{pwaText('settings_app')}</Text>
            <Text style={styles.toggleHint}>{pwaText(installed ? 'state_installed' : 'state_not_installed')}</Text>
          </View>
        </View>
        {!installed && (installMode === 'prompt' || env.ios) && (
          <View style={styles.testRow}>{action(pwaText('install_app'), install, 'download')}</View>
        )}
        {help === 'ios' && <IosInstallSteps textStyle={styles.toggleHint} iconColor={colors.primary} />}
        {help === 'ios_open_in_safari' && <Text style={styles.toggleHint}>{pwaText('ios_open_in_safari')}</Text>}

        <View style={styles.toggleRow}>
          <View style={styles.toggleCopy}>
            <Text style={styles.toggleLabel}>{pwaText('settings_push')}</Text>
            <Text style={styles.toggleHint}>
              {pushError ? pwaText('push_error') : pwaText(PUSH_STATE_TEXT[pushMode])}
            </Text>
          </View>
        </View>
        <View style={styles.testRow}>
          {pushMode === 'offer' && action(
            busy ? pwaText('push_enabling') : pwaText(pushError ? 'try_again' : 'push_enable'),
            enablePush,
            'notifications-active',
            busy,
          )}
          {pushMode === 'blocked' && action(pwaText('how_to_allow'), () => setHelp('allow'), 'help-outline')}
        </View>
        {help === 'allow' && (
          <View>
            {(allowSteps.length ? allowSteps : [pwaText('how_to_allow_help')]).map(step => (
              <Text key={step} style={styles.toggleHint}>{translateText(step)}</Text>
            ))}
          </View>
        )}
      </View>
    </View>
  );
};

export default PwaAppSettingsSection;
