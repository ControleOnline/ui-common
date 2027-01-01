import {
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
  getPrinterHost,
  getPrinterTransport,
} from '@controleonline/ui-common/src/react/utils/printerDevices.js';
import {formatMessage} from '@controleonline/ui-common/src/utils/translateNormalize.js';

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

// Fallback names; describeRealtimeText translates them (configs/print_server transport* keys).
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

const TRANSPORT_TEXT_KEYS = {
  'socket+firebase': 'transportFirebaseAndSocket',
  firebase: 'transportFirebase',
  socket: 'transportSocket',
};

const normalizeKeyText = value =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * global.t.t never answers empty: a missing row comes back as formatMessage(key) and is persisted
 * that way (the backend may Title-Case it). Such an answer is the untranslated key, not a text, so
 * it counts as missing (same rule as systemErrorMessage.serverUnavailableMessage).
 */
const isUntranslated = (value, key) => {
  const text = normalizeKeyText(value);
  return !text || text === normalizeKeyText(key) || text === normalizeKeyText(formatMessage(key));
};

/**
 * Online/Offline line of the print server screen. `translate(key)` reads store configs, type
 * print_server (global.t); an empty or untranslated answer falls back to the accented pt-BR text.
 */
export const describeRealtimeText = (snapshot = {}, translate = () => '') => {
  const tr = (key, fallback) => {
    const value = translate(key);
    return isUntranslated(value, key) ? fallback : value;
  };
  if (!snapshot?.online) {
    return tr(
      'realtimeOffline',
      'Offline: sem conexão de tempo real (Firebase/WebSocket); a fila é conferida a cada 5 minutos.',
    );
  }
  const transportKey = TRANSPORT_TEXT_KEYS[snapshot.realtimeTransport];
  const transport =
    (transportKey && tr(transportKey, snapshot.realtimeLabel)) ||
    tr('realtimeGeneric', 'tempo real');
  return `${tr('realtimeOnline', 'Online: recebendo trabalhos pelo')} ${transport}.`;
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
    realtimeTransport: realtime.transport,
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
