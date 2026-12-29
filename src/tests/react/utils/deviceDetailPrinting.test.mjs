// ui-ppc#116 block: ui-common#285, #289–#294 (device detail and printer registration).
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  deviceTypeName,
  getPrinterManagerDeviceOptions,
  isManagerOptionLocked,
  resolveManagerSelection,
  resolveRuntimeDevice,
} from '../../../react/utils/printerDevices.js';
import {
  buildPrinterFormPayload,
  buildResponsibleDeviceConfig,
} from '../../../react/pages/printerForm/printerFormPayload.js';
import {
  contrastRatio,
  getOnButtonColor,
  pickReadableColor,
  resolveCssColor,
} from '../../../react/utils/readableColor.js';
import {
  describeLabelPrinter,
  splitMessageLink,
  uniquePrinterOptions,
} from '../../../react/pages/Devices/detail/labelPrinterStatus.js';
import {readFileSync} from 'node:fs';
import {
  DEFAULT_DEVICE_CONFIGS,
  DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY,
  DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY,
} from '../../../react/config/deviceConfigValues.js';
import {
  DEVICE_CONFIG_TEXT_DEFAULTS,
  deviceConfigText,
} from '../../../react/utils/deviceConfigTexts.js';
import {printerOptionLabel} from '../../../react/pages/Devices/detail/labelPrinterStatus.js';
import {
  describePrintButtonBehavior,
  fillText,
  groupFixedPrinterOptions,
} from '../../../react/pages/Devices/detail/fixedPrinterField.js';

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
    assert.equal(options[0].label, 'Este aparelho — On Gestor · Gestor');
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

  it('measures against the painted primary, not a light buttonBackground (ui-common#285)', () => {
    // Dev tenant tokens: light buttonBackground, teal primary, dark-teal buttonIcon/buttonText.
    const devVars = {
      '--co-theme-buttonBackground': '#E0F7F6',
      '--co-theme-primary': '#00BAB1',
      '--co-theme-buttonIcon': '#006D68',
      '--co-theme-buttonText': '#006D68',
      '--co-theme-textInverse': '#FFFFFF',
      '--co-theme-textPrimary': '#0F172A',
    };
    const devRead = name => devVars[name] || '';
    const theme = Object.fromEntries(
      Object.keys(devVars).map(key => [key.replace('--co-theme-', ''), `var(${key})`]),
    );
    const color = getOnButtonColor(theme, devRead, theme.primary);
    assert.equal(color, 'var(--co-theme-textPrimary)');
    assert.ok(contrastRatio(color, theme.primary, devRead) >= 4.5);
    // Without the painted background the old pick (buttonIcon, 2.56:1 on primary) comes back.
    assert.ok(contrastRatio(getOnButtonColor(theme, devRead), theme.primary, devRead) < 4.5);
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

  it('reports missing when the fixed printer no longer exists (Design/UX item 4)', () => {
    const status = describeLabelPrinter({configs: {printer: '7781'}, printerOptions: printers, deviceString: 'tablet-pcp'});
    assert.equal(status.kind, 'missing');
    assert.equal(status.printer, null);
    assert.equal(status.label, 'Impressora 7781');
    const text = deviceConfigText('message', 'labelPrinterMissingDisplay').replace('{printer}', status.label);
    assert.equal(text,
      'A impressora escolhida para este aparelho (Impressora 7781) não foi encontrada. Escolha outra em Impressão de Preparo.');
  });

  it('splits "Impressão de Preparo" out of the warning for the link (Design/UX item 5)', () => {
    const link = deviceConfigText('title', 'preparationPrinting');
    const parts = splitMessageLink(deviceConfigText('message', 'noLabelPrinterDisplay'), link);
    assert.deepEqual(parts, {
      before: 'Nenhuma impressora para as etiquetas. Escolha a impressora deste aparelho em ',
      link: 'Impressão de Preparo',
      after: ' ou cadastre uma impressora com este aparelho como responsável.',
    });
    assert.equal(splitMessageLink(deviceConfigText('message', 'noLabelPrinter'), link), null);
    assert.equal(splitMessageLink('texto', ''), null);
  });

  it('keeps the new texts within the 255-character translate column', () => {
    for (const key of ['labelPrinterMissingDisplay', 'labelPrinterMissing']) {
      assert.ok(deviceConfigText('message', key).length <= 255, key);
    }
  });

  it('warning is yellow for missing printers and links on DISPLAY only', () => {
    const read = name => readFileSync(new URL(`../../../react/pages/Devices/detail/${name}`, import.meta.url), 'utf8');
    const section = read('DeviceLabelPrintSection.js');
    assert.match(section, /kind === 'none' \|\| labelPrinter\?\.kind === 'missing'/);
    assert.match(section, /missingPrinter && isDisplayDevice && onGoToPreparationPrinting/);
    const screen = read('DeviceDetailScreen.js');
    assert.match(screen, /ref=\{preparationLink\.scrollRef\}/);
    assert.match(screen, /onGoToPreparationPrinting=\{preparationLink\.goToPreparationPrinting\}/);
    assert.match(read('DeviceDetailOrdersPrintSection.js'), /onLayout=\{onPreparationPrintingLayout\}/);
  });
});

