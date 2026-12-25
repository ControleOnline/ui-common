import {parseConfigsObject} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap.js';
import {
  filterDeviceConfigsByCompany,
  isPdvPrinterEnabled,
  normalizeDeviceId,
} from '@controleonline/ui-common/src/react/utils/paymentDevices.js';

export const PRINT_DEVICE_TYPE = 'PRINT';
export const PRINTER_DEVICE_TYPE = 'PRINTER';
export const IP_CAMERA_DEVICE_TYPE = 'IP_CAMERA';
export const DISPLAY_DEVICE_TYPE = 'DISPLAY';
export const PDV_DEVICE_TYPE = 'PDV';
export const GENERIC_DEVICE_TYPE = 'DEVICE';

export const NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY =
  'print-network-manager-device';
export const NETWORK_PRINTER_PORT_CONFIG_KEY = 'print-network-port';
export const NETWORK_PRINTER_COLUMNS_CONFIG_KEY = 'print-network-columns';
export const NETWORK_PRINTER_TRANSPORT_CONFIG_KEY =
  'print-network-transport';
export const NETWORK_PRINTER_CODE_PAGE_CONFIG_KEY = 'print-network-code-page';

export const DEFAULT_NETWORK_PRINTER_PORT = '9100';
export const DEFAULT_NETWORK_PRINTER_COLUMNS = '48';
export const DEFAULT_NETWORK_PRINTER_TRANSPORT = 'tcp-raw';
export const DEFAULT_NETWORK_PRINTER_CODE_PAGE = 'cp850';
export const DEFAULT_NETWORK_PRINTER_MANUFACTURER = 'Bematech';
export const DEFAULT_NETWORK_PRINTER_MODEL = 'MP-2800 TH';

const safeTrim = value => String(value || '').trim();

