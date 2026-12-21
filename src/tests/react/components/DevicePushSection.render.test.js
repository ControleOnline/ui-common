const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const React = require('react');
const TestRenderer = require('react-test-renderer');

// Notificações → "Este aparelho" (ui-common#267) rendered with the production Expo preset and the
// runtime modules replaced by fakes: the button and guidance of each state, and the return from the
// system settings.
global.IS_REACT_ACT_ENVIRONMENT = true;
const {act} = React;

const filename = path.resolve(__dirname, '../../../react/components/DevicePushSection.js');
const source = fs.readFileSync(filename, 'utf8');
// The Expo preset inlines Platform.OS and maps react-native to react-native-web on the web.
const compiled = {};
const compile = platform => {
  compiled[platform] ||= babel.transformSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    // Helpers inlined: @babel/runtime is the host app's dependency, not this package's.
    presets: [[require.resolve('babel-preset-expo'), {enableBabelRuntime: false}]],
    caller: {name: 'metro', bundler: 'metro', platform, isDev: false, isServer: false, supportsStaticESM: false},
  }).code;
  return compiled[platform];
};

const host = name => props => React.createElement(name, props, props.children);
const flush = () => act(async () => {
  await new Promise(resolve => setImmediate(resolve));
});

/** Loads the component with fake runtime modules; returns it with the recorded calls. */
const load = ({platform = 'android', local = 'askable', server = 'missing', activation = 'registered', environment = {}}) => {
  const calls = {activate: 0, openSettings: 0, register: 0, statusLoads: 0};
  const appStateListeners = [];
  const fake = {local, server};
  const reactNative = {
      ActivityIndicator: host('ActivityIndicator'),
      Text: host('Text'),
      TouchableOpacity: host('TouchableOpacity'),
      View: host('View'),
      Platform: {OS: platform},
      AppState: {
        addEventListener: (event, listener) => {
          appStateListeners.push(listener);
          return {remove: () => {}};
        },
      },
  };
  const modules = {
    'react-native': reactNative,
    'react-native-web': reactNative,
    'react-native-vector-icons/MaterialIcons': host('Icon'),
    '@controleonline/ui-common/src/react/utils/notificationTest': {
      loadDevicePushStatus: async () => {
        calls.statusLoads += 1;
        return {state: fake.server, entries: []};
      },
    },
    '@controleonline/ui-common/src/react/utils/devicePushActivation': {
      activateThisDevicePush: async () => {
        calls.activate += 1;
        if (activation === 'registered') {
          fake.local = 'unregistered';
          fake.server = 'registered';
        }
        return activation;
      },
      openNotificationSettings: async () => {
        calls.openSettings += 1;
        return true;
      },
      readDevicePushEnvironment: () => ({steps: [], ...environment}),
      readDevicePushState: async ({registered = false} = {}) => {
        if (fake.local === 'unregistered' && registered) return 'registered';
        return fake.local;
      },
    },
    '@controleonline/ui-common/src/react/utils/pushPermissionFlow': {
      ...require('../../../react/utils/pushPermissionFlow'),
      registerPushNow: async () => {
        calls.register += 1;
        fake.server = 'registered';
        return true;
      },
    },
    '@controleonline/ui-common/src/react/utils/pwaTexts': require('../../../react/utils/pwaTexts'),
    '@controleonline/ui-common/src/react/components/IosInstallSteps': {__esModule: true, default: () => React.createElement('IosInstallSteps')},
  };
  const localRequire = id => {
    if (id in modules) return modules[id];
    const webExport = /^react-native-web\/dist\/exports\/(\w+)$/.exec(id);
    if (webExport) return {__esModule: true, default: reactNative[webExport[1]]};
    return require(id);
  };
  const module = {exports: {}};
  new Function('require', 'module', 'exports', compile(platform))(localRequire, module, module.exports);
  return {DevicePushSection: module.exports.default, calls, appStateListeners, fake};
};

const styles = new Proxy({}, {get: (target, key) => ({key})});
const colors = {primary: '#00BAB1'};