describe('picking: one scan picks everything (ui-ppc#115)', () => {
  it('key exists and is off by default', () => {
    assert.equal(DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY, 'display-picking-scan-picks-all');
    assert.equal(DEFAULT_DEVICE_CONFIGS[DISPLAY_PICKING_SCAN_PICKS_ALL_CONFIG_KEY], '0');
  });
});

describe('picking: "Permitir reconferir"', () => {
  it('key exists and is on by default', () => {
    assert.equal(DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY, 'display-picking-allow-recheck');
    assert.equal(DEFAULT_DEVICE_CONFIGS[DISPLAY_PICKING_ALLOW_RECHECK_CONFIG_KEY], '1');
    assert.equal(deviceConfigText('label', 'allowRecheck'), 'Permitir reconferir');
    assert.ok(deviceConfigText('message', 'allowRecheckHelp').length <= 255);
  });

  it('help text sits under its own switch, not under "Um bip separa" (QA ui-common#385)', () => {
    const section = readFileSync(new URL('../../../react/pages/Devices/detail/DeviceLabelPrintSection.js', import.meta.url), 'utf8');
    const scanPicksAll = section.indexOf("dt('label', 'scanPicksAll'), value");
    const allowRecheck = section.indexOf("dt('label', 'allowRecheck'), value");
    const help = section.indexOf("dt('message', 'allowRecheckHelp')");
    assert.ok(scanPicksAll > -1 && allowRecheck > scanPicksAll && help > allowRecheck);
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
      assert.equal(options[0].label, '[label.currentDevice] — [deviceType.MANAGER]');
    });
  });
});

