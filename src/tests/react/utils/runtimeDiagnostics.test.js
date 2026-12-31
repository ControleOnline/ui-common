const test = require('node:test');
const assert = require('node:assert/strict');
const {MAX_STORE_MESSAGES, appendStoreMessages} = require('../../../react/utils/realtimeMessages');
const {
  FATAL_KEY,
  SESSION_KEY,
  REPORT_EVERY_SAMPLES,
  countStoreMessages,
  createRuntimeDiagnostics,
  installFatalRecorder,
} = require('../../../react/utils/runtimeDiagnostics');

const memoryStorage = (initial = {}) => {
  const data = {...initial};
  return {
    data,
    getItem: async key => data[key] ?? null,
    setItem: async (key, value) => {
      data[key] = value;
    },
    removeItem: async key => {
      delete data[key];
    },
  };
};

test('unconsumed realtime messages keep only the newest ones', () => {
  let messages = [];
  for (let index = 0; index < 1000; index += 1) messages = appendStoreMessages(messages, [index]);
  assert.equal(messages.length, MAX_STORE_MESSAGES);
  assert.equal(messages[messages.length - 1], 999);
  assert.deepEqual(appendStoreMessages(undefined, [1]), [1]);
});

test('start reports what was known before the previous process ended', async () => {
  const storage = memoryStorage({[SESSION_KEY]: '{"uptimeMin":300}', [FATAL_KEY]: '{"message":"boom"}'});
  const sent = [];
  const diagnostics = createRuntimeDiagnostics({
    storage,
    send: async (message, context) => sent.push({message, context}),
    readMemory: async () => ({jsHeapMb: 50}),
    readExitReasons: async () => [{reason: 'LOW_MEMORY'}],
  });
  for (let index = 0; index < REPORT_EVERY_SAMPLES; index += 1) await diagnostics.sample();
  await diagnostics.reportStart();

  assert.deepEqual(sent.map(entry => entry.message), ['App health', 'App started']);
  assert.equal(sent[1].context.previousSession.uptimeMin, 300);
  assert.equal(sent[1].context.previousFatal.message, 'boom');
  assert.equal(sent[1].context.exitReasons[0].reason, 'LOW_MEMORY');
  assert.equal(storage.data[FATAL_KEY], undefined);
});

test('a fatal error is written before the default handler runs', async () => {
  const storage = memoryStorage();
  const calls = [];
  let handler = () => calls.push(Boolean(storage.data[FATAL_KEY]));
  const errorUtils = {
    getGlobalHandler: () => handler,
    setGlobalHandler: next => {
      handler = next;
    },
  };
  installFatalRecorder({errorUtils, storage});
  handler(new Error('crash'), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [true]);
});

test('counts only the stores holding messages', () => {
  assert.deepEqual(
    countStoreMessages({orders: {getters: {messages: [1, 2]}}, queues: {getters: {messages: []}}}),
    {orders: 2},
  );
});
