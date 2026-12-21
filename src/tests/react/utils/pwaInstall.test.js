const {test} = require('node:test');
const assert = require('node:assert/strict');

const {
  createPwaInstallCapture,
  dismissPwaInstall,
  dismissPwaPush,
  isIosNonSafari,
  pwaPushDismissed,
  pwaPushMode,
  resetPwaOffer,
  ensurePwaHead,
  isIosDevice,
  isPwaManifestInstallable,
  isStandaloneDisplay,
  manifestUrlFor,
  pwaInstallDismissed,
  pwaInstallMode,
  pwaManifestIssues,
  registerPwaServiceWorker,
} = require('../../../react/utils/pwaInstall');

// Manifest exactly as served for erp.jaguncos.com.br on 2026-12-18 (#244):
// desktop installed it, Chrome on Android never offered installation.
const ERP_MANIFEST = {
  id: 'https://erp.jaguncos.com.br/',
  name: 'Jagunços',
  short_name: 'Jagunços',
  start_url: 'https://erp.jaguncos.com.br/',
  scope: 'https://erp.jaguncos.com.br/',
  display: 'standalone',
  theme_color: '#6B3924',
  background_color: '#FFFFFF',
  icons: [
    {
      src: 'https://api.controleonline.com/erp.jaguncos.com.br/files/8405/download',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
  ],
};

const COMPLETE_MANIFEST = {
  ...ERP_MANIFEST,
  icons: [
    {src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
    {src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
    {src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
  ],
};

const codes = (manifest, origin) => pwaManifestIssues(manifest, origin).map(issue => issue.code);

test('the erp.jaguncos manifest is not installable on Android: no 192 icon, no maskable (#244)', () => {
  assert.deepEqual(codes(ERP_MANIFEST, 'https://erp.jaguncos.com.br'), [
    'missing-icon-192',
    'missing-maskable-icon',
  ]);
  assert.equal(isPwaManifestInstallable(ERP_MANIFEST, 'https://erp.jaguncos.com.br'), false);
});

test('a complete manifest passes the installability checklist', () => {
  assert.deepEqual(codes(COMPLETE_MANIFEST, 'https://erp.jaguncos.com.br'), []);
  assert.equal(isPwaManifestInstallable(COMPLETE_MANIFEST, 'https://erp.jaguncos.com.br'), true);
});

test('cross-origin start_url, browser display and related apps block installation', () => {
  const manifest = {
    ...COMPLETE_MANIFEST,
    // What a relative start_url becomes when the manifest lives on the API.
    start_url: 'https://api.controleonline.com/',
    display: 'browser',
    prefer_related_applications: true,
  };
  const found = codes(manifest, 'https://erp.jaguncos.com.br');
  assert.ok(found.includes('start-url-cross-origin'));
  assert.ok(found.includes('display-not-installable'));
  assert.ok(found.includes('prefer-related-applications'));
});

test('missing manifest, name and start_url are reported', () => {
  assert.deepEqual(codes(null, 'https://erp.jaguncos.com.br'), ['missing-manifest']);
  const found = codes({display: 'standalone', icons: []}, 'https://erp.jaguncos.com.br');
  assert.ok(found.includes('missing-name'));
  assert.ok(found.includes('missing-start-url'));
  assert.ok(found.includes('missing-icon-192'));
  assert.ok(found.includes('missing-icon-512'));
});

test('iOS detection covers iPhone and iPadOS with a desktop user agent', () => {
  assert.equal(isIosDevice({userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'}), true);
  assert.equal(isIosDevice({userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5}), true);
  assert.equal(isIosDevice({userAgent: 'Mozilla/5.0 (Linux; Android 14)'}), false);
  assert.equal(isIosDevice({userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0}), false);
});

test('standalone detection and install mode', () => {
  const matchMedia = query => ({matches: query.includes('standalone')});
  assert.equal(isStandaloneDisplay({matchMedia}), true);
  assert.equal(isStandaloneDisplay({navigatorStandalone: true}), true);
  assert.equal(isStandaloneDisplay({matchMedia: () => ({matches: false})}), false);
  assert.equal(pwaInstallMode({standalone: true, hasDeferredPrompt: true}), 'installed');
  assert.equal(pwaInstallMode({hasDeferredPrompt: true}), 'prompt');
  assert.equal(pwaInstallMode({ios: true}), 'ios-manual');
  assert.equal(pwaInstallMode({}), 'unavailable');
});

const memoryStorage = () => {
  const store = new Map();
  return {
    store,
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  };
};

test('"Agora não" is permanent per domain and app mode, one key per offer (app-community#2107)', () => {
  const storage = memoryStorage();
  const scope = {host: 'ERP.example.com', appType: 'MANAGER'};
  assert.equal(pwaInstallDismissed(storage, scope), false);
  dismissPwaInstall(storage, scope);
  assert.equal(pwaInstallDismissed(storage, scope), true);
  assert.deepEqual([...storage.store.keys()], ['pwa-install-dismissed:erp.example.com:manager']);
  // Another mode or domain still gets the offer; the push offer is independent.
  assert.equal(pwaInstallDismissed(storage, {host: 'erp.example.com', appType: 'CRM'}), false);
  assert.equal(pwaInstallDismissed(storage, {host: 'other.example.com', appType: 'MANAGER'}), false);
  assert.equal(pwaPushDismissed(storage, scope), false);
  dismissPwaPush(storage, scope);
  assert.equal(pwaPushDismissed(storage, scope), true);
  // Settings turn them back on.
  resetPwaOffer(storage, 'install', scope);
  resetPwaOffer(storage, 'push', scope);
  assert.equal(pwaInstallDismissed(storage, scope), false);
  assert.equal(pwaPushDismissed(storage, scope), false);
});

test('storage failures never break the offers', () => {
  const broken = {getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); }};
  assert.equal(pwaInstallDismissed(broken, {host: 'a', appType: 'b'}), false);
  assert.doesNotThrow(() => dismissPwaInstall(broken, {host: 'a', appType: 'b'}));
});

test('notification offer follows the browser and iOS rules (app-community#2107)', () => {
  assert.equal(pwaPushMode({supported: true, ios: true, standalone: false}), 'needs-install');
  assert.equal(pwaPushMode({supported: true, ios: true, standalone: true}), 'offer');
  assert.equal(pwaPushMode({supported: false}), 'unsupported');
  assert.equal(pwaPushMode({supported: true, permission: 'denied'}), 'blocked');
  assert.equal(pwaPushMode({supported: true, permission: 'granted'}), 'active');
  assert.equal(pwaPushMode({supported: true, permission: 'default'}), 'offer');
});

test('iPhone browsers other than Safari are told to open Safari', () => {
  assert.equal(isIosNonSafari({userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit CriOS/120.0 Mobile Safari'}), true);
  assert.equal(isIosNonSafari({userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit Version/17.0 Mobile Safari/604.1'}), false);
});

const fakeWindow = () => {
  const listeners = new Map();
  return {
    addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: type => listeners.delete(type),
    emit: (type, event) => listeners.get(type)?.(event),
    has: type => listeners.has(type),
  };
};

test('beforeinstallprompt is captured, single-use, and cleared on install', async () => {
  const win = fakeWindow();
  const capture = createPwaInstallCapture(win);
  const states = [];
  capture.subscribe(state => states.push(state));

  let prevented = false;
  let prompted = false;
  win.emit('beforeinstallprompt', {
    preventDefault: () => { prevented = true; },
    prompt: async () => { prompted = true; },
    userChoice: Promise.resolve({outcome: 'accepted'}),
  });
  assert.equal(prevented, true);
  assert.deepEqual(capture.getState(), {hasDeferredPrompt: true, installed: false});

  assert.equal(await capture.promptInstall(), 'accepted');
  assert.equal(prompted, true);
  assert.equal(await capture.promptInstall(), 'unavailable', 'the event cannot be replayed');

  win.emit('appinstalled', {});
  assert.deepEqual(capture.getState(), {hasDeferredPrompt: false, installed: true});
  assert.ok(states.length >= 3);

  capture.dispose();
  assert.equal(win.has('beforeinstallprompt'), false);
});

const fakeDocument = href => {
  const elements = [];
  const head = {
    children: elements,
    appendChild: element => elements.push(element),
    querySelector: selector => {
      const match = selector.match(/^(\w+)\[(\w+)="([^"]+)"\]$/);
      return elements.find(
        element => element.tag === match[1] && element.attributes[match[2]] === match[3],
      ) || null;
    },
  };
  return {
    head,
    location: {href},
    createElement: tag => ({
      tag,
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
    }),
  };
};

test('ensurePwaHead links a cross-origin manifest with explicit CORS mode, idempotently', () => {
  const doc = fakeDocument('https://erp.jaguncos.com.br/');
  const options = {
    manifestUrl: 'https://api.controleonline.com/pwa/manifest.webmanifest?domain=erp.jaguncos.com.br',
    themeColor: '#6B3924',
    touchIcon: 'https://api.controleonline.com/pwa/icon.png?domain=erp.jaguncos.com.br',
    title: 'Jagunços',
  };
  assert.equal(ensurePwaHead(doc, options), true);
  assert.equal(ensurePwaHead(doc, options), true);

  const manifestLinks = doc.head.children.filter(
    element => element.tag === 'link' && element.attributes.rel === 'manifest',
  );
  assert.equal(manifestLinks.length, 1, 'only the first manifest link counts; never duplicate it');
  assert.equal(manifestLinks[0].attributes.crossorigin, 'anonymous');
  const touchIcons = doc.head.children.filter(
    element => element.attributes.rel === 'apple-touch-icon',
  );
  assert.equal(touchIcons.length, 1);
  assert.ok(doc.head.children.some(
    element => element.attributes.name === 'apple-mobile-web-app-title'
      && element.attributes.content === 'Jagunços',
  ));
  assert.equal(ensurePwaHead(doc, {}), false);
});

test('service worker registration is safe when unsupported or failing', async () => {
  assert.equal(await registerPwaServiceWorker(undefined), null);
  assert.equal(
    await registerPwaServiceWorker({serviceWorker: {register: async () => { throw new Error('no'); }}}),
    null,
  );
  const registration = {scope: 'https://erp.jaguncos.com.br/'};
  assert.equal(
    await registerPwaServiceWorker({serviceWorker: {register: async () => registration}}),
    registration,
  );
});

test('manifest URL is built per domain from the API entrypoint', () => {
  assert.equal(
    manifestUrlFor('https://api.controleonline.com/', 'ERP.Jaguncos.com.br'),
    'https://api.controleonline.com/pwa/manifest.webmanifest?domain=erp.jaguncos.com.br',
  );
  assert.equal(manifestUrlFor('', 'erp.jaguncos.com.br'), '');
  assert.equal(manifestUrlFor('https://api.controleonline.com', ''), '');
});
