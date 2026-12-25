// ui-ppc#116 block: ui-common#285, #289–#294 (device detail and printer registration).
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  getPrinterManagerDeviceOptions,
  resolveRuntimeDevice,
} from '../../../react/utils/printerDevices.js';
import {
  contrastRatio,
  getOnButtonColor,
  pickReadableColor,
  resolveCssColor,
} from '../../../react/utils/readableColor.js';
import {
  describeLabelPrinter,
  uniquePrinterOptions,
} from '../../../react/pages/Devices/detail/labelPrinterStatus.js';
import {
  DEFAULT_DEVICE_CONFIGS,
  DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY,
} from '../../../react/config/deviceConfigValues.js';
import {deviceConfigText} from '../../../react/utils/deviceConfigTexts.js';
import {printerOptionLabel} from '../../../react/pages/Devices/detail/labelPrinterStatus.js';

const company = {id: 1};
const config = (device, type, extra = {}) => ({
  id: `${device}-${type}`,
  type,
  people: company,
  device: {device, alias: extra.alias || '', type},
  configs: extra.configs || {},
});

describe('getPrinterManagerDeviceOptions (ui-common#285)', () => {
  const deviceConfigs = [
    config('pdv-1', 'PDV', {alias: 'Caixa'}),
    config('tablet-gestor', 'MANAGER', {alias: 'On Gestor'}),
    config('192.168.0.9', 'PRINT'),
    config('cam-1', 'IP_CAMERA'),
  ];

  it('accepts MANAGER (any app device) and leaves printers/cameras out', () => {
    const ids = getPrinterManagerDeviceOptions({deviceConfigs, companyId: 1}).map(o => o.deviceId);
    assert.deepEqual(ids.sort(), ['pdv-1', 'tablet-gestor']);
  });

  it('offers "Este aparelho" first, flagged to create its device_config when missing', () => {
    const options = getPrinterManagerDeviceOptions({
      deviceConfigs,
      companyId: 1,
      currentDevice: {device: 'tablet-novo', type: 'MANAGER'},
    });
    assert.equal(options[0].deviceId, 'tablet-novo');
    assert.equal(options[0].isCurrentDevice, true);
    assert.equal(options[0].needsDeviceConfig, true);
    assert.match(options[0].label, /^Este aparelho/);
  });

  it('marks an existing current device without duplicating it', () => {
    const options = getPrinterManagerDeviceOptions({
      deviceConfigs,
      companyId: 1,
      currentDevice: {device: 'tablet-gestor', type: 'MANAGER'},
    });
    assert.equal(options.filter(o => o.deviceId === 'tablet-gestor').length, 1);
    assert.equal(options[0].needsDeviceConfig, false);
    assert.equal(options[0].label, 'Este aparelho — On Gestor (MANAGER)');
  });

  it('never offers the printer being edited as its own manager', () => {
    const options = getPrinterManagerDeviceOptions({
      deviceConfigs,
      companyId: 1,
      excludeDeviceId: 'tablet-gestor',
      currentDevice: {device: 'tablet-gestor', type: 'MANAGER'},
    });
    assert.ok(!options.some(o => o.deviceId === 'tablet-gestor'));
  });

  it('resolveRuntimeDevice prefers the runtime device_config', () => {
    assert.deepEqual(
      resolveRuntimeDevice({
        runtimeDeviceConfig: {type: 'MANAGER', device: {device: 'tab', alias: 'Tab'}},
        runtimeDevice: {device: 'printer-host', type: 'PRINT'},
      }),
      {device: 'tab', type: 'MANAGER', alias: 'Tab'},
    );
    assert.equal(resolveRuntimeDevice({}), null);
  });
});

