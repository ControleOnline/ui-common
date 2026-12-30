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

const TRANSPORT_NAMES = {
  'socket+firebase': 'Firebase e WebSocket',
  firebase: 'Firebase',
  socket: 'WebSocket',
};

/**
 * Realtime state from the `websocket` store summary: online when the Firebase inbox OR the
 * websocket is connected (the websocket server is being switched off; Firebase alone is online).
 */
export const describeRealtimeStatus = (summary = {}) => {
  const firebase = summary?.firebaseConnected === true;
  const socket = summary?.socketConnected === true;
  const online = summary?.connected === true || firebase || socket;
  const transport =
    summary?.transport && summary.transport !== 'none'
      ? summary.transport
      : firebase && socket
        ? 'socket+firebase'
        : firebase
          ? 'firebase'
          : socket || online
            ? 'socket'
            : 'none';
  return {online, transport, transportLabel: TRANSPORT_NAMES[transport] || ''};
};

/** Everything the print server screen shows, as plain data (testable without React). */
export const buildPrintServerSnapshot = ({
  printers = [],
  statusByDevice = {},
  spool = [],
  websocketConnected = false,
  realtimeSummary = null,
  lastCompletedRequest = null,
  error = '',
} = {}) => {
  const realtime = describeRealtimeStatus(
    realtimeSummary || {connected: websocketConnected === true},
  );
  return {
    online: realtime.online,
    realtimeLabel: realtime.transportLabel,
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
  };
};