const render = async (Component, props = {}) => {
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(Component, {device: {id: 'device-1'}, styles, colors, onTest: () => {}, ...props}),
    );
  });
  await flush();
  return renderer;
};

const texts = renderer => renderer.root.findAllByType('Text').map(node => [].concat(node.props.children).join(''));
const buttonByLabel = (renderer, label) =>
  renderer.root.findAll(node => node.type === 'TouchableOpacity' && node.props.accessibilityLabel === label)[0];

test('askable: "Ativar notificações" asks, registers and shows the device as registered', async () => {
  const {DevicePushSection, calls} = load({local: 'askable'});
  const renderer = await render(DevicePushSection);
  assert.ok(texts(renderer).includes('As notificações deste aparelho ainda não foram permitidas.'));
  await act(async () => {
    buttonByLabel(renderer, 'Ativar notificações').props.onPress();
  });
  await flush();
  assert.equal(calls.activate, 1);
  assert.ok(texts(renderer).includes('Este aparelho está registrado para receber push no seu nome.'));
  assert.equal(buttonByLabel(renderer, 'Ativar notificações'), undefined);
});

test('Android blocked: "Abrir ajustes" opens the settings; back with it on, registers by itself', async () => {
  const {DevicePushSection, calls, appStateListeners, fake} = load({local: 'blocked'});
  const renderer = await render(DevicePushSection);
  assert.ok(texts(renderer).includes('As notificações estão bloqueadas neste aparelho.'));
  assert.equal(buttonByLabel(renderer, 'Ativar notificações'), undefined);
  await act(async () => {
    buttonByLabel(renderer, 'Abrir ajustes').props.onPress();
  });
  assert.equal(calls.openSettings, 1);

  fake.local = 'unregistered';
  await act(async () => {
    await Promise.all(appStateListeners.map(listener => listener('active')));
  });
  await flush();
  assert.equal(calls.register, 1);
  assert.ok(texts(renderer).includes('Este aparelho está registrado para receber push no seu nome.'));
});

test('web blocked: shows the settings path of the system, no "Abrir ajustes"', async () => {
  const steps = ['Abra os Ajustes do iPhone → Notificações → CONTROLE.'];
  const {DevicePushSection} = load({platform: 'web', local: 'blocked', environment: {steps}});
  const renderer = await render(DevicePushSection);
  assert.ok(texts(renderer).includes(steps[0]));
  assert.equal(buttonByLabel(renderer, 'Abrir ajustes'), undefined);
  assert.ok(buttonByLabel(renderer, 'Conferir de novo'));
});

test('iPhone Safari without install: install steps instead of a button that does nothing', async () => {
  const {DevicePushSection} = load({platform: 'web', local: 'needs-install'});
  const renderer = await render(DevicePushSection);
  assert.ok(texts(renderer).includes('No iPhone, adicione o app à Tela de Início para receber notificações.'));
  assert.equal(renderer.root.findAllByType('IosInstallSteps').length, 1);
  assert.equal(buttonByLabel(renderer, 'Ativar notificações'), undefined);
});

test('registered: says so; a push test refresh re-reads the registration', async () => {
  const {DevicePushSection, calls} = load({local: 'unregistered', server: 'registered'});
  const renderer = await render(DevicePushSection, {refreshKey: 0});
  assert.ok(texts(renderer).includes('Este aparelho está registrado para receber push no seu nome.'));
  const loads = calls.statusLoads;
  await act(async () => {
    renderer.update(
      React.createElement(DevicePushSection, {device: {id: 'device-1'}, styles, colors, onTest: () => {}, refreshKey: 1}),
    );
  });
  await flush();
  assert.equal(calls.statusLoads, loads + 1);
});

test('unsupported browser: says so, offers no activation', async () => {
  const {DevicePushSection} = load({platform: 'web', local: 'unsupported'});
  const renderer = await render(DevicePushSection);
  assert.ok(texts(renderer).includes('Este navegador não recebe notificações push.'));
  assert.equal(buttonByLabel(renderer, 'Ativar notificações'), undefined);
});