describe('readable colors (ui-common#290, #291)', () => {
  const vars = {'--co-theme-buttonBackground': '#7A1010', '--co-theme-buttonIcon': '#4A2A1A', '--co-theme-textInverse': '#FFFFFF'};
  const read = name => vars[name] || '';

  it('resolves var(--co-theme-*) from :root and its fallback', () => {
    assert.equal(resolveCssColor('var(--co-theme-buttonBackground)', read), '#7A1010');
    assert.equal(resolveCssColor('var(--missing, #123456)', read), '#123456');
  });

  it('skips the dark-brown icon over dark red and takes the on-primary token', () => {
    const theme = {
      buttonBackground: 'var(--co-theme-buttonBackground)',
      buttonIcon: 'var(--co-theme-buttonIcon)',
      textInverse: 'var(--co-theme-textInverse)',
    };
    assert.equal(getOnButtonColor(theme, read), 'var(--co-theme-textInverse)');
    assert.ok(contrastRatio(getOnButtonColor(theme, read), theme.buttonBackground, read) >= 4.5);
  });

  it('keeps a readable configured token', () => {
    assert.equal(getOnButtonColor({buttonBackground: '#00BAB1', buttonIcon: '#000000'}), '#000000');
  });

  it('falls back to black/white when no token is readable', () => {
    assert.equal(pickReadableColor({background: '#7A1010', candidates: ['#6A1A1A']}), '#FFFFFF');
    assert.equal(pickReadableColor({background: '#F5F5F5', candidates: ['#EEEEEE']}), '#000000');
  });

  it('does not change anything when the background cannot be read yet', () => {
    assert.equal(pickReadableColor({background: 'var(--nope)', candidates: ['var(--x)'], readVariable: () => ''}), 'var(--x)');
  });
});

describe('label printer status (ui-common#294) and printer picker (#289)', () => {
  const printers = [
    {device: 'AA:BB', alias: 'Bluetooth PCP', configs: {'print-network-manager-device': 'tablet-pcp'}},
    {device: 'AA:BB', alias: 'Bluetooth PCP (dup)', configs: {}},
    {device: '10.0.0.5', alias: 'Cozinha', configs: {'print-network-manager-device': 'pdv-1'}},
  ];

  it('dedupes printers by device string for the picker', () => {
    assert.equal(uniquePrinterOptions(printers).length, 2);
  });

  it('uses the fixed printer of the device (config printer) first', () => {
    const status = describeLabelPrinter({configs: {printer: '10.0.0.5'}, printerOptions: printers, deviceString: 'tablet-pcp'});
    assert.equal(status.kind, 'configured');
    assert.equal(status.label, 'Cozinha (10.0.0.5)');
  });

  it('falls back to a printer whose responsible device is this one', () => {
    const status = describeLabelPrinter({configs: '{}', printerOptions: printers, deviceString: 'tablet-pcp'});
    assert.equal(status.kind, 'attached');
    assert.equal(status.label, 'Bluetooth PCP (AA:BB)');
  });

  it('reports none when nothing can print the labels', () => {
    assert.equal(describeLabelPrinter({configs: {}, printerOptions: printers, deviceString: 'outro'}).kind, 'none');
  });
});

describe('picking: one scan picks everything (ui-ppc#115)', () => {
  it('key exists and is off by default', () => {
    assert.equal(DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY, 'display-picking-scan-picks-all');
    assert.equal(DEFAULT_DEVICE_CONFIGS[DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY], '0');
  });
});

describe('device texts go through the translator (ui-ppc#116)', () => {
  const withTranslator = (answer, run) => {
    const previous = global.t;
    global.t = {t: (store, type, key) => answer(store, type, key)};
    try {
      run();
    } finally {
      global.t = previous;
    }
  };

  it('shows the pt-BR default while the company has no translation', () => {
    assert.equal(deviceConfigText('label', 'currentDevice'), 'Este aparelho');
    withTranslator((store, type, key) => key, () => {
      assert.equal(deviceConfigText('label', 'scanPicksAll'), 'Um bip separa a quantidade toda');
    });
    withTranslator(() => 'Scan Picks All', () => {
      assert.equal(deviceConfigText('label', 'scanPicksAll'), 'Um bip separa a quantidade toda');
    });
  });

  it('uses the revised translation of store configs', () => {
    withTranslator((store, type, key) => (store === 'configs' ? `[${type}.${key}]` : key), () => {
      assert.equal(deviceConfigText('title', 'picking'), '[title.picking]');
      assert.equal(printerOptionLabel({device: 'abc'}), '[label.printer] abc');
      const options = getPrinterManagerDeviceOptions({
        deviceConfigs: [],
        companyId: 1,
        currentDevice: {device: 'tab-1', type: 'MANAGER'},
      });
      assert.equal(options[0].label, '[label.currentDevice] (MANAGER)');
    });
  });
});
