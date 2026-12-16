/*
 * @agents Browser push (app-community#1766): with the browser closed, request messages arrive as a
 * Firebase Cloud Messaging web push. The tab registers its FCM token on the device, like the Android
 * apps do: metadata.pushTokens.<app>.web.{deviceToken, peopleId}; the API (TicketPushService) sends
 * to it. The service worker is app-community/public/firebase-messaging-sw.js (same config).
 * Covered by src/tests/react/utils/webPush.test.js.
 */

// Public identifiers of the Firebase web app (project controle-online); they are not secrets.
const FIREBASE_WEB_CONFIG = {
  apiKey: 'AIzaSyBLe2w7eQ5yA-5N6EHmtF2ohNAZplQIO3w',
  authDomain: 'controle-online.firebaseapp.com',
  projectId: 'controle-online',
  storageBucket: 'controle-online.firebasestorage.app',
  messagingSenderId: '576180805339',
  appId: '1:576180805339:web:ef2ab99a7b88b172a136fe',
};

const FIREBASE_SDK_VERSION = '10.14.1';
const SERVICE_WORKER_URL = '/firebase-messaging-sw.js';

const normalizeText = value => String(value ?? '').trim();
const isPlainObject = value => !!value && typeof value === 'object' && !Array.isArray(value);

const peopleIdOf = user =>
  normalizeText(user?.people?.['@id'] || user?.people?.id || user?.people || '').replace(/\D+/g, '');

const webPushTokenOf = (metadata, appKey) =>
  normalizeText(metadata?.pushTokens?.[appKey]?.web?.deviceToken);

/** Device metadata with the browser token of the app (an empty token removes it). */
const mergeWebPushToken = (metadata, appKey, deviceToken, peopleId) => {
  const next = isPlainObject(metadata) ? {...metadata} : {};
  const pushTokens = isPlainObject(next.pushTokens) ? {...next.pushTokens} : {};
  const app = isPlainObject(pushTokens[appKey]) ? {...pushTokens[appKey]} : {};
  const token = normalizeText(deviceToken);
  if (token) {
    app.web = {deviceToken: token, peopleId: normalizeText(peopleId), updatedAt: new Date().toISOString()};
  } else {
    delete app.web;
  }
  if (Object.keys(app).length) pushTokens[appKey] = app;
  else delete pushTokens[appKey];
  if (Object.keys(pushTokens).length) next.pushTokens = pushTokens;
  else delete next.pushTokens;
  return next;
};

/** Saving is needed only when the token or the signed-in person changed. */
const webPushNeedsSave = (metadata, appKey, deviceToken, peopleId) => {
  const current = metadata?.pushTokens?.[appKey]?.web || {};
  return normalizeText(current.deviceToken) !== normalizeText(deviceToken)
    || normalizeText(current.peopleId) !== normalizeText(peopleId);
};

/** Id of the device row in the API (only known after the device registration answered). */
const deviceEntityIdOf = device =>
  normalizeText(device?.entityId || device?.apiId || device?.['@id']).replace(/\D+/g, '');

/**
 * Device that receives the browser token: the first one (store item, then localStorage) already known to the
 * API. Without it nothing is written; the caller runs again when the id appears (ui-common#239).
 */
const webPushTarget = (...devices) => {
  for (const device of devices) {
    const entityId = deviceEntityIdOf(device);
    if (device?.id && entityId) return {device, entityId};
  }
  return null;
};

/**
 * Device registration rebuilds the metadata from the runtime and rewrites the whole device. Push tokens are
 * written and cleared only by the push bridges (ConversationAlertService, ManagerPushBridge,
 * DeliveryPushBridge), so the server copy wins: a stale local copy must not erase them (ui-common#233).
 */
const withServerPushTokens = (metadata, serverMetadata) => {
  const next = isPlainObject(metadata) ? {...metadata} : {};
  if (isPlainObject(serverMetadata?.pushTokens) && Object.keys(serverMetadata.pushTokens).length) {
    next.pushTokens = serverMetadata.pushTokens;
  }
  return next;
};

const webPushSupported = () =>
  typeof globalThis !== 'undefined'
  && typeof globalThis.Notification !== 'undefined'
  && typeof globalThis.navigator !== 'undefined'
  && 'serviceWorker' in globalThis.navigator
  && typeof globalThis.PushManager !== 'undefined';

// The Firebase SDK comes from Google's CDN at runtime (no bundle weight); the indirection keeps the
// bundler from trying to resolve the URL.
const importFromUrl = url => new Function('u', 'return import(u)')(url);

/** getToken options: the project's Web Push certificate (public VAPID key) when configured. */
const webPushTokenOptions = (registration, vapidKey) => {
  const key = normalizeText(vapidKey);
  return key ? {serviceWorkerRegistration: registration, vapidKey: key} : {serviceWorkerRegistration: registration};
};

/**
 * Registers the service worker and returns the FCM token of this browser ('' when not possible).
 * vapidKey is the public key of the Firebase Web Push certificate (env FIREBASE_WEB_VAPID_KEY);
 * without it the SDK uses the default FCM key.
 */
const requestWebPushToken = async ({vapidKey} = {}) => {
  if (!webPushSupported() || globalThis.Notification.permission !== 'granted') return '';
  const registration = await globalThis.navigator.serviceWorker.register(SERVICE_WORKER_URL);
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const {initializeApp, getApps} = await importFromUrl(`${base}/firebase-app.js`);
  const {getMessaging, getToken} = await importFromUrl(`${base}/firebase-messaging.js`);
  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_WEB_CONFIG);
  return normalizeText(await getToken(getMessaging(app), webPushTokenOptions(registration, vapidKey)));
};

module.exports = {
  FIREBASE_WEB_CONFIG,
  FIREBASE_SDK_VERSION,
  SERVICE_WORKER_URL,
  mergeWebPushToken,
  peopleIdOf,
  requestWebPushToken,
  webPushNeedsSave,
  webPushSupported,
  webPushTokenOf,
  webPushTokenOptions,
  withServerPushTokens,
  deviceEntityIdOf,
  webPushTarget,
};
