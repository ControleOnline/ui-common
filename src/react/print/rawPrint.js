import {
  bytesToBase64,
  grayPagesToEscPos,
  THERMAL_80MM_WIDTH_DOTS,
} from '@controleonline/ui-common/src/react/print/escpos';
import {
  getPrinterWidthDots,
  isDeviceAttachedPrinter,
  NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY,
  resolveThermalPrinterTarget,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {parseConfigsObject} from '@controleonline/ui-common/src/react/config/deviceConfigBootstrap';
import {
  isThermalPrinterRuntimeSupported,
  printOnThermalPrinter,
} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';

const normalizeId = value => String(value || '').trim();

/** Width of the paper of the chosen printer, in dots (576 for 80 mm). */
export const resolvePrinterWidthDots = printer =>
  Number(getPrinterWidthDots(printer)) || THERMAL_80MM_WIDTH_DOTS;

/** True when the printer is plugged into the device that runs this code. */
export const isPrinterAttachedToThisDevice = (printer, currentDeviceId) =>
  isDeviceAttachedPrinter(printer) &&
  normalizeId(
    parseConfigsObject(printer?.configs)?.[NETWORK_PRINTER_MANAGER_DEVICE_CONFIG_KEY],
  ) === normalizeId(currentDeviceId);

/**
 * Sends ready-made ESC/POS bytes (a rasterized label, for example) to a printer:
 * straight to the Bluetooth/USB printer when it is plugged into this device, otherwise through the
 * spool (`POST /print/raw`), which pushes the job by WebSocket to the tablet that owns the printer.
 */
export const sendRawPrintJob = async ({
  printActions,
  printer,
  bytes,
  companyId,
  currentDeviceId = '',
}) => {
  if (!printer?.device) {
    throw new Error('Selecione a impressora.');
  }

  if (
    isThermalPrinterRuntimeSupported &&
    isPrinterAttachedToThisDevice(printer, currentDeviceId)
  ) {
    await printOnThermalPrinter({
      ...resolveThermalPrinterTarget(printer),
      payload: bytes,
      feed: 0,
      cut: false,
    });
    return {mode: 'local'};
  }

  await printActions.printRaw({
    device: printer.device,
    ...(printer.type ? {type: printer.type} : {}),
    ...(companyId ? {people: companyId} : {}),
    content: bytesToBase64(bytes),
  });
  return {mode: 'remote'};
};

export {grayPagesToEscPos};
