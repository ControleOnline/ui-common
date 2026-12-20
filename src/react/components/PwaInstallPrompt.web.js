/*
 * Install offer of the web app (ui-common issue 244). Every front is a PWA: this
 * banner is the visible affordance Chrome/Android and Windows need (the
 * captured beforeinstallprompt) and the guidance iOS needs (it has no install
 * prompt event; installation is Share > Add to Home Screen).
 *
 * It also guarantees the installability plumbing from the shared runtime, so
 * a front does not depend on the host app remembering it:
 * - <link rel="manifest"> for this domain, with explicit CORS mode, plus
 *   theme-color, apple-touch-icon and the iOS title from the manifest;
 * - registration of the single service worker shared with web push.
 * A manifest that fails the checklist is logged with its issue codes instead
 * of failing silently on the user's phone.
 *
 * POS/PPC terminals keep the browser-menu install path only: capturing the
 * prompt or overlaying a banner on a checkout/kiosk screen would disturb the
 * operation. Already-installed (standalone) sessions never see the banner.
 */
import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {env as APP_ENV} from '@env';
import {
  createPwaInstallCapture,
  dismissPwaInstall,
  ensurePwaHead,
  isIosDevice,
  isStandaloneDisplay,
  manifestUrlFor,
  pwaInstallDismissed,
  pwaInstallMode,
  pwaManifestIssues,
  registerPwaServiceWorker,
} from '@controleonline/ui-common/src/react/utils/pwaInstall';

const TERMINAL_APPS = ['POS', 'PPC'];
const translate = key => global.t?.t('pwa', 'label', key) || '';

const largestIconSrc = manifest => {
  const icons = Array.isArray(manifest?.icons) ? manifest.icons : [];
  const area = icon => {
    const sizes = String(icon?.sizes || '').split(/\s+/).map(size => size.split('x').map(Number));
    return Math.max(0, ...sizes.map(([width, height]) => (width || 0) * (height || 0)));
  };
  return icons.reduce((best, icon) => (!best || area(icon) > area(best) ? icon : best), null)?.src || '';
};

const PwaInstallPrompt = ({appType = '', colors}) => {
  const terminalApp = TERMINAL_APPS.includes(String(appType).trim().toUpperCase());
  const captureRef = useRef(null);
  const [mode, setMode] = useState('unavailable');
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
    if (!/^https?:$/.test(String(window.location?.protocol || ''))) return undefined;

    const standalone = isStandaloneDisplay({
      matchMedia: window.matchMedia?.bind(window),
      navigatorStandalone: window.navigator?.standalone,
    });
    const ios = isIosDevice({
      userAgent: window.navigator?.userAgent,
      platform: window.navigator?.platform,
      maxTouchPoints: window.navigator?.maxTouchPoints,
    });
    setDismissed(pwaInstallDismissed(window.localStorage));

    // Manifest link first: Chrome only evaluates installability for a page
    // that links a manifest, and the link must exist before the engagement
    // heuristics can fire beforeinstallprompt.
    const manifestUrl = manifestUrlFor(APP_ENV?.API_ENTRYPOINT, window.location.host);
    if (manifestUrl) {
      ensurePwaHead(document, {manifestUrl});
      fetch(manifestUrl, {credentials: 'omit'})
        .then(response => (response.ok ? response.json() : null))
        .then(manifest => {
          if (!manifest) {
            console.warn('[pwa] manifest unavailable for', window.location.host);
            return;
          }
          ensurePwaHead(document, {
            manifestUrl,
            themeColor: manifest.theme_color,
            touchIcon: largestIconSrc(manifest),
            title: manifest.short_name || manifest.name,
          });
          const issues = pwaManifestIssues(manifest, window.location.origin);
          if (issues.length) {
            console.warn('[pwa] manifest installability issues', issues);
          }
        })
        .catch(() => {});
    }
    if (window.isSecureContext) {
      registerPwaServiceWorker(window.navigator);
    }

    if (terminalApp || standalone) {
      setMode(pwaInstallMode({standalone, ios}));
      return undefined;
    }
    const capture = createPwaInstallCapture(window);
    captureRef.current = capture;
    const unsubscribe = capture.subscribe(state => {
      setMode(pwaInstallMode({standalone, ios, hasDeferredPrompt: state.hasDeferredPrompt}));
    });
    setMode(pwaInstallMode({standalone, ios}));
    return () => {
      unsubscribe();
      capture.dispose();
      captureRef.current = null;
    };
  }, [terminalApp]);

  if (terminalApp || dismissed || (mode !== 'prompt' && mode !== 'ios-manual')) {
    return null;
  }

  const dismiss = () => {
    dismissPwaInstall(window.localStorage);
    setDismissed(true);
  };
  const install = async () => {
    const outcome = await captureRef.current?.promptInstall();
    if (outcome === 'accepted') setMode('installed');
    else dismiss();
  };

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors?.background,
          borderColor: colors?.border || colors?.primary,
        },
      ]}>
      <Text style={[styles.message, {color: colors?.text}]}>
        {mode === 'prompt'
          ? translate('install_this_app_on_your_device')
          : translate('tap_share_then_add_to_home_screen_to_install')}
      </Text>
      {mode === 'prompt' && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={install}
          style={[styles.installButton, {backgroundColor: colors?.primary}]}>
          <Text style={[styles.installLabel, {color: colors?.onPrimary || colors?.background}]}>
            {translate('install_app')}
          </Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity accessibilityRole="button" onPress={dismiss} style={styles.dismissButton}>
        <Text style={[styles.dismissLabel, {color: colors?.textSecondary || colors?.text}]}>
          {translate('not_now')}
        </Text>
      </TouchableOpacity>
    </View>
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
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  message: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
  installButton: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  installLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  dismissButton: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  dismissLabel: {
    fontSize: 14,
  },
});

export default PwaInstallPrompt;
