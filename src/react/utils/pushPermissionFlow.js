/*
 * @agents "Ativar notificações" flow of this device (ui-common#267). Pure logic, no React Native
 * import, so node --test covers it (src/tests/react/utils/pushPermissionFlow.test.js).
 *
 * States of "Este aparelho":
 * - registered:    permission granted and the API has this device's token for the person;
 * - unregistered:  permission granted, token not saved yet (the button registers it now);
 * - askable:       the system prompt can still be shown (web "default", native canAskAgain);
 * - blocked:       the person must allow it in the system settings (web "denied", native
 *                  canAskAgain false, or a request that came back without the permission);
 * - needs-install: iPhone outside the Home Screen app (Safari has no Notification/PushManager);
 * - unsupported:   no notification API in this runtime.
 *
 * On Android 13+ "never asked" and "denied" share the same status, so canAskAgain decides
 * between askable and blocked (expo-notifications getPermissionsAsync).
 * Registration runs through the registrar the push bridge installs (ManagerPushBridge on Android,
 * ConversationAlertService on the web), so a granted permission saves the token right away
 * (PUT /notifications/push-token) without reopening the app.
 */

const normalizeText = value => String(value ?? '').trim();

const PUSH_DEVICE_STATES = ['registered', 'unregistered', 'askable', 'blocked', 'needs-install', 'unsupported'];

/** Browser permission ('default' | 'granted' | 'denied') or expo permission object → permission + canAskAgain. */
const normalizePushPermission = permission => {
  if (permission && typeof permission === 'object') {
    if (permission.granted === true || normalizeText(permission.status) === 'granted') {
      return {permission: 'granted', canAskAgain: true};
    }
    const canAskAgain = permission.canAskAgain !== false;
    return {permission: canAskAgain ? 'default' : 'denied', canAskAgain};
  }
  const value = normalizeText(permission).toLowerCase();
  if (value === 'granted') return {permission: 'granted', canAskAgain: true};
  if (value === 'denied') return {permission: 'denied', canAskAgain: false};
  if (value === 'unsupported') return {permission: 'unsupported', canAskAgain: false};
  return {permission: 'default', canAskAgain: true};
};

/** State of "Este aparelho" (see header). */
const devicePushState = ({
  supported = true,
  permission = 'default',
  canAskAgain = true,
  needsInstall = false,
  registered = false,
} = {}) => {
  if (needsInstall) return 'needs-install';
  if (!supported || permission === 'unsupported') return 'unsupported';
  if (permission === 'granted') return registered ? 'registered' : 'unregistered';
  if (permission === 'denied' || canAskAgain === false) return 'blocked';
  return 'askable';
};

