// WebSocket shutdown: the print server is online over Firebase alone and never polls every 10 s.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {describe, it} from 'node:test';
import {
  buildPrintServerSnapshot,
  describeRealtimeStatus,
  describeRealtimeText,
} from '../../../react/print/printServerStatus.js';
import {
  PRINT_SPOOL_SAFETY_RECHECK_MS,
  SOCKET_PRINT_POLL_INTERVAL_DISCONNECTED,
} from '../../../react/utils/printSpoolUtils.js';
import {formatMessage} from '../../../utils/translateNormalize.js';

describe('print server realtime status', () => {
  it('is online over Firebase, the websocket or both, offline only when neither', () => {
    assert.deepEqual(
      describeRealtimeStatus({connected: true, firebaseConnected: true, socketConnected: false, transport: 'firebase'}),
      {online: true, transport: 'firebase', transportLabel: 'Firebase'},
    );
    assert.equal(describeRealtimeStatus({socketConnected: true, firebaseConnected: true}).transport, 'socket+firebase');
    assert.equal(describeRealtimeStatus({connected: true}).transportLabel, 'WebSocket');
    assert.deepEqual(describeRealtimeStatus({connected: false, transport: 'none'}), {
      online: false,
      transport: 'none',
      transportLabel: '',
    });
    assert.equal(describeRealtimeStatus(undefined).online, false);
  });

  it('builds the screen snapshot from the store summary', () => {
    const snapshot = buildPrintServerSnapshot({
      realtimeSummary: {connected: true, socketConnected: false, firebaseConnected: true, transport: 'firebase'},
    });
    assert.equal(snapshot.online, true);
    assert.equal(snapshot.realtimeLabel, 'Firebase');
    assert.equal(buildPrintServerSnapshot({websocketConnected: true}).online, true);
    assert.equal(buildPrintServerSnapshot({}).online, false);
  });

  it('writes the Online/Offline line through translation, with accented pt-BR fallbacks', () => {
    const firebase = buildPrintServerSnapshot({
      realtimeSummary: {connected: true, firebaseConnected: true, transport: 'firebase'},
    });
    assert.equal(firebase.realtimeTransport, 'firebase');
    assert.equal(describeRealtimeText(firebase), 'Online: recebendo trabalhos pelo Firebase.');
    assert.equal(
      describeRealtimeText(buildPrintServerSnapshot({realtimeSummary: {socketConnected: true, firebaseConnected: true}})),
      'Online: recebendo trabalhos pelo Firebase e WebSocket.',
    );
    assert.equal(
      describeRealtimeText(buildPrintServerSnapshot({})),
      'Offline: sem conexão de tempo real (Firebase/WebSocket); a fila é conferida a cada 5 minutos.',
    );

    const rows = {realtimeOnline: 'Online via', transportFirebase: 'Firebase RTDB', realtimeOffline: 'Sem tempo real'};
    const asked = [];
    const translate = key => {
      asked.push(key);
      return rows[key];
    };
    assert.equal(describeRealtimeText(firebase, translate), 'Online via Firebase RTDB.');
    assert.equal(describeRealtimeText(buildPrintServerSnapshot({}), translate), 'Sem tempo real');
    assert.deepEqual(asked, ['transportFirebase', 'realtimeOnline', 'realtimeOffline']);
  });

  it('treats the untranslated key that global.t.t returns for a missing row as missing', () => {
    // Mirrors Translate.t: a missing row answers formatMessage(key), never ''.
    const realLike = rows => key => rows[key] ?? formatMessage(key);
    const offline = buildPrintServerSnapshot({});
    const firebase = buildPrintServerSnapshot({
      realtimeSummary: {connected: true, firebaseConnected: true, transport: 'firebase'},
    });
    const offlineText =
      'Offline: sem conexão de tempo real (Firebase/WebSocket); a fila é conferida a cada 5 minutos.';

    assert.equal(realLike({})('realtimeOffline'), 'Realtime Offline');
    assert.equal(describeRealtimeText(offline, realLike({})), offlineText);
    assert.equal(describeRealtimeText(firebase, realLike({})), 'Online: recebendo trabalhos pelo Firebase.');

    // Rows persisted from the missing key (backend Title Case) or holding the raw key.
    const persisted = realLike({
      realtimeOffline: 'Realtime Offline',
      realtimeOnline: 'Realtime Online',
      transportFirebase: 'transportFirebase',
    });
    assert.equal(describeRealtimeText(offline, persisted), offlineText);
    assert.equal(describeRealtimeText(firebase, persisted), 'Online: recebendo trabalhos pelo Firebase.');

    // A real translation row still wins.
    const translated = realLike({realtimeOffline: 'Sem conexão em tempo real.'});
    assert.equal(describeRealtimeText(offline, translated), 'Sem conexão em tempo real.');
  });

  it('the print server page reads the realtime line from describeRealtimeText (configs/print_server)', () => {
    const page = source('pages/PrintServerPage.js');
    assert.match(page, /global\.t\?\.t\('configs', 'print_server', key\)/);
    assert.match(page, /describeRealtimeText\(snapshot, translateRealtime\)/);
    assert.equal(page.includes('sem conexao'), false);
  });

  it('only rechecks the spool every 5 minutes, connected or not', () => {
    assert.equal(PRINT_SPOOL_SAFETY_RECHECK_MS, 5 * 60 * 1000);
    assert.equal(SOCKET_PRINT_POLL_INTERVAL_DISCONNECTED, PRINT_SPOOL_SAFETY_RECHECK_MS);
  });
});

const source = path => fs.readFileSync(new URL(`../../../react/${path}`, import.meta.url), 'utf8');

describe('realtime wiring contracts', () => {
  it('PrintService effects poll only with the slow safety recheck', () => {
    const hook = source('hooks/usePrintSpoolEffects.js');
    assert.match(hook, /setInterval\(\(\) => \{\s*printActions\.setReload\(true\);\s*\}, PRINT_SPOOL_SAFETY_RECHECK_MS\)/);
    assert.equal(hook.includes('SOCKET_PRINT_POLL_INTERVAL_DISCONNECTED'), false);
  });

  it('the web listener starts Firebase without env.SOCKET', () => {
    const listener = source('components/WebsocketListener.web.js');
    assert.match(listener, /if \(!device\?\.id \|\| \(!socketUrl && !firebaseConfig\)\)/);
    assert.match(listener, /onStateChange,/);
  });
});

describe('realtime module size (500-line limit)', () => {
  it('keeps every realtime runtime module under 500 lines', () => {
    [
      'utils/websocketSharedRuntime.js',
      'utils/websocketRuntimeState.js',
      'utils/socketRuntimePipeline.js',
      'utils/socketRuntimeFooter.js',
      'utils/realtimeFirebase.js',
      'print/printServerStatus.js',
    ].forEach(path => {
      const lines = source(path).split('\n').length;
      assert.ok(lines <= 500, `${path} has ${lines} lines`);
    });
  });
});
