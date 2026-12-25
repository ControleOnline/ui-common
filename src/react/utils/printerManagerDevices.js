import {
  filterDeviceConfigsByCompany,
  normalizeDeviceId,
} from '@controleonline/ui-common/src/react/utils/paymentDevices.js';
import {
  GENERIC_DEVICE_TYPE,
  getDeviceConfigType,
  isManagedNetworkDeviceType,
  normalizeDeviceType,
  safeTrim,
} from './printerDeviceBasics';
import {deviceConfigText} from './deviceConfigTexts';

// Devices that can be responsible for a printer, with the running device offered as "Este aparelho"
// (ui-common#285). Split from printerDevices.js for the 500-line limit (ui-ppc#116).

/** "Este aparelho", translated (store configs). */
export const currentDeviceLabel = () => deviceConfigText('label', 'currentDevice');

/** App type in the customer's words (MANAGER -> "Gestor"); unknown types stay as they are. */
export const deviceTypeName = type => {
  const normalized = normalizeDeviceType(type) || GENERIC_DEVICE_TYPE;
  return deviceConfigText('deviceType', normalized);
};

/**
 * The device running the app, from the runtime device_config (preferred: the device store `item` can
 * be replaced by the device being edited) or the runtime device.
 */
export const resolveRuntimeDevice = ({runtimeDeviceConfig = null, runtimeDevice = null} = {}) => {
  const device = normalizeDeviceId(
    runtimeDeviceConfig?.device?.device || runtimeDevice?.device,
  );
  if (!device) {
    return null;
  }

  return {
    device,
    type: normalizeDeviceType(
      runtimeDeviceConfig?.type ||
        runtimeDeviceConfig?.device?.type ||
        runtimeDevice?.type,
    ),
    alias: safeTrim(runtimeDeviceConfig?.device?.alias || runtimeDevice?.alias),
  };
};

/**
 * Devices that can be responsible for a printer (ui-common#285): any app device (PDV, DISPLAY,
 * MANAGER, DEVICE, SHOP...) of the company. Only network peripherals (printers and IP cameras) are
 * left out, since they cannot run the spool themselves. `currentDevice` (the runtime device, e.g. the
 * Gestor tablet) is always offered first as "Este aparelho", even before it has a device_config:
 * `needsDeviceConfig` tells the form to create it on save.
 */
export const getPrinterManagerDeviceOptions = ({
  deviceConfigs = [],
  companyId,
  excludeDeviceId = null,
  currentDevice = null,
}) => {
  const excludedId = normalizeDeviceId(excludeDeviceId);
  const options = filterDeviceConfigsByCompany(deviceConfigs, companyId)
    .filter(deviceConfig => {
      const deviceId = normalizeDeviceId(deviceConfig?.device?.device);
      const deviceType = getDeviceConfigType(deviceConfig);
      return (
        deviceId &&
        deviceId !== excludedId &&
        !isManagedNetworkDeviceType(deviceType)
      );
    })
    .map(deviceConfig => {
      const deviceId = normalizeDeviceId(deviceConfig?.device?.device);
      const deviceType = getDeviceConfigType(deviceConfig) || GENERIC_DEVICE_TYPE;
      const alias =
        safeTrim(deviceConfig?.device?.alias) ||
        deviceId ||
        `Device #${deviceConfig?.id || '--'}`;

      const typeName = deviceTypeName(deviceType);
      return {
        alias,
        deviceId,
        deviceType,
        typeName,
        title: alias,
        subtitle: typeName,
        label: `${alias} · ${typeName}`,
      };
    })
    // One entry per device: the same tablet can hold configs of more than one type.
    .filter(
      (option, index, list) =>
        list.findIndex(other => other.deviceId === option.deviceId) === index,
    )
    .sort((left, right) => left.label.localeCompare(right.label));

  const currentId = normalizeDeviceId(currentDevice?.device);
  const currentType = normalizeDeviceType(currentDevice?.type);
  if (
    !currentId ||
    currentId === excludedId ||
    isManagedNetworkDeviceType(currentType)
  ) {
    return options;
  }

  const existing = options.find(option => option.deviceId === currentId);
  const alias = existing?.alias || safeTrim(currentDevice?.alias) || currentId;
  const deviceType = existing?.deviceType || currentType || GENERIC_DEVICE_TYPE;
  const typeName = deviceTypeName(deviceType);
  const subtitle =
    alias && alias !== currentId ? `${alias} · ${typeName}` : typeName;
  const currentOption = {
    alias,
    deviceId: currentId,
    deviceType,
    typeName,
    isCurrentDevice: true,
    needsDeviceConfig: !existing,
    title: currentDeviceLabel(),
    subtitle,
    label: `${currentDeviceLabel()} — ${subtitle}`,
  };

  return [
    currentOption,
    ...options.filter(option => option.deviceId !== currentId),
  ];
};

/**
 * Bluetooth/USB printers are plugged into the device running the app, so only "Este aparelho" can be
 * responsible for them (ui-common#285): every other option is shown disabled.
 */
export const isManagerOptionLocked = (option, attachedTransport) =>
  Boolean(attachedTransport) && !option?.isCurrentDevice;

/**
 * Device the form should keep selected: with Bluetooth/USB it is always "Este aparelho" (or none when
 * the app could not identify this device); with a network printer the user's choice is kept while it
 * is still offered.
 */
export const resolveManagerSelection = ({options = [], attachedTransport = false, selectedId = ''}) => {
  if (attachedTransport) {
    return options.find(option => option.isCurrentDevice)?.deviceId || '';
  }
  return options.some(option => option.deviceId === selectedId) ? selectedId : '';
};
