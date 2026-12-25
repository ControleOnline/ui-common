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
];

for (const file of FILES) {
  test(`${file} has no unaccented pt-BR literals`, () => {
    const source = readFileSync(path.join(devicesDir, file), 'utf8');
    const strings = source.match(/(['`])(?:\\.|(?!\1)[^\\])*\1/g) || [];
    for (const pattern of FORBIDDEN) {
      const hit = strings.find(s => pattern.test(s));
      assert.equal(hit, undefined, `${file}: ${hit} matches ${pattern}`);
    }
  });
}
