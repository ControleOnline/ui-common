const {test} = require('node:test');
const assert = require('node:assert/strict');

const {FIREBASE_WEB_CONFIG, mergeWebPushToken, peopleIdOf, webPushNeedsSave, webPushTokenOf, webPushTokenOptions} = require('../../../react/utils/webPush');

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
