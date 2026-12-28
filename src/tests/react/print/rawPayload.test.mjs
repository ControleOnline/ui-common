import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';

import {decodeBase64PrintPayload, isBase64Text} from '../../../react/print/rawPayload.js';

// ESC @ + GS v 0 (raster image), the start of every thermal label job (ui-common#349).
const JOB = Buffer.from([0x1b, 0x40, 0x1d, 0x76, 0x30, 0x00, 0x48, 0x00, 0x80, 0x00, 0x00, 0x00]);

test('decodes twice when the spool file carries the base64 of the base64 job', () => {
  const twice = Buffer.from(JOB.toString('base64'), 'latin1').toString('base64');
  assert.deepEqual([...decodeBase64PrintPayload(twice)], [...JOB]);
});

test('keeps one decode for a job encoded once', () => {
  assert.deepEqual([...decodeBase64PrintPayload(JOB.toString('base64'))], [...JOB]);
});

test('keeps one decode when the inner text is base64-looking but not an ESC/POS job', () => {
  const inner = Buffer.from('QUJD', 'latin1');
  assert.equal(decodeBase64PrintPayload(inner.toString('base64')).toString('latin1'), 'QUJD');
});

test('recognises base64 text', () => {
  assert.equal(isBase64Text('G0Ad'), true);
  assert.equal(isBase64Text('not base64!'), false);
});
