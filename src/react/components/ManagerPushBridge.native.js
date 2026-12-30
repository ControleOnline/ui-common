import React, {useCallback, useEffect, useMemo, useRef} from 'react';
import {AppState, NativeModules, Platform} from 'react-native';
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
import {
  mergePushSlot,
  nativePushAppKey,
  PUSH_PLATFORM,
  readNativePhoneId,
  readPushSlot,
} from '@controleonline/ui-common/src/react/utils/nativePushSlot';

// Slot written by PUT /notifications/push-token (ui-common#243, api-platform-integration#375):
// each app under its own key, manager for the Gestor and crm for the CRM (ui-common#276).
const PUSH_APP_KEY = nativePushAppKey(app_type);

// phoneId shared by every app on the phone (app-community#2129); '' on older native builds.
const nativePhoneId = () => readNativePhoneId(NativeModules?.BackgroundRuntime);

const normalizeText = value => String(value || '').trim();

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

// Requests push (app-community#1598) target a person: the signed-in person is stored with the token.
const peopleIdOf = user =>
  normalizeText(user?.people?.['@id'] || user?.people?.id || user?.people || '').replace(/\D+/g, '');

const extractTaskIdFromResponse = response => {
  const data = response?.notification?.request?.content?.data || {};
  return normalizeText(data?.taskId || data?.task_id || '').replace(/\D+/g, '');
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
      const current = readPushSlot(currentDevice?.metadata, PUSH_APP_KEY);
      const currentToken = current.deviceToken;
      const phoneId = normalizedToken ? await nativePhoneId() : '';

      if (
        !persistImmediately &&
        normalizedToken &&
        currentToken === normalizedToken &&
        current.peopleId === peopleId &&
        current.phoneId === phoneId
      ) {
        return true;
      }

      if (!persistImmediately && !normalizedToken && !currentToken) {
        return true;
      }

      if (persistImmediately && !normalizedToken && !currentToken) {
        return true;
      }

      const nextMetadata = mergePushSlot(currentDevice?.metadata, PUSH_APP_KEY, {
        deviceToken: normalizedToken,
        peopleId,
        phoneId,
      });

      if (!persistImmediately) {
        persistLocalDevice({...currentDevice, metadata: nextMetadata});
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
        phoneId,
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
      persistLocalDevice({...currentDevice, metadata: nextMetadata});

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

      const currentToken = readPushSlot(
        currentDeviceRef.current?.metadata,
        PUSH_APP_KEY,
      ).deviceToken;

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

      let devicePushToken = null;
      try {
        devicePushToken = await Notifications.getDevicePushTokenAsync();
      } catch (error) {
        // A build without google-services.json for this package has no FCM: the token can't be
        // read and nothing reaches PUT /notifications/push-token (app-community#2420, ui-common#399).
        console.error(
          'Push do Gestor: não foi possível obter o token FCM (google-services.json do pacote ausente no build?)',
          error?.message || error,
        );
        return false;
      }
      const nextToken = normalizeText(devicePushToken?.data);
      if (!nextToken) {
        console.error('Push do Gestor: token FCM vazio, nada a registrar');
      }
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

  // Back to the app: register (or clear) at once when the permission changed (system settings) or
  // the phoneId of the native runtime is not the one registered (ui-common#276).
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

      Promise.all([getManagerOrderNotificationPermissionStatus(), nativePhoneId()])
        .then(([status, phoneId]) => {
          const registered = readPushSlot(currentDeviceRef.current?.metadata, PUSH_APP_KEY);
          const phoneChanged =
            status === 'granted' && !!phoneId && !!registered.deviceToken && registered.phoneId !== phoneId;
          if (status !== lastPermissionStatusRef.current || phoneChanged) {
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
