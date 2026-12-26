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
// Real Jagunços theme, read on 2026-12-25 from the production themes-colors.css served for
// cardapio.jaguncos.com.br / loja.jaguncos.com.br (buttonIcon on buttonBackground was 1.17:1).
const jaguncosVars = {
  '--co-theme-buttonBackground': '#8E321D',
  '--co-theme-buttonIcon': '#6B3924',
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

test('Jagunços real theme: white icon on #8E321D is 8:1, help accent on the white card >= 3:1', () => {
  const readVar = key => jaguncosVars[key] || '';
  const colors = getDeviceDetailButtonColors(varTheme, readVar);
  assert.ok(contrastRatio(colors.primary, '#8E321D', readVar) >= 7.9);
  assert.ok(contrastRatio('#6B3924', '#8E321D') < 1.2);
  assert.equal(colors.helpAccent, 'var(--co-theme-buttonIcon)');
});

test('help accent is picked over the given help card background (white by default)', () => {
  const theme = {buttonIcon: '#0F172A', buttonBackground: '#1E293B', primary: '#FACC15'};
  assert.equal(getDeviceDetailButtonColors(theme).helpAccent, '#0F172A');
  // On a dark card the dark tokens are unreadable, so the light one wins.
  const onDark = getDeviceDetailButtonColors(theme, undefined, '#111111').helpAccent;
  assert.equal(onDark, '#FACC15');
  assert.ok(contrastRatio(onDark, '#111111') >= 3);
});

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

test('header buttons: translated labels (pt-BR fallback) and 50% opacity while disabled', () => {
  assert.match(header, /global\.t\?\.t\('configs', 'button', key\) \|\| fallback/);
  assert.match(header, /buttonLabel\('saveDeviceName', 'Salvar nome'\)/);
  assert.match(header, /buttonLabel\('editDeviceName', 'Editar nome'\)/);
  assert.match(header, /buttonLabel\(\s*'copyDeviceConfig',\s*'Copiar configurações de outro aparelho',?\s*\)/);
  assert.match(header, /buttonLabel\('removeDevice', 'Excluir aparelho'\)/);
  // No literal accessibility label left on the header buttons.
  assert.doesNotMatch(header, /accessibilityLabel="/);
  assert.doesNotMatch(header, /Editar alias|Excluir device|outro device/);
  assert.equal((header.match(/Disabled && \{ opacity: 0\.5 \}/g) || []).length, 3);
});
