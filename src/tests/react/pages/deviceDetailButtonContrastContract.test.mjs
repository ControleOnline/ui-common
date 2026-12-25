import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {contrastRatio, pickReadableColor} from '../../../react/utils/readableColor.js';

// ui-common#290 (Design/UX spec): icons and "?" on the device detail filled buttons.
const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

const dir = '../../../react/pages/Devices/detail/';
const header = read(`${dir}DeviceDetailHeader.js`);
const renderers = read(`${dir}DeviceDetailRenderers.js`);
const alerts = read(`${dir}DeviceDetailAlertsCommandsSection.js`);
const screen = read(`${dir}DeviceDetailScreen.js`);
const helpers = read(`${dir}deviceDetailHelpers.js`);

// The helpers module pulls RN-only imports, so evaluate just the pure helper with the real picker.
const helperSrc = helpers
  .slice(helpers.indexOf('export const getDeviceDetailButtonColors'))
  .replace('export const', 'const');
const getDeviceDetailButtonColors = new Function(
  'pickReadableColor',
  `${helperSrc}\nreturn getDeviceDetailButtonColors;`,
)(pickReadableColor);

const defaultVars = {
  '--co-theme-buttonBackground': '#1C8FBD',
  '--co-theme-buttonIcon': '#1C8FBD',
  '--co-theme-buttonText': '#FFFFFF',
};
// Jagunços colors approximated from the 23/12 screenshot (Design/UX prototype).
const jaguncosVars = {
  '--co-theme-buttonBackground': '#7A1A1F',
  '--co-theme-buttonIcon': '#4A2A1A',
  '--co-theme-buttonText': '#FFFFFF',
};
const varTheme = {
  buttonBackground: 'var(--co-theme-buttonBackground)',
  buttonIcon: 'var(--co-theme-buttonIcon)',
  buttonText: 'var(--co-theme-buttonText)',
};

for (const [name, vars] of [['default', defaultVars], ['Jagunços', jaguncosVars]]) {
  test(`${name} theme: icon/"?" uses buttonText with >= 3:1 on the button`, () => {
    const readVar = key => vars[key] || '';
    const colors = getDeviceDetailButtonColors(varTheme, readVar);
    assert.equal(colors.primary, 'var(--co-theme-buttonText)');
    assert.ok(contrastRatio(colors.primary, varTheme.buttonBackground, readVar) >= 3);
    // Help modal title/close sit on a white card: never the white on-button color.
    assert.ok(contrastRatio(colors.helpAccent, '#FFFFFF', readVar) >= 3);
  });
}

test('falls back to black/white when buttonText is unreadable', () => {
  const colors = getDeviceDetailButtonColors({buttonBackground: '#F5F5F5', buttonText: '#EEEEEE'});
  assert.equal(colors.primary, '#000000');
});

test('secondary button icon prefers buttonTextSecondary', () => {
  const colors = getDeviceDetailButtonColors({
    buttonBackgroundSecondary: '#FFFFFF',
    buttonTextSecondary: '#0F172A',
    buttonIconSecondary: '#FFFFFF',
  });
  assert.equal(colors.secondary, '#0F172A');
});

test('device detail screens use the helper, not buttonIcon / getOnButtonColor', () => {
  for (const src of [header, renderers, alerts, screen]) {
    assert.doesNotMatch(src, /getOnButtonColor\(|color=\{themeColors\.buttonIcon\}|iconColor: themeColors\.buttonIcon/);
    assert.match(src, /getDeviceDetailButtonColors\(themeColors\)/);
  }
  assert.match(screen, /getDeviceDetailButtonColors\(themeColors\)\.secondary/);
});

test('"?" is 19px bold and the help modal uses helpAccent', () => {
  assert.match(renderers, /accentColor=\{buttonColors\.helpAccent\}/);
  assert.match(renderers, /color: buttonColors\.primary,\s*fontSize: 19,\s*fontWeight: '800',\s*lineHeight: 19/);
});

test('header buttons: pt-BR labels and 50% opacity while disabled', () => {
  assert.match(header, /'Salvar nome' : 'Editar nome'/);
  assert.match(header, /"Copiar configurações de outro aparelho"/);
  assert.match(header, /"Excluir aparelho"/);
  assert.doesNotMatch(header, /Editar alias|Excluir device|outro device/);
  assert.equal((header.match(/Disabled && \{ opacity: 0\.5 \}/g) || []).length, 3);
});
