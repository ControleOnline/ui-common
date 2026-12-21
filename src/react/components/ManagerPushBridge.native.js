import React, {useCallback, useEffect, useMemo, useRef} from 'react';
import {AppState, Platform} from 'react-native';
import * as Notifications from 'expo-notifications';
import {app_type} from '@appType';
import {useStore} from '@store';
import {
  ensureManagerOrderNotificationPermissionOnStartup,
  getManagerOrderNotificationPermissionStatus,
  isManagerAppType,
  resolveManagerOrderNotificationPreferences,
} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {
  queueNotificationNavigation,
} from '@controleonline/ui-common/src/react/utils/notificationNavigation';
import {api} from '@controleonline/ui-common/src/api';
import {
  registerDevicePushToken,
  removeDevicePushToken,
} from '@controleonline/ui-common/src/react/utils/pushTokenRegistration';
import {setPushRegistrar} from '@controleonline/ui-common/src/react/utils/pushPermissionFlow';

// Slot written by PUT /notifications/push-token (ui-common#243, api-platform-integration#375).
const PUSH_APP_KEY = 'manager';
const PUSH_PLATFORM = 'android';

const normalizeText = value => String(value || '').trim();

const isPlainObject = value =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const extractOrderIdFromResponse = response => {
  const data = response?.notification?.request?.content?.data || {};
  const candidate =
    data?.orderId ||
    data?.order_id ||
    data?.order ||
    data?.id ||
    data?.orderDetailsId ||
    '';

  return normalizeText(candidate).replace(/\D+/g, '');
};

const extractManagerPushToken = metadata =>
  normalizeText(
    metadata?.pushTokens?.manager?.android?.deviceToken || '',
  );

// Requests push (app-community#1598) target a person: the signed-in person is stored with the token.
const peopleIdOf = user =>
  normalizeText(user?.people?.['@id'] || user?.people?.id || user?.people || '').replace(/\D+/g, '');

const extractTaskIdFromResponse = response => {
  const data = response?.notification?.request?.content?.data || {};
  return normalizeText(data?.taskId || data?.task_id || '').replace(/\D+/g, '');
};

const mergeManagerPushTokenMetadata = (metadata, deviceToken, peopleId = '') => {
  const normalizedMetadata = isPlainObject(metadata) ? metadata : {};
  const nextMetadata = {
    ...normalizedMetadata,
  };

  const pushTokens = isPlainObject(normalizedMetadata.pushTokens)
    ? {...normalizedMetadata.pushTokens}
    : {};
  const managerTokens = isPlainObject(pushTokens.manager)
    ? {...pushTokens.manager}
    : {};
  const androidTokens = isPlainObject(managerTokens.android)
    ? {...managerTokens.android}
    : {};

  if (normalizeText(deviceToken)) {
    androidTokens.deviceToken = normalizeText(deviceToken);
    if (peopleId) {
      androidTokens.peopleId = String(peopleId);
    } else {
      delete androidTokens.peopleId;
    }
    managerTokens.android = androidTokens;
    pushTokens.manager = managerTokens;
    nextMetadata.pushTokens = pushTokens;
    return nextMetadata;
  }

  delete androidTokens.deviceToken;
  delete androidTokens.peopleId;
  if (Object.keys(androidTokens).length > 0) {
    managerTokens.android = androidTokens;
  } else {
    delete managerTokens.android;
  }

  if (Object.keys(managerTokens).length > 0) {
    pushTokens.manager = managerTokens;
  } else {
    delete pushTokens.manager;
  }

  if (Object.keys(pushTokens).length > 0) {
    nextMetadata.pushTokens = pushTokens;
  } else {
    delete nextMetadata.pushTokens;
  }

  return nextMetadata;
};