/** Coarse OS/browser of a user agent, enough to pick the settings path. */
const detectWebPlatform = ({userAgent = '', platform = '', maxTouchPoints = 0} = {}) => {
  const ua = normalizeText(userAgent);
  let os = 'other';
  if (/iPad|iPhone|iPod/.test(ua) || (normalizeText(platform) === 'MacIntel' && Number(maxTouchPoints) > 1)) os = 'ios';
  else if (/Android/i.test(ua)) os = 'android';
  else if (/Windows/i.test(ua)) os = 'windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'mac';
  else if (/Linux|CrOS/i.test(ua)) os = 'linux';

  let browser = 'other';
  if (/Edg(e|A|iOS)?\//.test(ua)) browser = 'edge';
  else if (/SamsungBrowser\//.test(ua)) browser = 'samsung';
  else if (/OPR\/|Opera/.test(ua)) browser = 'opera';
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = 'firefox';
  else if (/Chrome\/|CriOS\//.test(ua)) browser = 'chrome';
  else if (/Safari\//.test(ua)) browser = 'safari';
  return {os, browser};
};

const BROWSER_NAMES = {
  chrome: 'Chrome',
  edge: 'Microsoft Edge',
  firefox: 'Firefox',
  safari: 'Safari',
  samsung: 'Samsung Internet',
  opera: 'Opera',
  other: 'o navegador',
};

/**
 * Steps to allow notifications after a block, for the detected system and browser. The iPhone
 * path names the Home Screen app (its manifest short name), as it shows in Ajustes → Notificações.
 */
const blockedSettingsSteps = ({os = 'other', browser = 'other', appName = '', standalone = false} = {}) => {
  const browserName = BROWSER_NAMES[browser] || BROWSER_NAMES.other;
  const app = normalizeText(appName) || 'CONTROLE';
  if (os === 'ios') {
    return [`Abra os Ajustes do iPhone → Notificações → ${app}.`, 'Ligue "Permitir Notificações" e volte para o app.'];
  }
  if (os === 'android') {
    if (standalone) {
      return [`Abra os Ajustes do Android → Apps → ${app} → Notificações.`, 'Ligue as notificações e volte para o app.'];
    }
    return [
      `No ${browserName}, toque no ícone ao lado do endereço → Permissões → Notificações.`,
      'Escolha "Permitir" e volte para esta tela.',
    ];
  }
  const site = 'Clique no cadeado ao lado do endereço → Notificações → Permitir.';
  if (os === 'windows') {
    return [site, `Confira também Configurações do Windows → Sistema → Notificações → ${browserName} ligado.`];
  }
  if (os === 'mac') {
    return [site, `Confira também Ajustes do Sistema → Notificações → ${browserName} com notificações permitidas.`];
  }
  return [site];
};

const PUSH_STATE_REASONS = {
  registered: 'Este aparelho está registrado para receber push no seu nome.',
  unregistered: 'As notificações estão permitidas, mas este aparelho ainda não está registrado no seu nome.',
  askable: 'As notificações deste aparelho ainda não foram permitidas.',
  blocked: 'As notificações estão bloqueadas neste aparelho.',
  'needs-install': 'No iPhone, adicione o app à Tela de Início para receber notificações.',
  unsupported: 'Este navegador não recebe notificações push.',
};

/** Error raised by the test/activation when push can't work yet; state drives the screen. */
class PushActivationError extends Error {
  constructor(state, message) {
    super(message || PUSH_STATE_REASONS[state] || 'Não foi possível ativar as notificações.');
    this.name = 'PushActivationError';
    this.state = state;
  }
}

/**
 * The activation behind "Ativar notificações" and the push "Testar", with its effects injected:
 * - readPermission(): browser string or expo object (current permission, no prompt);
 * - requestPermission(): same shape, shows the system prompt (call only from a tap);
 * - register(): saves this device's token for the person, resolves true when saved;
 * - environment: {supported, needsInstall}.
 * Resolves with the final state; never shows a prompt for blocked/needs-install/unsupported.
 */
const activateDevicePush = async ({readPermission, requestPermission, register, environment = {}} = {}) => {
  const {supported = true, needsInstall = false} = environment;
  const initial = devicePushState({supported, needsInstall, ...normalizePushPermission(await readPermission?.())});
  if (['needs-install', 'unsupported', 'blocked'].includes(initial)) return initial;

  if (initial === 'askable') {
    const raw = await requestPermission?.();
    const answered = normalizePushPermission(raw);
    if (answered.permission !== 'granted') {
      // A browser prompt closed without an answer ("default") stays askable. Any other answer
      // without the grant leads to the settings: a native denial, or Android < 13 with the
      // notifications off, where the request returns at once without showing anything.
      const closedWithoutAnswer = typeof raw === 'string' && answered.permission === 'default';
      return closedWithoutAnswer ? 'askable' : 'blocked';
    }
  }

  let saved = false;
  try {
    saved = !!(await register?.());
  } catch (error) {
    console.error('Push: falha ao registrar o token deste aparelho', error?.message || error);
    saved = false;
  }
  return saved ? 'registered' : 'unregistered';
};

// Registrar installed by the push bridge that owns the device token.
let registrar = null;

/** The bridge installs its "save the token now" function; the returned function removes it. */
const setPushRegistrar = fn => {
  registrar = typeof fn === 'function' ? fn : null;
  return () => {
    if (registrar === fn) registrar = null;
  };
};

/** Saves this device's token through the bridge; false when there is no bridge or it failed. */
const registerPushNow = async () => {
  if (!registrar) return false;
  try {
    return !!(await registrar());
  } catch (error) {
    console.error('Push: falha ao registrar o token deste aparelho', error?.message || error);
    return false;
  }
};

module.exports = {
  PUSH_DEVICE_STATES,
  PUSH_STATE_REASONS,
  PushActivationError,
  activateDevicePush,
  blockedSettingsSteps,
  detectWebPlatform,
  devicePushState,
  normalizePushPermission,
  registerPushNow,
  setPushRegistrar,
};
