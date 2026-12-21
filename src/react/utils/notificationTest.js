/*
 * Sending side of the profile notification tests (ui-common#243).
 *
 * The real send is the backend's job (FCM/e-mail/WhatsApp credentials live
 * there): POST /notifications/test, see
 * docs/technical/Notification-Preferences-Backend-Contract.md. Until that
 * endpoint answers, a push test still shows a local notification on this
 * very device (permission + display proof) and says so; e-mail/WhatsApp
 * tests report the missing backend instead of pretending they were sent.
 *
 * A push test first runs "Ativar notificações" (ui-common#267): without the
 * permission it shows the system prompt when it can and registers the token
 * at once; blocked, not installed (iPhone) or unsupported rejects with a
 * PushActivationError whose state the screen turns into the right guidance.
 */
import {Platform} from 'react-native';
import {api} from '@controleonline/ui-common/src/api';
import {
  getManagerOrderNotificationPermissionStatus,
} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {activateThisDevicePush} from '@controleonline/ui-common/src/react/utils/devicePushActivation';
import {PushActivationError} from '@controleonline/ui-common/src/react/utils/pushPermissionFlow';
import {
  buildNotificationTestPayload,
  notificationChannelLabel,
  notificationTestBlocker,
  notificationTestContent,
  notificationTypeLabel,
} from '@controleonline/ui-common/src/react/utils/notificationPreferences';

export const NOTIFICATION_TEST_ENDPOINT = '/notifications/test';
export const NOTIFICATION_PREFERENCES_ENDPOINT = '/notifications/preferences';
export const PUSH_STATUS_ENDPOINT = '/notifications/push-status';

const isMissingEndpoint = error =>
  [404, 405, 501].includes(Number(error?.status || error?.code || 0));

/** Local notification on this device only (web Notification / expo). */
export const showLocalTestNotification = async ({type} = {}) => {
  const {title, body} = notificationTestContent(type);
  const permission = await getManagerOrderNotificationPermissionStatus();
  if (permission !== 'granted') {
    throw new PushActivationError(
      permission === 'unsupported' ? 'unsupported' : 'blocked',
    );
  }

  if (Platform.OS === 'web') {
    const WebNotification = globalThis.Notification;
    const notification = new WebNotification(title, {
      body,
      tag: `notification-test-${type}`,
      renotify: true,
    });
    if (notification && typeof notification.close === 'function') {
      setTimeout(() => {
        try {
          notification.close();
        } catch {
          // Some browsers block manual close; the notification already showed.
        }
      }, 8000);
    }
    return true;
  }

  const Notifications = await import('expo-notifications').then(
    module => module?.default || module,
  );
  await Notifications.scheduleNotificationAsync({
    content: {title, body, data: {event: 'notification.test', type}},
    trigger: null,
  });
  return true;
};

/**
 * Runs one test (type + channel). Resolves with a human message describing
 * exactly what happened; rejects only when nothing was delivered/shown.
 */
export const sendNotificationTest = async ({
  type,
  channel,
  preferences,
  device,
} = {}) => {
  const blocker = notificationTestBlocker({type, channel, preferences});
  if (blocker) {
    throw new Error(blocker);
  }

  const payload = buildNotificationTestPayload({
    type,
    channel,
    preferences,
    device,
  });
  const label = `${notificationTypeLabel(type)} por ${notificationChannelLabel(channel).toLowerCase()}`;

  if (channel === 'push') {
    const state = await activateThisDevicePush();
    if (!['registered', 'unregistered'].includes(state)) {
      throw new PushActivationError(state);
    }
  }

  try {
    await api.post(NOTIFICATION_TEST_ENDPOINT, payload);
    return `Teste de ${label} enviado pelo servidor. Confira se chegou.`;
  } catch (error) {
    if (!isMissingEndpoint(error)) {
      throw new Error(
        error?.message || `Não foi possível enviar o teste de ${label}.`,
      );
    }
    if (channel !== 'push') {
      throw new Error(
        `O servidor ainda não tem o endpoint de teste de ${label} ` +
          `(${NOTIFICATION_TEST_ENDPOINT}); nada foi enviado.`,
      );
    }
    await showLocalTestNotification({type});
    return (
      `Notificação local de teste exibida neste aparelho. O envio push pelo ` +
      `servidor (${NOTIFICATION_TEST_ENDPOINT}) ainda não está disponível.`
    );
  }
};

/** Server copy of the preferences, or null while the endpoint is missing. */
export const loadServerNotificationPreferences = async () => {
  try {
    const response = await api.get(NOTIFICATION_PREFERENCES_ENDPOINT);
    return response?.preferences || response || null;
  } catch {
    return null;
  }
};

/** True when the server stored them; false while only localPreferences has them. */
export const saveServerNotificationPreferences = async preferences => {
  try {
    await api.put(NOTIFICATION_PREFERENCES_ENDPOINT, {preferences});
    return true;
  } catch (error) {
    if (isMissingEndpoint(error)) {
      return false;
    }
    throw error;
  }
};

/**
 * Push registration of this very device for the signed-in person
 * (GET /notifications/push-status, api-platform-integration#375): 'registered',
 * 'missing' (no token of the person here yet) or 'unknown' (endpoint missing,
 * offline or no local device id). Never exposes the token, only tokenHash.
 */
export const loadDevicePushStatus = async device => {
  const deviceId = String(device?.id || '').trim();
  if (!deviceId) return {state: 'unknown', entries: []};
  try {
    const response = await api.get(
      `${PUSH_STATUS_ENDPOINT}?device=${encodeURIComponent(deviceId)}`,
    );
    const entries = Array.isArray(response?.entries) ? response.entries : [];
    return {
      state: response?.registeredForMe ? 'registered' : 'missing',
      entries: entries.filter(entry => entry?.mine),
    };
  } catch {
    return {state: 'unknown', entries: []};
  }
};
