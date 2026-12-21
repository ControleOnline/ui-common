/*
 * Installable web app helpers (ui-common issue 244).
 *
 * Audit that motivated this module (2026-12-18, erp.jaguncos.com.br):
 * - the page ships no <link rel="manifest"> in the initial HTML; the link is
 *   injected at runtime pointing at the API origin (app-community src/web/pwa.js);
 * - the served manifest has a single 512x512 "any" icon: no 192x192 entry and
 *   no maskable icon, so Chrome on Android does not offer installation even
 *   though desktop Chrome installed the same front on Windows;
 * - no code captured `beforeinstallprompt`, so the user never saw an install
 *   affordance, and iOS (which has no such event) got no guidance at all.
 *
 * This module is the shared, testable part every front reuses:
 * - pwaManifestIssues(): the installability checklist as code, so a front can
 *   be audited before publication instead of failing silently on a phone;
 * - createPwaInstallCapture(): keeps the single-use beforeinstallprompt event
 *   until the user taps the install button of PwaInstallPrompt;
 * - ensurePwaHead(): idempotent manifest/apple-touch-icon/theme head tags,
 *   with an explicit CORS mode for a cross-origin manifest;
 * - iOS/standalone detection for the manual "Add to Home Screen" guidance.
 * Covered by src/tests/react/utils/pwaInstall.test.js.
 */

const SERVICE_WORKER_URL = '/firebase-messaging-sw.js';
const MANIFEST_PATH = '/pwa/manifest.webmanifest';
const INSTALLABLE_DISPLAYS = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'];
// "Agora não" is permanent for this domain and app mode (app-community#2107): one key per offer.
const DISMISS_STORAGE_KEY = 'pwa-install-dismissed';
const PUSH_DISMISS_STORAGE_KEY = 'pwa-push-dismissed';

const text = value => String(value ?? '').trim();

const parseUrl = (value, base) => {
  try {
    return new URL(text(value), base || undefined);
  } catch {
    return null;
  }
};

/** Declared square sizes of one manifest icon entry (e.g. "192x192 512x512"). */
const iconSizes = icon =>
  text(icon?.sizes)
    .split(/\s+/)
    .map(size => size.toLowerCase().split('x').map(Number))
    .filter(([width, height]) => width > 0 && height > 0)
    .map(([width, height]) => Math.min(width, height));

const iconPurposes = icon => {
  const purposes = text(icon?.purpose).toLowerCase().split(/\s+/).filter(Boolean);
  return purposes.length ? purposes : ['any'];
};

/**
 * Installability issues of a web app manifest for a page origin.
 * Errors block the Chrome/Android install offer; warnings degrade it.
 * An icon entry only counts for the sizes it declares: a lone 512x512 entry
 * does not satisfy the documented 192px requirement (ui-common issue 244).
 */
const pwaManifestIssues = (manifest, pageOrigin) => {
  const issues = [];
  const add = (code, severity = 'error') => issues.push({code, severity});

  if (!manifest || typeof manifest !== 'object') {
    add('missing-manifest');
    return issues;
  }
  if (!text(manifest.name) && !text(manifest.short_name)) add('missing-name');

  const origin = parseUrl(pageOrigin)?.origin || '';
  const startUrl = parseUrl(manifest.start_url, origin || undefined);
  if (!text(manifest.start_url) || !startUrl) {
    add('missing-start-url');
  } else if (origin && startUrl.origin !== origin) {
    // Relative members resolve against the manifest URL, not the page: a
    // manifest served by the API must spell start_url/scope/id absolutely.
    add('start-url-cross-origin');
  }
  const scope = parseUrl(manifest.scope, origin || undefined);
  if (startUrl && scope && !startUrl.href.startsWith(scope.href)) {
    add('start-url-outside-scope');
  }
  if (!text(manifest.id)) add('missing-id', 'warning');

  const display = text(manifest.display_override?.[0]) || text(manifest.display);
  if (!INSTALLABLE_DISPLAYS.includes(display)) add('display-not-installable');
  if (manifest.prefer_related_applications === true) add('prefer-related-applications');

  const icons = (Array.isArray(manifest.icons) ? manifest.icons : []).filter(icon => text(icon?.src));
  const anySizes = icons
    .filter(icon => iconPurposes(icon).includes('any'))
    .flatMap(iconSizes);
  if (!anySizes.some(size => size >= 192 && size < 512)) add('missing-icon-192');
  if (!anySizes.some(size => size >= 512)) add('missing-icon-512');
  const maskableSizes = icons
    .filter(icon => iconPurposes(icon).includes('maskable'))
    .flatMap(iconSizes);
  if (!maskableSizes.some(size => size >= 512)) add('missing-maskable-icon', 'warning');

  if (!text(manifest.theme_color)) add('missing-theme-color', 'warning');
  if (!text(manifest.background_color)) add('missing-background-color', 'warning');
  return issues;
};

