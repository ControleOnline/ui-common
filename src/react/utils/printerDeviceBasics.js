// Device types, config keys and the small metadata helpers shared by the printer modules (split
// from printerDevices.js for the 500-line limit, ui-ppc#116). Imports nothing from the other
// printer modules, so none of them import each other in a cycle.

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

export const safeTrim = value => String(value || '').trim();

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

export const normalizePositiveIntegerString = (value, fallback) => {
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

export const isNetworkPrinterDeviceType = type =>
  [PRINT_DEVICE_TYPE, PRINTER_DEVICE_TYPE].includes(normalizeDeviceType(type));

export const isManagedNetworkDeviceType = type =>
  [PRINT_DEVICE_TYPE, PRINTER_DEVICE_TYPE, IP_CAMERA_DEVICE_TYPE].includes(
    normalizeDeviceType(type),
  );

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
