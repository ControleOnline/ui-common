import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {getDevicePickerFieldColors} from '../../../react/pages/Devices/detail/devicePickerFieldStyles.js';

// ui-common#292: the device detail selects showed a second, straight border on web (native <select>
// border + black focus outline inside the rounded wrapper).
const read = relativePath => readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const theme = {
  inputBorder: '#D0D5DD',
  inputFocusBorder: '#7A1F1F',
  inputBackground: '#FFFFFF',
  textPrimary: '#101828',
  textSecondary: '#667085',
};

test('idle wrapper uses inputBorder and the theme input background', () => {
  const colors = getDevicePickerFieldColors({themeColors: theme, isWeb: true});
  assert.equal(colors.wrap.borderColor, '#D0D5DD');
  assert.equal(colors.wrap.backgroundColor, '#FFFFFF');
  assert.equal(colors.wrap.boxShadow, undefined);
  assert.equal(colors.picker.color, '#101828');
  assert.equal(colors.picker.backgroundColor, 'transparent');
  assert.equal(colors.arrow, '#667085');
});

test('focus on web uses inputFocusBorder plus a 3px halo of the same token', () => {
  const colors = getDevicePickerFieldColors({themeColors: theme, focused: true, isWeb: true});
  assert.equal(colors.wrap.borderColor, '#7A1F1F');
  assert.equal(colors.wrap.boxShadow, '0 0 0 3px color-mix(in srgb, #7A1F1F 22%, transparent)');
});

test('focus halo keeps CSS variables untouched (web theme tokens)', () => {
  const colors = getDevicePickerFieldColors({
    themeColors: {inputFocusBorder: 'var(--co-theme-input-focus-border)'},
    focused: true,
    isWeb: true,
  });
  assert.equal(colors.wrap.borderColor, 'var(--co-theme-input-focus-border)');
  assert.match(colors.wrap.boxShadow, /color-mix\(in srgb, var\(--co-theme-input-focus-border\) 22%/);
});

test('native focus changes only the border colour', () => {
  const colors = getDevicePickerFieldColors({themeColors: theme, focused: true, isWeb: false});
  assert.equal(colors.wrap.borderColor, '#7A1F1F');
  assert.equal(colors.wrap.boxShadow, undefined);
});

test('falls back to primary and neutral colours without input tokens; disabled dims', () => {
  const colors = getDevicePickerFieldColors({
    themeColors: {primary: '#123456'},
    focused: true,
    disabled: true,
  });
  assert.equal(colors.wrap.borderColor, '#123456');
  assert.equal(colors.wrap.opacity, 0.6);
  assert.equal(getDevicePickerFieldColors().wrap.borderColor, '#E2E8F0');
});

test('web select style drops its own border, outline and arrow', () => {
  const styles = read('../../../react/pages/DeviceDetailPage.styles.js');
  const block = styles.match(/pickerWeb:\s*\{([\s\S]*?)\n\s*\},/);
  assert.ok(block, 'pickerWeb style not found');
  assert.match(block[1], /borderWidth:\s*0/);
  assert.match(block[1], /outlineStyle:\s*'none'/);
  assert.match(block[1], /appearance:\s*'none'/);
  assert.match(block[1], /paddingRight:\s*40/);
});

test('both preparation-print selects use DevicePickerField with labels', () => {
  const section = read('../../../react/pages/Devices/detail/DeviceDetailOrdersPrintSection.js');
  // ui-common#289: the fixed printer select lives in DeviceFixedPrinterField.
  const fixedPrinter = read('../../../react/pages/Devices/detail/DeviceFixedPrinterField.js');
  assert.equal((section.match(/<DevicePickerField\b/g) || []).length, 1);
  assert.match(section, /<DeviceFixedPrinterField\b/);
  assert.equal((fixedPrinter.match(/<DevicePickerField\b/g) || []).length, 1);
  assert.doesNotMatch(section, /<View style=\{styles\.pickerWrap\}>/);
  const field = read('../../../react/pages/Devices/detail/DevicePickerField.js');
  assert.match(field, /IS_WEB \? styles\.pickerWeb : null/);
  assert.match(field, /name="chevron-down"/);
  assert.match(field, /pointerEvents="none"/);
});