describe('printer form for the Gestor tablet (ui-common#285 prototype)', () => {
  const deviceConfigs = [
    config('pdv-1', 'PDV', {alias: 'Caixa 1'}),
    config('kds-1', 'DISPLAY', {alias: 'Cozinha'}),
  ];
  const options = getPrinterManagerDeviceOptions({
    deviceConfigs,
    companyId: 1,
    currentDevice: {device: 'tablet-gestor', type: 'MANAGER', alias: 'On Gestor Jaguncos'},
  });
  const profile = {
    companyMissingMessage: 'company',
    hostMissingMessage: 'host',
    managerMissingMessage: 'manager',
  };

  it('names the app type in Portuguese instead of MANAGER / DISPLAY', () => {
    assert.equal(deviceTypeName('MANAGER'), 'Gestor');
    assert.equal(deviceTypeName('display'), 'Tela de pedidos');
    assert.equal(deviceTypeName(''), 'Aparelho');
    assert.equal(deviceTypeName('KIOSK'), 'KIOSK');
    assert.equal(options[0].title, 'Este aparelho');
    assert.equal(options[0].subtitle, 'On Gestor Jaguncos · Gestor');
    assert.equal(options.find(o => o.deviceId === 'kds-1').subtitle, 'Tela de pedidos');
  });

  it('locks Bluetooth/USB on "Este aparelho" and keeps the choice for network printers', () => {
    assert.equal(resolveManagerSelection({options, attachedTransport: true, selectedId: 'pdv-1'}), 'tablet-gestor');
    assert.equal(resolveManagerSelection({options, attachedTransport: false, selectedId: 'pdv-1'}), 'pdv-1');
    assert.equal(resolveManagerSelection({options, attachedTransport: false, selectedId: 'gone'}), '');
    assert.equal(resolveManagerSelection({options: options.slice(1), attachedTransport: true}), '');
    assert.equal(isManagerOptionLocked(options[1], true), true);
    assert.equal(isManagerOptionLocked(options[0], true), false);
    assert.equal(isManagerOptionLocked(options[1], false), false);
  });

  it('creates the device_config of the tablet (app type) only when it is missing', () => {
    assert.deepEqual(buildResponsibleDeviceConfig({option: options[0], companyId: 1}), {
      device: 'tablet-gestor',
      people: '/people/1',
      type: 'MANAGER',
      configs: '{}',
    });
    assert.equal(buildResponsibleDeviceConfig({option: options[1], companyId: 1}), null);
  });

  it('validates and builds the Bluetooth printer payload', () => {
    assert.deepEqual(buildPrinterFormPayload({profile, values: {}}), {error: 'company'});
    assert.deepEqual(buildPrinterFormPayload({companyId: 1, profile, values: {}}), {error: 'host', field: 'host'});
    // The empty-address error names the field on screen for each connection type.
    assert.match(
      buildPrinterFormPayload({companyId: 1, profile, values: {transport: 'bluetooth-spp'}}).error,
      /endereço Bluetooth \(MAC\)/,
    );
    assert.match(
      buildPrinterFormPayload({companyId: 1, profile, values: {transport: 'usb-escpos'}}).error,
      /endereço USB \(vendorId:productId\)/,
    );
    assert.equal(
      buildPrinterFormPayload({companyId: 1, profile, isIpCamera: true, values: {transport: 'bluetooth-spp'}}).error,
      'host',
    );
    // The Bluetooth/USB texts go through the translator (store "configs", type "message").
    const previous = global.t;
    global.t = {t: (store, type, key) => (store === 'configs' && type === 'message' ? `tr:${key}` : key)};
    try {
      assert.equal(
        buildPrinterFormPayload({companyId: 1, profile, values: {transport: 'bluetooth-spp'}}).error,
        'tr:printerBluetoothAddressMissing',
      );
      assert.equal(
        buildPrinterFormPayload({companyId: 1, profile, values: {transport: 'usb-escpos'}}).error,
        'tr:printerUsbAddressMissing',
      );
    } finally {
      global.t = previous;
    }
    assert.deepEqual(
      buildPrinterFormPayload({companyId: 1, profile, values: {host: 'AA:BB'}}),
      {error: 'manager'},
    );
    const payload = buildPrinterFormPayload({
      companyId: 1,
      profile,
      values: {host: ' 66:22:B1 ', managerDeviceId: 'tablet-gestor', transport: 'bluetooth-spp', columns: '32', model: 'MPT-II'},
    });
    assert.equal(payload.host, '66:22:B1');
    assert.equal(payload.alias, 'MPT-II');
    assert.equal(payload.configs['print-network-manager-device'], 'tablet-gestor');
    assert.equal(payload.configs['print-network-transport'], 'bluetooth-spp');
    assert.equal(payload.configs['print-network-columns'], '32');
  });
});

