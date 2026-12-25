import {parseConfigsObject} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap.js';
import {normalizeDeviceId} from '@controleonline/ui-common/src/react/utils/paymentDevices.js';
import {
  NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY,
  NETWORK_PRINTER_TRANSPORT_CONFIG_KEY,
  getPrinterHost,
  normalizePositiveIntegerString,
  safeTrim,
} from './printerDeviceBasics';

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
