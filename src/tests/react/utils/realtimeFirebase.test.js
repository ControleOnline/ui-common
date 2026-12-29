const test = require('node:test');
const assert = require('node:assert/strict');
const {
  APP_NAME,
  createMessageDeduper,
  createRealtimeFirebaseListener,
  resolveFirebaseMessagingConfig,
} = require('../../../react/utils/realtimeFirebase');

const event = JSON.stringify({store: 'orders', event: 'order.created', order: 1});

test('config comes from the build env; without apiKey the listener is off', () => {
  assert.equal(resolveFirebaseMessagingConfig({}), null);
  assert.deepEqual(resolveFirebaseMessagingConfig({EXPO_PUBLIC_FIREBASE_MESSAGING_API_KEY: 'k'}), {
    apiKey: 'k',
    projectId: 'controleonline-messaging',
    authDomain: 'controleonline-messaging.firebaseapp.com',
  });
});

test('dedupe drops an identical event inside 60s only', () => {
  let at = 0;
  const deduper = createMessageDeduper({now: () => at});
  assert.equal(deduper.seen(event), false);
  at = 60000;
  assert.equal(deduper.seen(` ${event}\n`), true);
  assert.equal(deduper.seen(JSON.stringify({store: 'orders', order: 2})), false);
  at = 60001;
  assert.equal(deduper.seen(event), false);
});

test('control messages are never deduped', () => {
  const deduper = createMessageDeduper();
  for (const raw of ['{"status":"identified"}', '{"type":"socket-state","store":"x"}', 'not json', '[]']) {
    assert.equal(deduper.seen(raw), false);
    assert.equal(deduper.seen(raw), false);
  }
});

const harness = ({session, fetchError, apiKey = 'k'} = {}) => {
  const state = {apps: [], handlers: [], removed: [], tokens: [], handled: [], timers: [], unsubscribed: 0, fetches: 0};
  const sdk = {
    getApps: () => state.apps,
    initializeApp: (config, name) => {
      const app = {config, name};
      state.apps.push(app);
      return app;
    },
    getAuth: app => app,
    signInWithCustomToken: async (auth, token) => state.tokens.push(token),
    getDatabase: () => ({}),
    ref: (db, path) => path,
    onChildAdded: (path, next, cancel) => {
      state.handlers.push({path, next, cancel});
      return () => {
        state.unsubscribed += 1;
      };
    },
    remove: async ref => state.removed.push(ref),
  };
  const listener = createRealtimeFirebaseListener({
    config: apiKey ? {apiKey} : null,
    getDeviceId: () => 'device-1',
    fetchSession: async () => {
      state.fetches += 1;
      if (state.fetchError || fetchError) throw state.fetchError || fetchError;
      return session === undefined
        ? {enabled: true, databaseUrl: 'https://db.example', path: 'tenants/t/devices/d/inbox', customToken: `token-${state.fetches}`}
        : session;
    },
    loadSdk: async () => sdk,
    onPayload: raw => {
      state.handled.push(raw);
      return state.accept !== false;
    },
    setTimeoutImpl: (fn, ms) => state.timers.push({fn, ms}),
    clearTimeoutImpl: () => {},
  });
  const push = (ref, payload) => state.handlers.at(-1).next({ref, val: () => ({payload, createdAt: 1})});
  return {listener, state, push};
};

test('dispatches the exact payload of each inbox child and removes it', async () => {
  const {listener, state, push} = harness();
  await listener.start();
  assert.equal(listener.isActive(), true);
  assert.equal(state.apps[0].name, APP_NAME);
  assert.equal(state.handlers[0].path, 'tenants/t/devices/d/inbox');
  push('item-1', event);
  assert.deepEqual(state.handled, [event]);
  assert.deepEqual(state.removed, ['item-1']);
  state.accept = false;
  push('item-2', event);
  assert.deepEqual(state.removed, ['item-1']);
  listener.stop();
  assert.equal(state.unsubscribed, 1);
  assert.equal(listener.isActive(), false);
  push('item-3', event);
  assert.equal(state.handled.length, 2);
});

test('signs in again before the token expires without listening twice', async () => {
  const {listener, state} = harness();
  await listener.start();
  assert.equal(state.timers[0].ms, 50 * 60 * 1000);
  await state.timers[0].fn();
  assert.deepEqual(state.tokens, ['token-1', 'token-2']);
  assert.equal(state.handlers.length, 1);
  // A failed refresh keeps the current listener and retries sooner.
  state.fetchError = new Error('offline');
  await state.timers[1].fn();
  assert.equal(listener.isActive(), true);
  assert.equal(state.timers[2].ms, 5 * 60 * 1000);
});

test('disabled, 404, no config or failure stay on the websocket', async () => {
  for (const options of [
    {session: {enabled: false}},
    {fetchError: Object.assign(new Error('nope'), {status: 404})},
    {apiKey: ''},
  ]) {
    const {listener, state} = harness(options);
    await listener.start();
    assert.equal(listener.isActive(), false);
    assert.equal(state.handlers.length, 0);
    assert.equal(state.timers.length, 0);
  }
  const {listener, state} = harness({fetchError: new Error('network')});
  await listener.start();
  assert.equal(listener.isActive(), false);
  assert.equal(state.timers.length, 1);
});
