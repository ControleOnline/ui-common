const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');

// Files of "Ativar notificações" (ui-common#267) compile with the production Expo preset on the
// platforms that load them, like the app build.
const FILES = {
  'react/components/DeliveryPushBridge.native.js': ['android'],
  'react/components/DevicePushSection.js': ['web', 'android'],
  'react/components/IosInstallSteps.js': ['web', 'android'],
  'react/components/ManagerPushBridge.native.js': ['android'],
  'react/components/ConversationAlertService.web.js': ['web'],
  'react/components/PwaAppSettingsSection.web.js': ['web'],
  'react/components/PwaInstallPrompt.web.js': ['web'],
  'react/pages/NotificationsPage.js': ['web', 'android'],
  'react/utils/devicePushActivation.js': ['web', 'android'],
  'react/utils/managerOrderNotifications.js': ['web', 'android'],
  'react/utils/nativePermissionPrompt.js': ['web', 'android'],
  'react/utils/nativePushSlot.js': ['android'],
  'react/utils/pushTokenRegistration.js': ['web', 'android'],
  'react/utils/notificationTest.js': ['web', 'android'],
};

for (const [file, platforms] of Object.entries(FILES)) {
  for (const platform of platforms) {
    test(`${file} compiles for ${platform}`, () => {
      const filename = path.resolve(__dirname, '../../../', file);
      const result = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
        filename,
        babelrc: false,
        configFile: false,
        presets: [require.resolve('babel-preset-expo')],
        envName: 'production',
        caller: {name: 'metro', bundler: 'metro', platform, isDev: false, isServer: false, supportsStaticESM: true},
      });
      assert.ok(result.code.length > 0);
    });
  }
}
