/**
 * ESC/POS helpers for 80 mm thermal printers (task app-community#2164).
 *
 * Pure functions on typed arrays, no React Native imports, so they run in the app, in the browser
 * (label rasterizer) and in `node --test`.
 */

// The GoldenSky GS-FJ80M-UB prints 576 dots per line (72 mm at 203 dpi); 58 mm printers use 384.
export const THERMAL_80MM_WIDTH_DOTS = 576;
export const THERMAL_58MM_WIDTH_DOTS = 384;

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export const ESC_POS_INIT = Uint8Array.of(ESC, 0x40);
export const ESC_POS_CUT = Uint8Array.of(GS, 0x56, 0x00);
// DLE EOT n: real-time status. n=4 returns the paper roll sensor status.
export const ESC_POS_STATUS_PAPER = Uint8Array.of(0x10, 0x04, 0x04);

// Epson code page numbers (ESC t n) for the encodings the app already produces.
export const ESC_POS_CODE_PAGES = {
  cp437: 0,
  cp850: 2,
  cp860: 3,
  latin1: 16,
  'windows-1252': 16,
  win1252: 16,
};

export const concatBytes = chunks => {
  const parts = (Array.isArray(chunks) ? chunks : []).filter(
    chunk => chunk && chunk.length,
  );
  const total = parts.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  parts.forEach(chunk => {
    output.set(chunk, offset);
    offset += chunk.length;
  });
  return output;
};

export const selectCodePage = codePage => {
  const key = String(codePage || 'cp850').trim().toLowerCase();
  const number = ESC_POS_CODE_PAGES[key];
  return Uint8Array.of(ESC, 0x74, number === undefined ? 2 : number);
};

export const feedLines = count =>
  new Uint8Array(Math.max(0, Math.min(255, Number(count) || 0))).fill(LF);

/**
 * Wraps a payload for a printer that keeps no state between jobs (Bluetooth/USB):
 * reset, code page for the accents, payload, a few blank lines and the cut.
 * A payload that already ends with a cut is not cut twice.
 */
export const wrapPrintJob = (
  payload,
  {codePage = 'cp850', feed = 0, cut = true} = {},
) => {
  const body = payload instanceof Uint8Array ? payload : new Uint8Array(payload || []);
  const endsWithCut = body.length >= 3 && body[body.length - 3] === GS && body[body.length - 2] === 0x56;

  return concatBytes([
    ESC_POS_INIT,
    selectCodePage(codePage),
    body,
    feedLines(feed),
    cut && !endsWithCut ? ESC_POS_CUT : null,
  ]);
};

/**
 * Parses the DLE EOT 4 answer. Bits 2-3 set = paper near end, bits 5-6 set = paper out.
 * Returns null when the printer did not answer.
 */
export const parsePaperStatus = byte => {
  if (byte === null || byte === undefined || Number.isNaN(Number(byte))) {
    return null;
  }
  const value = Number(byte) & 0xff;
  return {
    paperOut: (value & 0x60) !== 0,
    paperNearEnd: (value & 0x0c) !== 0,
  };
};

const clampByte = value => Math.max(0, Math.min(255, Math.round(value)));

/** Finds the bounding box of the non-white pixels; returns null for a blank page. */
export const findContentBox = (gray, width, height, {threshold = 200} = {}) => {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (gray[row + x] < threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return maxX < 0 ? null : {minX, minY, maxX, maxY};
};

/**
 * Trims the white margin around the content. Carrier labels (Mercado Livre 10x15 cm) come with a
 * wide margin; trimming it lets the content use the whole 72 mm, so barcode modules keep more dots.
 */
export const cropGrayToContent = (
  gray,
  width,
  height,
  {margin = 8, threshold = 200} = {},
) => {
  const box = findContentBox(gray, width, height, {threshold});
  if (!box) {
    return {gray, width, height};
  }

  const x0 = Math.max(0, box.minX - margin);
  const y0 = Math.max(0, box.minY - margin);
  const x1 = Math.min(width - 1, box.maxX + margin);
  const y1 = Math.min(height - 1, box.maxY + margin);
  const croppedWidth = x1 - x0 + 1;
  const croppedHeight = y1 - y0 + 1;
  const output = new Uint8Array(croppedWidth * croppedHeight);

  for (let y = 0; y < croppedHeight; y += 1) {
    const source = (y0 + y) * width + x0;
    output.set(gray.subarray(source, source + croppedWidth), y * croppedWidth);
  }

  return {gray: output, width: croppedWidth, height: croppedHeight};
};

/** Area-average (box filter) resize to the target width, keeping the aspect ratio. */
export const resizeGrayToWidth = (gray, width, height, targetWidth) => {
  if (width === targetWidth) {
    return {gray, width, height};
  }

  const scale = targetWidth / width;
  const targetHeight = Math.max(1, Math.round(height * scale));
  const output = new Uint8Array(targetWidth * targetHeight);

  for (let ty = 0; ty < targetHeight; ty += 1) {
    const sy0 = ty / scale;
    const sy1 = Math.min(height, (ty + 1) / scale);
    for (let tx = 0; tx < targetWidth; tx += 1) {
      const sx0 = tx / scale;
      const sx1 = Math.min(width, (tx + 1) / scale);
      let sum = 0;
      let weightSum = 0;

      for (let sy = Math.floor(sy0); sy < Math.ceil(sy1); sy += 1) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = Math.floor(sx0); sx < Math.ceil(sx1); sx += 1) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          const weight = wx * wy;
          sum += gray[sy * width + sx] * weight;
          weightSum += weight;
        }
      }

      output[ty * targetWidth + tx] = clampByte(weightSum ? sum / weightSum : 255);
    }
  }

  return {gray: output, width: targetWidth, height: targetHeight};
};

