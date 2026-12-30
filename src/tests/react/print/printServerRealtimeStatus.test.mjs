// WebSocket shutdown: the print server is online over Firebase alone and never polls every 10 s.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {describe, it} from 'node:test';
import {
  buildPrintServerSnapshot,
  describeRealtimeStatus,
} from '../../../react/print/printServerStatus.js';
import {
  PRINT_SPOOL_SAFETY_RECHECK_MS,
  SOCKET_PRINT_POLL_INTERVAL_DISCONNECTED,
} from '../../../react/utils/printSpoolUtils.js';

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
