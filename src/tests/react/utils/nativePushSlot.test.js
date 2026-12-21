const {test} = require('node:test');
const assert = require('node:assert/strict');

const {
  mergePushSlot,
  nativePushAppKey,
  normalizePhoneId,
  readNativePhoneId,
  readPushSlot,
} = require('../../../react/utils/nativePushSlot');
const {buildPushTokenPayload} = require('../../../react/utils/pushTokenRegistration');

const PHONE = '6f1c2a4e-8b3d-4e5f-9a7b-1c2d3e4f5a6b';

test('each app has its own key: manager for the Gestor, crm for the CRM (ui-common#276)', () => {
  assert.equal(nativePushAppKey('MANAGER'), 'manager');
  assert.equal(nativePushAppKey('crm'), 'crm');
  assert.equal(nativePushAppKey(' CRM '), 'crm');
});

test('phoneId comes from the native runtime when it answers a UUID', async () => {
  assert.equal(await readNativePhoneId({getPhoneId: async () => PHONE.toUpperCase()}), PHONE);
  assert.equal(await readNativePhoneId({getPhoneId: () => PHONE}), PHONE);
});

test('older native build, null, error, garbage or no answer: no phoneId and no error', async () => {
  assert.equal(await readNativePhoneId(undefined), '');
  assert.equal(await readNativePhoneId({}), '');
  assert.equal(await readNativePhoneId({getPhoneId: async () => null}), '');
  assert.equal(await readNativePhoneId({getPhoneId: async () => 'ok'}), '');
  assert.equal(await readNativePhoneId({getPhoneId: async () => { throw new Error('socket'); }}), '');
  assert.equal(await readNativePhoneId({getPhoneId: () => { throw new Error('sync'); }}), '');
  assert.equal(await readNativePhoneId({getPhoneId: () => new Promise(() => {})}, {timeoutMs: 10}), '');
  assert.equal(normalizePhoneId(42), '');
});

test('the Gestor and the CRM register with the same phoneId; without it the payload is as before', () => {
  const device = {id: 'local-1'};
  assert.deepEqual(
    buildPushTokenPayload({app: 'crm', platform: 'android', token: 't', device, phoneId: PHONE}),
    {app: 'crm', platform: 'android', device: 'local-1', token: 't', phoneId: PHONE},
  );
  assert.deepEqual(
    buildPushTokenPayload({app: 'manager', platform: 'android', token: 't', device, phoneId: ''}),
    {app: 'manager', platform: 'android', device: 'local-1', token: 't'},
  );
  assert.deepEqual(
    buildPushTokenPayload({app: 'crm', platform: 'android', token: '', device, phoneId: PHONE}, {requireToken: false}),
    {app: 'crm', platform: 'android', device: 'local-1'},
  );
});

test('the CRM reads its old copy under manager once and moves it to crm on the next write', () => {
  const legacy = {printer: 1, pushTokens: {manager: {android: {deviceToken: 'crm-token', peopleId: '7'}}}};

  assert.deepEqual(readPushSlot(legacy, 'crm'), {deviceToken: 'crm-token', peopleId: '7', phoneId: ''});

  const moved = mergePushSlot(legacy, 'crm', {deviceToken: 'crm-token', peopleId: '7', phoneId: PHONE});
  assert.deepEqual(moved, {printer: 1, pushTokens: {crm: {android: {deviceToken: 'crm-token', peopleId: '7', phoneId: PHONE}}}});
  assert.deepEqual(readPushSlot(moved, 'crm'), {deviceToken: 'crm-token', peopleId: '7', phoneId: PHONE});

  // Logout clears both.
  assert.deepEqual(mergePushSlot(legacy, 'crm', {deviceToken: ''}), {printer: 1});
});

test('the Gestor keeps the manager key and other slots are untouched', () => {
  const metadata = {pushTokens: {crm: {web: {deviceToken: 'browser'}}}};
  const written = mergePushSlot(metadata, 'manager', {deviceToken: 'gestor', peopleId: 8, phoneId: 'bad'});

  assert.deepEqual(written.pushTokens, {
    crm: {web: {deviceToken: 'browser'}},
    manager: {android: {deviceToken: 'gestor', peopleId: '8'}},
  });
  assert.deepEqual(readPushSlot(written, 'manager'), {deviceToken: 'gestor', peopleId: '8', phoneId: ''});
  assert.deepEqual(mergePushSlot(written, 'manager', {}), {pushTokens: {crm: {web: {deviceToken: 'browser'}}}});
  assert.deepEqual(readPushSlot({}, 'crm'), {deviceToken: '', peopleId: '', phoneId: ''});
});

test('a different phoneId than the registered one is visible to the bridge (re-register)', () => {
  const registered = mergePushSlot({}, 'crm', {deviceToken: 't', peopleId: '7', phoneId: PHONE});
  const other = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  assert.notEqual(readPushSlot(registered, 'crm').phoneId, other);
  assert.equal(readPushSlot(registered, 'crm').phoneId, PHONE);
});
