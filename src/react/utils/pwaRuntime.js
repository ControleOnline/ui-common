/*
 * Browser state shared by the install/notification banner and the "App e avisos" settings section
 * (app-community#2107). Web only; every accessor is safe without window (tests, SSR).
 * - One beforeinstallprompt capture for the whole page (the event fires once, early).
 * - The notification permission is requested only from an explicit tap (requestPushPermission) and
 *   the result is broadcast as 'co-push-permission', so ConversationAlertService registers the push
 *   token right away.
 * - window.coPwa (app-community src/web/pwa.js) carries the update/offline state when present.
 */
const {createPwaInstallCapture, isIosDevice, isIosNonSafari, isStandaloneDisplay} = require('./pwaInstall');

const PUSH_PERMISSION_EVENT = 'co-push-permission';
// Apps whose ConversationAlertService registers web push; only they get the notification offer.
const PUSH_ALERT_APPS = ['MANAGER', 'CRM', 'ADMIN'];
const win = () => (typeof window !== 'undefined' ? window : undefined);

let capture = null;
const installCapture = () => {
  if (!capture && win()?.addEventListener) capture = createPwaInstallCapture(win());
  return capture;
};

const pwaEnvironment = () => {
  const nav = win()?.navigator || {};
  return {
    ios: isIosDevice({userAgent: nav.userAgent, platform: nav.platform, maxTouchPoints: nav.maxTouchPoints}),
    iosNonSafari: isIosNonSafari({userAgent: nav.userAgent}),
    standalone: isStandaloneDisplay({matchMedia: win()?.matchMedia?.bind(win()), navigatorStandalone: nav.standalone}),
  };
};

const pushSupported = () => {
  const w = win();
  return !!w && typeof w.Notification !== 'undefined' && !!w.navigator?.serviceWorker && 'PushManager' in w;
};

const pushPermission = () => (pushSupported() ? String(win().Notification.permission || 'default') : 'unsupported');

/** Opens the system prompt; call it only from the user's "Ativar avisos" tap. */
const requestPushPermission = async () => {
  if (!pushSupported()) return 'unsupported';
  let result = 'default';
  try {
    result = String((await win().Notification.requestPermission()) || 'default');
  } catch {
    result = 'error';
  }
  try {
    win().dispatchEvent(new CustomEvent(PUSH_PERMISSION_EVENT, {detail: result}));
  } catch {
    // Old browsers without CustomEvent: the alert service re-reads the permission on next mount.
  }
  return result;
};

const pwaUpdates = () => win()?.coPwa || null;

module.exports = {
  PUSH_ALERT_APPS,
  PUSH_PERMISSION_EVENT,
  installCapture,
  pushPermission,
  pushSupported,
  pwaEnvironment,
  pwaUpdates,
  requestPushPermission,
};
