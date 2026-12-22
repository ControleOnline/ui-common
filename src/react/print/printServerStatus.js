import {
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
  getPrinterHost,
  getPrinterTransport,
} from '@controleonline/ui-common/src/react/utils/printerDevices.js';

const normalizeId = value => String(value || '').trim();

const TRANSPORT_LABELS = {
  [PRINTER_TRANSPORT_BLUETOOTH]: 'Bluetooth',
  [PRINTER_TRANSPORT_USB]: 'USB',
};

/** Human status of one printer from the native check (`{connected, paperOut, paperNearEnd, error}`). */
export const describePrinterStatus = status => {
  if (!status) {
    return {connected: false, label: 'Verificando...'};
  }
  if (!status.connected) {
    return {connected: false, label: status.error || 'Impressora desconectada.'};
  }
  if (status.paperOut === true) {
    return {connected: true, label: 'Conectada, sem papel.'};
  }
  if (status.paperNearEnd === true) {
    return {connected: true, label: 'Conectada, papel acabando.'};
  }
  return {connected: true, label: 'Conectada e pronta.'};
};

/** Everything the print server screen shows, as plain data (testable without React). */
export const buildPrintServerSnapshot = ({
  printers = [],
  statusByDevice = {},
  spool = [],
  websocketConnected = false,
  lastCompletedRequest = null,
  error = '',
} = {}) => ({
  online: websocketConnected === true,
  queueLength: Array.isArray(spool) ? spool.length : 0,
  lastError:
    lastCompletedRequest?.status === 'error'
      ? lastCompletedRequest.error || String(error || '')
      : String(error || ''),
  printers: (Array.isArray(printers) ? printers : []).map(printer => {
    const deviceId = normalizeId(printer?.device);
    const status = describePrinterStatus(statusByDevice[deviceId]);
    return {
      deviceId,
      address: getPrinterHost(printer),
      transportLabel: TRANSPORT_LABELS[getPrinterTransport(printer)] || 'Rede',
      connected: status.connected,
      statusLabel: status.label,
    };
  }),
});
