/*
 * @agents Android push slot of the Gestor/CRM runtime (ui-common#276,
 * api-platform-integration#420, app-community#2129).
 *
 * Each app registers its FCM token under its own key (manager for the Gestor,
 * crm for the CRM) together with the phoneId the native background runtime
 * shares with every app on the same phone. The API uses the pair to push a
 * request to only one app per phone, picked by the request type.
 * The CRM used the "manager" key before: its old local copy is read once and
 * moved to "crm" on the next write.
 * Covered by src/tests/react/utils/nativePushSlot.test.js.
 */

const LEGACY_APP_KEY = 'manager';
const PUSH_PLATFORM = 'android';
// Above the native leader socket timeouts (800 ms connect + 800 ms answer, app-community#2129).
const PHONE_ID_TIMEOUT_MS = 2500;
const PHONE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const normalizeText = value => String(value ?? '').trim();

const isPlainObject = value =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** Key of the token slot of this runtime: crm for the CRM, manager for the Gestor. */
const nativePushAppKey = appType =>
  normalizeText(appType).toUpperCase() === 'CRM' ? 'crm' : LEGACY_APP_KEY;

/** Shared phone id, lower case, or '' when it is not a UUID. */
const normalizePhoneId = value => {
  const phoneId = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return PHONE_ID_PATTERN.test(phoneId) ? phoneId : '';
};

/**
 * phoneId from the native runtime (NativeModules.BackgroundRuntime.getPhoneId).
 * '' on an older native build (no method), a null answer, an error or no answer
 * in time: the token is then registered without it, as before.
 */
const readNativePhoneId = async (nativeModule, {timeoutMs = PHONE_ID_TIMEOUT_MS} = {}) => {
  if (typeof nativeModule?.getPhoneId !== 'function') return '';
  let timer = null;
  try {
    const answer = await Promise.race([
      Promise.resolve(nativeModule.getPhoneId()),
      new Promise(resolve => {
        timer = setTimeout(() => resolve(''), timeoutMs);
      }),
    ]);
    return normalizePhoneId(answer);
  } catch {
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const slotOf = (metadata, appKey) => {
  const slot = metadata?.pushTokens?.[appKey]?.[PUSH_PLATFORM];
  return isPlainObject(slot) && normalizeText(slot.deviceToken) ? slot : null;
};

/** Local copy of the slot; for the CRM, its old copy under "manager" when it has none yet. */
const readPushSlot = (metadata, appKey) => {
  const slot = slotOf(metadata, appKey) || (appKey !== LEGACY_APP_KEY ? slotOf(metadata, LEGACY_APP_KEY) : null);
  return {
    deviceToken: normalizeText(slot?.deviceToken),
    peopleId: normalizeText(slot?.peopleId),
    phoneId: normalizePhoneId(slot?.phoneId),
  };
};

const withoutSlot = (pushTokens, appKey) => {
  if (!isPlainObject(pushTokens[appKey])) return;
  const appTokens = {...pushTokens[appKey]};
  delete appTokens[PUSH_PLATFORM];
  if (Object.keys(appTokens).length > 0) {
    pushTokens[appKey] = appTokens;
  } else {
    delete pushTokens[appKey];
  }
};

/**
 * Local metadata with the slot written (token given) or cleared (empty token).
 * For the CRM the old "manager" copy is dropped either way.
 */
const mergePushSlot = (metadata, appKey, {deviceToken = '', peopleId = '', phoneId = ''} = {}) => {
  const nextMetadata = isPlainObject(metadata) ? {...metadata} : {};
  const pushTokens = isPlainObject(nextMetadata.pushTokens) ? {...nextMetadata.pushTokens} : {};

  if (appKey !== LEGACY_APP_KEY) withoutSlot(pushTokens, LEGACY_APP_KEY);

  const token = normalizeText(deviceToken);
  if (token) {
    const appTokens = isPlainObject(pushTokens[appKey]) ? {...pushTokens[appKey]} : {};
    const slot = {deviceToken: token};
    if (normalizeText(peopleId)) slot.peopleId = String(normalizeText(peopleId));
    if (normalizePhoneId(phoneId)) slot.phoneId = normalizePhoneId(phoneId);
    appTokens[PUSH_PLATFORM] = slot;
    pushTokens[appKey] = appTokens;
  } else {
    withoutSlot(pushTokens, appKey);
  }

  if (Object.keys(pushTokens).length > 0) {
    nextMetadata.pushTokens = pushTokens;
  } else {
    delete nextMetadata.pushTokens;
  }
  return nextMetadata;
};

module.exports = {
  LEGACY_APP_KEY,
  PHONE_ID_TIMEOUT_MS,
  PUSH_PLATFORM,
  mergePushSlot,
  nativePushAppKey,
  normalizePhoneId,
  readNativePhoneId,
  readPushSlot,
};
