import {
  DEFAULT_NETWORK_PRINTER_PORT,
  DEFAULT_NETWORK_PRINTER_CODE_PAGE,
  getPrinterHost,
  NETWORK_PRINTER_CODE_PAGE_CONFIG_KEY,
  NETWORK_PRINTER_PORT_CONFIG_KEY,
  normalizePrinterPort,
  resolveThermalPrinterTarget,
} from '@controleonline/ui-common/src/react/utils/printerDevices';
import {
  decodeNetworkPrinterPayload,
  printOnNetworkPrinter,
} from '@controleonline/ui-common/src/react/services/NetworkPrinterService';
import {printOnThermalPrinter} from '@controleonline/ui-common/src/react/services/ThermalPrinterService';

/**
 * Print spool content on a managed printer when available: IP printers go through TCP, printers
 * plugged into this device go through Bluetooth/USB (app-community#2164).
 * @returns {Promise<boolean>} true if managed printer handled the job
 */
export const printOnManagedNetworkPrinter = async ({
  managedPrinter,
  content,
}) => {
  if (!managedPrinter) {
    return false;
  }

  const printerCodePage =
    managedPrinter?.configs?.[NETWORK_PRINTER_CODE_PAGE_CONFIG_KEY] ||
    DEFAULT_NETWORK_PRINTER_CODE_PAGE;
  const payload = decodeNetworkPrinterPayload(content, {
    codePage: printerCodePage,
  });

  const thermalTarget = resolveThermalPrinterTarget(managedPrinter);
  if (thermalTarget) {
    await printOnThermalPrinter({
      ...thermalTarget,
      payload,
      codePage: printerCodePage,
    });
    return true;
  }

  const printerHost = getPrinterHost(managedPrinter);
  const printerPort = normalizePrinterPort(
    managedPrinter?.configs?.[NETWORK_PRINTER_PORT_CONFIG_KEY] ||
      DEFAULT_NETWORK_PRINTER_PORT,
  );

  await printOnNetworkPrinter({
    host: printerHost,
    port: printerPort,
    codePage: printerCodePage,
    payload,
  });

  return true;
};
