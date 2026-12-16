import {Platform} from 'react-native';
import {buildScreenMetrics} from '@controleonline/ui-common/src/react/utils/screenMetrics';
import {withServerPushTokens} from '@controleonline/ui-common/src/react/utils/webPush';

const APP_TYPE_DEVICE_MAP = {
  POS: 'PDV',
  PPC: 'DISPLAY',
  DISPLAY: 'DISPLAY',
  KDS: 'KDS',
  PRINT: 'PRINT',
  PRINTER: 'PRINT',
  TOTEM: 'DISPLAY',
};

export const WEB_DEVICE_INSTANCE_STORAGE_KEY = 'web-device-instance-id';

const safeTrim = value => String(value || '').trim();
const isPlainObject = value =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const normalizeWebUserId = userId => safeTrim(userId).replace(/^web-/, '');

const resolveStoredWebUserId = () => {
  if (typeof localStorage === 'undefined') {
    return '';
  }

  try {
    const sessionData = JSON.parse(localStorage.getItem('session') || '{}');
    return normalizeWebUserId(sessionData?.id || '');
  } catch {
    return '';
  }
};

const safeStringify = value => {
  try {
    return JSON.stringify(value || {});
  } catch {
    return '{}';
  }
};

const createWebDeviceInstanceId = () => {
  const normalizedUserId = resolveStoredWebUserId();
  if (!normalizedUserId) {
    return '';
  }

  return `web-${normalizedUserId}`;
};

export const getOrCreateWebDeviceInstanceId = () => {
  const nextId = createWebDeviceInstanceId();
  if (!nextId) {
    return '';
  }

  if (typeof localStorage === 'undefined') {
    return nextId;
  }

  try {
    localStorage.setItem(WEB_DEVICE_INSTANCE_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return nextId;
  }
};

export const isWebRuntimeDevice = deviceInfo =>
  deviceInfo?.deviceType === 'web' ||
  deviceInfo?.systemName === 'web' ||
  String(deviceInfo?.id || '').startsWith('web-');

export const resolveOperationalDeviceType = ({appType, deviceInfo}) => {
  const normalizedAppType = safeTrim(appType).toUpperCase();
  if (APP_TYPE_DEVICE_MAP[normalizedAppType]) {
    return APP_TYPE_DEVICE_MAP[normalizedAppType];
  }

  if (normalizedAppType) {
    return normalizedAppType;
  }

  if (safeTrim(deviceInfo?.type)) {
    return safeTrim(deviceInfo.type).toUpperCase();
  }

  if (isWebRuntimeDevice(deviceInfo)) {
    return 'WEB';
  }

  return 'DEVICE';
};

export const buildDeviceAlias = ({deviceInfo, appType}) => {
  const resolvedType = resolveOperationalDeviceType({appType, deviceInfo});
  return (
    safeTrim(deviceInfo?.alias) ||
    safeTrim(deviceInfo?.appName) ||
    safeTrim(deviceInfo?.model) ||
    safeTrim(deviceInfo?.manufacturer) ||
    safeTrim(deviceInfo?.id) ||
    resolvedType
  );
};

export const buildDeviceMetadata = ({deviceInfo, appType}) => {
  const screen = buildScreenMetrics();
  const existingMetadata = isPlainObject(deviceInfo?.metadata)
    ? deviceInfo.metadata
    : {};
  const navigatorData =
    typeof navigator !== 'undefined'
      ? {
          userAgent: navigator.userAgent || null,
          language: navigator.language || null,
        }
      : {};
  const publicIp = safeTrim(deviceInfo?.externalIp) || null;

  return {
    runtime: Platform.OS,
    appType: safeTrim(appType).toUpperCase() || null,
    app: {
      name: safeTrim(deviceInfo?.appName) || null,
      version: safeTrim(deviceInfo?.appVersion) || null,
      buildNumber: safeTrim(deviceInfo?.buildNumber) || null,
    },
    screen: {
      deviceResolution: screen?.deviceResolution || null,
      actualSize: screen?.actualSize || null,
      windosSize: screen?.windosSize || null,
    },
    network: {
      publicIp,
    },
    system: {
      name: safeTrim(deviceInfo?.systemName) || null,
      version: safeTrim(deviceInfo?.systemVersion) || null,
      manufacturer: safeTrim(deviceInfo?.manufacturer) || null,
      model: safeTrim(deviceInfo?.model) || null,
      hardwareType: safeTrim(deviceInfo?.deviceType) || null,
      isEmulator:
        deviceInfo?.isEmulator === undefined ? null : !!deviceInfo.isEmulator,
      batteryLevel:
        deviceInfo?.batteryLevel === undefined ||
        deviceInfo?.batteryLevel === null
          ? null
          : Number(deviceInfo.batteryLevel),
    },
    browser: navigatorData,
    ...Object.fromEntries(
      Object.entries(existingMetadata).filter(([key]) =>
        !['runtime', 'appType', 'app', 'screen', 'network', 'system', 'browser'].includes(key),
      ),
    ),
  };
};

export const buildLocalRuntimeDevice = ({deviceInfo, appType}) => {
  const metadata = buildDeviceMetadata({deviceInfo, appType});
  return {
    ...deviceInfo,
    type: resolveOperationalDeviceType({appType, deviceInfo}),
    metadata,
  };
};

export const buildDeviceRegistrationPayload = ({
  deviceInfo,
  appType,
  existingDevice = null,
}) => {
  const localDevice = buildLocalRuntimeDevice({deviceInfo, appType});
  return {
    id: existingDevice?.id,
    device: localDevice.id,
    alias: existingDevice?.alias || buildDeviceAlias({deviceInfo: localDevice, appType}),
    // Push tokens stay as the push bridges saved them on the server (ui-common#233).
    metadata: withServerPushTokens(localDevice.metadata, existingDevice?.metadata),
  };
};

export const hasDeviceRecordChanges = ({existingDevice, nextDevice}) => {
  if (!existingDevice) {
    return true;
  }

  return (
    safeTrim(existingDevice.device) !== safeTrim(nextDevice.device) ||
    safeTrim(existingDevice.alias) !== safeTrim(nextDevice.alias) ||
    safeStringify(existingDevice.metadata) !== safeStringify(nextDevice.metadata)
  );
};
