// ui-common#293: hard-coded pt-BR texts of the device detail and device list must keep their accents
// ("Não", "possível", "configuração"...). Scans the source so a new unaccented literal fails fast.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const devicesDir = path.resolve(here, '../../../react/pages/Devices');

const FILES = [
  'detail/DeviceDetailOrdersPrintSection.js',
  'detail/DeviceFixedPrinterField.js',
  'detail/fixedPrinterField.js',
  'detail/DeviceDetailPdvConfigSection.js',
  'detail/DeviceDetailAlertsCommandsSection.js',
  'detail/useDeviceDetailActions.js',
  'detail/useDeviceDetailSaves.js',
  'deviceTypes/DeviceGroupCard.js',
  'deviceTypes/shared.js',
  'deviceTypes/index.js',
  'deviceTypes/pdv.js',
  'deviceTypes/display.js',
  'deviceTypes/device.js',
  'deviceTypes/useDeviceNetworkConnectivity.js',
  'detail/DeviceChargePermissionSection.js',
  'detail/useDeviceDetailCopyConfig.js',
];

// Unaccented pt-BR words that only show up inside user-facing strings of these files.
const FORBIDDEN = [
  /'Nao'/,
  /\bNao foi\b/,
  /\bpossivel\b/,
  /\bImpressao\b/i,
  /\bautomatica\b/,
  /\boperacao\b/,
  /\bdiario\b/,
  /\bdo audio\b/,
  /\bo audio\b/,
  /\bconfiguracao\b/,
  /\bconfiguracoes\b/,
  /\bexibicao\b/,
  /\binformacoes\b/,
  /\btecnicas\b/,
  /\(oes\)/,
  /\bnao\b/i,
  /\bpolitica\b/,
];

// Yes/No states and the save/load errors must come from the "configs" translation store via
// deviceConfigText (dt), whose pt-BR defaults keep the accents; a fixed literal here is a second source.
const MUST_BE_TRANSLATED = [/^'Sim'$/, /^'Não'$/, /^'Ativo'$/, /^'Inativo'$/, /Não foi possível/];

for (const file of FILES) {
  test(`${file} has no unaccented pt-BR literals`, () => {
    const source = readFileSync(path.join(devicesDir, file), 'utf8');
    const strings = source.match(/(['`])(?:\\.|(?!\1)[^\\])*\1/g) || [];
    for (const pattern of FORBIDDEN) {
      const hit = strings.find(s => pattern.test(s));
      assert.equal(hit, undefined, `${file}: ${hit} matches ${pattern}`);
    }
    for (const pattern of MUST_BE_TRANSLATED) {
      const hit = strings.find(s => pattern.test(s));
      assert.equal(hit, undefined, `${file}: ${hit} must use dt() instead of a fixed literal`);
    }
  });
}

test('device config text defaults keep the pt-BR accents when no translation exists', async () => {
  const previous = global.t;
  // The translation store answers the key itself when the company has no row yet.
  global.t = {t: (_store, _type, key) => key};
  try {
    const {deviceConfigText: dt} = await import('../../../react/utils/deviceConfigTexts.js');
    assert.equal(dt('option', 'no'), 'Não');
    assert.equal(dt('option', 'yes'), 'Sim');
    assert.equal(dt('label', 'counterAutoPrint'), 'Impressão automática');
    assert.equal(dt('label', 'configurationCount'), 'configuração(ões)');
    assert.match(dt('description', 'posOperationModeDescription'), /política/);
    assert.match(dt('message', 'noDevicesInFilter'), /ainda não possui/);
    assert.equal(dt('message', 'hostNotConfigured'), 'IP ou hostname não configurado.');
    global.t = {t: () => 'Habilitado'};
    assert.equal(dt('option', 'active'), 'Habilitado', 'a company translation wins over the default');
  } finally {
    global.t = previous;
  }
});
