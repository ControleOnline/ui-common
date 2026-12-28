const {describe, expect, it} = global;
const {Buffer} = require('buffer');

const {decodeBase64PrintPayload, isBase64Text} = require('../../../react/print/rawPayload');

// ESC @ + GS v 0 (raster image), the start of every thermal label job.
const JOB = Buffer.from([0x1b, 0x40, 0x1d, 0x76, 0x30, 0x00, 0x48, 0x00, 0x80, 0x00, 0x00, 0x00]);

describe('raw thermal job decoding (ui-common#349)', () => {
  it('decodes twice when the spool file carries the base64 of the base64 job', () => {
    const twice = Buffer.from(JOB.toString('base64'), 'latin1').toString('base64');
    expect([...decodeBase64PrintPayload(twice)]).toEqual([...JOB]);
  });

  it('keeps one decode for a job encoded once', () => {
    expect([...decodeBase64PrintPayload(JOB.toString('base64'))]).toEqual([...JOB]);
  });

  it('keeps one decode when the inner text is base64-looking but not an ESC/POS job', () => {
    const inner = Buffer.from('QUJD', 'latin1'); // "ABC" in base64, decodes to text
    expect(decodeBase64PrintPayload(inner.toString('base64')).toString('latin1')).toBe('QUJD');
  });

  it('recognises base64 text', () => {
    expect(isBase64Text('G0Ad')).toBe(true);
    expect(isBase64Text('not base64!')).toBe(false);
  });
});