describe('fixed printer of the device (ui-common#289, Design/UX spec)', () => {
  const printers = [
    {device: 'AA:BB', alias: 'Bluetooth PCP', configs: {'print-network-manager-device': 'tablet-pcp'}},
    {device: '10.0.0.5', alias: 'Cozinha', configs: {'print-network-manager-device': 'pdv-1'}},
    {device: '10.0.0.5', alias: 'Cozinha (dup)', configs: {}},
  ];

  it('groups printers attached to this device first, then the other company printers', () => {
    const groups = groupFixedPrinterOptions({printerOptions: printers, deviceString: 'tablet-pcp', selectedValue: 'AA:BB'});
    assert.deepEqual(groups.attached.map(p => p.device), ['AA:BB']);
    assert.deepEqual(groups.others.map(p => p.device), ['10.0.0.5']);
    assert.equal(groups.missing, false);
    assert.equal(groups.selectedLabel, 'Bluetooth PCP (AA:BB)');
  });

  it('keeps a saved printer that no longer exists as missing, never as "Nenhuma"', () => {
    const groups = groupFixedPrinterOptions({printerOptions: printers, deviceString: 'tablet-pcp', selectedValue: '7781'});
    assert.equal(groups.missing, true);
    assert.equal(groups.selectedLabel, 'Impressora 7781');
    assert.equal(
      fillText(deviceConfigText('message', 'fixedPrinterUnavailable'), {printer: groups.selectedLabel}),
      'A impressora fixa (Impressora 7781) não está mais cadastrada na empresa. Escolha outra ou "Nenhuma".',
    );
  });

  it('reports no printers and no selection for an empty company', () => {
    const groups = groupFixedPrinterOptions({printerOptions: [], deviceString: 'tablet-pcp', selectedValue: ''});
    assert.equal(groups.hasPrinters, false);
    assert.equal(groups.missing, false);
    assert.equal(groups.selectedLabel, '');
  });

  it('says what the print button does for each switch / fixed printer combination', () => {
    assert.deepEqual(describePrintButtonBehavior({allowPrinterChange: false, printerLabel: 'Bluetooth PCP (AA:BB)'}), {
      kind: 'fixed', warning: false, text: 'O botão Imprimir usa sempre Bluetooth PCP (AA:BB), sem perguntar.',
    });
    assert.deepEqual(describePrintButtonBehavior({allowPrinterChange: true, printerLabel: 'Bluetooth PCP (AA:BB)'}), {
      kind: 'choice', warning: false, text: 'O botão Imprimir abre a escolha de impressora, com Bluetooth PCP (AA:BB) marcada.',
    });
    assert.equal(describePrintButtonBehavior({allowPrinterChange: true}).kind, 'choiceNoFixed');
    const noFixed = describePrintButtonBehavior({allowPrinterChange: false, printerLabel: ''});
    assert.equal(noFixed.kind, 'noFixed');
    assert.equal(noFixed.warning, true);
    assert.equal(noFixed.text,
      'Sem impressora fixa, o display imprime na impressora padrão da empresa. Escolha uma para este aparelho.');
  });

  it('pt-BR texts have accents and fit the 255-character translate column', () => {
    assert.equal(deviceConfigText('label', 'fixedPrinter'), 'Impressora fixa deste aparelho');
    assert.equal(deviceConfigText('label', 'noFixedPrinter'), 'Nenhuma (sem impressora fixa)');
    assert.equal(deviceConfigText('title', 'displayAndPrinter'), 'Display vinculado e impressora');
    const keys = {
      title: ['displayAndPrinter'],
      label: ['fixedPrinter', 'noFixedPrinter', 'printersOfDevice', 'otherCompanyPrinters', 'printerUnavailable',
        'loadingPrinters', 'saving', 'retry'],
      message: ['fixedPrinterHelp', 'printButtonFixed', 'printButtonChoice', 'printButtonChoiceNoFixed',
        'printButtonNoFixed', 'fixedPrinterUnavailable', 'fixedPrinterSaved', 'fixedPrinterSaveError',
        'noCompanyPrinters', 'autoPrintNeedsPrinter'],
    };
    for (const [type, list] of Object.entries(keys)) {
      for (const key of list) {
        const text = deviceConfigText(type, key);
        assert.notEqual(text, key, `${type}.${key} has no pt-BR default`);
        assert.ok(text.length <= 255, `${type}.${key}`);
      }
    }
  });

  it('save reverts on failure and the save hook reports the result', () => {
    const read = name => readFileSync(new URL(`../../../react/pages/Devices/detail/${name}`, import.meta.url), 'utf8');
    const field = read('DeviceFixedPrinterField.js');
    assert.match(field, /saveDisplayPrintingConfig\(\{displayPrinterId: nextValue\}, \{inlineError: true\}\)/);
    assert.match(field, /setDisplayPrinterId\(previousValue\)/);
    const saves = read('useDeviceDetailSaves.js');
    assert.match(saves, /return \{ok: true\};/);
    assert.match(saves, /return \{ok: false, reason: 'error', error\};/);
    assert.match(saves, /if \(!inlineError\)/);
    const section = read('DeviceDetailOrdersPrintSection.js');
    assert.match(section, /testID="device-print-button-behavior"/);
    assert.match(section, /dt\('title', 'displayAndPrinter'\)/);
  });
});