const parseMetadataObject = metadata => {
  if (!metadata) {
    return {};
  }

  if (typeof metadata === 'string') {
    try {
      const parsed = JSON.parse(metadata);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  return typeof metadata === 'object' ? {...metadata} : {};
};

const normalizePositiveIntegerString = (value, fallback) => {
  const normalized = safeTrim(value).replace(/\D+/g, '');
  if (!normalized) {
    return fallback;
  }

  const numericValue = Number(normalized);
  return Number.isFinite(numericValue) && numericValue > 0
    ? String(numericValue)
    : fallback;
};

export const normalizeDeviceType = value => safeTrim(value).toUpperCase();
export const getDeviceConfigType = deviceConfig =>
  normalizeDeviceType(deviceConfig?.type || deviceConfig?.device?.type);
export const buildDeviceConfigIri = deviceConfig => {
  const directIri = safeTrim(deviceConfig?.['@id']);
  if (directIri) {
    return directIri;
  }

  const configId = safeTrim(deviceConfig?.id);
  return configId ? `/device_configs/${configId}` : '';
};
export const getPrinterOptionValue = printer =>
  safeTrim(printer?.configIri) ||
  safeTrim(printer?.selectionValue) ||
  safeTrim(printer?.device);
export const findPrinterOptionByValue = (printerOptions = [], value = '') => {
  const normalizedValue = safeTrim(value);
  if (!normalizedValue) {
    return null;
  }

  const options = Array.isArray(printerOptions) ? printerOptions : [];

  return (
    options.find(option => getPrinterOptionValue(option) === normalizedValue) ||
    options.find(option => normalizeDeviceId(option?.device) === normalizedValue) ||
    null
  );
};

export const isNetworkPrinterDeviceType = type =>
  [PRINT_DEVICE_TYPE, PRINTER_DEVICE_TYPE].includes(normalizeDeviceType(type));

export const isManagedNetworkDeviceType = type =>
  [PRINT_DEVICE_TYPE, PRINTER_DEVICE_TYPE, IP_CAMERA_DEVICE_TYPE].includes(
    normalizeDeviceType(type),
  );

export const isPrintCapableDeviceType = type =>
  [PRINT_DEVICE_TYPE, PRINTER_DEVICE_TYPE, PDV_DEVICE_TYPE].includes(
    normalizeDeviceType(type),
  );

export const isPrintCapableDeviceConfig = deviceConfig => {
  const deviceType = getDeviceConfigType(deviceConfig);

  if (!isPrintCapableDeviceType(deviceType)) {
    return false;
  }

  if (normalizeDeviceType(deviceType) !== PDV_DEVICE_TYPE) {
    return true;
  }

  return isPdvPrinterEnabled(deviceConfig);
};

export const isPrinterDeviceType = isNetworkPrinterDeviceType;

export const getDeviceTypeLabel = type => {
  const normalizedType = normalizeDeviceType(type);

  if (isPrinterDeviceType(normalizedType)) {
    return 'Impressora';
  }

  if (normalizedType === IP_CAMERA_DEVICE_TYPE) {
    return 'Camera IP';
  }

  return normalizedType || 'DEVICE';
};

export const getPrinterLabel = printer =>
  safeTrim(printer?.alias) ||
  safeTrim(printer?.name) ||
  safeTrim(printer?.device) ||
  'Impressora sem nome';

export const normalizePrinterHost = value => safeTrim(value);
export const normalizePrinterPort = value =>
  normalizePositiveIntegerString(value, DEFAULT_NETWORK_PRINTER_PORT);
export const normalizePrinterColumns = value =>
  normalizePositiveIntegerString(value, DEFAULT_NETWORK_PRINTER_COLUMNS);

export const getPrinterHost = printer => {
  const parsedMetadata = getPrinterMetadata(printer?.metadata);
  return (
    normalizePrinterHost(printer?.device) ||
    normalizePrinterHost(parsedMetadata?.printer?.host)
  );
};

export const getPrinterMetadata = metadata => parseMetadataObject(metadata);

export const getPrinterMetadataField = (metadata, field) => {
  const parsedMetadata = getPrinterMetadata(metadata);
  const printerField = safeTrim(parsedMetadata?.printer?.[field]);
  if (printerField) {
    return printerField;
  }

  if (field === 'manufacturer') {
    return safeTrim(parsedMetadata?.system?.manufacturer);
  }

  if (field === 'model') {
    return safeTrim(parsedMetadata?.system?.model);
  }

  if (field === 'version') {
    return safeTrim(parsedMetadata?.system?.version);
  }

  return '';
};

export const buildNetworkPrinterMetadata = ({
  existingMetadata = {},
  host,
  manufacturer,
  model,
  version,
  transport = DEFAULT_NETWORK_PRINTER_TRANSPORT,
}) => {
  const parsedMetadata = getPrinterMetadata(existingMetadata);
  const normalizedManufacturer =
    safeTrim(manufacturer) ||
    getPrinterMetadataField(parsedMetadata, 'manufacturer') ||
    null;
  const normalizedModel =
    safeTrim(model) ||
    getPrinterMetadataField(parsedMetadata, 'model') ||
    null;
  const normalizedVersion =
    safeTrim(version) ||
    getPrinterMetadataField(parsedMetadata, 'version') ||
    null;
  const normalizedHost =
    normalizePrinterHost(host) ||
    safeTrim(parsedMetadata?.printer?.host) ||
    null;
  const normalizedTransport =
    safeTrim(transport) ||
    safeTrim(parsedMetadata?.printer?.transport) ||
    DEFAULT_NETWORK_PRINTER_TRANSPORT;

  return {
    ...parsedMetadata,
    runtime: safeTrim(parsedMetadata?.runtime) || 'network',
    printer: {
      ...(parsedMetadata?.printer || {}),
      host: normalizedHost,
      manufacturer: normalizedManufacturer,
      model: normalizedModel,
      version: normalizedVersion,
      transport: normalizedTransport,
    },
    system: {
      ...(parsedMetadata?.system || {}),
      name: safeTrim(parsedMetadata?.system?.name) || 'network-printer',
      version: normalizedVersion,
      manufacturer: normalizedManufacturer,
      model: normalizedModel,
      hardwareType: 'printer',
    },
  };
};

export const CURRENT_DEVICE_LABEL = 'Este aparelho';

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

      return {
        alias,
        deviceId,
        deviceType,
        label: `${alias} (${deviceType})`,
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
  const currentOption = {
    alias,
    deviceId: currentId,
    deviceType,
    isCurrentDevice: true,
    needsDeviceConfig: !existing,
    label:
      alias && alias !== currentId
        ? `${CURRENT_DEVICE_LABEL} — ${alias} (${deviceType})`
        : `${CURRENT_DEVICE_LABEL} (${deviceType})`,
  };

  return [
    currentOption,
    ...options.filter(option => option.deviceId !== currentId),
  ];
};

export const getPrinterOptions = ({
  printers = [],
  deviceConfigs = [],
  companyId = null,
}) => {
  const printerMap = new Map();

  const assignPrinter = (mapKey, printer, currentValue = {}) => {
    const deviceId = normalizeDeviceId(printer?.device || printer?.deviceId);
    if (!deviceId) {
      return;
    }

    const nextMetadata = getPrinterMetadata(printer?.metadata);
    const currentConfigs = parseConfigsObject(currentValue?.configs);
    const nextConfigs = parseConfigsObject(printer?.configs);

    printerMap.set(mapKey, {
      ...currentValue,
      ...printer,
      device: deviceId,
      alias:
        safeTrim(printer?.alias) ||
        safeTrim(currentValue?.alias) ||
        safeTrim(printer?.name) ||
        safeTrim(currentValue?.name) ||
        deviceId,
      type:
        normalizeDeviceType(printer?.type || printer?.deviceType) ||
        normalizeDeviceType(currentValue?.type || currentValue?.deviceType),
      configId: safeTrim(printer?.configId || currentValue?.configId),
      configIri: safeTrim(printer?.configIri || currentValue?.configIri),
      config: printer?.config || currentValue?.config,
      metadata:
        Object.keys(nextMetadata).length > 0
          ? nextMetadata
          : getPrinterMetadata(currentValue?.metadata),
      configs:
        Object.keys(nextConfigs).length > 0 ? nextConfigs : currentConfigs,
    });
  };

  filterDeviceConfigsByCompany(deviceConfigs, companyId)
    .filter(isPrintCapableDeviceConfig)
    .forEach(deviceConfig => {
      const deviceId = normalizeDeviceId(
        deviceConfig?.device?.device || deviceConfig?.device?.id,
      );
      const configIri = buildDeviceConfigIri(deviceConfig);
      const mapKey =
        configIri ||
        `${deviceId}::${getDeviceConfigType(deviceConfig) || 'DEVICE'}`;

      assignPrinter(mapKey, {
        ...(deviceConfig?.device || {}),
        type: getDeviceConfigType(deviceConfig),
        configId: safeTrim(deviceConfig?.id),
        configIri,
        config: deviceConfig,
        configs: parseConfigsObject(deviceConfig?.configs),
      });
    });

  (Array.isArray(printers) ? printers : []).forEach(printer => {
    const deviceId = normalizeDeviceId(printer?.device || printer?.deviceId);
    if (!deviceId) {
      return;
    }

    const matchingEntries = Array.from(printerMap.entries()).filter(
      ([, option]) => normalizeDeviceId(option?.device) === deviceId,
    );

    if (matchingEntries.length > 0) {
      matchingEntries.forEach(([mapKey, currentValue]) => {
        assignPrinter(mapKey, printer, currentValue);
      });
      return;
    }

    const fallbackType = normalizeDeviceType(printer?.type || printer?.deviceType);
    const fallbackKey = fallbackType ? `${deviceId}::${fallbackType}` : deviceId;
    assignPrinter(fallbackKey, printer, printerMap.get(fallbackKey) || {});
  });

  return Array.from(printerMap.values()).sort((left, right) =>
    `${getPrinterLabel(left)} ${getDeviceTypeLabel(left?.type)}`.localeCompare(
      `${getPrinterLabel(right)} ${getDeviceTypeLabel(right?.type)}`,
    ),
  );
};

export const getManagedPrinterDevices = ({
  deviceConfigs = [],
  companyId = null,
  managerDeviceId = null,
}) => {
  const scopedDeviceConfigs = filterDeviceConfigsByCompany(
    deviceConfigs,
    companyId,
  );
  const normalizedManagerDeviceId = normalizeDeviceId(managerDeviceId);
  const managedPrinterMap = new Map();

  const assignManagedPrinter = printer => {
    const printerDeviceId = normalizeDeviceId(printer?.device);
    const printerOptionValue =
      getPrinterOptionValue(printer) ||
      (printerDeviceId
        ? `${printerDeviceId}::${normalizeDeviceType(printer?.type) || 'DEVICE'}`
        : '');

    if (!printerDeviceId || !printerOptionValue) {
      return;
    }

    managedPrinterMap.set(printerOptionValue, {
      ...(managedPrinterMap.get(printerOptionValue) || {}),
      ...printer,
      device: printerDeviceId,
      configs: parseConfigsObject(printer?.configs),
    });
  };

  scopedDeviceConfigs
    .filter(deviceConfig => {
      if (!isPrinterDeviceType(getDeviceConfigType(deviceConfig))) {
        return false;
      }

      const configs = parseConfigsObject(deviceConfig?.configs);
      return (
        normalizeDeviceId(configs?.[NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY]) ===
        normalizedManagerDeviceId
      );
    })
    .forEach(deviceConfig => {
      assignManagedPrinter({
        ...(deviceConfig?.device || {}),
        type: getDeviceConfigType(deviceConfig),
        configId: safeTrim(deviceConfig?.id),
        configIri: buildDeviceConfigIri(deviceConfig),
        config: deviceConfig,
        configs: parseConfigsObject(deviceConfig?.configs),
      });
    });

  scopedDeviceConfigs
    .filter(
      deviceConfig =>
        getDeviceConfigType(deviceConfig) === DISPLAY_DEVICE_TYPE &&
        normalizeDeviceId(deviceConfig?.device?.device) === normalizedManagerDeviceId,
    )
    .forEach(displayDeviceConfig => {
      const displayConfigs = parseConfigsObject(displayDeviceConfig?.configs);
      const attachedPrinterReference = normalizeDeviceId(displayConfigs?.printer);

      if (!attachedPrinterReference) {
        return;
      }

      const printerDeviceConfig = scopedDeviceConfigs.find(
        deviceConfig =>
          buildDeviceConfigIri(deviceConfig) === attachedPrinterReference &&
          isPrinterDeviceType(getDeviceConfigType(deviceConfig)),
      ) || scopedDeviceConfigs.find(
        deviceConfig =>
          normalizeDeviceId(deviceConfig?.device?.device) ===
            attachedPrinterReference &&
          isPrinterDeviceType(getDeviceConfigType(deviceConfig)),
      );

      if (!printerDeviceConfig) {
        return;
      }

      const printerConfigs = parseConfigsObject(printerDeviceConfig?.configs);
      const explicitManagerDeviceId = normalizeDeviceId(
        printerConfigs?.[NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY],
      );

      // When the printer already names a specific manager device, only that
      // device should consume the spool to avoid duplicated prints.
      if (
        explicitManagerDeviceId &&
        explicitManagerDeviceId !== normalizedManagerDeviceId
      ) {
        return;
      }

      assignManagedPrinter({
        ...(printerDeviceConfig?.device || {}),
        type: getDeviceConfigType(printerDeviceConfig),
        configId: safeTrim(printerDeviceConfig?.id),
        configIri: buildDeviceConfigIri(printerDeviceConfig),
        config: printerDeviceConfig,
        configs: parseConfigsObject(printerDeviceConfig?.configs),
      });
    });

  return Array.from(managedPrinterMap.values()).sort((left, right) =>
    getPrinterLabel(left).localeCompare(getPrinterLabel(right)),
  );
};

// ---- Printers attached to a device by Bluetooth/USB (app-community#2164) ----
// The printer is still a PRINT/PRINTER device config. `print-network-manager-device` names the
// tablet that is plugged into it (the "print server"); the transport says how that tablet talks to
// the printer. The spool, the WebSocket push and the ack are the ones the IP printers already use.
export const NETWORK_PRINTER_TRANSPORT_TCP = 'tcp-raw';
export const PRINTER_TRANSPORT_BLUETOOTH = 'bluetooth-spp';
export const PRINTER_TRANSPORT_USB = 'usb-escpos';
export const PRINTER_WIDTH_DOTS_CONFIG_KEY = 'print-width-dots';
export const DEFAULT_PRINTER_WIDTH_DOTS = '576';

export const PRINTER_TRANSPORT_OPTIONS = [
  {value: NETWORK_PRINTER_TRANSPORT_TCP, label: 'Rede (IP, TCP 9100)'},
  {value: PRINTER_TRANSPORT_BLUETOOTH, label: 'Bluetooth no tablet'},
  {value: PRINTER_TRANSPORT_USB, label: 'USB no tablet'},
];

export const normalizePrinterTransport = value => {
  const normalized = safeTrim(value).toLowerCase();
  return PRINTER_TRANSPORT_OPTIONS.some(option => option.value === normalized)
    ? normalized
    : NETWORK_PRINTER_TRANSPORT_TCP;
};

export const getPrinterTransport = printer =>
  normalizePrinterTransport(
    parseConfigsObject(printer?.configs)?.[NETWORK_PRINTER_TRANSPORT_CONFIG_KEY],
  );

export const isDeviceAttachedTransport = transport =>
  [PRINTER_TRANSPORT_BLUETOOTH, PRINTER_TRANSPORT_USB].includes(
    normalizePrinterTransport(transport),
  );

export const isDeviceAttachedPrinter = printer =>
  isDeviceAttachedTransport(getPrinterTransport(printer));

export const normalizePrinterWidthDots = value =>
  normalizePositiveIntegerString(value, DEFAULT_PRINTER_WIDTH_DOTS);

export const getPrinterWidthDots = printer =>
  Number(
    normalizePrinterWidthDots(
      parseConfigsObject(printer?.configs)?.[PRINTER_WIDTH_DOTS_CONFIG_KEY],
    ),
  );

/** Target the native module understands: Bluetooth MAC or USB `vendorId:productId`. */
export const resolveThermalPrinterTarget = printer => {
  const transport = getPrinterTransport(printer);
  if (!isDeviceAttachedTransport(transport)) {
    return null;
  }

  const address = getPrinterHost(printer);
  return address
    ? {
        transport:
          transport === PRINTER_TRANSPORT_USB ? 'usb' : 'bluetooth',
        address,
      }
    : null;
};

/**
 * Where the print button sends the job, for the printer picker:
 * `local` = printer plugged into this very device, `remote` = plugged into another device (a
 * tablet reached through the WebSocket spool), `network` = IP printer.
 */
export const describePrinterLocation = ({
  printer,
  currentDeviceId = '',
  managerAlias = '',
} = {}) => {
  const configs = parseConfigsObject(printer?.configs);
  const managerId = normalizeDeviceId(
    configs?.[NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY],
  );
  const attached = isDeviceAttachedPrinter(printer);

  if (attached && managerId && managerId === normalizeDeviceId(currentDeviceId)) {
    return {kind: 'local', label: 'Local (este aparelho)'};
  }

  if (attached) {
    return {
      kind: 'remote',
      label: managerAlias
        ? `Remota (tablet ${managerAlias})`
        : 'Remota (tablet)',
    };
  }

  return {kind: 'network', label: 'Rede (IP)'};
};

/** `describePrinterLocation` with the alias of the responsible device taken from the company configs. */
export const describePrinterOption = ({
  printer,
  deviceConfigs = [],
  currentDeviceId = '',
} = {}) => {
  const managerId = normalizeDeviceId(
    parseConfigsObject(printer?.configs)?.[
      NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY
    ],
  );
  const managerConfig = (Array.isArray(deviceConfigs) ? deviceConfigs : []).find(
    deviceConfig =>
      managerId && normalizeDeviceId(deviceConfig?.device?.device) === managerId,
  );

  return describePrinterLocation({
    printer,
    currentDeviceId,
    managerAlias: managerConfig?.device?.alias || '',
  });
};
