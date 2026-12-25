import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {pickReadableColor} from '../../../react/utils/readableColor.js';

// ui-common#291: react-native-web paints the "on" thumb with activeThumbColor (default #009688).
// The helper module imports runtime-only packages, so the function body is evaluated in isolation
// with the real pickReadableColor injected.
const helperSource = readFileSync(
  new URL('../../../react/pages/Devices/detail/deviceDetailHelpers.js', import.meta.url),
  'utf8',
);
const match = helperSource.match(
  /export const getDeviceSwitchProps = (\([\s\S]*?\n\};)/,
);
assert.ok(match, 'getDeviceSwitchProps not found');
const getDeviceSwitchProps = new Function(
  'pickReadableColor',
  `return ${match[1].replace(/;$/, '')};`,
)(pickReadableColor);

const palette = {
  primary: '#7A1F1F',
  switchOnTrack: '#7A1F1F',
  switchOnThumb: '#FFFFFF',
  switchOffTrack: '#CBD5E1',
  switchOffThumb: '#FFFFFF',
  switchDisabledTrack: '#E2E8F0',
  switchDisabledThumb: '#94A3B8',
  textInverse: '#FFFFFF',
};

test('on switch sends the themed thumb and track to the web-only props', () => {
  const props = getDeviceSwitchProps({palette, value: true});
  assert.equal(props.activeThumbColor, '#FFFFFF');
  assert.equal(props.activeTrackColor, '#7A1F1F');
  assert.equal(props.thumbColor, '#FFFFFF');
  assert.deepEqual(props.trackColor, {false: '#CBD5E1', true: '#7A1F1F'});
  assert.ok(!JSON.stringify(props).includes('#009688'));
});

test('off switch keeps the off thumb and activeThumbColor stays themed', () => {
  const props = getDeviceSwitchProps({palette, value: false});
  assert.equal(props.thumbColor, '#FFFFFF');
  assert.equal(props.ios_backgroundColor, '#CBD5E1');
  assert.equal(props.activeThumbColor, '#FFFFFF');
});

test('disabled switch uses disabled tokens for any value', () => {
  for (const value of [true, false]) {
    const props = getDeviceSwitchProps({disabled: true, palette, value});
    assert.equal(props.thumbColor, '#94A3B8');
    assert.equal(props.activeThumbColor, '#94A3B8');
    assert.equal(props.activeTrackColor, '#E2E8F0');
  }
});

test('unreadable on-thumb token falls back to a contrasting color', () => {
  const props = getDeviceSwitchProps({
    palette: {...palette, switchOnTrack: '#F5F5F5', switchOnThumb: '#FFFFFF', textInverse: '#FFFFFF'},
    value: true,
  });
  assert.equal(props.activeThumbColor, '#000000');
});

test('web var(--co-theme-*) tokens are resolved before the contrast check', () => {
  const vars = {'--co-theme-switchOnTrack': '#7A1F1F'};
  const color = pickReadableColor({
    background: 'var(--co-theme-switchOnTrack)',
    candidates: ['#FFFFFF'],
    minRatio: 3,
    readVariable: name => vars[name] || '',
  });
  assert.equal(color, '#FFFFFF');
});
