const {test} = require('node:test');
const assert = require('node:assert/strict');

// Browser globals of one page (app-community#2107): the permission request comes only from a tap and
// its result is broadcast to ConversationAlertService.
const events = [];
let answer = 'granted';
global.CustomEvent = class {
  constructor(type, init) {
    this.type = type;
    this.detail = init?.detail;
  }
};
global.window = {
  Notification: {permission: 'default', requestPermission: async () => answer},
  PushManager: function PushManager() {},
  navigator: {serviceWorker: {}, userAgent: 'Mozilla/5.0 (iPhone) Version/17 Safari', platform: 'iPhone', maxTouchPoints: 5, standalone: false},
  matchMedia: () => ({matches: false}),
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: event => events.push(event),
};

const runtime = require('../../../react/utils/pwaRuntime');

test('reports support, permission and the iPhone environment', () => {
  assert.equal(runtime.pushSupported(), true);
  assert.equal(runtime.pushPermission(), 'default');
  assert.deepEqual(runtime.pwaEnvironment(), {ios: true, iosNonSafari: false, standalone: false});
  assert.deepEqual(runtime.PUSH_ALERT_APPS, ['MANAGER', 'CRM', 'ADMIN']);
});

test('requests the permission once per call and broadcasts the result', async () => {
  assert.equal(await runtime.requestPushPermission(), 'granted');
  assert.equal(events.at(-1).type, runtime.PUSH_PERMISSION_EVENT);
  assert.equal(events.at(-1).detail, 'granted');
  window.Notification.requestPermission = async () => { throw new Error('boom'); };
  assert.equal(await runtime.requestPushPermission(), 'error');
});

test('one install capture per page', () => {
  assert.equal(runtime.installCapture(), runtime.installCapture());
});

test('without Notification support nothing is requested', async () => {
  delete window.Notification;
  assert.equal(runtime.pushSupported(), false);
  assert.equal(runtime.pushPermission(), 'unsupported');
  assert.equal(await runtime.requestPushPermission(), 'unsupported');
});
