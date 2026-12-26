import {
  buildNetworkCameraConfigs,
  buildNetworkCameraMetadata,
} from '../../utils/networkCameraDevices.js';
import {
  buildNetworkPrinterMetadata,
  NETWORK_PRINTER_COLUMNS_CONFIG_KEY,
  NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY,
  NETWORK_PRINTER_PORT_CONFIG_KEY,
  NETWORK_PRINTER_TRANSPORT_CONFIG_KEY,
  normalizePrinterColumns,
  normalizePrinterHost,
  normalizePrinterPort,
  normalizePrinterTransport,
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
} from '../../utils/printerDevices.js';
import {deviceConfigText} from '../../utils/deviceConfigTexts.js';

// A Bluetooth/USB printer has no IP field: the empty-address error must name the field that is on
// screen (Design/UX review of ui-ppc#116). Network printers and IP cameras keep the profile text.
// The texts go through the translator (store "configs", type "message", pt-BR default in deviceConfigTexts).
const ATTACHED_HOST_MISSING_MESSAGE_KEYS = {
  [PRINTER_TRANSPORT_BLUETOOTH]: 'printerBluetoothAddressMissing',
  [PRINTER_TRANSPORT_USB]: 'printerUsbAddressMissing',
};

export const getHostMissingMessage = ({profile, transport, isIpCamera = false}) => {
  const key = !isIpCamera && ATTACHED_HOST_MISSING_MESSAGE_KEYS[normalizePrinterTransport(transport)];
  return key ? deviceConfigText('message', key) : profile?.hostMissingMessage;
};

// Validation and payload of the printer / IP camera registration form, kept pure so it can be tested
// without React (ui-common#285). Returns `{error}` with the message to show, or what to save.
export const buildPrinterFormPayload = ({
  companyId,
  profile,
  isIpCamera = false,
  values = {},
}) => {
  if (!companyId) {
    return {error: profile.companyMissingMessage};
  }

  const host = normalizePrinterHost(values.host);
  if (!host) {
    return {
      error: getHostMissingMessage({profile, transport: values.transport, isIpCamera}),
      field: 'host',
    };
  }

  if (!values.managerDeviceId) {
    return {error: profile.managerMissingMessage};
  }

  const {manufacturer, model, version, managerDeviceId} = values;
  const alias =
    String(values.alias || '').trim() ||
    [manufacturer, model].map(item => String(item || '').trim()).filter(Boolean).join(' ') ||
    host;
  const transport = normalizePrinterTransport(values.transport);

  if (isIpCamera) {
    return {
      host,
      alias,
      metadata: buildNetworkCameraMetadata({host, manufacturer, model, version}),
      configs: buildNetworkCameraConfigs({
        managerDeviceId,
        port: values.port,
        protocol: values.protocol,
        streamPath: values.streamPath,
        username: values.username,
        password: values.password,
      }),
    };
  }

  return {
    host,
    alias,
    metadata: buildNetworkPrinterMetadata({host, manufacturer, model, version, transport}),
    configs: {
      [NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY]: managerDeviceId,
      [NETWORK_PRINTER_PORT_CONFIG_KEY]: normalizePrinterPort(values.port),
      [NETWORK_PRINTER_COLUMNS_CONFIG_KEY]: normalizePrinterColumns(values.columns),
      [NETWORK_PRINTER_TRANSPORT_CONFIG_KEY]: transport,
    },
  };
};

/** The device_config of "Este aparelho" to create before the printer, or null when it exists. */
export const buildResponsibleDeviceConfig = ({option, companyId}) =>
  option?.needsDeviceConfig
    ? {
        device: option.deviceId,
        people: `/people/${companyId}`,
        type: option.deviceType,
        configs: JSON.stringify({}),
      }
    : null;

export const apiErrorMessage = (error, fallback) =>
  error?.response?.data?.['hydra:description'] ||
  error?.response?.data?.message ||
  error?.message ||
  fallback;