/**
 * Packs a gray image into 1 bit per dot, 8 dots per byte, most significant bit first, 1 = black
 * (the layout of GS v 0). `threshold` (hard cut) keeps barcode and QR edges sharp; `floyd` gives
 * smoother photos but breaks thin barcode bars, so labels use the threshold.
 */
export const grayToMonochrome = (
  gray,
  width,
  height,
  {threshold = 140, dither = 'threshold'} = {},
) => {
  const widthBytes = Math.ceil(width / 8);
  const bits = new Uint8Array(widthBytes * height);
  const work = dither === 'floyd' ? Float32Array.from(gray) : null;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const value = work ? work[index] : gray[index];
      const black = value < threshold;

      if (black) {
        bits[y * widthBytes + (x >> 3)] |= 0x80 >> (x & 7);
      }

      if (work) {
        const error = value - (black ? 0 : 255);
        if (x + 1 < width) work[index + 1] += (error * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) work[index + width - 1] += (error * 3) / 16;
          work[index + width] += (error * 5) / 16;
          if (x + 1 < width) work[index + width + 1] += error / 16;
        }
      }
    }
  }

  return {bits, widthBytes, width, height};
};

/** GS v 0 raster bit image, split in bands so small printer buffers do not overflow. */
export const buildRasterImageCommands = (
  {bits, widthBytes, height},
  {bandHeight = 128} = {},
) => {
  const chunks = [];

  for (let y = 0; y < height; y += bandHeight) {
    const rows = Math.min(bandHeight, height - y);
    chunks.push(
      Uint8Array.of(
        GS, 0x76, 0x30, 0x00,
        widthBytes & 0xff, (widthBytes >> 8) & 0xff,
        rows & 0xff, (rows >> 8) & 0xff,
      ),
      bits.subarray(y * widthBytes, (y + rows) * widthBytes),
    );
  }

  return concatBytes(chunks);
};

/**
 * Turns gray pages (one `{gray, width, height}` per label) into a complete print job: every page
 * is trimmed, scaled to the paper width, binarized and followed by a feed and a cut.
 */
export const grayPagesToEscPos = (
  pages,
  {
    widthDots = THERMAL_80MM_WIDTH_DOTS,
    crop = true,
    threshold = 140,
    dither = 'threshold',
    feed = 3,
    cutEachPage = true,
  } = {},
) => {
  const chunks = [ESC_POS_INIT];

  (Array.isArray(pages) ? pages : []).forEach(page => {
    if (!page?.gray || !page.width || !page.height) {
      return;
    }

    const trimmed = crop ? cropGrayToContent(page.gray, page.width, page.height) : page;
    const scaled = resizeGrayToWidth(trimmed.gray, trimmed.width, trimmed.height, widthDots);
    const mono = grayToMonochrome(scaled.gray, scaled.width, scaled.height, {threshold, dither});

    chunks.push(buildRasterImageCommands(mono), feedLines(feed));
    if (cutEachPage) {
      chunks.push(ESC_POS_CUT);
    }
  });

  if (!cutEachPage) {
    chunks.push(ESC_POS_CUT);
  }

  return concatBytes(chunks);
};

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export const bytesToBase64 = bytes => {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index];
    const b = index + 1 < bytes.length ? bytes[index + 1] : 0;
    const c = index + 2 < bytes.length ? bytes[index + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;

    output += BASE64_ALPHABET[(triple >> 18) & 63];
    output += BASE64_ALPHABET[(triple >> 12) & 63];
    output += index + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : '=';
    output += index + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : '=';
  }
  return output;
};
