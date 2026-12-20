const {test} = require('node:test');
const assert = require('node:assert/strict');

const {
  PUSH_TOKEN_ENDPOINT,
  buildPushTokenPayload,
  pushDeviceIdOf,
  registerDevicePushToken,
  removeDevicePushToken,
} = require('../../../react/utils/pushTokenRegistration');

const fakeApi = () => {
  const calls = [];
  return {
    calls,
    put: async (uri, body) => {
      calls.push({method: 'PUT', uri, body});
      return {registered: true, tokenHash: 'abc'};
    },
    delete: async (uri, options) => {
      calls.push({method: 'DELETE', uri, body: options?.body});
      return {removed: true};
    },
  };
};

test('payload uses the local device id, never the device entity id (ui-common#243)', () => {
  const payload = buildPushTokenPayload({
    app: 'MANAGER',
    platform: 'android',
    token: ' fcm-token ',
    device: {id: 'local-123', entityId: 77, alias: 'Celular do Luiz'},
  });
  assert.deepEqual(payload, {app: 'manager', platform: 'android', device: 'local-123', token: 'fcm-token'});
  assert.equal(pushDeviceIdOf({device: 'only-device'}), 'only-device');
});

test('alias goes only when asked, so an admin alias is not overwritten', () => {
  const payload = buildPushTokenPayload({app: 'manager', platform: 'web', token: 't', device: {id: 'd'}, alias: 'Navegador'});
  assert.equal(payload.alias, 'Navegador');
});

test('nothing is sent without app, known platform, device or token', () => {
  const base = {app: 'manager', platform: 'android', token: 't', device: {id: 'd'}};
  assert.equal(buildPushTokenPayload({...base, app: ''}), null);
  assert.equal(buildPushTokenPayload({...base, platform: 'ios'}), null);
  assert.equal(buildPushTokenPayload({...base, device: {}}), null);
  assert.equal(buildPushTokenPayload({...base, token: ' '}), null);
  assert.deepEqual(
    buildPushTokenPayload({...base, token: ''}, {requireToken: false}),
    {app: 'manager', platform: 'android', device: 'd'},
  );
});

test('register calls PUT and remove calls DELETE on /notifications/push-token', async () => {
  const api = fakeApi();
  const params = {app: 'crm', platform: 'web', token: 'web-token', device: {id: 'browser-1'}};
  assert.deepEqual(await registerDevicePushToken(api, params), {registered: true, tokenHash: 'abc'});
  assert.deepEqual(await removeDevicePushToken(api, params), {removed: true});
  assert.equal(PUSH_TOKEN_ENDPOINT, '/notifications/push-token');
  assert.deepEqual(api.calls, [
    {method: 'PUT', uri: PUSH_TOKEN_ENDPOINT, body: {app: 'crm', platform: 'web', device: 'browser-1', token: 'web-token'}},
    {method: 'DELETE', uri: PUSH_TOKEN_ENDPOINT, body: {app: 'crm', platform: 'web', device: 'browser-1'}},
  ]);
});

test('no request when the payload is incomplete', async () => {
  const api = fakeApi();
  assert.equal(await registerDevicePushToken(api, {app: 'manager', platform: 'android', token: 't', device: {}}), null);
  assert.equal(api.calls.length, 0);
});