describe('printer form: theme colors and translated texts (ui-common#285 QA review)', () => {
  const FORM_FILES = [
    'PrinterDeviceFormPage.js',
    'printerForm/PrinterFormParts.js',
    'printerForm/printerFormParts.styles.js',
    'printerForm/AttachedPrinterList.js',
    'printerForm/CameraAccessFields.js',
    'printerForm/DeviceHardwareFields.js',
    'printerForm/NetworkSetupSection.js',
  ];
  const read = name => readFileSync(new URL(`../../../react/pages/${name}`, import.meta.url), 'utf8');
  // Comments may quote old values; only the code counts.
  const code = name => read(name).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  it('has no fixed hex color: every color comes from the theme palette', () => {
    for (const name of FORM_FILES) {
      assert.deepEqual(code(name).match(/['"]#[0-9a-fA-F]{3,8}['"]/g) || [], [], name);
    }
  });

  it('has no fixed pt-BR label in JSX text or in the moved field labels', () => {
    const fixedTexts = [
      'Bluetooth no tablet', 'USB no tablet', 'Rede (IP)', 'Salvar impressora', 'Falha na busca.',
      'Identificação', 'Nome exibido', 'IP ou hostname', 'Porta TCP', 'Colunas', 'Fabricante',
      'Modelo', 'Versão/Firmware', 'Protocolo', 'Caminho do stream', 'Usuário', 'Senha da câmera',
      'Ex.: admin', 'Nenhuma impressora pareada', 'Nenhuma impressora USB', 'Configuração inicial',
      'Acesso da câmera',
    ];
    for (const name of FORM_FILES) {
      const source = code(name);
      for (const text of fixedTexts) {
        assert.equal(source.includes(text), false, `${name}: ${text}`);
      }
    }
  });

  it('keeps a pt-BR default under 255 characters for every new key', () => {
    const keys = {
      title: ['identification', 'initialSetup', 'cameraAccess'],
      label: [
        'transportBluetooth', 'transportUsb', 'transportNetwork', 'displayName', 'attachedAddress',
        'hostOrIp', 'port', 'tcpPort', 'columns', 'manufacturer', 'model', 'firmwareVersion',
        'protocol', 'streamPath', 'username', 'password', 'savePrinter',
      ],
      placeholder: ['streamPathExample', 'usernameExample', 'cameraPassword', 'firmwareExample'],
      message: ['searchFailed', 'noPairedPrinters', 'noUsbPrinters'],
    };
    for (const [type, list] of Object.entries(keys)) {
      for (const key of list) {
        const text = DEVICE_CONFIG_TEXT_DEFAULTS[type]?.[key];
        assert.ok(text && text.length < 255, `${type}.${key}`);
        assert.equal(deviceConfigText(type, key), text);
      }
    }
    assert.equal(deviceConfigText('label', 'savePrinter'), 'Salvar impressora');
  });
});
