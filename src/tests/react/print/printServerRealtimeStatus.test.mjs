// WebSocket shutdown: the print server is online over Firebase alone and never polls every 10 s.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {describe, it} from 'node:test';
import {
  buildPrintServerSnapshot,
  describeRealtimeStatus,
  describeRealtimeText,
  PRINT_SERVER_TEXTS,
  printServerText,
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

  it('writes the connection line through translation, with accented pt-BR fallbacks and no channel name', () => {
    const firebase = buildPrintServerSnapshot({
      realtimeSummary: {connected: true, firebaseConnected: true, transport: 'firebase'},
    });
    const both = buildPrintServerSnapshot({realtimeSummary: {socketConnected: true, firebaseConnected: true}});
    const offline = buildPrintServerSnapshot({});
    assert.equal(firebase.realtimeTransport, 'firebase');
    assert.equal(describeRealtimeText(firebase), 'Conectado: recebendo trabalhos em tempo real.');
    assert.equal(describeRealtimeText(both), 'Conectado: recebendo trabalhos em tempo real.');
    assert.equal(
      describeRealtimeText(offline),
      'Sem conexão em tempo real. A fila de impressão é conferida a cada 5 minutos.',
    );

    const rows = {realtimeConnected: 'Conectado agora', realtimeDisconnected: 'Sem tempo real'};
    const asked = [];
    const translate = key => {
      asked.push(key);
      return rows[key];
    };
    assert.equal(describeRealtimeText(firebase, translate), 'Conectado agora');
    assert.equal(describeRealtimeText(offline, translate), 'Sem tempo real');
    assert.deepEqual(asked, ['realtimeConnected', 'realtimeDisconnected']);
  });

  it('keeps engineering terms and unaccented words out of every screen text', () => {
    Object.entries(PRINT_SERVER_TEXTS).forEach(([key, text]) => {
      assert.equal(/firebase|websocket|socket/i.test(text), false, `${key}: ${text}`);
      assert.equal(/\b(impressao|nao|modulo|responsavel|conexao)\b/i.test(text), false, `${key}: ${text}`);
    });
    assert.equal(PRINT_SERVER_TEXTS.title, 'Servidor de impressão');
  });

  it('treats the untranslated key that global.t.t returns for a missing row as missing', () => {
    // Mirrors Translate.t: a missing row answers formatMessage(key), never ''.
    const realLike = rows => key => rows[key] ?? formatMessage(key);
    const offline = buildPrintServerSnapshot({});
    const firebase = buildPrintServerSnapshot({
      realtimeSummary: {connected: true, firebaseConnected: true, transport: 'firebase'},
    });

    assert.equal(realLike({})('realtimeDisconnected'), 'Realtime Disconnected');
    assert.equal(describeRealtimeText(offline, realLike({})), PRINT_SERVER_TEXTS.realtimeDisconnected);
    assert.equal(describeRealtimeText(firebase, realLike({})), PRINT_SERVER_TEXTS.realtimeConnected);
    assert.equal(printServerText('noPrinters', realLike({})), PRINT_SERVER_TEXTS.noPrinters);

    // Rows persisted from the missing key (backend Title Case) or holding the raw key.
    const persisted = realLike({
      realtimeDisconnected: 'Realtime Disconnected',
      realtimeConnected: 'realtimeConnected',
      title: 'Title',
    });
    assert.equal(describeRealtimeText(offline, persisted), PRINT_SERVER_TEXTS.realtimeDisconnected);
    assert.equal(describeRealtimeText(firebase, persisted), PRINT_SERVER_TEXTS.realtimeConnected);
    assert.equal(printServerText('title', persisted), 'Servidor de impressão');

    // A real translation row still wins.
    const translated = realLike({realtimeDisconnected: 'Offline agora.', title: 'Print server'});
    assert.equal(describeRealtimeText(offline, translated), 'Offline agora.');
    assert.equal(printServerText('title', translated), 'Print server');
  });

  it('the print server page reads its texts from configs/print_server', () => {
    const page = source('pages/PrintServerPage.js');
    assert.match(page, /global\.t\?\.t\('configs', 'print_server', key\)/);
    assert.match(page, /describeRealtimeText\(snapshot, translatePrintServer\)/);
    ['title', 'noThermalModule', 'noPrinters'].forEach(key => {
      assert.ok(page.includes(`printServerText('${key}', translatePrintServer)`), key);
    });
    assert.equal(/\b(impressao|nao|modulo|responsavel|conexao)\b/i.test(page.replace(/TEST_TEXT =[^;]+;/, '')), false);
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
