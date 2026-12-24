import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// ui-common#243: profile test button + personal notifications screen.
const read = path =>
  fs.readFileSync(new URL(path, import.meta.url), 'utf8');

const page = read('../../../react/pages/NotificationsPage.js');
const profileActions = read(
  '../../../react/components/ProfileNotificationActions.js',
);
const routes = read('../../../react/router/routes.js');
const send = read('../../../react/utils/notificationTest.js');
const deviceSection = read('../../../react/components/DevicePushSection.js');

test('profile shows a single Notificações entry (ui-people#57)', () => {
  assert.match(profileActions, /NOTIFICATIONS_LABEL = 'Notificações'/);
  assert.match(profileActions, /navigate\?\.\('NotificationsPage'\)/);
  assert.doesNotMatch(profileActions, /Testar notificações/);
  assert.equal((profileActions.match(/<TouchableOpacity/g) || []).length, 1);
});

test('NotificationsPage has the device block: push status, own test and order alerts', () => {
  // The block lives in DevicePushSection since ui-common#267.
  assert.match(page, /<DevicePushSection/);
  assert.match(deviceSection, /Este aparelho/);
  assert.match(deviceSection, /loadDevicePushStatus\(device\)/);
  assert.match(page, /handleTest\('ticket', 'push'\)/);
  assert.match(deviceSection, /Testar neste aparelho/);
  assert.match(page, /navigate\?\.\('ManagerOrderNotificationsPage'\)/);
  assert.match(page, /isManagerAppType\(app_type\)/);
  assert.match(send, /PUSH_STATUS_ENDPOINT = '\/notifications\/push-status'/);
});

test('NotificationsPage is a registered common route', () => {
  assert.match(routes, /name: 'NotificationsPage'/);
  assert.match(routes, /title: 'Notificações'/);
});

test('screen covers types, channels, contact choice and per-channel tests', () => {
  assert.match(page, /NOTIFICATION_TYPES\.map/);
  assert.match(page, /NOTIFICATION_CHANNELS\.map/);
  assert.match(page, /Receber no e-mail/);
  assert.match(page, /Receber no número/);
  assert.match(page, /Testar \{channel\.key === 'push'/);
  assert.match(page, /Salvar configuração/);
  assert.match(page, /Tudo vem ligado/);
});

test('send goes to the backend contract, local push fallback is labelled', () => {
  assert.match(send, /NOTIFICATION_TEST_ENDPOINT = '\/notifications\/test'/);
  assert.match(send, /NOTIFICATION_PREFERENCES_ENDPOINT = '\/notifications\/preferences'/);
  assert.match(send, /Notificação local de teste exibida neste aparelho/);
  assert.match(send, /nada foi enviado/);
});

test('NotificationsPage colors come from theme tokens with hex fallbacks (ui-common#280)', () => {
  const styles = read('../../../react/pages/NotificationsPage.styles.js');
  // colors.white maps to an unset --co-theme-white on web and renders black text.
  assert.doesNotMatch(styles, /colors\.white/);
  assert.doesNotMatch(page, /colors\.white/);
  assert.doesNotMatch(styles, /#93C5FD|#CBD5E1', fontSize: 14/);
  assert.match(styles, /\$\{value\.slice\(0, -1\)\}, \$\{fallback\}\)/);
  for (const token of [
    'homeMetricPrimaryBackground',
    'homeMetricPrimaryText',
    'homeMetricPrimarySecondaryText',
    'cardBackground',
    'buttonBackground',
    'buttonText',
  ]) {
    assert.match(styles, new RegExp(`themeColor\\('${token}'`));
  }
  assert.match(styles, /heroTitle: \{\n\s+color: notificationColors\.heroTitle/);
  assert.match(styles, /heroCard: \{\n\s+backgroundColor: notificationColors\.heroBackground/);
});

test('type hint follows the type switch (app-community#2060 Design/UX)', () => {
  assert.doesNotMatch(page, /Desligado, nenhum canal deste tipo avisa você/);
  assert.match(
    page,
    /typePreferences\.enabled\s*\?\s*type\.description\s*:\s*'Desligado\. Você não recebe estes avisos\.'/,
  );
});

test('channel without contact is off, disabled, untestable and links to the profile', () => {
  const styles = read('../../../react/pages/NotificationsPage.styles.js');
  assert.match(page, /isNotificationChannelAvailable\(\s*channel\.key,\s*contacts,?\s*\)/);
  assert.match(page, /disabled=\{!available \|\| !typePreferences\.enabled\}/);
  assert.match(page, /NOTIFICATION_CHANNELS\.filter\(channel =>\s*isNotificationChannelAvailable/);
  assert.match(page, /Nenhum telefone no perfil\./);
  assert.match(page, /Nenhum e-mail no perfil\./);
  assert.match(page, /Adicionar no perfil/);
  assert.match(page, /navigate\?\.\('ProfilePage'\)/);
  // Empty state uses secondary text, not the old warning brown.
  assert.doesNotMatch(styles, /#92400E/);
  assert.match(styles, /emptyHint: \{color: notificationColors\.secondaryText/);
});
