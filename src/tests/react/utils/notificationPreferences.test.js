const {test} = require('node:test');
const assert = require('node:assert/strict');

const {
  NOTIFICATION_TYPES,
  applyNotificationPreferences,
  buildNotificationTestPayload,
  extractNotificationContacts,
  isNotificationChannelEnabled,
  isNotificationChannelAvailable,
  normalizeNotificationPreferences,
  notificationTestBlocker,
  notificationTestContent,
  resolveNotificationPreferences,
} = require('../../../react/utils/notificationPreferences');

const contacts = {
  emails: ['luiz@empresa.com', 'pessoal@exemplo.com'],
  phones: ['5511999999999', '5511888888888'],
};

test('defaults: pedido, chamado e escalação ligados em push, e-mail e WhatsApp (#243)', () => {
  const preferences = normalizeNotificationPreferences(null, contacts);
  assert.deepEqual(
    NOTIFICATION_TYPES.map(type => type.key),
    ['order', 'ticket', 'ticketEscalation'],
  );
  for (const type of NOTIFICATION_TYPES) {
    assert.equal(preferences[type.key].enabled, true);
    assert.deepEqual(preferences[type.key].channels, {
      push: true,
      email: true,
      whatsapp: true,
    });
    // First registered contact is the default destination.
    assert.equal(preferences[type.key].email, 'luiz@empresa.com');
    assert.equal(preferences[type.key].whatsapp, '5511999999999');
  }
});

test('person turns off a type or a single channel, the rest stays on', () => {
  const preferences = normalizeNotificationPreferences(
    {
      ticket: {channels: {whatsapp: false}, email: 'pessoal@exemplo.com'},
      order: {enabled: false},
    },
    contacts,
  );
  assert.equal(isNotificationChannelEnabled(preferences, 'ticket', 'push'), true);
  assert.equal(isNotificationChannelEnabled(preferences, 'ticket', 'whatsapp'), false);
  assert.equal(preferences.ticket.email, 'pessoal@exemplo.com');
  assert.equal(isNotificationChannelEnabled(preferences, 'order', 'push'), false);
  assert.equal(isNotificationChannelEnabled(preferences, 'ticketEscalation', 'email'), true);
});

test('chosen e-mail/number must be one of the registered contacts', () => {
  const preferences = normalizeNotificationPreferences(
    {ticket: {email: 'outro@fora.com', whatsapp: '+55 11 97777-7777'}},
    contacts,
  );
  assert.equal(preferences.ticket.email, 'luiz@empresa.com');
  assert.equal(preferences.ticket.whatsapp, '5511999999999');
});

test('contacts come from the session shapes, deduped and normalized', () => {
  const found = extractNotificationContacts({
    email: 'Luiz@Empresa.com',
    username: 'luiz@empresa.com',
    emails: [{email: 'pessoal@exemplo.com'}],
    phone: '11999999999',
    phones: [{ddd: '11', phone: '98888-8888'}],
  });
  assert.deepEqual(found.emails, ['luiz@empresa.com', 'pessoal@exemplo.com']);
  assert.deepEqual(found.phones, ['11999999999', '11988888888']);
});

test('preferences persist in localPreferences without losing other fields', () => {
  const user = {id: 7, localPreferences: {theme: 'light'}};
  const next = applyNotificationPreferences(
    user,
    {ticket: {channels: {email: false}}},
    contacts,
  );
  assert.equal(next.localPreferences.theme, 'light');
  assert.equal(
    next.localPreferences.notificationPreferences.ticket.channels.email,
    false,
  );
  assert.equal(
    resolveNotificationPreferences(next, contacts).ticket.channels.push,
    true,
  );
});

test('test payload pins push to this device and carries chosen destinations', () => {
  const preferences = normalizeNotificationPreferences(
    {ticketEscalation: {email: 'pessoal@exemplo.com', whatsapp: '5511888888888'}},
    contacts,
  );
  assert.deepEqual(
    buildNotificationTestPayload({
      type: 'ticketEscalation',
      channel: 'push',
      preferences,
      device: {id: 'web-7', entityId: 131},
    }),
    {
      type: 'ticketEscalation',
      channel: 'push',
      ...notificationTestContent('ticketEscalation'),
      device: 'web-7',
      deviceEntityId: '131',
    },
  );
  assert.equal(
    buildNotificationTestPayload({
      type: 'ticketEscalation',
      channel: 'email',
      preferences,
    }).email,
    'pessoal@exemplo.com',
  );
  assert.equal(
    buildNotificationTestPayload({
      type: 'ticketEscalation',
      channel: 'whatsapp',
      preferences,
    }).phone,
    '5511888888888',
  );
});

test('test without a registered destination is blocked, never faked', () => {
  const preferences = normalizeNotificationPreferences(null, {
    emails: [],
    phones: [],
  });
  assert.match(
    notificationTestBlocker({type: 'ticket', channel: 'email', preferences}),
    /e-mail cadastrado/,
  );
  assert.match(
    notificationTestBlocker({type: 'ticket', channel: 'whatsapp', preferences}),
    /número cadastrado/,
  );
  assert.equal(
    notificationTestBlocker({type: 'ticket', channel: 'push', preferences}),
    '',
  );
});

test('channel is available only when the profile has its destination (app-community#2060)', () => {
  const none = {emails: [], phones: []};
  assert.equal(isNotificationChannelAvailable('push', none), true);
  assert.equal(isNotificationChannelAvailable('email', none), false);
  assert.equal(isNotificationChannelAvailable('whatsapp', none), false);
  assert.equal(isNotificationChannelAvailable('whatsapp', undefined), false);
  const both = {emails: ['a@b.com'], phones: ['11999998888']};
  assert.equal(isNotificationChannelAvailable('email', both), true);
  assert.equal(isNotificationChannelAvailable('whatsapp', both), true);
});
