// ui-common#342: "Câmera de leitura" on the display detail, on (front) by default.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  DISPLAY_CAMERA_SCAN_CONFIG_KEY,
  resolveDisplayCameraScanSetting,
} from '../../../react/config/deviceConfigValues.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const section = fs.readFileSync(
  path.resolve(here, '../../../react/pages/Devices/detail/DeviceLabelPrintSection.js'), 'utf8');

describe('resolveDisplayCameraScanSetting', () => {
  it('uses the same key the display reads', () => {
    assert.equal(DISPLAY_CAMERA_SCAN_CONFIG_KEY, 'display-camera-scan');
  });

  it('is on (front) when the key is missing, empty or unknown', () => {
    assert.equal(resolveDisplayCameraScanSetting({}), 'front');
    assert.equal(resolveDisplayCameraScanSetting(null), 'front');
    assert.equal(resolveDisplayCameraScanSetting('{}'), 'front');
    assert.equal(resolveDisplayCameraScanSetting({'display-camera-scan': ''}), 'front');
    assert.equal(resolveDisplayCameraScanSetting({'display-camera-scan': 'banana'}), 'front');
  });

  it('keeps front and back, and is off only when saved off', () => {
    assert.equal(resolveDisplayCameraScanSetting('{"display-camera-scan":"back"}'), 'back');
    assert.equal(resolveDisplayCameraScanSetting({'display-camera-scan': ' FRONT '}), 'front');
    for (const value of ['off', 'OFF', '0', 'false', 'no', 'none']) {
      assert.equal(resolveDisplayCameraScanSetting({'display-camera-scan': value}), 'off');
    }
  });
});

describe('DeviceLabelPrintSection camera card (contract)', () => {
  it('shows the card only on DISPLAY devices and saves only the camera key', () => {
    assert.match(section, /\{isDisplayDevice && \(\s*<View style=\{styles\.configCard\} testID="device-camera-scan-card">/);
    assert.match(section, /save\(DISPLAY_CAMERA_SCAN_CONFIG_KEY,\s*value \? DISPLAY_CAMERA_SCAN_FRONT : DISPLAY_CAMERA_SCAN_OFF/);
    assert.match(section, /configs: JSON\.stringify\(\{\[key\]: stored\}\)/);
  });

  it('offers front and back only while the camera is on', () => {
    assert.match(section, /cameraOn && typeof renderOptionButtons === 'function'/);
    assert.match(section, /value: DISPLAY_CAMERA_SCAN_FRONT\}/);
    assert.match(section, /value: DISPLAY_CAMERA_SCAN_BACK\}/);
  });
});
