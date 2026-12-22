/*
 * @agents Push token of this device for the signed-in person (ui-common#243,
 * api-platform-integration#375).
 *
 * The API stores it on the device row (metadata.pushTokens.<app>.<platform>)
 * from PUT /notifications/push-token, which only needs the local device id
 * (body "device" or the DEVICE header) and the session. It replaces the old
 * PUT /devices/{id} write, which needed the device entity id (known only after
 * a company admin registration) and was lost in a race on app start, so a
 * non-admin never had a token and the profile test answered
 * device_without_push_token. The raw token is sent only here; the API answers
 * with tokenHash.
 * Covered by src/tests/react/utils/pushTokenRegistration.test.js.
 */

const PUSH_TOKEN_ENDPOINT = '/notifications/push-token';
const PUSH_TOKEN_PLATFORMS = ['android', 'web'];

const normalizeText = value => String(value ?? '').trim();

/** App key of the token slot: manager, delivery or the app_type in lower case (web). */
const pushAppKey = appType => normalizeText(appType).toLowerCase();

/** Local device identifier, the same value the api client sends in the DEVICE header. */
const pushDeviceIdOf = device => normalizeText(device?.id || device?.device);

/**
 * Body of PUT/DELETE /notifications/push-token, or null when something
 * required is missing (nothing must be sent then).
 */
const buildPushTokenPayload = ({app, platform, token, device, alias, phoneId} = {}, {requireToken = true} = {}) => {
  const appKey = pushAppKey(app);
  const platformKey = normalizeText(platform).toLowerCase();
  const deviceId = pushDeviceIdOf(device);
  const normalizedToken = normalizeText(token);
  if (!appKey || !PUSH_TOKEN_PLATFORMS.includes(platformKey) || !deviceId) return null;
  if (requireToken && !normalizedToken) return null;

  const payload = {app: appKey, platform: platformKey, device: deviceId};
  if (requireToken) payload.token = normalizedToken;
  const normalizedAlias = normalizeText(alias);
  if (requireToken && normalizedAlias) payload.alias = normalizedAlias;
  // Shared by every app on the phone (ui-common#276, api-platform-integration#420); only when known.
  const normalizedPhoneId = normalizeText(phoneId);
  if (requireToken && normalizedPhoneId) payload.phoneId = normalizedPhoneId;
  return payload;
};

/** Registers the token; resolves with the API answer (no raw token) or null when not sent. */
const registerDevicePushToken = async (api, params) => {
  const payload = buildPushTokenPayload(params);
  if (!payload || typeof api?.put !== 'function') return null;
  return api.put(PUSH_TOKEN_ENDPOINT, payload);
};

/** Clears the slot of this device; the API only removes it when it belongs to the person. */
const removeDevicePushToken = async (api, params) => {
  const payload = buildPushTokenPayload(params, {requireToken: false});
  if (!payload || typeof api?.delete !== 'function') return null;
  return api.delete(PUSH_TOKEN_ENDPOINT, {body: payload});
};

module.exports = {
  PUSH_TOKEN_ENDPOINT,
  PUSH_TOKEN_PLATFORMS,
  buildPushTokenPayload,
  pushAppKey,
  pushDeviceIdOf,
  registerDevicePushToken,
  removeDevicePushToken,
};
