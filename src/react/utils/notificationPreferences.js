/*
 * Personal (pessoa fisica) notification preferences, ui-common#243.
 *
 * One entry per notification type (order, ticket, ticket escalation); each
 * type can be turned off as a whole or per channel (push, e-mail, WhatsApp).
 * E-mail/WhatsApp carry the chosen destination among the contacts already
 * registered for the person. Everything defaults to enabled, as ordered:
 * the person only turns off what they do not want.
 *
 * Persisted today in user.localPreferences (same pattern as
 * managerOrderNotifications) and mirrored to the API when the backend
 * endpoint exists; see docs/technical/Notification-Preferences-Backend-Contract.md.
 * Covered by src/tests/react/utils/notificationPreferences.test.js.
 */

const NOTIFICATION_PREFERENCES_KEY = 'notificationPreferences';

const NOTIFICATION_TYPES = [
  {
    key: 'order',
    label: 'Pedidos',
    description: 'Pedido novo, mudança de status e cancelamento.',
    icon: 'receipt-long',
  },
  {
    key: 'ticket',
    label: 'Chamados',
    description: 'Chamado novo e respostas nos chamados em que você participa.',
    icon: 'support-agent',
  },
  {
    key: 'ticketEscalation',
    label: 'Escalação de chamado',
    description:
      'Chamado sem resposta do responsável pelo tempo configurado.',
    icon: 'priority-high',
  },
];

const NOTIFICATION_CHANNELS = [
  {key: 'push', label: 'Push neste aparelho', icon: 'notifications-active'},
  {key: 'email', label: 'E-mail', icon: 'mail'},
  {key: 'whatsapp', label: 'WhatsApp', icon: 'chat'},
];

const normalizeText = value => String(value ?? '').trim();
const isPlainObject = value =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const normalizeBoolean = (value, fallback = true) => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return (
    value === true ||
    value === 1 ||
    value === '1' ||
    normalizeText(value).toLowerCase() === 'true'
  );
};

const normalizeEmail = value => normalizeText(value).toLowerCase();

const normalizePhone = value => normalizeText(value).replace(/\D+/g, '');

const isValidEmail = value =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));

const defaultTypePreferences = () => ({
  enabled: true,
  channels: {push: true, email: true, whatsapp: true},
  email: '',
  whatsapp: '',
});

const DEFAULT_NOTIFICATION_PREFERENCES = Object.fromEntries(
  NOTIFICATION_TYPES.map(type => [type.key, defaultTypePreferences()]),
);