const ManagerPushBridge = ({device, setDevice}) => {
  const authStore = useStore('auth');
  const deviceStore = useStore('device');

  const authGetters = authStore.getters;
  const deviceActions = deviceStore.actions;

  const {isLogged, sessionChecked, user} = authGetters;
  // Manager and CRM receive order/request pushes.
  const isManagerRuntime = isManagerAppType(app_type) || String(app_type || '').toUpperCase() === 'CRM';
  const peopleId = peopleIdOf(user);
  const pushPreferences = useMemo(
    () => resolveManagerOrderNotificationPreferences(user),
    [user],
  );
  const pushEnabled = isManagerRuntime && pushPreferences.pushEnabled;

  const currentDeviceRef = useRef(device || {});
  const pushTokenListenerRef = useRef(null);
  const notificationResponseListenerRef = useRef(null);
  const lastPermissionStatusRef = useRef('');

  const persistLocalDevice = useCallback(
    nextDevice => {
      if (!nextDevice?.id) {
        return;
      }

      const currentSerializedDevice = JSON.stringify(
        currentDeviceRef.current || {},
      );
      const nextSerializedDevice = JSON.stringify(nextDevice || {});
      if (currentSerializedDevice === nextSerializedDevice) {
        return;
      }

      currentDeviceRef.current = nextDevice;
      setDevice(nextDevice);
      localStorage.setItem('device', JSON.stringify(nextDevice));
      deviceActions.setItem(nextDevice);
    },
    [deviceActions, setDevice],
  );

  const applyManagerPushToken = useCallback(
    async (deviceToken, {persistImmediately = false} = {}) => {
      const currentDevice = currentDeviceRef.current || {};
      if (!currentDevice?.id) {
        return false;
      }

      const normalizedToken = normalizeText(deviceToken);
      const currentToken = extractManagerPushToken(currentDevice?.metadata);
      const currentPeopleId = normalizeText(
        currentDevice?.metadata?.pushTokens?.manager?.android?.peopleId || '',
      );

      if (
        !persistImmediately &&
        normalizedToken &&
        currentToken === normalizedToken &&
        currentPeopleId === peopleId
      ) {
        return true;
      }

      if (!persistImmediately && !normalizedToken && !currentToken) {
        return true;
      }

      if (persistImmediately && !normalizedToken && !currentToken) {
        return true;
      }

      if (!persistImmediately) {
        persistLocalDevice({
          ...currentDevice,
          metadata: mergeManagerPushTokenMetadata(
            currentDevice?.metadata,
            normalizedToken,
            peopleId,
          ),
        });
        return true;
      }

      // The API writes the token for the signed-in person by the local device
      // id, without the device entity id nor a company admin link: the old
      // PUT /devices/{id} left non-admins without a token (ui-common#243).
      const params = {
        app: PUSH_APP_KEY,
        platform: PUSH_PLATFORM,
        token: normalizedToken,
        device: currentDevice,
      };
      try {
        if (normalizedToken) {
          await registerDevicePushToken(api, params);
        } else {
          await removeDevicePushToken(api, params);
        }
      } catch (error) {
        console.warn('Erro ao gravar o push token do Gestor', error?.message || error);
        return false;
      }

      // Local copy only after the server accepted, so a failed write is retried.
      persistLocalDevice({
        ...currentDevice,
        metadata: mergeManagerPushTokenMetadata(
          currentDevice?.metadata,
          normalizedToken,
          peopleId,
        ),
      });

      return true;
    },
    [persistLocalDevice, peopleId],
  );

  useEffect(() => {
    currentDeviceRef.current = device || {};
  }, [device]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !isManagerRuntime) {
      return;
    }

    global.clearManagerPushTokenOnLogout = () =>
      applyManagerPushToken('', {persistImmediately: true});

    return () => {
      if (global.clearManagerPushTokenOnLogout) {
        delete global.clearManagerPushTokenOnLogout;
      }
    };
  }, [applyManagerPushToken]);

  const attachNotificationListeners = useCallback(() => {
    if (!pushTokenListenerRef.current) {
      pushTokenListenerRef.current = Notifications.addPushTokenListener(
        token => {
          const nextListenerToken = normalizeText(token?.data);
          if (!nextListenerToken) {
            return;
          }

          void applyManagerPushToken(nextListenerToken, {
            persistImmediately: true,
          });
        },
      );
    }

    if (!notificationResponseListenerRef.current) {
      notificationResponseListenerRef.current =
        Notifications.addNotificationResponseReceivedListener(response => {
          const taskId = extractTaskIdFromResponse(response);
          if (taskId) {
            queueNotificationNavigation('TicketConversation', {taskId});
            return;
          }
          const orderId = extractOrderIdFromResponse(response);
          if (!orderId) {
            return;
          }

          queueNotificationNavigation('OrderDetails', {id: orderId});

          if (typeof Notifications.clearLastNotificationResponseAsync === 'function') {
            Notifications.clearLastNotificationResponseAsync().catch(() => {});
          }
        });
    }
  }, [applyManagerPushToken]);

  /*
   * Saves (or clears) this device's token from the current permission. ask=true shows the system
   * prompt when it can still show (app start); the "Ativar notificações" flow asks by itself and
   * then calls this through the registrar, so a granted permission is registered without reopening
   * the app (ui-common#267). Resolves true when the API has the token.
   */
  const syncNativePushToken = useCallback(
    async ({ask = false} = {}) => {
      if (!currentDeviceRef.current?.id) {
        return false;
      }

      const currentToken = extractManagerPushToken(
        currentDeviceRef.current?.metadata,
      );

      if (!isLogged) {
        if (currentToken) {
          await applyManagerPushToken('', {persistImmediately: true});
        }
        return false;
      }

      const permissionStatus = ask
        ? await ensureManagerOrderNotificationPermissionOnStartup()
        : await getManagerOrderNotificationPermissionStatus();
      lastPermissionStatusRef.current = permissionStatus;

      if (permissionStatus !== 'granted' || !pushEnabled) {
        if (currentToken) {
          await applyManagerPushToken('', {persistImmediately: true});
        }
        return false;
      }

      const devicePushToken = await Notifications.getDevicePushTokenAsync();
      const nextToken = normalizeText(devicePushToken?.data);
      const saved = await applyManagerPushToken(nextToken, {
        persistImmediately: true,
      });

      if (nextToken) {
        attachNotificationListeners();
      }

      return Boolean(nextToken) && saved;
    },
    [applyManagerPushToken, attachNotificationListeners, isLogged, pushEnabled],
  );

  useEffect(() => {
    if (
      Platform.OS !== 'android' ||
      !isManagerRuntime ||
      !sessionChecked ||
      !currentDeviceRef.current?.id
    ) {
      return;
    }

    let cancelled = false;

    const configurePushSupport = async () => {
      const registered = await syncNativePushToken({ask: true});

      if (cancelled || !registered) {
        return;
      }

      if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
        const lastResponse = await Notifications.getLastNotificationResponseAsync();
        const orderId = extractOrderIdFromResponse(lastResponse);

        if (!cancelled && orderId) {
          queueNotificationNavigation('OrderDetails', {id: orderId});

          if (typeof Notifications.clearLastNotificationResponseAsync === 'function') {
            Notifications.clearLastNotificationResponseAsync().catch(() => {});
          }
        }
      }
    };

    configurePushSupport().catch(error => {
      console.warn('Erro ao inicializar push nativo do Gestor', error);
    });

    return () => {
      cancelled = true;

      if (pushTokenListenerRef.current) {
        pushTokenListenerRef.current.remove();
        pushTokenListenerRef.current = null;
      }

      if (notificationResponseListenerRef.current) {
        notificationResponseListenerRef.current.remove();
        notificationResponseListenerRef.current = null;
      }
    };
  }, [
    syncNativePushToken,
    device?.id,
    device?.entityId,
    device?.apiId,
    isManagerRuntime,
    sessionChecked,
  ]);

  // "Ativar notificações" (NotificationsPage) saves the token through this bridge right after the
  // permission is granted (ui-common#267).
  useEffect(() => {
    if (Platform.OS !== 'android' || !isManagerRuntime || !isLogged) {
      return undefined;
    }

    return setPushRegistrar(() => syncNativePushToken());
  }, [isLogged, isManagerRuntime, syncNativePushToken]);

  // Back from the system settings: when the permission changed, register (or clear) at once.
  useEffect(() => {
    if (
      Platform.OS !== 'android' ||
      !isManagerRuntime ||
      !isLogged ||
      typeof AppState?.addEventListener !== 'function'
    ) {
      return undefined;
    }

    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active') {
        return;
      }

      getManagerOrderNotificationPermissionStatus()
        .then(status => {
          if (status !== lastPermissionStatusRef.current) {
            return syncNativePushToken();
          }
          return null;
        })
        .catch(error => {
          console.warn('Erro ao conferir a permissão de push do Gestor', error);
        });
    });

    return () => subscription?.remove?.();
  }, [isLogged, isManagerRuntime, syncNativePushToken]);

  return null;
};

export default ManagerPushBridge;
