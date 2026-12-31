const test = require('node:test');
const assert = require('node:assert/strict');
const {MAX_ATTEMPTS, RETRY_MAX_MS, Queue, retryDelayMs} = require('../../../react/utils/retryQueue');

// setImmediate is not mocked: it lets the queue promises settle between timer ticks.
const flush = () => new Promise(resolve => setImmediate(resolve));

test('backoff doubles from 1 s and stops at 60 s', () => {
  assert.deepEqual([1, 2, 3, 7, 20].map(retryDelayMs), [1000, 2000, 4000, 60000, 60000]);
});

test('a failing job is not retried in a busy loop and is dropped after the last attempt', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const dropped = [];
  const queue = new Queue({onDrop: (error, attempts) => dropped.push([error.message, attempts])});
  let calls = 0;
  let next = 0;
  let finished = 0;
  queue.addToQueue(async () => {
    calls += 1;
    throw new Error('boom');
  });
  queue.addToQueue(async () => {
    next += 1;
  });
  queue.initQueue(() => {
    finished += 1;
  });
  await flush();

  t.mock.timers.tick(999);
  await flush();
  assert.equal(calls, 1);

  for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt += 1) {
    t.mock.timers.tick(retryDelayMs(attempt));
    await flush();
  }

  assert.equal(calls, MAX_ATTEMPTS);
  assert.deepEqual(dropped, [['boom', MAX_ATTEMPTS]]);
  assert.equal(next, 1);
  assert.equal(finished, 1);
});

test('offline failures wait the longest interval and are never dropped', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const dropped = [];
  const queue = new Queue({onDrop: () => dropped.push(1)});
  let calls = 0;
  queue.executeQueue(async () => {
    calls += 1;
    throw new TypeError('Network request failed');
  });
  for (let round = 0; round < MAX_ATTEMPTS * 2; round += 1) {
    await flush();
    t.mock.timers.tick(RETRY_MAX_MS);
  }
  await flush();
  assert.equal(calls, MAX_ATTEMPTS * 2 + 1);
  assert.equal(dropped.length, 0);
});

test('nothing runs while the app is in the background', async () => {
  let resume;
  let background = new Promise(resolve => {
    resume = resolve;
  });
  const queue = new Queue({waitUntilActive: () => background});
  let calls = 0;
  queue.executeQueue(async () => {
    calls += 1;
  });
  await flush();
  assert.equal(calls, 0);
  background = null;
  resume();
  await flush();
  assert.equal(calls, 1);
});