const uniqueNormalized = (values, normalize) => {
  const seen = new Set();
  const result = [];
  for (const value of values || []) {
    const normalized = normalize(value);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
};

/**
 * E-mails/phones the person already has registered, from every shape the
 * session/profile payloads use. WhatsApp choices are these numbers.
 */
const extractNotificationContacts = (user, extra = {}) => {
  const emails = uniqueNormalized(
    [
      user?.email,
      user?.username,
      ...(Array.isArray(user?.emails) ? user.emails : []),
      ...(Array.isArray(user?.people?.email) ? user.people.email : []),
      ...(Array.isArray(extra?.emails) ? extra.emails : []),
    ].map(item =>
      isPlainObject(item) ? item.email || item.value || item.address : item,
    ),
    normalizeEmail,
  ).filter(isValidEmail);

  const phones = uniqueNormalized(
    [
      user?.phone,
      ...(Array.isArray(user?.phones) ? user.phones : []),
      ...(Array.isArray(user?.people?.phone) ? user.people.phone : []),
      ...(Array.isArray(extra?.phones) ? extra.phones : []),
    ].map(item => {
      if (!isPlainObject(item)) return item;
      if (item.value) return item.value;
      const ddd = normalizePhone(item.ddd || item.code || '');
      const number = normalizePhone(item.phone || item.number || '');
      return ddd && number && !number.startsWith(ddd)
        ? `${ddd}${number}`
        : number || ddd;
    }),
    normalizePhone,
  ).filter(phone => phone.length >= 10);

  return {emails, phones};
};

/**
 * Fills defaults (everything on), drops unknown types/channels and keeps the
 * chosen e-mail/number only when it is one of the registered contacts
 * (falling back to the first registered one, so a test always has a target).
 */
const normalizeNotificationPreferences = (input, contacts = {}) => {
  const source = isPlainObject(input) ? input : {};
  const emails = uniqueNormalized(contacts?.emails, normalizeEmail);
  const phones = uniqueNormalized(contacts?.phones, normalizePhone);

  return Object.fromEntries(
    NOTIFICATION_TYPES.map(type => {
      const stored = isPlainObject(source[type.key]) ? source[type.key] : {};
      const storedChannels = isPlainObject(stored.channels)
        ? stored.channels
        : {};
      const chosenEmail = normalizeEmail(stored.email);
      const chosenPhone = normalizePhone(stored.whatsapp);
      return [
        type.key,
        {
          enabled: normalizeBoolean(stored.enabled, true),
          channels: {
            push: normalizeBoolean(storedChannels.push, true),
            email: normalizeBoolean(storedChannels.email, true),
            whatsapp: normalizeBoolean(storedChannels.whatsapp, true),
          },
          email:
            chosenEmail && (!emails.length || emails.includes(chosenEmail))
              ? chosenEmail
              : emails[0] || '',
          whatsapp:
            chosenPhone && (!phones.length || phones.includes(chosenPhone))
              ? chosenPhone
              : phones[0] || '',
        },
      ];
    }),
  );
};

const getUserLocalPreferences = user =>
  isPlainObject(user?.localPreferences) ? user.localPreferences : {};

const resolveNotificationPreferences = (user, contacts) =>
  normalizeNotificationPreferences(
    getUserLocalPreferences(user)[NOTIFICATION_PREFERENCES_KEY],
    contacts || extractNotificationContacts(user),
  );

/** New user object with the preferences stored, other local prefs kept. */
const applyNotificationPreferences = (user, preferences, contacts) => ({
  ...(user || {}),
  localPreferences: {
    ...getUserLocalPreferences(user),
    [NOTIFICATION_PREFERENCES_KEY]: normalizeNotificationPreferences(
      preferences,
      contacts || extractNotificationContacts(user),
    ),
  },
});

const isNotificationChannelEnabled = (preferences, typeKey, channelKey) => {
  const type = normalizeNotificationPreferences(preferences)[typeKey];
  return Boolean(type?.enabled && type?.channels?.[channelKey]);
};

/**
 * A channel only works when the profile has a destination for it: e-mail needs
 * a registered e-mail, WhatsApp a registered phone; push needs nothing. The
 * screen shows an unavailable channel off and disabled, with no test button,
 * and points to the profile instead (app-community#2060 Design/UX review).
 */
const isNotificationChannelAvailable = (channelKey, contacts = {}) => {
  if (channelKey === 'email') return (contacts?.emails || []).length > 0;
  if (channelKey === 'whatsapp') return (contacts?.phones || []).length > 0;
  return true;
};

const notificationTypeLabel = typeKey =>
  NOTIFICATION_TYPES.find(type => type.key === typeKey)?.label || typeKey;

const notificationChannelLabel = channelKey =>
  NOTIFICATION_CHANNELS.find(channel => channel.key === channelKey)?.label ||
  channelKey;

/** Title/body of the [TESTE] message of each type, same on every channel. */
const notificationTestContent = typeKey => {
  const label = notificationTypeLabel(typeKey);
  return {
    title: `[TESTE] ${label}`,
    body: `Teste de notificação de ${label.toLowerCase()}: se você está vendo isto, este canal chega até você.`,
  };
};

/**
 * Payload of POST /notifications/test (backend contract). The device fields
 * pin a push test to this very device instead of every device of the person.
 */
const buildNotificationTestPayload = ({
  type,
  channel,
  preferences,
  device,
} = {}) => {
  const normalized = normalizeNotificationPreferences(preferences);
  const typePreferences = normalized[type] || defaultTypePreferences();
  const deviceEntityId = normalizeText(
    device?.entityId || device?.apiId || device?.['@id'],
  ).replace(/\D+/g, '');
  const payload = {
    type,
    channel,
    ...notificationTestContent(type),
  };
  if (channel === 'email') payload.email = typePreferences.email;
  if (channel === 'whatsapp') payload.phone = typePreferences.whatsapp;
  if (channel === 'push') {
    if (device?.id) payload.device = normalizeText(device.id);
    if (deviceEntityId) payload.deviceEntityId = deviceEntityId;
  }
  return payload;
};

/** Why a test cannot run yet ('' when it can). Never fakes a send. */
const notificationTestBlocker = ({type, channel, preferences} = {}) => {
  const normalized = normalizeNotificationPreferences(preferences);
  const typePreferences = normalized[type];
  if (!typePreferences) return 'Tipo de notificação desconhecido.';
  if (channel === 'email' && !isValidEmail(typePreferences.email)) {
    return 'Escolha um e-mail cadastrado para receber o teste.';
  }
  if (channel === 'whatsapp' && normalizePhone(typePreferences.whatsapp).length < 10) {
    return 'Escolha um número cadastrado para receber o teste no WhatsApp.';
  }
  return '';
};

module.exports = {
  NOTIFICATION_PREFERENCES_KEY,
  NOTIFICATION_TYPES,
  NOTIFICATION_CHANNELS,
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeEmail,
  normalizePhone,
  isValidEmail,
  extractNotificationContacts,
  normalizeNotificationPreferences,
  resolveNotificationPreferences,
  applyNotificationPreferences,
  isNotificationChannelEnabled,
  isNotificationChannelAvailable,
  notificationTypeLabel,
  notificationChannelLabel,
  notificationTestContent,
  buildNotificationTestPayload,
  notificationTestBlocker,
};
