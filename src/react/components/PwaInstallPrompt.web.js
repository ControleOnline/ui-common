/*
 * Install, notification, update and offline notices of the web app (ui-common issue 244,
 * app-community#2107, accepted Design/UX prototype). Every front is a PWA.
 *
 * Journey (one bottom banner at a time, never blocking the screen, never on the login screen):
 * 1. "Nova versão disponível" + "Atualizar": the waiting worker / new bundle is applied only on the
 *    tap (window.coPwa from app-community src/web/pwa.js); the app never reloads by itself.
 * 2. Install offer after login: Chromium/desktop get the own "Instalar app" button from the captured
 *    beforeinstallprompt; iPhone gets the Share → Add to Home Screen steps (other iPhone browsers are
 *    told to open Safari).
 * 3. Notification offer ("Receber avisos neste aparelho?"), only in the apps that register web push.
 *    The system prompt opens only from the "Ativar avisos" tap; on iPhone only inside the Home Screen
 *    app; a browser block is respected (never asked again).
 * "Agora não" is permanent per domain and app mode (localStorage); Notificações → App e avisos
 * (PwaAppSettingsSection) turns both back on. A top strip tells when the connection is gone.
 *
 * It also keeps the installability plumbing of #244: the tenant manifest link for this domain (with
 * explicit CORS mode), theme-color/apple-touch-icon/iOS title, and the single shared service worker.
 * POS/PPC terminals keep the browser-menu install path only and get no banners.
 */
import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {env as APP_ENV} from '@env';
import {useStore} from '@store';
import {
  dismissPwaInstall,
  dismissPwaPush,
  ensurePwaHead,
  manifestUrlFor,
  pwaInstallDismissed,
  pwaInstallMode,
  pwaManifestIssues,
  pwaPushDismissed,
  pwaPushMode,
  registerPwaServiceWorker,
} from '@controleonline/ui-common/src/react/utils/pwaInstall';
import {
  PUSH_ALERT_APPS,
  installCapture,
  pushPermission,
  pushSupported,
  pwaEnvironment,
  pwaUpdates,
  requestPushPermission,
} from '@controleonline/ui-common/src/react/utils/pwaRuntime';
import {pwaText} from '@controleonline/ui-common/src/react/utils/pwaTexts';

const TERMINAL_APPS = ['POS', 'PPC'];
const CONFIRMATION_MS = 6000;
const BACK_ONLINE_MS = 3000;

const largestIconSrc = manifest => {
  const icons = Array.isArray(manifest?.icons) ? manifest.icons : [];
  const area = icon => {
    const sizes = String(icon?.sizes || '').split(/\s+/).map(size => size.split('x').map(Number));
    return Math.max(0, ...sizes.map(([width, height]) => (width || 0) * (height || 0)));
  };
  return icons.reduce((best, icon) => (!best || area(icon) > area(best) ? icon : best), null)?.src || '';
};

const isHttpPage = () =>
  typeof window !== 'undefined'
  && typeof document !== 'undefined'
  && /^https?:$/.test(String(window.location?.protocol || ''));

/** Tenant manifest of this domain in the head (#244); the static manifest stays when the API has none. */
const usePwaHead = () => {
  useEffect(() => {
    if (!isHttpPage()) return;
    const manifestUrl = manifestUrlFor(APP_ENV?.API_ENTRYPOINT, window.location.host);
    if (manifestUrl) {
      fetch(manifestUrl, {credentials: 'omit'})
        .then(response => (response.ok ? response.json() : null))
        .then(manifest => {
          if (!manifest?.name) return;
          ensurePwaHead(document, {
            manifestUrl,
            themeColor: manifest.theme_color,
            touchIcon: largestIconSrc(manifest),
            title: manifest.short_name || manifest.name,
          });
          const issues = pwaManifestIssues(manifest, window.location.origin);
          if (issues.length) console.warn('[pwa] manifest installability issues', issues);
        })
        .catch(() => {});
    }
    if (window.isSecureContext) registerPwaServiceWorker(window.navigator);
  }, []);
};

