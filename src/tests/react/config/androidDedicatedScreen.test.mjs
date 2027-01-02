// app-community#2504: Android kiosk/launcher flags apply only to dedicated-screen
// apps (POS terminal and PPC production tablet). Manager and web never lock the device.
// Runs under `node --test` (npm run test:android-dedicated-screen) so CI covers the rule.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_DEDICATED_SCREEN_APP_TYPES,
  DEVICE_ANDROID_KIOSK_ENABLED_CONFIG_KEY,
  DEVICE_ANDROID_LAUNCHER_ENABLED_CONFIG_KEY,
  POS_OPERATION_MODE_CONFIG_KEY,
  shouldEnableAndroidKioskMode,
  shouldEnableAndroidLauncherMode,
} from '../../../react/config/deviceConfigBootstrap.js';

const flags = {
  [DEVICE_ANDROID_KIOSK_ENABLED_CONFIG_KEY]: '1',
  [DEVICE_ANDROID_LAUNCHER_ENABLED_CONFIG_KEY]: '1',
};

const both = input => [
  shouldEnableAndroidKioskMode(input),
  shouldEnableAndroidLauncherMode(input),
];

describe('Android dedicated-screen kiosk/launcher rule', () => {
  it('lists POS and PPC as the only dedicated-screen app types', () => {
    assert.deepEqual([...ANDROID_DEDICATED_SCREEN_APP_TYPES], ['POS', 'PPC']);
  });

  it('enables kiosk and launcher on the PPC tablet with the explicit flags', () => {
    assert.deepEqual(both({appType: 'PPC', configs: flags, platform: 'android'}), [true, true]);
    assert.deepEqual(both({appType: ' ppc ', configs: flags, platform: 'android'}), [true, true]);
  });

  it('keeps enabling kiosk and launcher on POS with the explicit flags', () => {
    assert.deepEqual(
      both({
        appType: 'POS',
        configs: {...flags, [POS_OPERATION_MODE_CONFIG_KEY]: 'counter'},
        platform: 'android',
      }),
      [true, true],
    );
  });

  it('requires the explicit device flags', () => {
    assert.deepEqual(both({appType: 'PPC', configs: {}, platform: 'android'}), [false, false]);
    assert.deepEqual(
      both({
        appType: 'PPC',
        configs: {
          [DEVICE_ANDROID_KIOSK_ENABLED_CONFIG_KEY]: '0',
          [DEVICE_ANDROID_LAUNCHER_ENABLED_CONFIG_KEY]: '0',
        },
        platform: 'android',
      }),
      [false, false],
    );
    assert.deepEqual(
      both({
        appType: 'POS',
        configs: {[POS_OPERATION_MODE_CONFIG_KEY]: 'totem'},
        platform: 'android',
      }),
      [false, false],
    );
  });

  it('never locks Manager, other app types or non-Android platforms', () => {
    assert.deepEqual(both({appType: 'MANAGER', configs: flags, platform: 'android'}), [false, false]);
    assert.deepEqual(both({appType: 'DISPLAY', configs: flags, platform: 'android'}), [false, false]);
    assert.deepEqual(both({appType: undefined, configs: flags, platform: 'android'}), [false, false]);
    assert.deepEqual(both({appType: 'PPC', configs: flags, platform: 'web'}), [false, false]);
    assert.deepEqual(both({appType: 'POS', configs: flags, platform: 'ios'}), [false, false]);
  });
});
