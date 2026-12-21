const {test} = require('node:test');
const assert = require('node:assert/strict');

// "Ativar notificações" (ui-common#267): states askable, blocked, unsupported, needs-install and
// registered, the activation behind the button and the push "Testar", and the settings paths.
const {
  PUSH_DEVICE_STATES,
  PUSH_STATE_REASONS,
  PushActivationError,
  activateDevicePush,
  blockedSettingsSteps,
  detectWebPlatform,
  devicePushState,
  normalizePushPermission,
  registerPushNow,
  setPushRegistrar,
} = require('../../../react/utils/pushPermissionFlow');

// expo-notifications permission objects of Android 13+.
const ANDROID_NEVER_ASKED = {granted: false, status: 'denied', canAskAgain: true};
const ANDROID_BLOCKED = {granted: false, status: 'denied', canAskAgain: false};
const ANDROID_GRANTED = {granted: true, status: 'granted', canAskAgain: true};

/** Activation with recorded effects. */
const run = async ({current, answer, saved = true, environment = {}}) => {
  const calls = {requested: 0, registered: 0};
  const state = await activateDevicePush({
    readPermission: async () => current,
    requestPermission: async () => {
      calls.requested += 1;
      return answer;
    },
    register: async () => {
      calls.registered += 1;
      if (saved instanceof Error) throw saved;
      return saved;
    },
    environment,
  });
  return {state, ...calls};
};

test('Android 13+: canAskAgain separates "never asked" from "blocked" (same status)', () => {
  assert.deepEqual(normalizePushPermission(ANDROID_NEVER_ASKED), {permission: 'default', canAskAgain: true});
  assert.deepEqual(normalizePushPermission(ANDROID_BLOCKED), {permission: 'denied', canAskAgain: false});
  assert.deepEqual(normalizePushPermission(ANDROID_GRANTED), {permission: 'granted', canAskAgain: true});
  assert.deepEqual(normalizePushPermission({status: 'undetermined', canAskAgain: true}), {permission: 'default', canAskAgain: true});
});

test('browser permission strings', () => {
  assert.equal(normalizePushPermission('default').permission, 'default');
  assert.equal(normalizePushPermission('granted').permission, 'granted');
  assert.deepEqual(normalizePushPermission('denied'), {permission: 'denied', canAskAgain: false});
  assert.equal(normalizePushPermission('unsupported').permission, 'unsupported');
  assert.equal(normalizePushPermission(undefined).permission, 'default');
});

test('device states: askable, blocked, unsupported, needs-install, unregistered and registered', () => {
  assert.equal(devicePushState(normalizePushPermission(ANDROID_NEVER_ASKED)), 'askable');
  assert.equal(devicePushState(normalizePushPermission(ANDROID_BLOCKED)), 'blocked');
  assert.equal(devicePushState({permission: 'default', canAskAgain: false}), 'blocked');
  assert.equal(devicePushState({supported: false}), 'unsupported');
  assert.equal(devicePushState({permission: 'unsupported'}), 'unsupported');
  assert.equal(devicePushState({needsInstall: true, supported: false}), 'needs-install');
  assert.equal(devicePushState({permission: 'granted'}), 'unregistered');
  assert.equal(devicePushState({permission: 'granted', registered: true}), 'registered');
  assert.deepEqual(PUSH_DEVICE_STATES, ['registered', 'unregistered', 'askable', 'blocked', 'needs-install', 'unsupported']);
  PUSH_DEVICE_STATES.forEach(state => assert.ok(PUSH_STATE_REASONS[state], state));
});

test('Android without permission: the tap shows the system prompt and registers on "Permitir"', async () => {
  const result = await run({current: ANDROID_NEVER_ASKED, answer: ANDROID_GRANTED, environment: {native: true}});
  assert.deepEqual(result, {state: 'registered', requested: 1, registered: 1});
});

test('Android denial at the prompt leads to the settings, nothing is registered', async () => {
  const result = await run({current: ANDROID_NEVER_ASKED, answer: {granted: false, status: 'denied', canAskAgain: true}});
  assert.deepEqual(result, {state: 'blocked', requested: 1, registered: 0});
});

test('Android blocked: no prompt (it would not show), the screen offers "Abrir ajustes"', async () => {
  const result = await run({current: ANDROID_BLOCKED, answer: ANDROID_GRANTED});
  assert.deepEqual(result, {state: 'blocked', requested: 0, registered: 0});
});

