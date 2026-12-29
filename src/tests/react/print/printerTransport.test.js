const {jest} = require('@jest/globals');

jest.mock('react-native', () => ({Platform: {OS: 'android'}}));

const {describe, expect, it} = global;

const {
  PRINTER_TRANSPORT_BLUETOOTH,
  PRINTER_TRANSPORT_USB,
  describePrinterLocation,
  getManagedPrinterDevices,
  getPrinterTransport,
  isDeviceAttachedPrinter,
  resolveThermalPrinterTarget,
} = require('../../../react/utils/printerDevices');
const {buildPrintServerSnapshot} = require('../../../react/print/printServerStatus');

const printer = (transport, extra = {}) => ({
  device: 'AA:BB:CC:DD:EE:FF',
  type: 'PRINT',
  configs: {
    'print-network-transport': transport,
    'print-network-manager-device': 'tablet-1',
    ...extra,
  },
});

describe('printers attached to a device (app-community#2164)', () => {
  it('defaults to TCP and recognizes Bluetooth and USB', () => {
    expect(getPrinterTransport({configs: {}})).toBe('tcp-raw');
    expect(getPrinterTransport(printer('nonsense'))).toBe('tcp-raw');
    expect(isDeviceAttachedPrinter(printer(PRINTER_TRANSPORT_BLUETOOTH))).toBe(true);
    expect(isDeviceAttachedPrinter(printer('tcp-raw'))).toBe(false);
  });

  it('resolves the native target (Bluetooth MAC or USB vendor:product)', () => {
    expect(resolveThermalPrinterTarget(printer(PRINTER_TRANSPORT_BLUETOOTH))).toEqual({
      transport: 'bluetooth',
      address: 'AA:BB:CC:DD:EE:FF',
      chunkBytes: 1024,
      delayMs: 4,
    });
    expect(
      resolveThermalPrinterTarget(
        printer(PRINTER_TRANSPORT_BLUETOOTH, {
          'print-bluetooth-chunk-bytes': '512',
          'print-bluetooth-chunk-delay-ms': '0',
        }),
      ),
    ).toMatchObject({chunkBytes: 512, delayMs: 0});
    expect(
      resolveThermalPrinterTarget({...printer(PRINTER_TRANSPORT_USB), device: '1fc9:2016'}),
    ).toEqual({transport: 'usb', address: '1fc9:2016'});
    expect(resolveThermalPrinterTarget(printer('tcp-raw'))).toBeNull();
  });

  it('labels the printer as local, remote or network for the print button', () => {
    const attached = printer(PRINTER_TRANSPORT_BLUETOOTH);
    expect(describePrinterLocation({printer: attached, currentDeviceId: 'tablet-1'}).kind).toBe('local');
    const remote = describePrinterLocation({printer: attached, currentDeviceId: 'pdv-9', managerAlias: 'Caixa'});
    expect(remote.kind).toBe('remote');
    expect(remote.label).toMatch(/Caixa/);
    expect(describePrinterLocation({printer: printer('tcp-raw'), currentDeviceId: 'x'}).kind).toBe('network');
  });

  it('lists the printer under the tablet that manages it', () => {
    const deviceConfigs = [
      {
        id: 1,
        type: 'PRINT',
        people: {id: 7},
        device: {device: 'AA:BB:CC:DD:EE:FF'},
        configs: JSON.stringify({
          'print-network-transport': PRINTER_TRANSPORT_BLUETOOTH,
          'print-network-manager-device': 'tablet-1',
        }),
      },
    ];

    expect(getManagedPrinterDevices({deviceConfigs, companyId: 7, managerDeviceId: 'tablet-1'})).toHaveLength(1);
    expect(getManagedPrinterDevices({deviceConfigs, companyId: 7, managerDeviceId: 'other'})).toHaveLength(0);
  });
});

describe('print server snapshot', () => {
  it('summarizes queue, websocket and each printer', () => {
    const snapshot = buildPrintServerSnapshot({
      printers: [printer(PRINTER_TRANSPORT_BLUETOOTH)],
      statusByDevice: {'AA:BB:CC:DD:EE:FF': {connected: true, paperOut: true}},
      spool: [{id: 1}, {id: 2}],
      websocketConnected: true,
    });

    expect(snapshot.online).toBe(true);
    expect(snapshot.queueLength).toBe(2);
    expect(snapshot.printers[0].transportLabel).toBe('Bluetooth');
    expect(snapshot.printers[0].statusLabel).toMatch(/sem papel/);
    expect(
      buildPrintServerSnapshot({printers: [printer('usb-escpos')]}).printers[0].statusLabel,
    ).toBe('Verificando...');
  });
});
