import {Buffer} from 'buffer';

// Raw ESC/POS jobs (thermal labels) reach the app base64-encoded twice: the API stores the job as
// base64 (PrintService::addRawToSpool) and the file endpoint encodes the stored content again
// (ui-common#349). When the first decode is itself base64 that decodes to an ESC/POS command, the
// second decode is the real job; anything else keeps the single decode.
const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;
const ESC_POS_FIRST_BYTES = [0x1b, 0x1c, 0x1d, 0x10];

export const isBase64Text = value => {
  const normalized = String(value || '').replace(/\s+/g, '');
  return Boolean(normalized) && normalized.length % 4 === 0 && BASE64_REGEX.test(normalized);
};

export const decodeBase64PrintPayload = value => {
  const once = Buffer.from(String(value || '').replace(/\s+/g, ''), 'base64');
  const asText = once.toString('latin1');
  if (isBase64Text(asText)) {
    const twice = Buffer.from(asText.replace(/\s+/g, ''), 'base64');
    if (twice.length > 0 && ESC_POS_FIRST_BYTES.includes(twice[0])) {
      return twice;
    }
  }
  return once;
};
