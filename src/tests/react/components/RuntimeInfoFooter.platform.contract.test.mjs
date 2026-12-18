import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = readFileSync(
  new URL('../../../react/components/RuntimeInfoFooter.js', import.meta.url),
  'utf8',
);

test('footer rotates every 4s only on web', () => {
  assert.match(source, /ROTATION_INTERVAL_MS = 4000/);
  assert.match(source, /const isWeb = Platform\.OS === 'web'/);
  assert.match(source, /shouldRotate = isWeb && !showDebugInfo && rotationEntries\.length > 1/);
  assert.match(source, /setInterval\([\s\S]*ROTATION_INTERVAL_MS\)/);
});

test('footer is a continuous ticker only on mobile (native)', () => {
  assert.match(source, /continuous=\{!isWeb\}/);
  assert.match(source, /getRuntimeFooterTickerText/);
});

test('footer hooks run before the early return', () => {
  assert.ok(source.indexOf('useEffect(() => {\n    if (!shouldRotate)') < source.indexOf('if (rotationEntries.length === 0 && !showDebugInfo)'));
});