const isPwaManifestInstallable = (manifest, pageOrigin) =>
  pwaManifestIssues(manifest, pageOrigin).every(issue => issue.severity !== 'error');

/** iPhone/iPad, including iPadOS reporting a desktop Mac user agent. */
const isIosDevice = ({userAgent = '', platform = '', maxTouchPoints = 0} = {}) =>
  /iPad|iPhone|iPod/.test(text(userAgent))
  || (text(platform) === 'MacIntel' && Number(maxTouchPoints) > 1);

/** Already running as the installed app (no install offer should show). */
const isStandaloneDisplay = ({matchMedia, navigatorStandalone} = {}) => {
  if (navigatorStandalone === true) return true;
  if (typeof matchMedia !== 'function') return false;
  return ['standalone', 'fullscreen', 'minimal-ui'].some(
    mode => matchMedia(`(display-mode: ${mode})`)?.matches,
  );
};

/** What the install UI can offer right now. */
const pwaInstallMode = ({standalone = false, ios = false, hasDeferredPrompt = false} = {}) => {
  if (standalone) return 'installed';
  if (hasDeferredPrompt) return 'prompt';
  if (ios) return 'ios-manual';
  return 'unavailable';
};

/** Storage key of one offer for this domain and app mode, e.g. pwa-install-dismissed:erp.x.com:manager. */
const pwaDismissKey = (offer, {host = '', appType = ''} = {}) =>
  `${offer}:${text(host).toLowerCase()}:${text(appType).toLowerCase()}`;

const readDismissed = (storage, key) => {
  try {
    return !!storage?.getItem?.(key);
  } catch {
    return false;
  }
};

const writeDismissed = (storage, key, value) => {
  try {
    if (value) storage?.setItem?.(key, String(Date.now()));
    else storage?.removeItem?.(key);
  } catch {
    // Storage may be unavailable (private mode); the offer just returns next visit.
  }
};

const pwaInstallDismissed = (storage, scope) => readDismissed(storage, pwaDismissKey(DISMISS_STORAGE_KEY, scope));
const dismissPwaInstall = (storage, scope) => writeDismissed(storage, pwaDismissKey(DISMISS_STORAGE_KEY, scope), true);
const pwaPushDismissed = (storage, scope) => readDismissed(storage, pwaDismissKey(PUSH_DISMISS_STORAGE_KEY, scope));
const dismissPwaPush = (storage, scope) => writeDismissed(storage, pwaDismissKey(PUSH_DISMISS_STORAGE_KEY, scope), true);
/** Settings "Instalar app"/"Ativar avisos" clear the refusal so the offer may come back. */
const resetPwaOffer = (storage, offer, scope) =>
  writeDismissed(storage, pwaDismissKey(offer === 'push' ? PUSH_DISMISS_STORAGE_KEY : DISMISS_STORAGE_KEY, scope), false);

/**
 * What the notification offer can do right now (app-community#2107):
 * - 'unsupported': no Notification/serviceWorker/PushManager in this browser;
 * - 'needs-install': iPhone/iPad outside the Home Screen app (iOS only delivers web push there);
 * - 'blocked': the browser denied it; the app never asks again, it only explains how to allow;
 * - 'active': permission granted;
 * - 'offer': permission not asked yet; the system prompt only opens from the "Ativar avisos" tap.
 */
const pwaPushMode = ({supported = false, permission = 'default', ios = false, standalone = false} = {}) => {
  if (ios && !standalone) return 'needs-install';
  if (!supported) return 'unsupported';
  if (permission === 'denied') return 'blocked';
  if (permission === 'granted') return 'active';
  return 'offer';
};

/** iPhone/iPad browser that cannot install a web app (only Safari offers Add to Home Screen). */
const isIosNonSafari = ({userAgent = ''} = {}) => /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(text(userAgent));

/**
 * Captures beforeinstallprompt before the browser drops it. The event is
 * single-use: promptInstall() consumes it whatever the user chooses, and a
 * later offer needs a fresh event. Subscribers get {hasDeferredPrompt,
 * installed} on every change.
 */
