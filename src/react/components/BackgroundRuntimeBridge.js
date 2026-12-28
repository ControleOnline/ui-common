import React, {useEffect, useMemo, useRef} from 'react';
import {NativeModules, Platform} from 'react-native';
import {app_type} from '@appType';
import { env as APP_ENV } from '@env';
import {useStore} from '@store';
import DeviceInfo from 'react-native-device-info';
import {resolveAppDomain} from '@controleonline/ui-common/src/utils/appDomain';
import {resolveApiEntryPoint} from '@controleonline/ui-common/src/utils/apiEntryPoint';
import {isWebRuntimeDevice} from '@controleonline/ui-common/src/react/utils/deviceRuntime';
import {normalizeDeviceId} from '@controleonline/ui-common/src/react/utils/paymentDevices';
import {
  DEVICE_ALERT_SOUND_ENABLED_KEY,
  DEVICE_ALERT_SOUND_URL_KEY,
  DEVICE_RUNTIME_DEBUG_INFO_ENABLED_KEY,
  isTruthyValue,
  parseConfigsObject,
} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {
  isManagerAppType,
  resolveManagerOrderNotificationPreferences,
} from '@controleonline/ui-common/src/react/utils/managerOrderNotifications';
import {syncBackgroundRuntimeRegistration} from '@controleonline/ui-common/src/react/utils/backgroundRuntimeRegistration';
import {api} from '@controleonline/ui-common/src/api';
import {registerDevicePushToken} from '@controleonline/ui-common/src/react/utils/pushTokenRegistration';
import {
  DEFAULT_NETWORK_PRINTER_PORT,
  DISPLAY_DEVICE_TYPE,
  NETWORK_PRINTER_PORT_CONFIG_KEY,
  PDV_DEVICE_TYPE,
  getManagedPrinterDevices,
  getPrinterHost,
  resolveThermalPrinterTarget,
  normalizeDeviceType,
  normalizePrinterPort,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {
  backgroundPrintsAttachedPrinters,
  resolveSpoolDeviceIdsForRuntime,
  toBackgroundRuntimePrinter,
  PRINT_WAKE_APP_KEY,
  shouldRegisterPrintWake,
} from '@controleonline/ui-common/src/react/utils/printRouting';

const backgroundRuntimeModule = NativeModules?.BackgroundRuntime;

const safeTrim = value => String(value || '').trim();
const readSessionToken = () => {
  try {
    const session = JSON.parse(localStorage.getItem('session') || '{}');
    return safeTrim(session?.token || session?.api_key);
  } catch {
    return '';
  }
};

const BackgroundRuntimeBridge = () => {
  const authStore = useStore('auth');
  const peopleStore = useStore('people');
  const deviceStore = useStore('device');
  const deviceConfigStore = useStore('device_config');

  const {isLogged, user} = authStore.getters;
  const {currentCompany} = peopleStore.getters;
  const {item: runtimeDevice} = deviceStore.getters;
  const {
    item: runtimeDeviceConfig,
    items: companyDeviceConfigs = [],
  } = deviceConfigStore.getters;

  const lastRegistrationIdRef = useRef('');
  const lastRegistrationPayloadRef = useRef('');

  const bundleId = safeTrim(DeviceInfo.getBundleId());
  const runtimeAppKey =
    bundleId || safeTrim(app_type).toUpperCase() || 'app';
  const runtimeDeviceId = normalizeDeviceId(runtimeDevice?.id);
  const runtimeDeviceType = normalizeDeviceType(
    runtimeDeviceConfig?.type ||
      runtimeDeviceConfig?.device?.type ||
      runtimeDevice?.type,
  );
  const currentCompanyId = safeTrim(currentCompany?.id);
  const sessionToken = readSessionToken();
  const isManagerRuntime = isManagerAppType(app_type);
  const managerOrderNotificationPreferences =
    resolveManagerOrderNotificationPreferences(user);
  const userAlertSoundUrl = safeTrim(
    managerOrderNotificationPreferences.soundUrl,
  );
  const userAlertSoundEnabled =
    isManagerRuntime &&
    managerOrderNotificationPreferences.pushEnabled &&
    managerOrderNotificationPreferences.soundEnabled;
  const runtimeDeviceConfigs = parseConfigsObject(runtimeDeviceConfig?.configs);
  const deviceAlertSoundEnabled = isTruthyValue(
    runtimeDeviceConfigs?.[DEVICE_ALERT_SOUND_ENABLED_KEY],
  );
  const deviceAlertSoundUrl = safeTrim(
    runtimeDeviceConfigs?.[DEVICE_ALERT_SOUND_URL_KEY],
  );
  const runtimeDebugInfoEnabled = isTruthyValue(
    runtimeDeviceConfigs?.[DEVICE_RUNTIME_DEBUG_INFO_ENABLED_KEY],
  );
  const alertSoundEnabled = userAlertSoundEnabled || deviceAlertSoundEnabled;
  const alertSoundUrl = userAlertSoundEnabled
    ? userAlertSoundUrl
    : deviceAlertSoundUrl;

  const managedPrinters = useMemo(
    () =>
      getManagedPrinterDevices({
        deviceConfigs: companyDeviceConfigs,
        companyId: currentCompanyId,
        managerDeviceId: runtimeDeviceId,
      })
        // Bluetooth/USB printers go to the background service too when this APK can print on them
        // (app-community#2328): it prints with the app closed. Older builds keep them on the screen.
        .map(printer =>
          toBackgroundRuntimePrinter({
            deviceId: normalizeDeviceId(printer?.device),
            host: safeTrim(getPrinterHost(printer)),
            port: normalizePrinterPort(
              printer?.configs?.[NETWORK_PRINTER_PORT_CONFIG_KEY] ||
                DEFAULT_NETWORK_PRINTER_PORT,
            ),
            thermalTarget: resolveThermalPrinterTarget(printer),
            attachedSupported: backgroundPrintsAttachedPrinters({
              platform: Platform.OS,
              module: backgroundRuntimeModule,
            }),
          }),
        )
        .filter(Boolean),
    [companyDeviceConfigs, currentCompanyId, runtimeDeviceId],
  );

  const spoolDeviceIds = useMemo(
    () =>
      resolveSpoolDeviceIdsForRuntime({
        runtimeDeviceId,
        runtimeDeviceType,
        isWebRuntime: isWebRuntimeDevice(runtimeDevice),
        managedPrinters,
        includeLocalDevice: true,
      }),
    [managedPrinters, runtimeDevice, runtimeDeviceId, runtimeDeviceType],
  );

  const registration = useMemo(() => {
    if (!isLogged || !sessionToken || !runtimeDeviceId || !currentCompanyId) {
      return null;
    }

    return {
      registrationId: `${runtimeAppKey}::${runtimeDeviceId}::${currentCompanyId}`,
      packageName: runtimeAppKey,
      companyAlias: safeTrim(currentCompany?.alias || currentCompany?.name),
      companyId: currentCompanyId,
      appDomain: safeTrim(resolveAppDomain(APP_ENV.DOMAIN)),
      appType: safeTrim(app_type).toUpperCase(),
      backgroundEnabled: true,
      deviceId: runtimeDeviceId,
      deviceType: runtimeDeviceType,
      notificationEnabled: !isManagerRuntime,
      alertSoundEnabled,
      alertSoundUrl,
      deviceAlertSoundEnabled,
      deviceAlertSoundUrl,
      userAlertSoundEnabled,
      userAlertSoundUrl,
      runtimeDebugInfoEnabled,
      printEnabled: spoolDeviceIds.length > 0 && managedPrinters.length > 0,
      managedPrinters,
      socketUrl: safeTrim(APP_ENV.SOCKET),
      spoolDeviceIds,
      token: sessionToken,
      apiBaseUrl: safeTrim(resolveApiEntryPoint(APP_ENV.API_ENTRYPOINT)),
    };
  }, [
    currentCompany?.alias,
    currentCompany?.name,
    currentCompanyId,
    alertSoundEnabled,
    alertSoundUrl,
    deviceAlertSoundEnabled,
    deviceAlertSoundUrl,
    runtimeAppKey,
    isLogged,
    isManagerRuntime,
    managedPrinters,
    runtimeDeviceId,
    runtimeDeviceType,
    sessionToken,
    spoolDeviceIds,
    userAlertSoundEnabled,
    userAlertSoundUrl,
    runtimeDebugInfoEnabled,
  ]);

  useEffect(() => {
    syncBackgroundRuntimeRegistration({
      backgroundRuntimeModule,
      registration,
      lastRegistrationIdRef,
      lastRegistrationPayloadRef,
    });
    // Keep the registration alive after this component unmounts.
    // Explicit logout/device changes are handled by the branches above.
  }, [registration]);

  // Firebase wake-up (ui-common#361): register this device's FCM token in the "print" slot once per
  // token, so the API can wake the background service when a job enters its print queue.
  const printWakeTokenRef = useRef('');
  const printWakeEnabled = shouldRegisterPrintWake({
    platform: Platform.OS,
    module: backgroundRuntimeModule,
    printEnabled: registration?.printEnabled,
  });
  useEffect(() => {
    if (!printWakeEnabled || !runtimeDeviceId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const Notifications = require('expo-notifications');
        const token = safeTrim((await Notifications.getDevicePushTokenAsync())?.data);
        const key = `${runtimeDeviceId}::${token}`;
        if (cancelled || !token || printWakeTokenRef.current === key) return;
        await registerDevicePushToken(api, {
          app: PRINT_WAKE_APP_KEY,
          platform: 'android',
          token,
          device: {id: runtimeDeviceId},
        });
        printWakeTokenRef.current = key;
      } catch (error) {
        // No token: the device still gets the print queue by WebSocket and by opening the app.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [printWakeEnabled, runtimeDeviceId]);

  return null;
};

export default BackgroundRuntimeBridge;
