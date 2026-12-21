/*
 * "Ativar notificações" of this device, bound to the runtime (ui-common#267). The state logic is in
 * pushPermissionFlow.js (pure, unit tested); this file only reads/asks the permission of the
 * platform, opens the system settings and saves the token through the push bridge registrar.
 * - Android (expo-notifications): permission object with canAskAgain; settings open on the app's own
 *   notification screen (ACTION_APP_NOTIFICATION_SETTINGS), or the app details as a fallback.
 * - Web/PWA: Notification.permission; the prompt goes through pwaRuntime.requestPushPermission so
 *   ConversationAlertService hears 'co-push-permission'. iPhone outside the Home Screen app has no
 *   push at all, so it is told to install instead of asking.
 */
import {Linking, Platform} from 'react-native';
import {
  getManagerOrderNotificationPermissions,
  requestManagerOrderNotificationPermissions,
} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {
  pushPermission,
  pushSupported,
  pwaEnvironment,
  requestPushPermission,
} from '@controleonline/ui-common/src/react/utils/pwaRuntime';
import {
  activateDevicePush,
  blockedSettingsSteps,
  detectWebPlatform,
  devicePushState,
  normalizePushPermission,
  registerPushNow,
} from '@controleonline/ui-common/src/react/utils/pushPermissionFlow';

const isWeb = () => Platform.OS === 'web';

/** Name of the Home Screen app (manifest short name set by PwaInstallPrompt), as iOS lists it. */
const homeScreenAppName = () => {
  if (typeof document === 'undefined') return '';
  const meta = document.querySelector?.('meta[name="apple-mobile-web-app-title"]');
  return String(meta?.getAttribute?.('content') || document.title || '').trim();
};

/** Where this runtime stands: support, install need and the settings path for a block. */
export const readDevicePushEnvironment = () => {
  if (!isWeb()) {
    return {native: true, supported: Platform.OS === 'android', needsInstall: false, steps: []};
  }
  const env = pwaEnvironment();
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const {os, browser} = detectWebPlatform({
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints,
  });
  return {
    native: false,
    supported: pushSupported(),
    needsInstall: env.ios && !env.standalone,
    iosNonSafari: env.iosNonSafari,
    steps: blockedSettingsSteps({os, browser, appName: homeScreenAppName(), standalone: env.standalone}),
  };
};

const readPermission = () => (isWeb() ? pushPermission() : getManagerOrderNotificationPermissions());
const requestPermission = () => (isWeb() ? requestPushPermission() : requestManagerOrderNotificationPermissions());

/** State of "Este aparelho" for the server answer of GET /notifications/push-status. */
export const readDevicePushState = async ({registered = false} = {}) => {
  const environment = readDevicePushEnvironment();
  const permission = normalizePushPermission(await readPermission());
  return devicePushState({...environment, ...permission, registered});
};

/** "Ativar notificações" tap: asks when possible and saves the token right away. */
export const activateThisDevicePush = () =>
  activateDevicePush({
    readPermission,
    requestPermission,
    register: registerPushNow,
    environment: readDevicePushEnvironment(),
  });

const ANDROID_APP_NOTIFICATION_SETTINGS = 'android.settings.APP_NOTIFICATION_SETTINGS';
const ANDROID_EXTRA_APP_PACKAGE = 'android.provider.extra.APP_PACKAGE';

/**
 * "Abrir ajustes": the app's own notification screen on Android 8+, else the app details screen.
 * Resolves false where no settings screen can be opened (web: the steps are shown instead).
 */
export const openNotificationSettings = async () => {
  if (Platform.OS !== 'android') return false;
  try {
    // expo-application ships with expo-notifications; its applicationId is the installed package.
    const Application = await import('expo-application').then(module => module?.default || module);
    const appPackage = String(Application?.applicationId || '').trim();
    if (appPackage && typeof Linking.sendIntent === 'function') {
      await Linking.sendIntent(ANDROID_APP_NOTIFICATION_SETTINGS, [
        {key: ANDROID_EXTRA_APP_PACKAGE, value: appPackage},
      ]);
      return true;
    }
  } catch {
    // Old Android or no package: fall back to the app details screen.
  }
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
};
