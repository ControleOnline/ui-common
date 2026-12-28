import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  backgroundPrintsAttachedPrinters,
  foregroundManagedPrinters,
  PRINT_WAKE_APP_KEY,
  shouldRegisterPrintWake,
  toBackgroundRuntimePrinter,
  PRINT_ROUTE_MISSING_DESTINATION,
  resolvePrintRoutingError,
  resolveSpoolDeviceIdsForRuntime,
} from '../../../react/utils/printRouting.js';

const PRINT_DEVICE_TYPE = 'PRINT';
const PDV_DEVICE_TYPE = 'PDV';
const DISPLAY_DEVICE_TYPE = 'DISPLAY';

describe('resolveSpoolDeviceIdsForRuntime (print routing #628)', () => {
  const managedPrinters = [
    {device: 'printer-a', type: PRINT_DEVICE_TYPE},
    {device: 'printer-b', type: PRINT_DEVICE_TYPE},
  ];

  it('PDV includes local + managed .device ids', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'pdv-1',
      runtimeDeviceType: PDV_DEVICE_TYPE,
      managedPrinters,
      includeLocalDevice: true,
    });
    assert.deepEqual(ids.sort(), ['pdv-1', 'printer-a', 'printer-b'].sort());
  });

  it('accepts deviceId fallback and prefers device', () => {
    const idsWithOnlyDeviceId = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'pdv-1',
      runtimeDeviceType: PDV_DEVICE_TYPE,
      managedPrinters: [{deviceId: 'should-not-be-used', type: PRINT_DEVICE_TYPE}],
      includeLocalDevice: false,
    });
    const preferred = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'pdv-1',
      runtimeDeviceType: PDV_DEVICE_TYPE,
      managedPrinters: [{device: 'printer-a'}],
      includeLocalDevice: false,
    });
    assert.deepEqual(preferred, ['printer-a']);
    assert.deepEqual(idsWithOnlyDeviceId, ['should-not-be-used']);
  });

  it('DISPLAY only polls managed printers', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'display-1',
      runtimeDeviceType: DISPLAY_DEVICE_TYPE,
      managedPrinters,
    });
    assert.deepEqual(ids.sort(), ['printer-a', 'printer-b'].sort());
  });

  it('PRINT runtime does not receive jobs (no spool poll)', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'printer-a',
      runtimeDeviceType: PRINT_DEVICE_TYPE,
      managedPrinters,
    });
    assert.deepEqual(ids, []);
  });

  it('a tablet registered as DEVICE is a print server for the printers it manages (#2164)', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'tablet-1',
      runtimeDeviceType: 'DEVICE',
      managedPrinters,
    });
    assert.deepEqual(ids.sort(), ['printer-a', 'printer-b'].sort());
  });

  it('a DEVICE that manages no printer polls nothing (#2164)', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'tablet-1',
      runtimeDeviceType: 'DEVICE',
      managedPrinters: [],
    });
    assert.deepEqual(ids, []);
  });

  it('web runtimes never poll, even with managed printers (#2164)', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'tablet-1',
      runtimeDeviceType: 'DEVICE',
      isWebRuntime: true,
      managedPrinters,
    });
    assert.deepEqual(ids, []);
  });

  it('empty managed list + no local => no destinations', () => {
    const ids = resolveSpoolDeviceIdsForRuntime({
      runtimeDeviceId: 'pdv-1',
      runtimeDeviceType: PDV_DEVICE_TYPE,
      managedPrinters: [],
      includeLocalDevice: false,
    });
    assert.deepEqual(ids, []);
  });
});

describe('resolvePrintRoutingError', () => {
  it('returns a visible message when routing has no destination', () => {
    assert.equal(resolvePrintRoutingError({}), PRINT_ROUTE_MISSING_DESTINATION);
  });

  it('is silent when a printer device is selected', () => {
    assert.equal(
      resolvePrintRoutingError({selectedPrinter: {device: 'printer-a'}}),
      '',
    );
  });
});

describe('Bluetooth/USB printers in the background service (app-community#2328)', () => {
  const bt = {device: '66:32:0F:E0:D3:49', attached: true};
  const ip = {device: 'abc', attached: false};
  const isAttached = printer => printer.attached;

  it('only an Android APK that exposes attachedPrinters prints them in background', () => {
    assert.equal(backgroundPrintsAttachedPrinters({platform: 'android', module: {attachedPrinters: true}}), true);
    assert.equal(backgroundPrintsAttachedPrinters({platform: 'android', module: {}}), false);
    assert.equal(backgroundPrintsAttachedPrinters({platform: 'web', module: {attachedPrinters: true}}), false);
  });

  it('the screen skips the printers the service owns, and keeps them on older APKs', () => {
    assert.deepEqual(foregroundManagedPrinters([bt, ip], {attachedSupported: true, isAttached}), [ip]);
    assert.deepEqual(foregroundManagedPrinters([bt, ip], {attachedSupported: false, isAttached}), [bt, ip]);
  });

  it('registers Bluetooth printers with transport and address, TCP ones with host', () => {
    const thermalTarget = {transport: 'bluetooth', address: '66:32:0F:E0:D3:49'};
    assert.deepEqual(
      toBackgroundRuntimePrinter({deviceId: '66:32:0F:E0:D3:49', thermalTarget, attachedSupported: true}),
      {deviceId: '66:32:0F:E0:D3:49', host: '', port: '', transport: 'bluetooth', address: '66:32:0F:E0:D3:49'},
    );
    assert.equal(toBackgroundRuntimePrinter({deviceId: 'x', thermalTarget, attachedSupported: false}), null);
    assert.deepEqual(toBackgroundRuntimePrinter({deviceId: 'abc', host: '10.0.0.5', port: '9100'}), {deviceId: 'abc', host: '10.0.0.5', port: '9100'});
    assert.equal(toBackgroundRuntimePrinter({deviceId: 'abc', host: ''}), null);
  });
});

describe('Firebase print wake-up (ui-common#361)', () => {
  it('registers only on Android, when the APK has the wake-up service and the device prints in background', () => {
    const module = {printWake: true};
    assert.equal(PRINT_WAKE_APP_KEY, 'print');
    assert.equal(shouldRegisterPrintWake({platform: 'android', module, printEnabled: true}), true);
    assert.equal(shouldRegisterPrintWake({platform: 'android', module, printEnabled: false}), false);
    assert.equal(shouldRegisterPrintWake({platform: 'android', module: {}, printEnabled: true}), false);
    assert.equal(shouldRegisterPrintWake({platform: 'ios', module, printEnabled: true}), false);
    assert.equal(shouldRegisterPrintWake(), false);
  });
});