test('already granted (back from the settings): registers without asking', async () => {
  assert.deepEqual(await run({current: ANDROID_GRANTED}), {state: 'registered', requested: 0, registered: 1});
  assert.deepEqual(await run({current: 'granted'}), {state: 'registered', requested: 0, registered: 1});
});

test('granted but the token could not be saved stays unregistered', async () => {
  assert.equal((await run({current: 'granted', saved: false})).state, 'unregistered');
  assert.equal((await run({current: 'granted', saved: new Error('offline')})).state, 'unregistered');
});

test('PWA with "default": the tap asks and registers', async () => {
  assert.deepEqual(await run({current: 'default', answer: 'granted'}), {state: 'registered', requested: 1, registered: 1});
});

test('PWA prompt closed without an answer stays askable; "denied" is blocked', async () => {
  assert.deepEqual(await run({current: 'default', answer: 'default'}), {state: 'askable', requested: 1, registered: 0});
  assert.deepEqual(await run({current: 'default', answer: 'denied'}), {state: 'blocked', requested: 1, registered: 0});
  assert.deepEqual(await run({current: 'denied', answer: 'granted'}), {state: 'blocked', requested: 0, registered: 0});
});

test('iPhone Safari without install: explains the install, never asks', async () => {
  const result = await run({current: 'unsupported', answer: 'granted', environment: {supported: false, needsInstall: true}});
  assert.deepEqual(result, {state: 'needs-install', requested: 0, registered: 0});
  const error = new PushActivationError(result.state);
  assert.equal(error.state, 'needs-install');
  assert.match(error.message, /Tela de Início/);
});

test('browser without notification API: unsupported', async () => {
  assert.deepEqual(await run({current: 'unsupported', environment: {supported: false}}), {state: 'unsupported', requested: 0, registered: 0});
});

test('detects system and browser from the user agent', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
  const windowsEdge = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Edg/124.0';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
  assert.deepEqual(detectWebPlatform({userAgent: iphone}), {os: 'ios', browser: 'safari'});
  assert.deepEqual(detectWebPlatform({userAgent: android}), {os: 'android', browser: 'chrome'});
  assert.deepEqual(detectWebPlatform({userAgent: windowsEdge}), {os: 'windows', browser: 'edge'});
  assert.deepEqual(detectWebPlatform({userAgent: mac}), {os: 'mac', browser: 'safari'});
  assert.equal(detectWebPlatform({userAgent: mac, platform: 'MacIntel', maxTouchPoints: 5}).os, 'ios');
});

test('blocked: settings path of each system', () => {
  assert.match(blockedSettingsSteps({os: 'ios', appName: 'CONTROLE'})[0], /Ajustes do iPhone → Notificações → CONTROLE/);
  assert.match(blockedSettingsSteps({os: 'ios'})[0], /→ CONTROLE\./);
  assert.match(blockedSettingsSteps({os: 'windows', browser: 'chrome'}).join(' '), /Configurações do Windows → Sistema → Notificações → Chrome/);
  assert.match(blockedSettingsSteps({os: 'android', browser: 'chrome'})[0], /Chrome.*Permissões → Notificações/);
  assert.match(blockedSettingsSteps({os: 'android', standalone: true, appName: 'Gestor'})[0], /Apps → Gestor → Notificações/);
  assert.match(blockedSettingsSteps({os: 'mac', browser: 'safari'}).join(' '), /Ajustes do Sistema → Notificações → Safari/);
  assert.match(blockedSettingsSteps({})[0], /cadeado/);
});

test('registrar: the bridge saves the token now; nothing when no bridge or it fails', async () => {
  assert.equal(await registerPushNow(), false);
  const remove = setPushRegistrar(async () => true);
  assert.equal(await registerPushNow(), true);
  remove();
  assert.equal(await registerPushNow(), false);

  const removeFailing = setPushRegistrar(async () => {
    throw new Error('api');
  });
  assert.equal(await registerPushNow(), false);
  // A stale remover does not drop the registrar installed after it.
  const removeOk = setPushRegistrar(async () => true);
  removeFailing();
  assert.equal(await registerPushNow(), true);
  removeOk();
});
