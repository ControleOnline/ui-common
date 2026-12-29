/*
 * @agents Realtime over Firebase Realtime Database (ui-common#383, api-platform-integration#659).
 * Runs beside the websocket during the migration: GET /realtime/firebase answers a custom token and
 * the inbox path of the device; each child is {payload: <exact websocket text>}, handled like a
 * websocket message and then removed (the only write the database rules allow).
 * Any failure means "websocket only": nothing is thrown or shown.
 * Covered by src/tests/react/utils/realtimeFirebase.test.js.
 */

const {FIREBASE_SDK_VERSION, importFromUrl} = require('./webPush');

const APP_NAME = 'controleonline-messaging';
const DEFAULT_PROJECT_ID = 'controleonline-messaging';
const DEDUPE_WINDOW_MS = 60000;
const DEDUPE_MAX_ENTRIES = 1000;
// The custom token lives 1h: sign in again before that.
const REFRESH_MS = 50 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;

const normalizeText = value => String(value ?? '').trim();

/** Public identifiers of the messaging web app, read from the build env (no apiKey: disabled). */
const resolveFirebaseMessagingConfig = (env = {}) => {
  const apiKey = normalizeText(env?.EXPO_PUBLIC_FIREBASE_MESSAGING_API_KEY);
  if (!apiKey) return null;
  const projectId = normalizeText(env.EXPO_PUBLIC_FIREBASE_MESSAGING_PROJECT_ID) || DEFAULT_PROJECT_ID;
  const config = {
    apiKey,
    projectId,
    authDomain: normalizeText(env.EXPO_PUBLIC_FIREBASE_MESSAGING_AUTH_DOMAIN) || `${projectId}.firebaseapp.com`,
  };
  const appId = normalizeText(env.EXPO_PUBLIC_FIREBASE_MESSAGING_APP_ID);
  if (appId) config.appId = appId;
  return config;
};

/** Key of an event message; '' for control messages (identify answers, socket state), never deduped. */
const eventKeyOf = raw => {
  try {
    const payload = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const isEvent = Array.isArray(payload)
      ? payload.length > 0
      : Boolean(payload?.store) && payload?.type !== 'socket-state';
    return isEvent ? JSON.stringify(payload) : '';
  } catch {
    return '';
  }
};

/** seen(raw) is true when an identical event was already handled in the window; records it otherwise. */
const createMessageDeduper = ({
  windowMs = DEDUPE_WINDOW_MS,
  maxEntries = DEDUPE_MAX_ENTRIES,
  now = () => Date.now(),
} = {}) => {
  const handled = new Map();

  return {
    seen(raw) {
      const key = eventKeyOf(raw);
      if (!key) return false;
      const at = now();
      // Insertion order is age order: expired entries are all at the front.
      for (const [entry, handledAt] of handled) {
        if (at - handledAt <= windowMs && handled.size <= maxEntries) break;
        handled.delete(entry);
      }
      if (handled.has(key)) return true;
      handled.set(key, at);
      return false;
    },
  };
};

const loadFirebaseSdk = async () => {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [app, auth, database] = await Promise.all([
    importFromUrl(`${base}/firebase-app.js`),
    importFromUrl(`${base}/firebase-auth.js`),
    importFromUrl(`${base}/firebase-database.js`),
  ]);
  return {...app, ...auth, ...database};
};

/**
 * onPayload(raw) returns false when the message was not handled (the item then stays in the inbox).
 */
const createRealtimeFirebaseListener = ({
  config,
  getDeviceId = () => '',
  fetchSession,
  onPayload,
  loadSdk = loadFirebaseSdk,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
  refreshMs = REFRESH_MS,
  retryMs = RETRY_MS,
} = {}) => {
  let generation = 0;
  let timer = null;
  let unsubscribe = null;
  let listeningTo = '';

  const detach = () => {
    const stopListening = unsubscribe;
    unsubscribe = null;
    listeningTo = '';
    try {
      stopListening?.();
    } catch {
      // websocket only
    }
  };

  const schedule = (current, delayMs) => {
    clearTimeoutImpl(timer);
    timer = setTimeoutImpl(() => {
      timer = null;
      return connect(current);
    }, delayMs);
  };

  const connect = async current => {
    const isStale = () => current !== generation;
    try {
      const deviceId = normalizeText(getDeviceId());
      const session = await fetchSession(deviceId);
      if (isStale()) return;
      if (!session?.enabled || !session.customToken || !session.databaseUrl || !session.path) {
        detach();
        return;
      }

      const sdk = await loadSdk();
      if (isStale()) return;
      const app =
        sdk.getApps().find(entry => entry.name === APP_NAME) ||
        sdk.initializeApp({...config, databaseURL: session.databaseUrl}, APP_NAME);
      await sdk.signInWithCustomToken(sdk.getAuth(app), session.customToken);
      if (isStale()) return;

      const target = `${session.databaseUrl}/${session.path}`;
      if (target !== listeningTo) {
        detach();
        const inbox = sdk.ref(sdk.getDatabase(app, session.databaseUrl), session.path);
        listeningTo = target;
        unsubscribe = sdk.onChildAdded(
          inbox,
          snapshot => {
            if (isStale()) return;
            try {
              const payload = snapshot.val()?.payload;
              if (typeof payload === 'string' && onPayload(payload) === false) return;
              Promise.resolve(sdk.remove(snapshot.ref)).catch(() => {});
            } catch {
              // A broken item must not stop the next ones.
            }
          },
          () => {
            // Listener cancelled by the database (session lost): try again later.
            if (isStale()) return;
            detach();
            schedule(current, retryMs);
          },
        );
      }
      schedule(current, refreshMs);
    } catch (error) {
      if (isStale()) return;
      // 404: unknown device. Anything else may be transient; the websocket keeps working meanwhile.
      if (Number(error?.status || error?.code) === 404) {
        detach();
        return;
      }
      schedule(current, retryMs);
    }
  };

  const stop = () => {
    generation += 1;
    clearTimeoutImpl(timer);
    timer = null;
    detach();
  };

  return {
    start() {
      stop();
      if (!config?.apiKey || !normalizeText(getDeviceId())) return Promise.resolve();
      return connect(generation);
    },
    stop,
    isActive: () => Boolean(unsubscribe),
  };
};

module.exports = {
  APP_NAME,
  createMessageDeduper,
  createRealtimeFirebaseListener,
  loadFirebaseSdk,
  resolveFirebaseMessagingConfig,
};