/** Update/offline state published by the app (window.coPwa), with a navigator.onLine fallback. */
const usePwaStatus = () => {
  const [status, setStatus] = useState(() => ({
    updateAvailable: false,
    updating: false,
    online: typeof navigator === 'undefined' || navigator.onLine !== false,
    ...(pwaUpdates()?.getState?.() || {}),
  }));
  useEffect(() => {
    if (!isHttpPage()) return undefined;
    const updates = pwaUpdates();
    if (updates?.subscribe) {
      setStatus(current => ({...current, ...updates.getState()}));
      return updates.subscribe(next => setStatus(current => ({...current, ...next})));
    }
    const online = () => setStatus(current => ({...current, online: true}));
    const offline = () => setStatus(current => ({...current, online: false}));
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);
  return status;
};

const PwaInstallPrompt = ({appType = '', colors}) => {
  // Read here, not passed by DefaultProvider.web.js: that file is overlaid by app-side theme patches.
  const isLogged = !!useStore('auth')?.getters?.isLogged;
  const normalizedApp = String(appType).trim().toUpperCase();
  const terminalApp = TERMINAL_APPS.includes(normalizedApp);
  const pushApp = PUSH_ALERT_APPS.includes(normalizedApp);
  const scopeRef = useRef({host: '', appType: normalizedApp});
  const [env, setEnv] = useState({ios: false, iosNonSafari: false, standalone: false});
  const [installMode, setInstallMode] = useState('unavailable');
  const [installDismissed, setInstallDismissed] = useState(true);
  const [pushDismissed, setPushDismissed] = useState(true);
  const [permission, setPermission] = useState('unsupported');
  const [pushState, setPushState] = useState('idle'); // idle | enabling | error
  const [iosSteps, setIosSteps] = useState(false);
  const [hiddenThisSession, setHiddenThisSession] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [backOnline, setBackOnline] = useState(false);
  const status = usePwaStatus();
  const wasOffline = useRef(false);

  usePwaHead();

  useEffect(() => {
    if (!isHttpPage()) return undefined;
    const scope = {host: window.location.host, appType: normalizedApp};
    scopeRef.current = scope;
    const environment = pwaEnvironment();
    setEnv(environment);
    setInstallDismissed(pwaInstallDismissed(window.localStorage, scope));
    setPushDismissed(pwaPushDismissed(window.localStorage, scope));
    setPermission(pushPermission());
    if (terminalApp || environment.standalone) {
      setInstallMode(pwaInstallMode({standalone: environment.standalone, ios: environment.ios}));
      return undefined;
    }
    const capture = installCapture();
    const sync = state => setInstallMode(pwaInstallMode({...environment, hasDeferredPrompt: !!state?.hasDeferredPrompt}));
    sync(capture?.getState?.());
    const unsubscribe = capture?.subscribe?.(state => {
      if (state?.installed) setInstallMode('installed');
      else sync(state);
    });
    return () => unsubscribe?.();
  }, [terminalApp, normalizedApp]);

  useEffect(() => {
    if (!status.online) wasOffline.current = true;
    if (!status.online || !wasOffline.current) return undefined;
    wasOffline.current = false;
    setBackOnline(true);
    const timer = setTimeout(() => setBackOnline(false), BACK_ONLINE_MS);
    return () => clearTimeout(timer);
  }, [status.online]);

  useEffect(() => {
    if (!confirmation) return undefined;
    const timer = setTimeout(() => setConfirmation(false), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [confirmation]);

  // Esc closes the current banner for this visit only; the permanent refusal is "Agora não".
  useEffect(() => {
    if (typeof document === 'undefined' || !document.addEventListener) return undefined;
    const onKey = event => {
      if (event?.key === 'Escape') setHiddenThisSession(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (terminalApp) return null;

  const pushMode = pwaPushMode({supported: pushSupported(), permission, ios: env.ios, standalone: env.standalone});
  const canOfferInstall =
    isLogged
    && !installDismissed
    && (installMode === 'prompt' || installMode === 'ios-manual');
  const canOfferPush = isLogged && pushApp && !pushDismissed && pushMode === 'offer';

  const refuse = offer => {
    if (offer === 'install') {
      dismissPwaInstall(window.localStorage, scopeRef.current);
      setInstallDismissed(true);
    } else {
      dismissPwaPush(window.localStorage, scopeRef.current);
      setPushDismissed(true);
    }
    setConfirmation(true);
  };

  const install = async () => {
    const outcome = await installCapture()?.promptInstall?.();
    if (outcome === 'accepted') setInstallMode('installed');
    else refuse('install');
  };

  const enablePush = async () => {
    setPushState('enabling');
    const result = await requestPushPermission();
    setPermission(pushPermission());
    setPushState(result === 'error' ? 'error' : 'idle');
    // A closed prompt ("default") is not a refusal: the offer simply leaves this visit.
    if (result === 'default') setHiddenThisSession(true);
  };

  const palette = {
    background: colors?.background || '#FFFFFF',
    border: colors?.border || colors?.primary || '#D0D5DD',
    text: colors?.text || '#1F2933',
    secondary: colors?.textSecondary || colors?.text || '#52606D',
    primary: colors?.primary || '#00BAB1',
    onPrimary: colors?.onPrimary || '#FFFFFF',
    warning: colors?.warning || '#B54708',
  };

  const primaryButton = (label, onPress, busy = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={[styles.primaryButton, {backgroundColor: palette.primary}, busy && styles.busy]}>
      <Text style={[styles.primaryLabel, {color: palette.onPrimary}]}>{label}</Text>
    </TouchableOpacity>
  );
  const secondaryButton = (label, onPress) => (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.secondaryButton}>
      <Text style={[styles.secondaryLabel, {color: palette.secondary}]}>{label}</Text>
    </TouchableOpacity>
  );
  const banner = (key, title, message, actions, extra = null) => (
    <View
      key={key}
      accessibilityRole="alert"
      style={[styles.banner, {backgroundColor: palette.background, borderColor: palette.border}]}>
      <View style={styles.copy}>
        <Text style={[styles.title, {color: palette.text}]}>{title}</Text>
        {!!message && <Text style={[styles.message, {color: palette.secondary}]}>{message}</Text>}
        {extra}
      </View>
      <View style={styles.actions}>{actions}</View>
    </View>
  );

  let bottom = null;
  if (status.updateAvailable) {
    bottom = banner(
      'update',
      pwaText('update_title'),
      '',
      primaryButton(status.updating ? pwaText('updating') : pwaText('update_action'), () => pwaUpdates()?.applyUpdate?.(), status.updating),
    );
  } else if (hiddenThisSession) {
    bottom = null;
  } else if (canOfferInstall && env.iosNonSafari) {
    bottom = banner('install', pwaText('install_title'), pwaText('ios_open_in_safari'), secondaryButton(pwaText('not_now'), () => refuse('install')));
  } else if (canOfferInstall && installMode === 'ios-manual') {
    const steps = iosSteps ? (
      <View style={styles.steps}>
        {['ios_step_share', 'ios_step_add', 'ios_step_confirm'].map((step, index) => (
          <Text key={step} style={[styles.message, {color: palette.text}]}>{`${index + 1}. ${pwaText(step)}`}</Text>
        ))}
      </View>
    ) : null;
    bottom = banner(
      'install',
      pwaText('install_title'),
      pwaText('install_message'),
      <>
        {!iosSteps && primaryButton(pwaText('ios_how_to'), () => setIosSteps(true))}
        {secondaryButton(pwaText('not_now'), () => refuse('install'))}
      </>,
      steps,
    );
  } else if (canOfferInstall) {
    bottom = banner(
      'install',
      pwaText('install_title'),
      pwaText('install_message'),
      <>
        {primaryButton(pwaText('install_app'), install)}
        {secondaryButton(pwaText('not_now'), () => refuse('install'))}
      </>,
    );
  } else if (canOfferPush) {
    const error = pushState === 'error';
    bottom = banner(
      'push',
      pwaText('push_title'),
      error ? pwaText('push_error') : pwaText('push_message'),
      <>
        {primaryButton(
          pushState === 'enabling' ? pwaText('push_enabling') : pwaText(error ? 'try_again' : 'push_enable'),
          enablePush,
          pushState === 'enabling',
        )}
        {secondaryButton(pwaText('not_now'), () => refuse('push'))}
      </>,
    );
  } else if (confirmation) {
    bottom = banner('confirmation', pwaText('not_now_confirmation'), '', secondaryButton(pwaText('close'), () => setConfirmation(false)));
  }

  const strip = !status.online
    ? pwaText('offline')
    : backOnline
      ? pwaText('back_online')
      : '';

  return (
    <>
      {!!strip && (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.strip, {backgroundColor: status.online ? palette.primary : palette.warning}]}>
          {/* Dark text on the warning tone: theme warnings are light yellows (4.5:1 contrast). */}
          <Text style={[styles.stripText, {color: status.online ? palette.onPrimary : '#1F2933'}]}>{strip}</Text>
        </View>
      )}
      {bottom}
    </>
  );
};

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    width: '92%',
    maxWidth: 560,
    zIndex: 9999,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  copy: {
    flex: 1,
    minWidth: 200,
    gap: 4,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  message: {
    fontSize: 14,
    lineHeight: 19,
  },
  steps: {
    marginTop: 4,
    gap: 4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 8,
    paddingHorizontal: 16,
  },
  primaryLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  secondaryLabel: {
    fontSize: 14,
  },
  busy: {
    opacity: 0.7,
  },
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
  },
  stripText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
});

export default PwaInstallPrompt;
