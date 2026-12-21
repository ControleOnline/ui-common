import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// ui-common#267: wiring of "Ativar notificações" in the runtime files (they import React Native,
// so the behaviour is covered by pushPermissionFlow.test.js and the wiring here).
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

const bridge = read('../../../react/components/ManagerPushBridge.native.js');
const webService = read('../../../react/components/ConversationAlertService.web.js');
const activation = read('../../../react/utils/devicePushActivation.js');
const section = read('../../../react/components/DevicePushSection.js');
const send = read('../../../react/utils/notificationTest.js');
const banner = read('../../../react/components/PwaInstallPrompt.web.js');
const settings = read('../../../react/components/PwaAppSettingsSection.web.js');
const permissions = read('../../../react/utils/managerOrderNotifications.js');

test('Android bridge registers on demand and again when the app comes back', () => {
  assert.match(bridge, /setPushRegistrar\(\(\) => syncNativePushToken\(\)\)/);
  assert.match(bridge, /AppState\.addEventListener\('change'/);
  assert.match(bridge, /status !== lastPermissionStatusRef\.current/);
  assert.match(bridge, /syncNativePushToken\(\{ask: true\}\)/);
});

test('web push service saves the token for the activation and waits for it', () => {
  assert.match(webService, /setPushRegistrar\(/);
  assert.match(webService, /savingRef\.current/);
});

test('native permission keeps canAskAgain: askable maps to default, blocked to denied', () => {
  assert.match(permissions, /permissions\?\.canAskAgain === false/);
  assert.match(permissions, /export const getManagerOrderNotificationPermissions/);
  assert.match(permissions, /export const requestManagerOrderNotificationPermissions/);
});

test('"Abrir ajustes" opens the app notification screen, app details as fallback', () => {
  assert.match(activation, /android\.settings\.APP_NOTIFICATION_SETTINGS/);
  assert.match(activation, /android\.provider\.extra\.APP_PACKAGE/);
  assert.match(activation, /import\('expo-application'\)/);
  assert.match(activation, /Linking\.openSettings\(\)/);
  assert.match(activation, /requestPushPermission\(\)/);
});

test('"Este aparelho" shows the button with the reason and the guidance of each state', () => {
  assert.match(section, /Ativar notificações/);
  assert.match(section, /Abrir ajustes/);
  assert.match(section, /IosInstallSteps/);
  assert.match(section, /environment\.steps\.map/);
  assert.match(section, /loadDevicePushStatus\(device\)/);
  assert.match(section, /AppState\.addEventListener\('change'/);
  assert.match(section, /Testar neste aparelho/);
});

test('push "Testar" activates first and explains blocked / not installed instead of doing nothing', () => {
  assert.match(send, /if \(channel === 'push'\) \{\s*const state = await activateThisDevicePush\(\);/);
  assert.match(send, /throw new PushActivationError\(state\)/);
});

test('iPhone install steps use the Share icon and the translated texts', () => {
  assert.match(read('../../../react/components/IosInstallSteps.js'), /name="ios-share"/);
  assert.match(banner, /<IosInstallSteps/);
  assert.match(settings, /<IosInstallSteps/);
  assert.match(settings, /activateThisDevicePush\(\)/);
});