const createPwaInstallCapture = win => {
  let deferredPrompt = null;
  let installed = false;
  const subscribers = new Set();
  const state = () => ({hasDeferredPrompt: !!deferredPrompt, installed});
  const notify = () => subscribers.forEach(subscriber => subscriber(state()));

  const onBeforeInstallPrompt = event => {
    event?.preventDefault?.();
    deferredPrompt = event;
    notify();
  };
  const onAppInstalled = () => {
    deferredPrompt = null;
    installed = true;
    notify();
  };

  win?.addEventListener?.('beforeinstallprompt', onBeforeInstallPrompt);
  win?.addEventListener?.('appinstalled', onAppInstalled);

  return {
    getState: state,
    subscribe: subscriber => {
      subscribers.add(subscriber);
      return () => subscribers.delete(subscriber);
    },
    promptInstall: async () => {
      const event = deferredPrompt;
      if (!event) return 'unavailable';
      deferredPrompt = null;
      notify();
      try {
        await event.prompt();
        const choice = await event.userChoice;
        return text(choice?.outcome) || 'dismissed';
      } catch {
        return 'dismissed';
      }
    },
    dispose: () => {
      win?.removeEventListener?.('beforeinstallprompt', onBeforeInstallPrompt);
      win?.removeEventListener?.('appinstalled', onAppInstalled);
      subscribers.clear();
    },
  };
};

const upsertHeadTag = (doc, tag, key, value, attributes) => {
  let element = doc.head.querySelector(`${tag}[${key}="${value}"]`);
  if (!element) {
    element = doc.createElement(tag);
    element.setAttribute(key, value);
    doc.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([name, content]) => {
    if (content) element.setAttribute(name, content);
  });
  return element;
};

/**
 * Points the document head at the manifest of this domain. A cross-origin
 * manifest (served by the API) is fetched in CORS mode without credentials,
 * so the link declares crossorigin="anonymous" explicitly and the API answer
 * must carry Access-Control-Allow-Origin for the page origin.
 */
const ensurePwaHead = (doc, {manifestUrl, themeColor, touchIcon, title} = {}) => {
  if (!doc?.head || !text(manifestUrl)) return false;
  const pageOrigin = parseUrl(doc.location?.href)?.origin || '';
  const manifestOrigin = parseUrl(manifestUrl, pageOrigin || undefined)?.origin || '';
  const crossOrigin = !!pageOrigin && !!manifestOrigin && manifestOrigin !== pageOrigin;

  upsertHeadTag(doc, 'link', 'rel', 'manifest', {
    href: text(manifestUrl),
    crossorigin: crossOrigin ? 'anonymous' : '',
  });
  upsertHeadTag(doc, 'meta', 'name', 'mobile-web-app-capable', {content: 'yes'});
  upsertHeadTag(doc, 'meta', 'name', 'apple-mobile-web-app-capable', {content: 'yes'});
  if (text(themeColor)) {
    upsertHeadTag(doc, 'meta', 'name', 'theme-color', {content: text(themeColor)});
  }
  if (text(title)) {
    upsertHeadTag(doc, 'meta', 'name', 'apple-mobile-web-app-title', {content: text(title)});
  }
  if (text(touchIcon)) {
    upsertHeadTag(doc, 'link', 'rel', 'apple-touch-icon', {href: text(touchIcon)});
  }
  return true;
};

/** Registers the single service worker shared with web push (same URL/scope). */
const registerPwaServiceWorker = async (nav, url = SERVICE_WORKER_URL) => {
  if (!nav?.serviceWorker?.register) return null;
  try {
    // Same options as app-community src/web/pwa.js: the worker is always revalidated on update checks.
    return await nav.serviceWorker.register(url, {updateViaCache: 'none'});
  } catch {
    return null;
  }
};

/** Per-domain manifest served by the API ('' when API or host is unknown). */
const manifestUrlFor = (apiEntrypoint, host) => {
  const api = text(apiEntrypoint).replace(/\/+$/, '');
  const domain = text(host).toLowerCase();
  if (!/^https?:\/\//i.test(api) || !domain) return '';
  return `${api}${MANIFEST_PATH}?domain=${encodeURIComponent(domain)}`;
};

module.exports = {
  MANIFEST_PATH,
  manifestUrlFor,
  DISMISS_STORAGE_KEY,
  PUSH_DISMISS_STORAGE_KEY,
  dismissPwaPush,
  isIosNonSafari,
  pwaDismissKey,
  pwaPushDismissed,
  pwaPushMode,
  resetPwaOffer,
  SERVICE_WORKER_URL,
  createPwaInstallCapture,
  dismissPwaInstall,
  ensurePwaHead,
  iconSizes,
  isIosDevice,
  isPwaManifestInstallable,
  isStandaloneDisplay,
  pwaInstallDismissed,
  pwaInstallMode,
  pwaManifestIssues,
  registerPwaServiceWorker,
};
