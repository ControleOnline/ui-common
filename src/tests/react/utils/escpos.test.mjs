import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  ESC_POS_CUT,
  ESC_POS_INIT,
  THERMAL_80MM_WIDTH_DOTS,
  buildRasterImageCommands,
  bytesToBase64,
  cropGrayToContent,
  grayPagesToEscPos,
  grayToMonochrome,
  parsePaperStatus,
  resizeGrayToWidth,
  selectCodePage,
  wrapPrintJob,
} from '../../../react/print/escpos.js';

const white = (w, h) => new Uint8Array(w * h).fill(255);
const fillRect = (gray, w, x0, y0, x1, y1, value = 0) => {
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) gray[y * w + x] = value;
};

describe('wrapPrintJob (Bluetooth/USB jobs, app-community#2164)', () => {
  it('resets, selects the code page, keeps the payload and cuts', () => {
    const job = wrapPrintJob(Uint8Array.of(0x41, 0x42), {codePage: 'cp850'});
    assert.deepEqual([...job], [0x1b, 0x40, 0x1b, 0x74, 2, 0x41, 0x42, 0x1d, 0x56, 0x00]);
  });

  it('does not cut twice when the payload already ends with the cut command', () => {
    const job = wrapPrintJob(Uint8Array.of(0x41, ...ESC_POS_CUT));
    assert.equal(job.filter(byte => byte === 0x56).length, 1);
  });

  it('can skip the cut and add blank lines', () => {
    const job = wrapPrintJob(Uint8Array.of(0x41), {cut: false, feed: 2});
    assert.deepEqual([...job.slice(-3)], [0x41, 0x0a, 0x0a]);
  });

  it('maps the code pages used by the app', () => {
    assert.deepEqual([...selectCodePage('cp860')], [0x1b, 0x74, 3]);
    assert.deepEqual([...selectCodePage('windows-1252')], [0x1b, 0x74, 16]);
    assert.deepEqual([...selectCodePage('unknown')], [0x1b, 0x74, 2]);
  });
});

describe('paper status (DLE EOT 4)', () => {
  it('reads paper out and near end', () => {
    assert.deepEqual(parsePaperStatus(0x12), {paperOut: false, paperNearEnd: false});
    assert.deepEqual(parsePaperStatus(0x72), {paperOut: true, paperNearEnd: false});
    assert.deepEqual(parsePaperStatus(0x1e), {paperOut: false, paperNearEnd: true});
    assert.equal(parsePaperStatus(null), null);
  });
});

describe('raster pipeline for 80 mm labels', () => {
  it('crops the white margin of a label', () => {
    const gray = white(100, 100);
    fillRect(gray, 100, 40, 30, 59, 69);
    const cropped = cropGrayToContent(gray, 100, 100, {margin: 2});
    assert.equal(cropped.width, 24);
    assert.equal(cropped.height, 44);
  });

  it('keeps a blank page untouched', () => {
    const gray = white(10, 10);
    assert.equal(cropGrayToContent(gray, 10, 10).width, 10);
  });

  it('scales to the printable width with area averaging', () => {
    const gray = white(1152, 100);
    fillRect(gray, 1152, 0, 0, 575, 99, 0);
    const scaled = resizeGrayToWidth(gray, 1152, 100, THERMAL_80MM_WIDTH_DOTS);
    assert.equal(scaled.width, 576);
    assert.equal(scaled.height, 50);
    assert.equal(scaled.gray[0], 0);
    assert.equal(scaled.gray[575], 255);
  });

  it('packs dots most significant bit first, 1 = black', () => {
    const gray = Uint8Array.from([0, 255, 0, 255, 255, 255, 255, 0, 0, 255]);
    const mono = grayToMonochrome(gray, 10, 1);
    assert.equal(mono.widthBytes, 2);
    assert.deepEqual([...mono.bits], [0b10100001, 0b10000000]);
  });

  it('builds GS v 0 commands in bands', () => {
    const mono = grayToMonochrome(white(576, 300), 576, 300);
    const commands = buildRasterImageCommands(mono, {bandHeight: 128});
    // 3 bands (128 + 128 + 44), each with an 8 byte header and the bitmap rows.
    assert.equal(commands.length, 3 * 8 + 72 * 300);
    assert.deepEqual([...commands.slice(0, 8)], [0x1d, 0x76, 0x30, 0, 72, 0, 128, 0]);
  });

  it('produces init + image + feed + cut for each label', () => {
    const gray = white(200, 100);
    fillRect(gray, 200, 20, 10, 179, 89);
    const job = grayPagesToEscPos([{gray, width: 200, height: 100}, {gray, width: 200, height: 100}]);
    assert.deepEqual([...job.slice(0, 2)], [...ESC_POS_INIT]);
    const cuts = [];
    for (let i = 0; i < job.length - 2; i += 1) {
      if (job[i] === 0x1d && job[i + 1] === 0x56 && job[i + 2] === 0x00) cuts.push(i);
    }
    assert.ok(cuts.length >= 2);
    assert.deepEqual([...job.slice(-3)], [...ESC_POS_CUT]);
  });

  it('encodes base64 like Buffer', () => {
    const bytes = Uint8Array.from([0, 1, 2, 250, 251, 252, 253]);
    assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
  });
});
