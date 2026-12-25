// Which printer the Mercado Livre labels of this device will use (ui-common#294). Pure: no React.
// Rule: the fixed printer of the device (config `printer`, set in "Impressora deste aparelho",
// ui-common#289) wins; otherwise a printer whose responsible device is this one
// (`print-network-manager-device`, Bluetooth/USB on the tablet or IP printer it spools for).

import {deviceConfigText} from '../../../utils/deviceConfigTexts';

const PRINTER_CONFIG_KEY = 'printer';
const MANAGER_DEVICE_CONFIG_KEY = 'print-network-manager-device';

const trim = value => String(value ?? '').trim();

const parseConfigs = configs => {
  if (!configs) return {};
  if (typeof configs === 'object') return configs;
  try {
    const parsed = JSON.parse(configs);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const printerOptionLabel = option => {
  const id = trim(option?.device);
  const name = trim(option?.alias || option?.name || option?.deviceName || option?.label);
  if (name && id && name !== id) return `${name} (${id})`;
  const printer = deviceConfigText('label', 'printer');
  return name || (id ? `${printer} ${id}` : printer);
};

/** Unique printers by device string, as the Picker needs unique values. */
export const uniquePrinterOptions = (printerOptions = []) =>
  (Array.isArray(printerOptions) ? printerOptions : []).filter(
    (option, index, list) =>
      trim(option?.device) &&
      list.findIndex(other => trim(other?.device) === trim(option?.device)) === index,
  );

/**
 * @returns {{kind: 'configured'|'attached'|'none', printer: object|null, label: string}}
 */
export const describeLabelPrinter = ({configs, printerOptions = [], deviceString = ''} = {}) => {
  const options = uniquePrinterOptions(printerOptions);
  const configured = trim(parseConfigs(configs)?.[PRINTER_CONFIG_KEY]);
  if (configured) {
    const printer =
      options.find(option => trim(option?.device) === configured) ||
      options.find(option => trim(option?.configIri) === configured) ||
      null;
    return {
      kind: 'configured',
      printer,
      label: printer
        ? printerOptionLabel(printer)
        : `${deviceConfigText('label', 'printer')} ${configured}`,
    };
  }

  const device = trim(deviceString);
  const attached = device
    ? options.find(option => trim(parseConfigs(option?.configs)?.[MANAGER_DEVICE_CONFIG_KEY]) === device)
    : null;
  if (attached) {
    return {kind: 'attached', printer: attached, label: printerOptionLabel(attached)};
  }

  return {kind: 'none', printer: null, label: ''};
};
