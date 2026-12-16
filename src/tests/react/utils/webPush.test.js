const {test} = require('node:test');
const assert = require('node:assert/strict');

const {FIREBASE_WEB_CONFIG, mergeWebPushToken, peopleIdOf, webPushNeedsSave, webPushTokenOf, webPushTokenOptions, withServerPushTokens, deviceEntityIdOf, webPushTarget} = require('../../../react/utils/webPush');

test('browser token is stored per app next to the android one (app-community#1766)', () => {
  const metadata = {browser: {name: 'Chrome'}, pushTokens: {manager: {android: {deviceToken: 'phone', peopleId: '7'}}}};
  const next = mergeWebPushToken(metadata, 'manager', 'browser-token', '7');
  assert.equal(next.pushTokens.manager.android.deviceToken, 'phone');
  assert.equal(next.pushTokens.manager.web.deviceToken, 'browser-token');
  assert.equal(next.pushTokens.manager.web.peopleId, '7');
  assert.equal(next.browser.name, 'Chrome');
  assert.equal(webPushTokenOf(next, 'manager'), 'browser-token');
  assert.equal(metadata.pushTokens.manager.web, undefined, 'input is not mutated');
});

test('empty token removes only the browser entry', () => {
  const next = mergeWebPushToken({pushTokens: {crm: {web: {deviceToken: 'x', peopleId: '7'}}}}, 'crm', '', '7');
  assert.equal(next.pushTokens, undefined);
});

test('save only when the token or the person changed', () => {
  const metadata = {pushTokens: {crm: {web: {deviceToken: 'x', peopleId: '7'}}}};
  assert.equal(webPushNeedsSave(metadata, 'crm', 'x', '7'), false);
  assert.equal(webPushNeedsSave(metadata, 'crm', 'y', '7'), true);
  assert.equal(webPushNeedsSave(metadata, 'crm', 'x', '8'), true);
  assert.equal(webPushNeedsSave({}, 'crm', 'x', '7'), true);
});

test('person id and the Firebase project of the web app', () => {
  assert.equal(peopleIdOf({people: '/people/7'}), '7');
  assert.equal(peopleIdOf({people: {id: 9}}), '9');
  assert.equal(FIREBASE_WEB_CONFIG.projectId, 'controle-online');
});

test('the public VAPID key from the env is passed to getToken only when configured', () => {
  const registration = {scope: '/'};
  assert.deepEqual(webPushTokenOptions(registration, ' key '), {serviceWorkerRegistration: registration, vapidKey: 'key'});
  assert.deepEqual(webPushTokenOptions(registration, ''), {serviceWorkerRegistration: registration});
  assert.deepEqual(webPushTokenOptions(registration, undefined), {serviceWorkerRegistration: registration});
});

test('device registration keeps the push tokens saved on the server (ui-common#233)', () => {
  const server = {app: {version: '1'}, pushTokens: {manager: {web: {deviceToken: 'browser', peopleId: '7'}}}};
  const local = {app: {version: '2'}, browser: {language: 'pt-BR'}};
  const next = withServerPushTokens(local, server);
  assert.equal(next.pushTokens.manager.web.deviceToken, 'browser');
  assert.equal(next.app.version, '2', 'the runtime data still comes from the device');
  assert.equal(local.pushTokens, undefined, 'input is not mutated');
});

test('without tokens on the server the local metadata is kept as is', () => {
  const local = {app: {version: '2'}, pushTokens: {manager: {android: {deviceToken: 'phone', peopleId: '7'}}}};
  assert.deepEqual(withServerPushTokens(local, {app: {version: '1'}}), local);
  assert.deepEqual(withServerPushTokens(local, {pushTokens: {}}), local);
  assert.deepEqual(withServerPushTokens(local, null), local);
  assert.deepEqual(withServerPushTokens(undefined, null), {});
});

test('the browser token goes only to a device already known to the API (ui-common#239)', () => {
  const store = {id: 'web-7', metadata: {}};
  const local = {id: 'web-7', entityId: 131, metadata: {}};
  assert.deepEqual(webPushTarget(store, local), {device: local, entityId: '131'});
  assert.equal(webPushTarget(store, {id: 'web-7'}), null);
  assert.equal(webPushTarget({}, {}), null);
  assert.equal(deviceEntityIdOf({'@id': '/devices/9'}), '9');
  assert.equal(webPushTarget({id: 'web-7', entityId: 5}, local).entityId, '5');
});
